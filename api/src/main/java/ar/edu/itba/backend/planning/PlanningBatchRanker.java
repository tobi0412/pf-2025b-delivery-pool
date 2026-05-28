package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Pre-selección de batch §4–§5: score compuesto, cuotas anti-hambre y diversidad por comercio.
 */
@Component
public class PlanningBatchRanker {

    public List<PlanningShipmentSnapshot> buildAssignmentBatch(
        List<PlanningShipmentSnapshot> pendingOldestFirst,
        List<PlanningAgentSnapshot> agents,
        PlanningPoliciesSnapshot policies,
        LocalDateTime now,
        int maxBatchSize,
        int fairnessReservedSlots
    ) {
        if (pendingOldestFirst.isEmpty() || agents.isEmpty()) {
            return List.of();
        }

        int fetchCap = Math.min(
            pendingOldestFirst.size(),
            Math.max(0, maxBatchSize) + Math.max(0, fairnessReservedSlots) + Math.max(0, policies.plannerPrefetchExtra())
        );
        List<PlanningShipmentSnapshot> pool = pendingOldestFirst.stream().limit(fetchCap).toList();

        double maxAmt = 1.0;
        for (PlanningShipmentSnapshot s : pool) {
            BigDecimal a = s.amount();
            if (a != null && a.doubleValue() > maxAmt) {
                maxAmt = a.doubleValue();
            }
        }

        record Ranked(PlanningShipmentSnapshot s, double rankKey) {}

        List<Ranked> ranked = new ArrayList<>();
        for (PlanningShipmentSnapshot s : pool) {
            if (tooEarlyForReadyWindow(policies, s, now)) {
                continue;
            }
            double ageMin = Math.max(0.0, Duration.between(s.creationDate(), now).toMinutes());
            double starvationBoost = 0;
            if (ageMin > policies.starvationMinutes()) {
                double over = ageMin - policies.starvationMinutes();
                starvationBoost = policies.starvationBoostLambda() * over * over;
            }
            double slaTerm = slaUrgencyTerm(s, now, policies.weightSla());
            double minDist = minHaversineToFreshAgents(s.pickupLatitude(), s.pickupLongitude(), agents);
            double amtNorm = (s.amount() != null ? s.amount().doubleValue() : 0) / maxAmt;
            double rankKey =
                policies.weightProximity() * minDist
                    - policies.weightWait() * ageMin
                    - starvationBoost
                    - slaTerm
                    + policies.weightSize() * amtNorm;

            ranked.add(new Ranked(s, rankKey));
        }

        ranked.sort(Comparator.comparingDouble(Ranked::rankKey));

        Set<Long> batchIds = new LinkedHashSet<>();
        int reserved = Math.min(fairnessReservedSlots, pool.size());
        for (int i = 0; i < reserved; i++) {
            batchIds.add(pool.get(i).orderId());
        }

        Map<Long, Integer> perBusiness = new HashMap<>();
        int maxPerBiz = policies.maxOrdersPerBusinessInBatch();

        for (Ranked r : ranked) {
            if (batchIds.size() >= maxBatchSize) {
                break;
            }
            long bid = r.s.businessId();
            if (maxPerBiz > 0 && perBusiness.getOrDefault(bid, 0) >= maxPerBiz) {
                continue;
            }
            if (batchIds.add(r.s.orderId())) {
                perBusiness.merge(bid, 1, Integer::sum);
            }
        }

        return ranked.stream()
            .filter(x -> batchIds.contains(x.s.orderId()))
            .sorted(Comparator.comparingDouble(Ranked::rankKey))
            .map(Ranked::s)
            .toList();
    }

    /** Menor rankKey = más urgente: retraso positivo resta; tiempo hasta ready suma (menos prioritario). */
    static double slaUrgencyTerm(PlanningShipmentSnapshot s, LocalDateTime now, double weightSla) {
        if (weightSla <= 0 || s.estimatedReadyTime() == null) {
            return 0;
        }
        double minutesToReady = Duration.between(now, s.estimatedReadyTime()).toMinutes();
        if (minutesToReady < 0) {
            return weightSla * (-minutesToReady);
        }
        return -weightSla * minutesToReady * 0.25;
    }

    static boolean tooEarlyForReadyWindow(PlanningPoliciesSnapshot policies, PlanningShipmentSnapshot s, LocalDateTime now) {
        if (!policies.assignRequireReadyWindow() || s.estimatedReadyTime() == null) {
            return false;
        }
        LocalDateTime earliest = s.estimatedReadyTime().minusMinutes(policies.assignReadyWindowMinutesBefore());
        return now.isBefore(earliest);
    }

    private static double minHaversineToFreshAgents(double plat, double plon, List<PlanningAgentSnapshot> agents) {
        double best = Double.POSITIVE_INFINITY;
        for (PlanningAgentSnapshot a : agents) {
            best = Math.min(best, GeoUtils.distanceMeters(a.latitude(), a.longitude(), plat, plon));
        }
        return best;
    }
}
