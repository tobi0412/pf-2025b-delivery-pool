package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.dto.LeavePoolDTO;
import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;
import ar.edu.itba.backend.dto.PersistGeocodedCoordsDTO;
import ar.edu.itba.backend.dto.PoolJoinDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.mapper.BusinessDTOMapper;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.BusinessService;
import ar.edu.itba.backend.dto.PoolJoinRequestDTO;
import ar.edu.itba.backend.service.PoolJoinRequestService;
import ar.edu.itba.backend.service.PoolService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/businesses")
public class BusinessController {

    private final BusinessService businessService;
    private final PoolService poolService;
    private final PoolJoinRequestService poolJoinRequestService;
    private final boolean requireAuth;

    @Autowired
    public BusinessController(
        BusinessService businessService,
        PoolService poolService,
        PoolJoinRequestService poolJoinRequestService,
        @Value("${app.security.require-auth:true}") boolean requireAuth
    ) {
        this.businessService = businessService;
        this.poolService = poolService;
        this.poolJoinRequestService = poolJoinRequestService;
        this.requireAuth = requireAuth;
    }

    private Optional<String> authSubject(Authentication authentication) {
        if (!requireAuth) {
            return Optional.empty();
        }
        return AuthUserIds.jwtSubject(authentication);
    }

    @GetMapping
    public ResponseEntity<List<BusinessDTO>> getAll(Authentication authentication) {
        List<Business> businesses = businessService.listForAuthUser(authSubject(authentication));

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
        var business = businessService.getByIdForAuthUser(id, authSubject(authentication));

        return ResponseEntity.ok(
            BusinessDTOMapper.map(business)
        );
    }

    @PostMapping
    public void create(
        @RequestBody BusinessCreateDTO business,
        Authentication authentication
    ) {
        businessService.create(business, authSubject(authentication));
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

    @PatchMapping("/{id}/coordinates")
    public ResponseEntity<BusinessDTO> persistCoordinatesIfMissing(
        @PathVariable long id,
        @Valid @RequestBody PersistGeocodedCoordsDTO body,
        Authentication authentication
    ) {
        Business updated =
            businessService.persistCoordinatesIfMissing(id, body.latitude(), body.longitude(), authentication);
        return ResponseEntity.ok(BusinessDTOMapper.map(updated));
    }

    @PatchMapping("/me/payout-details")
    public ResponseEntity<BusinessDTO> updatePayoutDetails(
        @Valid @RequestBody PayoutDetailsPatchDTO body,
        Authentication authentication
    ) {
        String sub = AuthUserIds.jwtSubject(authentication)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        try {
            businessService.updatePayoutDetails(sub, body);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        List<Business> mine = businessService.listForAuthUser(Optional.of(sub));
        if (mine.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return ResponseEntity.ok(BusinessDTOMapper.map(mine.get(0)));
    }

    @GetMapping("/me/join-requests")
    public ResponseEntity<List<PoolJoinRequestDTO>> myJoinRequests(Authentication authentication) {
        return ResponseEntity.ok(poolJoinRequestService.listMine(authentication));
    }

    @PostMapping("/me/join-pool")
    public ResponseEntity<Void> joinPool(@Valid @RequestBody PoolJoinDTO dto, Authentication authentication) {
        try {
            poolService.joinPool(dto, authentication);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/me/leave-pool")
    public ResponseEntity<Void> leavePool(
        @RequestBody(required = false) LeavePoolDTO dto,
        Authentication authentication
    ) {
        try {
            businessService.leavePool(AuthUserIds.jwtSubject(authentication), dto != null ? dto.businessId() : null);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        return ResponseEntity.noContent().build();
    }

}
