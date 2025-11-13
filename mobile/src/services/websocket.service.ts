import { Client, IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { PedidoResponse } from '../types/pedido';
import { API_CONFIG } from '../config/api.config';

export class WebSocketService {
  private client: Client | null = null;
  private onPedidoCallback: ((pedido: PedidoResponse) => void) | null = null;

  connect(onPedido: (pedido: PedidoResponse) => void) {
    this.onPedidoCallback = onPedido;

    this.client = new Client({
      webSocketFactory: () => new SockJS(API_CONFIG.WS_URL),
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,

      onConnect: () => {
        console.log('✅ Conectado al WebSocket');

        // Suscribirse a nuevos pedidos
        this.client?.subscribe('/topic/pedidos', (message: IMessage) => {
          console.log('📦 Nuevo pedido:', message.body);
          const pedido: PedidoResponse = JSON.parse(message.body);
          this.onPedidoCallback?.(pedido);
        });

        // Suscribirse a actualizaciones
        this.client?.subscribe('/topic/pedidos/actualizacion', (message: IMessage) => {
          console.log('🔄 Actualización:', message.body);
          const pedido: PedidoResponse = JSON.parse(message.body);
          this.onPedidoCallback?.(pedido);
        });
      },

      onDisconnect: () => {
        console.log('❌ Desconectado del WebSocket');
      },

      onStompError: (frame) => {
        console.error('❌ Error STOMP:', frame.headers['message']);
      },

      debug: (str) => {
        // console.log('🔍 STOMP:', str);
      }
    });

    this.client.activate();
  }

  disconnect() {
    if (this.client) {
      this.client.deactivate();
      this.client = null;
    }
  }

  isConnected(): boolean {
    return this.client?.connected || false;
  }
}

export default new WebSocketService();

