package com.deliverypool.application.port.out;

import com.deliverypool.domain.model.Pedido;

public interface NotificacionPort {
    void notificarNuevoPedido(Pedido pedido);

    void notificarActualizacionPedido(Pedido pedido);
}
