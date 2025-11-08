package com.deliverypool.infrastructure.adapter.websocket;

import com.deliverypool.application.port.out.NotificacionPort;
import com.deliverypool.domain.model.Pedido;
import com.deliverypool.presentation.mapper.PedidoDTOMapper;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

/**
 * Adaptador WebSocket - Implementa el puerto de notificaciones
 */
@Component
public class WebSocketNotificationAdapter implements NotificacionPort {

    private final SimpMessagingTemplate messagingTemplate;
    private final PedidoDTOMapper dtoMapper;

    public WebSocketNotificationAdapter(SimpMessagingTemplate messagingTemplate, PedidoDTOMapper dtoMapper) {
        this.messagingTemplate = messagingTemplate;
        this.dtoMapper = dtoMapper;
    }

    @Override
    public void notificarNuevoPedido(Pedido pedido) {
        var dto = dtoMapper.toDTO(pedido);
        messagingTemplate.convertAndSend("/topic/pedidos", dto);
        System.out.println("✅ Notificación enviada: Nuevo pedido #" + pedido.getId());
    }

    @Override
    public void notificarActualizacionPedido(Pedido pedido) {
        var dto = dtoMapper.toDTO(pedido);
        messagingTemplate.convertAndSend("/topic/pedidos/actualizacion", dto);
        System.out.println("✅ Notificación enviada: Actualización pedido #" + pedido.getId());
    }
}

