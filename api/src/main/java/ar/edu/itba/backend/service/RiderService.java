package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.util.List;

@Service
@Transactional
public class RiderService {

    private final RiderJpaDao riderDao;

    @Autowired
    public RiderService(RiderJpaDao riderDao){
        this.riderDao = riderDao;
    }

    public List<Rider> getAll(){
        return riderDao.getAll(0, 100); //TODO -> pag
    }

    public List<Rider> getAvailableRiders(){
        return riderDao.getAvailableRiders(0, 100); //TODO -> pag
    }

    public Rider getById(long id){
        return riderDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public Rider create(RiderCreateDTO riderDTO){
        var rider = new Rider(
            null,
            riderDTO.firstName(),
            riderDTO.surname(),
            riderDTO.email(),
            riderDTO.phone(),
            riderDTO.identification(),
            riderDTO.type(),
            riderDTO.licensePlate(),
            riderDTO.available() != null ? riderDTO.available() : true,
            riderDTO.active() != null ? riderDTO.active() : true,
            riderDTO.latitude(),
            riderDTO.longitude()
        );

        riderDao.create(rider);
        return rider;
    }

    public void update(long id, RiderCreateDTO riderDTO){
        Rider rider = getById(id);
        riderDao.modify(
            rider,
            riderDTO.firstName(),
            riderDTO.surname(),
            riderDTO.email(),
            riderDTO.phone(),
            riderDTO.identification(),
            riderDTO.type(),
            riderDTO.licensePlate(),
            riderDTO.available(),
            riderDTO.active(),
            riderDTO.latitude(),
            riderDTO.longitude()
        );
    }

    public void updateLocation(long id, Double latitude, Double longitude){
        Rider rider = getById(id);
        rider.setLatitude(latitude);
        rider.setLongitude(longitude);
    }

}