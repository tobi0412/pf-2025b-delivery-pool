package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.model.Business;

public class BusinessDTOMapper {

    public static BusinessDTO map(Business business) {
        Long poolId = business.getPool() != null ? business.getPool().getId() : null;
        return new BusinessDTO(
            business.getId(),
            business.getName(),
            business.getAddress(),
            business.getEmail(),
            business.getPhone(),
            business.getActive() != null ? business.getActive() : true,
            poolId
        );
    }
}
