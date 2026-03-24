package com.deliverypool.domain.exception;

public class ComercioNotFoundException extends DomainException {
    public ComercioNotFoundException(Long comercioId) {
        super("Comercio con ID " + comercioId + " no encontrado");
    }
}

