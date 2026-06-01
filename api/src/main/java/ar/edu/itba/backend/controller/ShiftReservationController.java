package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationDTO;
import ar.edu.itba.backend.dto.ShiftReservationEventDTO;
import ar.edu.itba.backend.dto.ShiftSlotAvailabilityDTO;
import ar.edu.itba.backend.dto.ShiftCheckInDTO;
import ar.edu.itba.backend.service.ShiftReservationService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
public class ShiftReservationController {

    private final ShiftReservationService shiftReservationService;

    public ShiftReservationController(ShiftReservationService shiftReservationService) {
        this.shiftReservationService = shiftReservationService;
    }

    @GetMapping("/api/pools/{poolId}/shift-slots/availability")
    @PreAuthorize("@poolAuthz.canViewShiftAvailability(authentication, #poolId, #invitationToken)")
    public ResponseEntity<List<ShiftSlotAvailabilityDTO>> availability(
        @PathVariable long poolId,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(name = "invitation_token", required = false) String invitationToken
    ) {
        return ResponseEntity.ok(shiftReservationService.availability(poolId, from, to));
    }

    @GetMapping("/api/pools/{poolId}/shift-reservations")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<List<ShiftReservationDTO>> listByPool(@PathVariable long poolId) {
        return ResponseEntity.ok(shiftReservationService.listByPool(poolId));
    }

    @GetMapping("/api/pools/{poolId}/shift-history")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<List<ShiftReservationEventDTO>> historyByPool(
        @PathVariable long poolId,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(name = "rider_id", required = false) Long riderId
    ) {
        return ResponseEntity.ok(shiftReservationService.historyForPool(poolId, from, to, riderId));
    }

    @PostMapping("/api/pools/{poolId}/shift-reservations")
    @PreAuthorize("hasRole('RIDER') or @poolAuthz.canUpdatePool(authentication, #poolId)")
    public ResponseEntity<ShiftReservationDTO> create(
        @PathVariable long poolId,
        @Valid @RequestBody ShiftReservationCreateDTO dto,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(shiftReservationService.create(poolId, dto, authentication));
    }

    @PostMapping("/api/pools/{poolId}/shift-reservations/bulk")
    @PreAuthorize("hasRole('RIDER') or @poolAuthz.canUpdatePool(authentication, #poolId)")
    public ResponseEntity<List<ShiftReservationDTO>> createAll(
        @PathVariable long poolId,
        @Valid @RequestBody List<ShiftReservationCreateDTO> requests,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(shiftReservationService.createAll(poolId, requests, authentication));
    }

    @DeleteMapping("/api/shift-reservations/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ShiftReservationEventDTO> cancel(
        @PathVariable long id,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(shiftReservationService.cancel(id, authentication));
    }

    @PostMapping("/api/shift-reservations/{id}/check-in")
    @PreAuthorize("hasRole('RIDER') or isAuthenticated()")
    public ResponseEntity<ShiftReservationDTO> checkIn(
        @PathVariable long id,
        @RequestBody(required = false) ShiftCheckInDTO dto,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(shiftReservationService.checkIn(
            id,
            dto != null ? dto.latitude() : null,
            dto != null ? dto.longitude() : null,
            authentication
        ));
    }

    @PostMapping("/api/shift-reservations/{id}/check-out")
    @PreAuthorize("hasRole('RIDER') or isAuthenticated()")
    public ResponseEntity<ShiftReservationDTO> checkOut(
        @PathVariable long id,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(shiftReservationService.checkOut(id, authentication));
    }
}
