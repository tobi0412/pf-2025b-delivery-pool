package ar.edu.itba.backend.model;

import ar.edu.itba.backend.util.CashDefaults;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(name = "pools")
public class Pool {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @Column(name = "admin_auth_user_id", length = 64)
    private String adminAuthUserId;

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

    /** Tarifa horaria única del pool (ARS/h). Spec 008. */
    @Column(name = "hourly_rate", precision = 14, scale = 2)
    private BigDecimal hourlyRate;

    /** α — fracción del costo repartida en partes iguales entre comercios (0–1). Spec 008. */
    @Column(name = "cost_equal_share_ratio", precision = 5, scale = 4)
    private BigDecimal costEqualShareRatio;

    /** Versión del reglamento que deben aceptar al join (spec 014). */
    @Column(name = "terms_version", length = 32)
    private String termsVersion;

    @Column(name = "terms_text", columnDefinition = "TEXT")
    private String termsText;

    @Column(name = "shift_no_show_penalty_amount", precision = 14, scale = 2)
    private BigDecimal shiftNoShowPenaltyAmount;

    @Column(name = "shift_late_cancel_penalty_amount", precision = 14, scale = 2)
    private BigDecimal shiftLateCancelPenaltyAmount;

    @Column(name = "order_abandoned_penalty_amount", precision = 14, scale = 2)
    private BigDecimal orderAbandonedPenaltyAmount;

    @Column(name = "penalize_order_abandoned")
    private Boolean penalizeOrderAbandoned;

    @Column(name = "daily_cash_compensation_enabled")
    private Boolean dailyCashCompensationEnabled;

    @Column(name = "daily_cash_compensation_time")
    private LocalTime dailyCashCompensationTime;

    @Column(name = "daily_cash_compensation_timezone", length = 64)
    private String dailyCashCompensationTimezone;

    @Column(name = "daily_compensation_grace_hours")
    private Integer dailyCompensationGraceHours;

    @Column(name = "require_all_inbound_before_payout")
    private Boolean requireAllInboundBeforePayout;

    /** Horas de gracia para rendir tras superar tope (spec 023); null = global. */
    @Column(name = "settlement_grace_hours")
    private Integer settlementGraceHours;

    @Column(name = "open_for_requests")
    private Boolean openForRequests;

    @Column(name = "max_riders")
    private Integer maxRiders;

