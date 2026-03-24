package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.Pedido;

/**
 * Puerto de entrada - Caso de uso para crear pedidos
 */
public interface CrearPedidoUseCase {
    Pedido ejecutar(CrearPedidoCommand command);
}

