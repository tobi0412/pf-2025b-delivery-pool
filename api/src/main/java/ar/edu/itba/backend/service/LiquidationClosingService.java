package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.RiderPayAdjustment;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderPayAdjustmentJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class LiquidationClosingService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final PoolJpaDao poolJpaDao;
    private final RiderPayService riderPayService;
    private final RiderPayAdjustmentService honorarioAdjustmentService;
    private final RiderPayAdjustmentJpaDao adjustmentJpaDao;
    private final CashBalanceService cashBalanceService;
    private final EmailService emailService;
    private final AdminProfileJpaDao adminProfileJpaDao;
    private final LiquidationRiderPayPreviewMemo riderPayPreviewMemo;

    public LiquidationClosingService(
        LiquidationJpaDao liquidationJpaDao,
        PoolJpaDao poolJpaDao,
        RiderPayService riderPayService,
        RiderPayAdjustmentService honorarioAdjustmentService,
        RiderPayAdjustmentJpaDao adjustmentJpaDao,
        CashBalanceService cashBalanceService,
        EmailService emailService,
        AdminProfileJpaDao adminProfileJpaDao,
        LiquidationRiderPayPreviewMemo riderPayPreviewMemo
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.poolJpaDao = poolJpaDao;
        this.riderPayService = riderPayService;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.adjustmentJpaDao = adjustmentJpaDao;
        this.cashBalanceService = cashBalanceService;
        this.emailService = emailService;
        this.adminProfileJpaDao = adminProfileJpaDao;
        this.riderPayPreviewMemo = riderPayPreviewMemo;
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

    public LiquidationDTO close(long id) {
        Liquidation l = liquidationJpaDao.findById(id).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED) {
            return toDto(l);
        }
        RiderPaySnapshot snapshot = riderPayService.compute(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd(),
            l.getId()
        );
        List<RiderPayAdjustment> periodAdjustments = adjustmentJpaDao.findForPoolInPeriod(
            l.getPool().getId(),
            l.getPeriodStart(),
            l.getPeriodEnd()
        );
        honorarioAdjustmentService.attachToLiquidation(l.getId(), periodAdjustments);
        l.setRiderPaySnapshot(snapshot);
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
        riderPayPreviewMemo.invalidate(l.getId());
        notifyLiquidationClosed(l);
        return toDto(l);
    }

    private void notifyLiquidationClosed(Liquidation l) {
        Pool pool = l.getPool();
        if (pool == null || pool.getAdminAuthUserId() == null) {
            return;
        }
        adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId())
            .map(p -> p.getEmail())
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
