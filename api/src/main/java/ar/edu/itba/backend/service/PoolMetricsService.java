package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessOperationalMetricsDTO;
import ar.edu.itba.backend.dto.DailyCountDTO;
import ar.edu.itba.backend.dto.DistanceBucketCountDTO;
import ar.edu.itba.backend.dto.DurationBucketCountDTO;
import ar.edu.itba.backend.dto.HourlyCountDTO;
import ar.edu.itba.backend.dto.PoolHealthMetricsDTO;
import ar.edu.itba.backend.dto.PoolMetricsDTO;
import ar.edu.itba.backend.dto.PoolMetricsPeriodDTO;
import ar.edu.itba.backend.dto.WeekdayCountDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Service
public class PoolMetricsService {

    static final int ASSIGNMENT_THRESHOLD_MINUTES = 10;

    private static final List<String> DELIVERY_HISTOGRAM_LABELS = List.of(
        "0-15 min",
        "15-30 min",
        "30-45 min",
        "45-60 min",
        "60+ min"
    );

    private static final List<String> DISTANCE_BUCKET_LABELS = List.of(
        "0-2 km",
        "2-5 km",
        "5-10 km",
        "10+ km"
    );

    private final BusinessService businessService;
    private final PoolMetricsJpaDao metricsDao;
    private final LiquidationJpaDao liquidationJpaDao;
    private final PlanningMetricsService planningMetricsService;
    private final PlanningRunSnapshotJpaDao planningSnapshotDao;

