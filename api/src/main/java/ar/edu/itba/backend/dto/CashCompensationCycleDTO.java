package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record CashCompensationCycleDTO(
    @JsonProperty("id")
    long id,
    @JsonProperty("pool_id")
    long poolId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("status")
    CashCompensationCycleStatus status,
    @JsonProperty("reconciliation_ok")
    Boolean reconciliationOk,
    @JsonProperty("created_at")
    LocalDateTime createdAt,
    @JsonProperty("closed_at")
    LocalDateTime closedAt,
    @JsonProperty("transfers")
    List<CashCompensationTransferDTO> transfers,
    @JsonProperty("inbound_total")
    BigDecimal inboundTotal,
    @JsonProperty("outbound_total")
    BigDecimal outboundTotal,
    @JsonProperty("inbound_approved_count")
    long inboundApprovedCount,
    @JsonProperty("inbound_total_count")
    long inboundTotalCount,
    @JsonProperty("outbound_paid_count")
    long outboundPaidCount,
    @JsonProperty("outbound_total_count")
    long outboundTotalCount
) {
}
