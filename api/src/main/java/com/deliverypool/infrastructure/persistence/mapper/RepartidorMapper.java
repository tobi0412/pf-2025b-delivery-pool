package com.deliverypool.infrastructure.persistence.mapper;

import com.deliverypool.domain.model.Repartidor;
import com.deliverypool.infrastructure.persistence.entity.RepartidorJpaEntity;
import org.springframework.stereotype.Component;

/**
 * Mapper entre entidad de dominio y entidad JPA
 */
@Component
public class RepartidorMapper {
    
    public Repartidor toDomain(RepartidorJpaEntity entity) {
        return new Repartidor(
                entity.getId(),
                entity.getNombre(),
                entity.getApellido(),
                entity.getEmail(),
                entity.getTelefono(),
                entity.getNumeroDocumento(),
                entity.getTipoVehiculo(),
                entity.getMatriculaVehiculo(),
                entity.getDisponible(),
                entity.getActivo(),
                entity.getEfectivoEnMano(),
                entity.getTopeEfectivo()
        );
    }

    public RepartidorJpaEntity toEntity(Repartidor domain) {
        return toEntity(domain, null);
    }

    public RepartidorJpaEntity toEntity(Repartidor domain, RepartidorJpaEntity entity) {
        RepartidorJpaEntity jpaEntity;
        if (entity == null) {
            jpaEntity = new RepartidorJpaEntity();
        } else {
            jpaEntity = entity;
        }
        
        jpaEntity.setId(domain.getId());
        jpaEntity.setNombre(domain.getNombre());
        jpaEntity.setApellido(domain.getApellido());
        jpaEntity.setEmail(domain.getEmail());
        jpaEntity.setTelefono(domain.getTelefono());
        jpaEntity.setNumeroDocumento(domain.getNumeroDocumento());
        jpaEntity.setTipoVehiculo(domain.getTipoVehiculo());
        jpaEntity.setMatriculaVehiculo(domain.getMatriculaVehiculo());
        jpaEntity.setDisponible(domain.getDisponible());
        jpaEntity.setActivo(domain.getActivo());
        jpaEntity.setEfectivoEnMano(domain.getEfectivoEnMano());
        jpaEntity.setTopeEfectivo(domain.getTopeEfectivo());
        
        return jpaEntity;
    }
}

