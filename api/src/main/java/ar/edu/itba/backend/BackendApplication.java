package ar.edu.itba.backend;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.config.PlatformFeeProperties;
import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.config.IncidentProperties;
import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties({
    PlanningProperties.class,
    ShiftsProperties.class,
    NotificationProperties.class,
    EmailProperties.class,
    CashSettlementProperties.class,
    CashCompensationProperties.class,
    IncidentProperties.class,
    PlatformFeeProperties.class
})
public class BackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(BackendApplication.class, args);
    }


}
