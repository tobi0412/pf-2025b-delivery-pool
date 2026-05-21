package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.RiderAvailabilityDTO;
import ar.edu.itba.backend.dto.RiderComplianceEventDTO;
import ar.edu.itba.backend.dto.RiderJoinPoolDTO;
import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;
import ar.edu.itba.backend.dto.RiderPushTokenPatchDTO;
import ar.edu.itba.backend.dto.ShiftReservationDTO;
import ar.edu.itba.backend.dto.ShiftReservationEventDTO;
import ar.edu.itba.backend.service.ShiftReservationService;
import ar.edu.itba.backend.dto.RiderCashBalanceDTO;
import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.dto.RiderLocationUpdateDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.RiderDTOMapper;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.RiderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/riders")
public class RiderController {

    private final RiderService riderService;
    private final ShiftReservationService shiftReservationService;

    @Autowired
    public RiderController(RiderService riderService, ShiftReservationService shiftReservationService) {
        this.riderService = riderService;
        this.shiftReservationService = shiftReservationService;
    }

    @GetMapping
    public ResponseEntity<List<RiderDTO>> getAll() {
        List<Rider> riders = riderService.getAll();

        List<RiderDTO> response = riders.stream()
                .map(RiderDTOMapper::map)
                .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/available")
    public ResponseEntity<List<RiderDTO>> getAvailableRiders() {
        List<Rider> riders = riderService.getAvailableRiders();

        List<RiderDTO> response = riders.stream()
                .map(RiderDTOMapper::map)
                .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/me")
    public ResponseEntity<RiderDTO> getMe(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return ResponseEntity.ok(RiderDTOMapper.map(riderService.getByAuthUserId(sub)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<RiderDTO> getById(
        @PathVariable long id
    ) {
        var rider = riderService.getById(id);

        return ResponseEntity.ok(
            RiderDTOMapper.map(rider)
        );
    }

    @PostMapping
    public ResponseEntity<RiderDTO> create(
        @RequestBody RiderCreateDTO rider,
        Authentication authentication
    ) {
        String jwtEmail = AuthUserIds.jwtEmail(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (rider.email() == null || !jwtEmail.equalsIgnoreCase(rider.email().trim())) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Solo podés crear un perfil de repartidor con el email de tu sesión"
            );
        }
        var created = riderService.create(rider);
        return ResponseEntity.ok(RiderDTOMapper.map(created));
    }

    @PutMapping("/{id}")
    public void update(
        @PathVariable long id,
        @RequestBody RiderCreateDTO rider
    ){
        riderService.update(id, rider);
    }

    @PatchMapping("/{id}/location")
    public ResponseEntity<RiderDTO> updateLocation(
        @PathVariable long id,
        @RequestBody RiderLocationUpdateDTO locationUpdate,
        Authentication authentication
    ){
        riderService.updateLocation(id, locationUpdate.latitude(), locationUpdate.longitude(), authentication);
        var rider = riderService.getById(id);
        return ResponseEntity.ok(
            RiderDTOMapper.map(rider)
        );
    }

    @PatchMapping("/{id}/availability")
    public ResponseEntity<RiderDTO> updateAvailability(
        @PathVariable long id,
        @Valid @RequestBody RiderAvailabilityDTO body,
        Authentication authentication
    ) {
        riderService.updateAvailability(id, body.available(), authentication);
        return ResponseEntity.ok(RiderDTOMapper.map(riderService.getById(id)));
    }

    @PatchMapping("/me/payout-details")
    public ResponseEntity<RiderDTO> updatePayoutDetails(
        @Valid @RequestBody PayoutDetailsPatchDTO body,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        try {
            riderService.updatePayoutDetails(sub, body);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        return ResponseEntity.ok(RiderDTOMapper.map(riderService.getByAuthUserId(sub)));
    }

    @PatchMapping("/me/push-token")
    public ResponseEntity<Void> updatePushToken(
        @Valid @RequestBody RiderPushTokenPatchDTO body,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        riderService.updatePushToken(sub, body.expoPushToken());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/compliance-events")
    public ResponseEntity<List<RiderComplianceEventDTO>> myComplianceEvents(
        @RequestParam(defaultValue = "20") int limit,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var rider = riderService.getByAuthUserId(sub);
        return ResponseEntity.ok(
            riderService.listMyComplianceEvents(rider.getId(), Math.min(Math.max(limit, 1), 50))
        );
    }

    @GetMapping("/me/shift-reservations")
    public ResponseEntity<List<ShiftReservationDTO>> myShiftReservations(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var rider = riderService.getByAuthUserId(sub);
        return ResponseEntity.ok(shiftReservationService.listUpcomingForRider(rider.getId()));
    }

    @GetMapping("/me/shift-history")
    public ResponseEntity<List<ShiftReservationEventDTO>> myShiftHistory(
        Authentication authentication,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate to
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var rider = riderService.getByAuthUserId(sub);
        return ResponseEntity.ok(shiftReservationService.historyForRider(rider.getId(), from, to));
    }

    @PostMapping("/me/join-pool")
    public ResponseEntity<Void> joinPool(
        @Valid @RequestBody RiderJoinPoolDTO dto,
        Authentication authentication
    ) {
        riderService.joinPool(dto, authentication);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/me/leave-pool")
    public ResponseEntity<Void> leavePool(Authentication authentication) {
        try {
            riderService.leavePool(authentication);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/link-account")
    public ResponseEntity<Void> linkAccount(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        String email = AuthUserIds.jwtEmail(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "El JWT no incluye email"));
        riderService.linkAccountByEmail(sub, email);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/cash-balance")
    public ResponseEntity<RiderCashBalanceDTO> cashBalance(@PathVariable long id) {
        var rider = riderService.getById(id);
        BigDecimal current = rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO;
        BigDecimal limit = rider.getCashLimit() != null ? rider.getCashLimit() : new BigDecimal("500000");
        boolean blocked = Boolean.TRUE.equals(rider.getCashSettlementBlocked());
        return ResponseEntity.ok(new RiderCashBalanceDTO(current, limit, blocked));
    }

}