package com.deliverypool.domain.model;

import java.util.Objects;

/**
 * Entidad de dominio pura - Sin anotaciones de frameworks
 */
public class Repartidor {
    private final Long id;
    private final String nombre;
    private final String apellido;
    private final String email;
    private final String telefono;
    private final String numeroDocumento;
    private final TipoVehiculo tipoVehiculo;
    private final String matriculaVehiculo;
    private final Boolean disponible;
    private final Boolean activo;

    public Repartidor(Long id, String nombre, String apellido, String email, String telefono,
                      String numeroDocumento, TipoVehiculo tipoVehiculo, String matriculaVehiculo,
                      Boolean disponible, Boolean activo) {
        // Validaciones
        if (nombre == null || nombre.trim().isEmpty()) {
            throw new IllegalArgumentException("El nombre no puede estar vacío");
        }
        if (apellido == null || apellido.trim().isEmpty()) {
            throw new IllegalArgumentException("El apellido no puede estar vacío");
        }
        if (email == null || !email.contains("@")) {
            throw new IllegalArgumentException("Email inválido");
        }

        this.id = id;
        this.nombre = nombre;
        this.apellido = apellido;
        this.email = email;
        this.telefono = telefono;
        this.numeroDocumento = numeroDocumento;
        this.tipoVehiculo = tipoVehiculo;
        this.matriculaVehiculo = matriculaVehiculo;
        this.disponible = disponible != null ? disponible : true;
        this.activo = activo != null ? activo : true;
    }

    public Repartidor marcarDisponible() {
        return new Repartidor(this.id, this.nombre, this.apellido, this.email, this.telefono,
                this.numeroDocumento, this.tipoVehiculo, this.matriculaVehiculo, true, this.activo);
    }

    public Repartidor marcarNoDisponible() {
        return new Repartidor(this.id, this.nombre, this.apellido, this.email, this.telefono,
                this.numeroDocumento, this.tipoVehiculo, this.matriculaVehiculo, false, this.activo);
    }

    public String nombreCompleto() {
        return nombre + " " + apellido;
    }

    // Getters
    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getApellido() { return apellido; }
    public String getEmail() { return email; }
    public String getTelefono() { return telefono; }
    public String getNumeroDocumento() { return numeroDocumento; }
    public TipoVehiculo getTipoVehiculo() { return tipoVehiculo; }
    public String getMatriculaVehiculo() { return matriculaVehiculo; }
    public Boolean getDisponible() { return disponible; }
    public Boolean getActivo() { return activo; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Repartidor that = (Repartidor) o;
        return Objects.equals(id, that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}

