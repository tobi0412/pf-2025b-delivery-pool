package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCostosDTO;
import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.BusinessServicePayment;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.RiderPayout;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderPayoutJpaDao;
import ar.edu.itba.backend.persistence.BusinessServicePaymentJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class LiquidationQueryService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PaymentJpaDao paymentJpaDao;
    private final HonorarioService honorarioService;
    private final CashBalanceService cashBalanceService;
    private final RiderPayoutJpaDao riderPayoutJpaDao;
    private final BusinessServicePaymentJpaDao businessServicePaymentJpaDao;

    public LiquidationQueryService(
        LiquidationJpaDao liquidationJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao,
        HonorarioService honorarioService,
        CashBalanceService cashBalanceService,
        RiderPayoutJpaDao riderPayoutJpaDao,
        BusinessServicePaymentJpaDao businessServicePaymentJpaDao
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
        this.honorarioService = honorarioService;
        this.cashBalanceService = cashBalanceService;
        this.riderPayoutJpaDao = riderPayoutJpaDao;
        this.businessServicePaymentJpaDao = businessServicePaymentJpaDao;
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
        var collected = paymentJpaDao.sumAmountInPoolByTypeAndPeriod(
            PaymentType.CASH_COLLECTED,
            poolId,
            start,
            end
        );
        var settled = paymentJpaDao.sumAmountInPoolByTypeAndPeriod(
            PaymentType.CASH_SETTLED,
            poolId,
            start,
            end
        );
        return new LiquidationSummaryDTO(l.getId(), poolId, delivered, collected, settled);
    }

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

    public CashBalancePreviewDTO cashBalanceMatrix(long liquidationId) {
        return cashBalances(liquidationId);
    }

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

    public List<BusinessServicePaymentDTO> businessServicePayments(long liquidationId) {
        HonorarioPreviewDTO honorarios = honorarios(liquidationId);
        Map<Long, BusinessServicePayment> persisted = businessServicePaymentJpaDao.findByLiquidationId(liquidationId)
            .stream()
            .collect(Collectors.toMap(p -> p.getBusiness().getId(), Function.identity()));
        return honorarios.businesses().stream()
            .filter(line -> line.totalCost() != null && line.totalCost().compareTo(java.math.BigDecimal.ZERO) > 0)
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

    Liquidation load(long liquidationId) {
        return liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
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
