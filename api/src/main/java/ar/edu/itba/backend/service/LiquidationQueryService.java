package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCostsDTO;
import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.RiderPayPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.BusinessServicePayment;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.RiderPaySnapshot;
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
    private final RiderPayService riderPayService;
    private final CashBalanceService cashBalanceService;
    private final RiderPayoutJpaDao riderPayoutJpaDao;
    private final BusinessServicePaymentJpaDao businessServicePaymentJpaDao;
    private final LiquidationRiderPayPreviewMemo riderPayPreviewMemo;

    public LiquidationQueryService(
        LiquidationJpaDao liquidationJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao,
        RiderPayService riderPayService,
        CashBalanceService cashBalanceService,
        RiderPayoutJpaDao riderPayoutJpaDao,
        BusinessServicePaymentJpaDao businessServicePaymentJpaDao,
        LiquidationRiderPayPreviewMemo riderPayPreviewMemo
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
        this.riderPayService = riderPayService;
        this.cashBalanceService = cashBalanceService;
        this.riderPayoutJpaDao = riderPayoutJpaDao;
        this.businessServicePaymentJpaDao = businessServicePaymentJpaDao;
        this.riderPayPreviewMemo = riderPayPreviewMemo;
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

    public RiderPayPreviewDTO riderPay(long liquidationId) {
        return riderPayPreviewMemo.resolve(liquidationId, this::computeRiderPay);
    }

    private RiderPayPreviewDTO computeRiderPay(long liquidationId) {
        Liquidation l = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED && l.getRiderPaySnapshot() != null) {
            return RiderPayPreviewDTO.fromSnapshot(l.getRiderPaySnapshot(), false);
        }
        RiderPaySnapshot snapshot = riderPayService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        return RiderPayPreviewDTO.fromSnapshot(snapshot, true);
    }

    public BusinessCostsDTO businessCosts(long liquidationId) {
        RiderPayPreviewDTO riderPayPreview = riderPay(liquidationId);
        RiderPaySnapshot snapshot = new RiderPaySnapshot(
            riderPayPreview.poolId(),
            riderPayPreview.liquidationId(),
            riderPayPreview.periodStart(),
            riderPayPreview.periodEnd(),
            riderPayPreview.poolTotalCost(),
            riderPayPreview.equalShareRatio(),
            riderPayPreview.reconciliationOk(),
            riderPayPreview.hourPolicy(),
            riderPayPreview.dynamicFallback(),
            riderPayPreview.riders(),
            riderPayPreview.businesses(),
            riderPayPreview.adjustments()
        );
        return BusinessCostsDTO.fromSnapshot(snapshot);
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
        RiderPayPreviewDTO h = riderPay(liquidationId);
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
                    line.netHonorarium()
                );
            })
            .toList();
    }

    public List<BusinessServicePaymentDTO> businessServicePayments(long liquidationId) {
        RiderPayPreviewDTO riderPayPreview = riderPay(liquidationId);
        Map<Long, BusinessServicePayment> persisted = businessServicePaymentJpaDao.findByLiquidationId(liquidationId)
            .stream()
            .collect(Collectors.toMap(p -> p.getBusiness().getId(), Function.identity()));
        return riderPayPreview.businesses().stream()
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
