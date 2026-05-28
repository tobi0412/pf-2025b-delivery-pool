package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.CashSettlementBlockedPatchDTO;
import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolHonorarioPatchDTO;
import ar.edu.itba.backend.dto.PoolDTO;
import ar.edu.itba.backend.dto.PoolMapContextDTO;
import ar.edu.itba.backend.dto.PoolJoinPreviewDTO;
import ar.edu.itba.backend.dto.PoolPayoutInfoDTO;
import ar.edu.itba.backend.dto.PoolRosterDTO;
import ar.edu.itba.backend.dto.PoolTermsDTO;
import ar.edu.itba.backend.dto.PlanningRunReportDTO;
import ar.edu.itba.backend.dto.PlanningRunRequestDTO;
import ar.edu.itba.backend.dto.PoolBenchPurgeResultDTO;
import ar.edu.itba.backend.planning.PlanningRunOptions;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import ar.edu.itba.backend.dto.PoolPlanningDiagnosticsDTO;
import ar.edu.itba.backend.dto.PoolDiscoveryCardDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestCompleteDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestCreateDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestResolveDTO;
import ar.edu.itba.backend.dto.PoolRemovalDTO;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.service.PoolPlanningDiagnosticsService;
import ar.edu.itba.backend.model.PoolRemovalReason;
import ar.edu.itba.backend.service.PoolDiscoveryService;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.service.PoolJoinRequestService;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.OrderIncidentService;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import ar.edu.itba.backend.dto.CashSettlementResponse;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/pools")
public class PoolController {

    private final PoolService poolService;
    private final PoolAutoAssignmentService poolAutoAssignmentService;
    private final OrderIncidentService orderIncidentService;
    private final PlanningMetricsService planningMetricsService;
    private final PaymentService paymentService;
    private final PoolPlanningDiagnosticsService poolPlanningDiagnosticsService;
    private final PoolDiscoveryService poolDiscoveryService;
    private final PoolJoinRequestService poolJoinRequestService;
    private final PlanningProperties planningProperties;
    private final OrderService orderService;

    public PoolController(
        PoolService poolService,
        PoolAutoAssignmentService poolAutoAssignmentService,
        OrderIncidentService orderIncidentService,
        PlanningMetricsService planningMetricsService,
        PaymentService paymentService,
        PoolPlanningDiagnosticsService poolPlanningDiagnosticsService,
        PoolDiscoveryService poolDiscoveryService,
        PoolJoinRequestService poolJoinRequestService,
        PlanningProperties planningProperties,
        OrderService orderService
    ) {
        this.poolService = poolService;
        this.poolAutoAssignmentService = poolAutoAssignmentService;
        this.orderIncidentService = orderIncidentService;
        this.planningMetricsService = planningMetricsService;
        this.paymentService = paymentService;
        this.poolPlanningDiagnosticsService = poolPlanningDiagnosticsService;
        this.poolDiscoveryService = poolDiscoveryService;
        this.poolJoinRequestService = poolJoinRequestService;
        this.planningProperties = planningProperties;
        this.orderService = orderService;
    }

    @GetMapping
    public ResponseEntity<List<PoolDTO>> list() {
        List<PoolDTO> body = poolService.listPools().stream().map(PoolDTOMapper::map).toList();
        return ResponseEntity.ok(body);
    }

