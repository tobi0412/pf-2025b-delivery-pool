package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.model.Business;

public class BusinessDTOMapper {

    public static BusinessDTO map(Business business) {
        Long poolId = business.getPool() != null ? business.getPool().getId() : null;
        var pool = business.getPool();
        Double poolCenterLatitude = pool != null ? pool.getCenterLatitude() : null;
        Double poolCenterLongitude = pool != null ? pool.getCenterLongitude() : null;
        Integer poolOperationRadiusMeters = pool != null ? pool.getOperationRadiusMeters() : null;
        return new BusinessDTO(
            business.getId(),
            business.getName(),
            business.getAddress(),
            business.getEmail(),
            business.getPhone(),
            business.getActive() != null ? business.getActive() : true,
            poolId,
            business.getLatitude(),
            business.getLongitude(),
            poolCenterLatitude,
            poolCenterLongitude,
            poolOperationRadiusMeters,
            business.getPayoutCbu(),
            business.getPayoutAlias()
        );
    }
}
