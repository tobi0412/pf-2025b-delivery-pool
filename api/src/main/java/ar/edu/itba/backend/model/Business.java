package ar.edu.itba.backend.model;
import jakarta.persistence.*;


@Entity
@Table(name="businesses")
public class Business{

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String email;
    private String phone;
    private String address;

    private Boolean active;

    private Double latitude;

    private Double longitude;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pool_id")
    private Pool pool;

    /** Supabase auth.users.id (UUID) del dueño del comercio */
    @Column(name = "auth_user_id", length = 64)
    private String authUserId;

    @Column(name = "terms_accepted_at")
    private java.time.LocalDateTime termsAcceptedAt;

    @Column(name = "terms_version_accepted", length = 32)
    private String termsVersionAccepted;

    @Column(name = "payout_cbu", length = 22)
    private String payoutCbu;

    @Column(name = "payout_alias", length = 64)
    private String payoutAlias;

    @Column(name = "pool_join_blocked")
    private Boolean poolJoinBlocked;

    @Column(name = "pool_join_blocked_reason", length = 64)
    private String poolJoinBlockedReason;

    @Column(name = "pool_join_blocked_at")
    private java.time.LocalDateTime poolJoinBlockedAt;

    @Column(name = "pool_join_blocked_pool_id")
    private Long poolJoinBlockedPoolId;

    public Business() {
    }

    public Business(String name, String email, String phone, String address) {
        this.name = name;
        this.email = email;
        this.phone = phone;
        this.address = address;
        this.active = true;
    }

    public Business(Long id, String name, String email, String phone, String address) {
        this(name, email, phone, address);
        this.id = id;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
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

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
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

    public Pool getPool() {
        return pool;
    }

    public void setPool(Pool pool) {
        this.pool = pool;
    }

    public String getAuthUserId() {
        return authUserId;
    }

    public void setAuthUserId(String authUserId) {
        this.authUserId = authUserId;
    }

    public java.time.LocalDateTime getTermsAcceptedAt() {
        return termsAcceptedAt;
    }

    public void setTermsAcceptedAt(java.time.LocalDateTime termsAcceptedAt) {
        this.termsAcceptedAt = termsAcceptedAt;
    }

    public String getTermsVersionAccepted() {
        return termsVersionAccepted;
    }

    public void setTermsVersionAccepted(String termsVersionAccepted) {
        this.termsVersionAccepted = termsVersionAccepted;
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

    public java.time.LocalDateTime getPoolJoinBlockedAt() {
        return poolJoinBlockedAt;
    }

    public void setPoolJoinBlockedAt(java.time.LocalDateTime poolJoinBlockedAt) {
        this.poolJoinBlockedAt = poolJoinBlockedAt;
    }

    public Long getPoolJoinBlockedPoolId() {
        return poolJoinBlockedPoolId;
    }

    public void setPoolJoinBlockedPoolId(Long poolJoinBlockedPoolId) {
        this.poolJoinBlockedPoolId = poolJoinBlockedPoolId;
    }
}

