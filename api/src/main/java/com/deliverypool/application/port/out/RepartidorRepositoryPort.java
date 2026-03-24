package com.deliverypool.application.port.out;

import com.deliverypool.domain.model.Repartidor;

import java.util.List;
import java.util.Optional;

public interface RepartidorRepositoryPort {

    Repartidor buscarPorId(Long repartidorId);

    Repartidor guardar(Repartidor repartidorActualizado);

    Optional<Repartidor> findById(Long repartidorId);

    List<Repartidor> findAll();

    List<Repartidor> buscarDisponibles();

    List<Repartidor> buscarTodos();

    List<Repartidor> findDisponibles();

    Repartidor buscarPorEmail(String email);
}
