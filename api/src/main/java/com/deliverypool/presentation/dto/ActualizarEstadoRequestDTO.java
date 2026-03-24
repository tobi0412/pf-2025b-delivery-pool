package com.deliverypool.presentation.dto;

/**
 * DTO para actualizar el estado de un pedido
 */
public class ActualizarEstadoRequestDTO {
    private String estado;
    private Long repartidorId;

    // Getters y Setters
    public String getEstado() { return estado; }
    public void setEstado(String estado) { this.estado = estado; }

    public Long getRepartidorId() { return repartidorId; }
    public void setRepartidorId(Long repartidorId) { this.repartidorId = repartidorId; }
}

