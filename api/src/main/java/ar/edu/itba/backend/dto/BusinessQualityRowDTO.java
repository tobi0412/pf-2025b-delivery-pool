package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record BusinessQualityRowDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("business_name") String businessName,
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("cancelled_count") long cancelledCount,
    @JsonProperty("success_rate") Double successRate,
    @JsonProperty("avg_total_delivery_minutes") Double avgTotalDeliveryMinutes,
    @JsonProperty("orders_abandoned_count") long ordersAbandonedCount,
    @JsonProperty("geocode_failed_count") long geocodeFailedCount
) {}
