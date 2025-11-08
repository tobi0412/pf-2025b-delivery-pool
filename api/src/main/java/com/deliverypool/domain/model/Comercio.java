package com.deliverypool.domain.model;

import java.util.Objects;

/**
 * Entidad de dominio pura - Sin anotaciones de frameworks
 */
public class Comercio {
    private final Long id;
    private final String nombre;
    private final String email;
    private final String direccion;
    private final String telefono;
    private final Boolean activo;

    public Comercio(Long id, String nombre, String email, String direccion, 
                    String telefono, Boolean activo) {
        // Validaciones
        if (nombre == null || nombre.trim().isEmpty()) {
            throw new IllegalArgumentException("El nombre del comercio no puede estar vacío");
        }
        if (email == null || !email.contains("@")) {
            throw new IllegalArgumentException("Email inválido");
        }

        this.id = id;
        this.nombre = nombre;
        this.email = email;
        this.direccion = direccion;
        this.telefono = telefono;
        this.activo = activo != null ? activo : true;
    }

    public Comercio desactivar() {
        return new Comercio(this.id, this.nombre, this.email, this.direccion, 
                this.telefono, false);
    }

    public Comercio activar() {
        return new Comercio(this.id, this.nombre, this.email, this.direccion, 
                this.telefono, true);
    }

    // Getters
    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getEmail() { return email; }
    public String getDireccion() { return direccion; }
    public String getTelefono() { return telefono; }
    public Boolean getActivo() { return activo; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Comercio comercio = (Comercio) o;
        return Objects.equals(id, comercio.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}

