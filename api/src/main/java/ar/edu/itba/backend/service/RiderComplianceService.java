package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.CursorPageDTO;
import ar.edu.itba.backend.dto.CursorPages;
import ar.edu.itba.backend.dto.RiderComplianceEventDTO;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderComplianceEvent;
import ar.edu.itba.backend.persistence.RiderComplianceEventJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Registro de faltas para escalamiento admin (spec 014).
 * Escalamiento documentado: 1.ª aviso (evento), 2.ª penalización (012), 3.ª suspensión manual.
 */
@Service
@Transactional
public class RiderComplianceService {

    private final RiderComplianceEventJpaDao eventDao;

    public RiderComplianceService(RiderComplianceEventJpaDao eventDao) {
        this.eventDao = eventDao;
    }

    public void recordShiftNoShow(Rider rider, Pool pool, long reservationId) {
        recordShiftNoShow(rider, pool, reservationId, 0L);
    }

    public void recordShiftLateCancel(Rider rider, Pool pool, long reservationId) {
        recordShiftLateCancel(rider, pool, reservationId, 0L);
    }

    public void recordShiftNoShow(Rider rider, Pool pool, long reservationId, long shiftEventId) {
        record(
            rider,
            pool,
            ComplianceEventCode.SHIFT_NO_SHOW,
            "{\"reservation_id\":" + reservationId + ",\"shift_event_id\":" + shiftEventId + "}"
        );
    }

    public void recordShiftLateCancel(Rider rider, Pool pool, long reservationId, long shiftEventId) {
        record(
            rider,
            pool,
            ComplianceEventCode.SHIFT_LATE_CANCEL,
            "{\"reservation_id\":" + reservationId + ",\"shift_event_id\":" + shiftEventId + "}"
        );
    }

    public void recordOrderAbandoned(Rider rider, Pool pool, Order order) {
        record(
            rider,
            pool,
            ComplianceEventCode.ORDER_ABANDONED,
            "{\"order_id\":" + order.getId() + "}"
        );
    }

    public void recordCashSettlementRejectedBlock(Rider rider, Pool pool, long rejectCount) {
        record(
            rider,
            pool,
            ComplianceEventCode.CASH_SETTLEMENT_REJECTED,
            "{\"reject_count\":" + rejectCount + "}"
        );
    }

    public void recordCashSettlementOverdueBlock(Rider rider, Pool pool) {
        record(
            rider,
            pool,
            ComplianceEventCode.CASH_SETTLEMENT_OVERDUE,
            "{\"overdue_hours\":" + true + "}"
        );
    }

    public void recordCashSettlementGraceExpired(Rider rider, Pool pool) {
        record(
            rider,
            pool,
            ComplianceEventCode.CASH_SETTLEMENT_GRACE_EXPIRED,
            "{\"grace_expired\":true}"
        );
    }

    public void recordCashSettlementManualBlock(Rider rider, Pool pool, String reason) {
        String safe = reason != null ? reason.replace("\"", "'") : "";
        record(
            rider,
            pool,
            ComplianceEventCode.CASH_SETTLEMENT_REJECTED,
            "{\"manual\":true,\"reason\":\"" + safe + "\"}"
        );
    }

    public void recordPoolRemovalFraud(Rider rider, Pool pool) {
        record(
            rider,
            pool,
            ComplianceEventCode.POOL_REMOVAL_FRAUD,
            "{\"fraud_removal\":true}"
        );
    }

    @Transactional(readOnly = true)
    public CursorPageDTO<RiderComplianceEventDTO> listByPoolPage(long poolId, Long beforeId, int limit) {
        int pageSize = Math.max(1, Math.min(limit, 50));
        var fetched = eventDao.findByPoolId(poolId, beforeId, pageSize + 1);
        return CursorPages.fromList(
            fetched,
            pageSize,
            e -> e.getId(),
            RiderComplianceEventDTO::from
        );
    }

    @Transactional(readOnly = true)
    public List<RiderComplianceEventDTO> listByPool(long poolId, int limit) {
        return listByPoolPage(poolId, null, limit).items();
    }

    @Transactional(readOnly = true)
    public CursorPageDTO<RiderComplianceEventDTO> listForRiderPage(long riderId, Long beforeId, int limit) {
        int pageSize = Math.max(1, Math.min(limit, 50));
        var fetched = eventDao.findByRiderId(riderId, beforeId, pageSize + 1);
        return CursorPages.fromList(
            fetched,
            pageSize,
            e -> e.getId(),
            RiderComplianceEventDTO::from
        );
    }

    @Transactional(readOnly = true)
    public List<RiderComplianceEventDTO> listForRider(long riderId, int limit) {
        return listForRiderPage(riderId, null, limit).items();
    }

    private void record(Rider rider, Pool pool, ComplianceEventCode code, String metadataJson) {
        RiderComplianceEvent event = new RiderComplianceEvent();
        event.setRider(rider);
        event.setPool(pool);
        event.setCode(code);
        event.setMetadataJson(metadataJson);
        eventDao.save(event);
    }
}
