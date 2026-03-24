package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.util.List;

@Service
@Transactional
public class BusinessService {

    private final BusinessJpaDao businessDao;

    @Autowired
    public BusinessService(BusinessJpaDao businessDao){
        this.businessDao = businessDao;
    }

    public List<Business> getAll(){
        return businessDao.getAll(0, 100); //TODO -> pag
    }

    public Business getById(long id){
        return businessDao.findById(id)
            .orElseThrow(NotFoundException::new);
    }

    public void create(BusinessCreateDTO businessDTO){
        var business = new Business(
            businessDTO.name(),
            businessDTO.email(),
            businessDTO.phone(),
            businessDTO.address()
        );

        businessDao.create(business);
    }

    public void update(long id, BusinessCreateDTO business){
        businessDao.modify(
            getById(id),
            business.name(),
            business.email(),
            business.phone(),
            business.address());
    }
}
