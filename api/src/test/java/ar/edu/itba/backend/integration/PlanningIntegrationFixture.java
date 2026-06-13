package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Escenario mínimo con coords para planificación (sin geocoding externo).
 */
@Component
public class PlanningIntegrationFixture {

    public static final double POOL_LAT = -34.6037;
    public static final double POOL_LON = -58.3816;
    public static final String DEFAULT_ADMIN_SUB = "admin-sub";

    private static final AtomicLong SEQ = new AtomicLong();

    private final PoolJpaDao poolDao;
    private final AdminProfileJpaDao adminProfileDao;
    private final BusinessJpaDao businessDao;
    private final RiderJpaDao riderDao;
    private final OrderJpaDao orderDao;
    private final PoolShiftSlotJpaDao slotDao;
    private final ShiftReservationJpaDao reservationDao;

    public PlanningIntegrationFixture(
        PoolJpaDao poolDao,
        AdminProfileJpaDao adminProfileDao,
        BusinessJpaDao businessDao,
        RiderJpaDao riderDao,
        OrderJpaDao orderDao,
        PoolShiftSlotJpaDao slotDao,
        ShiftReservationJpaDao reservationDao
    ) {
        this.poolDao = poolDao;
        this.adminProfileDao = adminProfileDao;
        this.businessDao = businessDao;
        this.riderDao = riderDao;
        this.orderDao = orderDao;
        this.slotDao = slotDao;
        this.reservationDao = reservationDao;
    }

    public record Scenario(long poolId, long businessId, long riderId, Long orderId) {}

    /** Pool + admin + rider sin pool (para discovery/join requests). */
    public record LoneRiderScenario(long poolId, long businessId, long riderId) {}

    /** Pool + comercio + pedido READY, sin repartidores en el pool (REQ 3.3). */
    public record PoolOrderScenario(long poolId, long businessId, long orderId) {}

    @Transactional
    public Scenario seedPoolWithRiderAndBusiness() {
        return seedSingleRiderPendingOrder(POOL_LAT + 0.002, POOL_LON + 0.002, false, true);
    }

    @Transactional
    public Scenario seedPoolWithRiderAndBusinessWithoutCheckIn() {
        return seedSingleRiderPendingOrder(POOL_LAT + 0.002, POOL_LON + 0.002, false, false);
    }

    @Transactional
    public Scenario seedSingleRiderPendingOrder() {
        return seedSingleRiderPendingOrder(POOL_LAT + 0.002, POOL_LON + 0.002, true, true);
    }

    @Transactional
    public Scenario seedSingleRiderPendingOrder(double destLat, double destLon) {
        return seedSingleRiderPendingOrder(destLat, destLon, true, true);
    }

    /** Rider en pool con pedido READY pero sin check-in (no elegible para planning). */
    @Transactional
    public Scenario seedSingleRiderPendingOrderWithoutCheckIn() {
        return seedSingleRiderPendingOrder(POOL_LAT + 0.002, POOL_LON + 0.002, true, false);
    }

    @Transactional
    public Scenario seedSingleRiderPendingOrder(double destLat, double destLon, boolean withPendingOrder) {
        return seedSingleRiderPendingOrder(destLat, destLon, withPendingOrder, true);
    }

