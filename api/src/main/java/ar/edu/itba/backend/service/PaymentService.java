package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.dto.CashSettlementResponse;
import ar.edu.itba.backend.dto.PaymentDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.util.DisplayNames;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@Transactional
public class PaymentService {

    private final PaymentJpaDao paymentJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final SettlementSuggestionService settlementSuggestionService;
    private final CashSettlementProperties cashSettlementProperties;
    private final RiderComplianceService complianceService;
    private final SettlementGraceService settlementGraceService;
    private final PoolAuthorization poolAuthorization;

    public PaymentService(
        PaymentJpaDao paymentJpaDao,
        RiderJpaDao riderJpaDao,
        BusinessJpaDao businessJpaDao,
        OrderJpaDao orderJpaDao,
        NotificationService notificationService,
        EmailService emailService,
        SettlementSuggestionService settlementSuggestionService,
        CashSettlementProperties cashSettlementProperties,
        RiderComplianceService complianceService,
        SettlementGraceService settlementGraceService,
        PoolAuthorization poolAuthorization
    ) {
        this.paymentJpaDao = paymentJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.notificationService = notificationService;
        this.emailService = emailService;
        this.settlementSuggestionService = settlementSuggestionService;
        this.cashSettlementProperties = cashSettlementProperties;
        this.complianceService = complianceService;
        this.settlementGraceService = settlementGraceService;
        this.poolAuthorization = poolAuthorization;
    }

    /**
     * Incrementa efectivo del rider y registra cobro al marcar pedido como entregado (pago CASH).
     */
    public void applyCashCollectionOnDelivery(Order order, Rider rider) {
        if (order.getId() != null && paymentJpaDao.existsByOrderIdAndType(order.getId(), PaymentType.CASH_COLLECTED)) {
            return;
        }
        if (order.getPaymentMethod() == null || !"CASH".equalsIgnoreCase(order.getPaymentMethod().trim())) {
            return;
        }
        BigDecimal amount = order.getAmount() != null ? order.getAmount() : BigDecimal.ZERO;
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        rider.setCurrentCashAmount(current.add(amount));
        settlementGraceService.afterCashBalanceChanged(rider);

        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(order.getBusiness());
        p.setOrder(order);
        p.setType(PaymentType.CASH_COLLECTED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.CONFIRMED);
        paymentJpaDao.create(p);
    }

    /** Idempotente: no duplica CASH_COLLECTED si ya existe para el pedido. */
    public void recordCashIfDelivered(long orderId) {
        Order order = orderJpaDao.findById(orderId).orElseThrow(NotFoundException::new);
        if (order.getStatus() != OrderStatus.DELIVERED) {
            throw new IllegalArgumentException("El pedido debe estar entregado (DELIVERED)");
        }
        if (order.getRider() == null) {
            throw new IllegalArgumentException("Pedido sin rider asignado");
        }
        applyCashCollectionOnDelivery(order, order.getRider());
    }

    /** Spec 020: crea rendición PENDING; no modifica efectivo en mano hasta confirmación. */
    public CashSettlementResponse requestCashSettlement(CashSettlementDTO dto, Authentication authentication) {
        Rider rider = riderJpaDao.findById(dto.riderId()).orElseThrow(NotFoundException::new);
        assertRiderSelfOrAdmin(rider, authentication);

        Business business = businessJpaDao.findById(dto.businessId()).orElseThrow(NotFoundException::new);
        assertSamePool(rider, business);

        BigDecimal amount = dto.amount();
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El monto de liquidación debe ser positivo");
        }

        if (paymentJpaDao.findPendingCashSettlementByRiderId(rider.getId()).isPresent()) {
            throw new IllegalArgumentException("Ya existe una rendición pendiente de confirmación");
        }

        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        BigDecimal pending = paymentJpaDao.sumPendingCashSettlementByRiderId(rider.getId());
        if (current.compareTo(pending.add(amount)) < 0) {
            throw new IllegalArgumentException("El rider no tiene suficiente efectivo registrado");
        }

