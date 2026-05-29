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
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.LiquidationService;
import ar.edu.itba.backend.service.PaymentProofSupport;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import org.springframework.http.HttpHeaders;

import java.util.List;

@RestController
@RequestMapping("/api/liquidations")
public class LiquidationController {

    private final LiquidationService liquidationService;
    private final PoolAuthorization poolAuthorization;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;

    public LiquidationController(
        LiquidationService liquidationService,
        PoolAuthorization poolAuthorization,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao
    ) {
        this.liquidationService = liquidationService;
        this.poolAuthorization = poolAuthorization;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
    }

    private void assertPoolAccess(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canViewPoolRoster(auth, poolId)
            && !poolAuthorization.isRiderInPool(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private void assertPoolManage(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canManagePoolMembership(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    @GetMapping("/pool/{poolId}")
    public ResponseEntity<List<LiquidationDTO>> listByPool(
        @PathVariable long poolId,
        Authentication authentication
    ) {
        assertPoolAccess(authentication, poolId);
        return ResponseEntity.ok(liquidationService.listByPool(poolId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<LiquidationDTO> get(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(dto);
    }

    @GetMapping("/{id}/summary")
    public ResponseEntity<LiquidationSummaryDTO> summary(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(liquidationService.summary(id));
    }

    @GetMapping("/{id}/honorarios")
    public ResponseEntity<HonorarioPreviewDTO> honorarios(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        HonorarioPreviewDTO full = liquidationService.honorarios(id);
        if (poolAuthorization.isRiderInPool(authentication, dto.poolId())
            && !poolAuthorization.canViewPoolRoster(authentication, dto.poolId())) {
            long riderId = resolveMyRiderId(authentication);
            return ResponseEntity.ok(new HonorarioPreviewDTO(
                full.poolId(),
                full.liquidationId(),
                full.periodStart(),
                full.periodEnd(),
                full.costoTotalPool(),
                full.equalShareRatio(),
                full.reconciliationOk(),
                full.hourPolicy(),
                full.dynamicFallback(),
                full.preview(),
                full.riders().stream().filter(line -> line.riderId() != null && line.riderId() == riderId).toList(),
                List.of(),
                full.adjustments().stream().filter(line -> line.riderId() != null && line.riderId() == riderId).toList()
            ));
        }
        return ResponseEntity.ok(full);
    }

    @GetMapping("/{id}/costos-comercio")
    public ResponseEntity<BusinessCostosDTO> costosComercio(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(liquidationService.costosComercio(id));
    }

    @GetMapping("/{id}/rider-payouts")
    public ResponseEntity<List<RiderPayoutDTO>> riderPayouts(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        List<RiderPayoutDTO> full = liquidationService.riderPayouts(id);
        if (poolAuthorization.isRiderInPool(authentication, dto.poolId())
            && !poolAuthorization.canViewPoolRoster(authentication, dto.poolId())) {
            long riderId = resolveMyRiderId(authentication);
            return ResponseEntity.ok(full.stream().filter(p -> p.riderId() == riderId).toList());
        }
        return ResponseEntity.ok(full);
    }

    @PostMapping("/{id}/rider-payouts/{riderId}/mark-paid")
    public ResponseEntity<RiderPayoutDTO> markRiderPaid(
        @PathVariable long id,
        @PathVariable long riderId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolManage(authentication, dto.poolId());
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        return ResponseEntity.ok(liquidationService.markRiderPaid(id, riderId, authSub));
    }

    @GetMapping("/{id}/business-service-payments")
    public ResponseEntity<List<BusinessServicePaymentDTO>> businessServicePayments(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        List<BusinessServicePaymentDTO> full = liquidationService.businessServicePayments(id);
        if (poolAuthorization.isPoolAdmin(authentication, dto.poolId())) {
            return ResponseEntity.ok(full);
        }
        List<Long> myBusinessIds = resolveMyBusinessIds(authentication, dto.poolId());
        return ResponseEntity.ok(full.stream().filter(p -> myBusinessIds.contains(p.businessId())).toList());
    }

    @PostMapping("/{id}/business-service-payments/{businessId}/submit")
    public ResponseEntity<BusinessServicePaymentDTO> submitBusinessServicePayment(
        @PathVariable long id,
        @PathVariable long businessId,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        if (!resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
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
        assertPoolAccess(authentication, dto.poolId());
        if (!resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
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
        if (!poolAuthorization.isPoolAdmin(authentication, dto.poolId())) {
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
        assertPoolAccess(authentication, dto.poolId());
        if (!poolAuthorization.isPoolAdmin(authentication, dto.poolId())
            && !resolveMyBusinessIds(authentication, dto.poolId()).contains(businessId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        CashCompensationProofStorage.StoredProof proof = liquidationService.downloadBusinessServiceProof(id, businessId);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"comprobante\"")
            .contentType(PaymentProofSupport.responseMediaType(proof.contentType()))
            .body(proof.content());
    }

    @PostMapping(value = "/{id}/rider-payouts/{riderId}/proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<RiderPayoutDTO> uploadRiderPayoutProof(
        @PathVariable long id,
        @PathVariable long riderId,
        @RequestPart("file") MultipartFile file,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolManage(authentication, dto.poolId());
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
        assertPoolAccess(authentication, dto.poolId());
        CashCompensationProofStorage.StoredProof proof = liquidationService.downloadRiderPayoutProof(id, riderId);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"comprobante\"")
            .contentType(PaymentProofSupport.responseMediaType(proof.contentType()))
            .body(proof.content());
    }

    @GetMapping("/{id}/cash-balances")
    public ResponseEntity<CashBalancePreviewDTO> cashBalances(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        CashBalancePreviewDTO full = liquidationService.cashBalances(id);
        if (poolAuthorization.isPoolAdmin(authentication, dto.poolId())) {
            return ResponseEntity.ok(full);
        }
        List<Long> myBusinessIds = resolveMyBusinessIds(authentication, dto.poolId());
        var filtered = full.lines().stream()
            .filter(line -> myBusinessIds.contains(line.businessId()))
            .toList();
        return ResponseEntity.ok(new CashBalancePreviewDTO(
            full.poolId(),
            full.liquidationId(),
            full.periodStart(),
            full.periodEnd(),
            full.preview(),
            filtered,
            full.poolCashCollectedTotal(),
            full.poolCashSettledConfirmedTotal(),
            full.reconciliationOk()
        ));
    }

    @GetMapping("/{id}/cash-balances/matrix")
    public ResponseEntity<CashBalancePreviewDTO> cashBalanceMatrix(
        @PathVariable long id,
        Authentication authentication
    ) {
        LiquidationDTO dto = liquidationService.get(id);
        if (!poolAuthorization.isPoolAdmin(authentication, dto.poolId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return ResponseEntity.ok(liquidationService.cashBalanceMatrix(id));
    }

    private List<Long> resolveMyBusinessIds(Authentication authentication, long poolId) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return businessJpaDao.findByAuthUserId(sub).stream()
            .filter(b -> b.getPool() != null && b.getPool().getId().equals(poolId))
            .map(b -> b.getId())
            .toList();
    }

    private long resolveMyRiderId(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return riderJpaDao.findByAuthUserId(sub)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN))
            .getId();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or @poolAuthz.canManagePoolMembership(authentication, #dto.poolId())")
    public ResponseEntity<LiquidationDTO> create(@Valid @RequestBody LiquidationCreateDTO dto) {
        return ResponseEntity.ok(liquidationService.create(dto));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<LiquidationDTO> close(@PathVariable long id, Authentication authentication) {
        LiquidationDTO existing = liquidationService.get(id);
        assertPoolManage(authentication, existing.poolId());
        return ResponseEntity.ok(liquidationService.close(id));
    }
}
