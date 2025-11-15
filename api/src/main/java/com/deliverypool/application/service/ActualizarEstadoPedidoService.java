package com.deliverypool.application.service;

import com.deliverypool.application.port.in.ActualizarEstadoCommand;
import com.deliverypool.application.port.in.ActualizarEstadoPedidoUseCase;
import com.deliverypool.application.port.out.NotificacionPort;
import com.deliverypool.application.port.out.PedidoRepositoryPort;
import com.deliverypool.application.port.out.RepartidorRepositoryPort;
import com.deliverypool.domain.exception.PedidoNotFoundException;
import com.deliverypool.domain.exception.RepartidorNotFoundException;
import com.deliverypool.domain.model.EstadoPedido;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.domain.model.Repartidor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Servicio de aplicación - Implementa el caso de uso de actualizar estado
 */
@Service
@Transactional
public class ActualizarEstadoPedidoService implements ActualizarEstadoPedidoUseCase {

    private final PedidoRepositoryPort pedidoRepository;
    private final RepartidorRepositoryPort repartidorRepository;
    private final NotificacionPort notificacionPort;

    public ActualizarEstadoPedidoService(PedidoRepositoryPort pedidoRepository,
                                         RepartidorRepositoryPort repartidorRepository,
                                         NotificacionPort notificacionPort) {
        this.pedidoRepository = pedidoRepository;
        this.repartidorRepository = repartidorRepository;
        this.notificacionPort = notificacionPort;
    }

    @Override
    public Pedido ejecutar(ActualizarEstadoCommand command) {
        // Buscar el pedido
        Pedido pedido = pedidoRepository.buscarPorId(command.getPedidoId());
        if (pedido == null) {
            throw new PedidoNotFoundException(command.getPedidoId());
        }

        // Aplicar lógica de dominio según el estado
        Pedido pedidoActualizado;
        switch (command.getNuevoEstado()) {
            case ASIGNADO:
                Long repartidorId = command.getRepartidorId();
                if (repartidorId == null) {
                    throw new IllegalArgumentException("Se requiere repartidorId para asignar");
                }
                
                Repartidor repartidor = repartidorRepository.buscarPorId(repartidorId);
                if (repartidor == null) {
                    throw new RepartidorNotFoundException(repartidorId);
                }
                
                // Verificar que el monto del pedido sea válido
                if (pedido.getMonto() == null || pedido.getMonto() <= 0) {
                    throw new IllegalArgumentException("El monto del pedido no es válido");
                }
                
                // Verificar que el repartidor pueda aceptar el pedido sin superar el tope
                List<Pedido> pedidosAsignados = pedidoRepository.buscarPorRepartidor(repartidorId);
                double montoPedidosAsignadosPrimitivo = pedidosAsignados.stream()
                        .filter(p -> (p.getEstado() == EstadoPedido.ASIGNADO || p.getEstado() == EstadoPedido.EN_CAMINO) 
                                && !p.getId().equals(pedido.getId())) // Excluir el pedido actual
                        .filter(p -> p.getMonto() != null)
                        .mapToDouble(Pedido::getMonto)
                        .sum();
                Double montoPedidosAsignados = montoPedidosAsignadosPrimitivo;
                
                if (!repartidor.puedeAceptarPedido(pedido.getMonto(), montoPedidosAsignados)) {
                    throw new IllegalArgumentException("El repartidor no puede aceptar el pedido: superaría el tope de efectivo");
                }
                
                pedidoActualizado = pedido.asignarRepartidor(repartidor);
                break;
                
            case EN_CAMINO:
                pedidoActualizado = pedido.marcarEnCamino();
                break;
                
            case ENTREGADO:
                pedidoActualizado = pedido.marcarEntregado();
                // Actualizar el efectivo del repartidor al entregar el pedido
                // IMPORTANTE: Actualizar el efectivo ANTES de guardar el pedido para que
                // la siguiente asignación use el efectivo actualizado
                if (pedidoActualizado.getRepartidor() != null && pedidoActualizado.getMonto() != null) {
                    Repartidor repartidorEntrega = pedidoActualizado.getRepartidor();
                    // Obtener el repartidor actualizado de la base de datos
                    Repartidor repartidorActual = repartidorRepository.buscarPorId(repartidorEntrega.getId());
                    if (repartidorActual != null && pedidoActualizado.getMonto() > 0) {
                        // Actualizar el efectivo sumando el monto del pedido entregado
                        Repartidor repartidorActualizado = repartidorActual.agregarEfectivo(pedidoActualizado.getMonto());
                        // Guardar el repartidor con el efectivo actualizado
                        repartidorRepository.guardar(repartidorActualizado);
                    }
                }
                break;
                
            case CANCELADO:
                pedidoActualizado = pedido.cancelar();
                break;
                
            case PENDIENTE:
            default:
                pedidoActualizado = pedido; // No hay transición a pendiente
                break;
        }

        // Guardar
        Pedido pedidoGuardado = pedidoRepository.guardar(pedidoActualizado);

        // Notificar actualización
        notificacionPort.notificarActualizacionPedido(pedidoGuardado);

        return pedidoGuardado;
    }
}

