package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.Repartidor;

/**
 * Puerto de entrada - Caso de uso para actualizar el efectivo de un repartidor
 */
public interface ActualizarEfectivoUseCase {
    Repartidor ejecutar(Long repartidorId, Double nuevoMonto);
}

