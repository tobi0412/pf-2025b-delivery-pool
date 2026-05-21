package ar.edu.itba.backend.scheduling;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class LiquidationStartupRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(LiquidationStartupRunner.class);

    private final LiquidationPeriodScheduler scheduler;

    public LiquidationStartupRunner(LiquidationPeriodScheduler scheduler) {
        this.scheduler = scheduler;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            scheduler.ensureCurrentWeekOpenForAllPools();
        } catch (Exception e) {
            log.warn("liquidation_startup_open_failed: {}", e.getMessage());
        }
    }
}
