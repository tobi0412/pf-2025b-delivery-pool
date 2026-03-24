package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.RiderCreateDTO;
import ar.edu.itba.backend.dto.RiderDTO;
import ar.edu.itba.backend.dto.RiderLocationUpdateDTO;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.RiderDTOMapper;
import ar.edu.itba.backend.service.RiderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/riders")
public class RiderController {

    private final RiderService riderService;

    @Autowired
    public RiderController(RiderService riderService){
        this.riderService = riderService;
    }

    @GetMapping
    public ResponseEntity<List<RiderDTO>> getAll() {
        List<Rider> riders = riderService.getAll();

        List<RiderDTO> response = riders.stream()
                .map(RiderDTOMapper::map)
                .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/available")
    public ResponseEntity<List<RiderDTO>> getAvailableRiders() {
        List<Rider> riders = riderService.getAvailableRiders();

        List<RiderDTO> response = riders.stream()
                .map(RiderDTOMapper::map)
                .toList();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<RiderDTO> getById(
        @PathVariable long id
    ) {
        var rider = riderService.getById(id);

        return ResponseEntity.ok(
            RiderDTOMapper.map(rider)
        );
    }

    @PostMapping
    public ResponseEntity<RiderDTO> create(
        @RequestBody RiderCreateDTO rider
    ){
        var created = riderService.create(rider);

        return ResponseEntity.ok(
            RiderDTOMapper.map(created)
        );
    }

    @PutMapping("/{id}")
    public void update(
        @PathVariable long id,
        @RequestBody RiderCreateDTO rider
    ){
        riderService.update(id, rider);
    }

    @PatchMapping("/{id}/location")
    public ResponseEntity<RiderDTO> updateLocation(
        @PathVariable long id,
        @RequestBody RiderLocationUpdateDTO locationUpdate
    ){
        riderService.updateLocation(id, locationUpdate.latitude(), locationUpdate.longitude());
        var rider = riderService.getById(id);
        return ResponseEntity.ok(
            RiderDTOMapper.map(rider)
        );
    }

}