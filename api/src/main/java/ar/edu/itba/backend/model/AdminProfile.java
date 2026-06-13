package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "admin_profiles",
    uniqueConstraints = @UniqueConstraint(name = "uk_admin_profiles_auth_user_id", columnNames = "auth_user_id")
)
public class AdminProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "auth_user_id", length = 64, nullable = false)
    private String authUserId;

    private String email;

    private String name;

    @Column(name = "payout_cbu", length = 22)
    private String payoutCbu;

    @Column(name = "payout_alias", length = 64)
    private String payoutAlias;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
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

    public String getAuthUserId() {
        return authUserId;
    }

    public void setAuthUserId(String authUserId) {
        this.authUserId = authUserId;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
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
}
