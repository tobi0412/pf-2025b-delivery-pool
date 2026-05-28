package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.InternalCommerceRegistrationDTO;
import ar.edu.itba.backend.service.BusinessService;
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
import java.util.Optional;

@RestController
@RequestMapping("/api/internal")
public class InternalCommerceRegistrationController {

    private final BusinessService businessService;
    private final byte[] expectedSecretDigest;

    public InternalCommerceRegistrationController(
        BusinessService businessService,
        @Value("${app.internal.commerce-registration-secret:}") String secret
    ) {
        this.businessService = businessService;
        this.expectedSecretDigest = digestSecret(secret);
    }

    @PostMapping("/commerce-registration")
    public ResponseEntity<Void> register(
        @RequestHeader(value = "X-Internal-Secret", required = false) String provided,
        @Valid @RequestBody InternalCommerceRegistrationDTO body
    ) {
        if (expectedSecretDigest == null || !secureCompare(provided, expectedSecretDigest)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        businessService.create(body.toBusinessCreateDTO(), Optional.of(body.supabaseUserId()));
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

    /**
     * Comparación resistente a timing: compara SHA-256 del header con el secreto configurado.
     */
    private static boolean secureCompare(String provided, byte[] expectedDigest) {
        if (provided == null) {
            return false;
        }
        byte[] providedDigest;
        try {
            providedDigest = MessageDigest.getInstance("SHA-256").digest(provided.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
        return MessageDigest.isEqual(providedDigest, expectedDigest);
    }
}
