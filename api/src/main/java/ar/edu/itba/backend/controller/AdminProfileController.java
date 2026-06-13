package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.AdminProfileDTO;
import ar.edu.itba.backend.dto.AdminProfilePatchDTO;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.AdminProfileService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/me")
@PreAuthorize("hasRole('ADMIN')")
public class AdminProfileController {

    private final AdminProfileService adminProfileService;

    public AdminProfileController(AdminProfileService adminProfileService) {
        this.adminProfileService = adminProfileService;
    }

    @GetMapping("/profile")
    public ResponseEntity<AdminProfileDTO> profile(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return ResponseEntity.ok(adminProfileService.getDtoByAuthUserId(sub));
    }

    @PatchMapping("/profile")
    public ResponseEntity<AdminProfileDTO> patch(
        @Valid @RequestBody AdminProfilePatchDTO body,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        String email = AuthUserIds.jwtEmail(authentication).orElse(null);
        try {
            return ResponseEntity.ok(adminProfileService.patch(sub, email, body));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }
}
