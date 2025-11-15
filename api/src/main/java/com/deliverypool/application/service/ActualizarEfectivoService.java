package com.deliverypool.application.service;

import com.deliverypool.application.port.in.ActualizarEfectivoUseCase;
import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.exception.RepartidorNotFoundException;
import com.deliverypool.domain.model.Repartidor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Servicio de aplicación - Implementa el caso de uso de actualizar efectivo
 */
@Service
@Transactional
public class ActualizarEfectivoService implements ActualizarEfectivoUseCase {

    private final RepartidorRepositoryPort repartidorRepository;

    public ActualizarEfectivoService(RepartidorRepositoryPort repartidorRepository) {
        this.repartidorRepository = repartidorRepository;
    }

    @Override
    public Repartidor ejecutar(Long repartidorId, Double nuevoMonto) {
        Repartidor repartidor = repartidorRepository.buscarPorId(repartidorId);
        if (repartidor == null) {
            throw new RepartidorNotFoundException(repartidorId);
        }
        
        Repartidor repartidorActualizado = repartidor.actualizarEfectivo(nuevoMonto);
        return repartidorRepository.guardar(repartidorActualizado);
    }
}

