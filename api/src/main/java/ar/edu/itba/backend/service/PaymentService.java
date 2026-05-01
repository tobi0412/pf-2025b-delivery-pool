package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.dto.PaymentDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@Transactional
public class PaymentService {

    private final PaymentJpaDao paymentJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final OrderJpaDao orderJpaDao;

    public PaymentService(
        PaymentJpaDao paymentJpaDao,
        RiderJpaDao riderJpaDao,
        BusinessJpaDao businessJpaDao,
        OrderJpaDao orderJpaDao
    ) {
        this.paymentJpaDao = paymentJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.orderJpaDao = orderJpaDao;
    }

    /**
     * Incrementa efectivo del rider y registra cobro al marcar pedido como entregado (pago CASH).
     */
    public void applyCashCollectionOnDelivery(Order order, Rider rider) {
        if (order.getId() != null && paymentJpaDao.existsByOrderIdAndType(order.getId(), PaymentType.CASH_COLLECTED)) {
            return;
        }
        if (order.getPaymentMethod() == null || !"CASH".equalsIgnoreCase(order.getPaymentMethod().trim())) {
            return;
        }
        BigDecimal amount = order.getAmount() != null ? order.getAmount() : BigDecimal.ZERO;
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        rider.setCurrentCashAmount(current.add(amount));

        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(order.getBusiness());
        p.setOrder(order);
        p.setType(PaymentType.CASH_COLLECTED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.CONFIRMED);
        paymentJpaDao.create(p);
    }

    /** Idempotente: no duplica CASH_COLLECTED si ya existe para el pedido. */
    public void recordCashIfDelivered(long orderId) {
        Order order = orderJpaDao.findById(orderId).orElseThrow(NotFoundException::new);
        if (order.getStatus() != OrderStatus.DELIVERED) {
            throw new IllegalArgumentException("El pedido debe estar entregado (DELIVERED)");
        }
        if (order.getRider() == null) {
            throw new IllegalArgumentException("Pedido sin rider asignado");
        }
        applyCashCollectionOnDelivery(order, order.getRider());
    }

    public void settleCash(CashSettlementDTO dto) {
        Rider rider = riderJpaDao.findById(dto.riderId()).orElseThrow(NotFoundException::new);
        Business business = businessJpaDao.findById(dto.businessId()).orElseThrow(NotFoundException::new);
        BigDecimal amount = dto.amount();
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El monto de liquidación debe ser positivo");
        }
        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        if (current.compareTo(amount) < 0) {
            throw new IllegalArgumentException("El rider no tiene suficiente efectivo registrado");
        }
        rider.setCurrentCashAmount(current.subtract(amount));

        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setOrder(null);
        p.setType(PaymentType.CASH_SETTLED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.CONFIRMED);
        paymentJpaDao.create(p);
    }

    public List<PaymentDTO> listPayments(Long riderId) {
        if (riderId == null) {
            return List.of();
        }
        return paymentJpaDao.findByRiderId(riderId, 100).stream().map(this::toDto).toList();
    }

    private PaymentDTO toDto(Payment p) {
        return new PaymentDTO(
            p.getId(),
            p.getRider() != null ? p.getRider().getId() : null,
            p.getBusiness() != null ? p.getBusiness().getId() : null,
            p.getOrder() != null ? p.getOrder().getId() : null,
            p.getType(),
            p.getAmount(),
            p.getStatus(),
            p.getCreatedAt()
        );
    }

    private static BigDecimal safeCash(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
