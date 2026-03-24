package com.deliverypool.presentation.controller;

import com.deliverypool.application.port.out.ComercioRepositoryPort;
import com.deliverypool.domain.model.Comercio;
import com.deliverypool.presentation.dto.ComercioSimpleDTO;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Controller REST para comercios
 */
@RestController
@RequestMapping("/api/comercios")
public class ComercioController {

    private final ComercioRepositoryPort comercioRepository;

    public ComercioController(ComercioRepositoryPort comercioRepository) {
        this.comercioRepository = comercioRepository;
    }

    @GetMapping
    public ResponseEntity<List<ComercioSimpleDTO>> obtenerTodos() {
        try {
            List<Comercio> comercios = comercioRepository.buscarTodos();
            
            if (comercios == null) {
                return ResponseEntity.ok(List.of());
            }
            
            List<ComercioSimpleDTO> response = comercios.stream()
                    .filter(c -> c != null && c.getActivo() != null && c.getActivo()) // Solo comercios activos
                    .map(this::toDTO)
                    .collect(Collectors.toList());
            
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            e.printStackTrace();
            throw e;
        }
    }

    private ComercioSimpleDTO toDTO(Comercio comercio) {
        ComercioSimpleDTO dto = new ComercioSimpleDTO();
        dto.setId(comercio.getId());
        dto.setNombre(comercio.getNombre());
        dto.setDireccion(comercio.getDireccion());
        return dto;
    }
}

