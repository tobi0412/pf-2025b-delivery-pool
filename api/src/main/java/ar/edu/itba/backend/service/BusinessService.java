package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import jakarta.transaction.Transactional;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class BusinessService {

    private final BusinessJpaDao businessDao;
    private final PoolJpaDao poolJpaDao;

    @Autowired
    public BusinessService(BusinessJpaDao businessDao, PoolJpaDao poolJpaDao) {
        this.businessDao = businessDao;
        this.poolJpaDao = poolJpaDao;
    }

    public List<Business> getAll() {
        return businessDao.getAll(0, 100);
    }

    public List<Business> listForAuthUser(Optional<String> authUserId) {
        return authUserId
            .map(businessDao::findByAuthUserId)
            .orElseGet(() -> businessDao.getAll(0, 100));
    }

    /** Sin JWT: sin restricción. Con JWT: solo comercios vinculados (lista vacía si no hay ninguno). */
    public AuthUserIds.OrderAccessFilter orderAccessFilter(Optional<String> authUserId) {
        if (authUserId.isEmpty()) {
            return AuthUserIds.OrderAccessFilter.unrestricted();
        }
        return AuthUserIds.OrderAccessFilter.of(businessDao.findIdsByAuthUserId(authUserId.get()));
    }

    public Business getById(long id) {
        return businessDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public Business getByIdForAuthUser(long id, Optional<String> authUserId) {
        Business b = getById(id);
        if (authUserId.isPresent()) {
            String sub = authUserId.get();
            if (b.getAuthUserId() == null || !b.getAuthUserId().equals(sub)) {
                throw new NotFoundException();
            }
        }
        return b;
    }

    public void create(BusinessCreateDTO businessDTO) {
        create(businessDTO, Optional.empty());
    }

    public void create(BusinessCreateDTO businessDTO, Optional<String> authUserId) {
        authUserId.ifPresent(sub -> {
            if (businessDao.existsByAuthUserId(sub)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe un comercio vinculado a esta cuenta");
            }
        });

        var business = new Business(
            businessDTO.name(),
            businessDTO.email(),
            businessDTO.phone(),
            businessDTO.address()
        );
        if (businessDTO.active() != null) {
            business.setActive(businessDTO.active());
        }
        business.setLatitude(businessDTO.latitude());
        business.setLongitude(businessDTO.longitude());
        authUserId.ifPresent(business::setAuthUserId);
        if (businessDTO.poolId() != null) {
            Pool pool = poolJpaDao.findById(businessDTO.poolId())
                .orElseThrow(() -> new NotFoundException("Pool no encontrado: " + businessDTO.poolId()));
            business.setPool(pool);
        }

        businessDao.create(business);
    }

    public void update(long id, BusinessCreateDTO business, Optional<String> authUserId) {
        Business existing = getByIdForAuthUser(id, authUserId);
        Pool pool = business.poolId() != null
            ? poolJpaDao.findById(business.poolId()).orElseThrow(() -> new NotFoundException("Pool no encontrado: " + business.poolId()))
            : existing.getPool();
        businessDao.modify(
            existing,
            business.name(),
            business.email(),
            business.phone(),
            business.address(),
            business.active(),
            business.latitude(),
            business.longitude(),
            pool
        );
    }
}
