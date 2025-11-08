package com.deliverypool.infrastructure.persistence.entity;

import com.deliverypool.domain.model.EstadoPedido;
import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Entidad JPA para persistencia - Con anotaciones de Spring Data
 */
@Entity
@Table(name = "pedidos")
public class PedidoJpaEntity {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(nullable = false)
    private String descripcion;
    
    @Column(nullable = false)
    private String direccionDestino;
    
    @Column(name = "latitud_destino", nullable = true)
    private Double latitudDestino;
    
    @Column(name = "longitud_destino", nullable = true)
    private Double longitudDestino;
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EstadoPedido estado;
    
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "comercio_id", nullable = false)
    private ComercioJpaEntity comercio;
    
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "repartidor_id")
    private RepartidorJpaEntity repartidor;
    
    @Column(nullable = false)
    private Double monto;
    
    @Column(nullable = false)
    private LocalDateTime fechaCreacion;
    
    @Column
    private LocalDateTime fechaAsignacion;
    
    @Column
    private LocalDateTime fechaEntrega;
    
    @Column
    private String notas;

    // Constructor vacío requerido por JPA
    public PedidoJpaEntity() {
        this.fechaCreacion = LocalDateTime.now();
    }

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getDescripcion() { return descripcion; }
    public void setDescripcion(String descripcion) { this.descripcion = descripcion; }

    public String getDireccionDestino() { return direccionDestino; }
    public void setDireccionDestino(String direccionDestino) { this.direccionDestino = direccionDestino; }

    public Double getLatitudDestino() { return latitudDestino; }
    public void setLatitudDestino(Double latitudDestino) { this.latitudDestino = latitudDestino; }

    public Double getLongitudDestino() { return longitudDestino; }
    public void setLongitudDestino(Double longitudDestino) { this.longitudDestino = longitudDestino; }

    public EstadoPedido getEstado() { return estado; }
    public void setEstado(EstadoPedido estado) { this.estado = estado; }

    public ComercioJpaEntity getComercio() { return comercio; }
    public void setComercio(ComercioJpaEntity comercio) { this.comercio = comercio; }

    public RepartidorJpaEntity getRepartidor() { return repartidor; }
    public void setRepartidor(RepartidorJpaEntity repartidor) { this.repartidor = repartidor; }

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

