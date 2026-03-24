package com.deliverypool.infrastructure.persistence.adapter;

import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.infrastructure.persistence.entity.PedidoJpaEntity;
import com.deliverypool.infrastructure.persistence.mapper.PedidoMapper;
import com.deliverypool.infrastructure.persistence.repository.PedidoJpaRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Adaptador de persistencia - Implementa el puerto de salida
 */
@Component
public class PedidoRepositoryAdapter implements PedidoRepositoryPort {

    private final PedidoJpaRepository jpaRepository;
    private final PedidoMapper mapper;

    public PedidoRepositoryAdapter(PedidoJpaRepository jpaRepository, PedidoMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public Pedido guardar(Pedido pedido) {
        PedidoJpaEntity existingEntity = null;
        if (pedido.getId() != null) {
            existingEntity = jpaRepository.findById(pedido.getId()).orElse(null);
        }
        PedidoJpaEntity entity = mapper.toEntity(pedido, existingEntity);
        PedidoJpaEntity savedEntity = jpaRepository.save(entity);
        return mapper.toDomain(savedEntity);
    }

    @Override
    public Pedido buscarPorId(Long id) {
        return jpaRepository.findById(id)
                .map(mapper::toDomain)
                .orElse(null);
    }

    @Override
    public List<Pedido> buscarTodos() {
        return jpaRepository.findAll().stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Pedido> buscarPorEstado(EstadoPedido estado) {
        return jpaRepository.findByEstado(estado).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Pedido> buscarPorComercio(Long comercioId) {
        return jpaRepository.findByComercioId(comercioId).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Pedido> buscarPorRepartidor(Long repartidorId) {
        return jpaRepository.findByRepartidorId(repartidorId).stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Pedido> buscarPendientes() {
        return jpaRepository.findPedidosPendientes().stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }
}

