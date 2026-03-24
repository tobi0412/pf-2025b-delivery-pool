package com.deliverypool.application.port.out;

import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;

import java.util.List;

public interface PedidoRepositoryPort {
    Pedido guardar(Pedido pedido);

    Pedido buscarPorId(Long pedidoId);

    List<Pedido> buscarPorEstado(EstadoPedido estado);

    List<Pedido> buscarPorComercio(Long comercioId);

    List<Pedido> buscarPorRepartidor(Long repartidorId);

    List<Pedido> buscarTodos();

    List<Pedido> buscarPendientes();
}
