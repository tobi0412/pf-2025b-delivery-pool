package ar.edu.itba.backend.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.List;
import java.util.Optional;

/**
 * Resuelve el subject JWT (Supabase user id). Vacío si no hay JWT (modo API abierta).
 */
public final class AuthUserIds {

    private AuthUserIds() {
    }

    public static Optional<String> jwtSubject(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return Optional.empty();
        }
        if (authentication.getPrincipal() instanceof Jwt jwt) {
            return Optional.ofNullable(jwt.getSubject());
        }
        return Optional.empty();
    }

    /**
     * @param restrictBusinessIds null = sin restricción (dev sin JWT); lista vacía = sin comercios vinculados;
     *                            lista con ids = solo esos comercios
     */
    public record OrderAccessFilter(List<Long> restrictBusinessIds) {
        public static OrderAccessFilter unrestricted() {
            return new OrderAccessFilter(null);
        }

        public static OrderAccessFilter none() {
            return new OrderAccessFilter(List.of());
        }

        public static OrderAccessFilter of(List<Long> ids) {
            return new OrderAccessFilter(List.copyOf(ids));
        }
    }
}
