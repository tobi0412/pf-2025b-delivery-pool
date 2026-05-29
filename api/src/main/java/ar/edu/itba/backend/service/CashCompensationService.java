package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.dto.CashCompensationConfigDTO;
import ar.edu.itba.backend.dto.CashCompensationConfigPatchDTO;
import ar.edu.itba.backend.dto.CashCompensationCycleDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.CashCompensationTransferDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.CashCompensationCycle;
import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationCycleJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationTransferJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional
public class CashCompensationService {

    private static final Logger log = LoggerFactory.getLogger(CashCompensationService.class);
    private static final Set<String> ALLOWED_MIME = Set.of("image/jpeg", "image/png", "application/pdf");
    private static final int CATCHUP_MAX_LOOKBACK_DAYS = 90;
    private static final int LIST_CYCLES_LIMIT = 365;

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final CashCompensationCycleJpaDao cycleJpaDao;
    private final CashCompensationTransferJpaDao transferJpaDao;
    private final CashBalanceService cashBalanceService;
    private final CashCompensationProofStorage proofStorage;
    private final CashCompensationProperties properties;
    private final EmailService emailService;
    private final PoolAuthorization poolAuthorization;

    public CashCompensationService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        CashCompensationCycleJpaDao cycleJpaDao,
        CashCompensationTransferJpaDao transferJpaDao,
        CashBalanceService cashBalanceService,
        CashCompensationProofStorage proofStorage,
        CashCompensationProperties properties,
        EmailService emailService,
        PoolAuthorization poolAuthorization
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.cycleJpaDao = cycleJpaDao;
        this.transferJpaDao = transferJpaDao;
        this.cashBalanceService = cashBalanceService;
        this.proofStorage = proofStorage;
        this.properties = properties;
        this.emailService = emailService;
        this.poolAuthorization = poolAuthorization;
    }

    public CashCompensationConfigDTO getConfig(long poolId) {
        Pool pool = loadPool(poolId);
        ensureDailyCompensationEnabled(pool);
        return toConfigDto(pool);
    }

    public CashCompensationConfigDTO patchConfig(long poolId, CashCompensationConfigPatchDTO patch) {
        Pool pool = loadPool(poolId);
        if (patch.dailyCashCompensationEnabled() != null) {
            // Ignorado: la compensación diaria está siempre activa en pools activos.
        }
        if (patch.dailyCashCompensationTime() != null) {
            pool.setDailyCashCompensationTime(patch.dailyCashCompensationTime());
        }
        if (patch.dailyCashCompensationTimezone() != null) {
            validateTimezone(patch.dailyCashCompensationTimezone());
            pool.setDailyCashCompensationTimezone(patch.dailyCashCompensationTimezone());
        }
        if (patch.dailyCompensationGraceHours() != null) {
            if (patch.dailyCompensationGraceHours() < 1) {
                throw new IllegalArgumentException("El plazo de gracia debe ser al menos 1 hora");
            }
            pool.setDailyCompensationGraceHours(patch.dailyCompensationGraceHours());
        }
        if (patch.requireAllInboundBeforePayout() != null) {
            pool.setRequireAllInboundBeforePayout(patch.requireAllInboundBeforePayout());
        }
        pool.setDailyCashCompensationEnabled(true);
        poolJpaDao.merge(pool);
        catchUpMissedCycles(pool);
        return toConfigDto(pool);
    }

    public void closeDailyCycleIfDue(Pool pool) {
        if (!isDailyCompensationPool(pool)) {
            return;
        }
        ZoneId zone = zoneId(pool);
        ZonedDateTime now = ZonedDateTime.now(zone);
        ZonedDateTime todayCut = now.toLocalDate().atTime(cutTime(pool)).atZone(zone);
        if (now.isBefore(todayCut)) {
            return;
        }
        createCycleForPeriodEnd(pool, todayCut.toLocalDateTime());
    }

    public int catchUpMissedCycles(Pool pool) {
        if (!isDailyCompensationPool(pool)) {
            return 0;
        }
        ZoneId zone = zoneId(pool);
        ZonedDateTime now = ZonedDateTime.now(zone);
        LocalDate firstDate = cycleJpaDao.findLatestByPoolId(pool.getId())
            .map(c -> c.getPeriodEnd().atZone(zone).toLocalDate().plusDays(1))
            .orElseGet(() -> catchUpStartDate(pool, now.toLocalDate(), zone));

        int created = 0;
        for (LocalDate date = firstDate; !date.isAfter(now.toLocalDate()); date = date.plusDays(1)) {
            ZonedDateTime cut = date.atTime(cutTime(pool)).atZone(zone);
            if (now.isBefore(cut)) {
                continue;
            }
            if (createCycleForPeriodEnd(pool, cut.toLocalDateTime()).isPresent()) {
                created++;
            }
        }
        return created;
    }

    public int catchUpMissedCycles(long poolId) {
        Pool pool = loadPool(poolId);
        return catchUpMissedCycles(pool);
    }

    private LocalDate catchUpStartDate(Pool pool, LocalDate today, ZoneId zone) {
        LocalDate earliest = today.minusDays(CATCHUP_MAX_LOOKBACK_DAYS);
        if (pool.getCreatedAt() != null) {
            LocalDate poolDate = pool.getCreatedAt().atZone(zone).toLocalDate();
            if (poolDate.isAfter(earliest)) {
                earliest = poolDate;
            }
        }
        return earliest;
    }

    public Optional<CashCompensationCycle> createCycleForPeriodEnd(Pool pool, LocalDateTime periodEnd) {
        if (cycleJpaDao.findByPoolIdAndPeriodEnd(pool.getId(), periodEnd).isPresent()) {
            return Optional.empty();
        }
        if (!adminHasPayoutDetails(pool)) {
            log.warn("cash_compensation_skip pool={} reason=admin_payout_missing", pool.getId());
            notifyAdminMissingPayout(pool);
            return Optional.empty();
        }

        LocalDateTime periodStart = resolvePeriodStart(pool, periodEnd);
        CashBalanceSnapshot snapshot = cashBalanceService.compute(pool.getId(), periodStart, periodEnd, null);

        CashCompensationCycle cycle = new CashCompensationCycle();
        cycle.setPool(pool);
        cycle.setPeriodStart(periodStart);
        cycle.setPeriodEnd(periodEnd);
        cycle.setBalanceSnapshot(snapshot);

        List<CashCompensationTransfer> inbound = new ArrayList<>();
        List<CashCompensationTransfer> outbound = new ArrayList<>();
        for (CashBalanceSnapshot.CashBalanceLine line : snapshot.lines()) {
            if (line.action() == CashBalanceSnapshot.CashBalanceAction.PAY_TO_ADMIN
                && line.netBalance().compareTo(BigDecimal.ZERO) > 0) {
                inbound.add(newTransfer(cycle, line.businessId(), CashCompensationTransferDirection.BUSINESS_TO_ADMIN, line.netBalance()));
            } else if (line.action() == CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN
                && line.netBalance().compareTo(BigDecimal.ZERO) < 0) {
                outbound.add(newTransfer(
                    cycle,
                    line.businessId(),
                    CashCompensationTransferDirection.ADMIN_TO_BUSINESS,
                    line.netBalance().abs()
                ));
            }
        }

        if (!inbound.isEmpty()) {
            cycle.setStatus(CashCompensationCycleStatus.AWAITING_INBOUND);
        } else if (!outbound.isEmpty()) {
            cycle.setStatus(CashCompensationCycleStatus.AWAITING_OUTBOUND);
        } else {
            cycle.setStatus(CashCompensationCycleStatus.CLOSED);
            cycle.setClosedAt(LocalDateTime.now());
        }

        cycleJpaDao.create(cycle);
        for (CashCompensationTransfer transfer : inbound) {
            transfer.setCycle(cycle);
            transferJpaDao.create(transfer);
        }
        for (CashCompensationTransfer transfer : outbound) {
            transfer.setCycle(cycle);
            transferJpaDao.create(transfer);
        }

        log.info(
            "cash_compensation_cycle_created pool={} cycle={} inbound={} outbound={}",
            pool.getId(),
            cycle.getId(),
            inbound.size(),
            outbound.size()
        );

        notifyCycleCreated(pool, cycle, inbound, outbound);
        return Optional.of(cycle);
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getCurrent(long poolId, Authentication authentication) {
        assertPoolMember(poolId, authentication);
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = cycleJpaDao.findLatestOpenByPoolId(poolId)
            .or(() -> cycleJpaDao.findLatestByPoolId(poolId))
            .orElse(null);
        if (cycle == null) {
            throw new NotFoundException();
        }
        return toCycleDto(pool, cycle, filterTransfersForUser(pool.getId(), cycle, authentication));
    }

    @Transactional(readOnly = true)
    public List<CashCompensationCycleDTO> listCycles(long poolId, Authentication authentication) {
        assertPoolMember(poolId, authentication);
        Pool pool = loadPool(poolId);
        return cycleJpaDao.findByPoolId(poolId, LIST_CYCLES_LIMIT).stream()
            .map(c -> toCycleDto(pool, c, filterTransfersForUser(poolId, c, authentication)))
            .toList();
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getCycle(long poolId, long cycleId, Authentication authentication) {
        assertPoolMember(poolId, authentication);
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = loadCycle(poolId, cycleId);
        List<CashCompensationTransfer> transfers = filterTransfersForUser(poolId, cycle, authentication);
        return toCycleDto(pool, cycle, transfers);
    }

    @Transactional(readOnly = true)
    public CashCompensationCycleDTO getMatrix(long poolId, long cycleId, Authentication authentication) {
        assertPoolAdmin(poolId, authentication);
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = loadCycle(poolId, cycleId);
        return toCycleDto(pool, cycle, transferJpaDao.findByCycleId(cycleId));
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

        byte[] bytes = readFile(file);
        validateMime(file.getContentType());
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
            emailService.sendCashCompensationOutboundPaid(
                business.getEmail(),
                business.getName(),
                pool.getName(),
                transfer.getAmount()
            );
            maybeCloseCycle(cycle);
        }
        transferJpaDao.merge(transfer);
        refreshCycleStatus(cycle);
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
        refreshCycleStatus(cycle);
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
            emailService.sendCashCompensationProofRejected(
                transfer.getBusiness().getEmail(),
                transfer.getBusiness().getName(),
                pool.getName(),
                transfer.getAmount(),
                transfer.getRejectionReason()
            );
        }
        transferJpaDao.merge(transfer);
        refreshCycleStatus(cycle);
        return toTransferDto(pool, cycle, transfer);
    }

    public CashCompensationCycleDTO closeCycle(long poolId, long cycleId, Authentication authentication) {
        assertPoolAdmin(poolId, authentication);
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = loadCycle(poolId, cycleId);
        validateReadyToClose(cycle, false);
        cycle.setStatus(CashCompensationCycleStatus.CLOSED);
        cycle.setClosedAt(LocalDateTime.now());
        cycleJpaDao.merge(cycle);
        return toCycleDto(pool, cycle, transferJpaDao.findByCycleId(cycleId));
    }

    public CashCompensationCycleDTO forceCloseCycle(long poolId, long cycleId, Authentication authentication) {
        if (!AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = loadCycle(poolId, cycleId);
        cycle.setStatus(CashCompensationCycleStatus.CLOSED_WITH_EXCEPTIONS);
        cycle.setClosedAt(LocalDateTime.now());
        cycleJpaDao.merge(cycle);
        return toCycleDto(pool, cycle, transferJpaDao.findByCycleId(cycleId));
    }

    private void validateReadyToClose(CashCompensationCycle cycle, boolean force) {
        if (cycle.getStatus() == CashCompensationCycleStatus.CLOSED
            || cycle.getStatus() == CashCompensationCycleStatus.CLOSED_WITH_EXCEPTIONS) {
            throw new IllegalArgumentException("El ciclo ya está cerrado");
        }
        if (!force) {
            for (CashCompensationTransfer transfer : transferJpaDao.findByCycleId(cycle.getId())) {
                if (transfer.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS
                    && transfer.getStatus() != CashCompensationTransferStatus.PAID) {
                    throw new IllegalArgumentException("Faltan comprobantes salientes por registrar");
                }
            }
        }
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

    private void refreshCycleStatus(CashCompensationCycle cycle) {
        List<CashCompensationTransfer> transfers = transferJpaDao.findByCycleId(cycle.getId());
        boolean hasInbound = transfers.stream()
            .anyMatch(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN);
        boolean allInboundApproved = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .allMatch(t -> t.getStatus() == CashCompensationTransferStatus.APPROVED);

        if (hasInbound && !allInboundApproved) {
            cycle.setStatus(CashCompensationCycleStatus.AWAITING_INBOUND);
        } else {
            cycle.setStatus(CashCompensationCycleStatus.AWAITING_OUTBOUND);
        }
        cycleJpaDao.merge(cycle);
        maybeCloseCycle(cycle);
    }

    private void maybeCloseCycle(CashCompensationCycle cycle) {
        List<CashCompensationTransfer> transfers = transferJpaDao.findByCycleId(cycle.getId());
        boolean hasOutbound = transfers.stream()
            .anyMatch(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS);
        if (hasOutbound) {
            boolean allPaid = transfers.stream()
                .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
                .allMatch(t -> t.getStatus() == CashCompensationTransferStatus.PAID);
            if (!allPaid) {
                return;
            }
        }
        boolean inboundOk = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .allMatch(t -> t.getStatus() == CashCompensationTransferStatus.APPROVED);
        if (!inboundOk) {
            return;
        }
        if (cycle.getStatus() != CashCompensationCycleStatus.CLOSED
            && cycle.getStatus() != CashCompensationCycleStatus.CLOSED_WITH_EXCEPTIONS) {
            cycle.setStatus(CashCompensationCycleStatus.CLOSED);
            cycle.setClosedAt(LocalDateTime.now());
            cycleJpaDao.merge(cycle);
        }
    }

    private CashCompensationTransfer newTransfer(
        CashCompensationCycle cycle,
        long businessId,
        CashCompensationTransferDirection direction,
        BigDecimal amount
    ) {
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        CashCompensationTransfer transfer = new CashCompensationTransfer();
        transfer.setCycle(cycle);
        transfer.setBusiness(business);
        transfer.setDirection(direction);
        transfer.setAmount(amount);
        transfer.setStatus(CashCompensationTransferStatus.PENDING);
        return transfer;
    }

    private LocalDateTime resolvePeriodStart(Pool pool, LocalDateTime periodEnd) {
        return cycleJpaDao.findLatestByPoolId(pool.getId())
            .map(CashCompensationCycle::getPeriodEnd)
            .orElseGet(() -> periodEnd.minusDays(1));
    }

    private boolean isDailyCompensationPool(Pool pool) {
        return pool != null && Boolean.TRUE.equals(pool.getActive());
    }

    private void ensureDailyCompensationEnabled(Pool pool) {
        if (!Boolean.TRUE.equals(pool.getDailyCashCompensationEnabled())) {
            pool.setDailyCashCompensationEnabled(true);
            poolJpaDao.merge(pool);
        }
    }

    private CashCompensationConfigDTO toConfigDto(Pool pool) {
        return new CashCompensationConfigDTO(
            pool.getId(),
            true,
            cutTime(pool),
            pool.getDailyCashCompensationTimezone(),
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24,
            pool.getRequireAllInboundBeforePayout() == null || pool.getRequireAllInboundBeforePayout(),
            computeNextCutAt(pool),
            adminHasPayoutDetails(pool)
        );
    }

    private LocalDateTime computeNextCutAt(Pool pool) {
        ZoneId zone = zoneId(pool);
        ZonedDateTime now = ZonedDateTime.now(zone);
        ZonedDateTime cut = now.toLocalDate().atTime(cutTime(pool)).atZone(zone);
        if (!now.isBefore(cut)) {
            cut = cut.plusDays(1);
        }
        return cut.toLocalDateTime();
    }

    private CashCompensationCycleDTO toCycleDto(
        Pool pool,
        CashCompensationCycle cycle,
        List<CashCompensationTransfer> transfers
    ) {
        Map<Long, CashBalanceSnapshot.CashBalanceLine> lineByBusiness = balanceLinesByBusiness(cycle.getBalanceSnapshot());
        LocalDateTime deadline = cycle.getPeriodEnd().plusHours(
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24
        );
        List<CashCompensationTransferDTO> transferDtos = transfers.stream()
            .map(t -> CashCompensationTransferDTO.from(t, lineByBusiness.get(t.getBusiness().getId()), deadline))
            .toList();

        BigDecimal inboundTotal = sumAmount(transfers, CashCompensationTransferDirection.BUSINESS_TO_ADMIN);
        BigDecimal outboundTotal = sumAmount(transfers, CashCompensationTransferDirection.ADMIN_TO_BUSINESS);
        long inboundTotalCount = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .count();
        long inboundApprovedCount = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .filter(t -> t.getStatus() == CashCompensationTransferStatus.APPROVED)
            .count();
        long outboundTotalCount = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .count();
        long outboundPaidCount = transfers.stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .filter(t -> t.getStatus() == CashCompensationTransferStatus.PAID)
            .count();

        Boolean reconciliationOk = cycle.getBalanceSnapshot() != null
            ? cycle.getBalanceSnapshot().reconciliationOk()
            : null;

        return new CashCompensationCycleDTO(
            cycle.getId(),
            pool.getId(),
            cycle.getPeriodStart(),
            cycle.getPeriodEnd(),
            cycle.getStatus(),
            reconciliationOk,
            cycle.getCreatedAt(),
            cycle.getClosedAt(),
            transferDtos,
            inboundTotal,
            outboundTotal,
            inboundApprovedCount,
            inboundTotalCount,
            outboundPaidCount,
            outboundTotalCount
        );
    }

    private CashCompensationTransferDTO toTransferDto(
        Pool pool,
        CashCompensationCycle cycle,
        CashCompensationTransfer transfer
    ) {
        Map<Long, CashBalanceSnapshot.CashBalanceLine> lineByBusiness = balanceLinesByBusiness(cycle.getBalanceSnapshot());
        LocalDateTime deadline = cycle.getPeriodEnd().plusHours(
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24
        );
        return CashCompensationTransferDTO.from(
            transfer,
            lineByBusiness.get(transfer.getBusiness().getId()),
            deadline
        );
    }

    private static BigDecimal sumAmount(List<CashCompensationTransfer> transfers, CashCompensationTransferDirection direction) {
        return transfers.stream()
            .filter(t -> t.getDirection() == direction)
            .map(CashCompensationTransfer::getAmount)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static Map<Long, CashBalanceSnapshot.CashBalanceLine> balanceLinesByBusiness(CashBalanceSnapshot snapshot) {
        Map<Long, CashBalanceSnapshot.CashBalanceLine> map = new HashMap<>();
        if (snapshot == null || snapshot.lines() == null) {
            return map;
        }
        for (CashBalanceSnapshot.CashBalanceLine line : snapshot.lines()) {
            map.put(line.businessId(), line);
        }
        return map;
    }

    private List<CashCompensationTransfer> filterTransfersForUser(
        long poolId,
        CashCompensationCycle cycle,
        Authentication authentication
    ) {
        List<CashCompensationTransfer> all = transferJpaDao.findByCycleId(cycle.getId());
        if (poolAuthorization.isPoolAdmin(authentication, poolId)) {
            return all;
        }
        List<Long> myBusinessIds = myBusinessIds(authentication);
        return all.stream()
            .filter(t -> myBusinessIds.contains(t.getBusiness().getId()))
            .toList();
    }

    private List<Long> myBusinessIds(Authentication authentication) {
        return AuthUserIds.jwtSubject(authentication)
            .map(businessJpaDao::findByAuthUserId)
            .orElse(List.of())
            .stream()
            .map(Business::getId)
            .toList();
    }

    private boolean ownsBusiness(long businessId, Authentication authentication) {
        return myBusinessIds(authentication).contains(businessId);
    }

    private void assertOwnsBusiness(long businessId, Authentication authentication) {
        if (!ownsBusiness(businessId, authentication) && !AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private void assertPoolMember(long poolId, Authentication authentication) {
        if (!poolAuthorization.canViewPoolRoster(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private void assertPoolAdmin(long poolId, Authentication authentication) {
        if (!poolAuthorization.isPoolAdmin(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private Pool loadPool(long poolId) {
        return poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
    }

    private CashCompensationCycle loadCycle(long poolId, long cycleId) {
        CashCompensationCycle cycle = cycleJpaDao.findById(cycleId).orElseThrow(NotFoundException::new);
        if (!Objects.equals(cycle.getPool().getId(), poolId)) {
            throw new NotFoundException();
        }
        return cycle;
    }

    private CashCompensationTransfer loadTransfer(long transferId) {
        return transferJpaDao.findByIdWithCycleAndBusiness(transferId).orElseThrow(NotFoundException::new);
    }

    private boolean adminHasPayoutDetails(Pool pool) {
        if (pool.getAdminBusinessId() == null) {
            return false;
        }
        Business admin = businessJpaDao.findById(pool.getAdminBusinessId()).orElse(null);
        if (admin == null) {
            return false;
        }
        boolean hasCbu = admin.getPayoutCbu() != null && !admin.getPayoutCbu().isBlank();
        boolean hasAlias = admin.getPayoutAlias() != null && !admin.getPayoutAlias().isBlank();
        return hasCbu || hasAlias;
    }

    private void notifyAdminMissingPayout(Pool pool) {
        if (pool.getAdminBusinessId() == null) {
            return;
        }
        businessJpaDao.findById(pool.getAdminBusinessId())
            .ifPresent(admin -> emailService.sendCashCompensationAdminPayoutMissing(admin.getEmail(), pool.getName()));
    }

    private void notifyCycleCreated(
        Pool pool,
        CashCompensationCycle cycle,
        List<CashCompensationTransfer> inbound,
        List<CashCompensationTransfer> outbound
    ) {
        Business adminBusiness = pool.getAdminBusinessId() != null
            ? businessJpaDao.findById(pool.getAdminBusinessId()).orElse(null)
            : null;
        String adminCbu = adminBusiness != null ? adminBusiness.getPayoutCbu() : null;
        String adminAlias = adminBusiness != null ? adminBusiness.getPayoutAlias() : null;

        LocalDateTime deadline = cycle.getPeriodEnd().plusHours(
            pool.getDailyCompensationGraceHours() != null ? pool.getDailyCompensationGraceHours() : 24
        );

        for (CashCompensationTransfer transfer : inbound) {
            Business business = transfer.getBusiness();
            emailService.sendCashCompensationTransferRequired(
                business.getEmail(),
                business.getName(),
                pool.getName(),
                transfer.getAmount(),
                adminCbu,
                adminAlias,
                deadline
            );
        }

        if (adminBusiness != null && adminBusiness.getEmail() != null) {
            emailService.sendCashCompensationCycleSummary(
                adminBusiness.getEmail(),
                pool.getName(),
                cycle.getPeriodStart(),
                cycle.getPeriodEnd(),
                inbound.size(),
                outbound.size()
            );
        }
    }

    private static ZoneId zoneId(Pool pool) {
        try {
            return ZoneId.of(pool.getDailyCashCompensationTimezone());
        } catch (Exception e) {
            return ZoneId.of("America/Argentina/Buenos_Aires");
        }
    }

    private static LocalTime cutTime(Pool pool) {
        return pool.getDailyCashCompensationTime() != null
            ? pool.getDailyCashCompensationTime()
            : LocalTime.of(23, 0);
    }

    private static void validateTimezone(String timezone) {
        ZoneId.of(timezone);
    }

    private byte[] readFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Archivo vacío");
        }
        if (file.getSize() > properties.getProofMaxBytes()) {
            throw new IllegalArgumentException("El archivo supera el tamaño máximo permitido");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new IllegalArgumentException("No se pudo leer el archivo");
        }
    }

    private static void validateMime(String contentType) {
        if (contentType == null || !ALLOWED_MIME.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Tipo de archivo no permitido (PDF, JPG o PNG)");
        }
    }
}
