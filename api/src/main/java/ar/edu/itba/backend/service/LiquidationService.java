package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCostosDTO;
import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.BusinessServicePayment;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderHonorarioAdjustment;
import ar.edu.itba.backend.model.RiderPayout;
import ar.edu.itba.backend.model.RiderPayoutStatus;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.BusinessServicePaymentJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderPayoutJpaDao;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import ar.edu.itba.backend.config.CashCompensationProperties;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional
public class LiquidationService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final PoolJpaDao poolJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PaymentJpaDao paymentJpaDao;
    private final HonorarioService honorarioService;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderHonorarioAdjustmentJpaDao adjustmentJpaDao;
    private final EmailService emailService;
    private final BusinessJpaDao businessJpaDao;
    private final CashBalanceService cashBalanceService;
    private final RiderPayoutJpaDao riderPayoutJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final BusinessServicePaymentJpaDao businessServicePaymentJpaDao;
    private final CashCompensationProofStorage proofStorage;
    private final CashCompensationProperties cashCompensationProperties;

    public LiquidationService(
        LiquidationJpaDao liquidationJpaDao,
        PoolJpaDao poolJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao,
        HonorarioService honorarioService,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderHonorarioAdjustmentJpaDao adjustmentJpaDao,
        EmailService emailService,
        BusinessJpaDao businessJpaDao,
        CashBalanceService cashBalanceService,
        RiderPayoutJpaDao riderPayoutJpaDao,
        RiderJpaDao riderJpaDao,
        BusinessServicePaymentJpaDao businessServicePaymentJpaDao,
        CashCompensationProofStorage proofStorage,
        CashCompensationProperties cashCompensationProperties
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.poolJpaDao = poolJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
        this.honorarioService = honorarioService;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.adjustmentJpaDao = adjustmentJpaDao;
        this.emailService = emailService;
        this.businessJpaDao = businessJpaDao;
        this.cashBalanceService = cashBalanceService;
        this.riderPayoutJpaDao = riderPayoutJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.businessServicePaymentJpaDao = businessServicePaymentJpaDao;
        this.proofStorage = proofStorage;
        this.cashCompensationProperties = cashCompensationProperties;
    }

    public LiquidationDTO create(LiquidationCreateDTO dto) {
        if (!dto.periodStart().isBefore(dto.periodEnd())) {
            throw new IllegalArgumentException("period_start debe ser anterior a period_end");
        }
        Pool pool = poolJpaDao.findById(dto.poolId()).orElseThrow(NotFoundException::new);
        Liquidation l = new Liquidation();
        l.setPool(pool);
        l.setPeriodStart(dto.periodStart());
        l.setPeriodEnd(dto.periodEnd());
        l.setStatus(LiquidationStatus.OPEN);
        liquidationJpaDao.create(l);
        return toDto(l);
    }

    public LiquidationDTO get(long id) {
        return toDto(liquidationJpaDao.findById(id).orElseThrow(NotFoundException::new));
    }

    public List<LiquidationDTO> listByPool(long poolId) {
        return liquidationJpaDao.findByPoolId(poolId, 100).stream().map(this::toDto).toList();
    }

    public LiquidationSummaryDTO summary(long liquidationId) {
        Liquidation l = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        long poolId = l.getPool().getId();
        LocalDateTime start = l.getPeriodStart();
        LocalDateTime end = l.getPeriodEnd();
        long delivered = orderJpaDao.countDeliveredInPoolBetween(poolId, start, end);
        BigDecimal collected = paymentJpaDao.sumAmountInPoolByTypeAndPeriod(
            PaymentType.CASH_COLLECTED,
            poolId,
            start,
            end
        );
        BigDecimal settled = paymentJpaDao.sumAmountInPoolByTypeAndPeriod(
            PaymentType.CASH_SETTLED,
            poolId,
            start,
            end
        );
        return new LiquidationSummaryDTO(l.getId(), poolId, delivered, collected, settled);
    }

    @Transactional(readOnly = true)
    public HonorarioPreviewDTO honorarios(long liquidationId) {
        Liquidation l = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED && l.getHonorarioSnapshot() != null) {
            return HonorarioPreviewDTO.fromSnapshot(l.getHonorarioSnapshot(), false);
        }
        HonorarioSnapshot snapshot = honorarioService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        return HonorarioPreviewDTO.fromSnapshot(snapshot, true);
    }

    @Transactional(readOnly = true)
    public BusinessCostosDTO costosComercio(long liquidationId) {
        HonorarioPreviewDTO honorarios = honorarios(liquidationId);
        HonorarioSnapshot snapshot = new HonorarioSnapshot(
            honorarios.poolId(),
            honorarios.liquidationId(),
            honorarios.periodStart(),
            honorarios.periodEnd(),
            honorarios.costoTotalPool(),
            honorarios.equalShareRatio(),
            honorarios.reconciliationOk(),
            honorarios.hourPolicy(),
            honorarios.dynamicFallback(),
            honorarios.riders(),
            honorarios.businesses(),
            honorarios.adjustments()
        );
        return BusinessCostosDTO.fromSnapshot(snapshot);
    }

    @Transactional(readOnly = true)
    public CashBalancePreviewDTO cashBalances(long liquidationId) {
        Liquidation l = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED && l.getCashBalanceSnapshot() != null) {
            return CashBalancePreviewDTO.fromSnapshot(l.getCashBalanceSnapshot(), false);
        }
        CashBalanceSnapshot snapshot = cashBalanceService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        return CashBalancePreviewDTO.fromSnapshot(snapshot, true);
    }

    @Transactional(readOnly = true)
    public CashBalancePreviewDTO cashBalanceMatrix(long liquidationId) {
        return cashBalances(liquidationId);
    }

    @Transactional(readOnly = true)
    public List<RiderPayoutDTO> riderPayouts(long liquidationId) {
        HonorarioPreviewDTO h = honorarios(liquidationId);
        Map<Long, RiderPayout> persisted = riderPayoutJpaDao.findByLiquidationId(liquidationId).stream()
            .collect(Collectors.toMap(p -> p.getRider().getId(), Function.identity()));
        return h.riders().stream()
            .map(line -> {
                RiderPayout payout = persisted.get(line.riderId());
                if (payout != null) {
                    return RiderPayoutDTO.from(payout, line.riderName());
                }
                return RiderPayoutDTO.pending(
                    liquidationId,
                    line.riderId(),
                    line.riderName(),
                    line.netHonorario()
                );
            })
            .toList();
    }

    public RiderPayoutDTO markRiderPaid(long liquidationId, long riderId, String authUserId) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.RiderHonorarioLine line = honorarios(liquidationId).riders().stream()
            .filter(r -> r.riderId() != null && r.riderId().equals(riderId))
            .findFirst()
            .orElseThrow(NotFoundException::new);

        RiderPayout payout = riderPayoutJpaDao.findByLiquidationIdAndRiderId(liquidationId, riderId)
            .orElseGet(() -> {
                RiderPayout p = new RiderPayout();
                p.setLiquidation(liquidation);
                p.setRider(rider);
                p.setStatus(RiderPayoutStatus.PENDING);
                return p;
            });

        if (payout.getStatus() == RiderPayoutStatus.PAID) {
            return RiderPayoutDTO.from(payout, line.riderName());
        }

        payout.setAmount(line.netHonorario() != null ? line.netHonorario() : BigDecimal.ZERO);
        payout.setStatus(RiderPayoutStatus.PAID);
        payout.setPaidAt(LocalDateTime.now());
        payout.setPaidByAuthUserId(authUserId);

        if (payout.getId() == null) {
            riderPayoutJpaDao.create(payout);
        } else {
            riderPayoutJpaDao.merge(payout);
        }
        riderPayoutJpaDao.flush();
        RiderPayout saved = riderPayoutJpaDao.findByLiquidationIdAndRiderId(liquidationId, riderId)
            .orElseThrow(NotFoundException::new);
        return RiderPayoutDTO.from(saved, line.riderName());
    }

    @Transactional(readOnly = true)
    public List<BusinessServicePaymentDTO> businessServicePayments(long liquidationId) {
        HonorarioPreviewDTO honorarios = honorarios(liquidationId);
        Map<Long, BusinessServicePayment> persisted = businessServicePaymentJpaDao.findByLiquidationId(liquidationId)
            .stream()
            .collect(Collectors.toMap(p -> p.getBusiness().getId(), Function.identity()));
        return honorarios.businesses().stream()
            .filter(line -> line.totalCost() != null && line.totalCost().compareTo(BigDecimal.ZERO) > 0)
            .map(line -> {
                BusinessServicePayment payment = persisted.get(line.businessId());
                if (payment != null) {
                    return BusinessServicePaymentDTO.from(payment);
                }
                return BusinessServicePaymentDTO.pending(
                    liquidationId,
                    line.businessId(),
                    line.businessName(),
                    line.totalCost()
                );
            })
            .toList();
    }

    public BusinessServicePaymentDTO submitBusinessServicePayment(
        long liquidationId,
        long businessId,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);
        if (payment.getStatus() != CashCompensationTransferStatus.PENDING
            && payment.getStatus() != CashCompensationTransferStatus.REJECTED) {
            throw new IllegalArgumentException("El pago no admite declararse en este estado");
        }
        payment.setAmount(
            honorarios(liquidationId).businesses().stream()
                .filter(b -> b.businessId() != null && b.businessId().equals(businessId))
                .findFirst()
                .map(HonorarioSnapshot.BusinessHonorarioLine::totalCost)
                .orElse(payment.getAmount())
        );
        payment.setRejectionReason(null);
        payment.setReviewedAt(null);
        payment.setReviewedByAuthUserId(null);
        payment.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(
            businessServicePaymentJpaDao.findByLiquidationIdAndBusinessId(liquidationId, businessId)
                .orElseThrow(NotFoundException::new)
        );
    }

    public BusinessServicePaymentDTO uploadBusinessServiceProof(
        long liquidationId,
        long businessId,
        MultipartFile file,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);

        if (payment.getStatus() != CashCompensationTransferStatus.PENDING
            && payment.getStatus() != CashCompensationTransferStatus.REJECTED
            && payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            throw new IllegalArgumentException("El pago no admite comprobante en este estado");
        }

        PaymentProofSupport.validateMime(file.getContentType());
        byte[] bytes = PaymentProofSupport.readFile(file, cashCompensationProperties);
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        long poolId = liquidation.getPool().getId();
        var stored = proofStorage.store(
            poolId,
            liquidationId,
            payment.getId() != null ? payment.getId() : businessId,
            file.getOriginalFilename(),
            file.getContentType(),
            bytes
        );
        payment.setProofStorageKey(stored.storageKey());
        payment.setProofContentType(PaymentProofSupport.normalizeStoredContentType(stored.contentType()));
        payment.setProofUploadedAt(LocalDateTime.now());
        payment.setProofUploadedByAuthUserId(authUserId);
        if (payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            payment.setStatus(CashCompensationTransferStatus.PROOF_SUBMITTED);
            payment.setRejectionReason(null);
            payment.setReviewedAt(null);
            payment.setReviewedByAuthUserId(null);
        }
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(
            businessServicePaymentJpaDao.findByLiquidationIdAndBusinessId(liquidationId, businessId)
                .orElseThrow(NotFoundException::new)
        );
    }

    private BusinessServicePayment getOrCreateBusinessServicePayment(long liquidationId, long businessId) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.BusinessHonorarioLine line = honorarios(liquidationId).businesses().stream()
            .filter(b -> b.businessId() != null && b.businessId().equals(businessId))
            .findFirst()
            .orElseThrow(NotFoundException::new);
        if (line.totalCost() == null || line.totalCost().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("No hay costo de servicio para registrar");
        }

        return businessServicePaymentJpaDao
            .findByLiquidationIdAndBusinessId(liquidationId, businessId)
            .map(existing -> {
                existing.setAmount(line.totalCost());
                return existing;
            })
            .orElseGet(() -> {
                Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
                BusinessServicePayment created = new BusinessServicePayment();
                created.setLiquidation(liquidation);
                created.setBusiness(business);
                created.setAmount(line.totalCost());
                created.setStatus(CashCompensationTransferStatus.PENDING);
                businessServicePaymentJpaDao.create(created);
                return created;
            });
    }

    public BusinessServicePaymentDTO reviewBusinessServicePayment(
        long liquidationId,
        long businessId,
        CashCompensationReviewDTO review,
        String authUserId
    ) {
        BusinessServicePayment payment = getOrCreateBusinessServicePayment(liquidationId, businessId);
        if (Boolean.TRUE.equals(review.approved())) {
            if (payment.getStatus() != CashCompensationTransferStatus.PENDING
                && payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
                throw new IllegalArgumentException("No hay pago pendiente de confirmar");
            }
        } else if (payment.getStatus() != CashCompensationTransferStatus.PROOF_SUBMITTED) {
            throw new IllegalArgumentException("Solo se puede rechazar un pago declarado por el comercio");
        }
        payment.setReviewedAt(LocalDateTime.now());
        payment.setReviewedByAuthUserId(authUserId);
        if (Boolean.TRUE.equals(review.approved())) {
            payment.setStatus(CashCompensationTransferStatus.APPROVED);
            payment.setRejectionReason(null);
        } else {
            payment.setStatus(CashCompensationTransferStatus.REJECTED);
            payment.setRejectionReason(review.reason() != null ? review.reason() : "Rechazado");
        }
        businessServicePaymentJpaDao.merge(payment);
        return BusinessServicePaymentDTO.from(payment);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadBusinessServiceProof(long liquidationId, long businessId) {
        BusinessServicePayment payment = businessServicePaymentJpaDao
            .findByLiquidationIdAndBusinessId(liquidationId, businessId)
            .orElseThrow(NotFoundException::new);
        if (!payment.hasProof()) {
            throw new NotFoundException();
        }
        return proofStorage.read(payment.getProofStorageKey()).orElseThrow(NotFoundException::new);
    }

    public RiderPayoutDTO uploadRiderPayoutProof(
        long liquidationId,
        long riderId,
        MultipartFile file,
        String authUserId
    ) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.RiderHonorarioLine line = honorarios(liquidationId).riders().stream()
            .filter(r -> r.riderId() != null && r.riderId().equals(riderId))
            .findFirst()
            .orElseThrow(NotFoundException::new);

        RiderPayout payout = riderPayoutJpaDao.findByLiquidationIdAndRiderId(liquidationId, riderId)
            .orElseGet(() -> {
                RiderPayout p = new RiderPayout();
                p.setLiquidation(liquidation);
                p.setRider(rider);
                p.setStatus(RiderPayoutStatus.PENDING);
                return p;
            });

        PaymentProofSupport.validateMime(file.getContentType());
        byte[] bytes = PaymentProofSupport.readFile(file, cashCompensationProperties);
        long poolId = liquidation.getPool().getId();
        var stored = proofStorage.store(
            poolId,
            liquidationId,
            riderId,
            file.getOriginalFilename(),
            file.getContentType(),
            bytes
        );

        payout.setAmount(line.netHonorario() != null ? line.netHonorario() : BigDecimal.ZERO);
        payout.setProofStorageKey(stored.storageKey());
        payout.setProofContentType(PaymentProofSupport.normalizeStoredContentType(stored.contentType()));
        payout.setProofUploadedAt(LocalDateTime.now());
        payout.setStatus(RiderPayoutStatus.PAID);
        payout.setPaidAt(LocalDateTime.now());
        payout.setPaidByAuthUserId(authUserId);

        if (payout.getId() == null) {
            riderPayoutJpaDao.create(payout);
        } else {
            riderPayoutJpaDao.merge(payout);
        }
        RiderPayout saved = riderPayoutJpaDao.findByLiquidationIdAndRiderId(liquidationId, riderId)
            .orElseThrow(NotFoundException::new);
        return RiderPayoutDTO.from(saved, line.riderName());
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadRiderPayoutProof(long liquidationId, long riderId) {
        RiderPayout payout = riderPayoutJpaDao.findByLiquidationIdAndRiderId(liquidationId, riderId)
            .orElseThrow(NotFoundException::new);
        if (!payout.hasProof()) {
            throw new NotFoundException();
        }
        return proofStorage.read(payout.getProofStorageKey()).orElseThrow(NotFoundException::new);
    }

    public LiquidationDTO close(long id) {
        Liquidation l = liquidationJpaDao.findById(id).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED) {
            return toDto(l);
        }
        HonorarioSnapshot snapshot = honorarioService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        List<RiderHonorarioAdjustment> periodAdjustments = adjustmentJpaDao.findForPoolInPeriod(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd()
        );
        honorarioAdjustmentService.attachToLiquidation(l.getId(), periodAdjustments);
        l.setHonorarioSnapshot(snapshot);
        CashBalanceSnapshot cashSnapshot = cashBalanceService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        l.setCashBalanceSnapshot(cashSnapshot);
        l.setStatus(LiquidationStatus.CLOSED);
        l.setClosedAt(LocalDateTime.now());
        liquidationJpaDao.merge(l);
        notifyLiquidationClosed(l);
        return toDto(l);
    }

    private void notifyLiquidationClosed(Liquidation l) {
        Pool pool = l.getPool();
        if (pool == null || pool.getAdminBusinessId() == null) {
            return;
        }
        businessJpaDao.findById(pool.getAdminBusinessId())
            .map(b -> b.getEmail())
            .filter(e -> e != null && !e.isBlank())
            .ifPresent(email -> emailService.sendLiquidationClosed(
                email,
                l.getId(),
                pool.getName(),
                l.getPeriodStart(),
                l.getPeriodEnd()
            ));
    }

    private LiquidationDTO toDto(Liquidation l) {
        return new LiquidationDTO(
            l.getId(),
            l.getPool() != null ? l.getPool().getId() : null,
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getStatus(),
            l.getCreatedAt(),
            l.getClosedAt()
        );
    }
}
