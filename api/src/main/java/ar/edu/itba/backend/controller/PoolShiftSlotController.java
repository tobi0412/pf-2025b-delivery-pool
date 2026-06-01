package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotPatchDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotExceptionCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotExceptionDTO;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class PoolShiftSlotController {

    private final PoolShiftSlotService poolShiftSlotService;

    public PoolShiftSlotController(PoolShiftSlotService poolShiftSlotService) {
        this.poolShiftSlotService = poolShiftSlotService;
    }

    @GetMapping("/api/pools/{poolId}/shift-slots")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<List<PoolShiftSlotDTO>> list(@PathVariable long poolId) {
        return ResponseEntity.ok(poolShiftSlotService.listByPool(poolId));
    }

    @PostMapping("/api/pools/{poolId}/shift-slots")
    @PreAuthorize("@poolAuthz.canUpdatePool(authentication, #poolId)")
    public ResponseEntity<PoolShiftSlotDTO> create(
        @PathVariable long poolId,
        @Valid @RequestBody PoolShiftSlotCreateDTO dto
    ) {
        return ResponseEntity.ok(poolShiftSlotService.create(poolId, dto));
    }

    @PatchMapping("/api/shift-slots/{id}")
    @PreAuthorize("@poolAuthz.canManageShiftSlot(authentication, #id)")
    public ResponseEntity<PoolShiftSlotDTO> patch(
        @PathVariable long id,
        @Valid @RequestBody PoolShiftSlotPatchDTO dto
    ) {
        return ResponseEntity.ok(poolShiftSlotService.patch(id, dto));
    }

    @DeleteMapping("/api/shift-slots/{id}")
    @PreAuthorize("@poolAuthz.canManageShiftSlot(authentication, #id)")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        poolShiftSlotService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/shift-slots/{id}/exceptions")
    @PreAuthorize("@poolAuthz.canManageShiftSlot(authentication, #id)")
    public ResponseEntity<List<PoolShiftSlotExceptionDTO>> listExceptions(@PathVariable long id) {
        return ResponseEntity.ok(poolShiftSlotService.listExceptions(id));
    }

    @PostMapping("/api/shift-slots/{id}/exceptions")
    @PreAuthorize("@poolAuthz.canManageShiftSlot(authentication, #id)")
    public ResponseEntity<PoolShiftSlotExceptionDTO> createException(
        @PathVariable long id,
        @Valid @RequestBody PoolShiftSlotExceptionCreateDTO dto
    ) {
        return ResponseEntity.ok(poolShiftSlotService.createException(id, dto));
    }
}
