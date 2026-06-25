package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.PoolMetricsDTO;
import ar.edu.itba.backend.service.PoolMetricsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/pools")
public class PoolMetricsController {

    private final PoolMetricsService poolMetricsService;

    public PoolMetricsController(PoolMetricsService poolMetricsService) {
        this.poolMetricsService = poolMetricsService;
    }

    @GetMapping("/{poolId}/metrics")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<PoolMetricsDTO> metrics(
        @PathVariable long poolId,
        @RequestParam(name = "business_id") long businessId,
        @RequestParam(defaultValue = "7d") String period,
        @RequestParam(name = "liquidation_id", required = false) Long liquidationId,
        @RequestParam(required = false) String part,
        Authentication authentication
    ) {
        return ResponseEntity.ok(
            poolMetricsService.buildMetrics(poolId, businessId, period, liquidationId, part, authentication)
        );
    }
}
