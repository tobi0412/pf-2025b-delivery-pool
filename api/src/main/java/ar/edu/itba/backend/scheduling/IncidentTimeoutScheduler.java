package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.incident.OrderIncidentFollowUpService;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class IncidentTimeoutScheduler {

    private static final Logger log = LoggerFactory.getLogger(IncidentTimeoutScheduler.class);

    private final OrderJpaDao orderDao;
    private final OrderIncidentFollowUpService followUpService;

    public IncidentTimeoutScheduler(OrderJpaDao orderDao, OrderIncidentFollowUpService followUpService) {
        this.orderDao = orderDao;
        this.followUpService = followUpService;
    }

    @Scheduled(fixedDelayString = "${app.incidents.timeout-check-interval-ms:30000}")
    @SchedulerLock(name = "incidentTimeouts", lockAtMostFor = "2m")
    @Transactional
    public void processExpiredWindows() {
        LocalDateTime now = LocalDateTime.now();
        List<Order> addressExpired = orderDao.findAwaitingAddressFixExpired(now, 50);
        List<Order> remediationExpired = orderDao.findAwaitingMerchantRemediationExpired(now, 50);
        List<Order> merchantClosedExpired = orderDao.findAwaitingMerchantClosedConfirmExpired(now, 50);
        if (addressExpired.isEmpty() && remediationExpired.isEmpty() && merchantClosedExpired.isEmpty()) {
            return;
        }
        int addressCount = 0;
        int remediationCount = 0;
        int merchantClosedCount = 0;
        for (Order order : addressExpired) {
            followUpService.processAddressCorrectionTimeout(order);
            addressCount++;
        }
        for (Order order : remediationExpired) {
            followUpService.processMerchantRemediationTimeout(order);
            remediationCount++;
        }
        for (Order order : merchantClosedExpired) {
            followUpService.processMerchantClosedConfirmTimeout(order);
            merchantClosedCount++;
        }
        if (addressCount > 0 || remediationCount > 0 || merchantClosedCount > 0) {
            orderDao.flush();
            log.info(
                "incident_timeouts address={} remediation={} merchant_closed={}",
                addressCount,
                remediationCount,
                merchantClosedCount
            );
        }
    }
}
