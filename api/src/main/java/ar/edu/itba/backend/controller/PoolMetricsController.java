package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessMetricsResponseDTO;
import ar.edu.itba.backend.dto.PoolAdminMetricsResponseDTO;
import ar.edu.itba.backend.dto.PoolMetricsDTO;
import ar.edu.itba.backend.service.PoolAdminMetricsService;
import ar.edu.itba.backend.service.PoolBusinessMetricsService;
import ar.edu.itba.backend.service.PoolMetricsService;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/pools")
public class PoolMetricsController {

    private final PoolMetricsService poolMetricsService;
    private final PoolBusinessMetricsService poolBusinessMetricsService;
    private final PoolAdminMetricsService poolAdminMetricsService;
    private final PoolAuthorization poolAuthorization;

    public PoolMetricsController(
        PoolMetricsService poolMetricsService,
        PoolBusinessMetricsService poolBusinessMetricsService,
        PoolAdminMetricsService poolAdminMetricsService,
        PoolAuthorization poolAuthorization
    ) {
        this.poolMetricsService = poolMetricsService;
        this.poolBusinessMetricsService = poolBusinessMetricsService;
        this.poolAdminMetricsService = poolAdminMetricsService;
        this.poolAuthorization = poolAuthorization;
    }

    /** @deprecated Usar {@link #businessMetrics} */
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

    @GetMapping("/{poolId}/metrics/business")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<BusinessMetricsResponseDTO> businessMetrics(
        @PathVariable long poolId,
        @RequestParam(name = "business_id") long businessId,
        @RequestParam(defaultValue = "7d") String period,
        @RequestParam(name = "liquidation_id", required = false) Long liquidationId,
        @RequestParam(required = false) String part,
        Authentication authentication
    ) {
        return ResponseEntity.ok(
            poolBusinessMetricsService.buildMetrics(
                poolId,
                businessId,
                period,
                liquidationId,
                part,
                authentication
            )
        );
    }

    @GetMapping("/{poolId}/metrics/admin")
    public ResponseEntity<PoolAdminMetricsResponseDTO> adminMetrics(
        @PathVariable long poolId,
        @RequestParam(defaultValue = "7d") String period,
        @RequestParam(name = "liquidation_id", required = false) Long liquidationId,
        @RequestParam(required = false) String part,
        Authentication authentication
    ) {
        if (!poolAuthorization.isPoolAdmin(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return ResponseEntity.ok(
            poolAdminMetricsService.buildMetrics(poolId, period, liquidationId, part)
        );
    }
}
