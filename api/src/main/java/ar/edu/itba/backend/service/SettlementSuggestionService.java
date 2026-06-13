package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.SettlementSuggestionDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.SettlementSuggestionReason;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.util.CashDefaults;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class SettlementSuggestionService {

    private final RiderJpaDao riderJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PaymentJpaDao paymentJpaDao;
    private final BusinessJpaDao businessJpaDao;

    public SettlementSuggestionService(
        RiderJpaDao riderJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao,
        BusinessJpaDao businessJpaDao
    ) {
        this.riderJpaDao = riderJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
        this.businessJpaDao = businessJpaDao;
    }

    public SettlementSuggestionDTO suggestForRider(long riderId) {
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        Pool pool = rider.getPool();
        if (pool == null) {
            throw new NotFoundException();
        }
        return suggestForRiderInPool(rider, pool);
    }

    public SettlementSuggestionDTO suggestForRiderInPool(Rider rider, Pool pool) {
        BigDecimal currentCash = safeCash(rider.getCurrentCashAmount());
        BigDecimal cashLimit = CashDefaults.effectiveRiderCashLimit(rider.getCashLimit());
        BigDecimal amountSuggested = currentCash.min(cashLimit);

        List<Order> activeOrders = orderJpaDao.findActiveOrdersForRider(rider.getId());
        if (!activeOrders.isEmpty()) {
            Order first = activeOrders.get(0);
            Business business = first.getBusiness();
            if (business != null) {
                return build(
                    business,
                    SettlementSuggestionReason.NEXT_PICKUP,
                    "Rendí en " + business.getName() + " — próximo retiro de tu ruta",
                    first.getId(),
                    amountSuggested
                );
            }
        }

        Business highestDebt = findHighestOriginDebtBusiness(rider.getId(), pool.getId());
        if (highestDebt != null) {
            return build(
                highestDebt,
                SettlementSuggestionReason.HIGHEST_ORIGIN_DEBT,
                "Rendí en " + highestDebt.getName() + " — mayor efectivo cobrado de sus pedidos",
                null,
                amountSuggested
            );
        }

        Business nearest = findNearestBusiness(rider, pool.getId());
        if (nearest != null) {
            return build(
                nearest,
                SettlementSuggestionReason.ADMIN_FALLBACK,
                "Rendí en " + nearest.getName() + " — comercio más cercano del pool",
                null,
                amountSuggested
            );
        }

        throw new NotFoundException();
    }

    private Business findNearestBusiness(Rider rider, long poolId) {
        if (rider.getLatitude() == null || rider.getLongitude() == null) {
            return businessJpaDao.findByPoolIdOrdered(poolId).stream().findFirst().orElse(null);
        }
        Business best = null;
        double bestMeters = Double.MAX_VALUE;
        for (Business business : businessJpaDao.findByPoolIdOrdered(poolId)) {
            if (business.getLatitude() == null || business.getLongitude() == null) {
                continue;
            }
            double meters = GeoUtils.distanceMeters(
                rider.getLatitude(),
                rider.getLongitude(),
                business.getLatitude(),
                business.getLongitude()
            );
            if (meters < bestMeters) {
                bestMeters = meters;
                best = business;
            }
        }
        return best;
    }

    private Business findHighestOriginDebtBusiness(long riderId, long poolId) {
        Map<Long, BigDecimal> collected = toMap(paymentJpaDao.sumCollectedByBusinessForRider(riderId, poolId));
        Map<Long, BigDecimal> settled = toMap(paymentJpaDao.sumSettledConfirmedByBusinessForRider(riderId, poolId));

        Long bestId = null;
        BigDecimal bestDebt = BigDecimal.ZERO;
        for (Map.Entry<Long, BigDecimal> entry : collected.entrySet()) {
            BigDecimal origin = entry.getValue();
            BigDecimal dest = settled.getOrDefault(entry.getKey(), BigDecimal.ZERO);
            BigDecimal debt = origin.subtract(dest);
            if (debt.compareTo(bestDebt) > 0) {
                bestDebt = debt;
                bestId = entry.getKey();
            }
        }
        if (bestId == null || bestDebt.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }
        return businessJpaDao.findById(bestId).orElse(null);
    }

    private static Map<Long, BigDecimal> toMap(List<Object[]> rows) {
        Map<Long, BigDecimal> out = new HashMap<>();
        for (Object[] row : rows) {
            Long businessId = (Long) row[0];
            BigDecimal amount = row[1] instanceof BigDecimal b ? b : BigDecimal.ZERO;
            if (businessId != null) {
                out.put(businessId, amount);
            }
        }
        return out;
    }

    private static SettlementSuggestionDTO build(
        Business business,
        SettlementSuggestionReason reason,
        String message,
        Long activeOrderId,
        BigDecimal amountSuggested
    ) {
        return new SettlementSuggestionDTO(
            business.getId(),
            business.getName(),
            reason,
            message,
            activeOrderId,
            amountSuggested
        );
    }

    private static BigDecimal safeCash(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
