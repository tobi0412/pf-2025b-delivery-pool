package com.deliverypool.application.port.in;

import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;

import java.util.List;

/**
 * Puerto de entrada - Caso de uso para obtener pedidos
 */
public interface ObtenerPedidosUseCase {
    List<Pedido> obtenerTodos();
    Pedido obtenerPorId(Long pedidoId);
    List<Pedido> obtenerPorEstado(EstadoPedido estado);
    List<Pedido> obtenerPendientes();
    List<Pedido> obtenerPorComercio(Long comercioId);
    List<Pedido> obtenerPorRepartidor(Long repartidorId);
}

