package com.deliverypool.domain.exception;

public class RepartidorNotFoundException extends DomainException {
    public RepartidorNotFoundException(Long repartidorId) {
        super("Repartidor con ID " + repartidorId + " no encontrado");
    }
}

