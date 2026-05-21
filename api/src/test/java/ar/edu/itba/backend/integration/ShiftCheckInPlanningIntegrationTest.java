package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.ShiftBookingCreateDTO;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.scheduling.ShiftNoShowScheduler;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderShiftBookingService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.shifts.enforce-shift-on-assign=true")
@Transactional
class ShiftCheckInPlanningIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private RiderShiftBookingService riderShiftBookingService;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderShiftBookingJpaDao bookingDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private ShiftNoShowScheduler shiftNoShowScheduler;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderWithoutCheckInDoesNotReceiveAssignment() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        LocalDate today = LocalDate.now();
        LocalTime start = LocalDateTime.now().minusHours(1).toLocalTime();
        LocalTime end = LocalDateTime.now().plusHours(2).toLocalTime();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(null, today, start, end, "NOW", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), today),
            adminAuth
        );
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
    }

    @Test
    void riderWithCheckInReceivesAssignment() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        LocalDate today = LocalDate.now();
        LocalTime start = LocalDateTime.now().minusHours(1).toLocalTime();
        LocalTime end = LocalDateTime.now().plusHours(2).toLocalTime();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(null, today, start, end, "NOW", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var booking = riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), today),
            adminAuth
        );
        riderShiftBookingService.checkIn(booking.id(), adminAuth);
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        assertEquals(scenario.riderId(), order.getRider().getId());
        assertNotNull(order.getAssignedDate());
    }

    @Test
    void checkInSetsRiderAvailableAndCheckOutClearsIt() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        LocalDate today = LocalDate.now();
        LocalTime start = LocalDateTime.now().minusHours(1).toLocalTime();
        LocalTime end = LocalDateTime.now().plusHours(2).toLocalTime();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(null, today, start, end, "AVAIL", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var booking = riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), today),
            adminAuth
        );

        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setAvailable(false);
        entityManager.flush();

        riderShiftBookingService.checkIn(booking.id(), adminAuth);
        entityManager.flush();
        entityManager.clear();

        assertTrue(riderDao.findById(scenario.riderId()).orElseThrow().getAvailable());

        riderShiftBookingService.checkOut(booking.id(), adminAuth);
        entityManager.flush();
        entityManager.clear();

        assertFalse(riderDao.findById(scenario.riderId()).orElseThrow().getAvailable());
    }

    @Test
    void noShowSchedulerMarksBookingWithoutCheckIn() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        LocalDate today = LocalDate.now();
        LocalTime start = LocalDateTime.now().minusHours(2).toLocalTime();
        LocalTime end = LocalDateTime.now().plusHours(1).toLocalTime();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(null, today, start, end, "PAST", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var booking = riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), today),
            adminAuth
        );
        entityManager.flush();

        shiftNoShowScheduler.markNoShows();
        entityManager.flush();
        entityManager.clear();

        var updated = bookingDao.findById(booking.id()).orElseThrow();
        assertEquals(ShiftBookingStatus.NO_SHOW, updated.getStatus());
    }

    private static UsernamePasswordAuthenticationToken auth(String sub, String role) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority(role))
        );
    }
}
