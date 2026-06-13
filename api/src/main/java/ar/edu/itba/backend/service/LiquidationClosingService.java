package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.RiderHonorarioAdjustment;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class LiquidationClosingService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final PoolJpaDao poolJpaDao;
    private final HonorarioService honorarioService;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderHonorarioAdjustmentJpaDao adjustmentJpaDao;
    private final CashBalanceService cashBalanceService;
    private final EmailService emailService;
    private final AdminProfileJpaDao adminProfileJpaDao;

    public LiquidationClosingService(
        LiquidationJpaDao liquidationJpaDao,
        PoolJpaDao poolJpaDao,
        HonorarioService honorarioService,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderHonorarioAdjustmentJpaDao adjustmentJpaDao,
        CashBalanceService cashBalanceService,
        EmailService emailService,
        AdminProfileJpaDao adminProfileJpaDao
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.poolJpaDao = poolJpaDao;
        this.honorarioService = honorarioService;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.adjustmentJpaDao = adjustmentJpaDao;
        this.cashBalanceService = cashBalanceService;
        this.emailService = emailService;
        this.adminProfileJpaDao = adminProfileJpaDao;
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
