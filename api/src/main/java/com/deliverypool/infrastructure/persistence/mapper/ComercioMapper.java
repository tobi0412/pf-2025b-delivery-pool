package com.deliverypool.infrastructure.persistence.mapper;

import com.deliverypool.domain.model.Comercio;
import com.deliverypool.infrastructure.persistence.entity.ComercioJpaEntity;
import org.springframework.stereotype.Component;

/**
 * Mapper entre entidad de dominio y entidad JPA
 */
@Component
public class ComercioMapper {
    
    public Comercio toDomain(ComercioJpaEntity entity) {
        return new Comercio(
                entity.getId(),
                entity.getNombre(),
                entity.getEmail(),
                entity.getDireccion(),
                entity.getTelefono(),
                entity.getActivo()
        );
    }

    public ComercioJpaEntity toEntity(Comercio domain) {
        return toEntity(domain, null);
    }

    public ComercioJpaEntity toEntity(Comercio domain, ComercioJpaEntity entity) {
        ComercioJpaEntity jpaEntity;
        if (entity == null) {
            jpaEntity = new ComercioJpaEntity();
        } else {
            jpaEntity = entity;
        }
        
        jpaEntity.setId(domain.getId());
        jpaEntity.setNombre(domain.getNombre());
        jpaEntity.setEmail(domain.getEmail());
        jpaEntity.setDireccion(domain.getDireccion());
        jpaEntity.setTelefono(domain.getTelefono());
        jpaEntity.setActivo(domain.getActivo());
        
        return jpaEntity;
    }
}