    public PoolMetricsService(
        BusinessService businessService,
        PoolMetricsJpaDao metricsDao,
        LiquidationJpaDao liquidationJpaDao,
        PlanningMetricsService planningMetricsService,
        PlanningRunSnapshotJpaDao planningSnapshotDao
    ) {
        this.businessService = businessService;
        this.metricsDao = metricsDao;
        this.liquidationJpaDao = liquidationJpaDao;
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

        MetricsWindow window = resolveWindow(poolId, period, liquidationId);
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
                buildBusinessSummaryMetrics(business, window),
                null
            );
            case "charts" -> new PoolMetricsDTO(
                periodDto,
                buildBusinessChartsMetrics(business, window),
                null
            );
            case "pool" -> new PoolMetricsDTO(periodDto, null, buildPoolHealthMetrics(poolId, window));
            default -> new PoolMetricsDTO(
                periodDto,
                buildBusinessMetrics(business, window),
                buildPoolHealthMetrics(poolId, window)
            );
        };
    }

    private BusinessOperationalMetricsDTO buildBusinessSummaryMetrics(Business business, MetricsWindow window) {
        long businessId = business.getId();
        long delivered = metricsDao.countDeliveredByBusinessBetween(businessId, window.start(), window.end());
        long cancelled = metricsDao.countCancelledByBusinessBetween(businessId, window.start(), window.end());
        long poolDelivered = metricsDao.countDeliveredByPoolBetween(
            business.getPool().getId(),
            window.start(),
            window.end()
        );

        Double successRate = ratio(delivered, delivered + cancelled);
        long assignedDelivered = metricsDao.countAssignedDelivered(businessId, window.start(), window.end());
        Double assignedWithinPct = ratio(
            metricsDao.countAssignedWithinThreshold(
                businessId,
                window.start(),
                window.end(),
                ASSIGNMENT_THRESHOLD_MINUTES
            ),
            assignedDelivered
        );

        Double poolSharePct = ratio(delivered, poolDelivered);

        MetricsWindow previous = previousWindow(window);
        Long previousDelivered = null;
        Double previousSuccessRate = null;
        if (previous != null) {
            long prevDelivered = metricsDao.countDeliveredByBusinessBetween(
                businessId,
                previous.start(),
                previous.end()
            );
            long prevCancelled = metricsDao.countCancelledByBusinessBetween(
                businessId,
                previous.start(),
                previous.end()
            );
            previousDelivered = prevDelivered;
            previousSuccessRate = ratio(prevDelivered, prevDelivered + prevCancelled);
        }

        return new BusinessOperationalMetricsDTO(
            businessId,
            delivered,
            cancelled,
            successRate,
            assignedWithinPct,
            ASSIGNMENT_THRESHOLD_MINUTES,
            null,
            null,
            null,
            null,
            null,
            null,
            poolDelivered,
            poolSharePct,
            metricsDao.countGeocodeFailedCreatedBetween(businessId, window.start(), window.end()),
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            previousDelivered,
            previousSuccessRate,
            null
        );
    }

    private BusinessOperationalMetricsDTO buildBusinessChartsMetrics(Business business, MetricsWindow window) {
        long businessId = business.getId();

        List<Double> assignmentDurations = metricsDao.assignmentDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );
        List<Double> pickupDurations = metricsDao.pickupDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );
        List<Double> totalDurations = metricsDao.totalDeliveryDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );

        MetricsWindow previous = previousWindow(window);
        Double previousAvgTotal = null;
        if (previous != null) {
            previousAvgTotal = average(
                metricsDao.totalDeliveryDurationsMinutes(businessId, previous.start(), previous.end())
            );
        }

        return new BusinessOperationalMetricsDTO(
            businessId,
            0L,
            0L,
            null,
            null,
            ASSIGNMENT_THRESHOLD_MINUTES,
            average(assignmentDurations),
            median(assignmentDurations),
            average(pickupDurations),
            median(pickupDurations),
            average(totalDurations),
            median(totalDurations),
            0L,
            null,
            0L,
            mapDailyCounts(metricsDao.ordersByDay(businessId, window.start(), window.end())),
            mapHourlyCounts(metricsDao.ordersByHour(businessId, window.start(), window.end())),
            mapWeekdayCounts(metricsDao.ordersByWeekday(businessId, window.start(), window.end())),
            buildDeliveryHistogram(totalDurations),
            buildDistanceBuckets(business, businessId, window.start(), window.end()),
            null,
            null,
            previousAvgTotal
        );
    }

    private BusinessOperationalMetricsDTO buildBusinessMetrics(Business business, MetricsWindow window) {
        long businessId = business.getId();
        long delivered = metricsDao.countDeliveredByBusinessBetween(businessId, window.start(), window.end());
        long cancelled = metricsDao.countCancelledByBusinessBetween(businessId, window.start(), window.end());
        long poolDelivered = metricsDao.countDeliveredByPoolBetween(
            business.getPool().getId(),
            window.start(),
            window.end()
        );

        Double successRate = ratio(delivered, delivered + cancelled);
        long assignedDelivered = metricsDao.countAssignedDelivered(businessId, window.start(), window.end());
        Double assignedWithinPct = ratio(
            metricsDao.countAssignedWithinThreshold(
                businessId,
                window.start(),
                window.end(),
                ASSIGNMENT_THRESHOLD_MINUTES
            ),
            assignedDelivered
        );

        List<Double> assignmentDurations = metricsDao.assignmentDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );
        List<Double> pickupDurations = metricsDao.pickupDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );
        List<Double> totalDurations = metricsDao.totalDeliveryDurationsMinutes(
            businessId,
            window.start(),
            window.end()
        );

        Double poolSharePct = ratio(delivered, poolDelivered);

        MetricsWindow previous = previousWindow(window);
        Long previousDelivered = null;
        Double previousSuccessRate = null;
        Double previousAvgTotal = null;
        if (previous != null) {
            long prevDelivered = metricsDao.countDeliveredByBusinessBetween(
                businessId,
                previous.start(),
                previous.end()
            );
            long prevCancelled = metricsDao.countCancelledByBusinessBetween(
                businessId,
                previous.start(),
                previous.end()
            );
            previousDelivered = prevDelivered;
            previousSuccessRate = ratio(prevDelivered, prevDelivered + prevCancelled);
            previousAvgTotal = average(
                metricsDao.totalDeliveryDurationsMinutes(businessId, previous.start(), previous.end())
            );
        }

        return new BusinessOperationalMetricsDTO(
            businessId,
            delivered,
            cancelled,
            successRate,
            assignedWithinPct,
            ASSIGNMENT_THRESHOLD_MINUTES,
            average(assignmentDurations),
            median(assignmentDurations),
            average(pickupDurations),
            median(pickupDurations),
            average(totalDurations),
            median(totalDurations),
            poolDelivered,
            poolSharePct,
            metricsDao.countGeocodeFailedCreatedBetween(businessId, window.start(), window.end()),
            mapDailyCounts(metricsDao.ordersByDay(businessId, window.start(), window.end())),
            mapHourlyCounts(metricsDao.ordersByHour(businessId, window.start(), window.end())),
            mapWeekdayCounts(metricsDao.ordersByWeekday(businessId, window.start(), window.end())),
            buildDeliveryHistogram(totalDurations),
            buildDistanceBuckets(business, businessId, window.start(), window.end()),
            previousDelivered,
            previousSuccessRate,
            previousAvgTotal
        );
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
            planningP50 = roundOneDecimal(aggregate.avgP50Minutes());
            planningP95 = roundOneDecimal(aggregate.avgP95Minutes());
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
            ratio(shiftCompleted, shiftBooked),
            metricsDao.countRidersCashBlockedInPool(poolId),
            abandoned,
            abandoned,
            metricsDao.sumPenaltiesInPoolBetween(poolId, window.start(), window.end()),
            planningP50,
            planningP95,
            planningAt,
            planningRunsInPeriod
        );
    }

    private MetricsWindow resolveWindow(long poolId, String period, Long liquidationId) {
        String normalized = period == null ? "7d" : period.trim().toLowerCase();
        return switch (normalized) {
            case "30d" -> rollingWindow("30d", 30);
            case "liquidation" -> liquidationWindow(poolId, liquidationId);
            default -> rollingWindow("7d", 7);
        };
    }

    private MetricsWindow rollingWindow(String type, int days) {
        LocalDateTime end = LocalDateTime.now();
        LocalDateTime start = end.minusDays(days).truncatedTo(ChronoUnit.DAYS);
        return new MetricsWindow(type, start, end, null);
    }

    private MetricsWindow liquidationWindow(long poolId, Long liquidationId) {
        Liquidation liquidation;
        if (liquidationId != null) {
            liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
            if (!liquidation.getPool().getId().equals(poolId)) {
                throw new IllegalArgumentException("La liquidación no pertenece al pool");
            }
        } else {
            liquidation = liquidationJpaDao.findOpenForPool(poolId)
                .orElseGet(() -> liquidationJpaDao.findByPoolId(poolId, 1).stream()
                    .findFirst()
                    .orElseThrow(NotFoundException::new));
        }
        return new MetricsWindow(
            "liquidation",
            liquidation.getPeriodStart(),
            liquidation.getPeriodEnd(),
            liquidation.getId()
        );
    }

    private MetricsWindow previousWindow(MetricsWindow current) {
        if ("liquidation".equals(current.type())) {
            return null;
        }
        long days = "30d".equals(current.type()) ? 30L : 7L;
        LocalDateTime prevEnd = current.start().minusSeconds(1);
        LocalDateTime prevStart = prevEnd.minusDays(days).truncatedTo(ChronoUnit.DAYS);
        return new MetricsWindow(current.type() + "_previous", prevStart, prevEnd, null);
    }

    private List<DailyCountDTO> mapDailyCounts(List<Object[]> rows) {
        List<DailyCountDTO> result = new ArrayList<>();
        for (Object[] row : rows) {
            LocalDate date = toLocalDate(row[0]);
            long count = row[1] instanceof Number n ? n.longValue() : 0L;
            if (date != null) {
                result.add(new DailyCountDTO(date, count));
            }
        }
        return result;
    }

    private List<HourlyCountDTO> mapHourlyCounts(List<Object[]> rows) {
        List<HourlyCountDTO> result = new ArrayList<>();
        for (Object[] row : rows) {
            int hour = row[0] instanceof Number n ? n.intValue() : 0;
            long count = row[1] instanceof Number n ? n.longValue() : 0L;
            result.add(new HourlyCountDTO(hour, count));
        }
        return result;
    }

    private List<WeekdayCountDTO> mapWeekdayCounts(List<Object[]> rows) {
        List<WeekdayCountDTO> result = new ArrayList<>();
        for (Object[] row : rows) {
            int weekday = row[0] instanceof Number n ? n.intValue() : 0;
            long count = row[1] instanceof Number n ? n.longValue() : 0L;
            result.add(new WeekdayCountDTO(weekday, count));
        }
        return result;
    }

    private List<DurationBucketCountDTO> buildDeliveryHistogram(List<Double> minutes) {
        long[] buckets = new long[DELIVERY_HISTOGRAM_LABELS.size()];
        for (double minutesValue : minutes) {
            int idx;
            if (minutesValue < 15) {
                idx = 0;
            } else if (minutesValue < 30) {
                idx = 1;
            } else if (minutesValue < 45) {
                idx = 2;
            } else if (minutesValue < 60) {
                idx = 3;
            } else {
                idx = 4;
            }
            buckets[idx]++;
        }
        List<DurationBucketCountDTO> result = new ArrayList<>();
        for (int i = 0; i < DELIVERY_HISTOGRAM_LABELS.size(); i++) {
            result.add(new DurationBucketCountDTO(DELIVERY_HISTOGRAM_LABELS.get(i), buckets[i]));
        }
        return result;
    }

    private List<DistanceBucketCountDTO> buildDistanceBuckets(
        Business business,
        long businessId,
        LocalDateTime start,
        LocalDateTime end
    ) {
        long[] buckets = new long[DISTANCE_BUCKET_LABELS.size()];
        if (business.getLatitude() == null || business.getLongitude() == null) {
            return emptyDistanceBuckets();
        }
        List<Object[]> rows = distanceRows(
            businessId,
            business.getLatitude(),
            business.getLongitude(),
            start,
            end
        );
        for (Object[] row : rows) {
            double meters = row[0] instanceof Number n ? n.doubleValue() : 0;
            double km = meters / 1000.0;
            int idx;
            if (km < 2) {
                idx = 0;
            } else if (km < 5) {
                idx = 1;
            } else if (km < 10) {
                idx = 2;
            } else {
                idx = 3;
            }
            buckets[idx]++;
        }
        List<DistanceBucketCountDTO> result = new ArrayList<>();
        for (int i = 0; i < DISTANCE_BUCKET_LABELS.size(); i++) {
            result.add(new DistanceBucketCountDTO(DISTANCE_BUCKET_LABELS.get(i), buckets[i]));
        }
        return result;
    }

    private List<Object[]> distanceRows(
        long businessId,
        double businessLat,
        double businessLon,
        LocalDateTime start,
        LocalDateTime end
    ) {
        List<?> raw = metricsDao.distanceMetersFromBusiness(
            businessId,
            businessLat,
            businessLon,
            start,
            end
        );
        List<Object[]> normalized = new ArrayList<>();
        for (Object row : raw) {
            if (row instanceof Object[] arr) {
                normalized.add(arr);
            } else if (row instanceof Number number) {
                normalized.add(new Object[] { number });
            }
        }
        return normalized;
    }

    private List<DistanceBucketCountDTO> emptyDistanceBuckets() {
        List<DistanceBucketCountDTO> result = new ArrayList<>();
        for (String label : DISTANCE_BUCKET_LABELS) {
            result.add(new DistanceBucketCountDTO(label, 0L));
        }
        return result;
    }

    private static LocalDate toLocalDate(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDate localDate) {
            return localDate;
        }
        if (value instanceof Date sqlDate) {
            return sqlDate.toLocalDate();
        }
        if (value instanceof java.util.Date utilDate) {
            return new Date(utilDate.getTime()).toLocalDate();
        }
        return LocalDate.parse(value.toString());
    }

    private static Double ratio(long numerator, long denominator) {
        if (denominator <= 0) {
            return null;
        }
        return BigDecimal.valueOf(numerator)
            .divide(BigDecimal.valueOf(denominator), 4, RoundingMode.HALF_UP)
            .doubleValue();
    }

    private static Double average(List<Double> values) {
        if (values.isEmpty()) {
            return null;
        }
        double sum = 0;
        for (double value : values) {
            sum += value;
        }
        return BigDecimal.valueOf(sum / values.size()).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static Double roundOneDecimal(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static Double median(List<Double> values) {
        if (values.isEmpty()) {
            return null;
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int mid = sorted.size() / 2;
        if (sorted.size() % 2 == 0) {
            return BigDecimal.valueOf((sorted.get(mid - 1) + sorted.get(mid)) / 2.0)
                .setScale(1, RoundingMode.HALF_UP)
                .doubleValue();
        }
        return BigDecimal.valueOf(sorted.get(mid)).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private record MetricsWindow(String type, LocalDateTime start, LocalDateTime end, Long liquidationId) {}
}
