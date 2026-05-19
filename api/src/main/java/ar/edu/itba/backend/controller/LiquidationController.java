package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessCostosDTO;
import ar.edu.itba.backend.dto.HonorarioPreviewDTO;
import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.dto.LiquidationDTO;
import ar.edu.itba.backend.dto.LiquidationSummaryDTO;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.LiquidationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/liquidations")
public class LiquidationController {

    private final LiquidationService liquidationService;
    private final PoolAuthorization poolAuthorization;

    public LiquidationController(LiquidationService liquidationService, PoolAuthorization poolAuthorization) {
        this.liquidationService = liquidationService;
        this.poolAuthorization = poolAuthorization;
    }

    private void assertPoolAccess(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canViewPoolRoster(auth, poolId)) {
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
        return ResponseEntity.ok(liquidationService.honorarios(id));
    }

    @GetMapping("/{id}/costos-comercio")
    public ResponseEntity<BusinessCostosDTO> costosComercio(@PathVariable long id, Authentication authentication) {
        LiquidationDTO dto = liquidationService.get(id);
        assertPoolAccess(authentication, dto.poolId());
        return ResponseEntity.ok(liquidationService.costosComercio(id));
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
