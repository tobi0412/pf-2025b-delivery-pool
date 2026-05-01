package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.service.PoolService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/pools")
public class PoolController {

    private final PoolService poolService;

    public PoolController(PoolService poolService) {
        this.poolService = poolService;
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

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<PoolDTO> create(@Valid @RequestBody PoolCreateDTO dto) {
        Pool created = poolService.createPool(dto);
        return ResponseEntity.ok(PoolDTOMapper.map(created));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<PoolDTO> update(@PathVariable long id, @RequestBody PoolCreateDTO dto) {
        Pool updated = poolService.updatePool(id, dto);
        return ResponseEntity.ok(PoolDTOMapper.map(updated));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/businesses/{businessId}")
    public ResponseEntity<Void> addBusiness(@PathVariable long id, @PathVariable long businessId) {
        poolService.addBusinessToPool(id, businessId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}/businesses/{businessId}")
    public ResponseEntity<Void> removeBusiness(@PathVariable long id, @PathVariable long businessId) {
        poolService.removeBusinessFromPool(id, businessId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/{id}/riders/{riderId}")
    public ResponseEntity<Void> addRider(@PathVariable long id, @PathVariable long riderId) {
        poolService.addRiderToPool(id, riderId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}/riders/{riderId}")
    public ResponseEntity<Void> removeRider(@PathVariable long id, @PathVariable long riderId) {
        poolService.removeRiderFromPool(id, riderId);
        return ResponseEntity.noContent().build();
    }
}
