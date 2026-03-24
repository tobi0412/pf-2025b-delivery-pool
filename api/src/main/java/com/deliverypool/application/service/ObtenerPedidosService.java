package com.deliverypool.application.service;

import com.deliverypool.application.port.in.ObtenerPedidosUseCase;
import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.domain.exception.PedidoNotFoundException;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Servicio de aplicación - Implementa el caso de uso de obtener pedidos
 */
@Service
@Transactional(readOnly = true)
public class ObtenerPedidosService implements ObtenerPedidosUseCase {

    private final PedidoRepositoryPort pedidoRepository;

    public ObtenerPedidosService(PedidoRepositoryPort pedidoRepository) {
        this.pedidoRepository = pedidoRepository;
    }

    @Override
    public List<Pedido> obtenerTodos() {
        return pedidoRepository.buscarTodos();
    }

    @Override
    public Pedido obtenerPorId(Long pedidoId) {
        Pedido pedido = pedidoRepository.buscarPorId(pedidoId);
        if (pedido == null) {
            throw new PedidoNotFoundException(pedidoId);
        }
        return pedido;
    }

    @Override
    public List<Pedido> obtenerPorEstado(EstadoPedido estado) {
        return pedidoRepository.buscarPorEstado(estado);
    }

    @Override
    public List<Pedido> obtenerPendientes() {
        return pedidoRepository.buscarPendientes();
    }

    @Override
    public List<Pedido> obtenerPorComercio(Long comercioId) {
        return pedidoRepository.buscarPorComercio(comercioId);
    }

    @Override
    public List<Pedido> obtenerPorRepartidor(Long repartidorId) {
        return pedidoRepository.buscarPorRepartidor(repartidorId);
    }
}

