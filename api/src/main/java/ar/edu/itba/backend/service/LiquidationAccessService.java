package ar.edu.itba.backend.service;

import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class LiquidationAccessService {

    private final PoolAuthorization poolAuthorization;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;

    public LiquidationAccessService(
        PoolAuthorization poolAuthorization,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao
    ) {
        this.poolAuthorization = poolAuthorization;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
    }

    public void assertPoolAccess(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canViewPoolRoster(auth, poolId)
            && !poolAuthorization.isRiderInPool(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    public void assertPoolManage(Authentication auth, long poolId) {
        if (!AuthUserIds.hasAuthority(auth, "ROLE_ADMIN")
            && !poolAuthorization.canManagePoolMembership(auth, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    public List<Long> resolveMyBusinessIds(Authentication authentication, long poolId) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return businessJpaDao.findByAuthUserId(sub).stream()
            .filter(b -> b.getPool() != null && b.getPool().getId().equals(poolId))
            .map(b -> b.getId())
            .toList();
    }

    public long resolveMyRiderId(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        return riderJpaDao.findByAuthUserId(sub)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN))
            .getId();
    }

    public PoolAuthorization poolAuthorization() {
        return poolAuthorization;
    }
}
