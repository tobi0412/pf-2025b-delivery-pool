package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolDiscoveryCardDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolJoinRequest;
import ar.edu.itba.backend.model.PoolJoinRequesterType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolJoinRequestJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class PoolDiscoveryService {

    private static final int DISCOVER_LIMIT = 200;

    private final PoolJpaDao poolJpaDao;
    private final PoolService poolService;
    private final RiderJpaDao riderJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final PoolJoinRequestJpaDao joinRequestJpaDao;

    public PoolDiscoveryService(
        PoolJpaDao poolJpaDao,
        PoolService poolService,
        RiderJpaDao riderJpaDao,
        BusinessJpaDao businessJpaDao,
        PoolJoinRequestJpaDao joinRequestJpaDao
    ) {
        this.poolJpaDao = poolJpaDao;
        this.poolService = poolService;
        this.riderJpaDao = riderJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.joinRequestJpaDao = joinRequestJpaDao;
    }

    public List<PoolDiscoveryCardDTO> discover(Authentication authentication, Double lat, Double lon, Long businessIdOpt) {
        RequesterContext ctx = resolveRequester(authentication, businessIdOpt);
        assertEligible(ctx);
        if (lat == null || lon == null) {
            throw new IllegalArgumentException("Se requieren coordenadas (lat/lon) para explorar pools cercanos.");
        }

        List<PoolDiscoveryCardDTO> cards = new ArrayList<>();
        for (Pool pool : poolJpaDao.findDiscoverable(DISCOVER_LIMIT)) {
            Optional<double[]> center = poolService.resolveCenterCoordinates(pool);
            if (center.isEmpty()) {
                continue;
            }
            Integer radius = pool.getOperationRadiusMeters();
            if (radius == null || radius <= 0) {
                continue;
            }
            double distance = GeoUtils.distanceMeters(lat, lon, center.get()[0], center.get()[1]);
            if (distance > radius) {
                continue;
            }
            cards.add(toCard(pool, distance, ctx));
        }
        cards.sort(Comparator.comparing(PoolDiscoveryCardDTO::distanceMeters));
        return cards;
    }

    public List<PoolDiscoveryCardDTO> discoverForMe(Authentication authentication, Long businessIdOpt) {
        RequesterContext ctx = resolveRequester(authentication, businessIdOpt);
        assertEligible(ctx);
        double[] coords = ctx.coords();
        if (coords == null) {
            throw new IllegalArgumentException(
                ctx.type() == PoolJoinRequesterType.RIDER
                    ? "Activá la ubicación o actualizá tu posición para ver pools cercanos."
                    : "El comercio necesita una dirección geocodificada para explorar pools."
            );
        }
        return discover(authentication, coords[0], coords[1], businessIdOpt);
    }

    private PoolDiscoveryCardDTO toCard(Pool pool, double distance, RequesterContext ctx) {
        long riderCount = poolService.countRidersInPool(pool.getId());
        long businessCount = poolService.countBusinessesInPool(pool.getId());
        Integer maxRiders = pool.getMaxRiders();
        Integer maxBusinesses = pool.getMaxBusinesses();
        Integer ridersOpen = maxRiders != null ? Math.max(0, maxRiders - (int) riderCount) : null;
        Integer businessesOpen = maxBusinesses != null ? Math.max(0, maxBusinesses - (int) businessCount) : null;
        boolean hasCapacity = ctx.type() == PoolJoinRequesterType.RIDER
            ? maxRiders == null || riderCount < maxRiders
            : maxBusinesses == null || businessCount < maxBusinesses;

        PoolDiscoveryCardDTO.MyRequestSummary myRequest = null;
        Optional<PoolJoinRequest> active = ctx.type() == PoolJoinRequesterType.RIDER
            ? joinRequestJpaDao.findActiveForRider(pool.getId(), ctx.rider().getId())
            : joinRequestJpaDao.findActiveForBusiness(pool.getId(), ctx.business().getId());
        if (active.isPresent()) {
            PoolJoinRequest req = active.get();
            myRequest = new PoolDiscoveryCardDTO.MyRequestSummary(
                req.getId(),
                req.getStatus().name(),
                req.getCreatedAt()
            );
        }

        return new PoolDiscoveryCardDTO(
            pool.getId(),
            pool.getName(),
            distance,
            pool.getOperationRadiusMeters(),
            pool.getHourlyRate(),
            new PoolDiscoveryCardDTO.MemberCounts(riderCount, businessCount),
            new PoolDiscoveryCardDTO.Capacity(maxRiders, maxBusinesses, ridersOpen, businessesOpen),
            pool.getOpenForRequests(),
            hasCapacity,
            myRequest
        );
    }

    private void assertEligible(RequesterContext ctx) {
        if (ctx.type() == PoolJoinRequesterType.RIDER) {
            Rider rider = ctx.rider();
            if (rider.getPool() != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya pertenecés a un pool.");
            }
            if (Boolean.TRUE.equals(rider.getPoolJoinBlocked())) {
                throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No podés solicitar ingreso a pools por una sanción previa."
                );
            }
            return;
        }
        Business business = ctx.business();
        if (business.getPool() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tu comercio ya pertenece a un pool.");
        }
        if (Boolean.TRUE.equals(business.getPoolJoinBlocked())) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "No podés solicitar ingreso a pools por una sanción previa."
            );
        }
        if (business.getId() != null) {
            for (Pool pool : poolJpaDao.findAll(0, 500)) {
                if (business.getId().equals(pool.getAdminBusinessId())) {
                    throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Sos administrador de otro pool; no podés unirte como comercio."
                    );
                }
            }
        }
    }

    RequesterContext resolveRequester(Authentication authentication, Long businessIdOpt) {
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Optional<Rider> riderOpt = riderJpaDao.findByAuthUserId(sub);
        if (riderOpt.isPresent()) {
            return new RequesterContext(PoolJoinRequesterType.RIDER, riderOpt.get(), null);
        }
        Business business = resolveBusinessForUser(sub, businessIdOpt);
        return new RequesterContext(PoolJoinRequesterType.BUSINESS, null, business);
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
            throw new IllegalArgumentException("Tenés varios comercios: indicá business_id.");
        }
        return list.get(0);
    }

    record RequesterContext(
        PoolJoinRequesterType type,
        Rider rider,
        Business business
    ) {
        double[] coords() {
            if (type == PoolJoinRequesterType.RIDER && rider != null) {
                if (rider.getLatitude() != null && rider.getLongitude() != null) {
                    return new double[] { rider.getLatitude(), rider.getLongitude() };
                }
                return null;
            }
            if (business != null && business.getLatitude() != null && business.getLongitude() != null) {
                return new double[] { business.getLatitude(), business.getLongitude() };
            }
            return null;
        }
    }
}
