package ar.edu.itba.backend.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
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
        if (authentication.getPrincipal() instanceof UserDetails userDetails) {
            String username = userDetails.getUsername();
            if (username != null && !username.isBlank() && !"anonymousUser".equals(username)) {
                return Optional.of(username);
            }
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof String s && !s.isBlank() && !"anonymousUser".equals(s)) {
            return Optional.of(s);
        }
        return Optional.empty();
    }

    public static Optional<String> jwtEmail(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)) {
            return Optional.empty();
        }
        return Optional.ofNullable(jwt.getClaimAsString("email"));
    }

    public static boolean hasAuthority(Authentication authentication, String authority) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }
        for (GrantedAuthority ga : authentication.getAuthorities()) {
            if (ga.getAuthority().equals(authority)) {
                return true;
            }
        }
        return false;
    }

    /**
     * @param restrictBusinessIds null = no filtrar por comercios (modo libre o rider/admin);
     *                            lista vacía = usuario business sin comercios;
     *                            lista con ids = solo pedidos de esos comercios
     * @param actingRiderId null = no modo rider-listado; -1 = rider JWT sin fila vinculada; &gt;0 = id rider
     * @param actingRiderPoolId pool del rider para ver PENDING del mismo pool (puede ser null)
     */
    public record OrderAccessFilter(List<Long> restrictBusinessIds, Long actingRiderId, Long actingRiderPoolId) {
        public static OrderAccessFilter unrestricted() {
            return new OrderAccessFilter(null, null, null);
        }

        public static OrderAccessFilter noBusinesses() {
            return new OrderAccessFilter(List.of(), null, null);
        }

        public static OrderAccessFilter forBusinesses(List<Long> ids) {
            return new OrderAccessFilter(List.copyOf(ids), null, null);
        }

        public static OrderAccessFilter forRider(long riderId, Long poolId) {
            return new OrderAccessFilter(null, riderId, poolId);
        }

        public static OrderAccessFilter riderNotLinked() {
            return new OrderAccessFilter(null, -1L, null);
        }
    }
}
