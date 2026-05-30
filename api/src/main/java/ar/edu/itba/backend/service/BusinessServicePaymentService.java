package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.BusinessServicePayment;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.BusinessServicePaymentJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;

@Service
@Transactional
public class BusinessServicePaymentService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final BusinessServicePaymentJpaDao businessServicePaymentJpaDao;
    private final LiquidationQueryService liquidationQueryService;
    private final CashCompensationProofStorage proofStorage;
    private final CashCompensationProperties cashCompensationProperties;

    public BusinessServicePaymentService(
        LiquidationJpaDao liquidationJpaDao,
        BusinessJpaDao businessJpaDao,
        BusinessServicePaymentJpaDao businessServicePaymentJpaDao,
        LiquidationQueryService liquidationQueryService,
        CashCompensationProofStorage proofStorage,
        CashCompensationProperties cashCompensationProperties
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.businessServicePaymentJpaDao = businessServicePaymentJpaDao;
        this.liquidationQueryService = liquidationQueryService;
        this.proofStorage = proofStorage;
        this.cashCompensationProperties = cashCompensationProperties;
    }

    public BusinessServicePaymentDTO submitBusinessServicePayment(
        long liquidationId,
        long businessId,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);
        if (payment.getStatus() != CashCompensationTransferStatus.PENDING
            && payment.getStatus() != CashCompensationTransferStatus.REJECTED) {
            throw new IllegalArgumentException("El pago no admite declararse en este estado");
        }
        payment.setAmount(
            liquidationQueryService.honorarios(liquidationId).businesses().stream()
                .filter(b -> b.businessId() != null && b.businessId().equals(businessId))
                .findFirst()
                .map(HonorarioSnapshot.BusinessHonorarioLine::totalCost)
                .orElse(payment.getAmount())
        );
        payment.setRejectionReason(null);
        payment.setReviewedAt(null);
        payment.setReviewedByAuthUserId(null);
        payment.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(
            businessServicePaymentJpaDao.findByLiquidationIdAndBusinessId(liquidationId, businessId)
                .orElseThrow(NotFoundException::new)
        );
    }

    public BusinessServicePaymentDTO uploadBusinessServiceProof(
        long liquidationId,
        long businessId,
        MultipartFile file,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);

        if (payment.getStatus() != CashCompensationTransferStatus.PENDING
            && payment.getStatus() != CashCompensationTransferStatus.REJECTED
            && payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            throw new IllegalArgumentException("El pago no admite comprobante en este estado");
        }

        PaymentProofSupport.validateMime(file.getContentType());
        byte[] bytes = PaymentProofSupport.readFile(file, cashCompensationProperties);
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        long poolId = liquidation.getPool().getId();
        var stored = proofStorage.store(
            poolId,
            liquidationId,
            payment.getId() != null ? payment.getId() : businessId,
            file.getOriginalFilename(),
            file.getContentType(),
            bytes
        );
        payment.setProofStorageKey(stored.storageKey());
        payment.setProofContentType(PaymentProofSupport.normalizeStoredContentType(stored.contentType()));
        payment.setProofUploadedAt(LocalDateTime.now());
        payment.setProofUploadedByAuthUserId(authUserId);
        if (payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            payment.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
            payment.setRejectionReason(null);
            payment.setReviewedAt(null);
            payment.setReviewedByAuthUserId(null);
        }
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(
            businessServicePaymentJpaDao.findByLiquidationIdAndBusinessId(liquidationId, businessId)
                .orElseThrow(NotFoundException::new)
        );
    }

    public BusinessServicePaymentDTO reviewBusinessServicePayment(
        long liquidationId,
        long businessId,
        CashCompensationReviewDTO review,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);
        if (Boolean.TRUE.equals(review.approved())) {
            if (payment.getStatus() != CashCompensationTransferStatus.PENDING
                && payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
                throw new IllegalArgumentException("No hay pago pendiente de confirmar");
            }
        } else if (payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            throw new IllegalArgumentException("Solo se puede rechazar un pago declarado por el comercio");
        }
        payment.setReviewedAt(LocalDateTime.now());
        payment.setReviewedByAuthUserId(authUserId);
        if (Boolean.TRUE.equals(review.approved())) {
            payment.setStatus(CashCompensationTransferStatus.APPROVED);
            payment.setRejectionReason(null);
        } else {
            payment.setStatus(CashCompensationTransferStatus.REJECTED);
            payment.setRejectionReason(review.reason() != null ? review.reason() : "Rechazado");
        }
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(payment);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadBusinessServiceProof(long liquidationId, long businessId) {
        BusinessServicePayment payment = businessServicePaymentJpaDao
            .findByLiquidationIdAndBusinessId(liquidationId, businessId)
            .orElseThrow(NotFoundException::new);
        if (!payment.hasProof()) {
            throw new NotFoundException();
        }
        return proofStorage.read(payment.getProofStorageKey()).orElseThrow(NotFoundException::new);
    }

    private BusinessServicePayment getOrCreateBusinessServicePayment(long liquidationId, long businessId) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.BusinessHonorarioLine line = liquidationQueryService.honorarios(liquidationId).businesses().stream()
            .filter(b -> b.businessId() != null && b.businessId().equals(businessId))
            .findFirst()
            .orElseThrow(NotFoundException::new);
        if (line.totalCost() == null || line.totalCost().compareTo(java.math.BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("No hay costo de servicio para registrar");
        }

        return businessServicePaymentJpaDao
            .findByLiquidationIdAndBusinessId(liquidationId, businessId)
            .map(existing -> {
                existing.setAmount(line.totalCost());
                return existing;
            })
            .orElseGet(() -> {
                Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
                BusinessServicePayment created = new BusinessServicePayment();
                created.setLiquidation(liquidation);
                created.setBusiness(business);
                created.setAmount(line.totalCost());
                created.setStatus(CashCompensationTransferStatus.PENDING);
                businessServicePaymentJpaDao.create(created);
                return created;
            });
    }
}
