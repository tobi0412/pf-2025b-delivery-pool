package com.deliverypool.infrastructure.persistence.adapter;

import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.model.Repartidor;
import com.deliverypool.infrastructure.persistence.entity.RepartidorJpaEntity;
import com.deliverypool.infrastructure.persistence.mapper.RepartidorMapper;
import com.deliverypool.infrastructure.persistence.repository.RepartidorJpaRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Adaptador de persistencia - Implementa el puerto de salida
 */
@Component
public class RepartidorRepositoryAdapter implements RepartidorRepositoryPort {

    private final RepartidorJpaRepository jpaRepository;
    private final RepartidorMapper mapper;

    public RepartidorRepositoryAdapter(RepartidorJpaRepository jpaRepository, RepartidorMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public Repartidor buscarPorId(Long id) {
        return jpaRepository.findById(id)
                .map(mapper::toDomain)
                .orElse(null);
    }

    @Override
    public Optional<Repartidor> findById(Long id) {
        return jpaRepository.findById(id)
                .map(mapper::toDomain);
    }

    @Override
    public Repartidor guardar(Repartidor repartidor) {
        RepartidorJpaEntity existingEntity = null;
        if (repartidor.getId() != null) {
            existingEntity = jpaRepository.findById(repartidor.getId()).orElse(null);
        }
        RepartidorJpaEntity entity = mapper.toEntity(repartidor, existingEntity);
        RepartidorJpaEntity savedEntity = jpaRepository.save(entity);
        return mapper.toDomain(savedEntity);
    }

    @Override
    public List<Repartidor> buscarTodos() {
        return jpaRepository.findAll().stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Repartidor> findAll() {
        return buscarTodos();
    }

    @Override
    public List<Repartidor> buscarDisponibles() {
        return jpaRepository.findByDisponibleTrueAndActivoTrue().stream()
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public List<Repartidor> findDisponibles() {
        return buscarDisponibles();
    }

    @Override
    public Repartidor buscarPorEmail(String email) {
        return jpaRepository.findByEmail(email)
                .map(mapper::toDomain)
                .orElse(null);
    }
}

