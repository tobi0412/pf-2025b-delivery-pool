package ar.edu.itba.backend.metrics;

import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

@Component
public class MetricsWindowResolver {

    private final LiquidationJpaDao liquidationJpaDao;

    public MetricsWindowResolver(LiquidationJpaDao liquidationJpaDao) {
        this.liquidationJpaDao = liquidationJpaDao;
    }

    public MetricsWindow resolve(long poolId, String period, Long liquidationId) {
        String normalized = period == null ? "7d" : period.trim().toLowerCase();
        return switch (normalized) {
            case "30d" -> rollingWindow("30d", 30);
            case "liquidation" -> liquidationWindow(poolId, liquidationId);
            default -> rollingWindow("7d", 7);
        };
    }

    public MetricsWindow previousWindow(MetricsWindow current) {
        if ("liquidation".equals(current.type())) {
            return null;
        }
        long days = "30d".equals(current.type()) ? 30L : 7L;
        LocalDateTime prevEnd = current.start().minusSeconds(1);
        LocalDateTime prevStart = prevEnd.minusDays(days).truncatedTo(ChronoUnit.DAYS);
        return new MetricsWindow(current.type() + "_previous", prevStart, prevEnd, null);
    }

    private MetricsWindow rollingWindow(String type, int days) {
        LocalDateTime end = LocalDateTime.now();
        LocalDateTime start = end.minusDays(days).truncatedTo(ChronoUnit.DAYS);
        return new MetricsWindow(type, start, end, null);
    }

    private MetricsWindow liquidationWindow(long poolId, Long liquidationId) {
        Liquidation liquidation;
        if (liquidationId != null) {
            liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
            if (!liquidation.getPool().getId().equals(poolId)) {
                throw new IllegalArgumentException("La liquidación no pertenece al pool");
            }
        } else {
            liquidation = liquidationJpaDao.findOpenForPool(poolId)
                .orElseGet(() -> liquidationJpaDao.findByPoolId(poolId, 1).stream()
                    .findFirst()
                    .orElseThrow(NotFoundException::new));
        }
        return new MetricsWindow(
            "liquidation",
            liquidation.getPeriodStart(),
            liquidation.getPeriodEnd(),
            liquidation.getId()
        );
    }
}
