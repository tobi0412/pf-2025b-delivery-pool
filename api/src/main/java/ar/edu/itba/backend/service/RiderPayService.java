package ar.edu.itba.backend.service;

import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderPayAdjustment;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderPayAdjustmentJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.util.DisplayNames;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RiderPayService {

    /** Política H2: presencia real entre check-in y check-out, incluyendo fracciones de hora. */
    private static final String HOUR_POLICY = "H2_REAL_PRESENCE";

    /** Fallback B2 cuando Σ n_b = 0: repartir tramo dinámico en partes iguales entre comercios activos. */
    public static final String DYNAMIC_FALLBACK_EQUAL = "EQUAL_SPLIT_WHEN_NO_DELIVERIES";

    private static final int MONEY_SCALE = 2;
    private static final int HOUR_SCALE = 4;

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final ShiftReservationEventJpaDao eventJpaDao;
    private final ShiftReservationJpaDao reservationJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PaymentJpaDao paymentJpaDao;
    private final RiderPayAdjustmentJpaDao adjustmentJpaDao;
    private final PlatformUsageFeeService platformUsageFeeService;

    public RiderPayService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        ShiftReservationEventJpaDao eventJpaDao,
        ShiftReservationJpaDao reservationJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao,
        RiderPayAdjustmentJpaDao adjustmentJpaDao,
        PlatformUsageFeeService platformUsageFeeService
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.eventJpaDao = eventJpaDao;
        this.reservationJpaDao = reservationJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
        this.adjustmentJpaDao = adjustmentJpaDao;
        this.platformUsageFeeService = platformUsageFeeService;
    }

    @Transactional(readOnly = true)
    public RiderPaySnapshot compute(long poolId, LocalDateTime periodStart, LocalDateTime periodEnd) {
        return compute(poolId, periodStart, periodEnd, null);
    }

    @Transactional(readOnly = true)
    public RiderPaySnapshot compute(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd,
        Long liquidationId
    ) {
        validatePeriod(periodStart, periodEnd);
        Pool pool = poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);

        BigDecimal hourlyRate = pool.getHourlyRate() != null ? pool.getHourlyRate() : BigDecimal.ZERO;
        BigDecimal alpha = pool.getCostEqualShareRatio() != null
            ? pool.getCostEqualShareRatio()
            : new BigDecimal("0.5000");

        List<Business> activeBusinesses = businessJpaDao.findByPoolIdOrdered(poolId).stream()
            .filter(b -> Boolean.TRUE.equals(b.getActive()))
            .toList();
        if (activeBusinesses.isEmpty()) {
            throw new IllegalStateException("no_active_businesses");
        }

        Map<Long, RiderAccumulator> riderHours = accumulateRiderHours(poolId, periodStart, periodEnd);
        List<RiderPayAdjustment> periodAdjustments =
            adjustmentJpaDao.findForPoolInPeriod(poolId, periodStart, periodEnd);
        List<RiderPaySnapshot.RiderPayLine> riderLines = buildRiderLines(
            poolId,
            periodStart,
            periodEnd,
            hourlyRate,
            riderHours,
            periodAdjustments
        );

        BigDecimal fleetTotalCost = riderLines.stream()
            .map(RiderPaySnapshot.RiderPayLine::grossHonorarium)
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        PlatformUsageFeeService.PlatformUsageFee platformUsageFee =
            platformUsageFeeService.compute(poolId, periodStart, periodEnd);
        BigDecimal platformFeePeriod = platformUsageFee.total();
        BigDecimal poolTotalCost = money(fleetTotalCost.add(platformFeePeriod));

        Map<Long, Long> deliveriesByBusiness = loadDeliveriesByBusiness(poolId, periodStart, periodEnd);
        long totalDeliveries = deliveriesByBusiness.values().stream().mapToLong(Long::longValue).sum();

        List<RiderPaySnapshot.BusinessCostLine> businessLines = buildBusinessLines(
            activeBusinesses,
            deliveriesByBusiness,
            fleetTotalCost,
            platformFeePeriod,
            alpha,
            totalDeliveries
        );

        boolean reconciliationOk = reconcileBusinessTotals(businessLines, poolTotalCost);

        List<RiderPaySnapshot.AdjustmentLine> adjustmentLines = periodAdjustments.stream()
            .map(this::toAdjustmentLine)
            .toList();

        return new RiderPaySnapshot(
            poolId,
            liquidationId,
            periodStart,
            periodEnd,
            money(fleetTotalCost),
            money(platformFeePeriod),
            toUsageBreakdown(platformUsageFee),
            poolTotalCost,
            alpha,
            reconciliationOk,
            HOUR_POLICY,
            totalDeliveries == 0 ? DYNAMIC_FALLBACK_EQUAL : null,
            riderLines,
            businessLines,
            adjustmentLines
        );
    }

    private static RiderPaySnapshot.PlatformUsageBreakdown toUsageBreakdown(
        PlatformUsageFeeService.PlatformUsageFee fee
    ) {
        return new RiderPaySnapshot.PlatformUsageBreakdown(
            fee.periodDays(),
            fee.deliveries(),
            fee.ordersCreated(),
            fee.planningRuns(),
            fee.infraBaseComponent(),
            fee.deliveryComponent(),
            fee.orderComponent(),
            fee.planningComponent()
        );
    }

    private static void validatePeriod(LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (periodStart == null || periodEnd == null) {
            throw new IllegalArgumentException("period_start y period_end son obligatorios");
        }
        if (!periodStart.isBefore(periodEnd)) {
            throw new IllegalArgumentException("period_start debe ser anterior a period_end");
        }
    }

    private Map<Long, RiderAccumulator> accumulateRiderHours(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        Map<Long, RiderAccumulator> byRider = new LinkedHashMap<>();
        for (ShiftReservationEvent event : eventJpaDao.findBillableCompletedInPoolBetween(poolId, periodStart, periodEnd)) {
            Rider rider = event.getRider();
            BigDecimal hours = presenceHours(
                event.getPresenceStartedAt(),
                event.getPresenceEndedAt(),
                periodStart,
                periodEnd
            );
            RiderAccumulator acc = byRider.computeIfAbsent(rider.getId(), id -> new RiderAccumulator(rider));
            acc.addHours(hours);
            acc.incrementSlots();
        }
        for (ShiftReservation reservation : reservationJpaDao.findCheckedInOverlappingPeriod(poolId, periodStart, periodEnd)) {
            if (reservation.getCheckedOutAt() != null) {
                continue;
            }
            Rider rider = reservation.getRider();
            BigDecimal hours = presenceHours(
                PoolLocalClock.toInstant(reservation.getCheckedInAt()),
                PoolLocalClock.instant(),
                periodStart,
                periodEnd
            );
            RiderAccumulator acc = byRider.computeIfAbsent(rider.getId(), id -> new RiderAccumulator(rider));
            acc.addHours(hours);
            acc.incrementSlots();
        }
        return byRider;
    }

    private List<RiderPaySnapshot.RiderPayLine> buildRiderLines(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd,
        BigDecimal hourlyRate,
        Map<Long, RiderAccumulator> riderHours,
        List<RiderPayAdjustment> adjustments
    ) {
        Map<Long, BigDecimal> penaltiesByRider = new HashMap<>();
        Map<Long, BigDecimal> bonusesByRider = new HashMap<>();
        for (RiderPayAdjustment adj : adjustments) {
            long riderId = adj.getRider().getId();
            if (adj.getType() == RiderPayAdjustmentType.PENALTY) {
                penaltiesByRider.merge(riderId, adj.getAmount(), BigDecimal::add);
            } else {
                bonusesByRider.merge(riderId, adj.getAmount(), BigDecimal::add);
            }
        }

        Map<Long, Rider> ridersById = new LinkedHashMap<>();
        for (RiderAccumulator acc : riderHours.values()) {
            ridersById.put(acc.rider().getId(), acc.rider());
        }
        for (RiderPayAdjustment adj : adjustments) {
            ridersById.putIfAbsent(adj.getRider().getId(), adj.getRider());
        }

        List<RiderPaySnapshot.RiderPayLine> lines = new ArrayList<>();
        for (Rider rider : ridersById.values()) {
            RiderAccumulator acc = riderHours.get(rider.getId());
            boolean blocked = Boolean.TRUE.equals(rider.getCashSettlementBlocked());
            BigDecimal hours = blocked || acc == null ? BigDecimal.ZERO : acc.hours();
            BigDecimal gross = money(hours.multiply(hourlyRate));

            BigDecimal collected = paymentJpaDao.sumAmountByRiderAndTypeInPeriod(
                PaymentType.CASH_COLLECTED,
                rider.getId(),
                poolId,
                periodStart,
                periodEnd
            );
            BigDecimal settled = paymentJpaDao.sumAmountByRiderAndTypeInPeriod(
                PaymentType.CASH_SETTLED,
                rider.getId(),
                poolId,
                periodStart,
                periodEnd
            );
            BigDecimal cashCompensation = money(collected.subtract(settled).max(BigDecimal.ZERO));
            BigDecimal penalties = money(penaltiesByRider.getOrDefault(rider.getId(), BigDecimal.ZERO));
            BigDecimal bonuses = money(bonusesByRider.getOrDefault(rider.getId(), BigDecimal.ZERO));
            BigDecimal net = money(gross.subtract(penalties).add(bonuses).subtract(cashCompensation));

            lines.add(new RiderPaySnapshot.RiderPayLine(
                rider.getId(),
                DisplayNames.rider(rider),
                rider.getType() != null ? rider.getType().name() : null,
                hours.setScale(HOUR_SCALE, RoundingMode.HALF_UP),
                hourlyRate,
                gross,
                penalties,
                bonuses,
                cashCompensation,
                net,
                blocked,
                blocked,
                acc != null ? acc.slots() : 0
            ));
        }
        lines.sort(Comparator.comparing(RiderPaySnapshot.RiderPayLine::riderId));
        return lines;
    }

    private RiderPaySnapshot.AdjustmentLine toAdjustmentLine(RiderPayAdjustment adj) {
        return new RiderPaySnapshot.AdjustmentLine(
            adj.getId(),
            adj.getRider().getId(),
            adj.getType().name(),
            adj.getCode().name(),
            money(adj.getAmount()),
            adj.getOrder() != null ? adj.getOrder().getId() : null,
            adj.getNotes()
        );
    }

    private Map<Long, Long> loadDeliveriesByBusiness(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        Map<Long, Long> map = new HashMap<>();
        for (Object[] row : orderJpaDao.countDeliveredByBusinessInPoolBetween(poolId, periodStart, periodEnd)) {
            Long businessId = (Long) row[0];
            Long count = (Long) row[1];
            map.put(businessId, count);
        }
        return map;
    }

    private List<RiderPaySnapshot.BusinessCostLine> buildBusinessLines(
        List<Business> activeBusinesses,
        Map<Long, Long> deliveriesByBusiness,
        BigDecimal fleetTotalCost,
        BigDecimal platformFeePeriod,
        BigDecimal alpha,
        long totalDeliveries
    ) {
        int businessCount = activeBusinesses.size();
        BigDecimal tramoIgual = money(fleetTotalCost.multiply(alpha));
        BigDecimal tramoDinamico = money(fleetTotalCost.subtract(tramoIgual));
        BigDecimal equalShareEach = businessCount > 0
            ? money(tramoIgual.divide(BigDecimal.valueOf(businessCount), MONEY_SCALE + 4, RoundingMode.HALF_UP))
            : BigDecimal.ZERO;
        BigDecimal platformShareEach = businessCount > 0
            ? money(platformFeePeriod.divide(BigDecimal.valueOf(businessCount), MONEY_SCALE + 4, RoundingMode.HALF_UP))
            : BigDecimal.ZERO;

        List<RiderPaySnapshot.BusinessCostLine> lines = new ArrayList<>();
        for (Business business : activeBusinesses) {
            long deliveries = deliveriesByBusiness.getOrDefault(business.getId(), 0L);
            BigDecimal dynamicShare;
            if (totalDeliveries == 0) {
                dynamicShare = businessCount > 0
                    ? money(tramoDinamico.divide(BigDecimal.valueOf(businessCount), MONEY_SCALE + 4, RoundingMode.HALF_UP))
                    : BigDecimal.ZERO;
            } else if (deliveries == 0) {
                dynamicShare = money(BigDecimal.ZERO);
            } else {
                BigDecimal weight = BigDecimal.valueOf(deliveries)
                    .divide(BigDecimal.valueOf(totalDeliveries), MONEY_SCALE + 4, RoundingMode.HALF_UP);
                dynamicShare = money(tramoDinamico.multiply(weight));
            }
            BigDecimal total = money(equalShareEach.add(dynamicShare).add(platformShareEach));
            lines.add(new RiderPaySnapshot.BusinessCostLine(
                business.getId(),
                business.getName(),
                deliveries,
                equalShareEach,
                dynamicShare,
                platformShareEach,
                total
            ));
        }

        BigDecimal grandTotal = money(fleetTotalCost.add(platformFeePeriod));
        applyRoundingAdjustment(lines, grandTotal);
        return lines;
    }

    /** B20: ajuste ±0.01 al comercio con mayor peso para cuadrar totales. */
    private void applyRoundingAdjustment(
        List<RiderPaySnapshot.BusinessCostLine> lines,
        BigDecimal poolTotalCost
    ) {
        if (lines.isEmpty()) {
            return;
        }
        BigDecimal sum = lines.stream()
            .map(RiderPaySnapshot.BusinessCostLine::totalCost)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal diff = money(poolTotalCost.subtract(sum));
        if (diff.signum() == 0) {
            return;
        }
        RiderPaySnapshot.BusinessCostLine target = lines.stream()
            .max(Comparator.comparing(RiderPaySnapshot.BusinessCostLine::deliveriesCount)
                .thenComparing(RiderPaySnapshot.BusinessCostLine::businessId))
            .orElseThrow();
        int idx = lines.indexOf(target);
        RiderPaySnapshot.BusinessCostLine adjusted = new RiderPaySnapshot.BusinessCostLine(
            target.businessId(),
            target.businessName(),
            target.deliveriesCount(),
            target.equalShare(),
            money(target.dynamicShare().add(diff)),
            target.platformFee(),
            money(target.totalCost().add(diff))
        );
        lines.set(idx, adjusted);
    }

    private boolean reconcileBusinessTotals(
        List<RiderPaySnapshot.BusinessCostLine> businessLines,
        BigDecimal poolTotalCost
    ) {
        BigDecimal sum = businessLines.stream()
            .map(RiderPaySnapshot.BusinessCostLine::totalCost)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        return money(sum).compareTo(money(poolTotalCost)) == 0;
    }

    static BigDecimal slotHours(PoolShiftSlot slot) {
        long minutes = Duration.between(slot.getStartTime(), slot.getEndTime()).toMinutes();
        if (minutes <= 0) {
            minutes += 24 * 60;
        }
        return BigDecimal.valueOf(minutes)
            .divide(BigDecimal.valueOf(60), HOUR_SCALE, RoundingMode.HALF_UP);
    }

    static BigDecimal presenceHours(
        Instant presenceStart,
        Instant presenceEnd,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
        Instant from = presenceStart.isAfter(PoolLocalClock.toInstant(periodStart))
            ? presenceStart
            : PoolLocalClock.toInstant(periodStart);
        Instant to = presenceEnd.isBefore(PoolLocalClock.toInstant(periodEnd))
            ? presenceEnd
            : PoolLocalClock.toInstant(periodEnd);
        if (!from.isBefore(to)) {
            return BigDecimal.ZERO.setScale(HOUR_SCALE, RoundingMode.HALF_UP);
        }
        return BigDecimal.valueOf(Duration.between(from, to).toSeconds())
            .divide(BigDecimal.valueOf(3600), HOUR_SCALE, RoundingMode.HALF_UP);
    }

    private static BigDecimal money(BigDecimal value) {
        return value.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    private static final class RiderAccumulator {
        private final Rider rider;
        private BigDecimal hours = BigDecimal.ZERO;
        private int slots;

        RiderAccumulator(Rider rider) {
            this.rider = rider;
        }

        void addHours(BigDecimal h) {
            hours = hours.add(h);
        }

        void incrementSlots() {
            slots++;
        }

        Rider rider() {
            return rider;
        }

        BigDecimal hours() {
            return hours;
        }

        int slots() {
            return slots;
        }
    }
}
