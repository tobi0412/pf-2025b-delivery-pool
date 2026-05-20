package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PaymentServiceIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void cashDelivery_increasesRiderCashAndRecordsPayment() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(scenario.orderId(), OrderStatus.DELIVERED, null);
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("1500.00").compareTo(rider.getCurrentCashAmount()));
        assertTrue(paymentJpaDao.existsByOrderIdAndType(scenario.orderId(), PaymentType.CASH_COLLECTED));
    }

    @Test
    void transferDelivery_doesNotIncreaseRiderCash() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("TRANSFER");
        entityManager.merge(order);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(scenario.orderId(), OrderStatus.DELIVERED, null);
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(rider.getCurrentCashAmount()));
        assertTrue(paymentJpaDao.findByRiderId(scenario.riderId(), 10).isEmpty());
    }

    @Test
    void cashAssign_rejectsWhenWouldExceedCashLimit() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000.00"));
        rider.setCurrentCashAmount(new BigDecimal("900.00"));
        entityManager.merge(rider);

        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        order.setAmount(new BigDecimal("200.00"));
        entityManager.merge(order);
        entityManager.flush();

        assertThrows(
            IllegalArgumentException.class,
            () -> orderService.assignRider(scenario.orderId(), scenario.riderId(), null)
        );
    }

    @Test
    void transferAssign_ignoresCashLimit() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000.00"));
        rider.setCurrentCashAmount(new BigDecimal("900.00"));
        entityManager.merge(rider);

        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("TRANSFER");
        order.setAmount(new BigDecimal("5000.00"));
        entityManager.merge(order);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        Order assigned = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(scenario.riderId(), assigned.getRider().getId());
    }

    @Test
    void blockedRider_cannotReceiveAssignment() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashSettlementBlocked(true);
        entityManager.merge(rider);

        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("TRANSFER");
        entityManager.merge(order);
        entityManager.flush();

        assertThrows(
            IllegalArgumentException.class,
            () -> orderService.assignRider(scenario.orderId(), scenario.riderId(), null)
        );
    }
}
