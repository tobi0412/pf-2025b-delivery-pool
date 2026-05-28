package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.SettlementGraceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class SettlementGraceScheduler {

    private static final Logger log = LoggerFactory.getLogger(SettlementGraceScheduler.class);

    private final CashSettlementProperties properties;
    private final RiderJpaDao riderJpaDao;
    private final SettlementGraceService settlementGraceService;

    public SettlementGraceScheduler(
        CashSettlementProperties properties,
        RiderJpaDao riderJpaDao,
        SettlementGraceService settlementGraceService
    ) {
        this.properties = properties;
        this.riderJpaDao = riderJpaDao;
        this.settlementGraceService = settlementGraceService;
    }

    @Scheduled(fixedDelayString = "${app.cash-settlement.grace-check-interval-ms:60000}")
    @SchedulerLock(name = "settlementGrace", lockAtMostFor = "2m")
    @Transactional
    public void blockExpiredGraceRiders() {
        if (!properties.isGraceEnabled()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        List<Rider> expired = riderJpaDao.findSettlementGraceExpired(now);
        for (Rider rider : expired) {
            settlementGraceService.blockAndReassign(rider, SettlementGraceService.REASON_GRACE_EXPIRED);
            log.info(
                "settlement_grace_expired rider={} pool={}",
                rider.getId(),
                rider.getPool() != null ? rider.getPool().getId() : null
            );
        }
    }
}
