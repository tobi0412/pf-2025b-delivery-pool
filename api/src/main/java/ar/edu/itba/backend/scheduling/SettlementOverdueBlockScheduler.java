package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.RiderComplianceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class SettlementOverdueBlockScheduler {

    private static final Logger log = LoggerFactory.getLogger(SettlementOverdueBlockScheduler.class);

    private final RiderJpaDao riderJpaDao;
    private final CashSettlementProperties properties;
    private final RiderComplianceService complianceService;

    public SettlementOverdueBlockScheduler(
        RiderJpaDao riderJpaDao,
        CashSettlementProperties properties,
        RiderComplianceService complianceService
    ) {
        this.riderJpaDao = riderJpaDao;
        this.properties = properties;
        this.complianceService = complianceService;
    }

    @Scheduled(fixedDelayString = "${app.cash-settlement.overdue-check-interval-ms:3600000}")
    @SchedulerLock(name = "settlementOverdueBlock", lockAtMostFor = "2m")
    @Transactional
    public void blockOverdueRiders() {
        if (!properties.isOverdueBlockEnabled()) {
            return;
        }
        LocalDateTime threshold = LocalDateTime.now().minusHours(properties.getOverdueBlockHours());
        List<Rider> overdue = riderJpaDao.findOverdueCashLimitRiders(threshold);
        for (Rider rider : overdue) {
            rider.setCashSettlementBlocked(true);
            Pool pool = rider.getPool();
            if (pool != null) {
                complianceService.recordCashSettlementOverdueBlock(rider, pool);
            }
            log.info("cash_settlement_overdue_block rider={} pool={}", rider.getId(), pool != null ? pool.getId() : null);
        }
    }
}
