package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.config.LiquidationAutoCloseProperties;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.LiquidationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

@Component
public class LiquidationPeriodScheduler {

    private static final Logger log = LoggerFactory.getLogger(LiquidationPeriodScheduler.class);

    private final LiquidationAutoCloseProperties properties;
    private final PoolJpaDao poolJpaDao;
    private final LiquidationJpaDao liquidationJpaDao;
    private final LiquidationService liquidationService;

    public LiquidationPeriodScheduler(
        LiquidationAutoCloseProperties properties,
        PoolJpaDao poolJpaDao,
        LiquidationJpaDao liquidationJpaDao,
        LiquidationService liquidationService
    ) {
        this.properties = properties;
        this.poolJpaDao = poolJpaDao;
        this.liquidationJpaDao = liquidationJpaDao;
        this.liquidationService = liquidationService;
    }

    @Scheduled(cron = "${app.liquidation.auto-close.cron:0 5 0 * * MON}")
    public void closePreviousWeekForAllPools() {
        if (!properties.isEnabled()) {
            return;
        }
        LocalDate today = LocalDate.now();
        LocalDate lastMonday = today.with(DayOfWeek.MONDAY).minusWeeks(1);
        LocalDate lastSunday = lastMonday.plusDays(6);
        LocalDateTime periodStart = lastMonday.atStartOfDay();
        LocalDateTime periodEnd = lastSunday.atTime(LocalTime.of(23, 59, 59));

        List<Pool> pools = poolJpaDao.findAll(0, 500).stream()
            .filter(p -> Boolean.TRUE.equals(p.getActive()))
            .toList();

        for (Pool pool : pools) {
            try {
                closeWeekIfNeeded(pool.getId(), periodStart, periodEnd);
            } catch (Exception e) {
                log.warn("liquidation_auto_close_failed pool={}: {}", pool.getId(), e.getMessage());
            }
        }
    }

    public void closeWeekIfNeeded(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (liquidationJpaDao.existsClosedOverlappingPeriod(poolId, periodStart, periodEnd)) {
            log.debug("liquidation_auto_close_skip pool={} period {}-{}", poolId, periodStart, periodEnd);
            return;
        }
        var created = liquidationService.create(new LiquidationCreateDTO(poolId, periodStart, periodEnd));
        liquidationService.close(created.id());
        log.info("liquidation_auto_close_ok pool={} liquidation={}", poolId, created.id());
    }
}