    @Column(name = "max_businesses")
    private Integer maxBusinesses;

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
            cashLimitDefault = CashDefaults.DEFAULT_POOL_CASH_LIMIT;
        }
        if (operationRadiusMeters == null) {
            operationRadiusMeters = 50_000;
        }
        if (costEqualShareRatio == null) {
            costEqualShareRatio = new BigDecimal("0.5000");
        }
        if (hourlyRate == null) {
            hourlyRate = BigDecimal.ZERO;
        }
        if (termsVersion == null) {
            termsVersion = "1";
        }
        if (shiftNoShowPenaltyAmount == null) {
            shiftNoShowPenaltyAmount = BigDecimal.ZERO;
        }
        if (shiftLateCancelPenaltyAmount == null) {
            shiftLateCancelPenaltyAmount = BigDecimal.ZERO;
        }
        if (orderAbandonedPenaltyAmount == null) {
            orderAbandonedPenaltyAmount = BigDecimal.ZERO;
        }
        if (penalizeOrderAbandoned == null) {
            penalizeOrderAbandoned = false;
        }
        if (dailyCashCompensationEnabled == null) {
            dailyCashCompensationEnabled = true;
        }
        if (dailyCashCompensationTime == null) {
            dailyCashCompensationTime = CashDefaults.DEFAULT_DAILY_COMPENSATION_CUT_TIME;
        }
        if (dailyCashCompensationTimezone == null) {
            dailyCashCompensationTimezone = CashDefaults.DEFAULT_DAILY_COMPENSATION_TIMEZONE;
        }
        if (dailyCompensationGraceHours == null) {
            dailyCompensationGraceHours = 24;
        }
        if (requireAllInboundBeforePayout == null) {
            requireAllInboundBeforePayout = true;
        }
        if (openForRequests == null) {
            openForRequests = true;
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

    public String getAdminAuthUserId() {
        return adminAuthUserId;
    }

    public void setAdminAuthUserId(String adminAuthUserId) {
        this.adminAuthUserId = adminAuthUserId;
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

    public BigDecimal getHourlyRate() {
        return hourlyRate;
    }

    public void setHourlyRate(BigDecimal hourlyRate) {
        this.hourlyRate = hourlyRate;
    }

    public BigDecimal getCostEqualShareRatio() {
        return costEqualShareRatio;
    }

    public void setCostEqualShareRatio(BigDecimal costEqualShareRatio) {
        this.costEqualShareRatio = costEqualShareRatio;
    }

    public String getTermsVersion() {
        return termsVersion;
    }

    public void setTermsVersion(String termsVersion) {
        this.termsVersion = termsVersion;
    }

    public String getTermsText() {
        return termsText;
    }

    public void setTermsText(String termsText) {
        this.termsText = termsText;
    }

    public BigDecimal getShiftNoShowPenaltyAmount() {
        return shiftNoShowPenaltyAmount;
    }

    public void setShiftNoShowPenaltyAmount(BigDecimal shiftNoShowPenaltyAmount) {
        this.shiftNoShowPenaltyAmount = shiftNoShowPenaltyAmount;
    }

    public BigDecimal getShiftLateCancelPenaltyAmount() {
        return shiftLateCancelPenaltyAmount;
    }

    public void setShiftLateCancelPenaltyAmount(BigDecimal shiftLateCancelPenaltyAmount) {
        this.shiftLateCancelPenaltyAmount = shiftLateCancelPenaltyAmount;
    }

    public BigDecimal getOrderAbandonedPenaltyAmount() {
        return orderAbandonedPenaltyAmount;
    }

    public void setOrderAbandonedPenaltyAmount(BigDecimal orderAbandonedPenaltyAmount) {
        this.orderAbandonedPenaltyAmount = orderAbandonedPenaltyAmount;
    }

    public Boolean getPenalizeOrderAbandoned() {
        return penalizeOrderAbandoned;
    }

    public void setPenalizeOrderAbandoned(Boolean penalizeOrderAbandoned) {
        this.penalizeOrderAbandoned = penalizeOrderAbandoned;
    }

    public Boolean getDailyCashCompensationEnabled() {
        return dailyCashCompensationEnabled;
    }

    public void setDailyCashCompensationEnabled(Boolean dailyCashCompensationEnabled) {
        this.dailyCashCompensationEnabled = dailyCashCompensationEnabled;
    }

    public LocalTime getDailyCashCompensationTime() {
        return dailyCashCompensationTime;
    }

    public void setDailyCashCompensationTime(LocalTime dailyCashCompensationTime) {
        this.dailyCashCompensationTime = dailyCashCompensationTime;
    }

    public String getDailyCashCompensationTimezone() {
        return dailyCashCompensationTimezone;
    }

    public void setDailyCashCompensationTimezone(String dailyCashCompensationTimezone) {
        this.dailyCashCompensationTimezone = dailyCashCompensationTimezone;
    }

    public Integer getDailyCompensationGraceHours() {
        return dailyCompensationGraceHours;
    }

    public void setDailyCompensationGraceHours(Integer dailyCompensationGraceHours) {
        this.dailyCompensationGraceHours = dailyCompensationGraceHours;
    }

    public Boolean getRequireAllInboundBeforePayout() {
        return requireAllInboundBeforePayout;
    }

    public void setRequireAllInboundBeforePayout(Boolean requireAllInboundBeforePayout) {
        this.requireAllInboundBeforePayout = requireAllInboundBeforePayout;
    }

    public Integer getSettlementGraceHours() {
        return settlementGraceHours;
    }

    public void setSettlementGraceHours(Integer settlementGraceHours) {
        this.settlementGraceHours = settlementGraceHours;
    }

    public Boolean getOpenForRequests() {
        return openForRequests;
    }

    public void setOpenForRequests(Boolean openForRequests) {
        this.openForRequests = openForRequests;
    }

    public Integer getMaxRiders() {
        return maxRiders;
    }

    public void setMaxRiders(Integer maxRiders) {
        this.maxRiders = maxRiders;
    }

    public Integer getMaxBusinesses() {
        return maxBusinesses;
    }

    public void setMaxBusinesses(Integer maxBusinesses) {
        this.maxBusinesses = maxBusinesses;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
