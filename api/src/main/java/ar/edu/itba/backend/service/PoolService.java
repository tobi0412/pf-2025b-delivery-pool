package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class PoolService {

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;

    public PoolService(PoolJpaDao poolJpaDao, BusinessJpaDao businessJpaDao, RiderJpaDao riderJpaDao) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
    }

    public List<Pool> listPools() {
        return poolJpaDao.findAll(0, 500);
    }

    public Pool getPool(long id) {
        return poolJpaDao.findById(id).orElseThrow(NotFoundException::new);
    }

    public Pool createPool(PoolCreateDTO dto) {
        Pool pool = new Pool();
        pool.setName(dto.name());
        pool.setAdminBusinessId(dto.adminBusinessId());
        pool.setCashLimitDefault(dto.cashLimitDefault());
        pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        pool.setActive(dto.active() != null ? dto.active() : true);
        return poolJpaDao.create(pool);
    }

    public Pool updatePool(long id, PoolCreateDTO dto) {
        Pool pool = getPool(id);
        if (dto.name() != null) {
            pool.setName(dto.name());
        }
        if (dto.adminBusinessId() != null) {
            pool.setAdminBusinessId(dto.adminBusinessId());
        }
        if (dto.cashLimitDefault() != null) {
            pool.setCashLimitDefault(dto.cashLimitDefault());
        }
        if (dto.operationRadiusMeters() != null) {
            pool.setOperationRadiusMeters(dto.operationRadiusMeters());
        }
        if (dto.active() != null) {
            pool.setActive(dto.active());
        }
        return pool;
    }

    public void addBusinessToPool(long poolId, long businessId) {
        Pool pool = getPool(poolId);
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        business.setPool(pool);
    }

    public void removeBusinessFromPool(long poolId, long businessId) {
        Business business = businessJpaDao.findById(businessId).orElseThrow(NotFoundException::new);
        if (business.getPool() == null || !business.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El negocio no pertenece a este pool");
        }
        business.setPool(null);
    }

    public void addRiderToPool(long poolId, long riderId) {
        Pool pool = getPool(poolId);
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        rider.setPool(pool);
    }

    public void removeRiderFromPool(long poolId, long riderId) {
        Rider rider = riderJpaDao.findById(riderId).orElseThrow(NotFoundException::new);
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new IllegalArgumentException("El rider no pertenece a este pool");
        }
        rider.setPool(null);
    }
}
