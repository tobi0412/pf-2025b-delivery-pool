package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.InternalAdminRegistrationDTO;
import ar.edu.itba.backend.service.AdminProfileService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

@RestController
@RequestMapping("/api/internal")
public class InternalAdminRegistrationController {

    private final AdminProfileService adminProfileService;
    private final byte[] expectedSecretDigest;

    public InternalAdminRegistrationController(
        AdminProfileService adminProfileService,
        @Value("${app.internal.commerce-registration-secret:}") String secret
    ) {
        this.adminProfileService = adminProfileService;
        this.expectedSecretDigest = digestSecret(secret);
    }

    @PostMapping("/admin-registration")
    public ResponseEntity<Void> register(
        @RequestHeader(value = "X-Internal-Secret", required = false) String provided,
        @Valid @RequestBody InternalAdminRegistrationDTO body
    ) {
        if (expectedSecretDigest == null || !secureCompare(provided, expectedSecretDigest)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        try {
            adminProfileService.register(body);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }
        return ResponseEntity.noContent().build();
    }

    private static byte[] digestSecret(String secret) {
        if (secret == null || secret.isBlank()) {
            return null;
        }
        try {
            return MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static boolean secureCompare(String provided, byte[] expectedDigest) {
        if (provided == null) {
            return false;
        }
        try {
            byte[] providedDigest = MessageDigest.getInstance("SHA-256").digest(provided.getBytes(StandardCharsets.UTF_8));
            return MessageDigest.isEqual(providedDigest, expectedDigest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
