package com.deliverypool.infrastructure.persistence.repository;

import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.infrastructure.persistence.entity.PedidoJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Repositorio JPA de Spring Data
 */
@Repository
public interface PedidoJpaRepository extends JpaRepository<PedidoJpaEntity, Long> {
    
    List<PedidoJpaEntity> findByEstado(EstadoPedido estado);
    
    List<PedidoJpaEntity> findByComercioId(Long comercioId);
    
    List<PedidoJpaEntity> findByRepartidorId(Long repartidorId);
    
    @Query("SELECT p FROM PedidoJpaEntity p WHERE p.estado = 'PENDIENTE' ORDER BY p.fechaCreacion ASC")
    List<PedidoJpaEntity> findPedidosPendientes();
}

