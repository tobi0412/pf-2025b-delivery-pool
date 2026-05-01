package ar.edu.itba.backend.config;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Locale;
import java.util.Map;

/**
 * Mapea {@code user_metadata.app_role} (y fallback {@code app_metadata}) a {@code ROLE_BUSINESS},
 * {@code ROLE_RIDER} o {@code ROLE_ADMIN}. Sin metadata explícita: {@code ROLE_BUSINESS} (web comercio).
 */
@Component
public class AppJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final JwtGrantedAuthoritiesConverter scopeAuthorities = new JwtGrantedAuthoritiesConverter();

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        Collection<GrantedAuthority> authorities = new ArrayList<>(scopeAuthorities.convert(jwt));
        authorities.add(new SimpleGrantedAuthority("ROLE_" + resolveAppRole(jwt)));
        return new JwtAuthenticationToken(jwt, authorities);
    }

    private static String resolveAppRole(Jwt jwt) {
        String fromUserMeta = readRoleFromMap(jwt.getClaimAsMap("user_metadata"));
        if (fromUserMeta != null) {
            return normalizeRole(fromUserMeta);
        }
        String fromAppMeta = readRoleFromMap(jwt.getClaimAsMap("app_metadata"));
        if (fromAppMeta != null) {
            return normalizeRole(fromAppMeta);
        }
        return "BUSINESS";
    }

    private static String readRoleFromMap(Map<String, Object> map) {
        if (map == null) {
            return null;
        }
        Object r = map.get("app_role");
        if (r instanceof String s && !s.isBlank()) {
            return s.trim();
        }
        return null;
    }

    private static String normalizeRole(String raw) {
        String lower = raw.toLowerCase(Locale.ROOT);
        if ("rider".equals(lower)) {
            return "RIDER";
        }
        if ("admin".equals(lower)) {
            return "ADMIN";
        }
        return "BUSINESS";
    }
}
