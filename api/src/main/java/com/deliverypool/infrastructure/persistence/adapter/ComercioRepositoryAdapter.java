package com.deliverypool.infrastructure.persistence.adapter;

import com.deliverypool.application.port.out.ComercioRepositoryPort;
import com.deliverypool.domain.model.Comercio;
import com.deliverypool.infrastructure.persistence.entity.ComercioJpaEntity;
import com.deliverypool.infrastructure.persistence.mapper.ComercioMapper;
import com.deliverypool.infrastructure.persistence.repository.ComercioJpaRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Adaptador de persistencia - Implementa el puerto de salida
 */
@Component
public class ComercioRepositoryAdapter implements ComercioRepositoryPort {

    private final ComercioJpaRepository jpaRepository;
    private final ComercioMapper mapper;

    public ComercioRepositoryAdapter(ComercioJpaRepository jpaRepository, ComercioMapper mapper) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
    }

    @Override
    public Comercio buscarPorId(Long id) {
        return jpaRepository.findById(id)
                .map(mapper::toDomain)
                .orElse(null);
    }

    @Override
    public Comercio guardar(Comercio comercio) {
        ComercioJpaEntity existingEntity = null;
        if (comercio.getId() != null) {
            existingEntity = jpaRepository.findById(comercio.getId()).orElse(null);
        }
        ComercioJpaEntity entity = mapper.toEntity(comercio, existingEntity);
        ComercioJpaEntity savedEntity = jpaRepository.save(entity);
        return mapper.toDomain(savedEntity);
    }

    @Override
    public List<Comercio> buscarTodos() {
        return jpaRepository.findAll().stream()
                .filter(entity -> entity.getNombre() != null && !entity.getNombre().trim().isEmpty()
                        && entity.getEmail() != null && entity.getEmail().contains("@"))
                .map(mapper::toDomain)
                .collect(Collectors.toList());
    }

    @Override
    public Comercio buscarPorEmail(String email) {
        return jpaRepository.findByEmail(email)
                .map(mapper::toDomain)
                .orElse(null);
    }
}

