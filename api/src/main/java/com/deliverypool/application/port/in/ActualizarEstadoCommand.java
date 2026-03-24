package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.EstadoPedido;

/**
 * Comando para actualizar el estado de un pedido
 */
public class ActualizarEstadoCommand {
    private final Long pedidoId;
    private final EstadoPedido nuevoEstado;
    private final Long repartidorId;

    public ActualizarEstadoCommand(Long pedidoId, EstadoPedido nuevoEstado, Long repartidorId) {
        this.pedidoId = pedidoId;
        this.nuevoEstado = nuevoEstado;
        this.repartidorId = repartidorId;
    }

    public Long getPedidoId() { return pedidoId; }
    public EstadoPedido getNuevoEstado() { return nuevoEstado; }
    public Long getRepartidorId() { return repartidorId; }
}

