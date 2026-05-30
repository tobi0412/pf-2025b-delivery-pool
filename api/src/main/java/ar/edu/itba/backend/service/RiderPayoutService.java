package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.CashCompensationProperties;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.HonorarioSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderPayout;
import ar.edu.itba.backend.model.RiderPayoutStatus;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderPayoutJpaDao;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@Transactional
public class RiderPayoutService {

    private final LiquidationJpaDao liquidationJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final RiderPayoutJpaDao riderPayoutJpaDao;
    private final LiquidationQueryService liquidationQueryService;
    private final CashCompensationProofStorage proofStorage;
    private final CashCompensationProperties cashCompensationProperties;

    public RiderPayoutService(
        LiquidationJpaDao liquidationJpaDao,
        RiderJpaDao riderJpaDao,
        RiderPayoutJpaDao riderPayoutJpaDao,
        LiquidationQueryService liquidationQueryService,
        CashCompensationProofStorage proofStorage,
        CashCompensationProperties cashCompensationProperties
    ) {
        this.liquidationJpaDao = liquidationJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.riderPayoutJpaDao = riderPayoutJpaDao;
        this.liquidationQueryService = liquidationQueryService;
        this.proofStorage = proofStorage;
        this.cashCompensationProperties = cashCompensationProperties;
    }

    public RiderPayoutDTO markRiderPaid(long liquidationId, long riderId, String authUserId) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.RiderHonorarioLine line = liquidationQueryService.honorarios(liquidationId).riders().stream()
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

    public RiderPayoutDTO uploadRiderPayoutProof(
        long liquidationId,
        long riderId,
        MultipartFile file,
        String authUserId
    ) {
        Liquidation liquidation = liquidationJpaDao.findById(liquidationId).orElseThrow(NotFoundException::new);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        HonorarioSnapshot.RiderHonorarioLine line = liquidationQueryService.honorarios(liquidationId).riders().stream()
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
}
