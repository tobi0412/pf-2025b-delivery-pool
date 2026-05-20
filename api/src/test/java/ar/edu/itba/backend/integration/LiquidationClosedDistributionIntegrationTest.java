package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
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

/**
 * REQ 7.2 del informe: tras cerrar liquidación, distribución por comercio y honorarios de riders persistidos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationClosedDistributionIntegrationTest {

    private static final BigDecimal HOURLY_RATE = new BigDecimal("8000.00");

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
    private RiderShiftBookingJpaDao bookingDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void req72_closedLiquidation_exposesBusinessAndRiderDistribution() {
        Pool pool = createPool();
        Business businessA = createBusiness(pool, "Comercio A");
        Business businessB = createBusiness(pool, "Comercio B");
        pool.setAdminBusinessId(businessA.getId());
        poolDao.merge(pool);

        Rider rider = createRider(pool);
        long slotId = createSlot(pool.getId());
        LocalDate monday = LocalDate.of(2026, 5, 11);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        addCompletedBooking(rider, slotId, monday, LocalTime.of(12, 0), LocalTime.of(14, 0));
        deliverOrder(businessA, rider, periodStart.plusHours(2), 2);
        deliverOrder(businessB, rider, periodStart.plusHours(3), 1);
        entityManager.flush();

        var created = liquidationService.create(new LiquidationCreateDTO(pool.getId(), periodStart, periodEnd));
        liquidationService.close(created.id());

        Liquidation closed = liquidationJpaDao.findById(created.id()).orElseThrow();
        assertEquals(LiquidationStatus.CLOSED, closed.getStatus());
        assertNotNull(closed.getHonorarioSnapshot());

        var honorarios = liquidationService.honorarios(created.id());
        assertFalse(honorarios.preview());
        assertTrue(honorarios.reconciliationOk());
        assertEquals(2, honorarios.businesses().size());
        assertFalse(honorarios.riders().isEmpty());

        var bizA = honorarios.businesses().stream()
            .filter(b -> b.businessId().equals(businessA.getId()))
            .findFirst()
            .orElseThrow();
        assertTrue(bizA.deliveriesCount() >= 1);
        assertTrue(bizA.equalShare().compareTo(BigDecimal.ZERO) > 0);
        assertTrue(bizA.totalCost().compareTo(bizA.equalShare()) >= 0);

        var costos = liquidationService.costosComercio(created.id());
        assertEquals(honorarios.businesses().size(), costos.businesses().size());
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
        RiderShiftBooking booking = new RiderShiftBooking();
        booking.setRider(rider);
        booking.setSlot(entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slotId
        ));
        booking.setServiceDate(serviceDate);
        booking.setStatus(ShiftBookingStatus.COMPLETED);
        booking.setCheckedInAt(LocalDateTime.of(serviceDate, start));
        booking.setCheckedOutAt(LocalDateTime.of(serviceDate, end));
        bookingDao.save(booking);
    }

    private Pool createPool() {
        Pool pool = new Pool();
        pool.setName("Liq Dist Pool");
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setHourlyRate(HOURLY_RATE);
        pool.setCostEqualShareRatio(new BigDecimal("0.5000"));
        poolDao.create(pool);
        return pool;
    }

    private Business createBusiness(Pool pool, String name) {
        Business business = new Business(name, name.toLowerCase() + "@test.local", "111", "Addr");
        business.setActive(true);
        business.setLatitude(-34.60);
        business.setLongitude(-58.38);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool) {
        Rider rider = new Rider();
        rider.setFirstName("Juan");
        rider.setSurname("Moto");
        rider.setEmail("liq-dist@test.local");
        rider.setPhone("222");
        rider.setIdentification("LIQ-1");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("LIQ001");
        rider.setAvailable(true);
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
}
