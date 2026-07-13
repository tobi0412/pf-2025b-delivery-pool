import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import OpacityPressable from '../../components/OpacityPressable';
import PoolJoinEntryCard from '../../components/PoolJoinEntryCard';
import RiderShiftTurnoCard from '../../components/RiderShiftTurnoCard';
import type { PoolJoinRequest } from '../../types/pool-discovery';
import { riderCashAmount, riderCashLimit } from '../../types/repartidor';
import type { RepartidorResponse } from '../../types/repartidor';
import { riderUi } from '../../theme/rider-ui';
import { formatMoney } from '../../utils/money';

type PedidosHomeBlocksProps = {
  repartidor: RepartidorResponse | null;
  enPool: boolean;
  activeJoinRequest: PoolJoinRequest | null;
  inviteInput: string;
  onInviteInputChange: (value: string) => void;
  onExplorePools: () => void;
  onJoinInvite: () => void;
  onOpenMiPool: () => void;
  onLiquidarEfectivo: () => void;
  onShiftChanged: () => void;
};

export default function PedidosHomeBlocks({
  repartidor,
  enPool,
  activeJoinRequest,
  inviteInput,
  onInviteInputChange,
  onExplorePools,
  onJoinInvite,
  onOpenMiPool,
  onLiquidarEfectivo,
  onShiftChanged,
}: PedidosHomeBlocksProps) {
  return (
    <>
      <View style={styles.cashBalanceCard}>
        <View style={styles.cashIconContainer}>
          <MaterialCommunityIcons name="wallet" size={24} color={riderUi.accent} />
        </View>
        <View style={styles.cashInfo}>
          <Text style={styles.cashLabel}>Efectivo en Mano</Text>
          <Text style={styles.cashAmount}>
            {formatMoney(riderCashAmount(repartidor))} / {formatMoney(riderCashLimit(repartidor))}
          </Text>
        </View>
        <OpacityPressable style={styles.updateCashBtn} onPress={onLiquidarEfectivo}>
          <Text style={styles.updateCashBtnText}>Rendir</Text>
        </OpacityPressable>
      </View>

      {!enPool && !activeJoinRequest ? (
        <PoolJoinEntryCard
          inviteInput={inviteInput}
          onInviteInputChange={onInviteInputChange}
          onExplore={onExplorePools}
          onJoinInvite={onJoinInvite}
          blocked={repartidor?.pool_join_blocked === true}
        />
      ) : null}

      {enPool && repartidor?.cash_settlement_blocked ? (
        <OpacityPressable style={styles.blockedBanner} onPress={onOpenMiPool}>
          <Ionicons name="warning-outline" size={18} color="#b91c1c" />
          <Text style={styles.blockedBannerText}>
            Liquidación de efectivo bloqueada. No recibirás pedidos hasta regularizar. Tocá para
            ver detalles.
          </Text>
        </OpacityPressable>
      ) : null}

      {enPool && !repartidor?.cash_settlement_blocked ? (
        <RiderShiftTurnoCard poolId={repartidor?.pool_id} onShiftChanged={onShiftChanged} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  cashBalanceCard: {
    flexDirection: 'row',
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    alignItems: 'center',
    marginBottom: 12,
    ...riderUi.shadow,
  },
  cashIconContainer: {
    backgroundColor: riderUi.accentSoft,
    padding: 10,
    borderRadius: 12,
    marginRight: 12,
  },
  cashInfo: {
    flex: 1,
  },
  cashLabel: {
    fontSize: 12,
    color: riderUi.inkMuted,
    fontWeight: '600',
  },
  cashAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: riderUi.ink,
  },
  updateCashBtn: {
    backgroundColor: riderUi.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  updateCashBtnText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  blockedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  blockedBannerText: {
    flex: 1,
    fontSize: 13,
    color: '#991b1b',
    lineHeight: 18,
  },
});
