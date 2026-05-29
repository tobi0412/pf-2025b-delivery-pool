package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;
import ar.edu.itba.backend.util.PayoutCbuValidator;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import jakarta.transaction.Transactional;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class BusinessService {

    private final BusinessJpaDao businessDao;
    private final PoolJpaDao poolJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final PoolService poolService;

    @Autowired
    public BusinessService(BusinessJpaDao businessDao, PoolJpaDao poolJpaDao, RiderJpaDao riderJpaDao, PoolService poolService) {
        this.businessDao = businessDao;
        this.poolJpaDao = poolJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.poolService = poolService;
    }

    public List<Business> getAll() {
        return businessDao.getAll(0, 100);
    }

    public List<Business> listForAuthUser(Optional<String> authUserId) {
        if (authUserId.isEmpty()) {
            return businessDao.getAll(0, 100);
        }
        return businessDao.findByAuthUserId(authUserId.get());
    }

    /**
     * Completa latitude/longitude si aún están vacías (p.ej. geocode en cliente). No sobreescribe coords existentes.
     * Admin; dueño del comercio; o repartidor del mismo pool.
     */
    public Business persistCoordinatesIfMissing(long id, double latitude, double longitude, Authentication authentication) {
        Business b = assertCanPersistBusinessCoordinates(id, authentication);
        if (b.getLatitude() != null && b.getLongitude() != null) {
            return b;
        }
        Pool pool = b.getPool();
        if (pool != null) {
            poolService.assertCoordinatesInsidePoolGeofence(pool, latitude, longitude);
        }
        b.setLatitude(latitude);
        b.setLongitude(longitude);
        return b;
    }

    private Business assertCanPersistBusinessCoordinates(long id, Authentication authentication) {
        Business b = getById(id);
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new NotFoundException();
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return b;
        }
        Optional<String> subOpt = AuthUserIds.jwtSubject(authentication);
        if (subOpt.isEmpty()) {
            throw new NotFoundException();
        }
        String sub = subOpt.get();
        if (b.getAuthUserId() != null && b.getAuthUserId().equals(sub)) {
            return b;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_RIDER")) {
            Rider rider = riderJpaDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
            if (riderSamePoolAsBusiness(rider, b)) {
                return b;
            }
        }
        throw new NotFoundException();
    }

    private static boolean riderSamePoolAsBusiness(Rider rider, Business b) {
        if (rider.getPool() == null || b.getPool() == null) {
            return false;
        }
        return rider.getPool().getId().equals(b.getPool().getId());
    }

    public Business getById(long id) {
        return businessDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public Business getByIdForAuthUser(long id, Optional<String> authUserId) {
        Business b = getById(id);
        if (authUserId.isPresent()) {
            String sub = authUserId.get();
            if (b.getAuthUserId() == null || !b.getAuthUserId().equals(sub)) {
                throw new NotFoundException();
            }
        }
        return b;
    }

    public void create(BusinessCreateDTO businessDTO) {
        create(businessDTO, Optional.empty());
    }

    public void create(BusinessCreateDTO businessDTO, Optional<String> authUserId) {
        authUserId.ifPresent(sub -> {
            if (businessDao.existsByAuthUserId(sub)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe un comercio vinculado a esta cuenta");
            }
        });

        var business = new Business(
            businessDTO.name(),
            businessDTO.email(),
            businessDTO.phone(),
            businessDTO.address()
        );
        business.setPayoutCbu(requirePayoutCbu(businessDTO.payoutCbu()));
        business.setPayoutAlias(PayoutCbuValidator.normalizeAlias(businessDTO.payoutAlias()));
        if (businessDTO.active() != null) {
            business.setActive(businessDTO.active());
        }
        business.setLatitude(businessDTO.latitude());
        business.setLongitude(businessDTO.longitude());
        authUserId.ifPresent(business::setAuthUserId);
        Pool resolvedPool = null;
        if (businessDTO.poolId() != null) {
            Pool pool = poolJpaDao.findById(businessDTO.poolId())
                .orElseThrow(() -> new NotFoundException("Pool no encontrado: " + businessDTO.poolId()));
            poolService.assertCoordinatesInsidePoolGeofence(pool, businessDTO.latitude(), businessDTO.longitude());
            resolvedPool = pool;
        }
        business.setPool(resolvedPool);

        businessDao.create(business);
    }

    public void update(long id, BusinessCreateDTO business, Optional<String> authUserId) {
        Business existing = getByIdForAuthUser(id, authUserId);
        Pool pool = business.poolId() != null
            ? poolJpaDao.findById(business.poolId()).orElseThrow(() -> new NotFoundException("Pool no encontrado: " + business.poolId()))
            : existing.getPool();
        Double latCheck = business.latitude() != null ? business.latitude() : existing.getLatitude();
        Double lonCheck = business.longitude() != null ? business.longitude() : existing.getLongitude();
        if (pool != null) {
            poolService.assertCoordinatesInsidePoolGeofence(pool, latCheck, lonCheck);
        }
        if (business.payoutCbu() != null) {
            existing.setPayoutCbu(requirePayoutCbu(business.payoutCbu()));
        } else if (existing.getPayoutCbu() == null || existing.getPayoutCbu().isBlank()) {
            throw new IllegalArgumentException("El CBU es obligatorio");
        }
        if (business.payoutAlias() != null) {
            existing.setPayoutAlias(PayoutCbuValidator.normalizeAlias(business.payoutAlias()));
        }
        businessDao.modify(
            existing,
            business.name(),
            business.email(),
            business.phone(),
            business.address(),
            business.active(),
            business.latitude(),
            business.longitude(),
            pool
        );
    }

    /**
     * Abandona el pool del comercio. El administrador puede abandonar solo si es el único comercio del pool
     * y no hay repartidores asignados (pool queda inactivo).
     */
    public void leavePool(Optional<String> authUserId, Long businessIdOpt) {
        if (authUserId.isEmpty()) {
            throw new NotFoundException();
        }
        Business b = resolveOwnedBusiness(authUserId.get(), businessIdOpt);
        Pool p = b.getPool();
        if (p == null) {
            return;
        }
        if (b.getId().equals(p.getAdminBusinessId())) {
            long businessesInPool = businessDao.countByPoolId(p.getId());
            long ridersInPool = riderJpaDao.countByPoolId(p.getId());
            if (businessesInPool != 1 || ridersInPool != 0) {
                throw new IllegalArgumentException(
                    "Como administrador solo podés cerrar el pool si sos el único comercio y no hay repartidores. "
                        + "Sacá repartidores y otros comercios antes, o transferí la administración."
                );
            }
            b.setPool(null);
            p.setAdminBusinessId(null);
            p.setActive(false);
            poolJpaDao.merge(p);
            return;
        }
        b.setPool(null);
    }

    public void updatePayoutDetails(String authSub, PayoutDetailsPatchDTO dto) {
        Business business = resolveOwnedBusiness(authSub, null);
        business.setPayoutCbu(requirePayoutCbu(dto.payoutCbu()));
        if (dto.payoutAlias() != null) {
            business.setPayoutAlias(PayoutCbuValidator.normalizeAlias(dto.payoutAlias()));
        }
    }

    private static String requirePayoutCbu(String raw) {
        String normalized = PayoutCbuValidator.normalizeCbu(raw);
        if (normalized == null) {
            throw new IllegalArgumentException("El CBU es obligatorio");
        }
        return normalized;
    }

    private Business resolveOwnedBusiness(String authSub, Long businessIdOpt) {
        if (businessIdOpt != null) {
            Business b = businessDao.findById(businessIdOpt).orElseThrow(NotFoundException::new);
            if (b.getAuthUserId() == null || !b.getAuthUserId().equals(authSub)) {
                throw new NotFoundException();
            }
            return b;
        }
        List<Business> list = businessDao.findByAuthUserId(authSub);
        if (list.isEmpty()) {
            throw new NotFoundException();
        }
        if (list.size() > 1) {
            throw new IllegalArgumentException("Indicá business_id cuando tenés más de un comercio");
        }
        return list.get(0);
    }
}
