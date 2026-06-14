package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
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
import ar.edu.itba.backend.service.LiquidationReadModelService;
import ar.edu.itba.backend.service.LiquidationService;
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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationReadModelServiceIntegrationTest {

    private static final String BIZ_A_SUB = "readmodel-biz-a";
    private static final String BIZ_B_SUB = "readmodel-biz-b";
    private static final String RIDER_SUB = "readmodel-rider";

    @Autowired
    private LiquidationReadModelService readModelService;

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
    void honorariosForViewer_riderSeesOnlyOwnLine() {
        var ctx = seedLiquidation();
        HonorarioPreviewDTO full = liquidationQueryService.honorarios(ctx.liquidationId());

        HonorarioPreviewDTO filtered = readModelService.honorariosForViewer(
            ctx.poolId(),
            full,
            riderAuth()
        );

        assertEquals(1, filtered.riders().size());
        assertEquals(ctx.rider().getId(), filtered.riders().getFirst().riderId());
        assertTrue(filtered.businesses().isEmpty());
    }

    @Test
    void businessServicePaymentsForViewer_businessSeesOnlyOwnPayment() {
        var ctx = seedLiquidation();
        List<BusinessServicePaymentDTO> full = liquidationQueryService.businessServicePayments(ctx.liquidationId());

        List<BusinessServicePaymentDTO> filtered = readModelService.businessServicePaymentsForViewer(
            ctx.poolId(),
            full,
            businessAAuth()
        );

        assertEquals(1, filtered.size());
        assertEquals(ctx.businessA().getId(), filtered.getFirst().businessId());
    }

    @Test
    void cashBalancesForViewer_businessSeesOnlyOwnLine() {
        var ctx = seedLiquidation();
        CashBalancePreviewDTO full = liquidationQueryService.cashBalances(ctx.liquidationId());

        CashBalancePreviewDTO filtered = readModelService.cashBalancesForViewer(
            ctx.poolId(),
            full,
            businessAAuth()
        );

        assertEquals(1, filtered.lines().size());
        assertEquals(ctx.businessA().getId(), filtered.lines().getFirst().businessId());
    }

    @Test
    void riderPayoutsForViewer_riderSeesOnlyOwnPayout() {
        var ctx = seedLiquidation();
        List<RiderPayoutDTO> full = liquidationQueryService.riderPayouts(ctx.liquidationId());

        List<RiderPayoutDTO> filtered = readModelService.riderPayoutsForViewer(
            ctx.poolId(),
            full,
            riderAuth()
        );

        assertEquals(1, filtered.size());
        assertEquals(ctx.rider().getId(), filtered.getFirst().riderId());
    }

    private record LiquidationContext(
        long poolId,
        long liquidationId,
        Business businessA,
        Business businessB,
        Rider rider
    ) {}

    private LiquidationContext seedLiquidation() {
        Pool pool = new Pool();
        pool.setName("Read Model Pool");
        pool.setCenterLatitude(PlanningIntegrationFixture.POOL_LAT);
        pool.setCenterLongitude(PlanningIntegrationFixture.POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setHourlyRate(new BigDecimal("8000.00"));
        pool.setCostEqualShareRatio(new BigDecimal("0.5000"));
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        poolDao.create(pool);

        Business businessA = createBusiness(pool, "Comercio A", BIZ_A_SUB);
        Business businessB = createBusiness(pool, "Comercio B", BIZ_B_SUB);
        Rider rider = createRider(pool, RIDER_SUB);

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
        deliverOrder(businessA, rider, monday.atTime(13, 0), 2);
        deliverOrder(businessB, rider, monday.atTime(14, 0), 1);
        entityManager.flush();

        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);
        var created = liquidationService.create(new LiquidationCreateDTO(pool.getId(), periodStart, periodEnd));
        return new LiquidationContext(pool.getId(), created.id(), businessA, businessB, rider);
    }

    private Business createBusiness(Pool pool, String name, String authSub) {
        Business business = new Business(name, name.toLowerCase().replace(' ', '-') + "@test.local", "111", "Addr");
        business.setActive(true);
        business.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.001);
        business.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.001);
        business.setPool(pool);
        business.setAuthUserId(authSub);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool, String authSub) {
        Rider rider = new Rider();
        rider.setFirstName("Juan");
        rider.setSurname("Moto");
        rider.setEmail("readmodel-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("RM-1");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("RM001");
        rider.setActive(true);
        rider.setPool(pool);
        rider.setAuthUserId(authSub);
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

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken businessAAuth() {
        return new UsernamePasswordAuthenticationToken(
            BIZ_A_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }
}
