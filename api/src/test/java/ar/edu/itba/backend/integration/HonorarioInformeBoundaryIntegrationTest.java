package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.service.HonorarioService;
import ar.edu.itba.backend.service.OrderReassignService;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Casos T-B6, T-B20 y T-B48 del informe / honorario.md §11.11.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class HonorarioInformeBoundaryIntegrationTest {

    private static final BigDecimal HOURLY_RATE = new BigDecimal("8000.00");
    private static final BigDecimal ALPHA = new BigDecimal("0.5000");

    @Autowired
    private HonorarioService honorarioService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderReassignService orderReassignService;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private ShiftReservationEventJpaDao eventDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Test
    void tb6_deliveryOneSecondAfterPeriodEnd_isExcluded() {
        var ctx = seedPoolWithOneBusiness();
        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));

        deliverOrder(ctx.business(), ctx.rider(), ctx.periodEnd(), 2);
        deliverOrder(ctx.business(), ctx.rider(), ctx.periodEnd().plusSeconds(1), 5);
        entityManager.flush();

        HonorarioSnapshot snapshot = honorarioService.compute(ctx.poolId(), ctx.periodStart(), ctx.periodEnd());

        assertEquals(2, findBusiness(snapshot, ctx.business().getId()).deliveriesCount());
        assertTrue(snapshot.reconciliationOk());
    }

    @Test
    void tb20_threeBusinesses_unevenDeliveries_reconcileExactTotal() {
        Pool pool = createPool();
        Business a = createBusiness(pool, "A", "a-tb20@test.local");
        Business b = createBusiness(pool, "B", "b-tb20@test.local");
        Business c = createBusiness(pool, "C", "c-tb20@test.local");
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool, "rider-tb20@test.local");
        long slotId = createSlot(pool.getId());
        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        addCompletedBooking(rider, slotId, monday, LocalTime.of(12, 0), LocalTime.of(14, 0));
        deliverOrder(a, rider, periodStart.plusHours(2), 1);
        deliverOrder(b, rider, periodStart.plusHours(3), 2);
        deliverOrder(c, rider, periodStart.plusHours(4), 4);
        entityManager.flush();

        HonorarioSnapshot snapshot = honorarioService.compute(pool.getId(), periodStart, periodEnd);

        assertEquals(new BigDecimal("16000.00"), snapshot.costoTotalPool());
        assertTrue(snapshot.reconciliationOk());

        BigDecimal sumBusiness = snapshot.businesses().stream()
            .map(HonorarioSnapshot.BusinessHonorarioLine::totalCost)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(snapshot.costoTotalPool(), sumBusiness);
        long deliveries = snapshot.businesses().stream()
            .mapToLong(HonorarioSnapshot.BusinessHonorarioLine::deliveriesCount)
            .sum();
        assertEquals(7, deliveries);
    }

    @Test
    void tb48_reassign_deliveryCountsForBusiness_deliveredBySecondRider() {
        Pool pool = createPool();
        Business business = createBusiness(pool, "Comercio", "tb48@test.local");
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.merge(pool);

        Rider riderA = createRider(pool, "rider-a-tb48@test.local");
        Rider riderB = createRider(pool, "rider-b-tb48@test.local");
        long slotId = createSlot(pool.getId());
        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        addCompletedBooking(riderA, slotId, monday, LocalTime.of(12, 0), LocalTime.of(14, 0));
        addCompletedBooking(riderB, slotId, monday, LocalTime.of(12, 0), LocalTime.of(14, 0));

        Order order = new Order();
        order.setDescription("Reassign");
        order.setDestinationAddress("Dest");
        order.setStatus(OrderStatus.READY);
        order.setBusiness(business);
        order.setAmount(new BigDecimal("1000"));
        order.setCreationDate(periodStart.plusHours(1));
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CASH");
        orderDao.create(order);
        entityManager.flush();

        fixture.ensureRiderOnShift(pool.getId(), riderA.getId());
        orderService.assignRider(order.getId(), riderA.getId(), null);
        entityManager.flush();

        var adminAuth = new UsernamePasswordAuthenticationToken(
            "admin-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
        orderReassignService.reassignOrder(order.getId(), adminAuth);
        fixture.ensureRiderOnShift(pool.getId(), riderB.getId());
        orderService.assignRider(order.getId(), riderB.getId(), null);
        entityManager.flush();

        order = orderDao.findById(order.getId()).orElseThrow();
        order.setStatus(OrderStatus.DELIVERED);
        order.setDeliveredDate(periodStart.plusHours(5));
        entityManager.flush();

        assertEquals(riderB.getId(), order.getRider().getId());

        HonorarioSnapshot snapshot = honorarioService.compute(pool.getId(), periodStart, periodEnd);
        assertEquals(1, findBusiness(snapshot, business.getId()).deliveriesCount());
        assertTrue(snapshot.reconciliationOk());
    }

    private HonorarioSnapshot.BusinessHonorarioLine findBusiness(HonorarioSnapshot snapshot, long businessId) {
        return snapshot.businesses().stream()
            .filter(b -> b.businessId().equals(businessId))
            .findFirst()
            .orElseThrow();
    }

    private void deliverOrder(Business business, Rider rider, LocalDateTime deliveredAt, int count) {
        for (int i = 0; i < count; i++) {
            Order order = new Order();
            order.setDescription("Entrega " + i);
            order.setDestinationAddress("Dest");
            order.setStatus(OrderStatus.DELIVERED);
            order.setBusiness(business);
            order.setRider(rider);
            order.setAmount(new BigDecimal("1000"));
            order.setCreationDate(deliveredAt.minusHours(1));
            order.setDeliveredDate(deliveredAt);
            order.setNotes("");
            order.setClientPhone("1");
            order.setPaymentMethod("CASH");
            orderDao.create(order);
        }
    }

    private void addCompletedBooking(
        Rider rider,
        long slotId,
        LocalDate serviceDate,
        LocalTime start,
        LocalTime end
    ) {
        ShiftReservationEvent event = new ShiftReservationEvent();
        event.setRider(rider);
        event.setSlot(entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slotId
        ));
        event.setServiceDate(serviceDate);
        event.setEventType(ShiftReservationEventType.COMPLETED);
        event.setOccurredAt(LocalDateTime.of(serviceDate, end));
        eventDao.save(event);
    }

    private SeedContext seedPoolWithOneBusiness() {
        Pool pool = createPool();
        Business business = createBusiness(pool, "Comercio", "tb6@test.local");
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.merge(pool);
        Rider rider = createRider(pool, "rider-tb6@test.local");
        long slotId = createSlot(pool.getId());
        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);
        return new SeedContext(pool.getId(), business, rider, slotId, monday, periodStart, periodEnd);
    }

    private Pool createPool() {
        Pool pool = new Pool();
        pool.setName("Boundary Pool");
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setHourlyRate(HOURLY_RATE);
        pool.setCostEqualShareRatio(ALPHA);
        poolDao.create(pool);
        return pool;
    }

    private Business createBusiness(Pool pool, String name, String email) {
        Business business = new Business(name, email, "111", "Addr");
        business.setActive(true);
        business.setLatitude(-34.60);
        business.setLongitude(-58.38);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool, String email) {
        Rider rider = new Rider();
        rider.setFirstName("Juan");
        rider.setSurname("Moto");
        rider.setEmail(email);
        rider.setPhone("222");
        rider.setIdentification("TB-" + email);
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("TB001");
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);
        return rider;
    }

    private long createSlot(long poolId) {
        var slot = poolShiftSlotService.create(
            poolId,
            new PoolShiftSlotCreateDTO(
                DayOfWeek.MONDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "LUNCH",
                2,
                true
            )
        );
        return slot.id();
    }

    private record SeedContext(
        long poolId,
        Business business,
        Rider rider,
        long slotId,
        LocalDate monday,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
    }
}
