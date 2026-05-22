package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderComplianceEventDTO;
import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.dto.RiderJoinPoolDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInvitation;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolInvitationJpaDao;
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
import ar.edu.itba.backend.shifts.config.ShiftsProperties;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class RiderService {

    private final RiderJpaDao riderDao;
    private final PoolJpaDao poolJpaDao;
    private final PoolInvitationJpaDao poolInvitationJpaDao;
    private final ShiftReservationService shiftReservationService;
    private final RiderComplianceService complianceService;
    private final ApplicationEventPublisher eventPublisher;
    private final ShiftsProperties shiftsProperties;

    @Autowired
    public RiderService(
        RiderJpaDao riderDao,
        PoolJpaDao poolJpaDao,
        PoolInvitationJpaDao poolInvitationJpaDao,
        ShiftReservationService shiftReservationService,
        RiderComplianceService complianceService,
        ApplicationEventPublisher eventPublisher,
        ShiftsProperties shiftsProperties
    ) {
        this.riderDao = riderDao;
        this.poolJpaDao = poolJpaDao;
        this.poolInvitationJpaDao = poolInvitationJpaDao;
        this.shiftReservationService = shiftReservationService;
        this.complianceService = complianceService;
        this.eventPublisher = eventPublisher;
        this.shiftsProperties = shiftsProperties;
    }

    public List<RiderComplianceEventDTO> listMyComplianceEvents(long riderId, int limit) {
        return complianceService.listForRider(riderId, limit);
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
        String email = riderDTO.email() != null ? riderDTO.email().trim() : "";
        if (!email.isEmpty()) {
            List<Rider> existing = riderDao.findByEmailIgnoreCase(email);
            if (!existing.isEmpty()) {
                throw new ConflictException(
                    "Ya existe un repartidor con ese email. Iniciá sesión para vincular tu cuenta; no crees otro perfil."
                );
            }
        }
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
    public void leavePool(Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null) {
            return;
        }
        BigDecimal cash = rider.getCurrentCashAmount() != null ? rider.getCurrentCashAmount() : BigDecimal.ZERO;
        if (cash.compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalArgumentException(
                "Liquidá todo el efectivo en mano ($0) antes de abandonar el pool."
            );
        }
        shiftReservationService.cancelAllForRider(rider.getId());
        rider.setPool(null);
        rider.setAvailable(false);
    }

    public void joinPool(RiderJoinPoolDTO dto, Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow();
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        PoolInvitation inv = poolInvitationJpaDao.findByToken(dto.invitationToken().trim())
            .orElseThrow(NotFoundException::new);
        if (inv.getInviteeType() != PoolInviteeType.RIDER) {
            throw new IllegalArgumentException("Esta invitación es para comercios; usá el panel web.");
        }
        if (inv.getConsumedAt() != null) {
            throw new IllegalArgumentException("Esta invitación ya fue usada");
        }
        if (inv.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("La invitación venció");
        }
        Pool target = inv.getPool();
        if (rider.getPool() != null && rider.getPool().getId().equals(target.getId())) {
            throw new IllegalArgumentException("Ya estás en este pool");
        }
        if (rider.getPool() != null) {
            throw new IllegalArgumentException("Ya pertenecés a otro pool; salí antes de unirte a otro.");
        }
        if (Boolean.TRUE.equals(rider.getPoolJoinBlocked())) {
            throw new IllegalArgumentException("No podés unirte a pools por una sanción previa.");
        }
        shiftReservationService.reserveAllForJoin(rider, target, dto.reservationRequests());
        PoolTermsAcceptance.requireAndRecordRider(target, rider, dto.termsVersion(), dto.termsAccepted());
        rider.setPool(target);
        if (target.getCashLimitDefault() != null) {
            rider.setCashLimit(target.getCashLimitDefault());
        }
        inv.setConsumedAt(LocalDateTime.now());
        poolInvitationJpaDao.merge(inv);
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            rider.setAvailable(true);
        }
        eventPublisher.publishEvent(new PoolPlanningTriggerEvent(target.getId()));
    }

    public void updatePushToken(String authUserId, String expoPushToken) {
        Rider rider = riderDao.findByAuthUserId(authUserId).orElseThrow(NotFoundException::new);
        rider.setExpoPushToken(expoPushToken != null ? expoPushToken.trim() : null);
    }

    public void updatePayoutDetails(String authUserId, ar.edu.itba.backend.dto.PayoutDetailsPatchDTO dto) {
        Rider rider = riderDao.findByAuthUserId(authUserId).orElseThrow(NotFoundException::new);
        if (dto.payoutCbu() != null) {
            rider.setPayoutCbu(ar.edu.itba.backend.util.PayoutCbuValidator.normalizeCbu(dto.payoutCbu()));
        }
        if (dto.payoutAlias() != null) {
            rider.setPayoutAlias(ar.edu.itba.backend.util.PayoutCbuValidator.normalizeAlias(dto.payoutAlias()));
        }
    }


    public void linkAccountByEmail(String authUserId, String email) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email requerido en el token");
        }
        String normalizedEmail = email.trim();
        var alreadyLinked = riderDao.findByAuthUserId(authUserId);
        if (alreadyLinked.isPresent()) {
            return;
        }

        List<Rider> byEmail = riderDao.findByEmailIgnoreCase(normalizedEmail);
        boolean linkedToCurrent = byEmail.stream().anyMatch(r -> authUserId.equals(r.getAuthUserId()));
        if (linkedToCurrent) {
            return;
        }

        List<Rider> unlinked = byEmail.stream().filter(r -> r.getAuthUserId() == null).toList();
        if (unlinked.size() > 1) {
            Rider oldest = unlinked.stream()
                .min(java.util.Comparator.comparing(Rider::getId))
                .orElseThrow();
            oldest.setAuthUserId(authUserId);
            return;
        }
        if (unlinked.size() == 1) {
            unlinked.get(0).setAuthUserId(authUserId);
            return;
        }

        if (!byEmail.isEmpty()) {
            throw new ConflictException(
                "Este email ya está vinculado a otra cuenta. Iniciá sesión con esa cuenta o contactá al administrador."
            );
        }

        throw new NotFoundException();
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
