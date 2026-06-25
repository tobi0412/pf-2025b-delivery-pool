package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessOperationalMetricsDTO;
import ar.edu.itba.backend.dto.DailyCountDTO;
import ar.edu.itba.backend.dto.DistanceBucketCountDTO;
import ar.edu.itba.backend.dto.DurationBucketCountDTO;
import ar.edu.itba.backend.dto.HourlyCountDTO;
import ar.edu.itba.backend.dto.WeekdayCountDTO;
import ar.edu.itba.backend.metrics.MetricsMath;
import ar.edu.itba.backend.metrics.MetricsWindow;
import ar.edu.itba.backend.metrics.MetricsWindowResolver;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Component
public class BusinessOperationalMetricsBuilder {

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

    private final PoolMetricsJpaDao metricsDao;
    private final MetricsWindowResolver windowResolver;

    public BusinessOperationalMetricsBuilder(PoolMetricsJpaDao metricsDao, MetricsWindowResolver windowResolver) {
        this.metricsDao = metricsDao;
        this.windowResolver = windowResolver;
    }

    public BusinessOperationalMetricsDTO buildSummary(Business business, MetricsWindow window) {
        long businessId = business.getId();
        long delivered = metricsDao.countDeliveredByBusinessBetween(businessId, window.start(), window.end());
        long cancelled = metricsDao.countCancelledByBusinessBetween(businessId, window.start(), window.end());
        long poolDelivered = metricsDao.countDeliveredByPoolBetween(
            business.getPool().getId(),
            window.start(),
            window.end()
        );

        Double successRate = MetricsMath.ratio(delivered, delivered + cancelled);
        long assignedDelivered = metricsDao.countAssignedDelivered(businessId, window.start(), window.end());
        Double assignedWithinPct = MetricsMath.ratio(
            metricsDao.countAssignedWithinThreshold(
                businessId,
                window.start(),
                window.end(),
                ASSIGNMENT_THRESHOLD_MINUTES
            ),
            assignedDelivered
        );

        Double poolSharePct = MetricsMath.ratio(delivered, poolDelivered);
        long cancelledBefore = metricsDao.countCancelledBeforeAssignment(businessId, window.start(), window.end());
        long cancelledAfter = metricsDao.countCancelledAfterAssignment(businessId, window.start(), window.end());
        Double peakCoverage = MetricsMath.ratio(
            metricsDao.countPeakHourOrdersAssigned(businessId, window.start(), window.end()),
            metricsDao.countPeakHourOrdersCreated(businessId, window.start(), window.end())
        );

        MetricsWindow previous = windowResolver.previousWindow(window);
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
            previousSuccessRate = MetricsMath.ratio(prevDelivered, prevDelivered + prevCancelled);
        }

        return operationalShell(
            businessId,
            delivered,
            cancelled,
            successRate,
            assignedWithinPct,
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
            null,
            cancelledBefore,
            cancelledAfter,
            peakCoverage
        );
    }

    public BusinessOperationalMetricsDTO buildCharts(Business business, MetricsWindow window) {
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

        MetricsWindow previous = windowResolver.previousWindow(window);
        Double previousAvgTotal = null;
        if (previous != null) {
            previousAvgTotal = MetricsMath.average(
                metricsDao.totalDeliveryDurationsMinutes(businessId, previous.start(), previous.end())
            );
        }

        return operationalShell(
            businessId,
            0L,
            0L,
            null,
            null,
            MetricsMath.average(assignmentDurations),
            MetricsMath.median(assignmentDurations),
            MetricsMath.average(pickupDurations),
            MetricsMath.median(pickupDurations),
            MetricsMath.average(totalDurations),
            MetricsMath.median(totalDurations),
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
            previousAvgTotal,
            0L,
            0L,
            null
        );
    }

    public BusinessOperationalMetricsDTO buildFull(Business business, MetricsWindow window) {
        BusinessOperationalMetricsDTO summary = buildSummary(business, window);
        BusinessOperationalMetricsDTO charts = buildCharts(business, window);
        return merge(summary, charts);
    }

    public BusinessOperationalMetricsDTO merge(
        BusinessOperationalMetricsDTO summary,
        BusinessOperationalMetricsDTO charts
    ) {
        return operationalShell(
            summary.businessId(),
            summary.deliveredCount(),
            summary.cancelledCount(),
            summary.successRate(),
            summary.assignedWithinThresholdPct(),
            charts.avgAssignmentMinutes(),
            charts.medianAssignmentMinutes(),
            charts.avgPickupMinutes(),
            charts.medianPickupMinutes(),
            charts.avgTotalDeliveryMinutes(),
            charts.medianTotalDeliveryMinutes(),
            summary.poolDeliveredCount(),
            summary.poolSharePct(),
            summary.geocodeFailedCount(),
            charts.ordersByDay(),
            charts.ordersByHour(),
            charts.ordersByWeekday(),
            charts.deliveryMinutesHistogram(),
            charts.distanceBuckets(),
            summary.previousDeliveredCount(),
            summary.previousSuccessRate(),
            charts.previousAvgTotalDeliveryMinutes(),
            summary.cancelledBeforeAssignmentCount(),
            summary.cancelledAfterAssignmentCount(),
            summary.peakHourCoveragePct()
        );
    }

    private BusinessOperationalMetricsDTO operationalShell(
        long businessId,
        long delivered,
        long cancelled,
        Double successRate,
        Double assignedWithinPct,
        Double avgAssignment,
        Double medianAssignment,
        Double avgPickup,
        Double medianPickup,
        Double avgTotal,
        Double medianTotal,
        long poolDelivered,
        Double poolSharePct,
        long geocodeFailed,
        List<DailyCountDTO> ordersByDay,
        List<HourlyCountDTO> ordersByHour,
        List<WeekdayCountDTO> ordersByWeekday,
        List<DurationBucketCountDTO> deliveryHistogram,
        List<DistanceBucketCountDTO> distanceBuckets,
        Long previousDelivered,
        Double previousSuccessRate,
        Double previousAvgTotal,
        long cancelledBefore,
        long cancelledAfter,
        Double peakCoverage
    ) {
        return new BusinessOperationalMetricsDTO(
            businessId,
            delivered,
            cancelled,
            successRate,
            assignedWithinPct,
            ASSIGNMENT_THRESHOLD_MINUTES,
            avgAssignment,
            medianAssignment,
            avgPickup,
            medianPickup,
            avgTotal,
            medianTotal,
            poolDelivered,
            poolSharePct,
            geocodeFailed,
            ordersByDay,
            ordersByHour,
            ordersByWeekday,
            deliveryHistogram,
            distanceBuckets,
            previousDelivered,
            previousSuccessRate,
            previousAvgTotal,
            cancelledBefore,
            cancelledAfter,
            peakCoverage
        );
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

    public List<HourlyCountDTO> mapHourlyCountsPublic(List<Object[]> rows) {
        return mapHourlyCounts(rows);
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
        List<?> raw = metricsDao.distanceMetersFromBusiness(
            businessId,
            business.getLatitude(),
            business.getLongitude(),
            start,
            end
        );
        for (Object row : raw) {
            double meters = row instanceof Number n ? n.doubleValue() : 0;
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
}
