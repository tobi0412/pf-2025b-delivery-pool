package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.CashCompensationTransferDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationTransferJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class CashCompensationTransferService {

    private final BusinessJpaDao businessJpaDao;
    private final CashCompensationTransferJpaDao transferJpaDao;
    private final CashCompensationProofStorage proofStorage;
    private final CashCompensationProperties properties;
    private final CashCompensationCycleService cycleService;
    private final CashCompensationNotificationService notificationService;
    private final PoolAuthorization poolAuthorization;

    public CashCompensationTransferService(
        BusinessJpaDao businessJpaDao,
        CashCompensationTransferJpaDao transferJpaDao,
        CashCompensationProofStorage proofStorage,
        CashCompensationProperties properties,
        CashCompensationCycleService cycleService,
        CashCompensationNotificationService notificationService,
        PoolAuthorization poolAuthorization
    ) {
        this.businessJpaDao = businessJpaDao;
        this.transferJpaDao = transferJpaDao;
        this.proofStorage = proofStorage;
        this.properties = properties;
        this.cycleService = cycleService;
        this.notificationService = notificationService;
        this.poolAuthorization = poolAuthorization;
    }

    public CashCompensationTransferDTO uploadProof(long transferId, MultipartFile file, Authentication authentication) {
        CashCompensationTransfer transfer = loadTransfer(transferId);
        CashCompensationCycle cycle = transfer.getCycle();
        Pool pool = cycle.getPool();
        long poolId = pool.getId();

        if (transfer.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN) {
            assertOwnsBusiness(transfer.getBusiness().getId(), authentication);
            if (transfer.getStatus() != CashCompensationTransferStatus.PENDING
                && transfer.getStatus() != CashCompensationTransferStatus.REJECTED
                && transfer.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
                throw new IllegalArgumentException("La transferencia no admite comprobante en este estado");
            }
        } else {
            assertPoolAdmin(poolId, authentication);
            assertOutboundAllowed(pool, cycle, transfer);
            if (transfer.getStatus() != CashCompensationTransferStatus.PENDING) {
                throw new IllegalArgumentException("La transferencia saliente ya fue registrada");
            }
        }

        PaymentProofSupport.validateMime(file.getContentType());
        byte[] bytes = PaymentProofSupport.readFile(file, properties);
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        var stored = proofStorage.store(
            poolId,
            cycle.getId(),
            transfer.getId(),
            file.getOriginalFilename(),
            file.getContentType(),
            bytes
        );

        transfer.setProofStorageKey(stored.storageKey());
        transfer.setProofContentType(PaymentProofSupport.normalizeStoredContentType(stored.contentType()));
        transfer.setProofUploadedAt(LocalDateTime.now());
        transfer.setProofUploadedByAuthUserId(authSub);

        if (transfer.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN) {
            if (transfer.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
                transfer.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
                transfer.setRejectionReason(null);
                transfer.setReviewedAt(null);
                transfer.setReviewedByAuthUserId(null);
            }
        } else {
            transfer.setStatus(CashCompensationTransferStatus.PAID);
            Business business = transfer.getBusiness();
            notificationService.notifyOutboundPaid(business, pool, transfer.getAmount());
            cycleService.maybeCloseCycle(cycle);
        }
        transferJpaDao.merge(transfer);
        cycleService.refreshCycleStatus(cycle);
        return toTransferDto(pool, cycle, transfer);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadProof(long transferId, Authentication authentication) {
        CashCompensationTransfer transfer = loadTransfer(transferId);
        CashCompensationCycle cycle = transfer.getCycle();
        long poolId = cycle.getPool().getId();
        if (poolAuthorization.isPoolAdmin(authentication, poolId)) {
            // ok
        } else if (ownsBusiness(transfer.getBusiness().getId(), authentication)) {
            // ok
        } else {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        if (transfer.getProofStorageKey() == null || transfer.getProofStorageKey().isBlank()) {
            throw new NotFoundException();
        }
        return proofStorage.read(transfer.getProofStorageKey())
            .orElseThrow(NotFoundException::new);
    }

    public CashCompensationTransferDTO submitPayment(long transferId, Authentication authentication) {
        CashCompensationTransfer transfer = loadTransfer(transferId);
        CashCompensationCycle cycle = transfer.getCycle();
        Pool pool = cycle.getPool();

        if (transfer.getDirection() != CashCompensationTransferDirection.BUSINESS_TO_ADMIN) {
            throw new IllegalArgumentException("Solo el comercio puede declarar pagos al administrador");
        }
        assertOwnsBusiness(transfer.getBusiness().getId(), authentication);
        if (transfer.getStatus() != CashCompensationTransferStatus.PENDING
            && transfer.getStatus() != CashCompensationTransferStatus.REJECTED) {
            throw new IllegalArgumentException("La transferencia no admite declarar pago en este estado");
        }

        transfer.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
        transfer.setRejectionReason(null);
        transfer.setReviewedAt(null);
        transfer.setReviewedByAuthUserId(null);
        transferJpaDao.merge(transfer);
        cycleService.refreshCycleStatus(cycle);
        return toTransferDto(pool, cycle, transfer);
    }

    public CashCompensationTransferDTO reviewTransfer(
        long transferId,
        CashCompensationReviewDTO review,
        Authentication authentication
    ) {
        CashCompensationTransfer transfer = loadTransfer(transferId);
        CashCompensationCycle cycle = transfer.getCycle();
        Pool pool = cycle.getPool();
        assertPoolAdmin(pool.getId(), authentication);

        if (transfer.getDirection() != CashCompensationTransferDirection.BUSINESS_TO_ADMIN) {
            throw new IllegalArgumentException("Solo se revisan transferencias entrantes al admin");
        }
        if (Boolean.TRUE.equals(review.approved())) {
            if (transfer.getStatus() != CashCompensationTransferStatus.PENDING
                && transfer.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
                throw new IllegalArgumentException("No hay pago pendiente de confirmar");
            }
        } else if (transfer.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            throw new IllegalArgumentException("Solo se puede rechazar un pago declarado por el comercio");
        }

        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        transfer.setReviewedAt(LocalDateTime.now());
        transfer.setReviewedByAuthUserId(authSub);

        if (review.approved()) {
            transfer.setStatus(CashCompensationTransferStatus.APPROVED);
            transfer.setRejectionReason(null);
        } else {
            transfer.setStatus(CashCompensationTransferStatus.REJECTED);
            transfer.setRejectionReason(review.reason() != null ? review.reason().trim() : "Rechazado");
            notificationService.notifyProofRejected(
                transfer.getBusiness(),
                pool,
                transfer.getAmount(),
                transfer.getRejectionReason()
            );
        }
        transferJpaDao.merge(transfer);
        cycleService.refreshCycleStatus(cycle);
        return toTransferDto(pool, cycle, transfer);
    }

    private void assertOutboundAllowed(Pool pool, CashCompensationCycle cycle, CashCompensationTransfer transfer) {
        if (!Boolean.TRUE.equals(pool.getRequireAllInboundBeforePayout())) {
            return;
        }
        for (CashCompensationTransfer inbound : transferJpaDao.findByCycleId(cycle.getId())) {
            if (inbound.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN
                && inbound.getStatus() != CashCompensationTransferStatus.APPROVED) {
                throw new IllegalArgumentException("Deben aprobarse todas las transferencias entrantes antes de pagar");
            }
        }
    }

    private CashCompensationTransferDTO toTransferDto(
        Pool pool,
        CashCompensationCycle cycle,
        CashCompensationTransfer transfer
    ) {
        Map<Long, CashBalanceSnapshot.CashBalanceLine> lineByBusiness =
            CashCompensationCycleService.balanceLinesByBusiness(cycle.getBalanceSnapshot());
        LocalDateTime deadline = cycle.getPeriodEnd().plusHours(
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24
        );
        return CashCompensationTransferDTO.from(
            transfer,
            lineByBusiness.get(transfer.getBusiness().getId()),
            deadline
        );
    }

    private void assertOwnsBusiness(long businessId, Authentication authentication) {
        if (ownsBusiness(businessId, authentication)) {
            return;
        }
        Business business = businessJpaDao.findById(businessId).orElse(null);
        if (business != null && business.getPool() != null
            && poolAuthorization.isPoolAdmin(authentication, business.getPool().getId())) {
            return;
        }
        {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private boolean ownsBusiness(long businessId, Authentication authentication) {
        return myBusinessIds(authentication).contains(businessId);
    }

    private void assertPoolAdmin(long poolId, Authentication authentication) {
        if (!poolAuthorization.isPoolAdmin(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private List<Long> myBusinessIds(Authentication authentication) {
        return AuthUserIds.jwtSubject(authentication)
            .map(businessJpaDao::findByAuthUserId)
            .orElse(List.of())
            .stream()
            .map(Business::getId)
            .toList();
    }

    private CashCompensationTransfer loadTransfer(long transferId) {
        return transferJpaDao.findByIdWithCycleAndBusiness(transferId).orElseThrow(NotFoundException::new);
    }
}
