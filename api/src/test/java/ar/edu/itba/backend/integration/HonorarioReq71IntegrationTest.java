package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.service.HonorarioService;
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
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Caso REQ 7.1 del informe: 3 comercios, α=0,5, 75 h × $8.000 = $600.000, entregas 150/75/25.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class HonorarioReq71IntegrationTest {

    private static final BigDecimal HOURLY = new BigDecimal("8000.00");
    private static final BigDecimal ALPHA = new BigDecimal("0.5000");

    @Autowired
    private HonorarioService honorarioService;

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
    void req71_threeBusinesses_splitMatchesInforme() {
        Pool pool = new Pool();
        pool.setName("REQ71");
        pool.setCenterLatitude(-34.6);
        pool.setCenterLongitude(-58.38);
        pool.setHourlyRate(HOURLY);
        pool.setCostEqualShareRatio(ALPHA);
        pool.setActive(true);
        poolDao.create(pool);

        Business a = biz(pool, "A", "a@t.local");
        Business b = biz(pool, "B", "b@t.local");
        Business c = biz(pool, "C", "c@t.local");
        pool.setAdminBusinessId(a.getId());
        poolDao.merge(pool);

        Rider rider = new Rider();
        rider.setFirstName("R");
        rider.setSurname("1");
        rider.setEmail("r71@test.local");
        rider.setPhone("1");
        rider.setIdentification("R71");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("R71");
        rider.setAvailable(true);
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);

        long slotId = poolShiftSlotService.create(
            pool.getId(),
            new PoolShiftSlotCreateDTO(DayOfWeek.MONDAY, null, LocalTime.of(0, 0), LocalTime.of(3, 0), "B", 1, true)
        ).id();

        LocalDate monday = LocalDate.of(2026, 5, 4);
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        RiderShiftBooking booking = new RiderShiftBooking();
        booking.setRider(rider);
        booking.setSlot(entityManager.getReference(ar.edu.itba.backend.model.PoolShiftSlot.class, slotId));
        booking.setServiceDate(monday);
        booking.setStatus(ShiftBookingStatus.COMPLETED);
        booking.setCheckedInAt(LocalDateTime.of(monday, LocalTime.of(0, 0)));
        booking.setCheckedOutAt(LocalDateTime.of(monday, LocalTime.of(3, 0)));
        bookingDao.save(booking);

        deliver(a, rider, periodStart.plusHours(1), 150);
        deliver(b, rider, periodStart.plusHours(2), 75);
        deliver(c, rider, periodStart.plusHours(3), 25);
        entityManager.flush();

        HonorarioSnapshot snapshot = honorarioService.compute(pool.getId(), periodStart, periodEnd);

        // Política H1: 1 slot de 3 h × $8.000 = $24.000 (misma proporción 60/30/10 que el informe a escala 600k)
        assertEquals(new BigDecimal("24000.00"), snapshot.costoTotalPool());
        assertTrue(snapshot.reconciliationOk());

        var lineA = line(snapshot, a.getId());
        var lineB = line(snapshot, b.getId());
        var lineC = line(snapshot, c.getId());

        assertEquals(new BigDecimal("4000.00"), lineA.equalShare());
        assertEquals(new BigDecimal("4000.00"), lineB.equalShare());
        assertEquals(new BigDecimal("4000.00"), lineC.equalShare());

        assertEquals(new BigDecimal("7200.00"), lineA.dynamicShare());
        assertEquals(new BigDecimal("3600.00"), lineB.dynamicShare());
        assertEquals(new BigDecimal("1200.00"), lineC.dynamicShare());

        assertEquals(new BigDecimal("11200.00"), lineA.totalCost());
        assertEquals(new BigDecimal("7600.00"), lineB.totalCost());
        assertEquals(new BigDecimal("5200.00"), lineC.totalCost());
    }

    private HonorarioSnapshot.BusinessHonorarioLine line(HonorarioSnapshot snapshot, long id) {
        return snapshot.businesses().stream().filter(b -> b.businessId().equals(id)).findFirst().orElseThrow();
    }

    private Business biz(Pool pool, String name, String email) {
        Business business = new Business(name, email, "1", "Addr");
        business.setActive(true);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private void deliver(Business business, Rider rider, LocalDateTime at, int n) {
        for (int i = 0; i < n; i++) {
            Order o = new Order();
            o.setDescription("o");
            o.setDestinationAddress("d");
            o.setStatus(OrderStatus.DELIVERED);
            o.setBusiness(business);
            o.setRider(rider);
            o.setAmount(BigDecimal.TEN);
            o.setCreationDate(at);
            o.setDeliveredDate(at);
            o.setPaymentMethod("CASH");
            orderDao.create(o);
        }
    }
}
