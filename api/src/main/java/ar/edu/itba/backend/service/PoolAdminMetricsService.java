package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessEquityRowDTO;
import ar.edu.itba.backend.dto.BusinessQualityRowDTO;
import ar.edu.itba.backend.dto.PoolAdminCapacityDTO;
import ar.edu.itba.backend.dto.PoolAdminEquityDTO;
import ar.edu.itba.backend.dto.PoolAdminFinancialDTO;
import ar.edu.itba.backend.dto.PoolAdminGovernanceDTO;
import ar.edu.itba.backend.dto.PoolAdminMetricsResponseDTO;
import ar.edu.itba.backend.dto.PoolAdminOperationsDTO;
import ar.edu.itba.backend.dto.PoolAdminQualityDTO;
import ar.edu.itba.backend.dto.PoolMetricsPeriodDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.metrics.MetricsMath;
import ar.edu.itba.backend.metrics.MetricsWindow;
import ar.edu.itba.backend.metrics.MetricsWindowResolver;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
public class PoolAdminMetricsService {

    private final PoolJpaDao poolJpaDao;
    private final MetricsWindowResolver windowResolver;
    private final PoolMetricsJpaDao metricsDao;
    private final BusinessOperationalMetricsBuilder operationalBuilder;
    private final RiderPayService riderPayService;
    private final CashBalanceService cashBalanceService;
    private final PlanningMetricsService planningMetricsService;
    private final PlanningRunSnapshotJpaDao planningSnapshotDao;
    private final ShiftReservationJpaDao shiftReservationDao;
    private final RiderJpaDao riderJpaDao;

    public PoolAdminMetricsService(
        PoolJpaDao poolJpaDao,
        MetricsWindowResolver windowResolver,
        PoolMetricsJpaDao metricsDao,
        BusinessOperationalMetricsBuilder operationalBuilder,
        RiderPayService riderPayService,
        CashBalanceService cashBalanceService,
        PlanningMetricsService planningMetricsService,
        PlanningRunSnapshotJpaDao planningSnapshotDao,
        ShiftReservationJpaDao shiftReservationDao,
        RiderJpaDao riderJpaDao
    ) {
        this.poolJpaDao = poolJpaDao;
        this.windowResolver = windowResolver;
        this.metricsDao = metricsDao;
        this.operationalBuilder = operationalBuilder;
        this.riderPayService = riderPayService;
        this.cashBalanceService = cashBalanceService;
        this.planningMetricsService = planningMetricsService;
        this.planningSnapshotDao = planningSnapshotDao;
        this.shiftReservationDao = shiftReservationDao;
        this.riderJpaDao = riderJpaDao;
    }

