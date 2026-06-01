package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.HonorarioAdjustmentCreateDTO;
import ar.edu.itba.backend.dto.HonorarioAdjustmentDTO;
import ar.edu.itba.backend.dto.RiderComplianceEventDTO;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.HonorarioAdjustmentService;
import ar.edu.itba.backend.service.RiderComplianceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/pools")
public class HonorarioAdjustmentController {

    private final HonorarioAdjustmentService adjustmentService;
    private final RiderComplianceService complianceService;
    private final PoolAuthorization poolAuthorization;

    public HonorarioAdjustmentController(
        HonorarioAdjustmentService adjustmentService,
        RiderComplianceService complianceService,
        PoolAuthorization poolAuthorization
    ) {
        this.adjustmentService = adjustmentService;
        this.complianceService = complianceService;
        this.poolAuthorization = poolAuthorization;
    }

    private void assertManagePool(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canManagePoolMembership(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    @PostMapping("/{id}/honorario-adjustments")
    public ResponseEntity<HonorarioAdjustmentDTO> create(
        @PathVariable long id,
        @Valid @RequestBody HonorarioAdjustmentCreateDTO dto,
        Authentication authentication
    ) {
        assertManagePool(authentication, id);
        return ResponseEntity.ok(adjustmentService.createManual(id, dto));
    }

    @GetMapping("/{id}/honorario-adjustments")
    public ResponseEntity<List<HonorarioAdjustmentDTO>> list(
        @PathVariable long id,
        @RequestParam("period_start") java.time.LocalDateTime periodStart,
        @RequestParam("period_end") java.time.LocalDateTime periodEnd,
        Authentication authentication
    ) {
        assertManagePool(authentication, id);
        return ResponseEntity.ok(adjustmentService.listForPoolPeriod(id, periodStart, periodEnd));
    }

    @GetMapping("/{id}/compliance-events")
    public ResponseEntity<ar.edu.itba.backend.dto.CursorPageDTO<RiderComplianceEventDTO>> complianceEvents(
        @PathVariable long id,
        @RequestParam(defaultValue = "20") int limit,
        @RequestParam(name = "before_id", required = false) Long beforeId,
        Authentication authentication
    ) {
        assertManagePool(authentication, id);
        return ResponseEntity.ok(complianceService.listByPoolPage(id, beforeId, limit));
    }
}
