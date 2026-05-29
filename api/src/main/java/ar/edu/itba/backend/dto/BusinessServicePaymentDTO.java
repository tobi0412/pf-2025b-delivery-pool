package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.BusinessServicePayment;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record BusinessServicePaymentDTO(
    @JsonProperty("id") Long id,
    @JsonProperty("liquidation_id") long liquidationId,
    @JsonProperty("business_id") long businessId,
    @JsonProperty("business_name") String businessName,
    @JsonProperty("amount") BigDecimal amount,
    @JsonProperty("status") CashCompensationTransferStatus status,
    @JsonProperty("has_proof") boolean hasProof,
    @JsonProperty("proof_uploaded_at") LocalDateTime proofUploadedAt,
    @JsonProperty("reviewed_at") LocalDateTime reviewedAt,
    @JsonProperty("rejection_reason") String rejectionReason
) {
    public static BusinessServicePaymentDTO from(BusinessServicePayment payment) {
        return new BusinessServicePaymentDTO(
            payment.getId(),
            payment.getLiquidation().getId(),
            payment.getBusiness().getId(),
            payment.getBusiness().getName(),
            payment.getAmount(),
            payment.getStatus(),
            payment.hasProof(),
            payment.getProofUploadedAt(),
            payment.getReviewedAt(),
            payment.getRejectionReason()
        );
    }

    public static BusinessServicePaymentDTO pending(
        long liquidationId,
        long businessId,
        String businessName,
        BigDecimal amount
    ) {
        return new BusinessServicePaymentDTO(
            null,
            liquidationId,
            businessId,
            businessName,
            amount,
            CashCompensationTransferStatus.PENDING,
            false,
            null,
            null,
            null
        );
    }
}
