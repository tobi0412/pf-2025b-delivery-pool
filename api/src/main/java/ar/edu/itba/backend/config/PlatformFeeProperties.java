package ar.edu.itba.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;

/**
 * Tarifas de costo operativo de plataforma (nivel sistema, no por pool).
 * El fee se calcula automáticamente según uso medido en el período de liquidación.
 */
@ConfigurationProperties(prefix = "app.platform-fee")
public class PlatformFeeProperties {

    /** Infra fija mensual asignada a cada pool activo (AWS, Supabase, ALB, etc.). */
    private BigDecimal monthlyInfraBasePerPool = new BigDecimal("15000");

    /** ARS por pedido creado (procesamiento + geocodificación). */
    private BigDecimal ratePerOrderCreated = new BigDecimal("25");

    /** ARS por entrega completada (planificación, realtime, cómputo). */
    private BigDecimal ratePerDelivery = new BigDecimal("40");

    /** ARS por ejecución del optimizador de asignación en el período. */
    private BigDecimal ratePerPlanningRun = new BigDecimal("15");

    private int daysPerMonth = 30;

    public BigDecimal getMonthlyInfraBasePerPool() {
        return monthlyInfraBasePerPool != null ? monthlyInfraBasePerPool : BigDecimal.ZERO;
    }

    public void setMonthlyInfraBasePerPool(BigDecimal monthlyInfraBasePerPool) {
        this.monthlyInfraBasePerPool = monthlyInfraBasePerPool;
    }

    public BigDecimal getRatePerOrderCreated() {
        return ratePerOrderCreated != null ? ratePerOrderCreated : BigDecimal.ZERO;
    }

    public void setRatePerOrderCreated(BigDecimal ratePerOrderCreated) {
        this.ratePerOrderCreated = ratePerOrderCreated;
    }

    public BigDecimal getRatePerDelivery() {
        return ratePerDelivery != null ? ratePerDelivery : BigDecimal.ZERO;
    }

    public void setRatePerDelivery(BigDecimal ratePerDelivery) {
        this.ratePerDelivery = ratePerDelivery;
    }

    public BigDecimal getRatePerPlanningRun() {
        return ratePerPlanningRun != null ? ratePerPlanningRun : BigDecimal.ZERO;
    }

    public void setRatePerPlanningRun(BigDecimal ratePerPlanningRun) {
        this.ratePerPlanningRun = ratePerPlanningRun;
    }

    public int getDaysPerMonth() {
        return daysPerMonth > 0 ? daysPerMonth : 30;
    }

    public void setDaysPerMonth(int daysPerMonth) {
        this.daysPerMonth = daysPerMonth;
    }
}
