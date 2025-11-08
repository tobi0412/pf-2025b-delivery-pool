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
                
                pedidoActualizado = pedido.asignarRepartidor(repartidor);
                break;
                
            case EN_CAMINO:
                pedidoActualizado = pedido.marcarEnCamino();
                break;
                
            case ENTREGADO:
                pedidoActualizado = pedido.marcarEntregado();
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

