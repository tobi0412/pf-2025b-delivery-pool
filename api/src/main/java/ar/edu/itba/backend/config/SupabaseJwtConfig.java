package ar.edu.itba.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoders;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;

@Configuration
@ConditionalOnProperty(prefix = "app.security", name = "require-auth", havingValue = "true")
public class SupabaseJwtConfig {

    @Bean
    JwtDecoder supabaseJwtDecoder(
        @Value("${app.security.supabase-jwt-secret:}") String secret,
        @Value("${app.security.supabase-url:${NEXT_PUBLIC_SUPABASE_URL:}}") String supabaseUrl
    ) {
        String normalizedSecret = secret == null ? "" : secret.trim();
        String normalizedUrl = normalizeSupabaseUrl(supabaseUrl);

        // Compatibilidad legacy HS256: usar solo si realmente es JWT secret clásico.
        // Las nuevas keys "sb_secret_*" NO firman access tokens y causan 401 si se usan acá.
        if (!normalizedSecret.isBlank() && !normalizedSecret.startsWith("sb_secret_") && !normalizedSecret.startsWith("sb_publishable_")) {
            byte[] keyBytes = normalizedSecret.getBytes(StandardCharsets.UTF_8);
            return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(keyBytes, "HmacSHA256"))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        }

        if (!normalizedUrl.isBlank()) {
            String issuer = normalizedUrl + "/auth/v1";
            return JwtDecoders.fromIssuerLocation(issuer);
        }

        throw new IllegalStateException(
            "APP_SECURITY_REQUIRE_AUTH=true pero no hay configuración JWT válida. " +
            "Definí APP_SECURITY_SUPABASE_URL (recomendado) o JWT secret legacy."
        );
    }

    private static String normalizeSupabaseUrl(String url) {
        if (url == null) {
            return "";
        }
        String trimmed = url.trim();
        if (trimmed.endsWith("/")) {
            return trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }
}
