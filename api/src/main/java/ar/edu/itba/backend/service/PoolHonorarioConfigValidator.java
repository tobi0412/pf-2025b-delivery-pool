package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class PoolHonorarioConfigValidator {

    public void validateHourlyRate(BigDecimal hourlyRate) {
        if (hourlyRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("hourly_rate debe ser >= 0");
        }
    }

    public void validateCostEqualShareRatio(BigDecimal alpha) {
        if (alpha.compareTo(BigDecimal.ZERO) < 0 || alpha.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("cost_equal_share_ratio debe estar entre 0 y 1");
        }
    }

    public void applyHourlyRate(Pool pool, BigDecimal hourlyRate) {
        validateHourlyRate(hourlyRate);
        pool.setHourlyRate(hourlyRate);
    }

    public void applyCostEqualShareRatio(Pool pool, BigDecimal alpha) {
        validateCostEqualShareRatio(alpha);
        pool.setCostEqualShareRatio(alpha);
    }
}
