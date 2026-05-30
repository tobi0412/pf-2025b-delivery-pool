package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessCostosDTO;
import ar.edu.itba.backend.dto.BusinessServicePaymentDTO;
import ar.edu.itba.backend.dto.CashBalancePreviewDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.dto.RiderPayoutDTO;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.LiquidationAccessService;
import ar.edu.itba.backend.service.LiquidationProofResponseHelper;
import ar.edu.itba.backend.service.LiquidationReadModelService;
import ar.edu.itba.backend.service.LiquidationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/liquidations")
public class LiquidationController {

    private final LiquidationService liquidationService;
    private final LiquidationAccessService liquidationAccessService;
    private final LiquidationReadModelService liquidationReadModelService;

    public LiquidationController(
        LiquidationService liquidationService,
        LiquidationAccessService liquidationAccessService,
        LiquidationReadModelService liquidationReadModelService
    ) {
        this.liquidationService = liquidationService;
        this.liquidationAccessService = liquidationAccessService;
        this.liquidationReadModelService = liquidationReadModelService;
    }

    @GetMapping("/pool/{poolId}")
    public ResponseEntity<List<LiquidationDTO>> listByPool(
        @PathVariable long poolId,
        Authentication authentication
    ) {
        liquidationAccessService.assertPoolAccess(authentication, poolId);
        return ResponseEntity.ok(liquidationService.listByPool(poolId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<LiquidationDTO> get(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(dto);
    }

    @GetMapping("/{id}/summary")
    public ResponseEntity<LiquidationSummaryDTO> summary(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(liquidationService.summary(id));
    }

    @GetMapping("/{id}/honorarios")
    public ResponseEntity<HonorarioPreviewDTO> honorarios(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        HonorarioPreviewDTO full = liquidationService.honorarios(id);
        return ResponseEntity.ok(
            liquidationReadModelService.honorariosForViewer(dto.poolId(), full, authentication)
        );
    }

    @GetMapping("/{id}/costos-comercio")
    public ResponseEntity<BusinessCostosDTO> costosComercio(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(liquidationService.costosComercio(id));
    }

    @GetMapping("/{id}/rider-payouts")
    public ResponseEntity<List<RiderPayoutDTO>> riderPayouts(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(
            liquidationReadModelService.riderPayoutsForViewer(
                dto.poolId(),
                liquidationService.riderPayouts(id),
                authentication
            )
        );
    }

    @PostMapping("/{id}/rider-payouts/{riderId}/mark-paid")
    public ResponseEntity<RiderPayoutDTO> markRiderPaid(
        @PathVariable long id,
        @PathVariable long riderId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolManage(authentication, dto.poolId());
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.markRiderPaid(id, riderId, authSub));
    }

    @GetMapping("/{id}/business-service-payments")
    public ResponseEntity<List<BusinessServicePaymentDTO>> businessServicePayments(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(
            liquidationReadModelService.businessServicePaymentsForViewer(
                dto.poolId(),
                liquidationService.businessServicePayments(id),
                authentication
            )
        );
    }

    @PostMapping("/{id}/business-service-payments/{businessId}/submit")
    public ResponseEntity<BusinessServicePaymentDTO> submitBusinessServicePayment(
        @PathVariable long id,
        @PathVariable long businessId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        if (!liquidationAccessService.resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.submitBusinessServicePayment(id, businessId, authSub));
    }

    @PostMapping(value = "/{id}/business-service-payments/{businessId}/proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<BusinessServicePaymentDTO> uploadBusinessServiceProof(
        @PathVariable long id,
        @PathVariable long businessId,
        @RequestPart("file") MultipartFile file,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        if (!liquidationAccessService.resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.uploadBusinessServiceProof(id, businessId, file, authSub));
    }

    @PatchMapping("/{id}/business-service-payments/{businessId}/review")
    public ResponseEntity<BusinessServicePaymentDTO> reviewBusinessServicePayment(
        @PathVariable long id,
        @PathVariable long businessId,
        @RequestBody CashCompensationReviewDTO review,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        if (!liquidationAccessService.poolAuthorization().isPoolAdmin(authentication, dto.poolId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.reviewBusinessServicePayment(id, businessId, review, authSub));
    }

    @GetMapping("/{id}/business-service-payments/{businessId}/proof")
    public ResponseEntity<byte[]> downloadBusinessServiceProof(
        @PathVariable long id,
        @PathVariable long businessId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        if (!liquidationAccessService.poolAuthorization().isPoolAdmin(authentication, dto.poolId())
            && !liquidationAccessService.resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return LiquidationProofResponseHelper.inlineProof(
            liquidationService.downloadBusinessServiceProof(id, businessId)
        );
    }

    @PostMapping(value = "/{id}/rider-payouts/{riderId}/proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<RiderPayoutDTO> uploadRiderPayoutProof(
        @PathVariable long id,
        @PathVariable long riderId,
        @RequestPart("file") MultipartFile file,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolManage(authentication, dto.poolId());
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.uploadRiderPayoutProof(id, riderId, file, authSub));
    }

    @GetMapping("/{id}/rider-payouts/{riderId}/proof")
    public ResponseEntity<byte[]> downloadRiderPayoutProof(
        @PathVariable long id,
        @PathVariable long riderId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return LiquidationProofResponseHelper.inlineProof(
            liquidationService.downloadRiderPayoutProof(id, riderId)
        );
    }

    @GetMapping("/{id}/cash-balances")
    public ResponseEntity<CashBalancePreviewDTO> cashBalances(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        liquidationAccessService.assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(
            liquidationReadModelService.cashBalancesForViewer(
                dto.poolId(),
                liquidationService.cashBalances(id),
                authentication
            )
        );
    }

    @GetMapping("/{id}/cash-balances/matrix")
    public ResponseEntity<CashBalancePreviewDTO> cashBalanceMatrix(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        if (!liquidationAccessService.poolAuthorization().isPoolAdmin(authentication, dto.poolId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return ResponseEntity.ok(liquidationService.cashBalanceMatrix(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or @poolAuthz.canManagePoolMembership(authentication, #dto.poolId())")
    public ResponseEntity<LiquidationDTO> create(@Valid @RequestBody LiquidationCreateDTO dto) {
        return ResponseEntity.ok(liquidationService.create(dto));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<LiquidationDTO> close(@PathVariable long id, Authentication authentication) {
        LiquidationDTO existing = liquidationService.get(id);
        liquidationAccessService.assertPoolManage(authentication, existing.poolId());
        return ResponseEntity.ok(liquidationService.close(id));
    }
}
