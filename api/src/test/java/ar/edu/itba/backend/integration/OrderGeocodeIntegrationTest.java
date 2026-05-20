package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.service.GeoapifyGeocodeService;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class OrderGeocodeIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @MockBean
    private GeoapifyGeocodeService geoapifyGeocodeService;

    @Test
    void createOrderGeocodesAndEntersPlanning() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        when(geoapifyGeocodeService.isConfigured()).thenReturn(true);
        when(geoapifyGeocodeService.geocodeFirstLatLon(anyString()))
            .thenReturn(Optional.of(new double[] {
                PlanningIntegrationFixture.POOL_LAT + 0.002,
                PlanningIntegrationFixture.POOL_LON + 0.002
            }));

        var order = orderService.createOrder(
            new OrderCreateDTO(
                "Pedido geocode",
                "Av Corrientes 1234, CABA",
                null,
                null,
                scenario.businessId(),
                new BigDecimal("1500"),
                "",
                "111",
                null,
                "CARD"
            ),
            null
        );
        entityManager.flush();

        assertNotNull(order.getDestinationLatitude());
        assertNotNull(order.getDestinationLongitude());
        assertFalse(Boolean.TRUE.equals(order.getGeocodeFailed()));

        orderService.markReady(order.getId(), null);
        entityManager.flush();
        autoAssignment.assignForPool(scenario.poolId());
        var updated = orderDao.findById(order.getId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, updated.getStatus());
    }

    @Test
    void createOrderGeocodeFailureExcludedFromPlanning() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        when(geoapifyGeocodeService.isConfigured()).thenReturn(true);
        when(geoapifyGeocodeService.geocodeFirstLatLon(anyString())).thenReturn(Optional.empty());

        var order = orderService.createOrder(
            new OrderCreateDTO(
                "Pedido sin geo",
                "Dirección inválida xyz",
                null,
                null,
                scenario.businessId(),
                new BigDecimal("1500"),
                "",
                "111",
                null,
                "CARD"
            ),
            null
        );
        entityManager.flush();

        assertTrue(Boolean.TRUE.equals(order.getGeocodeFailed()));
        assertNull(order.getDestinationLatitude());

        autoAssignment.assignForPool(scenario.poolId());
        var updated = orderDao.findById(order.getId()).orElseThrow();
        assertEquals(OrderStatus.PENDING, updated.getStatus());
    }

    @Test
    void pendingGeocodeRetryResolvesAndEntersPlanning() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        when(geoapifyGeocodeService.isConfigured()).thenReturn(true);
        when(geoapifyGeocodeService.geocodeFirstLatLon(anyString()))
            .thenReturn(Optional.empty())
            .thenReturn(Optional.of(new double[] {
                PlanningIntegrationFixture.POOL_LAT + 0.002,
                PlanningIntegrationFixture.POOL_LON + 0.002
            }));

        var order = orderService.createOrder(
            new OrderCreateDTO(
                "Pedido sin geo inicial",
                "Dirección inválida xyz",
                null,
                null,
                scenario.businessId(),
                new BigDecimal("1500"),
                "",
                "111",
                null,
                "CARD"
            ),
            null
        );
        entityManager.flush();

        assertTrue(Boolean.TRUE.equals(order.getGeocodeFailed()));

        int resolved = orderService.retryPendingGeocodeCandidates();
        entityManager.flush();

        assertEquals(1, resolved);
        var updated = orderDao.findById(order.getId()).orElseThrow();
        assertNotNull(updated.getDestinationLatitude());
        assertFalse(Boolean.TRUE.equals(updated.getGeocodeFailed()));

        orderService.markReady(updated.getId(), null);
        entityManager.flush();
        autoAssignment.assignForPool(scenario.poolId());
        updated = orderDao.findById(order.getId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, updated.getStatus());
    }
}
