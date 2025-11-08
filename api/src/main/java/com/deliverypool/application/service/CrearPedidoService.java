package com.deliverypool.application.service;

import com.deliverypool.application.port.in.CrearPedidoCommand;
import com.deliverypool.application.port.in.CrearPedidoUseCase;
import com.deliverypool.application.port.out.ComercioRepositoryPort;
import com.deliverypool.application.port.out.NotificacionPort;
import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.domain.exception.ComercioNotFoundException;
import com.deliverypool.domain.model.Comercio;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Servicio de aplicación - Implementa el caso de uso de crear pedido
 */
@Service
@Transactional
public class CrearPedidoService implements CrearPedidoUseCase {

    private final PedidoRepositoryPort pedidoRepository;
    private final ComercioRepositoryPort comercioRepository;
    private final NotificacionPort notificacionPort;

    public CrearPedidoService(PedidoRepositoryPort pedidoRepository,
                              ComercioRepositoryPort comercioRepository,
                              NotificacionPort notificacionPort) {
        this.pedidoRepository = pedidoRepository;
        this.comercioRepository = comercioRepository;
        this.notificacionPort = notificacionPort;
    }

    @Override
    public Pedido ejecutar(CrearPedidoCommand command) {
        // Buscar el comercio
        Comercio comercio = comercioRepository.buscarPorId(command.getComercioId());
        if (comercio == null) {
            throw new ComercioNotFoundException(command.getComercioId());
        }

        // Crear el pedido con lógica de dominio
        Pedido nuevoPedido = new Pedido(
                null, // id
                command.getDescripcion(),
                command.getDireccionDestino(),
                EstadoPedido.PENDIENTE,
                comercio,
                null, // repartidor
                command.getMonto(),
                LocalDateTime.now(), // fechaCreacion
                null, // fechaAsignacion
                null, // fechaEntrega
                command.getNotas()
        );

        // Guardar en la base de datos
        Pedido pedidoGuardado = pedidoRepository.guardar(nuevoPedido);

        // Notificar a los repartidores (WebSocket)
        notificacionPort.notificarNuevoPedido(pedidoGuardado);

        return pedidoGuardado;
    }
}

