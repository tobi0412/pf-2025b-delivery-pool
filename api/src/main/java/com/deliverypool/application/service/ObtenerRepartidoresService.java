package com.deliverypool.application.service;

import com.deliverypool.application.port.in.ObtenerRepartidoresUseCase;
import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.exception.RepartidorNotFoundException;
import com.deliverypool.domain.model.Repartidor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Servicio de aplicación - Implementa el caso de uso de obtener repartidores
 */
@Service
@Transactional(readOnly = true)
public class ObtenerRepartidoresService implements ObtenerRepartidoresUseCase {

    private final RepartidorRepositoryPort repartidorRepository;

    public ObtenerRepartidoresService(RepartidorRepositoryPort repartidorRepository) {
        this.repartidorRepository = repartidorRepository;
    }

    @Override
    public List<Repartidor> obtenerTodos() {
        return repartidorRepository.buscarTodos();
    }

    @Override
    public Repartidor obtenerPorId(Long repartidorId) {
        Repartidor repartidor = repartidorRepository.buscarPorId(repartidorId);
        if (repartidor == null) {
            throw new RepartidorNotFoundException(repartidorId);
        }
        return repartidor;
    }

    @Override
    public List<Repartidor> obtenerDisponibles() {
        return repartidorRepository.buscarDisponibles();
    }
}

