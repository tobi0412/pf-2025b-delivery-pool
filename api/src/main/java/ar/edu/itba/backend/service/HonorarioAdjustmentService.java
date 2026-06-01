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
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.shifts.ShiftReservationTiming;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.math.RoundingMode;
import java.util.List;

@Service
@Transactional
public class HonorarioAdjustmentService {

    private final RiderHonorarioAdjustmentJpaDao adjustmentDao;
    private final PoolJpaDao poolDao;
    private final RiderJpaDao riderDao;
    private final OrderJpaDao orderDao;
    private final LiquidationJpaDao liquidationDao;
    private final ShiftReservationJpaDao shiftReservationDao;

    public HonorarioAdjustmentService(
        RiderHonorarioAdjustmentJpaDao adjustmentDao,
        PoolJpaDao poolDao,
        RiderJpaDao riderDao,
        OrderJpaDao orderDao,
        LiquidationJpaDao liquidationDao,
        ShiftReservationJpaDao shiftReservationDao
    ) {
        this.adjustmentDao = adjustmentDao;
        this.poolDao = poolDao;
        this.riderDao = riderDao;
        this.orderDao = orderDao;
        this.liquidationDao = liquidationDao;
        this.shiftReservationDao = shiftReservationDao;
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

    public void recordShiftNoShow(Rider rider, Pool pool, ShiftReservation reservation) {
        recordHalfShiftPenalty(rider, pool, reservation, HonorarioAdjustmentCode.SHIFT_NO_SHOW, "No-show turno");
    }

    /** Compatibilidad para ajustes históricos/manuales sin snapshot de ocurrencia. */
    public void recordShiftNoShow(Rider rider, Pool pool, long reservationId) {
        recordLegacyShiftPenalty(
            rider,
            HonorarioAdjustmentCode.SHIFT_NO_SHOW,
            pool.getShiftNoShowPenaltyAmount(),
            reservationId,
            "No-show turno"
        );
    }

    public void recordShiftLateCancel(Rider rider, Pool pool, ShiftReservation reservation) {
        recordHalfShiftPenalty(rider, pool, reservation, HonorarioAdjustmentCode.SHIFT_LATE_CANCEL, "Cancelación tardía");
    }

    public void recordShiftLateCancel(Rider rider, Pool pool, long reservationId) {
        recordLegacyShiftPenalty(
            rider,
            HonorarioAdjustmentCode.SHIFT_LATE_CANCEL,
            pool.getShiftLateCancelPenaltyAmount(),
            reservationId,
            "Cancelación tardía"
        );
    }

    private void recordLegacyShiftPenalty(
        Rider rider,
        HonorarioAdjustmentCode code,
        BigDecimal amount,
        long reservationId,
        String label
    ) {
        if (amount == null || amount.signum() <= 0) return;
        String ref = "reservation_id=" + reservationId;
        if (adjustmentDao.existsByRiderCodeAndBookingReference(rider.getId(), code, ref)) return;
        createAutomatic(rider, code, amount, null, label + " " + ref);
    }

    public void recordShiftEarlyCheckout(Rider rider, Pool pool, ShiftReservation reservation) {
        recordHalfShiftPenalty(rider, pool, reservation, HonorarioAdjustmentCode.SHIFT_EARLY_CHECKOUT, "Check-out anticipado");
    }

    public void recordShiftActiveOrdersAtEnd(Rider rider, Pool pool, ShiftReservation reservation) {
        recordHalfShiftPenalty(
            rider,
            pool,
            reservation,
            HonorarioAdjustmentCode.SHIFT_ACTIVE_ORDERS_AT_END,
            "Pedidos activos al cierre"
        );
    }

    private void recordHalfShiftPenalty(
        Rider rider,
        Pool pool,
        ShiftReservation reservation,
        HonorarioAdjustmentCode code,
        String label
    ) {
        BigDecimal hourlyRate = pool.getHourlyRate();
        if (hourlyRate == null || hourlyRate.signum() <= 0) {
            return;
        }
        BigDecimal hours = BigDecimal.valueOf(ShiftReservationTiming.scheduledMinutes(reservation))
            .divide(BigDecimal.valueOf(60), 6, RoundingMode.HALF_UP);
        BigDecimal amount = hourlyRate.multiply(hours)
            .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
        String ref = "reservation_id=" + reservation.getId() + ",service_date=" + reservation.getServiceDate();
        if (adjustmentDao.existsByRiderCodeAndBookingReference(
            rider.getId(),
            code,
            ref
        )) {
            return;
        }
        createAutomatic(
            rider,
            code,
            amount,
            null,
            label + " " + ref
        );
    }

    public void recordOrderAbandoned(Rider rider, Pool pool, Order order) {
        var activeShift = shiftReservationDao.findOpenCheckInForRider(rider.getId());
        if (activeShift.isPresent()) {
            recordHalfShiftPenalty(
                rider,
                pool,
                activeShift.get(),
                HonorarioAdjustmentCode.ORDER_ABANDONED,
                "Pedido abandonado durante turno"
            );
            return;
        }
        if (!Boolean.TRUE.equals(pool.getPenalizeOrderAbandoned())) return;
        BigDecimal amount = pool.getOrderAbandonedPenaltyAmount();
        if (amount == null || amount.signum() <= 0) return;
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
        Rider managedRider = riderDao.findById(rider.getId()).orElseThrow(NotFoundException::new);
        RiderHonorarioAdjustment adjustment = new RiderHonorarioAdjustment();
        adjustment.setRider(managedRider);
        adjustment.setType(HonorarioAdjustmentType.PENALTY);
        adjustment.setCode(code);
        adjustment.setAmount(amount);
        if (order != null) {
            adjustment.setOrder(orderDao.findById(order.getId()).orElseThrow(NotFoundException::new));
        }
        adjustment.setNotes(notes);
        adjustmentDao.save(adjustment);
    }
}
