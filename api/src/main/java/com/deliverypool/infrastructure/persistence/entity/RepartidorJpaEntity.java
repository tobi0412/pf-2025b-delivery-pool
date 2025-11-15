package com.deliverypool.infrastructure.persistence.entity;

import com.deliverypool.domain.model.TipoVehiculo;
import jakarta.persistence.*;

/**
 * Entidad JPA para persistencia - Con anotaciones de Spring Data
 */
@Entity
@Table(name = "repartidores")
public class RepartidorJpaEntity {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(nullable = false)
    private String nombre;
    
    @Column(nullable = false)
    private String apellido;
    
    @Column(nullable = false, unique = true)
    private String email;
    
    @Column(nullable = false)
    private String telefono;
    
    @Column(nullable = false)
    private String numeroDocumento;
    
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoVehiculo tipoVehiculo;
    
    @Column(nullable = false)
    private String matriculaVehiculo;
    
    @Column(nullable = false)
    private Boolean disponible;
    
    @Column(nullable = false)
    private Boolean activo;

    @Column(nullable = false)
    private Double efectivoEnMano;

    @Column(nullable = false)
    private Double topeEfectivo;

    // Constructor vacío requerido por JPA
    public RepartidorJpaEntity() {
        this.disponible = false; // Por defecto no disponible hasta que abran la app
        this.activo = true;
        this.efectivoEnMano = 0.0;
        this.topeEfectivo = 150.0;
    }

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getApellido() { return apellido; }
    public void setApellido(String apellido) { this.apellido = apellido; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getTelefono() { return telefono; }
    public void setTelefono(String telefono) { this.telefono = telefono; }

    public String getNumeroDocumento() { return numeroDocumento; }
    public void setNumeroDocumento(String numeroDocumento) { this.numeroDocumento = numeroDocumento; }

    public TipoVehiculo getTipoVehiculo() { return tipoVehiculo; }
    public void setTipoVehiculo(TipoVehiculo tipoVehiculo) { this.tipoVehiculo = tipoVehiculo; }

    public String getMatriculaVehiculo() { return matriculaVehiculo; }
    public void setMatriculaVehiculo(String matriculaVehiculo) { this.matriculaVehiculo = matriculaVehiculo; }

    public Boolean getDisponible() { return disponible; }
    public void setDisponible(Boolean disponible) { this.disponible = disponible; }

    public Boolean getActivo() { return activo; }
    public void setActivo(Boolean activo) { this.activo = activo; }

    public Double getEfectivoEnMano() { return efectivoEnMano; }
    public void setEfectivoEnMano(Double efectivoEnMano) { this.efectivoEnMano = efectivoEnMano; }

    public Double getTopeEfectivo() { return topeEfectivo; }
    public void setTopeEfectivo(Double topeEfectivo) { this.topeEfectivo = topeEfectivo; }
}

