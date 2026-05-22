package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "cash_compensation_transfers")
public class CashCompensationTransfer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cycle_id")
    private CashCompensationCycle cycle;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "business_id")
    private Business business;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private CashCompensationTransferDirection direction;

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

    @Column(name = "admin_notes", columnDefinition = "TEXT")
    private String adminNotes;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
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

    public void setId(Long id) {
        this.id = id;
    }

    public CashCompensationCycle getCycle() {
        return cycle;
    }

    public void setCycle(CashCompensationCycle cycle) {
        this.cycle = cycle;
    }

    public Business getBusiness() {
        return business;
    }

    public void setBusiness(Business business) {
        this.business = business;
    }

    public CashCompensationTransferDirection getDirection() {
        return direction;
    }

    public void setDirection(CashCompensationTransferDirection direction) {
        this.direction = direction;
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

    public String getAdminNotes() {
        return adminNotes;
    }

    public void setAdminNotes(String adminNotes) {
        this.adminNotes = adminNotes;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
