package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.model.Rider;

public class RiderDTOMapper {

    public static RiderDTO map(Rider rider){
        return new RiderDTO(
            rider.getId(),
            rider.getFirstName(),
            rider.getSurname(),
            rider.getEmail(),
            rider.getPhone(),
            rider.getIdentification(),
            rider.getType(),
            rider.getLicensePlate(),
            rider.getAvailable(),
            rider.getActive(),
            rider.getLatitude(),
            rider.getLongitude()
        );
    }
}
