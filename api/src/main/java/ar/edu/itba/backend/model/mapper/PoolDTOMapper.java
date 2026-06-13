package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.PoolDTO;
import ar.edu.itba.backend.model.Pool;

public final class PoolDTOMapper {

    private PoolDTOMapper() {
    }

    public static PoolDTO map(Pool pool) {
        return new PoolDTO(
            pool.getId(),
            pool.getName(),
            pool.getAdminAuthUserId(),
            pool.getCashLimitDefault(),
            pool.getOperationRadiusMeters(),
            pool.getCenterLatitude(),
            pool.getCenterLongitude(),
            pool.getActive(),
            pool.getHourlyRate(),
            pool.getCostEqualShareRatio(),
            pool.getSettlementGraceHours(),
            pool.getOpenForRequests(),
            pool.getMaxRiders(),
            pool.getMaxBusinesses()
        );
    }
}
