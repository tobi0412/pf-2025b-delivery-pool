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
import ar.edu.itba.backend.dto.PoolPlanningDiagnosticsDTO;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.planning.PlanningMetricsService;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.service.PoolPlanningDiagnosticsService;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.OrderIncidentService;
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

    public PoolController(
        PoolService poolService,
        PoolAutoAssignmentService poolAutoAssignmentService,
        OrderIncidentService orderIncidentService,
        PlanningMetricsService planningMetricsService,
        PaymentService paymentService,
        PoolPlanningDiagnosticsService poolPlanningDiagnosticsService
    ) {
        this.poolService = poolService;
        this.poolAutoAssignmentService = poolAutoAssignmentService;
        this.orderIncidentService = orderIncidentService;
        this.planningMetricsService = planningMetricsService;
        this.paymentService = paymentService;
        this.poolPlanningDiagnosticsService = poolPlanningDiagnosticsService;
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
    public ResponseEntity<Void> runPlanning(@PathVariable long id) {
        poolService.getPool(id);
        poolAutoAssignmentService.assignForPool(id);
        return ResponseEntity.accepted().build();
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
    public ResponseEntity<PlanningRunReportDTO> lastPlanningRun(@PathVariable long id) {
        poolService.getPool(id);
        return planningMetricsService.getLastRun(id)
            .map(r -> ResponseEntity.ok(planningMetricsService.toDto(r)))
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
}
