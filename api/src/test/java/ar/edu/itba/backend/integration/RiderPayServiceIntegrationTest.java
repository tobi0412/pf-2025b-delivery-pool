package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderPayAdjustment;
import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.service.RiderPayService;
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

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class RiderPayServiceIntegrationTest {

    private static final BigDecimal HOURLY_RATE = new BigDecimal("8000.00");
    private static final BigDecimal ALPHA = new BigDecimal("0.5000");

    @Autowired
    private RiderPayService riderPayService;

    @Autowired
    private LiquidationService liquidationService;

    @Autowired
    private LiquidationJpaDao liquidationJpaDao;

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
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private ShiftReservationEventJpaDao eventDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void b1_businessWithZeroDeliveriesPaysEqualShareOnly() {
        RiderPayContext ctx = seedTwoBusinessPool();
        LocalDateTime start = ctx.periodStart();
        LocalDateTime end = ctx.periodEnd();

        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        entityManager.flush();

        deliverOrder(ctx.businessA(), ctx.rider(), start.plusHours(1), 5);
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), start, end);

        assertEquals(new BigDecimal("16000.00"), snapshot.poolTotalCost());
        assertTrue(snapshot.reconciliationOk());

        RiderPaySnapshot.BusinessCostLine bizA = findBusiness(snapshot, ctx.businessA().getId());
        RiderPaySnapshot.BusinessCostLine bizB = findBusiness(snapshot, ctx.businessB().getId());

        assertEquals(5, bizA.deliveriesCount());
        assertEquals(0, bizB.deliveriesCount());
        assertEquals(new BigDecimal("4000.00"), bizA.equalShare());
        assertEquals(new BigDecimal("4000.00"), bizB.equalShare());
        assertEquals(new BigDecimal("8000.00"), bizA.dynamicShare());
        assertEquals(BigDecimal.ZERO.setScale(2), bizB.dynamicShare());
        assertEquals(new BigDecimal("12000.00"), bizA.totalCost());
        assertEquals(new BigDecimal("4000.00"), bizB.totalCost());
    }

    @Test
    void b2_noDeliveries_dynamicSplitEqually_riderStillPaid() {
        RiderPayContext ctx = seedTwoBusinessPool();
        LocalDateTime start = ctx.periodStart();
        LocalDateTime end = ctx.periodEnd();

        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), start, end);

        assertEquals(RiderPayService.DYNAMIC_FALLBACK_EQUAL, snapshot.dynamicFallback());
        assertEquals(new BigDecimal("16000.00"), snapshot.poolTotalCost());
        assertEquals(1, snapshot.riders().size());
        assertEquals(new BigDecimal("16000.00"), snapshot.riders().getFirst().grossHonorarium());

        RiderPaySnapshot.BusinessCostLine bizA = findBusiness(snapshot, ctx.businessA().getId());
        RiderPaySnapshot.BusinessCostLine bizB = findBusiness(snapshot, ctx.businessB().getId());
        assertEquals(0, bizA.deliveriesCount());
        assertEquals(0, bizB.deliveriesCount());
        assertEquals(new BigDecimal("8000.00"), bizA.totalCost());
        assertEquals(new BigDecimal("8000.00"), bizB.totalCost());
        assertTrue(snapshot.reconciliationOk());
    }

    @Test
    void b10_riderWithZeroDeliveriesButCompletedSlots_hasPositiveRiderPay() {
        RiderPayContext ctx = seedTwoBusinessPool();
        LocalDateTime start = ctx.periodStart();
        LocalDateTime end = ctx.periodEnd();

        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), start, end);

        assertFalse(snapshot.riders().isEmpty());
        RiderPaySnapshot.RiderPayLine riderLine = snapshot.riders().getFirst();
        assertEquals(new BigDecimal("2.0000"), riderLine.hoursBilled());
        assertEquals(new BigDecimal("16000.00"), riderLine.grossHonorarium());
        assertTrue(riderLine.grossHonorarium().compareTo(BigDecimal.ZERO) > 0);
    }

    @Test
    void b13_singleActiveBusiness_getsFullPoolCost() {
        RiderPayContext ctx = seedSingleBusinessPool();
        LocalDateTime start = ctx.periodStart();
        LocalDateTime end = ctx.periodEnd();

        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(10, 0), LocalTime.of(12, 0));
        deliverOrder(ctx.businessA(), ctx.rider(), start.plusHours(1), 3);
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), start, end);

        assertEquals(1, snapshot.businesses().size());
        RiderPaySnapshot.BusinessCostLine biz = snapshot.businesses().getFirst();
        assertEquals(new BigDecimal("16000.00"), snapshot.poolTotalCost());
        assertEquals(new BigDecimal("16000.00"), biz.totalCost());
        assertEquals(new BigDecimal("8000.00"), biz.equalShare());
        assertEquals(new BigDecimal("8000.00"), biz.dynamicShare());
        assertTrue(snapshot.reconciliationOk());
    }

    @Test
    void closeLiquidationTwice_isIdempotentSameSnapshot() {
        RiderPayContext ctx = seedTwoBusinessPool();
        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        entityManager.flush();

        var created = liquidationService.create(new LiquidationCreateDTO(
            ctx.poolId(),
            ctx.periodStart(),
            ctx.periodEnd()
        ));

        liquidationService.close(created.id());
        Liquidation first = liquidationJpaDao.findById(created.id()).orElseThrow();
        RiderPaySnapshot snapshot1 = first.getRiderPaySnapshot();
        assertNotNull(snapshot1);

        liquidationService.close(created.id());
        Liquidation second = liquidationJpaDao.findById(created.id()).orElseThrow();
        RiderPaySnapshot snapshot2 = second.getRiderPaySnapshot();

        assertEquals(snapshot1.poolTotalCost(), snapshot2.poolTotalCost());
        assertEquals(snapshot1.riders().size(), snapshot2.riders().size());
        assertEquals(snapshot1.businesses().size(), snapshot2.businesses().size());
        assertEquals(snapshot1.reconciliationOk(), snapshot2.reconciliationOk());
    }

    @Test
    void cashShortageReducesRiderNetWithoutDoubleCount() {
        RiderPayContext ctx = seedTwoBusinessPool();
        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        entityManager.flush();

        Payment collected = new Payment();
        collected.setRider(ctx.rider());
        collected.setBusiness(ctx.businessA());
        collected.setType(PaymentType.CASH_COLLECTED);
        collected.setAmount(new BigDecimal("5000.00"));
        collected.setCreatedAt(ctx.periodStart().plusHours(2));
        paymentJpaDao.create(collected);

        Payment settled = new Payment();
        settled.setRider(ctx.rider());
        settled.setBusiness(ctx.businessA());
        settled.setType(PaymentType.CASH_SETTLED);
        settled.setAmount(new BigDecimal("2000.00"));
        settled.setCreatedAt(ctx.periodStart().plusHours(3));
        paymentJpaDao.create(settled);
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), ctx.periodStart(), ctx.periodEnd());
        RiderPaySnapshot.RiderPayLine riderLine = snapshot.riders().getFirst();

        assertEquals(new BigDecimal("16000.00"), riderLine.grossHonorarium());
        assertEquals(new BigDecimal("3000.00"), riderLine.cashCompensation());
        assertEquals(new BigDecimal("13000.00"), riderLine.netHonorarium());
        assertEquals(new BigDecimal("13000.00"), snapshot.poolTotalCost());
        assertBusinessTotalsMatchRiderNet(snapshot);
    }

    @Test
    void penalties_areSocializedAcrossBusinesses_andMatchRiderNetTotal() {
        RiderPayContext ctx = seedTwoBusinessPool();
        LocalDateTime start = ctx.periodStart();
        LocalDateTime end = ctx.periodEnd();

        addCompletedBooking(ctx.rider(), ctx.slotId(), ctx.monday(), LocalTime.of(12, 0), LocalTime.of(14, 0));
        deliverOrder(ctx.businessA(), ctx.rider(), start.plusHours(1), 5);
        addPenaltyInPeriod(ctx.rider(), start.plusHours(2), new BigDecimal("500.00"));
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(ctx.poolId(), start, end);
        RiderPaySnapshot.RiderPayLine riderLine = snapshot.riders().getFirst();

        assertEquals(new BigDecimal("16000.00"), riderLine.grossHonorarium());
        assertEquals(new BigDecimal("500.00"), riderLine.penaltiesTotal());
        assertEquals(new BigDecimal("15500.00"), riderLine.netHonorarium());
        assertEquals(new BigDecimal("15500.00"), snapshot.poolTotalCost());
        assertTrue(snapshot.reconciliationOk());
        assertBusinessTotalsMatchRiderNet(snapshot);

        RiderPaySnapshot.BusinessCostLine bizA = findBusiness(snapshot, ctx.businessA().getId());
        RiderPaySnapshot.BusinessCostLine bizB = findBusiness(snapshot, ctx.businessB().getId());
        assertEquals(new BigDecimal("11625.00"), bizA.totalCost());
        assertEquals(new BigDecimal("3875.00"), bizB.totalCost());
    }

    private void assertBusinessTotalsMatchRiderNet(RiderPaySnapshot snapshot) {
        BigDecimal sumRidersNet = snapshot.riders().stream()
            .map(RiderPaySnapshot.RiderPayLine::netHonorarium)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumBusiness = snapshot.businesses().stream()
            .map(RiderPaySnapshot.BusinessCostLine::totalCost)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(sumRidersNet, sumBusiness);
        assertEquals(snapshot.poolTotalCost(), sumBusiness);
    }

    private RiderPaySnapshot.BusinessCostLine findBusiness(RiderPaySnapshot snapshot, long businessId) {
        return snapshot.businesses().stream()
            .filter(b -> b.businessId().equals(businessId))
            .findFirst()
            .orElseThrow();
    }

    private void addPenaltyInPeriod(Rider rider, LocalDateTime createdAt, BigDecimal amount) {
        RiderPayAdjustment adjustment = new RiderPayAdjustment();
        adjustment.setRider(rider);
        adjustment.setType(RiderPayAdjustmentType.PENALTY);
        adjustment.setCode(RiderPayAdjustmentCode.MANUAL_PENALTY);
        adjustment.setAmount(amount);
        adjustment.setNotes("penalty demo");
        adjustment.setCreatedAt(createdAt);
        entityManager.persist(adjustment);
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

    private RiderPayContext seedTwoBusinessPool() {
        Pool pool = createPool();
        Business businessA = createBusiness(pool, "Comercio A", "a@test.local");
        Business businessB = createBusiness(pool, "Comercio B", "b@test.local");
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool, "rider-hon@test.local");
        long slotId = createSlot(pool.getId());

        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        return new RiderPayContext(pool.getId(), businessA, businessB, rider, slotId, monday, periodStart, periodEnd);
    }

    private RiderPayContext seedSingleBusinessPool() {
        Pool pool = createPool();
        Business businessA = createBusiness(pool, "Comercio Solo", "solo@test.local");
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool, "rider-solo@test.local");
        long slotId = createSlot(pool.getId());

        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        return new RiderPayContext(pool.getId(), businessA, null, rider, slotId, monday, periodStart, periodEnd);
    }

    private Pool createPool() {
        Pool pool = new Pool();
        pool.setName("Honorario Pool");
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
        rider.setIdentification("HON-1");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("HON001");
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

    private record RiderPayContext(
        long poolId,
        Business businessA,
        Business businessB,
        Rider rider,
        long slotId,
        LocalDate monday,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
    }
}
