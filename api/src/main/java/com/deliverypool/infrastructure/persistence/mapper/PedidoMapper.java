package com.deliverypool.infrastructure.persistence.mapper;

import com.deliverypool.domain.model.Pedido;
import com.deliverypool.infrastructure.persistence.entity.PedidoJpaEntity;
import org.springframework.stereotype.Component;

/**
 * Mapper entre entidad de dominio y entidad JPA
 */
@Component
public class PedidoMapper {
    
    private final ComercioMapper comercioMapper;
    private final RepartidorMapper repartidorMapper;

    public PedidoMapper(ComercioMapper comercioMapper, RepartidorMapper repartidorMapper) {
        this.comercioMapper = comercioMapper;
        this.repartidorMapper = repartidorMapper;
    }
    
    public Pedido toDomain(PedidoJpaEntity entity) {
        return new Pedido(
                entity.getId(),
                entity.getDescripcion(),
                entity.getDireccionDestino(),
                entity.getEstado(),
                comercioMapper.toDomain(entity.getComercio()),
                entity.getRepartidor() != null ? repartidorMapper.toDomain(entity.getRepartidor()) : null,
                entity.getMonto(),
                entity.getFechaCreacion(),
                entity.getFechaAsignacion(),
                entity.getFechaEntrega(),
                entity.getNotas()
        );
    }

    public PedidoJpaEntity toEntity(Pedido domain) {
        return toEntity(domain, null);
    }

    public PedidoJpaEntity toEntity(Pedido domain, PedidoJpaEntity entity) {
        PedidoJpaEntity jpaEntity;
        if (entity == null) {
            jpaEntity = new PedidoJpaEntity();
        } else {
            jpaEntity = entity;
        }
        
        jpaEntity.setId(domain.getId());
        jpaEntity.setDescripcion(domain.getDescripcion());
        jpaEntity.setDireccionDestino(domain.getDireccionDestino());
        jpaEntity.setLatitudDestino(0.0); // Valor por defecto, no se usa por ahora
        jpaEntity.setLongitudDestino(0.0); // Valor por defecto, no se usa por ahora
        jpaEntity.setEstado(domain.getEstado());
        jpaEntity.setComercio(comercioMapper.toEntity(domain.getComercio()));
        jpaEntity.setRepartidor(domain.getRepartidor() != null ? repartidorMapper.toEntity(domain.getRepartidor()) : null);
        jpaEntity.setMonto(domain.getMonto());
        jpaEntity.setFechaCreacion(domain.getFechaCreacion());
        jpaEntity.setFechaAsignacion(domain.getFechaAsignacion());
        jpaEntity.setFechaEntrega(domain.getFechaEntrega());
        jpaEntity.setNotas(domain.getNotas());
        
        return jpaEntity;
    }
}

