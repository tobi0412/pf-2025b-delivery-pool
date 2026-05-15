package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.dto.PoolJoinDTO;
import ar.edu.itba.backend.dto.PoolRosterBusinessDTO;
import ar.edu.itba.backend.dto.PoolRosterDTO;
import ar.edu.itba.backend.dto.PoolRosterRiderDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInvitation;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolInvitationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class PoolService {

    private static final int INVITE_VALID_DAYS = 7;

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final PoolInvitationJpaDao poolInvitationJpaDao;
    private final PoolAuthorization poolAuthorization;

    public PoolService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        PoolInvitationJpaDao poolInvitationJpaDao,
        PoolAuthorization poolAuthorization
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.poolInvitationJpaDao = poolInvitationJpaDao;
        this.poolAuthorization = poolAuthorization;
    }

    public List<Pool> listPools() {
        return poolJpaDao.findAll(0, 500);
    }

    public Pool getPool(long id) {
        return poolJpaDao.findById(id).orElseThrow(NotFoundException::new);
    }

    public PoolRosterDTO getPoolRoster(long poolId) {
        Pool pool = getPool(poolId);
        Long adminId = pool.getAdminBusinessId();
        List<PoolRosterBusinessDTO> businesses = businessJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(b -> new PoolRosterBusinessDTO(
                b.getId(),
                b.getName() != null ? b.getName() : "",
                adminId != null && adminId.equals(b.getId())
            ))
            .toList();
        List<PoolRosterRiderDTO> riders = riderJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(r -> new PoolRosterRiderDTO(r.getId(), riderDisplayName(r)))
            .toList();
        return new PoolRosterDTO(PoolDTOMapper.map(pool), businesses, riders);
    }

    private static String riderDisplayName(Rider r) {
        String fn = r.getFirstName() != null ? r.getFirstName() : "";
        String sn = r.getSurname() != null ? r.getSurname() : "";
        String s = (fn + " " + sn).trim();
        return s.isEmpty() ? ("Repartidor #" + r.getId()) : s;
    }

    public Pool createPool(PoolCreateDTO dto, Authentication authentication) {
        validateCreatePool(dto, authentication);
        Pool pool = new Pool();
        pool.setName(dto.name());
        pool.setAdminBusinessId(dto.adminBusinessId());
        pool.setCashLimitDefault(dto.cashLimitDefault());
        pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        pool.setActive(dto.active() != null ? dto.active() : true);
        pool = poolJpaDao.create(pool);
        if (pool.getAdminBusinessId() != null) {
            Business adminBiz = businessJpaDao.findById(pool.getAdminBusinessId()).orElseThrow(NotFoundException::new);
            adminBiz.setPool(pool);
        }
        return pool;
    }

    private void validateCreatePool(PoolCreateDTO dto, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        if (!AuthUserIds.hasAuthority(authentication, "ROLE_BUSINESS")) {
            throw new NotFoundException();
        }
        Long adminId = dto.adminBusinessId();
        if (adminId == null) {
            throw new IllegalArgumentException("admin_business_id es obligatorio al crear un pool como comercio");
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow();
        Business b = businessJpaDao.findById(adminId).orElseThrow(NotFoundException::new);
        if (b.getAuthUserId() == null || !b.getAuthUserId().equals(sub)) {
            throw new NotFoundException();
        }
    }

    public PoolInvitationDTO createInvitation(long poolId, Authentication authentication) {
        if (!poolAuthorization.canManagePoolMembership(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Pool pool = getPool(poolId);
        PoolInvitation inv = new PoolInvitation();
        inv.setToken(UUID.randomUUID().toString().replace("-", ""));
        inv.setPool(pool);
        inv.setExpiresAt(LocalDateTime.now().plusDays(INVITE_VALID_DAYS));
        poolInvitationJpaDao.save(inv);
        return new PoolInvitationDTO(inv.getToken(), pool.getId(), inv.getExpiresAt());
    }

    public void joinPool(PoolJoinDTO dto, Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow();
        PoolInvitation inv = poolInvitationJpaDao.findByToken(dto.token().trim()).orElseThrow(NotFoundException::new);
        if (inv.getConsumedAt() != null) {
            throw new IllegalArgumentException("Esta invitación ya fue usada");
        }
        if (inv.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("La invitación venció");
        }
        Business b = resolveBusinessForUser(sub, dto.businessId());
        Pool target = inv.getPool();
        Pool current = b.getPool();
        if (current != null && current.getId().equals(target.getId())) {
            throw new IllegalArgumentException("Tu comercio ya está en este pool");
        }
        if (current != null && b.getId().equals(current.getAdminBusinessId())) {
            throw new IllegalArgumentException(
                "Sos administrador de otro pool: transferí la administración antes de unirte a otro por invitación."
            );
        }
        b.setPool(target);
        inv.setConsumedAt(LocalDateTime.now());
        poolInvitationJpaDao.merge(inv);
    }

    private Business resolveBusinessForUser(String authSub, Long businessId) {
        if (businessId != null) {
            Business b = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
            if (b.getAuthUserId() == null || !b.getAuthUserId().equals(authSub)) {
                throw new NotFoundException();
            }
            return b;
        }
        List<Business> list = businessJpaDao.findByAuthUserId(authSub);
        if (list.isEmpty()) {
            throw new NotFoundException();
        }
        if (list.size() > 1) {
            throw new IllegalArgumentException("Tenés varios comercios: indicá business_id en el cuerpo");
        }
        return list.get(0);
    }

    public Pool updatePool(long id, PoolCreateDTO dto) {
        Pool pool = getPool(id);
        if (dto.name() != null) {
            pool.setName(dto.name());
        }
        if (dto.adminBusinessId() != null) {
            pool.setAdminBusinessId(dto.adminBusinessId());
        }
        if (dto.cashLimitDefault() != null) {
            pool.setCashLimitDefault(dto.cashLimitDefault());
        }
        if (dto.operationRadiusMeters() != null) {
            pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        }
        if (dto.active() != null) {
            pool.setActive(dto.active());
        }
        return pool;
    }

    public void addBusinessToPool(long poolId, long businessId) {
        Pool pool = getPool(poolId);
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        business.setPool(pool);
    }

    public void removeBusinessFromPool(long poolId, long businessId) {
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El negocio no pertenece a este pool");
        }
        business.setPool(null);
    }

    public void addRiderToPool(long poolId, long riderId) {
        Pool pool = getPool(poolId);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        rider.setPool(pool);
    }

    public void removeRiderFromPool(long poolId, long riderId) {
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El rider no pertenece a este pool");
        }
        rider.setPool(null);
    }
}
