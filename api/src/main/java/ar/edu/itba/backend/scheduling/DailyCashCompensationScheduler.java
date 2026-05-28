package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.CashCompensationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DailyCashCompensationScheduler {

    private static final Logger log = LoggerFactory.getLogger(DailyCashCompensationScheduler.class);

    private final CashCompensationProperties properties;
    private final PoolJpaDao poolJpaDao;
    private final CashCompensationService cashCompensationService;

    public DailyCashCompensationScheduler(
        CashCompensationProperties properties,
        PoolJpaDao poolJpaDao,
        CashCompensationService cashCompensationService
    ) {
        this.properties = properties;
        this.poolJpaDao = poolJpaDao;
        this.cashCompensationService = cashCompensationService;
    }

    @Scheduled(fixedDelayString = "${app.cash-compensation.scheduler.fixed-delay-ms:60000}")
    @SchedulerLock(name = "dailyCashCompensation", lockAtMostFor = "2m")
    public void runDailyCut() {
        if (!properties.isSchedulerEnabled()) {
            return;
        }
        for (Pool pool : enabledPools()) {
            try {
                cashCompensationService.closeDailyCycleIfDue(pool);
            } catch (Exception e) {
                log.warn("cash_compensation_scheduler_failed pool={}: {}", pool.getId(), e.getMessage());
            }
        }
    }

    public void catchUpAllEnabledPools() {
        if (!properties.isSchedulerEnabled()) {
            return;
        }
        for (Pool pool : enabledPools()) {
            try {
                cashCompensationService.catchUpMissedCycles(pool);
            } catch (Exception e) {
                log.warn("cash_compensation_catchup_failed pool={}: {}", pool.getId(), e.getMessage());
            }
        }
    }

    private List<Pool> enabledPools() {
        return poolJpaDao.findWithDailyCashCompensationEnabled(500);
    }
}
