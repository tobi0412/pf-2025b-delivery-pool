package com.deliverypool.presentation.controller;

import com.deliverypool.application.port.in.ActualizarEstadoPedidoUseCase;
import com.deliverypool.application.port.in.CrearPedidoUseCase;
import com.deliverypool.application.port.in.ObtenerPedidosUseCase;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.presentation.dto.ActualizarEstadoRequestDTO;
import com.deliverypool.presentation.dto.CrearPedidoRequestDTO;
import com.deliverypool.presentation.dto.PedidoResponseDTO;
import com.deliverypool.presentation.mapper.PedidoDTOMapper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Controller REST - Adaptador de entrada
 * No contiene lógica de negocio, solo delega a los casos de uso
 */
@RestController
@RequestMapping("/api/pedidos")
public class PedidoController {

    private final CrearPedidoUseCase crearPedidoUseCase;
    private final ObtenerPedidosUseCase obtenerPedidosUseCase;
    private final ActualizarEstadoPedidoUseCase actualizarEstadoUseCase;
    private final PedidoDTOMapper mapper;

    public PedidoController(CrearPedidoUseCase crearPedidoUseCase,
                            ObtenerPedidosUseCase obtenerPedidosUseCase,
                            ActualizarEstadoPedidoUseCase actualizarEstadoUseCase,
                            PedidoDTOMapper mapper) {
        this.crearPedidoUseCase = crearPedidoUseCase;
        this.obtenerPedidosUseCase = obtenerPedidosUseCase;
        this.actualizarEstadoUseCase = actualizarEstadoUseCase;
        this.mapper = mapper;
    }

    @PostMapping
    public ResponseEntity<PedidoResponseDTO> crearPedido(@RequestBody CrearPedidoRequestDTO request) {
        var command = mapper.toCommand(request);
        Pedido pedido = crearPedidoUseCase.ejecutar(command);
        PedidoResponseDTO response = mapper.toDTO(pedido);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<PedidoResponseDTO>> listarPedidos(
            @RequestParam(required = false) String estado,
            @RequestParam(required = false) Long comercioId,
            @RequestParam(required = false) Long repartidorId) {
        
        List<Pedido> pedidos;
        if (estado != null) {
            pedidos = obtenerPedidosUseCase.obtenerPorEstado(EstadoPedido.valueOf(estado));
        } else if (comercioId != null) {
            pedidos = obtenerPedidosUseCase.obtenerPorComercio(comercioId);
        } else if (repartidorId != null) {
            pedidos = obtenerPedidosUseCase.obtenerPorRepartidor(repartidorId);
        } else {
            pedidos = obtenerPedidosUseCase.obtenerTodos();
        }

        List<PedidoResponseDTO> response = pedidos.stream()
                .map(mapper::toDTO)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/pendientes")
    public ResponseEntity<List<PedidoResponseDTO>> obtenerPedidosPendientes() {
        List<Pedido> pedidos = obtenerPedidosUseCase.obtenerPendientes();
        List<PedidoResponseDTO> response = pedidos.stream()
                .map(mapper::toDTO)
                .collect(Collectors.toList());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PedidoResponseDTO> obtenerPedido(@PathVariable Long id) {
        Pedido pedido = obtenerPedidosUseCase.obtenerPorId(id);
        PedidoResponseDTO response = mapper.toDTO(pedido);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/estado")
    public ResponseEntity<PedidoResponseDTO> actualizarEstado(
            @PathVariable Long id,
            @RequestBody ActualizarEstadoRequestDTO request) {
        var command = mapper.toCommand(id, request);
        Pedido pedido = actualizarEstadoUseCase.ejecutar(command);
        PedidoResponseDTO response = mapper.toDTO(pedido);
        return ResponseEntity.ok(response);
    }
}

