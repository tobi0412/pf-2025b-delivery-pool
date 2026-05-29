package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "business_service_payments",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_business_service_payment_liq_biz",
        columnNames = {"liquidation_id", "business_id"}
    )
)
public class BusinessServicePayment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "liquidation_id")
    private Liquidation liquidation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "business_id")
    private Business business;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private CashCompensationTransferStatus status;

    @Column(name = "proof_storage_key", length = 512)
    private String proofStorageKey;

    @Column(name = "proof_content_type", length = 128)
    private String proofContentType;

    @Column(name = "proof_uploaded_at")
    private LocalDateTime proofUploadedAt;

    @Column(name = "proof_uploaded_by_auth_user_id", length = 128)
    private String proofUploadedByAuthUserId;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @Column(name = "reviewed_by_auth_user_id", length = 128)
    private String reviewedByAuthUserId;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (status == null) {
            status = CashCompensationTransferStatus.PENDING;
        }
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public Liquidation getLiquidation() {
        return liquidation;
    }

    public void setLiquidation(Liquidation liquidation) {
        this.liquidation = liquidation;
    }

    public Business getBusiness() {
        return business;
    }

    public void setBusiness(Business business) {
        this.business = business;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public CashCompensationTransferStatus getStatus() {
        return status;
    }

    public void setStatus(CashCompensationTransferStatus status) {
        this.status = status;
    }

    public String getProofStorageKey() {
        return proofStorageKey;
    }

    public void setProofStorageKey(String proofStorageKey) {
        this.proofStorageKey = proofStorageKey;
    }

    public String getProofContentType() {
        return proofContentType;
    }

    public void setProofContentType(String proofContentType) {
        this.proofContentType = proofContentType;
    }

    public LocalDateTime getProofUploadedAt() {
        return proofUploadedAt;
    }

    public void setProofUploadedAt(LocalDateTime proofUploadedAt) {
        this.proofUploadedAt = proofUploadedAt;
    }

    public String getProofUploadedByAuthUserId() {
        return proofUploadedByAuthUserId;
    }

    public void setProofUploadedByAuthUserId(String proofUploadedByAuthUserId) {
        this.proofUploadedByAuthUserId = proofUploadedByAuthUserId;
    }

    public LocalDateTime getReviewedAt() {
        return reviewedAt;
    }

    public void setReviewedAt(LocalDateTime reviewedAt) {
        this.reviewedAt = reviewedAt;
    }

    public String getReviewedByAuthUserId() {
        return reviewedByAuthUserId;
    }

    public void setReviewedByAuthUserId(String reviewedByAuthUserId) {
        this.reviewedByAuthUserId = reviewedByAuthUserId;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public boolean hasProof() {
        return proofStorageKey != null && !proofStorageKey.isBlank();
    }
}
