package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCostosDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.RiderHonorarioAdjustment;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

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
        CashBalanceService cashBalanceService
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
