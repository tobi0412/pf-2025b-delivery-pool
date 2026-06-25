package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCashMetricsDTO;
import ar.edu.itba.backend.dto.BusinessFinancialMetricsDTO;
import ar.edu.itba.backend.dto.BusinessMetricsResponseDTO;
import ar.edu.itba.backend.dto.BusinessTrustMetricsDTO;
import ar.edu.itba.backend.dto.PoolMetricsPeriodDTO;
import ar.edu.itba.backend.metrics.MetricsMath;
import ar.edu.itba.backend.metrics.MetricsWindow;
import ar.edu.itba.backend.metrics.MetricsWindowResolver;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.persistence.PoolMetricsJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;

@Service
public class PoolBusinessMetricsService {

    private final BusinessService businessService;
    private final MetricsWindowResolver windowResolver;
    private final BusinessOperationalMetricsBuilder operationalBuilder;
    private final RiderPayService riderPayService;
    private final CashBalanceService cashBalanceService;
    private final PoolMetricsJpaDao metricsDao;
    private final ShiftReservationJpaDao shiftReservationDao;

    public PoolBusinessMetricsService(
        BusinessService businessService,
        MetricsWindowResolver windowResolver,
        BusinessOperationalMetricsBuilder operationalBuilder,
        RiderPayService riderPayService,
        CashBalanceService cashBalanceService,
        PoolMetricsJpaDao metricsDao,
        ShiftReservationJpaDao shiftReservationDao
    ) {
        this.businessService = businessService;
        this.windowResolver = windowResolver;
        this.operationalBuilder = operationalBuilder;
        this.riderPayService = riderPayService;
        this.cashBalanceService = cashBalanceService;
        this.metricsDao = metricsDao;
        this.shiftReservationDao = shiftReservationDao;
    }

    @Transactional(readOnly = true)
    public BusinessMetricsResponseDTO buildMetrics(
        long poolId,
        long businessId,
        String period,
        Long liquidationId,
        String part,
        Authentication authentication
    ) {
        Business business = businessService.getByIdForAuthUser(businessId, AuthUserIds.jwtSubject(authentication));
        if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El comercio no pertenece al pool indicado");
        }

        MetricsWindow window = windowResolver.resolve(poolId, period, liquidationId);
        PoolMetricsPeriodDTO periodDto = toPeriodDto(window);
        String normalizedPart = part == null ? "" : part.trim().toLowerCase();

