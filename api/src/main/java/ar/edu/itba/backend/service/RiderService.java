package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.util.List;

@Service
@Transactional
public class RiderService {

    private final RiderJpaDao riderDao;
    private final PoolJpaDao poolJpaDao;

    @Autowired
    public RiderService(RiderJpaDao riderDao, PoolJpaDao poolJpaDao) {
        this.riderDao = riderDao;
        this.poolJpaDao = poolJpaDao;
    }

    public List<Rider> getAll() {
        return riderDao.getAll(0, 100);
    }

    public List<Rider> getAvailableRiders() {
        return riderDao.getAvailableRiders(0, 100);
    }

    public Rider getById(long id) {
        return riderDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public Rider create(RiderCreateDTO riderDTO) {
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
        if (riderDTO.poolId() != null) {
            Pool pool = poolJpaDao.findById(riderDTO.poolId())
                .orElseThrow(() -> new NotFoundException("Pool no encontrado: " + riderDTO.poolId()));
            rider.setPool(pool);
        }
        if (riderDTO.currentCashAmount() != null) {
            rider.setCurrentCashAmount(riderDTO.currentCashAmount());
        }
        if (riderDTO.cashLimit() != null) {
            rider.setCashLimit(riderDTO.cashLimit());
        }
        rider.setCashSettlementBlocked(false);

        riderDao.create(rider);
        return rider;
    }

    public void update(long id, RiderCreateDTO riderDTO) {
        Rider rider = getById(id);
        Pool pool = riderDTO.poolId() != null
            ? poolJpaDao.findById(riderDTO.poolId()).orElseThrow(() -> new NotFoundException("Pool no encontrado: " + riderDTO.poolId()))
            : rider.getPool();
        BigDecimal cash = riderDTO.currentCashAmount() != null ? riderDTO.currentCashAmount() : rider.getCurrentCashAmount();
        BigDecimal limit = riderDTO.cashLimit() != null ? riderDTO.cashLimit() : rider.getCashLimit();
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
            riderDTO.longitude(),
            pool,
            cash,
            limit,
            null
        );
    }

    public void updateLocation(long id, Double latitude, Double longitude) {
        Rider rider = getById(id);
        rider.setLatitude(latitude);
        rider.setLongitude(longitude);
    }

    public void updateAvailability(long id, boolean available) {
        Rider rider = getById(id);
        rider.setAvailable(available);
    }
}
