package com.deliverypool.presentation.dto;

import java.time.LocalDateTime;

/**
 * DTO de respuesta para un pedido
 */
public class PedidoResponseDTO {
    private Long id;
    private String descripcion;
    private String direccionDestino;
    private String estado;
    private ComercioSimpleDTO comercio;
    private RepartidorSimpleDTO repartidor;
    private Double monto;
    private LocalDateTime fechaCreacion;
    private LocalDateTime fechaAsignacion;
    private LocalDateTime fechaEntrega;
    private String notas;

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getDescripcion() { return descripcion; }
    public void setDescripcion(String descripcion) { this.descripcion = descripcion; }

    public String getDireccionDestino() { return direccionDestino; }
    public void setDireccionDestino(String direccionDestino) { this.direccionDestino = direccionDestino; }

    public String getEstado() { return estado; }
    public void setEstado(String estado) { this.estado = estado; }

    public ComercioSimpleDTO getComercio() { return comercio; }
    public void setComercio(ComercioSimpleDTO comercio) { this.comercio = comercio; }

    public RepartidorSimpleDTO getRepartidor() { return repartidor; }
    public void setRepartidor(RepartidorSimpleDTO repartidor) { this.repartidor = repartidor; }

    public Double getMonto() { return monto; }
    public void setMonto(Double monto) { this.monto = monto; }

    public LocalDateTime getFechaCreacion() { return fechaCreacion; }
    public void setFechaCreacion(LocalDateTime fechaCreacion) { this.fechaCreacion = fechaCreacion; }

    public LocalDateTime getFechaAsignacion() { return fechaAsignacion; }
    public void setFechaAsignacion(LocalDateTime fechaAsignacion) { this.fechaAsignacion = fechaAsignacion; }

    public LocalDateTime getFechaEntrega() { return fechaEntrega; }
    public void setFechaEntrega(LocalDateTime fechaEntrega) { this.fechaEntrega = fechaEntrega; }

    public String getNotas() { return notas; }
    public void setNotas(String notas) { this.notas = notas; }
}

