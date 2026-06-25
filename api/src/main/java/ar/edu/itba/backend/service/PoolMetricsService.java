package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolHealthMetricsDTO;
import ar.edu.itba.backend.dto.PoolMetricsDTO;
import ar.edu.itba.backend.dto.PoolMetricsPeriodDTO;
import ar.edu.itba.backend.metrics.MetricsMath;
import ar.edu.itba.backend.metrics.MetricsWindow;
import ar.edu.itba.backend.metrics.MetricsWindowResolver;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Service
public class PoolMetricsService {

    private final BusinessService businessService;
    private final MetricsWindowResolver windowResolver;
    private final BusinessOperationalMetricsBuilder operationalBuilder;
    private final PoolMetricsJpaDao metricsDao;
    private final PlanningMetricsService planningMetricsService;
    private final PlanningRunSnapshotJpaDao planningSnapshotDao;

    public PoolMetricsService(
        BusinessService businessService,
        MetricsWindowResolver windowResolver,
        BusinessOperationalMetricsBuilder operationalBuilder,
        PoolMetricsJpaDao metricsDao,
        PlanningMetricsService planningMetricsService,
        PlanningRunSnapshotJpaDao planningSnapshotDao
    ) {
        this.businessService = businessService;
        this.windowResolver = windowResolver;
        this.operationalBuilder = operationalBuilder;
        this.metricsDao = metricsDao;
        this.planningMetricsService = planningMetricsService;
        this.planningSnapshotDao = planningSnapshotDao;
    }

    @Transactional(readOnly = true)
    public PoolMetricsDTO buildMetrics(
        long poolId,
        long businessId,
        String period,
        Long liquidationId,
        String part,
        Authentication authentication
    ) {
        Business business = businessService.getByIdForAuthUser(businessId, AuthUserIds.jwtSubject(authentication));
        if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El comercio no pertenece al pool indicado");
        }

        MetricsWindow window = windowResolver.resolve(poolId, period, liquidationId);
        PoolMetricsPeriodDTO periodDto = new PoolMetricsPeriodDTO(
            window.type(),
            window.start(),
            window.end(),
            window.liquidationId()
        );

        String normalizedPart = part == null ? "" : part.trim().toLowerCase();
        return switch (normalizedPart) {
            case "summary" -> new PoolMetricsDTO(
                periodDto,
                operationalBuilder.buildSummary(business, window),
                null
            );
            case "charts" -> new PoolMetricsDTO(
                periodDto,
                operationalBuilder.buildCharts(business, window),
                null
            );
            case "pool" -> new PoolMetricsDTO(periodDto, null, buildPoolHealthMetrics(poolId, window));
            default -> new PoolMetricsDTO(
                periodDto,
                operationalBuilder.buildFull(business, window),
                buildPoolHealthMetrics(poolId, window)
            );
        };
    }

    private PoolHealthMetricsDTO buildPoolHealthMetrics(long poolId, MetricsWindow window) {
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

        long abandoned = metricsDao.countComplianceEvents(
            poolId,
            ComplianceEventCode.ORDER_ABANDONED,
            window.start(),
            window.end()
        );

        Double planningP50 = null;
        Double planningP95 = null;
        LocalDateTime planningAt = null;
        long planningRunsInPeriod = 0L;

        var periodAggregate = planningSnapshotDao.aggregateBetween(poolId, window.start(), window.end());
        if (periodAggregate.isPresent()) {
            var aggregate = periodAggregate.get();
            planningP50 = MetricsMath.roundOneDecimal(aggregate.avgP50Minutes());
            planningP95 = MetricsMath.roundOneDecimal(aggregate.avgP95Minutes());
            planningAt = aggregate.latestCompletedAt();
            planningRunsInPeriod = aggregate.runsCount();
        } else {
            var planningRun = planningMetricsService.getLastRun(poolId);
            if (planningRun.isPresent()) {
                planningP50 = planningRun.get().pendingWaitP50Minutes();
                planningP95 = planningRun.get().pendingWaitP95Minutes();
                planningAt = planningRun.get().completedAt();
            }
        }

        return new PoolHealthMetricsDTO(
            metricsDao.countDeliveredByPoolBetween(poolId, window.start(), window.end()),
            metricsDao.countCancelledByPoolBetween(poolId, window.start(), window.end()),
            shiftBooked,
            shiftCompleted,
            MetricsMath.ratio(shiftCompleted, shiftBooked),
            metricsDao.countRidersCashBlockedInPool(poolId),
            abandoned,
            0L,
            metricsDao.sumPenaltiesInPoolBetween(poolId, window.start(), window.end()),
            planningP50,
            planningP95,
            planningAt,
            planningRunsInPeriod
        );
    }
}
