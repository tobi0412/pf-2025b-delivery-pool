package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.Pedido;

/**
 * Puerto de entrada - Caso de uso para actualizar estado de pedidos
 */
public interface ActualizarEstadoPedidoUseCase {
    Pedido ejecutar(ActualizarEstadoCommand command);
}

