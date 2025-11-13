package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class BusinessService {

    public List<Business> getAll(){
        return List.of(
            new Business(1L, "business", "a", "000-000-000", "")
        );
    }
}
