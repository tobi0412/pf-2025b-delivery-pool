package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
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
import ar.edu.itba.backend.service.LiquidationQueryService;
import ar.edu.itba.backend.service.LiquidationService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationQueryServiceIntegrationTest {

    private static final BigDecimal HOURLY_RATE = new BigDecimal("8000.00");

    @Autowired
    private LiquidationQueryService liquidationQueryService;

    @Autowired
    private LiquidationService liquidationService;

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

    @Test
    void getAndListByPool_returnLiquidationMetadata() {
        var ctx = seedLiquidation();
        var dto = liquidationQueryService.get(ctx.liquidationId());
        assertEquals(ctx.poolId(), dto.poolId());
        assertNotNull(dto.periodStart());

        var list = liquidationQueryService.listByPool(ctx.poolId());
        assertEquals(1, list.size());
        assertEquals(ctx.liquidationId(), list.getFirst().id());
    }

    @Test
    void riderPay_previewBeforeClose() {
        var ctx = seedLiquidation();
        var riderPayPreview = liquidationQueryService.riderPay(ctx.liquidationId());
        assertTrue(riderPayPreview.preview());
        assertEquals(ctx.poolId(), riderPayPreview.poolId());
        assertFalse(riderPayPreview.riders().isEmpty());
        assertFalse(riderPayPreview.businesses().isEmpty());
    }

    @Test
    void summary_countsDeliveredOrders() {
        var ctx = seedLiquidation();
        var summary = liquidationQueryService.summary(ctx.liquidationId());
        assertEquals(3, summary.ordersDeliveredCount());
        assertEquals(ctx.liquidationId(), summary.liquidationId());
    }

    @Test
    void cashBalances_previewIncludesBusinessLines() {
        var ctx = seedLiquidation();
        var balances = liquidationQueryService.cashBalances(ctx.liquidationId());
        assertTrue(balances.preview());
        assertFalse(balances.lines().isEmpty());
    }

    private record LiquidationContext(long poolId, long liquidationId) {}

    private LiquidationContext seedLiquidation() {
        Pool pool = new Pool();
        pool.setName("Liq Query Pool");
        pool.setCenterLatitude(PlanningIntegrationFixture.POOL_LAT);
        pool.setCenterLongitude(PlanningIntegrationFixture.POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setHourlyRate(HOURLY_RATE);
        pool.setCostEqualShareRatio(new BigDecimal("0.5000"));
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.create(pool);

        Business businessA = createBusiness(pool, "Comercio A");
        Rider rider = createRider(pool);

        long slotId = poolShiftSlotService.create(
            pool.getId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.MONDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "LUNCH",
                2,
                true
            )
        ).id();

        LocalDate monday = LocalDate.of(2026, 5, 11);
        addCompletedBooking(rider, slotId, monday, LocalTime.of(12, 0), LocalTime.of(14, 0));
        deliverOrder(businessA, rider, monday.atTime(13, 0), 3);
        entityManager.flush();

        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);
        var created = liquidationService.create(new LiquidationCreateDTO(pool.getId(), periodStart, periodEnd));
        return new LiquidationContext(pool.getId(), created.id());
    }

    private Business createBusiness(Pool pool, String name) {
        Business business = new Business(name, name.toLowerCase().replace(' ', '-') + "@test.local", "111", "Addr");
        business.setActive(true);
        business.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.001);
        business.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.001);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool) {
        Rider rider = new Rider();
        rider.setFirstName("Juan");
        rider.setSurname("Moto");
        rider.setEmail("liq-query-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("LQ-1");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("LQ001");
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);
        return rider;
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

    private void addCompletedBooking(Rider rider, long slotId, LocalDate serviceDate, LocalTime start, LocalTime end) {
        ShiftReservationEvent event = new ShiftReservationEvent();
        event.setRider(rider);
        event.setSlot(entityManager.getReference(ar.edu.itba.backend.model.PoolShiftSlot.class, slotId));
        event.setServiceDate(serviceDate);
        event.setEventType(ShiftReservationEventType.COMPLETED);
        event.setOccurredAt(LocalDateTime.of(serviceDate, end));
        eventDao.save(event);
    }
}
