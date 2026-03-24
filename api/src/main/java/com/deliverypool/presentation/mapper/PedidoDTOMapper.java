package com.deliverypool.presentation.mapper;

import com.deliverypool.application.port.in.ActualizarEstadoCommand;
import com.deliverypool.application.port.in.CrearPedidoCommand;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.presentation.dto.*;
import org.springframework.stereotype.Component;

/**
 * Mapper entre dominio y DTOs
 */
@Component
public class PedidoDTOMapper {

    public CrearPedidoCommand toCommand(CrearPedidoRequestDTO dto) {
        return new CrearPedidoCommand(
                dto.getDescripcion(),
                dto.getDireccionDestino(),
                dto.getComercioId(),
                dto.getMonto(),
                dto.getNotas()
        );
    }

    public ActualizarEstadoCommand toCommand(Long pedidoId, ActualizarEstadoRequestDTO dto) {
        return new ActualizarEstadoCommand(
                pedidoId,
                EstadoPedido.valueOf(dto.getEstado()),
                dto.getRepartidorId()
        );
    }

    public PedidoResponseDTO toDTO(Pedido pedido) {
        PedidoResponseDTO dto = new PedidoResponseDTO();
        dto.setId(pedido.getId());
        dto.setDescripcion(pedido.getDescripcion());
        dto.setDireccionDestino(pedido.getDireccionDestino());
        dto.setEstado(pedido.getEstado().name());
        dto.setMonto(pedido.getMonto());
        dto.setFechaCreacion(pedido.getFechaCreacion());
        dto.setFechaAsignacion(pedido.getFechaAsignacion());
        dto.setFechaEntrega(pedido.getFechaEntrega());
        dto.setNotas(pedido.getNotas());

        // Comercio
        ComercioSimpleDTO comercioDTO = new ComercioSimpleDTO();
        comercioDTO.setId(pedido.getComercio().getId());
        comercioDTO.setNombre(pedido.getComercio().getNombre());
        comercioDTO.setDireccion(pedido.getComercio().getDireccion());
        dto.setComercio(comercioDTO);

        // Repartidor (opcional)
        if (pedido.getRepartidor() != null) {
            RepartidorSimpleDTO repartidorDTO = new RepartidorSimpleDTO();
            repartidorDTO.setId(pedido.getRepartidor().getId());
            repartidorDTO.setNombre(pedido.getRepartidor().getNombre());
            repartidorDTO.setApellido(pedido.getRepartidor().getApellido());
            repartidorDTO.setTelefono(pedido.getRepartidor().getTelefono());
            repartidorDTO.setTipoVehiculo(pedido.getRepartidor().getTipoVehiculo().name());
            dto.setRepartidor(repartidorDTO);
        }

        return dto;
    }
}

