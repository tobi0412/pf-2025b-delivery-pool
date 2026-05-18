package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class RiderService {

    private final RiderJpaDao riderDao;
    private final PoolJpaDao poolJpaDao;
    private final ApplicationEventPublisher eventPublisher;

    @Autowired
    public RiderService(RiderJpaDao riderDao, PoolJpaDao poolJpaDao, ApplicationEventPublisher eventPublisher) {
        this.riderDao = riderDao;
        this.poolJpaDao = poolJpaDao;
        this.eventPublisher = eventPublisher;
    }

    public List<Rider> getAll() {
        return riderDao.getAll(0, 100);
    }

    public List<Rider> getAvailableRiders() {
        return riderDao.getAvailableRiders(0, 100);
    }

    public Rider getById(long id) {
        return riderDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public Rider getByAuthUserId(String authUserId) {
        return riderDao.findByAuthUserId(authUserId)
            .orElseThrow(NotFoundException::new);
    }

    public Rider create(RiderCreateDTO riderDTO) {
        var rider = new Rider(
            null,
            riderDTO.firstName(),
            riderDTO.surname(),
            riderDTO.email(),
            riderDTO.phone(),
            riderDTO.identification(),
            riderDTO.type(),
            riderDTO.licensePlate(),
            riderDTO.available() != null ? riderDTO.available() : true,
            riderDTO.active() != null ? riderDTO.active() : true,
            riderDTO.latitude(),
            riderDTO.longitude()
        );
        if (riderDTO.poolId() != null) {
            Pool pool = poolJpaDao.findById(riderDTO.poolId())
                .orElseThrow(() -> new NotFoundException("Pool no encontrado: " + riderDTO.poolId()));
            rider.setPool(pool);
        }
        if (riderDTO.currentCashAmount() != null) {
            rider.setCurrentCashAmount(riderDTO.currentCashAmount());
        }
        if (riderDTO.cashLimit() != null) {
            rider.setCashLimit(riderDTO.cashLimit());
        }
        rider.setCashSettlementBlocked(false);

        riderDao.create(rider);
        return rider;
    }

    public void update(long id, RiderCreateDTO riderDTO) {
        Rider rider = getById(id);
        Pool pool = riderDTO.poolId() != null
            ? poolJpaDao.findById(riderDTO.poolId()).orElseThrow(() -> new NotFoundException("Pool no encontrado: " + riderDTO.poolId()))
            : rider.getPool();
        BigDecimal cash = riderDTO.currentCashAmount() != null ? riderDTO.currentCashAmount() : rider.getCurrentCashAmount();
        BigDecimal limit = riderDTO.cashLimit() != null ? riderDTO.cashLimit() : rider.getCashLimit();
        riderDao.modify(
            rider,
            riderDTO.firstName(),
            riderDTO.surname(),
            riderDTO.email(),
            riderDTO.phone(),
            riderDTO.identification(),
            riderDTO.type(),
            riderDTO.licensePlate(),
            riderDTO.available(),
            riderDTO.active(),
            riderDTO.latitude(),
            riderDTO.longitude(),
            pool,
            cash,
            limit,
            null
        );
    }

    public void updateLocation(long id, Double latitude, Double longitude, Authentication authentication) {
        Rider rider = getById(id);
        assertRiderSelfOrAdmin(rider, authentication);
        rider.setLatitude(latitude);
        rider.setLongitude(longitude);
        rider.setLocationUpdatedAt(LocalDateTime.now());
        if (rider.getPool() != null) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(rider.getPool().getId()));
        }
    }

    public void updateAvailability(long id, boolean available, Authentication authentication) {
        Rider rider = getById(id);
        assertRiderSelfOrAdmin(rider, authentication);
        boolean wasAvailable = Boolean.TRUE.equals(rider.getAvailable());
        rider.setAvailable(available);
        if (!wasAvailable && available && rider.getPool() != null) {
            eventPublisher.publishEvent(new PoolPlanningTriggerEvent(rider.getPool().getId()));
        }
    }

    /**
     * Vincula el JWT actual al rider cuyo email coincide y aún no tiene auth_user_id (SPEC §16.3).
     */
    public void linkAccountByEmail(String authUserId, String email) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email requerido en el token");
        }
        List<Rider> candidates = riderDao.findByEmailIgnoreCaseUnlinked(email.trim());
        if (candidates.isEmpty()) {
            throw new NotFoundException();
        }
        if (candidates.size() > 1) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Varios riders sin vincular comparten el mismo email; contactá al administrador"
            );
        }
        Rider r = candidates.get(0);
        r.setAuthUserId(authUserId);
    }

    private void assertRiderSelfOrAdmin(Rider rider, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return;
        }
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElse(null);
        if (sub == null) {
            throw new NotFoundException();
        }
        if (rider.getAuthUserId() == null) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Vinculá la cuenta con POST /api/riders/link-account antes de actualizar ubicación o disponibilidad"
            );
        }
        if (!rider.getAuthUserId().equals(sub)) {
            throw new NotFoundException();
        }
    }
}
