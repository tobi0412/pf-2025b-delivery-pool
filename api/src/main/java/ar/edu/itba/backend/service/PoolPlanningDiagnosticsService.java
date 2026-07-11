package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolPlanningDiagnosticsDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.planning.RiderPlanningCoordinates;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class PoolPlanningDiagnosticsService {

    private final OrderJpaDao orderDao;
    private final RiderJpaDao riderDao;
    private final RiderAssignmentEligibilityService riderEligibilityService;
    private final PlanningProperties planningProperties;

    public PoolPlanningDiagnosticsService(
        OrderJpaDao orderDao,
        RiderJpaDao riderDao,
        RiderAssignmentEligibilityService riderEligibilityService,
        PlanningProperties planningProperties
    ) {
        this.orderDao = orderDao;
        this.riderDao = riderDao;
        this.riderEligibilityService = riderEligibilityService;
        this.planningProperties = planningProperties;
    }

    public PoolPlanningDiagnosticsDTO diagnose(long poolId) {
        LocalDateTime now = LocalDateTime.now();
        long readyOrders = orderDao.countReadyByPoolId(poolId);
        List<Rider> inPool = riderDao.findByPoolIdOrdered(poolId);
        List<Rider> onShift = riderEligibilityService.findEligibleForAssignment(poolId, now);
        List<Rider> eligible = onShift;

        int ridersPlannable = 0;
        for (Rider rider : eligible) {
            if (Boolean.TRUE.equals(rider.getCashSettlementBlocked())) {
                continue;
            }
            if (RiderPlanningCoordinates.resolvePlanningLatLon(
                rider,
                planningProperties.getRiderLocationMaxStaleSeconds(),
                planningProperties.isTrustLegacyRiderCoordinatesWithoutTimestamp()
            ).isEmpty()) {
                continue;
            }
            ridersPlannable++;
        }

        List<String> hints = new ArrayList<>();
        if (!planningProperties.isAutoAssignEnabled()) {
            hints.add("La asignación automática está desactivada en el servidor.");
        }
        if (readyOrders == 0) {
            hints.add("No hay pedidos en estado listo para asignar.");
        }
        if (inPool.isEmpty()) {
            hints.add("No hay repartidores en el pool. Invitá riders desde el panel del pool.");
        } else if (onShift.isEmpty()) {
            hints.add("Ningún repartidor hizo check-in del turno actual. Pediles que inicien turno en la app mobile.");
        } else if (ridersPlannable == 0) {
            hints.add("Los repartidores en turno no tienen ubicación GPS reciente. Pediles que abran la app con GPS activo.");
        }

        long blockedCash = eligible.stream()
            .filter(r -> Boolean.TRUE.equals(r.getCashSettlementBlocked()))
            .count();
        if (blockedCash > 0 && ridersPlannable == 0 && !eligible.isEmpty()) {
            hints.add("Los repartidores en turno tienen rendición de efectivo bloqueada.");
        }

        boolean canAssign = planningProperties.isAutoAssignEnabled()
            && readyOrders > 0
            && ridersPlannable > 0;

        if (readyOrders > 0 && canAssign) {
            hints.add("El sistema puede asignar automáticamente. Si sigue listo, confirmá GPS del rider y que el turno esté activo.");
        }

        return new PoolPlanningDiagnosticsDTO(
            poolId,
            readyOrders,
            inPool.size(),
            onShift.size(),
            eligible.size(),
            ridersPlannable,
            canAssign,
            List.copyOf(hints)
        );
    }
}