        return switch (normalizedPart) {
            case "summary" -> new BusinessMetricsResponseDTO(
                periodDto,
                operationalBuilder.buildSummary(business, window),
                null,
                null,
                null
            );
            case "charts" -> new BusinessMetricsResponseDTO(
                periodDto,
                operationalBuilder.buildCharts(business, window),
                null,
                null,
                null
            );
            case "financial" -> new BusinessMetricsResponseDTO(
                periodDto,
                null,
                buildFinancial(business, window),
                null,
                null
            );
            case "cash" -> new BusinessMetricsResponseDTO(
                periodDto,
                null,
                null,
                buildCash(business, window),
                null
            );
            case "trust" -> new BusinessMetricsResponseDTO(
                periodDto,
                null,
                null,
                null,
                buildTrust(poolId, business, window)
            );
            default -> new BusinessMetricsResponseDTO(
                periodDto,
                operationalBuilder.buildFull(business, window),
                buildFinancial(business, window),
                buildCash(business, window),
                buildTrust(poolId, business, window)
            );
        };
    }

    private BusinessFinancialMetricsDTO buildFinancial(Business business, MetricsWindow window) {
        long businessId = business.getId();
        long poolId = business.getPool().getId();
        long delivered = metricsDao.countDeliveredByBusinessBetween(businessId, window.start(), window.end());
        Double poolSharePct = MetricsMath.ratio(
            delivered,
            metricsDao.countDeliveredByPoolBetween(poolId, window.start(), window.end())
        );

        BigDecimal totalCost = BigDecimal.ZERO;
        Double costSharePct = null;
        BigDecimal costPerDelivery = null;
        BigDecimal previousCostPerDelivery = null;

        try {
            RiderPaySnapshot snapshot = riderPayService.compute(
                poolId,
                window.start(),
                window.end(),
                window.liquidationId()
            );
            BigDecimal poolTotal = snapshot.poolTotalCost() != null ? snapshot.poolTotalCost() : BigDecimal.ZERO;
            for (RiderPaySnapshot.BusinessCostLine line : snapshot.businesses()) {
                if (line.businessId() != null && line.businessId().equals(businessId)) {
                    totalCost = line.totalCost() != null ? line.totalCost() : BigDecimal.ZERO;
                    if (poolTotal.compareTo(BigDecimal.ZERO) > 0) {
                        costSharePct = totalCost
                            .divide(poolTotal, 4, java.math.RoundingMode.HALF_UP)
                            .doubleValue();
                    }
                    break;
                }
            }
            costPerDelivery = MetricsMath.divide(totalCost, delivered);

            MetricsWindow previous = windowResolver.previousWindow(window);
            if (previous != null) {
                try {
                    RiderPaySnapshot prevSnapshot = riderPayService.compute(
                        poolId,
                        previous.start(),
                        previous.end(),
                        null
                    );
                    BigDecimal prevCost = BigDecimal.ZERO;
                    for (RiderPaySnapshot.BusinessCostLine line : prevSnapshot.businesses()) {
                        if (line.businessId() != null && line.businessId().equals(businessId)) {
                            prevCost = line.totalCost() != null ? line.totalCost() : BigDecimal.ZERO;
                            break;
                        }
                    }
                    long prevDelivered = metricsDao.countDeliveredByBusinessBetween(
                        businessId,
                        previous.start(),
                        previous.end()
                    );
                    previousCostPerDelivery = MetricsMath.divide(prevCost, prevDelivered);
                } catch (RuntimeException ignored) {
                    previousCostPerDelivery = null;
                }
            }
        } catch (RuntimeException ignored) {
            totalCost = BigDecimal.ZERO;
        }

        String fairnessHint = buildFairnessHint(poolSharePct, costSharePct);

        return new BusinessFinancialMetricsDTO(
            businessId,
            totalCost,
            costPerDelivery,
            delivered,
            poolSharePct,
            costSharePct,
            previousCostPerDelivery,
            fairnessHint
        );
    }

    private BusinessCashMetricsDTO buildCash(Business business, MetricsWindow window) {
        long businessId = business.getId();
        long poolId = business.getPool().getId();

        CashBalanceSnapshot snapshot = cashBalanceService.compute(
            poolId,
            window.start(),
            window.end(),
            window.liquidationId()
        );

        BigDecimal collected = BigDecimal.ZERO;
        BigDecimal settled = BigDecimal.ZERO;
        for (CashBalanceSnapshot.CashBalanceLine line : snapshot.lines()) {
            if (line.businessId().equals(businessId)) {
                collected = line.cashOriginTotal();
                settled = line.cashDestinationTotal();
                break;
            }
        }

        BigDecimal net = settled.subtract(collected);
        long pending = metricsDao.countPendingSettlementsForBusiness(businessId);
        boolean hasActivity = collected.compareTo(BigDecimal.ZERO) != 0
            || settled.compareTo(BigDecimal.ZERO) != 0
            || pending > 0;

        return new BusinessCashMetricsDTO(
            businessId,
            collected,
            settled,
            net,
            pending,
            hasActivity
        );
    }

    private BusinessTrustMetricsDTO buildTrust(long poolId, Business business, MetricsWindow window) {
        LocalDateTime now = LocalDateTime.now();
        long ridersOnShift = shiftReservationDao.findCheckedInActiveForPool(poolId, now).size();
        long ridersActive = metricsDao.countRidersActiveInPool(poolId);

        Double peakCoverage = MetricsMath.ratio(
            metricsDao.countPeakHourOrdersAssigned(business.getId(), window.start(), window.end()),
            metricsDao.countPeakHourOrdersCreated(business.getId(), window.start(), window.end())
        );

        String trend = assignmentTrend(business, window);

        return new BusinessTrustMetricsDTO(ridersOnShift, ridersActive, peakCoverage, trend);
    }

    private String assignmentTrend(Business business, MetricsWindow window) {
        MetricsWindow previous = windowResolver.previousWindow(window);
        if (previous == null) {
            return "estable";
        }
        Double current = MetricsMath.average(
            metricsDao.assignmentDurationsMinutes(business.getId(), window.start(), window.end())
        );
        Double prev = MetricsMath.average(
            metricsDao.assignmentDurationsMinutes(business.getId(), previous.start(), previous.end())
        );
        if (current == null || prev == null) {
            return "estable";
        }
        if (current < prev - 1) {
            return "mejorando";
        }
        if (current > prev + 1) {
            return "empeorando";
        }
        return "estable";
    }

    private static String buildFairnessHint(Double usageShare, Double costShare) {
        if (usageShare == null || costShare == null) {
            return null;
        }
        int usagePct = (int) Math.round(usageShare * 100);
        int costPct = (int) Math.round(costShare * 100);
        return String.format(Locale.ROOT, "Usaste %d%% del pool y pagaste %d%% del costo", usagePct, costPct);
    }

    private static PoolMetricsPeriodDTO toPeriodDto(MetricsWindow window) {
        return new PoolMetricsPeriodDTO(window.type(), window.start(), window.end(), window.liquidationId());
    }
}
