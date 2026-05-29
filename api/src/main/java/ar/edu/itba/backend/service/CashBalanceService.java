package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class CashBalanceService {

    private static final BigDecimal RECONCILIATION_TOLERANCE = new BigDecimal("0.01");

    private final PaymentJpaDao paymentJpaDao;
    private final BusinessJpaDao businessJpaDao;

    public CashBalanceService(PaymentJpaDao paymentJpaDao, BusinessJpaDao businessJpaDao) {
        this.paymentJpaDao = paymentJpaDao;
        this.businessJpaDao = businessJpaDao;
    }

    public CashBalanceSnapshot compute(
        long poolId,
        LocalDateTime periodStart,
        LocalDateTime periodEnd,
        Long liquidationId
    ) {
        Map<Long, BigDecimal> collected = toMap(
            paymentJpaDao.sumCollectedByBusinessInPoolPeriod(poolId, periodStart, periodEnd)
        );
        Map<Long, BigDecimal> settled = toMap(
            paymentJpaDao.sumSettledConfirmedByBusinessInPoolPeriod(poolId, periodStart, periodEnd)
        );

        Map<Long, Business> businesses = new LinkedHashMap<>();
        for (Business b : businessJpaDao.findByPoolIdOrdered(poolId)) {
            businesses.put(b.getId(), b);
        }
        for (Long id : collected.keySet()) {
            businesses.computeIfAbsent(id, k -> businessJpaDao.findById(k).orElse(null));
        }
        for (Long id : settled.keySet()) {
            businesses.computeIfAbsent(id, k -> businessJpaDao.findById(k).orElse(null));
        }

        BigDecimal totalCollected = BigDecimal.ZERO;
        BigDecimal totalSettled = BigDecimal.ZERO;
        List<CashBalanceSnapshot.CashBalanceLine> lines = businesses.entrySet().stream()
            .filter(e -> e.getValue() != null)
            .map(e -> {
                Long businessId = e.getKey();
                Business business = e.getValue();
                BigDecimal origin = collected.getOrDefault(businessId, BigDecimal.ZERO);
                BigDecimal destination = settled.getOrDefault(businessId, BigDecimal.ZERO);
                BigDecimal net = destination.subtract(origin);
                return new CashBalanceSnapshot.CashBalanceLine(
                    businessId,
                    business.getName(),
                    origin,
                    destination,
                    BigDecimal.ZERO,
                    net,
                    resolveCashAction(net)
                );
            })
            .toList();

        for (CashBalanceSnapshot.CashBalanceLine line : lines) {
            totalCollected = totalCollected.add(line.cashOriginTotal());
            totalSettled = totalSettled.add(line.cashDestinationTotal());
        }

        boolean reconciliationOk = totalCollected.subtract(totalSettled).abs().compareTo(RECONCILIATION_TOLERANCE) <= 0;

        return new CashBalanceSnapshot(
            poolId,
            liquidationId,
            periodStart,
            periodEnd,
            lines,
            totalCollected,
            totalSettled,
            reconciliationOk
        );
    }

    /**
     * Saldo de liquidación = posición de efectivo − costo del servicio.
     * Positivo: el admin transfiere al comercio. Negativo: el comercio transfiere al admin.
     */
    public CashBalanceSnapshot withSettlementBalance(
        CashBalanceSnapshot snapshot,
        Map<Long, BigDecimal> serviceCostsByBusiness
    ) {
        List<CashBalanceSnapshot.CashBalanceLine> lines = snapshot.lines().stream()
            .map(line -> {
                BigDecimal serviceCost = serviceCostsByBusiness.getOrDefault(line.businessId(), BigDecimal.ZERO);
                BigDecimal cashPosition = line.cashOriginTotal().subtract(line.cashDestinationTotal());
                BigDecimal settlementBalance = cashPosition.subtract(serviceCost);
                return new CashBalanceSnapshot.CashBalanceLine(
                    line.businessId(),
                    line.businessName(),
                    line.cashOriginTotal(),
                    line.cashDestinationTotal(),
                    serviceCost,
                    settlementBalance,
                    resolveSettlementAction(settlementBalance)
                );
            })
            .toList();
        return new CashBalanceSnapshot(
            snapshot.poolId(),
            snapshot.liquidationId(),
            snapshot.periodStart(),
            snapshot.periodEnd(),
            lines,
            snapshot.poolCashCollectedTotal(),
            snapshot.poolCashSettledConfirmedTotal(),
            snapshot.reconciliationOk()
        );
    }

    private static CashBalanceSnapshot.CashBalanceAction resolveCashAction(BigDecimal cashNet) {
        if (cashNet.compareTo(BigDecimal.ZERO) > 0) {
            return CashBalanceSnapshot.CashBalanceAction.PAY_TO_ADMIN;
        }
        if (cashNet.compareTo(BigDecimal.ZERO) < 0) {
            return CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN;
        }
        return CashBalanceSnapshot.CashBalanceAction.BALANCED;
    }

    private static CashBalanceSnapshot.CashBalanceAction resolveSettlementAction(BigDecimal settlementBalance) {
        if (settlementBalance.compareTo(BigDecimal.ZERO) > 0) {
            return CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN;
        }
        if (settlementBalance.compareTo(BigDecimal.ZERO) < 0) {
            return CashBalanceSnapshot.CashBalanceAction.PAY_TO_ADMIN;
        }
        return CashBalanceSnapshot.CashBalanceAction.BALANCED;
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
}
