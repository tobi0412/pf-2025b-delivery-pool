package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.dto.PoolHonorarioPatchDTO;
import ar.edu.itba.backend.dto.PoolGeoDTO;
import ar.edu.itba.backend.dto.PoolInvitationDTO;
import ar.edu.itba.backend.dto.PoolJoinDTO;
import ar.edu.itba.backend.dto.PoolMapContextDTO;
import ar.edu.itba.backend.dto.PoolMapLocalePinDTO;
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
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInvitation;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.PoolRemovalReason;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.PoolDTOMapper;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolInvitationJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class PoolService {

    private static final int INVITE_VALID_DAYS = 7;

    private record GeoAnchor(double lat, double lon) {}

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final OrderJpaDao orderJpaDao;
    private final PoolInvitationJpaDao poolInvitationJpaDao;
    private final PoolAuthorization poolAuthorization;
    private final GeoapifyGeocodeService geoapifyGeocodeService;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final RiderComplianceService complianceService;
    private final ShiftReservationService shiftReservationService;

    public PoolService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        RiderJpaDao riderJpaDao,
        OrderJpaDao orderJpaDao,
        PoolInvitationJpaDao poolInvitationJpaDao,
        PoolAuthorization poolAuthorization,
        GeoapifyGeocodeService geoapifyGeocodeService,
        EmailService emailService,
        NotificationService notificationService,
        RiderComplianceService complianceService,
        ShiftReservationService shiftReservationService
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.orderJpaDao = orderJpaDao;
        this.poolInvitationJpaDao = poolInvitationJpaDao;
        this.poolAuthorization = poolAuthorization;
        this.geoapifyGeocodeService = geoapifyGeocodeService;
        this.emailService = emailService;
        this.notificationService = notificationService;
        this.complianceService = complianceService;
        this.shiftReservationService = shiftReservationService;
    }

    public List<Pool> listPools() {
        return poolJpaDao.findAll(0, 500);
    }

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
        PoolInvitation inv = poolInvitationJpaDao.findByToken(token.trim()).orElseThrow(NotFoundException::new);
        if (inv.getConsumedAt() != null) {
            throw new IllegalArgumentException("Esta invitación ya fue usada");
        }
        if (inv.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("La invitación venció");
        }
        Pool pool = inv.getPool();
        return new PoolJoinPreviewDTO(
            pool.getId(),
            pool.getName(),
            inv.getInviteeType().name(),
            pool.getTermsVersion(),
            pool.getTermsText()
        );
    }

    /**
     * Centro efectivo del pool: persistido → comercio administrador → cualquier miembro con coords.
     * La ubicación del <em>creador</em> del pool solo coincide con la del admin si quien crea es ese comercio;
     * en dominio cooperativo la ancla debe ser el pool/administrador, no la cuenta que ejecutó el POST.
     */
    public Optional<PoolGeoDTO> getPublicGeoForPool(long poolId) {
        Pool pool;
        try {
            pool = getPool(poolId);
        } catch (NotFoundException e) {
            return Optional.empty();
        }
        if (!Boolean.TRUE.equals(pool.getActive())) {
            return Optional.empty();
        }
        return resolveGeoAnchor(pool)
            .map(a -> new PoolGeoDTO(a.lat(), a.lon(), pool.getOperationRadiusMeters()));
    }

    public Optional<double[]> resolveCenterCoordinates(Pool pool) {
        return resolveGeoAnchor(pool).map(a -> new double[] { a.lat(), a.lon() });
    }

    public long countRidersInPool(long poolId) {
        return riderJpaDao.countByPoolId(poolId);
    }

    public long countBusinessesInPool(long poolId) {
        return businessJpaDao.countByPoolId(poolId);
    }

    /**
     * Exige punto dentro del disco operativo del pool (radio desde el centro del pool).
     */
    public void assertCoordinatesInsidePoolGeofence(Pool pool, Double latitude, Double longitude) {
        if (pool == null) {
            return;
        }
        if (latitude == null || longitude == null) {
            throw new IllegalArgumentException(
                "Para operar dentro de una cooperativa necesitás una dirección ubicada en el mapa (elegila del autocompletado)."
            );
        }
        GeoAnchor anchor = resolveGeoAnchor(pool)
            .orElseThrow(() -> new IllegalArgumentException(
                "El pool no tiene centro geográfico: cargá coordenadas en el comercio administrador "
                    + "o en cualquier local del pool, o definí centro/radio del pool. Si sos admin, completá la ubicación del local en el mapa."
            ));
        Integer radius = pool.getOperationRadiusMeters();
        if (radius == null || radius <= 0) {
            return;
        }
        double meters = GeoUtils.distanceMeters(latitude, longitude, anchor.lat(), anchor.lon());
        if (meters > radius) {
            throw new IllegalArgumentException(
                "La ubicación queda fuera del radio operativo del pool (" + radius + " m desde el centro de la zona)."
            );
        }
    }

    /**
     * Si el comercio admin tiene dirección pero no coords, geocodifica (Geoapify) y persiste en {@link Business}
     * y completa centro del pool si faltaba — así las siguientes validaciones usan ese ancla.
     */
    private void persistAdminCoordsFromGeocodeIfNeeded(Pool pool) {
        if (!geoapifyGeocodeService.isConfigured()) {
            return;
        }
        Long adminId = pool.getAdminBusinessId();
        if (adminId == null) {
            return;
        }
        Business admin = businessJpaDao.findById(adminId).orElse(null);
        if (admin == null || (admin.getLatitude() != null && admin.getLongitude() != null)) {
            return;
        }
        String address = admin.getAddress();
        if (address == null || address.isBlank()) {
            return;
        }
        geoapifyGeocodeService.geocodeFirstLatLon(address).ifPresent(latLon -> {
            admin.setLatitude(latLon[0]);
            admin.setLongitude(latLon[1]);
            if (pool.getCenterLatitude() == null || pool.getCenterLongitude() == null) {
                pool.setCenterLatitude(latLon[0]);
                pool.setCenterLongitude(latLon[1]);
            }
        });
    }

    private Optional<GeoAnchor> resolveGeoAnchor(Pool pool) {
        persistAdminCoordsFromGeocodeIfNeeded(pool);
        if (pool.getCenterLatitude() != null && pool.getCenterLongitude() != null) {
            return Optional.of(new GeoAnchor(pool.getCenterLatitude(), pool.getCenterLongitude()));
        }
        Long adminId = pool.getAdminBusinessId();
        if (adminId != null) {
            Business admin = businessJpaDao.findById(adminId).orElse(null);
            if (admin != null && admin.getLatitude() != null && admin.getLongitude() != null) {
                return Optional.of(new GeoAnchor(admin.getLatitude(), admin.getLongitude()));
            }
        }
        for (Business b : businessJpaDao.findByPoolIdOrdered(pool.getId())) {
            if (b.getLatitude() != null && b.getLongitude() != null) {
                return Optional.of(new GeoAnchor(b.getLatitude(), b.getLongitude()));
            }
        }
        return Optional.empty();
    }

    public PoolRosterDTO getPoolRoster(long poolId) {
        Pool pool = getPool(poolId);
        Long adminId = pool.getAdminBusinessId();
        List<PoolRosterBusinessDTO> businesses = businessJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(b -> new PoolRosterBusinessDTO(
                b.getId(),
                b.getName() != null ? b.getName() : "",
                b.getPhone(),
                adminId != null && adminId.equals(b.getId())
            ))
            .toList();
        List<PoolRosterRiderDTO> riders = riderJpaDao.findByPoolIdOrdered(poolId).stream()
            .map(r -> new PoolRosterRiderDTO(
                r.getId(),
                riderDisplayName(r),
                r.getPhone(),
                r.getCurrentCashAmount() != null ? r.getCurrentCashAmount() : BigDecimal.ZERO,
                r.getCashLimit() != null ? r.getCashLimit() : new BigDecimal("500000"),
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
        Business admin = null;
        if (pool.getAdminBusinessId() != null) {
            admin = businessJpaDao.findById(pool.getAdminBusinessId()).orElse(null);
        }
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
        }

        return new PoolMapContextDTO(poolId, localePins, stopPins);
    }

    private static String riderDisplayName(Rider r) {
        String fn = r.getFirstName() != null ? r.getFirstName() : "";
        String sn = r.getSurname() != null ? r.getSurname() : "";
        String s = (fn + " " + sn).trim();
        return s.isEmpty() ? ("Repartidor #" + r.getId()) : s;
    }

    private String resolveDueBusinessName(Long businessId) {
        if (businessId == null) {
            return null;
        }
        return businessJpaDao.findById(businessId).map(Business::getName).orElse(null);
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
            if (adminBiz.getLatitude() == null || adminBiz.getLongitude() == null) {
                throw new IllegalArgumentException(
                    "El comercio administrador debe tener una dirección con coordenadas (elegila del mapa/autocompletado) antes de crear el pool."
                );
            }
            pool.setCenterLatitude(adminBiz.getLatitude());
            pool.setCenterLongitude(adminBiz.getLongitude());
            pool = poolJpaDao.merge(pool);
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
        PoolInvitation inv = poolInvitationJpaDao.findByToken(dto.token().trim()).orElseThrow(NotFoundException::new);
        if (inv.getInviteeType() == PoolInviteeType.RIDER) {
            throw new IllegalArgumentException("Esta invitación es para repartidores; usá la app móvil.");
        }
        if (inv.getConsumedAt() != null) {
            throw new IllegalArgumentException("Esta invitación ya fue usada");
        }
        if (inv.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("La invitación venció");
        }
        Business b = resolveBusinessForUser(sub, dto.businessId());
        if (Boolean.TRUE.equals(b.getPoolJoinBlocked())) {
            throw new IllegalArgumentException("No podés unirte a pools por una sanción previa.");
        }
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
        assertCoordinatesInsidePoolGeofence(target, b.getLatitude(), b.getLongitude());
        PoolTermsAcceptance.requireAndRecordBusiness(target, b, dto.termsVersion(), dto.termsAccepted());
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

    public Pool patchHonorarioConfig(long id, PoolHonorarioPatchDTO dto) {
        Pool pool = getPool(id);
        if (dto.hourlyRate() != null) {
            if (dto.hourlyRate().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("hourly_rate debe ser >= 0");
            }
            pool.setHourlyRate(dto.hourlyRate());
        }
        if (dto.costEqualShareRatio() != null) {
            BigDecimal alpha = dto.costEqualShareRatio();
            if (alpha.compareTo(BigDecimal.ZERO) < 0 || alpha.compareTo(BigDecimal.ONE) > 0) {
                throw new IllegalArgumentException("cost_equal_share_ratio debe estar entre 0 y 1");
            }
            pool.setCostEqualShareRatio(alpha);
        }
        return pool;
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
            riderJpaDao.syncCashLimitForPool(id, dto.cashLimitDefault());
        }
        if (dto.operationRadiusMeters() != null) {
            pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        }
        if (dto.active() != null) {
            pool.setActive(dto.active());
        }
        if (dto.hourlyRate() != null) {
            if (dto.hourlyRate().signum() < 0) {
                throw new IllegalArgumentException("hourly_rate debe ser >= 0");
            }
            pool.setHourlyRate(dto.hourlyRate());
        }
        if (dto.costEqualShareRatio() != null) {
            BigDecimal alpha = dto.costEqualShareRatio();
            if (alpha.compareTo(BigDecimal.ZERO) < 0 || alpha.compareTo(BigDecimal.ONE) > 0) {
                throw new IllegalArgumentException("cost_equal_share_ratio debe estar en [0, 1]");
            }
            pool.setCostEqualShareRatio(alpha);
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
