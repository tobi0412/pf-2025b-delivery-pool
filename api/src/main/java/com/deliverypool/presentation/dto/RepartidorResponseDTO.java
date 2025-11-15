package com.deliverypool.presentation.dto;

/**
 * DTO de respuesta completo para un repartidor
 */
public class RepartidorResponseDTO {
    private Long id;
    private String nombre;
    private String apellido;
    private String email;
    private String telefono;
    private String numeroDocumento;
    private String tipoVehiculo;
    private String matriculaVehiculo;
    private Boolean disponible;
    private Boolean activo;
    private Double efectivoEnMano;
    private Double topeEfectivo;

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

    public String getTipoVehiculo() { return tipoVehiculo; }
    public void setTipoVehiculo(String tipoVehiculo) { this.tipoVehiculo = tipoVehiculo; }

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

