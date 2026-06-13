package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.CashCompensationCatchUpDTO;
import ar.edu.itba.backend.dto.CashCompensationConfigDTO;
import ar.edu.itba.backend.dto.CashCompensationConfigPatchDTO;
import ar.edu.itba.backend.dto.CashCompensationCycleDTO;
import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.dto.CashCompensationTransferDTO;
import ar.edu.itba.backend.service.CashCompensationService;
import ar.edu.itba.backend.service.PaymentProofSupport;
import ar.edu.itba.backend.service.storage.CashCompensationProofStorage;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api")
public class CashCompensationController {

    private final CashCompensationService cashCompensationService;

    public CashCompensationController(CashCompensationService cashCompensationService) {
        this.cashCompensationService = cashCompensationService;
    }

    @GetMapping("/pools/{poolId}/cash-compensation-config")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationConfigDTO> getConfig(@PathVariable long poolId) {
        return ResponseEntity.ok(cashCompensationService.getConfig(poolId));
    }

    @PatchMapping("/pools/{poolId}/cash-compensation-config")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationConfigDTO> patchConfig(
        @PathVariable long poolId,
        @Valid @RequestBody CashCompensationConfigPatchDTO body
    ) {
        return ResponseEntity.ok(cashCompensationService.patchConfig(poolId, body));
    }

    @PostMapping("/pools/{poolId}/cash-compensation/catch-up")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationCatchUpDTO> catchUp(@PathVariable long poolId) {
        int created = cashCompensationService.catchUpMissedCycles(poolId);
        return ResponseEntity.ok(new CashCompensationCatchUpDTO(created));
    }

    @GetMapping("/pools/{poolId}/cash-compensation/current")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<CashCompensationCycleDTO> getCurrent(
        @PathVariable long poolId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.getCurrent(poolId, authentication));
    }

    @GetMapping("/pools/{poolId}/cash-compensation/cycles")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<List<CashCompensationCycleDTO>> listCycles(
        @PathVariable long poolId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.listCycles(poolId, authentication));
    }

    @GetMapping("/pools/{poolId}/cash-compensation/cycles/{cycleId}")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<CashCompensationCycleDTO> getCycle(
        @PathVariable long poolId,
        @PathVariable long cycleId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.getCycle(poolId, cycleId, authentication));
    }

    @GetMapping("/pools/{poolId}/cash-compensation/cycles/{cycleId}/matrix")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationCycleDTO> getMatrix(
        @PathVariable long poolId,
        @PathVariable long cycleId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.getMatrix(poolId, cycleId, authentication));
    }

    @PostMapping("/pools/{poolId}/cash-compensation/cycles/{cycleId}/close")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationCycleDTO> closeCycle(
        @PathVariable long poolId,
        @PathVariable long cycleId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.closeCycle(poolId, cycleId, authentication));
    }

    @PostMapping("/pools/{poolId}/cash-compensation/cycles/{cycleId}/force-close")
    @PreAuthorize("@poolAuthz.isPoolAdmin(authentication, #poolId)")
    public ResponseEntity<CashCompensationCycleDTO> forceCloseCycle(
        @PathVariable long poolId,
        @PathVariable long cycleId,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.forceCloseCycle(poolId, cycleId, authentication));
    }

    @PostMapping("/cash-compensation/transfers/{id}/submit-payment")
    public ResponseEntity<CashCompensationTransferDTO> submitPayment(
        @PathVariable long id,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.submitPayment(id, authentication));
    }

    @PostMapping(value = "/cash-compensation/transfers/{id}/proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CashCompensationTransferDTO> uploadProof(
        @PathVariable long id,
        @RequestPart("file") MultipartFile file,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.uploadProof(id, file, authentication));
    }

    @GetMapping("/cash-compensation/transfers/{id}/proof")
    public ResponseEntity<byte[]> downloadProof(@PathVariable long id, Authentication authentication) {
        CashCompensationProofStorage.StoredProof proof = cashCompensationService.downloadProof(id, authentication);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"comprobante\"")
            .contentType(PaymentProofSupport.responseMediaType(proof.contentType()))
            .body(proof.content());
    }

    @PatchMapping("/cash-compensation/transfers/{id}/review")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_BUSINESS')")
    public ResponseEntity<CashCompensationTransferDTO> review(
        @PathVariable long id,
        @Valid @RequestBody CashCompensationReviewDTO body,
        Authentication authentication
    ) {
        return ResponseEntity.ok(cashCompensationService.reviewTransfer(id, body, authentication));
    }
}
