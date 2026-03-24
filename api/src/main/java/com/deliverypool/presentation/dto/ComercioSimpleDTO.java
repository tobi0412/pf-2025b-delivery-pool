package com.deliverypool.presentation.dto;

/**
 * DTO simplificado de comercio
 */
public class ComercioSimpleDTO {
    private Long id;
    private String nombre;
    private String direccion;

    // Constructor por defecto (necesario para Jackson)
    public ComercioSimpleDTO() {
    }

    // Getters y Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getDireccion() { return direccion; }
    public void setDireccion(String direccion) { this.direccion = direccion; }
}

