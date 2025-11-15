package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.Repartidor;

import java.util.List;

/**
 * Puerto de entrada - Caso de uso para obtener repartidores
 */
public interface ObtenerRepartidoresUseCase {
    List<Repartidor> obtenerTodos();
    Repartidor obtenerPorId(Long repartidorId);
    List<Repartidor> obtenerDisponibles();
}

