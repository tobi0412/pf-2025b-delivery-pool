package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.dto.SettlementSuggestionDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.util.CashDefaults;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.Optional;

/**
 * Gracia de rendición en próximo local (spec 023).
 */
@Service
@Transactional
public class SettlementGraceService {

    public static final String REASON_GRACE_EXPIRED = "SETTLEMENT_GRACE_EXPIRED";
    public static final String REASON_REJECTED_OVER_LIMIT = "SETTLEMENT_REJECTED_OVER_LIMIT";

    private final CashSettlementProperties properties;
    private final SettlementSuggestionService settlementSuggestionService;
    private final PaymentJpaDao paymentJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final OrderReassignService orderReassignService;
    private final RiderComplianceService complianceService;

    public SettlementGraceService(
        CashSettlementProperties properties,
        SettlementSuggestionService settlementSuggestionService,
        PaymentJpaDao paymentJpaDao,
        BusinessJpaDao businessJpaDao,
        OrderReassignService orderReassignService,
        RiderComplianceService complianceService
    ) {
        this.properties = properties;
        this.settlementSuggestionService = settlementSuggestionService;
        this.paymentJpaDao = paymentJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.orderReassignService = orderReassignService;
        this.complianceService = complianceService;
    }

    public void afterCashBalanceChanged(Rider rider) {
        RiderCashBalanceHelper.refreshCashLimitExceededAt(rider);
        if (RiderCashBalanceHelper.isSettlementRequired(rider)) {
            if (properties.isGraceEnabled()) {
                enterSettlementDueIfNeeded(rider);
            }
        } else {
            clearSettlementDue(rider);
        }
    }

    public void enterSettlementDueIfNeeded(Rider rider) {
        if (!properties.isGraceEnabled() || !RiderCashBalanceHelper.isSettlementRequired(rider)) {
            return;
        }
        if (rider.getSettlementDueDeadlineAt() != null && rider.getSettlementDueBusinessId() != null) {
            return;
        }
        Pool pool = rider.getPool();
        if (pool == null) {
            return;
        }
        try {
            SettlementSuggestionDTO suggestion = settlementSuggestionService.suggestForRiderInPool(rider, pool);
            rider.setSettlementDueBusinessId(suggestion.suggestedBusinessId());
            int hours = resolveGraceHours(pool);
            rider.setSettlementDueDeadlineAt(LocalDateTime.now().plusHours(hours));
        } catch (NotFoundException ignored) {
            // Sin sugerencia: se mantiene exclusión clásica por cash_limit.
        }
    }

    public void clearSettlementDue(Rider rider) {
        rider.setSettlementDueBusinessId(null);
        rider.setSettlementDueDeadlineAt(null);
    }

    public boolean isInSettlementDue(Rider rider) {
        return properties.isGraceEnabled()
            && rider.getSettlementDueDeadlineAt() != null
            && rider.getSettlementDueBusinessId() != null
            && RiderCashBalanceHelper.isSettlementRequired(rider)
            && !Boolean.TRUE.equals(rider.getCashSettlementBlocked());
    }

    public int resolveGraceHours(Pool pool) {
        if (pool != null && pool.getSettlementGraceHours() != null && pool.getSettlementGraceHours() > 0) {
            return pool.getSettlementGraceHours();
        }
        return Math.max(1, properties.getGraceHours());
    }

    /**
     * Motivo de rechazo planning/assign para pedido CASH, vacío si permitido.
     */
    public Optional<String> rejectCashPairReason(
        Rider rider,
        long pickupBusinessId,
        BigDecimal orderAmount,
        String paymentMethod
    ) {
        if (paymentMethod == null || !"CASH".equalsIgnoreCase(paymentMethod.trim())) {
            return Optional.empty();
        }
        BigDecimal amount = orderAmount != null ? orderAmount : BigDecimal.ZERO;
        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        BigDecimal limit = CashDefaults.effectiveRiderCashLimit(rider.getCashLimit());

        if (isInSettlementDue(rider)) {
            Long dueBusinessId = rider.getSettlementDueBusinessId();
            if (dueBusinessId != null && dueBusinessId.equals(pickupBusinessId)) {
                return Optional.empty();
            }
            return Optional.of("settlement_due_wrong_pickup");
        }

        if (current.add(amount).compareTo(limit) > 0) {
            return Optional.of("cash_limit");
        }
        return Optional.empty();
    }

    public Optional<String> rejectCashPairReason(PlanningCashContext ctx) {
        return rejectCashPairReason(
            ctx.rider(),
            ctx.pickupBusinessId(),
            ctx.orderAmount(),
            ctx.paymentMethod()
        );
    }

    public void assertPickupAllowed(Order order, Rider rider) {
        if (!properties.isRequireSettlementBeforePickupAtDueBusiness() || !isInSettlementDue(rider)) {
            return;
        }
        if (order.getBusiness() == null || rider.getSettlementDueBusinessId() == null) {
            return;
        }
        if (!Objects.equals(order.getBusiness().getId(), rider.getSettlementDueBusinessId())) {
            return;
        }
        if (!RiderCashBalanceHelper.isSettlementRequired(rider)) {
            return;
        }
        long riderId = rider.getId();
        long businessId = rider.getSettlementDueBusinessId();
        if (paymentJpaDao.existsOpenCashSettlementAtBusiness(riderId, businessId)) {
            return;
        }
        String businessName = businessJpaDao.findById(businessId)
            .map(b -> b.getName() != null ? b.getName() : "el comercio indicado")
            .orElse("el comercio indicado");
        throw new ConflictException(
            "Debés rendir efectivo en " + businessName + " antes de retirar el pedido."
        );
    }

    public void blockAndReassign(Rider rider, String reason) {
        if (Boolean.TRUE.equals(rider.getCashSettlementBlocked())) {
            return;
        }
        rider.setCashSettlementBlocked(true);
        Pool pool = rider.getPool();
        if (pool != null) {
            if (REASON_GRACE_EXPIRED.equals(reason)) {
                complianceService.recordCashSettlementGraceExpired(rider, pool);
            } else if (REASON_REJECTED_OVER_LIMIT.equals(reason)) {
                complianceService.recordCashSettlementRejectedBlock(rider, pool, 1);
            }
        }
        if (properties.isReassignOnBlock()) {
            orderReassignService.reassignCashOrdersForRider(rider, reason);
        }
    }

    public String resolveDueBusinessName(Rider rider) {
        Long businessId = rider.getSettlementDueBusinessId();
        if (businessId == null) {
            return null;
        }
        return businessJpaDao.findById(businessId)
            .map(b -> b.getName())
            .orElse(null);
    }

    private static BigDecimal safeCash(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    /** Contexto mínimo para tests/planning sin entidad Rider completa. */
    public record PlanningCashContext(
        Rider rider,
        long pickupBusinessId,
        BigDecimal orderAmount,
        String paymentMethod
    ) {}
}
