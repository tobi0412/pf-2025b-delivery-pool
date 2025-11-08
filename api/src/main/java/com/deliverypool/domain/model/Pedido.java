package com.deliverypool.domain.model;

import java.time.LocalDateTime;
import java.util.Objects;

/**
 * Entidad de dominio pura - Sin anotaciones de frameworks
 */
public class Pedido {
    private final Long id;
    private final String descripcion;
    private final String direccionDestino;
    private EstadoPedido estado;
    private final Comercio comercio;
    private Repartidor repartidor;
    private final Double monto;
    private final LocalDateTime fechaCreacion;
    private LocalDateTime fechaAsignacion;
    private LocalDateTime fechaEntrega;
    private final String notas;

    public Pedido(Long id, String descripcion, String direccionDestino, 
                  EstadoPedido estado, Comercio comercio, Repartidor repartidor,
                  Double monto, LocalDateTime fechaCreacion, LocalDateTime fechaAsignacion, 
                  LocalDateTime fechaEntrega, String notas) {
        this.id = id;
        this.descripcion = descripcion;
        this.direccionDestino = direccionDestino;
        this.estado = estado;
        this.comercio = comercio;
        this.repartidor = repartidor;
        this.monto = monto;
        this.fechaCreacion = fechaCreacion != null ? fechaCreacion : LocalDateTime.now();
        this.fechaAsignacion = fechaAsignacion;
        this.fechaEntrega = fechaEntrega;
        this.notas = notas;
    }

    public Pedido asignarRepartidor(Repartidor repartidor) {
        if (this.estado != EstadoPedido.PENDIENTE) {
            throw new IllegalArgumentException("Solo se pueden asignar repartidores a pedidos pendientes");
        }
        return new Pedido(this.id, this.descripcion, this.direccionDestino,
                EstadoPedido.ASIGNADO, this.comercio, repartidor, this.monto,
                this.fechaCreacion, LocalDateTime.now(), this.fechaEntrega, this.notas);
    }

    public Pedido marcarEnCamino() {
        if (this.estado != EstadoPedido.ASIGNADO) {
            throw new IllegalArgumentException("Solo se pueden marcar en camino pedidos asignados");
        }
        return new Pedido(this.id, this.descripcion, this.direccionDestino,
                EstadoPedido.EN_CAMINO, this.comercio, this.repartidor, this.monto,
                this.fechaCreacion, this.fechaAsignacion, this.fechaEntrega, this.notas);
    }

    public Pedido marcarEntregado() {
        if (this.estado != EstadoPedido.EN_CAMINO) {
            throw new IllegalArgumentException("Solo se pueden entregar pedidos en camino");
        }
        return new Pedido(this.id, this.descripcion, this.direccionDestino,
                EstadoPedido.ENTREGADO, this.comercio, this.repartidor, this.monto,
                this.fechaCreacion, this.fechaAsignacion, LocalDateTime.now(), this.notas);
    }

    public Pedido cancelar() {
        if (this.estado == EstadoPedido.ENTREGADO) {
            throw new IllegalArgumentException("No se pueden cancelar pedidos entregados");
        }
        return new Pedido(this.id, this.descripcion, this.direccionDestino,
                EstadoPedido.CANCELADO, this.comercio, this.repartidor, this.monto,
                this.fechaCreacion, this.fechaAsignacion, this.fechaEntrega, this.notas);
    }

    // Getters
    public Long getId() { return id; }
    public String getDescripcion() { return descripcion; }
    public String getDireccionDestino() { return direccionDestino; }
    public EstadoPedido getEstado() { return estado; }
    public Comercio getComercio() { return comercio; }
    public Repartidor getRepartidor() { return repartidor; }
    public Double getMonto() { return monto; }
    public LocalDateTime getFechaCreacion() { return fechaCreacion; }
    public LocalDateTime getFechaAsignacion() { return fechaAsignacion; }
    public LocalDateTime getFechaEntrega() { return fechaEntrega; }
    public String getNotas() { return notas; }

    // Setters para campos mutables
    public void setEstado(EstadoPedido estado) { this.estado = estado; }
    public void setRepartidor(Repartidor repartidor) { this.repartidor = repartidor; }
    public void setFechaAsignacion(LocalDateTime fechaAsignacion) { this.fechaAsignacion = fechaAsignacion; }
    public void setFechaEntrega(LocalDateTime fechaEntrega) { this.fechaEntrega = fechaEntrega; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Pedido pedido = (Pedido) o;
        return Objects.equals(id, pedido.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}

