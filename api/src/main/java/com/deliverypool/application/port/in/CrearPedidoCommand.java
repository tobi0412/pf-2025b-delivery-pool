package com.deliverypool.application.port.in;

/**
 * Comando para crear un pedido
 */
public class CrearPedidoCommand {
    private final String descripcion;
    private final String direccionDestino;
    private final Long comercioId;
    private final Double monto;
    private final String notas;

    public CrearPedidoCommand(String descripcion, String direccionDestino,
                              Long comercioId, Double monto, String notas) {
        this.descripcion = descripcion;
        this.direccionDestino = direccionDestino;
        this.comercioId = comercioId;
        this.monto = monto;
        this.notas = notas;
    }

    public String getDescripcion() { return descripcion; }
    public String getDireccionDestino() { return direccionDestino; }
    public Long getComercioId() { return comercioId; }
    public Double getMonto() { return monto; }
    public String getNotas() { return notas; }
}

