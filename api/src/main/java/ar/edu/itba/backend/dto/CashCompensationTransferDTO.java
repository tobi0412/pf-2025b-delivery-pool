package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.CashCompensationTransfer;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record CashCompensationTransferDTO(
    @JsonProperty("id")
    long id,
    @JsonProperty("cycle_id")
    long cycleId,
    @JsonProperty("business_id")
    long businessId,
    @JsonProperty("business_name")
    String businessName,
    @JsonProperty("direction")
    CashCompensationTransferDirection direction,
    @JsonProperty("amount")
    BigDecimal amount,
    @JsonProperty("status")
    CashCompensationTransferStatus status,
    @JsonProperty("cash_origin_total")
    BigDecimal cashOriginTotal,
    @JsonProperty("cash_destination_total")
    BigDecimal cashDestinationTotal,
    @JsonProperty("net_balance")
    BigDecimal netBalance,
    @JsonProperty("has_proof")
    boolean hasProof,
    @JsonProperty("proof_uploaded_at")
    LocalDateTime proofUploadedAt,
    @JsonProperty("reviewed_at")
    LocalDateTime reviewedAt,
    @JsonProperty("rejection_reason")
    String rejectionReason,
    @JsonProperty("admin_notes")
    String adminNotes,
    @JsonProperty("proof_deadline_at")
    LocalDateTime proofDeadlineAt
) {
    public static CashCompensationTransferDTO from(
        CashCompensationTransfer transfer,
        CashBalanceSnapshot.CashBalanceLine balanceLine,
        LocalDateTime proofDeadlineAt
    ) {
        return new CashCompensationTransferDTO(
            transfer.getId(),
            transfer.getCycle().getId(),
            transfer.getBusiness().getId(),
            transfer.getBusiness().getName(),
            transfer.getDirection(),
            transfer.getAmount(),
            transfer.getStatus(),
            balanceLine != null ? balanceLine.cashOriginTotal() : null,
            balanceLine != null ? balanceLine.cashDestinationTotal() : null,
            balanceLine != null ? balanceLine.netBalance() : null,
            transfer.getProofStorageKey() != null && !transfer.getProofStorageKey().isBlank(),
            transfer.getProofUploadedAt(),
            transfer.getReviewedAt(),
            transfer.getRejectionReason(),
            transfer.getAdminNotes(),
            proofDeadlineAt
        );
    }
}
