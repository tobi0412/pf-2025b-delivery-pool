package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.RiderShiftBookingDTO;
import ar.edu.itba.backend.dto.ShiftBookingCreateDTO;
import ar.edu.itba.backend.dto.ShiftSlotAvailabilityDTO;
import ar.edu.itba.backend.service.RiderShiftBookingService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
public class RiderShiftBookingController {

    private final RiderShiftBookingService riderShiftBookingService;

    public RiderShiftBookingController(RiderShiftBookingService riderShiftBookingService) {
        this.riderShiftBookingService = riderShiftBookingService;
    }

    @GetMapping("/api/pools/{poolId}/shift-slots/availability")
    @PreAuthorize("@poolAuthz.canViewShiftAvailability(authentication, #poolId, #invitationToken)")
    public ResponseEntity<List<ShiftSlotAvailabilityDTO>> availability(
        @PathVariable long poolId,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(name = "invitation_token", required = false) String invitationToken
    ) {
        return ResponseEntity.ok(riderShiftBookingService.availability(poolId, from, to, invitationToken));
    }

    @GetMapping("/api/pools/{poolId}/shift-bookings")
    @PreAuthorize("@poolAuthz.canViewPoolRoster(authentication, #poolId)")
    public ResponseEntity<List<RiderShiftBookingDTO>> listByPool(@PathVariable long poolId) {
        return ResponseEntity.ok(riderShiftBookingService.listByPool(poolId));
    }

    @PostMapping("/api/pools/{poolId}/shift-bookings")
    @PreAuthorize("hasRole('RIDER') or @poolAuthz.canUpdatePool(authentication, #poolId)")
    public ResponseEntity<RiderShiftBookingDTO> create(
        @PathVariable long poolId,
        @Valid @RequestBody ShiftBookingCreateDTO dto,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(riderShiftBookingService.create(poolId, dto, authentication));
    }

    @DeleteMapping("/api/shift-bookings/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<RiderShiftBookingDTO> cancel(
        @PathVariable long id,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(riderShiftBookingService.cancel(id, authentication));
    }

    @PostMapping("/api/shift-bookings/{id}/check-in")
    @PreAuthorize("hasRole('RIDER') or isAuthenticated()")
    public ResponseEntity<RiderShiftBookingDTO> checkIn(
        @PathVariable long id,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(riderShiftBookingService.checkIn(id, authentication));
    }

    @PostMapping("/api/shift-bookings/{id}/check-out")
    @PreAuthorize("hasRole('RIDER') or isAuthenticated()")
    public ResponseEntity<RiderShiftBookingDTO> checkOut(
        @PathVariable long id,
        org.springframework.security.core.Authentication authentication
    ) {
        return ResponseEntity.ok(riderShiftBookingService.checkOut(id, authentication));
    }
}
