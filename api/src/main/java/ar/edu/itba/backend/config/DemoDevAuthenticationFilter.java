package ar.edu.itba.backend.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Con {@code app.security.require-auth=false}, inyecta ROLE_ADMIN para seed REST de la demo.
 * Sin ROLE_RIDER: {@link ar.edu.itba.backend.service.OrderService#createOrder} devuelve 404 si el JWT tiene rol rider.
 */
@Component
@ConditionalOnProperty(prefix = "app.security", name = "require-auth", havingValue = "false")
public class DemoDevAuthenticationFilter extends OncePerRequestFilter {

    private static UsernamePasswordAuthenticationToken demoAuth() {
        // Principal vacío → sin auth_user_id en comercios (evita 409 al crear varios businesses).
        return new UsernamePasswordAuthenticationToken(
            "",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        if (SecurityContextHolder.getContext().getAuthentication() == null
            || !SecurityContextHolder.getContext().getAuthentication().isAuthenticated()) {
            SecurityContextHolder.getContext().setAuthentication(demoAuth());
        }
        filterChain.doFilter(request, response);
    }
}