    @Transactional
    public Scenario seedSingleRiderPendingOrder(
        double destLat,
        double destLon,
        boolean withPendingOrder,
        boolean withCheckedInShift
    ) {
        long n = SEQ.incrementAndGet();
        Pool pool = new Pool();
        pool.setName("IT Pool " + n);
        pool.setCenterLatitude(POOL_LAT);
        pool.setCenterLongitude(POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setAdminAuthUserId(DEFAULT_ADMIN_SUB);
        poolDao.create(pool);
        ensureAdminProfile(DEFAULT_ADMIN_SUB);

        Business business = new Business("Cafe IT " + n, "cafe-it-" + n + "@test.local", "111", "Av IT 1");
        business.setActive(true);
        business.setLatitude(POOL_LAT + 0.001);
        business.setLongitude(POOL_LON + 0.001);
        business.setPool(pool);
        businessDao.create(business);

        Rider rider = new Rider();
        rider.setFirstName("Ana");
        rider.setSurname("Rider");
        rider.setEmail("ana-rider-it-" + n + "@test.local");
        rider.setPhone("222");
        rider.setIdentification("IT-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("IT001");
        rider.setActive(true);
        rider.setLatitude(POOL_LAT);
        rider.setLongitude(POOL_LON);
        rider.setLocationUpdatedAt(LocalDateTime.now());
        rider.setPool(pool);
        riderDao.create(rider);

        if (withCheckedInShift) {
            ensureRiderOnShift(pool.getId(), rider.getId());
        }

        Long orderId = null;
        if (withPendingOrder) {
            Order order = new Order();
            order.setDescription("Pedido IT");
            order.setDestinationAddress("Destino IT");
            order.setDestinationLatitude(destLat);
            order.setDestinationLongitude(destLon);
            order.setStatus(OrderStatus.READY);
            order.setBusiness(business);
            order.setAmount(new BigDecimal("1500"));
            order.setCreationDate(LocalDateTime.now().minusMinutes(10));
            order.setNotes("");
            order.setClientPhone("333");
            order.setPaymentMethod("CARD");
            orderDao.create(order);
            orderId = order.getId();
        }

        return new Scenario(pool.getId(), business.getId(), rider.getId(), orderId);
    }

    /** Rider queda fuera del pool pero cerca del centro (discovery elegible). */
    @Transactional
    public LoneRiderScenario seedLoneRiderNearPool() {
        var scenario = seedPoolWithRiderAndBusinessWithoutCheckIn();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setPool(null);
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setOpenForRequests(true);
        poolDao.merge(pool);
        return new LoneRiderScenario(scenario.poolId(), scenario.businessId(), scenario.riderId());
    }

    @Transactional
    public Business addOutsiderBusinessNearPool(double lat, double lon) {
        long n = SEQ.incrementAndGet();
        Business business = new Business("Out IT " + n, "out-it-" + n + "@test.local", "777", "Av Out 1");
        business.setActive(true);
        business.setLatitude(lat);
        business.setLongitude(lon);
        businessDao.create(business);
        return business;
    }

    @Transactional
    public Rider addSecondRider(long poolId, double lat, double lon) {
        return addSecondRider(poolId, lat, lon, true);
    }

    @Transactional
    public Rider addSecondRiderWithoutCheckIn(long poolId, double lat, double lon) {
        return addSecondRider(poolId, lat, lon, false);
    }

    private Rider addSecondRider(long poolId, double lat, double lon, boolean withCheckedInShift) {
        long n = SEQ.incrementAndGet();
        Pool pool = poolDao.findById(poolId).orElseThrow();
        Rider rider = new Rider();
        rider.setFirstName("Bruno");
        rider.setSurname("Rider");
        rider.setEmail("bruno-rider-it-" + n + "@test.local");
        rider.setPhone("444");
        rider.setIdentification("IT-2");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("IT002");
        rider.setActive(true);
        rider.setLatitude(lat);
        rider.setLongitude(lon);
        rider.setLocationUpdatedAt(LocalDateTime.now());
        rider.setPool(pool);
        riderDao.create(rider);
        if (withCheckedInShift) {
            ensureRiderOnShift(poolId, rider.getId());
        }
        return rider;
    }

    /** Slot activo hoy + reserva con check-in para elegibilidad de planning. */
    @Transactional
    public void ensureRiderOnShift(long poolId, long riderId) {
        LocalDate today = PoolLocalClock.today(null);
        Pool pool = poolDao.findById(poolId).orElseThrow();
        Rider rider = riderDao.findById(riderId).orElseThrow();

        PoolShiftSlot slot = new PoolShiftSlot();
        slot.setPool(pool);
        slot.setLocalDate(today);
        slot.setStartTime(LocalTime.MIDNIGHT);
        slot.setEndTime(LocalTime.of(23, 59));
        slot.setLabel("IT active");
        slot.setMaxMotorcycles(5);
        slot.setActive(true);
        slotDao.save(slot);

        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slot);
        reservation.setServiceDate(today);
        reservation.setCheckedInAt(PoolLocalClock.now(null));
        reservationDao.save(reservation);
    }

    @Transactional
    public PoolOrderScenario seedPoolWithReadyOrderNoRiders() {
        long n = SEQ.incrementAndGet();
        Pool pool = new Pool();
        pool.setName("IT Pool solo pedido " + n);
        pool.setCenterLatitude(POOL_LAT);
        pool.setCenterLongitude(POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setAdminAuthUserId(DEFAULT_ADMIN_SUB);
        poolDao.create(pool);
        ensureAdminProfile(DEFAULT_ADMIN_SUB);

        Business business = new Business("Solo IT " + n, "solo-it-" + n + "@test.local", "111", "Av IT 1");
        business.setActive(true);
        business.setLatitude(POOL_LAT + 0.001);
        business.setLongitude(POOL_LON + 0.001);
        business.setPool(pool);
        businessDao.create(business);

        Order order = new Order();
        order.setDescription("Pedido sin rider");
        order.setDestinationAddress("Destino IT");
        order.setDestinationLatitude(POOL_LAT + 0.002);
        order.setDestinationLongitude(POOL_LON + 0.002);
        order.setStatus(OrderStatus.READY);
        order.setBusiness(business);
        order.setAmount(new BigDecimal("1500"));
        order.setCreationDate(LocalDateTime.now().minusMinutes(10));
        order.setNotes("");
        order.setClientPhone("333");
        order.setPaymentMethod("CARD");
        orderDao.create(order);

        return new PoolOrderScenario(pool.getId(), business.getId(), order.getId());
    }

    private void ensureAdminProfile(String authUserId) {
        if (adminProfileDao.findByAuthUserId(authUserId).isPresent()) {
            return;
        }
        AdminProfile profile = new AdminProfile();
        profile.setAuthUserId(authUserId);
        profile.setEmail(authUserId + "@test.local");
        profile.setName("Admin IT");
        adminProfileDao.create(profile);
    }

    @Transactional
    public Order addPendingOrder(long businessId, long orderIdOffset) {
        Business business = businessDao.findById(businessId).orElseThrow();
        Order order = new Order();
        order.setDescription("Pedido extra " + orderIdOffset);
        order.setDestinationAddress("Destino extra");
        order.setDestinationLatitude(POOL_LAT + 0.002 + orderIdOffset * 0.0001);
        order.setDestinationLongitude(POOL_LON + 0.002);
        order.setStatus(OrderStatus.READY);
        order.setBusiness(business);
        order.setAmount(new BigDecimal("1000"));
        order.setCreationDate(LocalDateTime.now().minusMinutes(5 + orderIdOffset));
        order.setNotes("");
        order.setClientPhone("555");
        order.setPaymentMethod("CARD");
        orderDao.create(order);
        return order;
    }
}
