package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.RiderPayPreviewDTO;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.RiderPayService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/pools")
public class RiderPayController {

    private final RiderPayService riderPayService;
    private final PoolAuthorization poolAuthorization;

    public RiderPayController(RiderPayService riderPayService, PoolAuthorization poolAuthorization) {
        this.riderPayService = riderPayService;
        this.poolAuthorization = poolAuthorization;
    }

    private void assertPoolAccess(Authentication auth, long poolId) {
        if (!poolAuthorization.canManagePoolMembership(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    @GetMapping("/{id}/rider-pay/preview")
    public ResponseEntity<RiderPayPreviewDTO> preview(
        @PathVariable long id,
        @RequestParam(name = "period_start") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime periodStart,
        @RequestParam(name = "period_end") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime periodEnd,
        Authentication authentication
    ) {
        assertPoolAccess(authentication, id);
        var snapshot = riderPayService.compute(id, periodStart, periodEnd);
        return ResponseEntity.ok(RiderPayPreviewDTO.fromSnapshot(snapshot, true));
    }
}
