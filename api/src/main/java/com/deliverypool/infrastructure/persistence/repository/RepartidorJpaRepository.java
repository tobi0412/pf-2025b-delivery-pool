package com.deliverypool.infrastructure.persistence.repository;

import com.deliverypool.infrastructure.persistence.entity.RepartidorJpaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Repositorio JPA de Spring Data
 */
@Repository
public interface RepartidorJpaRepository extends JpaRepository<RepartidorJpaEntity, Long> {
    Optional<RepartidorJpaEntity> findByEmail(String email);
    List<RepartidorJpaEntity> findByDisponibleTrueAndActivoTrue();
}

