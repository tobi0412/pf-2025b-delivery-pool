package ar.edu.itba.backend.security;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolJoinRequestJpaDao;
import ar.edu.itba.backend.service.PoolInvitationService;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

import org.springframework.security.core.Authentication;

@Component("poolAuthz")
public class PoolAuthorization {

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final PoolShiftSlotJpaDao poolShiftSlotJpaDao;
    private final PoolInvitationService poolInvitationService;
    private final RiderJpaDao riderJpaDao;
    private final PoolJoinRequestJpaDao joinRequestJpaDao;

    public PoolAuthorization(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        PoolShiftSlotJpaDao poolShiftSlotJpaDao,
        PoolInvitationService poolInvitationService,
        RiderJpaDao riderJpaDao,
        PoolJoinRequestJpaDao joinRequestJpaDao
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.poolShiftSlotJpaDao = poolShiftSlotJpaDao;
        this.poolInvitationService = poolInvitationService;
        this.riderJpaDao = riderJpaDao;
        this.joinRequestJpaDao = joinRequestJpaDao;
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

    /** Editar slot: mismo criterio que administrar el pool. */
    public boolean canManageShiftSlot(Authentication authentication, long slotId) {
        return poolShiftSlotJpaDao.findById(slotId)
            .map(slot -> canUpdatePool(authentication, slot.getPool().getId()))
            .orElse(false);
    }

    /** Términos del pool: miembros, invitación vigente, discovery o admin. */
    public boolean canViewPoolTerms(Authentication authentication, long poolId, String invitationToken) {
        if (canViewPoolRoster(authentication, poolId)) {
            return true;
        }
        if (isRiderInPool(authentication, poolId)) {
            return true;
        }
        if (invitationToken != null && !invitationToken.isBlank()) {
            return poolInvitationService.isActiveInvitationForPool(poolId, invitationToken, false);
        }
        return isEligibleForPublicJoinFlow(authentication, poolId);
    }

    public boolean canViewShiftAvailability(Authentication authentication, long poolId, String invitationToken) {
        if (canViewPoolRoster(authentication, poolId)) {
            return true;
        }
        if (isRiderInPool(authentication, poolId)) {
            return true;
        }
        if (invitationToken != null && !invitationToken.isBlank()) {
            return poolInvitationService.isActiveInvitationForPool(poolId, invitationToken, true);
        }
        if (hasAcceptedJoinRequestForPool(authentication, poolId)) {
            return true;
        }
        return isEligibleForPublicJoinFlow(authentication, poolId);
    }

    public boolean isRiderInPool(Authentication authentication, long poolId) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return false;
        }
        return riderJpaDao.findByAuthUserId(sub.get())
            .map(Rider::getPool)
            .filter(p -> p != null && p.getId().equals(poolId))
            .isPresent();
    }

    /** CBU / datos de cobro: miembros comercio, admin del pool o rider del pool. */
    public boolean canViewPoolPayoutInfo(Authentication authentication, long poolId) {
        if (canViewPoolRoster(authentication, poolId)) {
            return true;
        }
        return isRiderInPool(authentication, poolId);
    }

    public boolean isPoolAdmin(Authentication authentication, long poolId) {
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

    /** Repartidor/comercio sin pool puede leer términos y cupos si el pool acepta solicitudes públicas. */
    private boolean isEligibleForPublicJoinFlow(Authentication authentication, long poolId) {
        Pool pool = poolJpaDao.findById(poolId).orElse(null);
        if (pool == null || !Boolean.TRUE.equals(pool.getActive())) {
            return false;
        }
        if (!Boolean.TRUE.equals(pool.getOpenForRequests())) {
            return false;
        }
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return false;
        }
        Optional<Rider> riderOpt = riderJpaDao.findByAuthUserId(sub.get());
        if (riderOpt.isPresent()) {
            Rider rider = riderOpt.get();
            if (rider.getPool() != null) {
                return false;
            }
            return !Boolean.TRUE.equals(rider.getPoolJoinBlocked());
        }
        List<Business> businesses = businessJpaDao.findByAuthUserId(sub.get());
        for (Business business : businesses) {
            if (business.getPool() != null) {
                continue;
            }
            if (Boolean.TRUE.equals(business.getPoolJoinBlocked())) {
                continue;
            }
            return true;
        }
        return false;
    }

    private boolean hasAcceptedJoinRequestForPool(Authentication authentication, long poolId) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isEmpty()) {
            return false;
        }
        return riderJpaDao.findByAuthUserId(sub.get())
            .flatMap(rider -> joinRequestJpaDao.findActiveForRider(poolId, rider.getId()))
            .filter(request -> request.getStatus() == PoolJoinRequestStatus.ACCEPTED)
            .isPresent();
    }
}
