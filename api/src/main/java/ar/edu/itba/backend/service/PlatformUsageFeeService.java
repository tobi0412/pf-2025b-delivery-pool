package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.PlatformFeeProperties;
import ar.edu.itba.backend.persistence.PlanningRunSnapshotJpaDao;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

@Service
public class PlatformUsageFeeService {

    private static final int MONEY_SCALE = 2;

    private final PlatformFeeProperties properties;
    private final PoolMetricsJpaDao poolMetricsJpaDao;
    private final PlanningRunSnapshotJpaDao planningRunSnapshotJpaDao;

    public PlatformUsageFeeService(
        PlatformFeeProperties properties,
        PoolMetricsJpaDao poolMetricsJpaDao,
        PlanningRunSnapshotJpaDao planningRunSnapshotJpaDao
    ) {
        this.properties = properties;
        this.poolMetricsJpaDao = poolMetricsJpaDao;
        this.planningRunSnapshotJpaDao = planningRunSnapshotJpaDao;
    }

    public PlatformUsageFee compute(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        long periodDays = inclusivePeriodDays(periodStart, periodEnd);
        long ordersCreated = poolMetricsJpaDao.countOrdersCreatedByPoolBetween(poolId, periodStart, periodEnd);
        long deliveries = poolMetricsJpaDao.countDeliveredByPoolBetween(poolId, periodStart, periodEnd);
        long planningRuns = planningRunSnapshotJpaDao.aggregateBetween(poolId, periodStart, periodEnd)
            .map(PlanningRunSnapshotJpaDao.PlanningWaitAggregate::runsCount)
            .orElse(0L);

        BigDecimal infraBaseComponent = prorateMonthly(
            properties.getMonthlyInfraBasePerPool(),
            periodDays,
            properties.getDaysPerMonth()
        );
        BigDecimal orderComponent = money(properties.getRatePerOrderCreated()
            .multiply(BigDecimal.valueOf(ordersCreated)));
        BigDecimal deliveryComponent = money(properties.getRatePerDelivery()
            .multiply(BigDecimal.valueOf(deliveries)));
        BigDecimal planningComponent = money(properties.getRatePerPlanningRun()
            .multiply(BigDecimal.valueOf(planningRuns)));

        BigDecimal total = money(
            infraBaseComponent.add(orderComponent).add(deliveryComponent).add(planningComponent)
        );

        return new PlatformUsageFee(
            periodDays,
            ordersCreated,
            deliveries,
            planningRuns,
            infraBaseComponent,
            orderComponent,
            deliveryComponent,
            planningComponent,
            total
        );
    }

    public static BigDecimal prorateMonthly(BigDecimal monthlyFee, long periodDays, int daysPerMonth) {
        if (monthlyFee == null || monthlyFee.signum() == 0 || periodDays <= 0) {
            return money(BigDecimal.ZERO);
        }
        int divisor = daysPerMonth > 0 ? daysPerMonth : 30;
        return money(
            monthlyFee
                .multiply(BigDecimal.valueOf(periodDays))
                .divide(BigDecimal.valueOf(divisor), MONEY_SCALE + 4, RoundingMode.HALF_UP)
        );
    }

    private static long inclusivePeriodDays(LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (periodStart == null || periodEnd == null || periodEnd.isBefore(periodStart)) {
            return 0L;
        }
        return ChronoUnit.DAYS.between(periodStart.toLocalDate(), periodEnd.toLocalDate()) + 1;
    }

    private static BigDecimal money(BigDecimal value) {
        return value.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public record PlatformUsageFee(
        long periodDays,
        long ordersCreated,
        long deliveries,
        long planningRuns,
        BigDecimal infraBaseComponent,
        BigDecimal orderComponent,
        BigDecimal deliveryComponent,
        BigDecimal planningComponent,
        BigDecimal total
    ) {
    }
}
