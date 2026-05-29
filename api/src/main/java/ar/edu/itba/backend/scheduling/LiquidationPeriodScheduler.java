package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.config.LiquidationAutoCloseProperties;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.LiquidationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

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

    /** Lunes 00:05: cierra la semana anterior (OPEN) y abre la semana en curso. */
    @Scheduled(cron = "${app.liquidation.auto-close.cron:0 5 0 * * MON}")
    @SchedulerLock(name = "liquidationWeeklyCycle", lockAtMostFor = "30m")
    public void weeklyLiquidationCycle() {
        if (!properties.isEnabled()) {
            return;
        }
        LocalDate today = LocalDate.now();
        closePreviousWeekForAllPools(today);
        openCurrentWeekForAllPools(today);
    }

    public void ensureCurrentWeekOpenForAllPools() {
        if (!properties.isEnabled()) {
            return;
        }
        LocalDate today = LocalDate.now();
        closeOverdueOpenLiquidationsForAllPools(today);
        openCurrentWeekForAllPools(today);
    }

    private void closeOverdueOpenLiquidationsForAllPools(LocalDate today) {
        LocalDate currentMonday = today.with(DayOfWeek.MONDAY);
        LocalDateTime cutoff = currentMonday.atStartOfDay();
        for (Pool pool : activePools()) {
            for (Liquidation overdue : liquidationJpaDao.findOpenEndingBefore(pool.getId(), cutoff)) {
                try {
                    liquidationService.close(overdue.getId());
                    log.info("liquidation_startup_close_overdue_ok pool={} liquidation={}", pool.getId(), overdue.getId());
                } catch (Exception e) {
                    log.warn(
                        "liquidation_startup_close_overdue_failed pool={} liquidation={}: {}",
                        pool.getId(),
                        overdue.getId(),
                        e.getMessage()
                    );
                }
            }
        }
    }

    private void closePreviousWeekForAllPools(LocalDate today) {
        LocalDate lastMonday = today.with(DayOfWeek.MONDAY).minusWeeks(1);
        LocalDateTime periodStart = lastMonday.atStartOfDay();
        LocalDateTime periodEnd = lastMonday.plusDays(6).atTime(LocalTime.of(23, 59, 59));
        for (Pool pool : activePools()) {
            try {
                closeWeekIfNeeded(pool.getId(), periodStart, periodEnd);
            } catch (Exception e) {
                log.warn("liquidation_auto_close_failed pool={}: {}", pool.getId(), e.getMessage());
            }
        }
    }

    private void openCurrentWeekForAllPools(LocalDate today) {
        LocalDate monday = today.with(DayOfWeek.MONDAY);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(LocalTime.of(23, 59, 59));
        for (Pool pool : activePools()) {
            try {
                openWeekIfNeeded(pool.getId(), periodStart, periodEnd);
            } catch (Exception e) {
                log.warn("liquidation_auto_open_failed pool={}: {}", pool.getId(), e.getMessage());
            }
        }
    }

    /**
     * Cierra la liquidación OPEN del período. Si no hay OPEN pero tampoco CLOSED, crea y cierra (catch-up).
     */
    public void closeWeekIfNeeded(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        Optional<Liquidation> open = liquidationJpaDao.findOpenOverlappingPeriod(poolId, periodStart, periodEnd);
        if (open.isPresent()) {
            liquidationService.close(open.get().getId());
            log.info("liquidation_auto_close_ok pool={} liquidation={}", poolId, open.get().getId());
            return;
        }
        if (liquidationJpaDao.existsClosedOverlappingPeriod(poolId, periodStart, periodEnd)) {
            log.debug("liquidation_auto_close_skip pool={} period {}-{}", poolId, periodStart, periodEnd);
            return;
        }
        var created = liquidationService.create(new LiquidationCreateDTO(poolId, periodStart, periodEnd));
        liquidationService.close(created.id());
        log.info("liquidation_auto_close_catchup pool={} liquidation={}", poolId, created.id());
    }

    /** Abre liquidación OPEN para la semana si aún no hay una OPEN superpuesta. */
    public void openWeekIfNeeded(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (liquidationJpaDao.findOpenOverlappingPeriod(poolId, periodStart, periodEnd).isPresent()) {
            log.debug("liquidation_auto_open_skip pool={} period {}-{}", poolId, periodStart, periodEnd);
            return;
        }
        var created = liquidationService.create(new LiquidationCreateDTO(poolId, periodStart, periodEnd));
        log.info("liquidation_auto_open_ok pool={} liquidation={}", poolId, created.id());
    }

    private List<Pool> activePools() {
        return poolJpaDao.findAll(0, 500).stream()
            .filter(p -> Boolean.TRUE.equals(p.getActive()))
            .toList();
    }
}
