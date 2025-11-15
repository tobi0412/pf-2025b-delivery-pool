package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.Repartidor;

/**
 * Puerto de entrada - Cambiar disponibilidad de un repartidor
 */
public interface CambiarDisponibilidadUseCase {
    Repartidor marcarDisponible(Long repartidorId);
    Repartidor marcarNoDisponible(Long repartidorId);
}

