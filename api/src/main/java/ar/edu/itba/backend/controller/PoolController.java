package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolDTO;
import ar.edu.itba.backend.dto.PoolMapContextDTO;
import ar.edu.itba.backend.dto.PoolRosterDTO;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.service.PoolService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/pools")
public class PoolController {

    private final PoolService poolService;
    private final PoolAutoAssignmentService poolAutoAssignmentService;

    public PoolController(PoolService poolService, PoolAutoAssignmentService poolAutoAssignmentService) {
        this.poolService = poolService;
        this.poolAutoAssignmentService = poolAutoAssignmentService;
    }

    @GetMapping
    public ResponseEntity<List<PoolDTO>> list() {
        List<PoolDTO> body = poolService.listPools().stream().map(PoolDTOMapper::map).toList();
        return ResponseEntity.ok(body);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PoolDTO> get(@PathVariable long id) {
        return ResponseEntity.ok(PoolDTOMapper.map(poolService.getPool(id)));
    }

    @GetMapping("/{id}/roster")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    public ResponseEntity<PoolRosterDTO> roster(@PathVariable long id) {
        return ResponseEntity.ok(poolService.getPoolRoster(id));
    }

    @GetMapping("/{id}/map-context")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    public ResponseEntity<PoolMapContextDTO> mapContext(@PathVariable long id, Authentication authentication) {
        return ResponseEntity.ok(poolService.getPoolMapContext(id, authentication));
    }

    @PreAuthorize("hasRole('ADMIN') or hasRole('BUSINESS')")
    @PostMapping
    public ResponseEntity<PoolDTO> create(@Valid @RequestBody PoolCreateDTO dto, Authentication authentication) {
        Pool created = poolService.createPool(dto, authentication);
        return ResponseEntity.ok(PoolDTOMapper.map(created));
    }

    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    @PostMapping("/{id}/invitations")
    public ResponseEntity<PoolInvitationDTO> createInvitation(@PathVariable long id, Authentication authentication) {
        return ResponseEntity.ok(poolService.createInvitation(id, authentication));
    }

    @PreAuthorize("@poolAuthz.canUpdatePool(authentication, #id)")
    @PutMapping("/{id}")
    public ResponseEntity<PoolDTO> update(@PathVariable long id, @RequestBody PoolCreateDTO dto) {
        Pool updated = poolService.updatePool(id, dto);
        return ResponseEntity.ok(PoolDTOMapper.map(updated));
    }

    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    @PostMapping("/{id}/businesses/{businessId}")
    public ResponseEntity<Void> addBusiness(@PathVariable long id, @PathVariable long businessId) {
        poolService.addBusinessToPool(id, businessId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    @DeleteMapping("/{id}/businesses/{businessId}")
    public ResponseEntity<Void> removeBusiness(@PathVariable long id, @PathVariable long businessId) {
        poolService.removeBusinessFromPool(id, businessId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    @PostMapping("/{id}/riders/{riderId}")
    public ResponseEntity<Void> addRider(@PathVariable long id, @PathVariable long riderId) {
        poolService.addRiderToPool(id, riderId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    @DeleteMapping("/{id}/riders/{riderId}")
    public ResponseEntity<Void> removeRider(@PathVariable long id, @PathVariable long riderId) {
        poolService.removeRiderFromPool(id, riderId);
        return ResponseEntity.noContent().build();
    }

    /** Reintento manual de auto-asignación (§6.7 soporte/admin). */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/planning/run")
    public ResponseEntity<Void> runPlanning(@PathVariable long id) {
        poolService.getPool(id);
        poolAutoAssignmentService.assignForPool(id);
        return ResponseEntity.accepted().build();
    }
}