    @GetMapping("/discover")
    public ResponseEntity<List<PoolDiscoveryCardDTO>> discover(
        @RequestParam double lat,
        @RequestParam double lon,
        @RequestParam(name = "business_id", required = false) Long businessId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolDiscoveryService.discover(authentication, lat, lon, businessId));
    }

    @GetMapping("/discover/me")
    public ResponseEntity<List<PoolDiscoveryCardDTO>> discoverMe(
        @RequestParam(name = "business_id", required = false) Long businessId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolDiscoveryService.discoverForMe(authentication, businessId));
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

    @GetMapping("/{id}/payout-info")
    @PreAuthorize("@poolAuthz.canViewPoolPayoutInfo(authentication, #id)")
    public ResponseEntity<PoolPayoutInfoDTO> payoutInfo(@PathVariable long id, Authentication authentication) {
        return ResponseEntity.ok(poolService.getPayoutInfo(id, authentication));
    }

    @GetMapping("/join-preview")
    public ResponseEntity<PoolJoinPreviewDTO> joinPreview(@RequestParam String token) {
        return ResponseEntity.ok(poolService.joinPreview(token));
    }

    @GetMapping("/{id}/terms")
    @PreAuthorize("@poolAuthz.canViewPoolTerms(authentication, #id, #invitationToken)")
    public ResponseEntity<PoolTermsDTO> terms(
        @PathVariable long id,
        @RequestParam(name = "invitation_token", required = false) String invitationToken
    ) {
        return ResponseEntity.ok(poolService.getTerms(id));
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
    public ResponseEntity<PoolInvitationDTO> createInvitation(
        @PathVariable long id,
        @RequestParam(name = "invitee_type", defaultValue = "BUSINESS") String inviteeType,
        @RequestParam(name = "recipient_email", required = false) String recipientEmail,
        Authentication authentication
    ) {
        PoolInviteeType type;
        try {
            type = PoolInviteeType.valueOf(inviteeType.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("invitee_type debe ser BUSINESS o RIDER");
        }
        return ResponseEntity.ok(poolService.createInvitation(id, type, recipientEmail, authentication));
    }

    @PreAuthorize("@poolAuthz.canUpdatePool(authentication, #id)")
    @PutMapping("/{id}")
    public ResponseEntity<PoolDTO> update(@PathVariable long id, @RequestBody PoolCreateDTO dto) {
        Pool updated = poolService.updatePool(id, dto);
        return ResponseEntity.ok(PoolDTOMapper.map(updated));
    }

    @PreAuthorize("@poolAuthz.canUpdatePool(authentication, #id)")
    @PatchMapping("/{id}")
    public ResponseEntity<PoolDTO> patchHonorario(
        @PathVariable long id,
        @RequestBody PoolHonorarioPatchDTO dto
    ) {
        Pool updated = poolService.patchHonorarioConfig(id, dto);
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
    public ResponseEntity<Void> removeBusiness(
        @PathVariable long id,
        @PathVariable long businessId,
        @RequestBody(required = false) PoolRemovalDTO body
    ) {
        poolService.removeBusinessFromPool(id, businessId, parseRemovalReason(body));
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
    public ResponseEntity<Void> removeRider(
        @PathVariable long id,
        @PathVariable long riderId,
        @RequestBody(required = false) PoolRemovalDTO body
    ) {
        poolService.removeRiderFromPool(id, riderId, parseRemovalReason(body));
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #id)")
    @PatchMapping("/{id}/riders/{riderId}/cash-settlement-blocked")
    public ResponseEntity<Void> patchRiderCashSettlementBlocked(
        @PathVariable long id,
        @PathVariable long riderId,
        @Valid @RequestBody CashSettlementBlockedPatchDTO body
    ) {
        poolService.setRiderCashSettlementBlocked(id, riderId, body.blocked(), body.reason());
        return ResponseEntity.noContent().build();
    }

    /** Reintento manual de auto-asignación (miembros del pool o admin global). */
    @PreAuthorize("hasRole('ADMIN') or @poolAuthz.canViewPoolRoster(authentication, #id)")
    @PostMapping("/{id}/planning/run")
    public ResponseEntity<Void> runPlanning(
        @PathVariable long id,
        @RequestParam(name = "optimizer", required = false) String optimizer,
        @RequestBody(required = false) PlanningRunRequestDTO body,
        @RequestHeader(name = "X-Planning-Run-Id", required = false) String headerRunId
    ) {
        poolService.getPool(id);
        if (body != null && body.policyOverrides() != null && !body.policyOverrides().isEmpty()
            && !planningProperties.isBenchMode()) {
            return ResponseEntity.status(403).build();
        }
        String opt = optimizer;
        if (body != null && body.optimizer() != null && !body.optimizer().isBlank()) {
            opt = body.optimizer();
        }
        String runId = headerRunId;
        if (body != null && body.runId() != null && !body.runId().isBlank()) {
            runId = body.runId();
        }
        var overrides = body != null && body.policyOverrides() != null
            ? body.policyOverrides()
            : java.util.Map.<String, Object>of();
        java.time.LocalDateTime simulationNow = null;
        if (body != null && body.simulationNow() != null) {
            simulationNow = ar.edu.itba.backend.time.EstimatedReadyTimeUtc.toStored(body.simulationNow());
        }
        poolAutoAssignmentService.assignForPool(
            id,
            true,
            new PlanningRunOptions(opt, runId, overrides, simulationNow)
        );
        return ResponseEntity.accepted().build();
    }

    /**
     * Elimina pedidos DELIVERED/CANCELLED del pool (reset optimizer-bench).
     * Requiere {@code APP_PLANNING_BENCH_MODE=true}.
     */
    @PreAuthorize("hasRole('ADMIN') or @poolAuthz.canViewPoolRoster(authentication, #id)")
    @PostMapping("/{id}/bench/purge-completed-orders")
    public ResponseEntity<PoolBenchPurgeResultDTO> purgeCompletedBenchOrders(@PathVariable long id) {
        if (!planningProperties.isBenchMode()) {
            return ResponseEntity.status(403).build();
        }
        int purged = orderService.purgeTerminalOrdersForPool(id);
        return ResponseEntity.ok(new PoolBenchPurgeResultDTO(purged));
    }

    /** Diagnóstico cuando hay pedidos READY sin asignar (§6.7). */
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    @GetMapping("/{id}/planning/diagnostics")
    public ResponseEntity<PoolPlanningDiagnosticsDTO> planningDiagnostics(@PathVariable long id) {
        poolService.getPool(id);
        return ResponseEntity.ok(poolPlanningDiagnosticsService.diagnose(id));
    }

    /** Última corrida de planificación del pool (§13.1 observabilidad). */
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    @GetMapping("/{id}/planning/metrics")
    public ResponseEntity<PlanningRunReportDTO> lastPlanningRun(
        @PathVariable long id,
        @RequestParam(name = "include_trace", defaultValue = "false") boolean includeTrace
    ) {
        poolService.getPool(id);
        return planningMetricsService.getLastRun(id)
            .map(r -> ResponseEntity.ok(planningMetricsService.toDto(r, includeTrace)))
            .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/incidents")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    public ResponseEntity<List<ar.edu.itba.backend.dto.OrderIncidentDTO>> listIncidents(
        @PathVariable long id,
        @RequestParam(name = "period_start") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime periodStart,
        @RequestParam(name = "period_end") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime periodEnd,
        Authentication authentication
    ) {
        return ResponseEntity.ok(orderIncidentService.listByPool(id, periodStart, periodEnd, authentication));
    }

    @GetMapping("/{id}/cash-settlements/pending")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #id)")
    public ResponseEntity<List<CashSettlementResponse>> listPendingCashSettlements(@PathVariable long id) {
        poolService.getPool(id);
        return ResponseEntity.ok(paymentService.listPendingForPool(id));
    }

    @PostMapping("/{id}/join-requests")
    public ResponseEntity<PoolJoinRequestDTO> createJoinRequest(
        @PathVariable long id,
        @Valid @RequestBody PoolJoinRequestCreateDTO dto,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolJoinRequestService.create(id, dto, authentication));
    }

    @GetMapping("/{id}/join-requests")
    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    public ResponseEntity<List<PoolJoinRequestDTO>> listJoinRequests(
        @PathVariable long id,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolJoinRequestService.listForPool(id, authentication));
    }

    @PatchMapping("/{id}/join-requests/{reqId}")
    @PreAuthorize("@poolAuthz.canManagePoolMembership(authentication, #id)")
    public ResponseEntity<PoolJoinRequestDTO> resolveJoinRequest(
        @PathVariable long id,
        @PathVariable long reqId,
        @Valid @RequestBody PoolJoinRequestResolveDTO dto,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolJoinRequestService.resolve(id, reqId, dto, authentication));
    }

    @PostMapping("/{id}/join-requests/{reqId}/complete")
    public ResponseEntity<PoolJoinRequestDTO> completeJoinRequest(
        @PathVariable long id,
        @PathVariable long reqId,
        @Valid @RequestBody PoolJoinRequestCompleteDTO dto,
        Authentication authentication
    ) {
        return ResponseEntity.ok(poolJoinRequestService.completeRiderJoin(id, reqId, dto, authentication));
    }

    @DeleteMapping("/{id}/join-requests/{reqId}")
    public ResponseEntity<Void> cancelJoinRequest(
        @PathVariable long id,
        @PathVariable long reqId,
        Authentication authentication
    ) {
        poolJoinRequestService.cancel(id, reqId, authentication);
        return ResponseEntity.noContent().build();
    }

    private static PoolRemovalReason parseRemovalReason(PoolRemovalDTO body) {
        if (body == null || body.removalReason() == null || body.removalReason().isBlank()) {
            return PoolRemovalReason.OPERATIONAL;
        }
        try {
            return PoolRemovalReason.valueOf(body.removalReason().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("removal_reason debe ser VOLUNTARY, OPERATIONAL o FRAUD");
        }
    }
}
