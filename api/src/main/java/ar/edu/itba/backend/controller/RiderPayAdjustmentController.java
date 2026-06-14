package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.RiderPayAdjustmentCreateDTO;
import ar.edu.itba.backend.dto.RiderPayAdjustmentDTO;
import ar.edu.itba.backend.dto.RiderComplianceEventDTO;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.RiderPayAdjustmentService;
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
public class RiderPayAdjustmentController {

    private final RiderPayAdjustmentService adjustmentService;
    private final RiderComplianceService complianceService;
    private final PoolAuthorization poolAuthorization;

    public RiderPayAdjustmentController(
        RiderPayAdjustmentService adjustmentService,
        RiderComplianceService complianceService,
        PoolAuthorization poolAuthorization
    ) {
        this.adjustmentService = adjustmentService;
        this.complianceService = complianceService;
        this.poolAuthorization = poolAuthorization;
    }

    private void assertManagePool(Authentication auth, long poolId) {
        if (!poolAuthorization.canManagePoolMembership(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    @PostMapping("/{id}/rider-pay-adjustments")
    public ResponseEntity<RiderPayAdjustmentDTO> create(
        @PathVariable long id,
        @Valid @RequestBody RiderPayAdjustmentCreateDTO dto,
        Authentication authentication
    ) {
        assertManagePool(authentication, id);
        return ResponseEntity.ok(adjustmentService.createManual(id, dto));
    }

    @GetMapping("/{id}/rider-pay-adjustments")
    public ResponseEntity<List<RiderPayAdjustmentDTO>> list(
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
