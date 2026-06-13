package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.CashCompensationConfigDTO;
import ar.edu.itba.backend.dto.CashCompensationConfigPatchDTO;
import ar.edu.itba.backend.dto.CashCompensationCycleDTO;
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
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationCycleJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationTransferJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.util.CashDefaults;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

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

@Service
@Transactional
public class CashCompensationCycleService {

    private static final Logger log = LoggerFactory.getLogger(CashCompensationCycleService.class);
    private static final int CATCHUP_MAX_LOOKBACK_DAYS = 90;
    private static final int LIST_CYCLES_LIMIT = 365;

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final AdminProfileJpaDao adminProfileJpaDao;
    private final CashCompensationCycleJpaDao cycleJpaDao;
    private final CashCompensationTransferJpaDao transferJpaDao;
    private final CashBalanceService cashBalanceService;
    private final CashCompensationNotificationService notificationService;
    private final PoolAuthorization poolAuthorization;

    public CashCompensationCycleService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        AdminProfileJpaDao adminProfileJpaDao,
        CashCompensationCycleJpaDao cycleJpaDao,
        CashCompensationTransferJpaDao transferJpaDao,
        CashBalanceService cashBalanceService,
        CashCompensationNotificationService notificationService,
        PoolAuthorization poolAuthorization
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.adminProfileJpaDao = adminProfileJpaDao;
        this.cycleJpaDao = cycleJpaDao;
        this.transferJpaDao = transferJpaDao;
        this.cashBalanceService = cashBalanceService;
        this.notificationService = notificationService;
        this.poolAuthorization = poolAuthorization;
    }

    @Transactional(readOnly = true)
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

    public Optional<CashCompensationCycle> createCycleForPeriodEnd(Pool pool, LocalDateTime periodEnd) {
        if (cycleJpaDao.findByPoolIdAndPeriodEnd(pool.getId(), periodEnd).isPresent()) {
            return Optional.empty();
        }
        if (!adminHasPayoutDetails(pool)) {
            log.warn("cash_compensation_skip pool={} reason=admin_payout_missing", pool.getId());
            notificationService.notifyAdminMissingPayout(pool);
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

        notificationService.notifyCycleCreated(pool, cycle, inbound, outbound);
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
        assertPoolAdmin(poolId, authentication);
        Pool pool = loadPool(poolId);
        CashCompensationCycle cycle = loadCycle(poolId, cycleId);
        cycle.setStatus(CashCompensationCycleStatus.CLOSED_WITH_EXCEPTIONS);
        cycle.setClosedAt(LocalDateTime.now());
        cycleJpaDao.merge(cycle);
        return toCycleDto(pool, cycle, transferJpaDao.findByCycleId(cycleId));
    }

    Pool loadPool(long poolId) {
        return poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
    }

    CashCompensationCycle loadCycle(long poolId, long cycleId) {
        CashCompensationCycle cycle = cycleJpaDao.findById(cycleId).orElseThrow(NotFoundException::new);
        if (!Objects.equals(cycle.getPool().getId(), poolId)) {
            throw new NotFoundException();
        }
        return cycle;
    }

    void refreshCycleStatus(CashCompensationCycle cycle) {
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

    void maybeCloseCycle(CashCompensationCycle cycle) {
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

    CashCompensationCycleDTO toCycleDto(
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

    private static BigDecimal sumAmount(List<CashCompensationTransfer> transfers, CashCompensationTransferDirection direction) {
        return transfers.stream()
            .filter(t -> t.getDirection() == direction)
            .map(CashCompensationTransfer::getAmount)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    static Map<Long, CashBalanceSnapshot.CashBalanceLine> balanceLinesByBusiness(CashBalanceSnapshot snapshot) {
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

    private boolean adminHasPayoutDetails(Pool pool) {
        if (pool.getAdminAuthUserId() == null) {
            return false;
        }
        var admin = adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId()).orElse(null);
        if (admin == null) {
            return false;
        }
        return admin.getPayoutCbu() != null && !admin.getPayoutCbu().isBlank();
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
            : CashDefaults.DEFAULT_DAILY_COMPENSATION_CUT_TIME;
    }

    private static void validateTimezone(String timezone) {
        ZoneId.of(timezone);
    }
}
