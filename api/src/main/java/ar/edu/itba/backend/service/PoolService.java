package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolRiderPayPatchDTO;
import ar.edu.itba.backend.dto.PoolGeoDTO;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.dto.PoolJoinDTO;
import ar.edu.itba.backend.dto.PoolMapContextDTO;
import ar.edu.itba.backend.dto.PoolMapLocalePinDTO;
import ar.edu.itba.backend.dto.PoolMapRiderOrderDTO;
import ar.edu.itba.backend.dto.PoolMapRiderRouteDTO;
import ar.edu.itba.backend.dto.PoolMapStopPinDTO;
import ar.edu.itba.backend.dto.PoolPayoutBusinessLineDTO;
import ar.edu.itba.backend.dto.PoolRosterBusinessDTO;
import ar.edu.itba.backend.dto.PoolRosterDTO;
import ar.edu.itba.backend.dto.PoolJoinPreviewDTO;
import ar.edu.itba.backend.dto.PoolTermsDTO;
import ar.edu.itba.backend.dto.PoolPayoutInfoDTO;
import ar.edu.itba.backend.dto.PoolPayoutRiderLineDTO;
import ar.edu.itba.backend.dto.PoolRosterRiderDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.util.CashDefaults;
import ar.edu.itba.backend.util.DisplayNames;
import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInvitation;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.PoolRemovalReason;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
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

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class PoolService {

    private static final int INVITE_VALID_DAYS = 7;

    private final PoolJpaDao poolJpaDao;
    private final AdminProfileJpaDao adminProfileJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PoolInvitationJpaDao poolInvitationJpaDao;
    private final PoolAuthorization poolAuthorization;
    private final PoolGeoService poolGeoService;
    private final PoolRiderPayConfigValidator honorarioConfigValidator;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final RiderComplianceService complianceService;
    private final ShiftReservationService shiftReservationService;
    private final PoolInvitationService poolInvitationService;

    public PoolService(
        PoolJpaDao poolJpaDao,
        AdminProfileJpaDao adminProfileJpaDao,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        OrderJpaDao orderJpaDao,
        PoolInvitationJpaDao poolInvitationJpaDao,
        PoolAuthorization poolAuthorization,
        PoolGeoService poolGeoService,
        PoolRiderPayConfigValidator honorarioConfigValidator,
        EmailService emailService,
        NotificationService notificationService,
        RiderComplianceService complianceService,
        ShiftReservationService shiftReservationService,
        PoolInvitationService poolInvitationService
    ) {
        this.poolJpaDao = poolJpaDao;
        this.adminProfileJpaDao = adminProfileJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.poolInvitationJpaDao = poolInvitationJpaDao;
        this.poolAuthorization = poolAuthorization;
        this.poolGeoService = poolGeoService;
        this.honorarioConfigValidator = honorarioConfigValidator;
        this.emailService = emailService;
        this.notificationService = notificationService;
        this.complianceService = complianceService;
        this.shiftReservationService = shiftReservationService;
        this.poolInvitationService = poolInvitationService;
    }

    @Transactional(readOnly = true)
    public List<Pool> listPools(Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
            return poolJpaDao.findByAdminAuthUserId(sub, 500);
        }
        return poolJpaDao.findAll(0, 500);
    }

    @Transactional(readOnly = true)
    public Pool getPool(long id) {
        return poolJpaDao.findById(id).orElseThrow(NotFoundException::new);
    }

    @Transactional(readOnly = true)
    public PoolTermsDTO getTerms(long id) {
        Pool pool = getPool(id);
        return new PoolTermsDTO(pool.getId(), pool.getTermsVersion(), pool.getTermsText());
    }

    @Transactional(readOnly = true)
    public PoolJoinPreviewDTO joinPreview(String token) {
        return poolInvitationService.preview(token);
    }

    @Transactional(readOnly = true)
    public Optional<PoolGeoDTO> getPublicGeoForPool(long poolId) {
        return poolGeoService.getPublicGeoForPool(poolId);
    }

    @Transactional(readOnly = true)
    public Optional<double[]> resolveCenterCoordinates(Pool pool) {
        return poolGeoService.resolveCenterCoordinates(pool);
    }

    @Transactional(readOnly = true)
    public long countRidersInPool(long poolId) {
        return riderJpaDao.countByPoolId(poolId);
    }

    @Transactional(readOnly = true)
    public long countBusinessesInPool(long poolId) {
        return businessJpaDao.countByPoolId(poolId);
    }

    public void assertCoordinatesInsidePoolGeofence(Pool pool, Double latitude, Double longitude) {
        poolGeoService.assertCoordinatesInsidePoolGeofence(pool, latitude, longitude);
    }

    public PoolRosterDTO getPoolRoster(long poolId) {
        Pool pool = getPool(poolId);
        List<PoolRosterBusinessDTO> businesses = businessJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(b -> new PoolRosterBusinessDTO(
                b.getId(),
                b.getName() != null ? b.getName() : "",
                b.getPhone(),
                false
            ))
            .toList();
        List<PoolRosterRiderDTO> riders = riderJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(r -> new PoolRosterRiderDTO(
                r.getId(),
                riderDisplayName(r),
                r.getPhone(),
                r.getCurrentCashAmount() != null ? r.getCurrentCashAmount() : BigDecimal.ZERO,
                CashDefaults.effectiveRiderCashLimit(r.getCashLimit()),
                Boolean.TRUE.equals(r.getCashSettlementBlocked()),
                RiderCashBalanceHelper.isSettlementRequired(r),
                r.getSettlementDueBusinessId(),
                resolveDueBusinessName(r.getSettlementDueBusinessId()),
                r.getSettlementDueDeadlineAt()
            ))
            .toList();
        return new PoolRosterDTO(PoolDTOMapper.map(pool), businesses, riders);
    }

    public PoolPayoutInfoDTO getPayoutInfo(long poolId, Authentication authentication) {
        if (!poolAuthorization.canViewPoolPayoutInfo(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Pool pool = getPool(poolId);
        AdminProfile admin = adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId()).orElse(null);
        String adminCbu = admin != null ? admin.getPayoutCbu() : null;
        String adminAlias = admin != null ? admin.getPayoutAlias() : null;

        String myCbu = null;
        String myAlias = null;
        List<PoolPayoutRiderLineDTO> riderLines = List.of();
        List<PoolPayoutBusinessLineDTO> businessLines = List.of();

        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isPresent()) {
            var riderOpt = riderJpaDao.findByAuthUserId(sub.get());
            if (riderOpt.isPresent() && riderOpt.get().getPool() != null
                && riderOpt.get().getPool().getId().equals(poolId)) {
                Rider rider = riderOpt.get();
                myCbu = rider.getPayoutCbu();
                myAlias = rider.getPayoutAlias();
            } else {
                for (Business b : businessJpaDao.findByAuthUserId(sub.get())) {
                    if (b.getPool() != null && b.getPool().getId().equals(poolId)) {
                        myCbu = b.getPayoutCbu();
                        myAlias = b.getPayoutAlias();
                        break;
                    }
                }
            }
        }

        if (poolAuthorization.isPoolAdmin(authentication, poolId)) {
            riderLines = riderJpaDao.findByPoolIdOrdered(poolId).stream()
                .map(r -> new PoolPayoutRiderLineDTO(
                    r.getId(),
                    riderDisplayName(r),
                    r.getPhone(),
                    r.getPayoutCbu(),
                    r.getPayoutAlias()
                ))
                .toList();
            businessLines = businessJpaDao.findByPoolIdOrdered(poolId).stream()
                .map(b -> new PoolPayoutBusinessLineDTO(
                    b.getId(),
                    b.getName(),
                    b.getPayoutCbu(),
                    b.getPayoutAlias()
                ))
                .toList();
        }

        return new PoolPayoutInfoDTO(poolId, adminCbu, adminAlias, myCbu, myAlias, riderLines, businessLines);
    }

    /**
     * Pins anónimos para el mapa del pool: locales (L*) y paradas activas (P*) sin datos sensibles.
     */
    public PoolMapContextDTO getPoolMapContext(long poolId, Authentication authentication) {
        if (!poolAuthorization.canViewPoolRoster(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        getPool(poolId);

        Set<Long> viewerBusinessIds = new HashSet<>();
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        if (sub.isPresent()) {
            viewerBusinessIds.addAll(businessJpaDao.findIdsByAuthUserId(sub.get()));
        }

        List<PoolMapLocalePinDTO> localePins = new ArrayList<>();
        int localeSeq = 1;
        for (Business b : businessJpaDao.findByPoolIdOrdered(poolId)) {
            if (b.getLatitude() == null || b.getLongitude() == null) {
                continue;
            }
            boolean own = viewerBusinessIds.contains(b.getId());
            localePins.add(
                new PoolMapLocalePinDTO(
                    "L" + localeSeq++,
                    b.getLatitude(),
                    b.getLongitude(),
                    own
                )
            );
        }

        List<PoolMapStopPinDTO> stopPins = new ArrayList<>();
        int stopSeq = 1;
        Map<Long, List<Order>> ordersByRider = new HashMap<>();
        for (Order o : orderJpaDao.findActiveByPoolId(poolId, 200)) {
            Business b = o.getBusiness();
            if (b == null) {
                continue;
            }
            boolean own = viewerBusinessIds.contains(b.getId());
            OrderStatus st = o.getStatus();

            if ((st == OrderStatus.PENDING || st == OrderStatus.READY)
                && b.getLatitude() != null
                && b.getLongitude() != null) {
                stopPins.add(
                    new PoolMapStopPinDTO(
                        "P" + stopSeq++,
                        b.getLatitude(),
                        b.getLongitude(),
                        "pickup",
                        own,
                        st.name()
                    )
                );
            }

            if (o.getDestinationLatitude() != null && o.getDestinationLongitude() != null) {
                stopPins.add(
                    new PoolMapStopPinDTO(
                        "P" + stopSeq++,
                        o.getDestinationLatitude(),
                        o.getDestinationLongitude(),
                        "delivery",
                        own,
                        st.name()
                    )
                );
            }

            if ((st == OrderStatus.ASSIGNED || st == OrderStatus.IN_TRAVEL)
                && o.getRider() != null
                && b.getLatitude() != null
                && b.getLongitude() != null
                && o.getDestinationLatitude() != null
                && o.getDestinationLongitude() != null) {
                ordersByRider
                    .computeIfAbsent(o.getRider().getId(), k -> new ArrayList<>())
                    .add(o);
            }
        }

        List<PoolMapRiderRouteDTO> riderRoutes = new ArrayList<>();
        for (Map.Entry<Long, List<Order>> entry : ordersByRider.entrySet()) {
            Rider rider = entry.getValue().getFirst().getRider();
            if (rider == null || rider.getLatitude() == null || rider.getLongitude() == null) {
                continue;
            }
            List<PoolMapRiderOrderDTO> routeOrders = new ArrayList<>();
            for (Order o : entry.getValue()) {
                Business b = o.getBusiness();
                if (b == null) {
                    continue;
                }
                routeOrders.add(
                    new PoolMapRiderOrderDTO(
                        o.getId(),
                        o.getStatus().name(),
                        b.getId(),
                        b.getLatitude(),
                        b.getLongitude(),
                        o.getDestinationLatitude(),
                        o.getDestinationLongitude(),
                        viewerBusinessIds.contains(b.getId())
                    )
                );
            }
            if (routeOrders.isEmpty()) {
                continue;
            }
            riderRoutes.add(
                new PoolMapRiderRouteDTO(
                    rider.getId(),
                    rider.getLatitude(),
                    rider.getLongitude(),
                    routeOrders
                )
            );
        }

        return new PoolMapContextDTO(poolId, localePins, stopPins, riderRoutes);
    }

    private static String riderDisplayName(Rider r) {
        return DisplayNames.rider(r);
    }

    private String resolveDueBusinessName(Long businessId) {
        if (businessId == null) {
            return null;
        }
        return businessJpaDao.findById(businessId).map(Business::getName).orElse(null);
    }

    public Pool createPool(PoolCreateDTO dto, Authentication authentication) {
        validateCreatePool(dto, authentication);
        String adminSub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Pool pool = new Pool();
        pool.setName(dto.name());
        pool.setAdminAuthUserId(adminSub);
        pool.setCashLimitDefault(dto.cashLimitDefault());
        pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        pool.setCenterLatitude(dto.centerLatitude());
        pool.setCenterLongitude(dto.centerLongitude());
        pool.setActive(dto.active() != null ? dto.active() : true);
        return poolJpaDao.create(pool);
    }

    private void validateCreatePool(PoolCreateDTO dto, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
            || !AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            throw new NotFoundException();
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        adminProfileJpaDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (dto.centerLatitude() == null || dto.centerLongitude() == null) {
            throw new IllegalArgumentException("center_latitude y center_longitude son obligatorios al crear un pool");
        }
    }

    public PoolInvitationDTO createInvitation(
        long poolId,
        PoolInviteeType inviteeType,
        String recipientEmail,
        Authentication authentication
    ) {
        if (!poolAuthorization.canManagePoolMembership(authentication, poolId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Pool pool = getPool(poolId);
        PoolInviteeType type = inviteeType != null ? inviteeType : PoolInviteeType.BUSINESS;
        PoolInvitation inv = new PoolInvitation();
        inv.setToken(UUID.randomUUID().toString().replace("-", ""));
        inv.setPool(pool);
        inv.setExpiresAt(LocalDateTime.now().plusDays(INVITE_VALID_DAYS));
        inv.setInviteeType(type);
        poolInvitationJpaDao.save(inv);
        notificationService.notifyPoolInvitationCreated(pool, inv.getToken(), type);
        if (recipientEmail != null && !recipientEmail.isBlank()) {
            emailService.sendPoolInvitation(recipientEmail, pool, inv.getToken(), type);
        }
        return new PoolInvitationDTO(
            inv.getToken(),
            pool.getId(),
            inv.getExpiresAt(),
            inv.getInviteeType().name()
        );
    }

    public void joinPool(PoolJoinDTO dto, Authentication authentication) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow();
        PoolInvitation inv = poolInvitationService.loadValidForBusinessJoin(dto.token());
        Business b = resolveBusinessForUser(sub, dto.businessId());
        if (Boolean.TRUE.equals(b.getPoolJoinBlocked())) {
            throw new IllegalArgumentException("No podés unirte a pools por una sanción previa.");
        }
        Pool target = inv.getPool();
        Pool current = b.getPool();
        if (current != null && current.getId().equals(target.getId())) {
            throw new IllegalArgumentException("Tu comercio ya está en este pool");
        }
        assertCoordinatesInsidePoolGeofence(target, b.getLatitude(), b.getLongitude());
        PoolTermsAcceptance.requireAndRecordBusiness(target, b, dto.termsVersion(), dto.termsAccepted());
        b.setPool(target);
        poolInvitationService.consume(inv);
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

    public Pool patchRiderPayConfig(long id, PoolRiderPayPatchDTO dto) {
        Pool pool = getPool(id);
        if (dto.hourlyRate() != null) {
            honorarioConfigValidator.applyHourlyRate(pool, dto.hourlyRate());
        }
        if (dto.costEqualShareRatio() != null) {
            honorarioConfigValidator.applyCostEqualShareRatio(pool, dto.costEqualShareRatio());
        }
        return pool;
    }

    public Pool updatePool(long id, PoolCreateDTO dto) {
        Pool pool = getPool(id);
        if (dto.name() != null) {
            pool.setName(dto.name());
        }
        if (dto.cashLimitDefault() != null) {
            pool.setCashLimitDefault(dto.cashLimitDefault());
            riderJpaDao.syncCashLimitForPool(id, dto.cashLimitDefault());
        }
        if (dto.centerLatitude() != null) {
            pool.setCenterLatitude(dto.centerLatitude());
        }
        if (dto.centerLongitude() != null) {
            pool.setCenterLongitude(dto.centerLongitude());
        }
        if (dto.operationRadiusMeters() != null) {
            pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        }
        if (dto.active() != null) {
            pool.setActive(dto.active());
        }
        if (dto.hourlyRate() != null) {
            honorarioConfigValidator.applyHourlyRate(pool, dto.hourlyRate());
        }
        if (dto.costEqualShareRatio() != null) {
            honorarioConfigValidator.applyCostEqualShareRatio(pool, dto.costEqualShareRatio());
        }
        if (dto.settlementGraceHours() != null) {
            if (dto.settlementGraceHours() < 1) {
                throw new IllegalArgumentException("settlement_grace_hours debe ser >= 1");
            }
            pool.setSettlementGraceHours(dto.settlementGraceHours());
        }
        if (dto.openForRequests() != null) {
            pool.setOpenForRequests(dto.openForRequests());
        }
        if (dto.maxRiders() != null) {
            if (dto.maxRiders() < 1) {
                throw new IllegalArgumentException("max_riders debe ser >= 1");
            }
            pool.setMaxRiders(dto.maxRiders());
        }
        if (dto.maxBusinesses() != null) {
            if (dto.maxBusinesses() < 1) {
                throw new IllegalArgumentException("max_businesses debe ser >= 1");
            }
            pool.setMaxBusinesses(dto.maxBusinesses());
        }
        return pool;
    }

    public void addBusinessToPool(long poolId, long businessId) {
        Pool pool = getPool(poolId);
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        assertCoordinatesInsidePoolGeofence(pool, business.getLatitude(), business.getLongitude());
        business.setPool(pool);
    }

    public void removeBusinessFromPool(long poolId, long businessId) {
        removeBusinessFromPool(poolId, businessId, PoolRemovalReason.OPERATIONAL);
    }

    public void removeBusinessFromPool(long poolId, long businessId, PoolRemovalReason reason) {
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El negocio no pertenece a este pool");
        }
        Pool pool = business.getPool();
        business.setPool(null);
        if (reason == PoolRemovalReason.FRAUD) {
            applyJoinBlockToBusiness(business, pool);
        }
    }

    public void addRiderToPool(long poolId, long riderId) {
        Pool pool = getPool(poolId);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        rider.setPool(pool);
        if (pool.getCashLimitDefault() != null) {
            rider.setCashLimit(pool.getCashLimitDefault());
        }
    }

    public void removeRiderFromPool(long poolId, long riderId) {
        removeRiderFromPool(poolId, riderId, PoolRemovalReason.OPERATIONAL);
    }

    public void removeRiderFromPool(long poolId, long riderId, PoolRemovalReason reason) {
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El rider no pertenece a este pool");
        }
        Pool pool = rider.getPool();
        shiftReservationService.cancelAllForRider(rider.getId());
        rider.setPool(null);
        if (reason == PoolRemovalReason.FRAUD) {
            applyJoinBlockToRider(rider, pool);
            complianceService.recordPoolRemovalFraud(rider, pool);
        }
    }

    private void applyJoinBlockToRider(Rider rider, Pool pool) {
        rider.setPoolJoinBlocked(true);
        rider.setPoolJoinBlockedReason("FRAUD_REMOVAL");
        rider.setPoolJoinBlockedAt(LocalDateTime.now());
        rider.setPoolJoinBlockedPoolId(pool.getId());
    }

    private void applyJoinBlockToBusiness(Business business, Pool pool) {
        business.setPoolJoinBlocked(true);
        business.setPoolJoinBlockedReason("FRAUD_REMOVAL");
        business.setPoolJoinBlockedAt(LocalDateTime.now());
        business.setPoolJoinBlockedPoolId(pool.getId());
    }

    public void setRiderCashSettlementBlocked(long poolId, long riderId, boolean blocked, String reason) {
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El rider no pertenece a este pool");
        }
        rider.setCashSettlementBlocked(blocked);
        if (blocked && rider.getPool() != null) {
            complianceService.recordCashSettlementManualBlock(rider, rider.getPool(), reason);
        }
    }
}
