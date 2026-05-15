package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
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

    public LiquidationService(
        LiquidationJpaDao liquidationJpaDao,
        PoolJpaDao poolJpaDao,
        OrderJpaDao orderJpaDao,
        PaymentJpaDao paymentJpaDao
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.poolJpaDao = poolJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.paymentJpaDao = paymentJpaDao;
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

    public LiquidationDTO close(long id) {
        Liquidation l = liquidationJpaDao.findById(id).orElseThrow(NotFoundException::new);
        if (l.getStatus() == LiquidationStatus.CLOSED) {
            return toDto(l);
        }
        l.setStatus(LiquidationStatus.CLOSED);
        l.setClosedAt(LocalDateTime.now());
        return toDto(l);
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
