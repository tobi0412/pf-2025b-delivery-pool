package ar.edu.itba.backend.model;


import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name="riders")
public class Rider {


    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "first_name")
    private String firstName;
    private String surname;
    @Column(unique = true)
    private String email;
    private String phone;
    private String identification;

    @Enumerated(EnumType.STRING)
    private VehicleType type;

    @Column(name = "license_plate")
    private String licensePlate;
    private Boolean available;
    private Boolean active;

    @Column(name = "latitude")
    private Double latitude;

    @Column(name = "longitude")
    private Double longitude;

    /** Última actualización de GPS desde la app (§6.8.5). */
    @Column(name = "location_updated_at")
    private LocalDateTime locationUpdatedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pool_id")
    private Pool pool;

    @Column(name = "current_cash_amount", precision = 14, scale = 2)
    private BigDecimal currentCashAmount;

    @Column(name = "cash_limit", precision = 14, scale = 2)
    private BigDecimal cashLimit;

    @Column(name = "cash_settlement_blocked")
    private Boolean cashSettlementBlocked;

    @Column(name = "cash_limit_exceeded_at")
    private LocalDateTime cashLimitExceededAt;

    /** Comercio donde debe rendir durante la gracia (spec 023). */
    @Column(name = "settlement_due_business_id")
    private Long settlementDueBusinessId;

    @Column(name = "settlement_due_deadline_at")
    private LocalDateTime settlementDueDeadlineAt;

    /** Supabase auth.users.id vinculado al repartidor (SPEC §16.3). */
    @Column(name = "auth_user_id", length = 64)
    private String authUserId;

    @Column(name = "terms_accepted_at")
    private LocalDateTime termsAcceptedAt;

    @Column(name = "terms_version_accepted", length = 32)
    private String termsVersionAccepted;

    /** Token Expo Push (spec 016); nullable — assign no falla si falta. */
    @Column(name = "expo_push_token", length = 512)
    private String expoPushToken;

    @Column(name = "payout_cbu", length = 22)
    private String payoutCbu;

    @Column(name = "payout_alias", length = 64)
    private String payoutAlias;

    @Column(name = "pool_join_blocked")
    private Boolean poolJoinBlocked;

    @Column(name = "pool_join_blocked_reason", length = 64)
    private String poolJoinBlockedReason;

    @Column(name = "pool_join_blocked_at")
    private LocalDateTime poolJoinBlockedAt;

    @Column(name = "pool_join_blocked_pool_id")
    private Long poolJoinBlockedPoolId;

    @PrePersist
    void prePersist() {
        if (currentCashAmount == null) {
            currentCashAmount = BigDecimal.ZERO;
        }
        if (cashLimit == null) {
            cashLimit = new BigDecimal("500000.00");
        }
        if (cashSettlementBlocked == null) {
            cashSettlementBlocked = false;
        }
        if (poolJoinBlocked == null) {
            poolJoinBlocked = false;
        }
    }

    public Rider(){

    }

    public Rider(Long id, String firstName, String surname, String email, String phone, String identification, VehicleType type, String licensePlate, Boolean available, Boolean active, Double latitude, Double longitude) {
        this.id = id;
        this.firstName = firstName;
        this.surname = surname;
        this.email = email;
        this.phone = phone;
        this.identification = identification;
        this.type = type;
        this.licensePlate = licensePlate;
        this.available = available;
        this.active = active;
        this.latitude = latitude;
        this.longitude = longitude;
        this.currentCashAmount = BigDecimal.ZERO;
        this.cashLimit = new BigDecimal("500000.00");
        this.cashSettlementBlocked = false;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getSurname() {
        return surname;
    }

    public void setSurname(String surname) {
        this.surname = surname;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getIdentification() {
        return identification;
    }

    public void setIdentification(String identification) {
        this.identification = identification;
    }

    public VehicleType getType() {
        return type;
    }

    public void setType(VehicleType type) {
        this.type = type;
    }

    public String getLicensePlate() {
        return licensePlate;
    }

    public void setLicensePlate(String licensePlate) {
        this.licensePlate = licensePlate;
    }

    public Boolean getAvailable() {
        return available;
    }

    public void setAvailable(Boolean available) {
        this.available = available;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    public Double getLatitude() {
        return latitude;
    }

    public void setLatitude(Double latitude) {
        this.latitude = latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public void setLongitude(Double longitude) {
        this.longitude = longitude;
    }

    public LocalDateTime getLocationUpdatedAt() {
        return locationUpdatedAt;
    }

    public void setLocationUpdatedAt(LocalDateTime locationUpdatedAt) {
        this.locationUpdatedAt = locationUpdatedAt;
    }

    public Pool getPool() {
        return pool;
    }

    public void setPool(Pool pool) {
        this.pool = pool;
    }

    public BigDecimal getCurrentCashAmount() {
        return currentCashAmount;
    }

    public void setCurrentCashAmount(BigDecimal currentCashAmount) {
        this.currentCashAmount = currentCashAmount;
    }

    public BigDecimal getCashLimit() {
        return cashLimit;
    }

    public void setCashLimit(BigDecimal cashLimit) {
        this.cashLimit = cashLimit;
    }

    public Boolean getCashSettlementBlocked() {
        return cashSettlementBlocked;
    }

    public void setCashSettlementBlocked(Boolean cashSettlementBlocked) {
        this.cashSettlementBlocked = cashSettlementBlocked;
    }

    public LocalDateTime getCashLimitExceededAt() {
        return cashLimitExceededAt;
    }

    public void setCashLimitExceededAt(LocalDateTime cashLimitExceededAt) {
        this.cashLimitExceededAt = cashLimitExceededAt;
    }

    public Long getSettlementDueBusinessId() {
        return settlementDueBusinessId;
    }

    public void setSettlementDueBusinessId(Long settlementDueBusinessId) {
        this.settlementDueBusinessId = settlementDueBusinessId;
    }

    public LocalDateTime getSettlementDueDeadlineAt() {
        return settlementDueDeadlineAt;
    }

    public void setSettlementDueDeadlineAt(LocalDateTime settlementDueDeadlineAt) {
        this.settlementDueDeadlineAt = settlementDueDeadlineAt;
    }

    public String getAuthUserId() {
        return authUserId;
    }

    public void setAuthUserId(String authUserId) {
        this.authUserId = authUserId;
    }

    public LocalDateTime getTermsAcceptedAt() {
        return termsAcceptedAt;
    }

    public void setTermsAcceptedAt(LocalDateTime termsAcceptedAt) {
        this.termsAcceptedAt = termsAcceptedAt;
    }

    public String getTermsVersionAccepted() {
        return termsVersionAccepted;
    }

    public void setTermsVersionAccepted(String termsVersionAccepted) {
        this.termsVersionAccepted = termsVersionAccepted;
    }

    public String getExpoPushToken() {
        return expoPushToken;
    }

    public void setExpoPushToken(String expoPushToken) {
        this.expoPushToken = expoPushToken;
    }

    public String getPayoutCbu() {
        return payoutCbu;
    }

    public void setPayoutCbu(String payoutCbu) {
        this.payoutCbu = payoutCbu;
    }

    public String getPayoutAlias() {
        return payoutAlias;
    }

    public void setPayoutAlias(String payoutAlias) {
        this.payoutAlias = payoutAlias;
    }

    public Boolean getPoolJoinBlocked() {
        return poolJoinBlocked;
    }

    public void setPoolJoinBlocked(Boolean poolJoinBlocked) {
        this.poolJoinBlocked = poolJoinBlocked;
    }

    public String getPoolJoinBlockedReason() {
        return poolJoinBlockedReason;
    }

    public void setPoolJoinBlockedReason(String poolJoinBlockedReason) {
        this.poolJoinBlockedReason = poolJoinBlockedReason;
    }

    public LocalDateTime getPoolJoinBlockedAt() {
        return poolJoinBlockedAt;
    }

    public void setPoolJoinBlockedAt(LocalDateTime poolJoinBlockedAt) {
        this.poolJoinBlockedAt = poolJoinBlockedAt;
    }

    public Long getPoolJoinBlockedPoolId() {
        return poolJoinBlockedPoolId;
    }

    public void setPoolJoinBlockedPoolId(Long poolJoinBlockedPoolId) {
        this.poolJoinBlockedPoolId = poolJoinBlockedPoolId;
    }
}

