package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.mapper.BusinessDTOMapper;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.BusinessService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/businesses")
public class BusinessController {

    private final BusinessService businessService;

    @Autowired
    public BusinessController(BusinessService businessService){
        this.businessService = businessService;
    }

    @GetMapping
    public ResponseEntity<List<BusinessDTO>> getAll(Authentication authentication) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        List<Business> businesses = businessService.listForAuthUser(sub);

        List<BusinessDTO> response = businesses.stream()
            .map(BusinessDTOMapper::map)
            .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<BusinessDTO> getById(
        @PathVariable long id,
        Authentication authentication
    ) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        var business = businessService.getByIdForAuthUser(id, sub);

        return ResponseEntity.ok(
            BusinessDTOMapper.map(business)
        );
    }

    @PostMapping
    public void create(
        @RequestBody BusinessCreateDTO business,
        Authentication authentication
    ) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        businessService.create(business, sub);
    }

    @PutMapping("/{id}")
    public void update(
        @PathVariable long id,
        @RequestBody BusinessCreateDTO business,
        Authentication authentication
    ) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        businessService.update(id, business, sub);
    }

}
