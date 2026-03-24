package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.model.Business;

public class BusinessDTOMapper {

    public static BusinessDTO map(Business business){
        return new BusinessDTO(business.getId(), business.getName(), business.getAddress());
    }
}
