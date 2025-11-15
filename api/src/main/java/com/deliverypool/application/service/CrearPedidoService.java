package com.deliverypool.application.service;

import com.deliverypool.application.port.in.CrearPedidoCommand;
import com.deliverypool.application.port.in.CrearPedidoUseCase;
import com.deliverypool.application.port.out.ComercioRepositoryPort;
import com.deliverypool.application.port.out.NotificacionPort;
import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.exception.ComercioNotFoundException;
import com.deliverypool.domain.model.Comercio;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.domain.model.Repartidor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Servicio de aplicación - Implementa el caso de uso de crear pedido
 */
@Service
@Transactional
public class CrearPedidoService implements CrearPedidoUseCase {

    private final PedidoRepositoryPort pedidoRepository;
    private final ComercioRepositoryPort comercioRepository;
    private final RepartidorRepositoryPort repartidorRepository;
    private final NotificacionPort notificacionPort;

    public CrearPedidoService(PedidoRepositoryPort pedidoRepository,
                              ComercioRepositoryPort comercioRepository,
                              RepartidorRepositoryPort repartidorRepository,
                              NotificacionPort notificacionPort) {
        this.pedidoRepository = pedidoRepository;
        this.comercioRepository = comercioRepository;
        this.repartidorRepository = repartidorRepository;
        this.notificacionPort = notificacionPort;
    }

    @Override
    public Pedido ejecutar(CrearPedidoCommand command) {
        // Buscar el comercio
        Comercio comercio = comercioRepository.buscarPorId(command.getComercioId());
        if (comercio == null) {
            throw new ComercioNotFoundException(command.getComercioId());
        }

        // Buscar un repartidor disponible automáticamente
        // Si no hay repartidores disponibles, el pedido queda PENDIENTE
        // y se asignará automáticamente cuando un repartidor abra sesión
        var repartidoresDisponibles = repartidorRepository.buscarDisponibles();
        Repartidor repartidorAsignado = null;
        EstadoPedido estadoInicial = EstadoPedido.PENDIENTE;
        LocalDateTime fechaAsignacion = null;

        if (!repartidoresDisponibles.isEmpty()) {
            // Buscar un repartidor disponible que pueda aceptar el pedido
            // (verificando que no supere el tope de efectivo)
            for (Repartidor repartidorCandidato : repartidoresDisponibles) {
                Repartidor repartidorVerificado = repartidorRepository.findById(repartidorCandidato.getId())
                        .orElse(null);
                
                // Verificar que el repartidor siga disponible y activo
                if (repartidorVerificado != null && 
                    repartidorVerificado.getDisponible() && 
                    repartidorVerificado.getActivo()) {
                    
                    // Verificar que el monto del pedido sea válido
                    if (command.getMonto() == null || command.getMonto() <= 0) {
                        continue; // Saltar este repartidor si el monto no es válido
                    }
                    
                    // Obtener el repartidor más reciente de la base de datos para tener el efectivo actualizado
                    // (puede haber cambiado si completó pedidos recientemente)
                    Repartidor repartidorActualizado = repartidorRepository.findById(repartidorVerificado.getId())
                            .orElse(null);
                    if (repartidorActualizado == null || 
                        !repartidorActualizado.getDisponible() || 
                        !repartidorActualizado.getActivo()) {
                        continue; // Saltar este repartidor si no está disponible o activo
                    }
                    
                    // Obtener pedidos ya asignados al repartidor (ASIGNADO o EN_CAMINO)
                    // Estos pedidos representan el efectivo que recibirá al completarlos
                    List<Pedido> pedidosAsignados = pedidoRepository.buscarPorRepartidor(repartidorActualizado.getId());
                    double montoPedidosAsignadosPrimitivo = pedidosAsignados.stream()
                            .filter(p -> p.getEstado() == EstadoPedido.ASIGNADO || p.getEstado() == EstadoPedido.EN_CAMINO)
                            .filter(p -> p.getMonto() != null)
                            .mapToDouble(Pedido::getMonto)
                            .sum();
                    Double montoPedidosAsignados = montoPedidosAsignadosPrimitivo;
                    
                    // Verificar si puede aceptar el pedido sin superar el tope
                    // La validación considera:
                    // - efectivoEnMano: efectivo actual del repartidor
                    // - montoPedidosAsignados: efectivo que recibirá al completar pedidos pendientes
                    // - montoPedido: efectivo que recibirá por este nuevo pedido
                    // Total = efectivoEnMano + montoPedidosAsignados + montoPedido <= topeEfectivo
                    if (repartidorActualizado.puedeAceptarPedido(command.getMonto(), montoPedidosAsignados)) {
                        repartidorAsignado = repartidorActualizado;
                        estadoInicial = EstadoPedido.ASIGNADO;
                        fechaAsignacion = LocalDateTime.now();
                        break; // Asignar al primer repartidor que pueda aceptarlo
                    }
                }
            }
        }

        // Crear el pedido con lógica de dominio
        Pedido nuevoPedido = new Pedido(
                null, // id
                command.getDescripcion(),
                command.getDireccionDestino(),
                estadoInicial,
                comercio,
                repartidorAsignado, // null si no hay repartidores disponibles
                command.getMonto(),
                LocalDateTime.now(), // fechaCreacion
                fechaAsignacion, // null si no se asignó automáticamente
                null, // fechaEntrega
                command.getNotas()
        );

        // Guardar en la base de datos
        Pedido pedidoGuardado = pedidoRepository.guardar(nuevoPedido);

        // Notificar a los repartidores (WebSocket)
        notificacionPort.notificarNuevoPedido(pedidoGuardado);

        return pedidoGuardado;
    }
}

