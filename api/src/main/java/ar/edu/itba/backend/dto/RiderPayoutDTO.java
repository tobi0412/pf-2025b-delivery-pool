package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.RiderPayout;
import ar.edu.itba.backend.model.RiderPayoutStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record RiderPayoutDTO(
    @JsonProperty("id") Long id,
    @JsonProperty("liquidation_id") long liquidationId,
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("amount") BigDecimal amount,
    @JsonProperty("status") RiderPayoutStatus status,
    @JsonProperty("paid_at") LocalDateTime paidAt,
    @JsonProperty("paid_by_auth_user_id") String paidByAuthUserId,
    @JsonProperty("has_proof") boolean hasProof,
    @JsonProperty("proof_uploaded_at") LocalDateTime proofUploadedAt
) {
    public static RiderPayoutDTO pending(
        long liquidationId,
        long riderId,
        String riderName,
        BigDecimal amount
    ) {
        return new RiderPayoutDTO(
            null,
            liquidationId,
            riderId,
            riderName,
            amount,
            RiderPayoutStatus.PENDING,
            null,
            null,
            false,
            null
        );
    }

    public static RiderPayoutDTO from(RiderPayout payout, String riderName) {
        return new RiderPayoutDTO(
            payout.getId(),
            payout.getLiquidation().getId(),
            payout.getRider().getId(),
            riderName,
            payout.getAmount(),
            payout.getStatus(),
            payout.getPaidAt(),
            payout.getPaidByAuthUserId(),
            payout.hasProof(),
            payout.getProofUploadedAt()
        );
    }
}
