package com.deliverypool.application.service;

import com.deliverypool.application.port.in.CambiarDisponibilidadUseCase;
import com.deliverypool.application.port.out.NotificacionPort;
import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.domain.model.Repartidor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Servicio de aplicación - Cambiar disponibilidad de repartidor
 */
@Service
@Transactional
public class CambiarDisponibilidadService implements CambiarDisponibilidadUseCase {
    
    private final RepartidorRepositoryPort repartidorRepository;
    private final PedidoRepositoryPort pedidoRepository;
    private final NotificacionPort notificacionPort;

    public CambiarDisponibilidadService(RepartidorRepositoryPort repartidorRepository,
                                        PedidoRepositoryPort pedidoRepository,
                                        NotificacionPort notificacionPort) {
        this.repartidorRepository = repartidorRepository;
        this.pedidoRepository = pedidoRepository;
        this.notificacionPort = notificacionPort;
    }

    @Override
    public Repartidor marcarDisponible(Long repartidorId) {
        Repartidor repartidor = repartidorRepository.findById(repartidorId)
                .orElseThrow(() -> new IllegalArgumentException("Repartidor no encontrado"));
        
        Repartidor repartidorDisponible = repartidor.marcarDisponible();
        Repartidor repartidorGuardado = repartidorRepository.guardar(repartidorDisponible);
        
        // Verificar que el repartidor realmente esté disponible antes de asignar
        // (re-consultar para asegurar que el estado se guardó correctamente)
        Repartidor repartidorVerificado = repartidorRepository.findById(repartidorId)
                .orElseThrow(() -> new IllegalArgumentException("Repartidor no encontrado después de guardar"));
        
        // Solo asignar si el repartidor sigue disponible y activo
        if (repartidorVerificado.getDisponible() && repartidorVerificado.getActivo()) {
            // Buscar pedidos pendientes y asignar uno automáticamente
            // Esto asegura que los pedidos creados sin repartidores disponibles
            // se asignen cuando alguien abra sesión
            List<Pedido> pedidosPendientes = pedidoRepository.buscarPendientes();
            
            // Obtener el repartidor más reciente para tener el efectivo actualizado
            // (puede haber cambiado si completó pedidos recientemente)
            Repartidor repartidorActualizado = repartidorRepository.findById(repartidorId)
                    .orElse(null);
            if (repartidorActualizado == null || 
                !repartidorActualizado.getDisponible() || 
                !repartidorActualizado.getActivo()) {
                return repartidorGuardado; // No asignar si el repartidor no está disponible
            }
            
            // Obtener pedidos ya asignados al repartidor (ASIGNADO o EN_CAMINO) para calcular efectivo total
            // Estos pedidos representan el efectivo que recibirá al completarlos
            List<Pedido> pedidosAsignados = pedidoRepository.buscarPorRepartidor(repartidorId);
            double montoPedidosAsignadosPrimitivo = pedidosAsignados.stream()
                    .filter(p -> p.getEstado() == EstadoPedido.ASIGNADO || p.getEstado() == EstadoPedido.EN_CAMINO)
                    .filter(p -> p.getMonto() != null)
                    .mapToDouble(Pedido::getMonto)
                    .sum();
            Double montoPedidosAsignados = montoPedidosAsignadosPrimitivo;
            
            // Buscar el primer pedido pendiente que el repartidor pueda aceptar
            for (Pedido pedidoPendiente : pedidosPendientes) {
                // Verificar que el monto del pedido sea válido
                if (pedidoPendiente.getMonto() == null || pedidoPendiente.getMonto() <= 0) {
                    continue; // Saltar pedidos con monto inválido
                }
                
                // La validación considera:
                // - efectivoEnMano: efectivo actual del repartidor (actualizado si completó pedidos)
                // - montoPedidosAsignados: efectivo que recibirá al completar pedidos pendientes
                // - montoPedido: efectivo que recibirá por este nuevo pedido
                // Total = efectivoEnMano + montoPedidosAsignados + montoPedido <= topeEfectivo
                if (repartidorActualizado.puedeAceptarPedido(pedidoPendiente.getMonto(), montoPedidosAsignados)) {
                    // Asignar el pedido
                    Pedido pedidoAsignado = pedidoPendiente.asignarRepartidor(repartidorActualizado);
                    Pedido pedidoGuardado = pedidoRepository.guardar(pedidoAsignado);
                    
                    // Notificar la asignación
                    notificacionPort.notificarActualizacionPedido(pedidoGuardado);
                    break; // Solo asignar un pedido
                }
            }
        }
        
        return repartidorGuardado;
    }

    @Override
    public Repartidor marcarNoDisponible(Long repartidorId) {
        Repartidor repartidor = repartidorRepository.findById(repartidorId)
                .orElseThrow(() -> new IllegalArgumentException("Repartidor no encontrado"));
        
        Repartidor repartidorNoDisponible = repartidor.marcarNoDisponible();
        return repartidorRepository.guardar(repartidorNoDisponible);
    }
}

