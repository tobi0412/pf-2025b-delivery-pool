import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { OrderStatus, type OrderStatusType } from '../types/pedido';
import type { RouteInfo } from './pedido-map-view-state';

type Props = {
  pedidoStatus: OrderStatusType;
  routeInfo: RouteInfo | null;
};

export default function PedidoMapRouteInfoCard({ pedidoStatus, routeInfo }: Props) {
  if (!routeInfo) return null;

  const showSplit = pedidoStatus === OrderStatus.ASSIGNED && routeInfo.distance1 && routeInfo.distance2;
  return (
    <View style={styles.routeInfoCardBottom} pointerEvents="none">
      {showSplit ? (
        <>
          <View style={styles.routeInfoRow}>
            <View style={styles.routeInfoItem}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons name="map-marker-distance" size={18} color="#3b82f6" />
              </View>
              <View>
                <Text style={styles.routeInfoLabel}>Al local</Text>
                <Text style={styles.routeInfoValue}>{routeInfo.distance1}</Text>
                <Text style={styles.routeInfoSubValue}>{routeInfo.duration1}</Text>
              </View>
            </View>
            <View style={styles.routeInfoDivider} />
            <View style={styles.routeInfoItem}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons name="map-marker-distance" size={18} color="#f59e0b" />
              </View>
              <View>
                <Text style={styles.routeInfoLabel}>Al destino</Text>
                <Text style={styles.routeInfoValue}>{routeInfo.distance2}</Text>
                <Text style={styles.routeInfoSubValue}>{routeInfo.duration2}</Text>
              </View>
            </View>
          </View>
          {routeInfo.totalDistance ? (
            <View style={styles.totalRouteInfo}>
              <Text style={styles.totalRouteLabel}>
                Total: {routeInfo.totalDistance} · {routeInfo.totalDuration}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.routeInfoRow}>
          <View style={styles.routeInfoItem}>
            <View style={styles.iconContainer}>
              <MaterialCommunityIcons name="map-marker-distance" size={18} color="#8b5cf6" />
            </View>
            <View>
              <Text style={styles.routeInfoLabel}>Distancia</Text>
              <Text style={styles.routeInfoValue}>{routeInfo.totalDistance || 'N/A'}</Text>
            </View>
          </View>
          <View style={styles.routeInfoDivider} />
          <View style={styles.routeInfoItem}>
            <View style={styles.iconContainer}>
              <MaterialCommunityIcons name="clock-outline" size={18} color="#f59e0b" />
            </View>
            <View>
              <Text style={styles.routeInfoLabel}>Tiempo est.</Text>
              <Text style={styles.routeInfoValue}>{routeInfo.totalDuration || 'N/A'}</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  routeInfoCardBottom: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(255,255,255,0.96)',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.12)',
  },
  routeInfoRow: {
    flexDirection: 'row',
  },
  routeInfoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  routeInfoDivider: {
    width: 1,
    backgroundColor: '#e5e7eb',
    marginHorizontal: 8,
  },
  routeInfoLabel: {
    fontSize: 10,
    color: '#6b7280',
    marginBottom: 2,
  },
  routeInfoValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  routeInfoSubValue: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  totalRouteInfo: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  totalRouteLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2c3e50',
    textAlign: 'center',
  },
});
