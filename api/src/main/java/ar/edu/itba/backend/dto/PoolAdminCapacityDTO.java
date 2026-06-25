package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolAdminCapacityDTO(
    @JsonProperty("shift_reserved_count") long shiftReservedCount,
    @JsonProperty("shift_completed_count") long shiftCompletedCount,
    @JsonProperty("shift_completion_rate") Double shiftCompletionRate,
    @JsonProperty("shift_no_show_count") long shiftNoShowCount,
    @JsonProperty("riders_active_count") long ridersActiveCount,
    @JsonProperty("riders_cash_blocked_count") long ridersCashBlockedCount,
    @JsonProperty("riders_on_shift_now") long ridersOnShiftNow,
    @JsonProperty("orders_per_active_rider") Double ordersPerActiveRider
) {}
