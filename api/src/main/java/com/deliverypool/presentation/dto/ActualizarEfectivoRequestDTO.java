package com.deliverypool.presentation.dto;

/**
 * DTO para actualizar el efectivo en mano de un repartidor
 */
public class ActualizarEfectivoRequestDTO {
    private Double monto;

    public Double getMonto() { return monto; }
    public void setMonto(Double monto) { this.monto = monto; }
}

