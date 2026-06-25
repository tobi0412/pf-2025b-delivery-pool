package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record BusinessOperationalMetricsDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("cancelled_count") long cancelledCount,
    @JsonProperty("success_rate") Double successRate,
    @JsonProperty("assigned_within_threshold_pct") Double assignedWithinThresholdPct,
    @JsonProperty("assignment_threshold_minutes") int assignmentThresholdMinutes,
    @JsonProperty("avg_assignment_minutes") Double avgAssignmentMinutes,
    @JsonProperty("median_assignment_minutes") Double medianAssignmentMinutes,
    @JsonProperty("avg_pickup_minutes") Double avgPickupMinutes,
    @JsonProperty("median_pickup_minutes") Double medianPickupMinutes,
    @JsonProperty("avg_total_delivery_minutes") Double avgTotalDeliveryMinutes,
    @JsonProperty("median_total_delivery_minutes") Double medianTotalDeliveryMinutes,
    @JsonProperty("pool_delivered_count") long poolDeliveredCount,
    @JsonProperty("pool_share_pct") Double poolSharePct,
    @JsonProperty("geocode_failed_count") long geocodeFailedCount,
    @JsonProperty("orders_by_day") List<DailyCountDTO> ordersByDay,
    @JsonProperty("orders_by_hour") List<HourlyCountDTO> ordersByHour,
    @JsonProperty("orders_by_weekday") List<WeekdayCountDTO> ordersByWeekday,
    @JsonProperty("delivery_minutes_histogram") List<DurationBucketCountDTO> deliveryMinutesHistogram,
    @JsonProperty("distance_buckets") List<DistanceBucketCountDTO> distanceBuckets,
    @JsonProperty("previous_delivered_count") Long previousDeliveredCount,
    @JsonProperty("previous_success_rate") Double previousSuccessRate,
    @JsonProperty("previous_avg_total_delivery_minutes") Double previousAvgTotalDeliveryMinutes,
    @JsonProperty("cancelled_before_assignment_count") long cancelledBeforeAssignmentCount,
    @JsonProperty("cancelled_after_assignment_count") long cancelledAfterAssignmentCount,
    @JsonProperty("peak_hour_coverage_pct") Double peakHourCoveragePct
) {}
