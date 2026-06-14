package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.PlanningCoordinatesHydrationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PlanningCoordinatesHydrationServiceIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PlanningCoordinatesHydrationService hydrationService;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void hydrateBusinessPickupIfNeeded_returnsExistingCoordinates() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Business business = businessDao.findById(scenario.businessId()).orElseThrow();

        Optional<double[]> coords = hydrationService.hydrateBusinessPickupIfNeeded(business);

        assertTrue(coords.isPresent());
        assertEquals(business.getLatitude(), coords.get()[0], 0.0001);
        assertEquals(business.getLongitude(), coords.get()[1], 0.0001);
    }

    @Test
    void hydrateBusinessPickupIfNeeded_skipsWhenGeocodeNotConfigured() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Business business = businessDao.findById(scenario.businessId()).orElseThrow();
        business.setLatitude(null);
        business.setLongitude(null);
        business.setAddress("Av Siempre Viva 742");
        entityManager.merge(business);

        assertTrue(hydrationService.hydrateBusinessPickupIfNeeded(business).isEmpty());
        assertEquals(null, business.getLatitude());
    }

    @Test
    void hydrateOrderDestinationIfNeeded_returnsExistingCoordinates() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();

        Optional<double[]> coords = hydrationService.hydrateOrderDestinationIfNeeded(order);

        assertTrue(coords.isPresent());
        assertArrayEquals(
            new double[] { order.getDestinationLatitude(), order.getDestinationLongitude() },
            coords.get(),
            0.0001
        );
    }

    @Test
    void hydrateOrderDestinationIfNeeded_skipsWithoutAddress() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Order order = new Order();
        order.setDescription("Sin destino");
        order.setDestinationAddress("");
        order.setStatus(OrderStatus.READY);
        order.setBusiness(businessDao.findById(scenario.businessId()).orElseThrow());
        order.setAmount(new BigDecimal("1000"));
        order.setCreationDate(LocalDateTime.now());
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CARD");
        orderDao.create(order);

        assertTrue(hydrationService.hydrateOrderDestinationIfNeeded(order).isEmpty());
    }
}