    @Transactional(readOnly = true)
    public PoolAdminMetricsResponseDTO buildMetrics(
        long poolId,
        String period,
        Long liquidationId,
        String part
    ) {
        Pool pool = poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
        MetricsWindow window = windowResolver.resolve(poolId, period, liquidationId);
        PoolMetricsPeriodDTO periodDto = new PoolMetricsPeriodDTO(
            window.type(),
            window.start(),
            window.end(),
            window.liquidationId()
        );

        String normalizedPart = part == null ? "" : part.trim().toLowerCase();
        return switch (normalizedPart) {
            case "operations" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                buildOperations(poolId, window),
                null,
                null,
                null,
                null,
                null
            );
            case "capacity" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                null,
                buildCapacity(poolId, window),
                null,
                null,
                null,
                null
            );
            case "quality" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                null,
                null,
                buildQuality(poolId, window),
                null,
                null,
                null
            );
            case "equity" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                null,
                null,
                null,
                buildEquity(poolId, window),
                null,
                null
            );
            case "financial" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                null,
                null,
                null,
                null,
                buildFinancial(poolId, window),
                null
            );
            case "governance" -> new PoolAdminMetricsResponseDTO(
                periodDto,
                null,
                null,
                null,
                null,
                null,
                buildGovernance(pool, window)
            );
            default -> new PoolAdminMetricsResponseDTO(
                periodDto,
                buildOperations(poolId, window),
                buildCapacity(poolId, window),
                buildQuality(poolId, window),
                buildEquity(poolId, window),
                buildFinancial(poolId, window),
                buildGovernance(pool, window)
            );
        };
    }

    private PoolAdminOperationsDTO buildOperations(long poolId, MetricsWindow window) {
        long delivered = metricsDao.countDeliveredByPoolBetween(poolId, window.start(), window.end());
        long cancelled = metricsDao.countCancelledByPoolBetween(poolId, window.start(), window.end());

        Double planningP50 = null;
        Double planningP95 = null;
        var periodAggregate = planningSnapshotDao.aggregateBetween(poolId, window.start(), window.end());
        if (periodAggregate.isPresent()) {
            planningP50 = MetricsMath.roundOneDecimal(periodAggregate.get().avgP50Minutes());
            planningP95 = MetricsMath.roundOneDecimal(periodAggregate.get().avgP95Minutes());
        } else {
            var planningRun = planningMetricsService.getLastRun(poolId);
            if (planningRun.isPresent()) {
                planningP50 = planningRun.get().pendingWaitP50Minutes();
                planningP95 = planningRun.get().pendingWaitP95Minutes();
            }
        }

        return new PoolAdminOperationsDTO(
            delivered,
            cancelled,
            MetricsMath.ratio(delivered, delivered + cancelled),
            metricsDao.countReadyBacklog(poolId),
            planningP50,
            planningP95,
            operationalBuilder.mapHourlyCountsPublic(
                metricsDao.ordersByHourForPool(poolId, window.start(), window.end())
            ),
            metricsDao.countGeocodeFailedByPoolBetween(poolId, window.start(), window.end())
        );
    }

    private PoolAdminCapacityDTO buildCapacity(long poolId, MetricsWindow window) {
        LocalDate fromDate = window.start().toLocalDate();
        LocalDate toDate = window.end().toLocalDate();
        long shiftBooked = metricsDao.countShiftEventsByType(
            poolId,
            ShiftReservationEventType.BOOKED,
            fromDate,
            toDate
        );
        long shiftCompleted = metricsDao.countShiftEventsByType(
            poolId,
            ShiftReservationEventType.COMPLETED,
            fromDate,
            toDate
        );
        long noShows = metricsDao.countShiftEventsByType(
            poolId,
            ShiftReservationEventType.NO_SHOW,
            fromDate,
            toDate
        );
        long ridersActive = metricsDao.countRidersActiveInPool(poolId);
        long ridersOnShift = shiftReservationDao.findCheckedInActiveForPool(poolId, LocalDateTime.now()).size();
        long delivered = metricsDao.countDeliveredByPoolBetween(poolId, window.start(), window.end());

        return new PoolAdminCapacityDTO(
            shiftBooked,
            shiftCompleted,
            MetricsMath.ratio(shiftCompleted, shiftBooked),
            noShows,
            ridersActive,
            metricsDao.countRidersCashBlockedInPool(poolId),
            ridersOnShift,
            MetricsMath.ratio(delivered, ridersActive)
        );
    }

    private PoolAdminQualityDTO buildQuality(long poolId, MetricsWindow window) {
        List<BusinessQualityRowDTO> rows = new ArrayList<>();
        for (Object[] row : metricsDao.businessQualityAggregates(poolId, window.start(), window.end())) {
            long businessId = row[0] instanceof Number n ? n.longValue() : 0L;
            String name = row[1] != null ? row[1].toString() : "";
            long delivered = row[2] instanceof Number n ? n.longValue() : 0L;
            long cancelled = row[3] instanceof Number n ? n.longValue() : 0L;
            long geocodeFailed = row[4] instanceof Number n ? n.longValue() : 0L;

            Double avgTotal = MetricsMath.average(
                metricsDao.totalDeliveryDurationsMinutes(businessId, window.start(), window.end())
            );

            rows.add(new BusinessQualityRowDTO(
                businessId,
                name,
                delivered,
                cancelled,
                MetricsMath.ratio(delivered, delivered + cancelled),
                avgTotal,
                metricsDao.countAbandonedByBusiness(businessId, window.start(), window.end()),
                geocodeFailed
            ));
        }
        return new PoolAdminQualityDTO(rows);
    }

    private PoolAdminEquityDTO buildEquity(long poolId, MetricsWindow window) {
        long poolDelivered = metricsDao.countDeliveredByPoolBetween(poolId, window.start(), window.end());
        List<BusinessEquityRowDTO> rows = new ArrayList<>();

        try {
            RiderPaySnapshot snapshot = riderPayService.compute(
                poolId,
                window.start(),
                window.end(),
                window.liquidationId()
            );
            BigDecimal poolTotal = snapshot.poolTotalCost() != null ? snapshot.poolTotalCost() : BigDecimal.ZERO;
            for (RiderPaySnapshot.BusinessCostLine line : snapshot.businesses()) {
                Double usageShare = MetricsMath.ratio(line.deliveriesCount(), poolDelivered);
                Double costShare = null;
                if (poolTotal.compareTo(BigDecimal.ZERO) > 0 && line.totalCost() != null) {
                    costShare = line.totalCost()
                        .divide(poolTotal, 4, java.math.RoundingMode.HALF_UP)
                        .doubleValue();
                }
                rows.add(new BusinessEquityRowDTO(
                    line.businessId(),
                    line.businessName(),
                    line.deliveriesCount(),
                    usageShare,
                    line.totalCost() != null ? line.totalCost() : BigDecimal.ZERO,
                    costShare
                ));
            }
        } catch (RuntimeException ignored) {
            rows = List.of();
        }

        Double topShare = rows.stream()
            .map(BusinessEquityRowDTO::usageSharePct)
            .filter(v -> v != null)
            .max(Comparator.naturalOrder())
            .orElse(null);

        return new PoolAdminEquityDTO(rows, topShare, poolDelivered);
    }

    private PoolAdminFinancialDTO buildFinancial(long poolId, MetricsWindow window) {
        BigDecimal poolTotalCost = BigDecimal.ZERO;
        List<BusinessEquityRowDTO> balances = new ArrayList<>();

        try {
            RiderPaySnapshot snapshot = riderPayService.compute(
                poolId,
                window.start(),
                window.end(),
                window.liquidationId()
            );
            poolTotalCost = snapshot.poolTotalCost() != null ? snapshot.poolTotalCost() : BigDecimal.ZERO;
            for (RiderPaySnapshot.BusinessCostLine line : snapshot.businesses()) {
                balances.add(new BusinessEquityRowDTO(
                    line.businessId(),
                    line.businessName(),
                    line.deliveriesCount(),
                    null,
                    line.totalCost() != null ? line.totalCost() : BigDecimal.ZERO,
                    null
                ));
            }
        } catch (RuntimeException ignored) {
            poolTotalCost = BigDecimal.ZERO;
        }

        CashBalanceSnapshot cashSnapshot = cashBalanceService.compute(
            poolId,
            window.start(),
            window.end(),
            window.liquidationId()
        );

        return new PoolAdminFinancialDTO(
            poolTotalCost,
            metricsDao.sumPenaltiesInPoolBetween(poolId, window.start(), window.end()),
            cashSnapshot.poolCashCollectedTotal(),
            cashSnapshot.poolCashSettledConfirmedTotal(),
            metricsDao.countPendingCompensationCycles(poolId),
            metricsDao.countRidersCashBlockedInPool(poolId),
            balances
        );
    }

    private PoolAdminGovernanceDTO buildGovernance(Pool pool, MetricsWindow window) {
        long poolId = pool.getId();
        long ordersOutsideRadius = 0L;
        if (pool.getCenterLatitude() != null
            && pool.getCenterLongitude() != null
            && pool.getOperationRadiusMeters() != null
            && pool.getOperationRadiusMeters() > 0) {
            ordersOutsideRadius = metricsDao.countOrdersOutsideRadius(
                poolId,
                pool.getCenterLatitude(),
                pool.getCenterLongitude(),
                pool.getOperationRadiusMeters(),
                window.start(),
                window.end()
            );
        }

        return new PoolAdminGovernanceDTO(
            metricsDao.countJoinRequestsByStatus(poolId, PoolJoinRequestStatus.PENDING),
            metricsDao.countJoinRequestsByStatus(poolId, PoolJoinRequestStatus.ACCEPTED),
            metricsDao.countJoinRequestsByStatus(poolId, PoolJoinRequestStatus.REJECTED),
            metricsDao.countBusinessesInPool(poolId),
            riderJpaDao.findByPoolIdOrdered(poolId).size(),
            pool.getMaxBusinesses(),
            pool.getMaxRiders(),
            0L,
            metricsDao.countComplianceEventsByPool(
                poolId,
                ComplianceEventCode.POOL_REMOVAL_FRAUD,
                window.start(),
                window.end()
            ),
            ordersOutsideRadius
        );
    }
}