        Pool pool = rider.getPool();
        if (pool == null) {
            throw new IllegalArgumentException("El rider no pertenece a un pool");
        }
        var suggestion = settlementSuggestionService.suggestForRiderInPool(rider, pool);
        if (!poolAuthorization.isPoolAdmin(authentication, pool.getId())
            && !Objects.equals(dto.businessId(), suggestion.suggestedBusinessId())) {
            throw new IllegalArgumentException(
                "Debés rendir en el comercio indicado: " + suggestion.suggestedBusinessName()
            );
        }

        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setOrder(null);
        p.setType(PaymentType.CASH_SETTLED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.PENDING);
        p.setConfirmedAt(null);
        Long suggestedId = dto.suggestedBusinessId() != null
            ? dto.suggestedBusinessId()
            : suggestion.suggestedBusinessId();
        p.setSuggestedBusinessId(suggestedId);
        paymentJpaDao.create(p);

        notificationService.notifyCashSettlementPending(business, rider, p);
        emailService.sendCashSettlementPending(business.getEmail(), business.getName(), rider, amount);

        return toSettlementResponse(p);
    }

    public CashSettlementResponse confirmCashSettlement(long paymentId, Authentication authentication) {
        Payment payment = loadCashSettlement(paymentId);
        Business receiving = payment.getBusiness();
        assertBusinessCanActOnSettlement(receiving, authentication);

        if (payment.getStatus() == PaymentStatus.CONFIRMED) {
            return toSettlementResponse(payment);
        }
        if (payment.getStatus() == PaymentStatus.REJECTED) {
            throw new IllegalArgumentException("La rendición fue rechazada y no puede confirmarse");
        }

        Rider rider = payment.getRider();
        BigDecimal current = safeCash(rider.getCurrentCashAmount());
        if (current.compareTo(payment.getAmount()) < 0) {
            throw new IllegalArgumentException("El rider no tiene suficiente efectivo registrado");
        }
        rider.setCurrentCashAmount(current.subtract(payment.getAmount()));
        settlementGraceService.afterCashBalanceChanged(rider);

        payment.setStatus(PaymentStatus.CONFIRMED);
        payment.setConfirmedAt(LocalDateTime.now());
        payment.setConfirmedByBusinessId(receiving.getId());

        notificationService.notifyCashSettlementConfirmed(rider, payment);

        return toSettlementResponse(payment);
    }

    public CashSettlementResponse rejectCashSettlement(long paymentId, String reason, Authentication authentication) {
        Payment payment = loadCashSettlement(paymentId);
        Business receiving = payment.getBusiness();
        assertBusinessCanActOnSettlement(receiving, authentication);

        if (payment.getStatus() == PaymentStatus.REJECTED) {
            return toSettlementResponse(payment);
        }
        if (payment.getStatus() == PaymentStatus.CONFIRMED) {
            throw new IllegalArgumentException("La rendición ya fue confirmada");
        }

        payment.setStatus(PaymentStatus.REJECTED);
        payment.setRejectedAt(LocalDateTime.now());
        payment.setRejectionReason(reason != null && !reason.isBlank() ? reason.trim() : null);

        notificationService.notifyCashSettlementRejected(payment.getRider(), payment);
        maybeAutoBlockAfterReject(payment.getRider());
        if (RiderCashBalanceHelper.isSettlementRequired(payment.getRider())
            && settlementGraceService.isInSettlementDue(payment.getRider())) {
            settlementGraceService.blockAndReassign(
                payment.getRider(),
                SettlementGraceService.REASON_REJECTED_OVER_LIMIT
            );
        }

        return toSettlementResponse(payment);
    }

    private void maybeAutoBlockAfterReject(Rider rider) {
        int threshold = cashSettlementProperties.getAutoBlockAfterRejects();
        if (threshold <= 0 || Boolean.TRUE.equals(rider.getCashSettlementBlocked())) {
            return;
        }
        LocalDateTime since = LocalDateTime.now().minusDays(cashSettlementProperties.getRejectWindowDays());
        long rejects = paymentJpaDao.countRejectedCashSettlementsByRiderSince(rider.getId(), since);
        if (rejects >= threshold) {
            rider.setCashSettlementBlocked(true);
            if (rider.getPool() != null) {
                complianceService.recordCashSettlementRejectedBlock(rider, rider.getPool(), rejects);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<CashSettlementResponse> listPendingForBusiness(Authentication authentication) {
        List<Business> businesses = resolveActingBusinesses(authentication);
        Set<Long> seen = new LinkedHashSet<>();
        List<CashSettlementResponse> out = new ArrayList<>();
        for (Business b : businesses) {
            for (Payment p : paymentJpaDao.findPendingCashSettlementsByBusinessId(b.getId())) {
                if (seen.add(p.getId())) {
                    out.add(toSettlementResponse(p));
                }
            }
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<CashSettlementResponse> listPendingForPool(long poolId) {
        return paymentJpaDao.findPendingCashSettlementsByPoolId(poolId).stream()
            .map(this::toSettlementResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<CashSettlementResponse> listMyCashSettlements(Authentication authentication) {
        Rider rider = resolveActingRider(authentication);
        return paymentJpaDao.findCashSettlementsByRiderId(rider.getId(), 50).stream()
            .map(this::toSettlementResponse)
            .toList();
    }

    public List<PaymentDTO> listPayments(Long riderId) {
        if (riderId == null) {
            return List.of();
        }
        return paymentJpaDao.findByRiderId(riderId, 100).stream().map(this::toDto).toList();
    }

    private Payment loadCashSettlement(long paymentId) {
        Payment payment = paymentJpaDao.findById(paymentId).orElseThrow(NotFoundException::new);
        if (payment.getType() != PaymentType.CASH_SETTLED) {
            throw new NotFoundException();
        }
        return payment;
    }

    private void assertRiderSelfOrAdmin(Rider rider, Authentication authentication) {
        if (rider.getPool() != null && poolAuthorization.isPoolAdmin(authentication, rider.getPool().getId())) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!sub.equals(rider.getAuthUserId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo el repartidor puede solicitar su rendición");
        }
    }

    private void assertBusinessCanActOnSettlement(Business receiving, Authentication authentication) {
        if (receiving.getPool() != null && poolAuthorization.isPoolAdmin(authentication, receiving.getPool().getId())) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        List<Business> mine = businessJpaDao.findByAuthUserId(sub);
        boolean allowed = mine.stream().anyMatch(b -> Objects.equals(b.getId(), receiving.getId()));
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo el comercio receptor puede confirmar o rechazar");
        }
    }

    private void assertSamePool(Rider rider, Business business) {
        Pool riderPool = rider.getPool();
        Pool businessPool = business.getPool();
        if (riderPool == null || businessPool == null || !Objects.equals(riderPool.getId(), businessPool.getId())) {
            throw new IllegalArgumentException("El repartidor y el comercio deben pertenecer al mismo pool");
        }
    }

    private List<Business> resolveActingBusinesses(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        List<Business> list = businessJpaDao.findByAuthUserId(sub);
        if (list.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Usuario comercio sin locales vinculados");
        }
        return list;
    }

    private Rider resolveActingRider(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return riderJpaDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
    }

    private CashSettlementResponse toSettlementResponse(Payment p) {
        Rider rider = p.getRider();
        Business business = p.getBusiness();
        String riderName = rider != null ? DisplayNames.rider(rider) : null;
        String businessName = business != null ? business.getName() : null;
        return new CashSettlementResponse(
            p.getId(),
            rider != null ? rider.getId() : null,
            riderName,
            rider != null ? rider.getPhone() : null,
            business != null ? business.getId() : null,
            businessName,
            business != null ? business.getPhone() : null,
            p.getAmount(),
            p.getStatus(),
            p.getCreatedAt(),
            p.getConfirmedAt(),
            p.getRejectedAt(),
            p.getRejectionReason(),
            p.getSuggestedBusinessId()
        );
    }

    private PaymentDTO toDto(Payment p) {
        return new PaymentDTO(
            p.getId(),
            p.getRider() != null ? p.getRider().getId() : null,
            p.getBusiness() != null ? p.getBusiness().getId() : null,
            p.getOrder() != null ? p.getOrder().getId() : null,
            p.getType(),
            p.getAmount(),
            p.getStatus(),
            p.getCreatedAt()
        );
    }

    private static BigDecimal safeCash(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
