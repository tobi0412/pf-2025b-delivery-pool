package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.mapper.BusinessDTOMapper;
import ar.edu.itba.backend.service.BusinessService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/businesses")
public class BusinessController {

    private final BusinessService businessService;

    @Autowired
    public BusinessController(BusinessService businessService){
        this.businessService = businessService;
    }

    @GetMapping
    public ResponseEntity<List<BusinessDTO>> getAll() {
        List<Business> businesses = businessService.getAll();

        List<BusinessDTO> response = businesses.stream()
                .map(BusinessDTOMapper::map)
                .collect(Collectors.toList());

        return ResponseEntity.ok(response);
    }


}
