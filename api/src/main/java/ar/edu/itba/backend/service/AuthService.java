package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

/**
 * Punto único para armar el contexto de acceso según JWT (SPEC §13).
 */
@Service
public class AuthService {

    private final BusinessJpaDao businessDao;
    private final RiderJpaDao riderDao;

    public AuthService(BusinessJpaDao businessDao, RiderJpaDao riderDao) {
        this.businessDao = businessDao;
        this.riderDao = riderDao;
    }

    public AuthUserIds.OrderAccessFilter buildOrderAccessFilter(Authentication authentication) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return AuthUserIds.OrderAccessFilter.unrestricted();
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return AuthUserIds.OrderAccessFilter.forBusinesses(businessDao.findIdsByAdminAuthUserId(sub.get()));
        }
        // Perfil rider vinculado por auth_user_id tiene prioridad sobre el rol JWT (p. ej. sin app_role).
        var linkedRider = riderDao.findByAuthUserId(sub.get());
        if (linkedRider.isPresent()) {
            Rider r = linkedRider.get();
            return AuthUserIds.OrderAccessFilter.forRider(
                r.getId(),
                r.getPool() != null ? r.getPool().getId() : null
            );
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            return AuthUserIds.OrderAccessFilter.riderNotLinked();
        }
        List<Long> ids = businessDao.findIdsByAuthUserId(sub.get());
        return AuthUserIds.OrderAccessFilter.forBusinesses(ids);
    }
}
