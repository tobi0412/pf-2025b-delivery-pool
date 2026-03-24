package com.deliverypool.presentation.controller;

import com.deliverypool.application.port.in.ActualizarEfectivoUseCase;
import com.deliverypool.application.port.in.CambiarDisponibilidadUseCase;
import com.deliverypool.application.port.in.ObtenerRepartidoresUseCase;
import com.deliverypool.domain.model.Repartidor;
import com.deliverypool.presentation.dto.ActualizarEfectivoRequestDTO;
import com.deliverypool.presentation.dto.RepartidorResponseDTO;
import com.deliverypool.presentation.mapper.RepartidorDTOMapper;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Controller REST - Adaptador de entrada para repartidores
 */
@RestController
@RequestMapping("/api/repartidores")
public class RepartidorController {

    private final ObtenerRepartidoresUseCase obtenerRepartidoresUseCase;
    private final ActualizarEfectivoUseCase actualizarEfectivoUseCase;
    private final CambiarDisponibilidadUseCase cambiarDisponibilidadUseCase;
    private final RepartidorDTOMapper mapper;

    public RepartidorController(ObtenerRepartidoresUseCase obtenerRepartidoresUseCase,
                               ActualizarEfectivoUseCase actualizarEfectivoUseCase,
                               CambiarDisponibilidadUseCase cambiarDisponibilidadUseCase,
                               RepartidorDTOMapper mapper) {
        this.obtenerRepartidoresUseCase = obtenerRepartidoresUseCase;
        this.actualizarEfectivoUseCase = actualizarEfectivoUseCase;
        this.cambiarDisponibilidadUseCase = cambiarDisponibilidadUseCase;
        this.mapper = mapper;
    }

    @GetMapping
    public ResponseEntity<List<RepartidorResponseDTO>> obtenerTodos() {
        List<Repartidor> repartidores = obtenerRepartidoresUseCase.obtenerTodos();
        List<RepartidorResponseDTO> response = repartidores.stream()
                .map(mapper::toDTO)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/disponibles")
    public ResponseEntity<List<RepartidorResponseDTO>> obtenerDisponibles() {
        List<Repartidor> repartidores = obtenerRepartidoresUseCase.obtenerDisponibles();
        List<RepartidorResponseDTO> response = repartidores.stream()
                .map(mapper::toDTO)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<RepartidorResponseDTO> obtenerPorId(@PathVariable Long id) {
        Repartidor repartidor = obtenerRepartidoresUseCase.obtenerPorId(id);
        RepartidorResponseDTO response = mapper.toDTO(repartidor);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/efectivo")
    public ResponseEntity<RepartidorResponseDTO> actualizarEfectivo(
            @PathVariable Long id,
            @RequestBody ActualizarEfectivoRequestDTO request) {
        Repartidor repartidor = actualizarEfectivoUseCase.ejecutar(id, request.getMonto());
        RepartidorResponseDTO response = mapper.toDTO(repartidor);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/disponible")
    public ResponseEntity<RepartidorResponseDTO> marcarDisponible(@PathVariable Long id) {
        Repartidor repartidor = cambiarDisponibilidadUseCase.marcarDisponible(id);
        RepartidorResponseDTO response = mapper.toDTO(repartidor);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/no-disponible")
    public ResponseEntity<RepartidorResponseDTO> marcarNoDisponible(@PathVariable Long id) {
        Repartidor repartidor = cambiarDisponibilidadUseCase.marcarNoDisponible(id);
        RepartidorResponseDTO response = mapper.toDTO(repartidor);
        return ResponseEntity.ok(response);
    }
}

