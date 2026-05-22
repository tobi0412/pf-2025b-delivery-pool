package ar.edu.itba.backend.service;

import ar.edu.itba.backend.config.PoolDiscoveryProperties;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import ar.edu.itba.backend.dto.PoolJoinRequestCompleteDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestCreateDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestResolveDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolJoinRequest;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.PoolJoinRequesterType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJoinRequestJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.event.PoolPlanningTriggerEvent;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.PoolDiscoveryService.RequesterContext;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class PoolJoinRequestService {

    private final PoolJpaDao poolJpaDao;
    private final PoolJoinRequestJpaDao joinRequestJpaDao;
    private final PoolDiscoveryService discoveryService;
    private final PoolService poolService;
    private final PoolAuthorization poolAuthorization;
    private final ShiftReservationService shiftReservationService;
    private final ApplicationEventPublisher eventPublisher;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final PoolDiscoveryProperties discoveryProperties;
    private final ShiftsProperties shiftsProperties;

    public PoolJoinRequestService(
        PoolJpaDao poolJpaDao,
        PoolJoinRequestJpaDao joinRequestJpaDao,
        PoolDiscoveryService discoveryService,
        PoolService poolService,
        PoolAuthorization poolAuthorization,
        ShiftReservationService shiftReservationService,
        ApplicationEventPublisher eventPublisher,
        NotificationService notificationService,
        EmailService emailService,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        PoolDiscoveryProperties discoveryProperties,
        ShiftsProperties shiftsProperties
    ) {
        this.poolJpaDao = poolJpaDao;
        this.joinRequestJpaDao = joinRequestJpaDao;
        this.discoveryService = discoveryService;
        this.poolService = poolService;
        this.poolAuthorization = poolAuthorization;
        this.shiftReservationService = shiftReservationService;
        this.eventPublisher = eventPublisher;
        this.notificationService = notificationService;
        this.emailService = emailService;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.discoveryProperties = discoveryProperties;
        this.shiftsProperties = shiftsProperties;
    }

    public PoolJoinRequestDTO create(long poolId, PoolJoinRequestCreateDTO dto, Authentication authentication) {
        Pool pool = poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
        if (!Boolean.TRUE.equals(pool.getActive())) {
            throw new IllegalArgumentException("El pool no está activo.");
        }
        if (!Boolean.TRUE.equals(pool.getOpenForRequests())) {
            throw new ConflictException("Este pool no acepta solicitudes públicas.");
        }

        RequesterContext ctx = discoveryService.resolveRequester(authentication, dto.businessId());
        validateRequesterForPool(ctx, pool, dto);

        boolean hasCapacity = hasCapacityFor(pool, ctx.type());
        PoolJoinRequest request = new PoolJoinRequest();
        request.setPool(pool);
        request.setRequesterType(ctx.type());
        request.setMessage(trimOrNull(dto.message()));
        request.setTermsVersion(dto.termsVersion());
        request.setTermsAcceptedAt(LocalDateTime.now());
        request.setExpiresAt(LocalDateTime.now().plusDays(discoveryProperties.getRequestExpiryDays()));

        if (ctx.type() == PoolJoinRequesterType.RIDER) {
            request.setRider(ctx.rider());
            if (joinRequestJpaDao.existsPendingForRider(poolId, ctx.rider().getId())) {
                throw new ConflictException("Ya tenés una solicitud pendiente a este pool.");
            }
        } else {
            request.setBusiness(ctx.business());
            if (joinRequestJpaDao.existsPendingForBusiness(poolId, ctx.business().getId())) {
                throw new ConflictException("Ya tenés una solicitud pendiente a este pool.");
            }
        }

        if (!hasCapacity) {
            request.setStatus(PoolJoinRequestStatus.AUTO_REJECTED);
            request.setRejectionReason("CAPACITY");
            request.setResolvedAt(LocalDateTime.now());
        } else {
            request.setStatus(PoolJoinRequestStatus.PENDING);
        }

        joinRequestJpaDao.save(request);

        if (request.getStatus() == PoolJoinRequestStatus.PENDING) {
            notifyAdminNewRequest(pool, request, ctx);
        }

        return toDto(request, ctx);
    }

    @Transactional(readOnly = true)
    public List<PoolJoinRequestDTO> listForPool(long poolId, Authentication authentication) {
        if (!poolAuthorization.canManagePoolMembership(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return joinRequestJpaDao.findByPoolId(poolId, 100).stream()
            .map(this::toDtoAdmin)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<PoolJoinRequestDTO> listMine(Authentication authentication) {
        RequesterContext ctx = discoveryService.resolveRequester(authentication, null);
        if (ctx.type() == PoolJoinRequesterType.RIDER) {
            return joinRequestJpaDao.findByRiderId(ctx.rider().getId(), 50).stream()
                .map(r -> toDto(r, ctx))
                .toList();
        }
        return joinRequestJpaDao.findByBusinessId(ctx.business().getId(), 50).stream()
            .map(r -> toDto(r, ctx))
            .toList();
    }

    public PoolJoinRequestDTO resolve(
        long poolId,
        long requestId,
        PoolJoinRequestResolveDTO dto,
        Authentication authentication
    ) {
        if (!poolAuthorization.canManagePoolMembership(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        PoolJoinRequest request = joinRequestJpaDao.findByIdAndPoolId(requestId, poolId)
            .orElseThrow(NotFoundException::new);
        if (request.getStatus() != PoolJoinRequestStatus.PENDING) {
            throw new ConflictException("La solicitud ya fue resuelta.");
        }

        String action = dto.status().trim().toUpperCase();
        String authSub = AuthUserIds.jwtSubject(authentication).orElse(null);
        request.setResolvedByAuthUserId(authSub);
        request.setResolvedAt(LocalDateTime.now());

        if ("REJECTED".equals(action)) {
            request.setStatus(PoolJoinRequestStatus.REJECTED);
            request.setRejectionReason(dto.rejectionReason() != null ? dto.rejectionReason() : "ADMIN");
            notifyRequesterResolved(request, false);
            return toDtoAdmin(request);
        }

        if (!"APPROVED".equals(action)) {
            throw new IllegalArgumentException("status debe ser APPROVED o REJECTED");
        }

        Pool pool = request.getPool();
        if (!hasCapacityFor(pool, request.getRequesterType())) {
            throw new ConflictException("El pool ya no tiene cupo disponible.");
        }

        if (request.getRequesterType() == PoolJoinRequesterType.BUSINESS) {
            Business business = request.getBusiness();
            poolService.assertCoordinatesInsidePoolGeofence(pool, business.getLatitude(), business.getLongitude());
            applyTermsToBusiness(pool, business, request);
            business.setPool(pool);
            request.setStatus(PoolJoinRequestStatus.APPROVED);
            notifyRequesterResolved(request, true);
            return toDtoAdmin(request);
        }

        Rider rider = request.getRider();
        poolService.assertCoordinatesInsidePoolGeofence(pool, rider.getLatitude(), rider.getLongitude());
        applyTermsToRider(pool, rider, request);
        request.setStatus(PoolJoinRequestStatus.ACCEPTED);
        notificationService.notifyJoinRequestAccepted(rider, pool);
        return toDtoAdmin(request);
    }

    public PoolJoinRequestDTO completeRiderJoin(
        long poolId,
        long requestId,
        PoolJoinRequestCompleteDTO dto,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderJpaDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        PoolJoinRequest request = joinRequestJpaDao.findAcceptedForRider(poolId, rider.getId(), requestId)
            .orElseThrow(NotFoundException::new);

        if (rider.getPool() != null) {
            throw new ConflictException("Ya pertenecés a un pool.");
        }

        Pool pool = request.getPool();
        shiftReservationService.reserveAllForJoin(rider, pool, dto.reservationRequests());
        rider.setPool(pool);
        if (pool.getCashLimitDefault() != null) {
            rider.setCashLimit(pool.getCashLimitDefault());
        }
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            rider.setAvailable(true);
        }
        request.setStatus(PoolJoinRequestStatus.APPROVED);
        request.setResolvedAt(LocalDateTime.now());
        eventPublisher.publishEvent(new PoolPlanningTriggerEvent(pool.getId()));
        notificationService.notifyJoinRequestApproved(rider, pool);
        return toDto(request, new RequesterContext(PoolJoinRequesterType.RIDER, rider, null));
    }

    public void cancel(long poolId, long requestId, Authentication authentication) {
        PoolJoinRequest request = joinRequestJpaDao.findByIdAndPoolId(requestId, poolId)
            .orElseThrow(NotFoundException::new);
        if (request.getStatus() != PoolJoinRequestStatus.PENDING) {
            throw new ConflictException("Solo podés cancelar solicitudes pendientes.");
        }
        RequesterContext ctx = discoveryService.resolveRequester(authentication, null);
        assertOwnsRequest(request, ctx);
        request.setStatus(PoolJoinRequestStatus.CANCELLED);
        request.setResolvedAt(LocalDateTime.now());
    }

    private void validateRequesterForPool(RequesterContext ctx, Pool pool, PoolJoinRequestCreateDTO dto) {
        if (ctx.type() == PoolJoinRequesterType.RIDER) {
            Rider rider = ctx.rider();
            if (rider.getPool() != null) {
                throw new ConflictException("Ya pertenecés a un pool.");
            }
            if (Boolean.TRUE.equals(rider.getPoolJoinBlocked())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No podés solicitar ingreso por sanción previa.");
            }
            poolService.assertCoordinatesInsidePoolGeofence(pool, rider.getLatitude(), rider.getLongitude());
            PoolTermsAcceptance.requireAndRecordRider(pool, rider, dto.termsVersion(), dto.termsAccepted());
            return;
        }
        Business business = ctx.business();
        if (dto.businessId() != null && !dto.businessId().equals(business.getId())) {
            throw new IllegalArgumentException("business_id no coincide con el comercio autenticado.");
        }
        if (business.getPool() != null) {
            throw new ConflictException("Tu comercio ya pertenece a un pool.");
        }
        if (Boolean.TRUE.equals(business.getPoolJoinBlocked())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No podés solicitar ingreso por sanción previa.");
        }
        poolService.assertCoordinatesInsidePoolGeofence(pool, business.getLatitude(), business.getLongitude());
        PoolTermsAcceptance.requireAndRecordBusiness(pool, business, dto.termsVersion(), dto.termsAccepted());
    }

    private boolean hasCapacityFor(Pool pool, PoolJoinRequesterType type) {
        if (type == PoolJoinRequesterType.RIDER) {
            Integer max = pool.getMaxRiders();
            if (max == null) {
                return true;
            }
            return poolService.countRidersInPool(pool.getId()) < max;
        }
        Integer max = pool.getMaxBusinesses();
        if (max == null) {
            return true;
        }
        return poolService.countBusinessesInPool(pool.getId()) < max;
    }

    private void applyTermsToBusiness(Pool pool, Business business, PoolJoinRequest request) {
        if (request.getTermsVersion() != null) {
            business.setTermsVersionAccepted(request.getTermsVersion());
            business.setTermsAcceptedAt(request.getTermsAcceptedAt());
        }
        PoolTermsAcceptance.requireAndRecordBusiness(pool, business, request.getTermsVersion(), true);
    }

    private void applyTermsToRider(Pool pool, Rider rider, PoolJoinRequest request) {
        if (request.getTermsVersion() != null) {
            rider.setTermsVersionAccepted(request.getTermsVersion());
            rider.setTermsAcceptedAt(request.getTermsAcceptedAt());
        }
        PoolTermsAcceptance.requireAndRecordRider(pool, rider, request.getTermsVersion(), true);
    }

    private void assertOwnsRequest(PoolJoinRequest request, RequesterContext ctx) {
        if (ctx.type() == PoolJoinRequesterType.RIDER) {
            if (request.getRider() == null || !request.getRider().getId().equals(ctx.rider().getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            }
        } else if (request.getBusiness() == null || !request.getBusiness().getId().equals(ctx.business().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private void notifyAdminNewRequest(Pool pool, PoolJoinRequest request, RequesterContext ctx) {
        Long adminBusinessId = pool.getAdminBusinessId();
        if (adminBusinessId == null) {
            return;
        }
        Business admin = businessJpaDao.findById(adminBusinessId).orElse(null);
        if (admin == null || admin.getEmail() == null) {
            return;
        }
        String requesterName = ctx.type() == PoolJoinRequesterType.RIDER
            ? ctx.rider().getFirstName() + " " + ctx.rider().getSurname()
            : ctx.business().getName();
        emailService.sendJoinRequestAdminAlert(admin.getEmail(), pool.getName(), requesterName, ctx.type().name());
    }

    private void notifyRequesterResolved(PoolJoinRequest request, boolean approved) {
        if (request.getRequesterType() == PoolJoinRequesterType.RIDER && request.getRider() != null) {
            if (approved) {
                notificationService.notifyJoinRequestApproved(request.getRider(), request.getPool());
            } else {
                notificationService.notifyJoinRequestRejected(request.getRider(), request.getPool());
            }
        }
    }

    private PoolJoinRequestDTO toDtoAdmin(PoolJoinRequest request) {
        return toDto(request, null);
    }

    private PoolJoinRequestDTO toDto(PoolJoinRequest request, RequesterContext ctx) {
        String requesterName = null;
        Long requesterId = null;
        Double distance = null;
        if (request.getRequesterType() == PoolJoinRequesterType.RIDER && request.getRider() != null) {
            Rider r = request.getRider();
            requesterId = r.getId();
            requesterName = r.getFirstName() + " " + r.getSurname();
            distance = distanceToPool(request.getPool(), r.getLatitude(), r.getLongitude());
        } else if (request.getBusiness() != null) {
            Business b = request.getBusiness();
            requesterId = b.getId();
            requesterName = b.getName();
            distance = distanceToPool(request.getPool(), b.getLatitude(), b.getLongitude());
        }
        Pool pool = request.getPool();
        return new PoolJoinRequestDTO(
            request.getId(),
            pool.getId(),
            pool.getName(),
            request.getRequesterType().name(),
            requesterId,
            requesterName,
            request.getStatus().name(),
            request.getMessage(),
            request.getRejectionReason(),
            distance,
            request.getCreatedAt(),
            request.getResolvedAt(),
            request.getExpiresAt()
        );
    }

    private Double distanceToPool(Pool pool, Double lat, Double lon) {
        if (lat == null || lon == null) {
            return null;
        }
        Optional<double[]> center = poolService.resolveCenterCoordinates(pool);
        return center.map(c -> GeoUtils.distanceMeters(lat, lon, c[0], c[1])).orElse(null);
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
