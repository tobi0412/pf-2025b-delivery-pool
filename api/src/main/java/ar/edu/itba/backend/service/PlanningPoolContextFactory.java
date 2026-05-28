package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.planning.PlanningPoolContext;
import org.springframework.stereotype.Component;

@Component
public class PlanningPoolContextFactory {

    private final PoolService poolService;

    public PlanningPoolContextFactory(PoolService poolService) {
        this.poolService = poolService;
    }

    public PlanningPoolContext forPool(long poolId) {
        Pool pool = poolService.getPool(poolId);
        return new PlanningPoolContext(
            poolId,
            pool.getCenterLatitude(),
            pool.getCenterLongitude(),
            pool.getOperationRadiusMeters()
        );
    }
}
