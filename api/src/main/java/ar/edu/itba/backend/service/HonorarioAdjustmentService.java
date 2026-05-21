package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.HonorarioAdjustmentCreateDTO;
import ar.edu.itba.backend.dto.HonorarioAdjustmentDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.HonorarioAdjustmentCode;
import ar.edu.itba.backend.model.HonorarioAdjustmentType;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderHonorarioAdjustment;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class HonorarioAdjustmentService {

    private final RiderHonorarioAdjustmentJpaDao adjustmentDao;
    private final PoolJpaDao poolDao;
    private final RiderJpaDao riderDao;
    private final OrderJpaDao orderDao;
    private final LiquidationJpaDao liquidationDao;

    public HonorarioAdjustmentService(
        RiderHonorarioAdjustmentJpaDao adjustmentDao,
        PoolJpaDao poolDao,
        RiderJpaDao riderDao,
        OrderJpaDao orderDao,
        LiquidationJpaDao liquidationDao
    ) {
        this.adjustmentDao = adjustmentDao;
        this.poolDao = poolDao;
        this.riderDao = riderDao;
        this.orderDao = orderDao;
        this.liquidationDao = liquidationDao;
    }

    public HonorarioAdjustmentDTO createManual(long poolId, HonorarioAdjustmentCreateDTO dto) {
        Pool pool = poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findById(dto.riderId()).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null || !rider.getPool().getId().equals(pool.getId())) {
            throw new IllegalArgumentException("El rider no pertenece al pool.");
        }
        if (dto.type() == HonorarioAdjustmentType.PENALTY
            && dto.code() == HonorarioAdjustmentCode.CASH_SHORTAGE) {
            throw new IllegalArgumentException(
                "CASH_SHORTAGE se calcula vía compensación de efectivo, no como ajuste manual (B40)."
            );
        }
        RiderHonorarioAdjustment adjustment = new RiderHonorarioAdjustment();
        adjustment.setRider(rider);
        adjustment.setType(dto.type());
        adjustment.setCode(dto.code());
        adjustment.setAmount(dto.amount());
        adjustment.setNotes(dto.notes());
        if (dto.orderId() != null) {
            Order order = orderDao.findById(dto.orderId()).orElseThrow(NotFoundException::new);
            adjustment.setOrder(order);
        }
        adjustmentDao.save(adjustment);
        return HonorarioAdjustmentDTO.from(adjustment);
    }

    @Transactional(readOnly = true)
    public List<HonorarioAdjustmentDTO> listForPoolPeriod(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        return adjustmentDao.findForPoolInPeriod(poolId, periodStart, periodEnd).stream()
            .map(HonorarioAdjustmentDTO::from)
            .toList();
    }

    public void recordShiftNoShow(Rider rider, Pool pool, long reservationId) {
        BigDecimal amount = pool.getShiftNoShowPenaltyAmount();
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        String ref = "reservation_id=" + reservationId;
        if (adjustmentDao.existsByRiderCodeAndBookingReference(
            rider.getId(),
            HonorarioAdjustmentCode.SHIFT_NO_SHOW,
            ref
        )) {
            return;
        }
        createAutomatic(
            rider,
            HonorarioAdjustmentCode.SHIFT_NO_SHOW,
            amount,
            null,
            "No-show turno " + ref
        );
    }

    public void recordShiftLateCancel(Rider rider, Pool pool, long reservationId) {
        BigDecimal amount = pool.getShiftLateCancelPenaltyAmount();
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        String ref = "reservation_id=" + reservationId;
        if (adjustmentDao.existsByRiderCodeAndBookingReference(
            rider.getId(),
            HonorarioAdjustmentCode.SHIFT_LATE_CANCEL,
            ref
        )) {
            return;
        }
        createAutomatic(
            rider,
            HonorarioAdjustmentCode.SHIFT_LATE_CANCEL,
            amount,
            null,
            "Cancelación tardía " + ref
        );
    }

    public void recordOrderAbandoned(Rider rider, Pool pool, Order order) {
        if (!Boolean.TRUE.equals(pool.getPenalizeOrderAbandoned())) {
            return;
        }
        BigDecimal amount = pool.getOrderAbandonedPenaltyAmount();
        if (amount == null || amount.signum() <= 0) {
            return;
        }
        String ref = "order_id=" + order.getId();
        if (adjustmentDao.existsByRiderCodeAndBookingReference(
            rider.getId(),
            HonorarioAdjustmentCode.ORDER_ABANDONED,
            ref
        )) {
            return;
        }
        createAutomatic(
            rider,
            HonorarioAdjustmentCode.ORDER_ABANDONED,
            amount,
            order,
            "Pedido abandonado " + ref
        );
    }

    public void attachToLiquidation(long liquidationId, List<RiderHonorarioAdjustment> adjustments) {
        Liquidation liquidation = liquidationDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        for (RiderHonorarioAdjustment a : adjustments) {
            if (a.getLiquidation() == null) {
                a.setLiquidation(liquidation);
            }
        }
    }

    private void createAutomatic(
        Rider rider,
        HonorarioAdjustmentCode code,
        BigDecimal amount,
        Order order,
        String notes
    ) {
        RiderHonorarioAdjustment adjustment = new RiderHonorarioAdjustment();
        adjustment.setRider(rider);
        adjustment.setType(HonorarioAdjustmentType.PENALTY);
        adjustment.setCode(code);
        adjustment.setAmount(amount);
        adjustment.setOrder(order);
        adjustment.setNotes(notes);
        adjustmentDao.save(adjustment);
    }
}
