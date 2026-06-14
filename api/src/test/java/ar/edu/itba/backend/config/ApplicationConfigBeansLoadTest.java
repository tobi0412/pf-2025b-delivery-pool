package ar.edu.itba.backend.config;

import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
class ApplicationConfigBeansLoadTest {

    @Autowired
    private ApplicationContext context;

    @Autowired
    private PlanningProperties planningProperties;

    @Autowired
    private ShiftsProperties shiftsProperties;

    @Autowired
    private CashSettlementProperties cashSettlementProperties;

    @Autowired
    private CashCompensationProperties cashCompensationProperties;

    @Autowired
    private LiquidationAutoCloseProperties liquidationAutoCloseProperties;

    @Autowired
    private PoolDiscoveryProperties poolDiscoveryProperties;

    @Autowired
    private NotificationProperties notificationProperties;

    @Autowired
    private EmailProperties emailProperties;

    @Test
    void contextLoadsConfigurationBeans() {
        assertNotNull(context.getBean(SecurityConfig.class));
        assertNotNull(context.getBean(SchedulingConfig.class));
        assertTrue(planningProperties.isAutoAssignEnabled());
        assertTrue(shiftsProperties.getNoShowGraceMinutes() > 0);
        assertNotNull(cashSettlementProperties);
        assertNotNull(cashCompensationProperties);
        assertNotNull(liquidationAutoCloseProperties);
        assertNotNull(poolDiscoveryProperties);
        assertNotNull(notificationProperties);
        assertNotNull(emailProperties);
    }
}
