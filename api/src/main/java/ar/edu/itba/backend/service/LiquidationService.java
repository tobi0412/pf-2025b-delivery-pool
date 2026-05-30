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
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@Service
@Transactional
public class LiquidationService {

    private final LiquidationQueryService queryService;
    private final LiquidationClosingService closingService;
    private final RiderPayoutService riderPayoutService;
    private final BusinessServicePaymentService businessServicePaymentService;

    public LiquidationService(
        LiquidationQueryService queryService,
        LiquidationClosingService closingService,
        RiderPayoutService riderPayoutService,
        BusinessServicePaymentService businessServicePaymentService
    ) {
        this.queryService = queryService;
        this.closingService = closingService;
        this.riderPayoutService = riderPayoutService;
        this.businessServicePaymentService = businessServicePaymentService;
    }

    public LiquidationDTO create(LiquidationCreateDTO dto) {
        return closingService.create(dto);
    }

    @Transactional(readOnly = true)
    public LiquidationDTO get(long id) {
        return queryService.get(id);
    }

    @Transactional(readOnly = true)
    public List<LiquidationDTO> listByPool(long poolId) {
        return queryService.listByPool(poolId);
    }

    @Transactional(readOnly = true)
    public LiquidationSummaryDTO summary(long liquidationId) {
        return queryService.summary(liquidationId);
    }

    @Transactional(readOnly = true)
    public HonorarioPreviewDTO honorarios(long liquidationId) {
        return queryService.honorarios(liquidationId);
    }

    @Transactional(readOnly = true)
    public BusinessCostosDTO costosComercio(long liquidationId) {
        return queryService.costosComercio(liquidationId);
    }

    @Transactional(readOnly = true)
    public CashBalancePreviewDTO cashBalances(long liquidationId) {
        return queryService.cashBalances(liquidationId);
    }

    @Transactional(readOnly = true)
    public CashBalancePreviewDTO cashBalanceMatrix(long liquidationId) {
        return queryService.cashBalanceMatrix(liquidationId);
    }

    @Transactional(readOnly = true)
    public List<RiderPayoutDTO> riderPayouts(long liquidationId) {
        return queryService.riderPayouts(liquidationId);
    }

    public RiderPayoutDTO markRiderPaid(long liquidationId, long riderId, String authUserId) {
        return riderPayoutService.markRiderPaid(liquidationId, riderId, authUserId);
    }

    @Transactional(readOnly = true)
    public List<BusinessServicePaymentDTO> businessServicePayments(long liquidationId) {
        return queryService.businessServicePayments(liquidationId);
    }

    public BusinessServicePaymentDTO submitBusinessServicePayment(
        long liquidationId,
        long businessId,
        String authUserId
    ) {
        return businessServicePaymentService.submitBusinessServicePayment(liquidationId, businessId, authUserId);
    }

    public BusinessServicePaymentDTO uploadBusinessServiceProof(
        long liquidationId,
        long businessId,
        MultipartFile file,
        String authUserId
    ) {
        return businessServicePaymentService.uploadBusinessServiceProof(liquidationId, businessId, file, authUserId);
    }

    public BusinessServicePaymentDTO reviewBusinessServicePayment(
        long liquidationId,
        long businessId,
        CashCompensationReviewDTO review,
        String authUserId
    ) {
        return businessServicePaymentService.reviewBusinessServicePayment(liquidationId, businessId, review, authUserId);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadBusinessServiceProof(long liquidationId, long businessId) {
        return businessServicePaymentService.downloadBusinessServiceProof(liquidationId, businessId);
    }

    public RiderPayoutDTO uploadRiderPayoutProof(
        long liquidationId,
        long riderId,
        MultipartFile file,
        String authUserId
    ) {
        return riderPayoutService.uploadRiderPayoutProof(liquidationId, riderId, file, authUserId);
    }

    @Transactional(readOnly = true)
    public CashCompensationProofStorage.StoredProof downloadRiderPayoutProof(long liquidationId, long riderId) {
        return riderPayoutService.downloadRiderPayoutProof(liquidationId, riderId);
    }

    public LiquidationDTO close(long id) {
        return closingService.close(id);
    }
}
