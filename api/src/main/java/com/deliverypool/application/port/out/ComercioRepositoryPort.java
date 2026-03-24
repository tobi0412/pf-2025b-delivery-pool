package com.deliverypool.application.port.out;

import com.deliverypool.domain.model.Comercio;

import java.util.List;

public interface ComercioRepositoryPort {
    Comercio buscarPorId(Long comercioId);

    Comercio guardar(Comercio comercio);

    List<Comercio> buscarTodos();

    Comercio buscarPorEmail(String email);
}
