package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "rider_payouts",
    uniqueConstraints = @UniqueConstraint(name = "uq_rider_payout_liq_rider", columnNames = {"liquidation_id", "rider_id"})
)
public class RiderPayout {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "liquidation_id")
    private Liquidation liquidation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rider_id")
    private Rider rider;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private RiderPayoutStatus status;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "paid_by_auth_user_id", length = 128)
    private String paidByAuthUserId;

    @Column(name = "proof_storage_key", length = 512)
    private String proofStorageKey;

    @Column(name = "proof_content_type", length = 128)
    private String proofContentType;

    @Column(name = "proof_uploaded_at")
    private LocalDateTime proofUploadedAt;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (status == null) {
            status = RiderPayoutStatus.PENDING;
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

    public Rider getRider() {
        return rider;
    }

    public void setRider(Rider rider) {
        this.rider = rider;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public RiderPayoutStatus getStatus() {
        return status;
    }

    public void setStatus(RiderPayoutStatus status) {
        this.status = status;
    }

    public LocalDateTime getPaidAt() {
        return paidAt;
    }

    public void setPaidAt(LocalDateTime paidAt) {
        this.paidAt = paidAt;
    }

    public String getPaidByAuthUserId() {
        return paidByAuthUserId;
    }

    public void setPaidByAuthUserId(String paidByAuthUserId) {
        this.paidByAuthUserId = paidByAuthUserId;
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

    public boolean hasProof() {
        return proofStorageKey != null && !proofStorageKey.isBlank();
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
