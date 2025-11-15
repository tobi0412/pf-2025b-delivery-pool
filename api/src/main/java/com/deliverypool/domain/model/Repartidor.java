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
    private final Double efectivoEnMano;
    private final Double topeEfectivo;

    public Repartidor(Long id, String nombre, String apellido, String email, String telefono,
                      String numeroDocumento, TipoVehiculo tipoVehiculo, String matriculaVehiculo,
                      Boolean disponible, Boolean activo, Double efectivoEnMano, Double topeEfectivo) {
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
        this.disponible = disponible != null ? disponible : false; // Por defecto no disponible
        this.activo = activo != null ? activo : true;
        this.efectivoEnMano = efectivoEnMano != null ? efectivoEnMano : 0.0;
        this.topeEfectivo = topeEfectivo != null ? topeEfectivo : 150.0;
    }

    public Repartidor marcarDisponible() {
        return new Repartidor(this.id, this.nombre, this.apellido, this.email, this.telefono,
                this.numeroDocumento, this.tipoVehiculo, this.matriculaVehiculo, true, this.activo,
                this.efectivoEnMano, this.topeEfectivo);
    }

    public Repartidor marcarNoDisponible() {
        return new Repartidor(this.id, this.nombre, this.apellido, this.email, this.telefono,
                this.numeroDocumento, this.tipoVehiculo, this.matriculaVehiculo, false, this.activo,
                this.efectivoEnMano, this.topeEfectivo);
    }

    public Repartidor actualizarEfectivo(Double nuevoEfectivo) {
        if (nuevoEfectivo < 0) {
            throw new IllegalArgumentException("El efectivo no puede ser negativo");
        }
        return new Repartidor(this.id, this.nombre, this.apellido, this.email, this.telefono,
                this.numeroDocumento, this.tipoVehiculo, this.matriculaVehiculo, this.disponible,
                this.activo, nuevoEfectivo, this.topeEfectivo);
    }

    public Repartidor agregarEfectivo(Double monto) {
        if (monto <= 0) {
            throw new IllegalArgumentException("El monto a agregar debe ser positivo");
        }
        return actualizarEfectivo(this.efectivoEnMano + monto);
    }

    public boolean alcanzaTopeEfectivo() {
        return this.efectivoEnMano >= this.topeEfectivo;
    }

    public Double porcentajeTopeAlcanzado() {
        if (this.topeEfectivo == 0) return 0.0;
        return (this.efectivoEnMano / this.topeEfectivo) * 100;
    }

    /**
     * Verifica si el repartidor puede aceptar un pedido considerando el tope de efectivo
     * @param montoPedido el monto del pedido a verificar
     * @param montoPedidosAsignados el monto total de pedidos ya asignados (ASIGNADO o EN_CAMINO)
     * @return true si puede aceptar el pedido sin superar el tope
     */
    public boolean puedeAceptarPedido(Double montoPedido, Double montoPedidosAsignados) {
        if (montoPedido == null || montoPedido <= 0) {
            return false;
        }
        if (this.topeEfectivo == null || this.topeEfectivo <= 0) {
            return false; // Sin tope definido, no puede aceptar
        }
        
        Double efectivoActual = this.efectivoEnMano != null ? this.efectivoEnMano : 0.0;
        Double montoAsignados = montoPedidosAsignados != null ? montoPedidosAsignados : 0.0;
        Double efectivoTotal = efectivoActual + montoAsignados + montoPedido;
        
        // Verificar que el efectivo total NO supere el tope (debe ser estrictamente menor o igual)
        // Si efectivoTotal > topeEfectivo, entonces NO puede aceptar
        boolean puedeAceptar = efectivoTotal.compareTo(this.topeEfectivo) <= 0;
        return puedeAceptar;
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
    public Double getEfectivoEnMano() { return efectivoEnMano; }
    public Double getTopeEfectivo() { return topeEfectivo; }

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

