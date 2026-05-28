package ar.edu.itba.backend.scheduling;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class DailyCashCompensationStartupRunner implements ApplicationRunner {

    private final DailyCashCompensationScheduler scheduler;

    public DailyCashCompensationStartupRunner(DailyCashCompensationScheduler scheduler) {
        this.scheduler = scheduler;
    }

    @Override
    public void run(ApplicationArguments args) {
        scheduler.catchUpAllEnabledPools();
    }
}
