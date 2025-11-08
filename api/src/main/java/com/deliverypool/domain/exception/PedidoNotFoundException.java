package com.deliverypool.domain.exception;

public class PedidoNotFoundException extends DomainException {
    public PedidoNotFoundException(Long pedidoId) {
        super("Pedido con ID " + pedidoId + " no encontrado");
    }
}

