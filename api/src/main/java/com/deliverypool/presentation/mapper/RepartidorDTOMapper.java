package com.deliverypool.presentation.mapper;

import com.deliverypool.domain.model.Repartidor;
import com.deliverypool.presentation.dto.RepartidorResponseDTO;
import org.springframework.stereotype.Component;

/**
 * Mapper entre entidad de dominio y DTOs de presentación
 */
@Component
public class RepartidorDTOMapper {

    public RepartidorResponseDTO toDTO(Repartidor repartidor) {
        RepartidorResponseDTO dto = new RepartidorResponseDTO();
        dto.setId(repartidor.getId());
        dto.setNombre(repartidor.getNombre());
        dto.setApellido(repartidor.getApellido());
        dto.setEmail(repartidor.getEmail());
        dto.setTelefono(repartidor.getTelefono());
        dto.setNumeroDocumento(repartidor.getNumeroDocumento());
        dto.setTipoVehiculo(repartidor.getTipoVehiculo().name());
        dto.setMatriculaVehiculo(repartidor.getMatriculaVehiculo());
        dto.setDisponible(repartidor.getDisponible());
        dto.setActivo(repartidor.getActivo());
        dto.setEfectivoEnMano(repartidor.getEfectivoEnMano());
        dto.setTopeEfectivo(repartidor.getTopeEfectivo());
        return dto;
    }
}

