package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "pools")
public class Pool {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @Column(name = "admin_business_id")
    private Long adminBusinessId;

    @Column(name = "cash_limit_default", precision = 14, scale = 2)
    private BigDecimal cashLimitDefault;

    @Column(name = "operation_radius_meters")
    private Integer operationRadiusMeters;

    /** Centro del área operativa del pool (ancla para radio y filtros geográficos). */
    @Column(name = "center_latitude")
    private Double centerLatitude;

    @Column(name = "center_longitude")
    private Double centerLongitude;

    private Boolean active;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public Pool() {
    }

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
        if (active == null) {
            active = true;
        }
        if (cashLimitDefault == null) {
            cashLimitDefault = new BigDecimal("500000.00");
        }
        if (operationRadiusMeters == null) {
            operationRadiusMeters = 50_000;
        }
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

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Long getAdminBusinessId() {
        return adminBusinessId;
    }

    public void setAdminBusinessId(Long adminBusinessId) {
        this.adminBusinessId = adminBusinessId;
    }

    public BigDecimal getCashLimitDefault() {
        return cashLimitDefault;
    }

    public void setCashLimitDefault(BigDecimal cashLimitDefault) {
        this.cashLimitDefault = cashLimitDefault;
    }

    public Integer getOperationRadiusMeters() {
        return operationRadiusMeters;
    }

    public void setOperationRadiusMeters(Integer operationRadiusMeters) {
        this.operationRadiusMeters = operationRadiusMeters;
    }

    public Double getCenterLatitude() {
        return centerLatitude;
    }

    public void setCenterLatitude(Double centerLatitude) {
        this.centerLatitude = centerLatitude;
    }

    public Double getCenterLongitude() {
        return centerLongitude;
    }

    public void setCenterLongitude(Double centerLongitude) {
        this.centerLongitude = centerLongitude;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
