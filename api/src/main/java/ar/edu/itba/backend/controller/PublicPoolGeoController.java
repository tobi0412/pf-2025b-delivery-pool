package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.PoolGeoDTO;
import ar.edu.itba.backend.service.PoolService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/pools")
public class PublicPoolGeoController {

    private final PoolService poolService;

    public PublicPoolGeoController(PoolService poolService) {
        this.poolService = poolService;
    }

    /**
     * Área operativa para filtrar autocompletado de direcciones sin JWT (registro público).
     */
    @GetMapping("/{id}/geo")
    public ResponseEntity<PoolGeoDTO> geo(@PathVariable long id) {
        return poolService.getPublicGeoForPool(id)
            .map(ResponseEntity::ok)
            .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
