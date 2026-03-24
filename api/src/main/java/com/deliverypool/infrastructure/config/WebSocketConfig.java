package com.deliverypool.infrastructure.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * Configuración de infraestructura - WebSocket
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        // Habilita un message broker simple en memoria
        config.enableSimpleBroker("/topic", "/queue");
        
        // Prefijo para mensajes destinados a métodos anotados con @MessageMapping
        config.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Registra el endpoint /ws para conexiones WebSocket
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*") // Para desarrollo; en producción, especificar origins exactos
                .withSockJS(); // Habilita fallback SockJS para navegadores sin WebSocket
        
        // También sin SockJS para clientes nativos
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");
    }
}

