package ar.edu.itba.backend.security;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

import org.springframework.security.core.Authentication;

@Component("poolAuthz")
public class PoolAuthorization {

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;

    public PoolAuthorization(PoolJpaDao poolJpaDao, BusinessJpaDao businessJpaDao) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
    }

    public boolean isAdmin(Authentication auth) {
        return AuthUserIds.hasAuthority(auth, "ROLE_ADMIN");
    }

    public boolean canUpdatePool(Authentication authentication, long poolId) {
        if (isAdmin(authentication)) {
            return true;
        }
        return isPoolOwner(authentication, poolId);
    }

    public boolean canManagePoolMembership(Authentication authentication, long poolId) {
        if (isAdmin(authentication)) {
            return true;
        }
        return isPoolOwner(authentication, poolId);
    }

    /** Ver roster: administradores globales o cualquier comercio miembro del pool. */
    public boolean canViewPoolRoster(Authentication authentication, long poolId) {
        if (isAdmin(authentication)) {
            return true;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return false;
        }
        List<Business> mine = businessJpaDao.findByAuthUserId(sub.get());
        for (Business b : mine) {
            if (b.getPool() != null && b.getPool().getId().equals(poolId)) {
                return true;
            }
        }
        return false;
    }

    private boolean isPoolOwner(Authentication authentication, long poolId) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return false;
        }
        Pool pool = poolJpaDao.findById(poolId).orElse(null);
        if (pool == null || pool.getAdminBusinessId() == null) {
            return false;
        }
        Business b = businessJpaDao.findById(pool.getAdminBusinessId()).orElse(null);
        return b != null && sub.get().equals(b.getAuthUserId());
    }
}
