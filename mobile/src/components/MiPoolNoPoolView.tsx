import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import JoinRequestBanner from './JoinRequestBanner';
import PoolJoinEntryCard from './PoolJoinEntryCard';
import { riderUi } from '../theme/rider-ui';

type Props = {
  inviteInput: string;
  onInviteInputChange: (value: string) => void;
  onExplore: () => void;
  onJoinInvite: () => void;
  blocked: boolean;
  onCompleteJoinRequest: (poolId: number, requestId: number) => void;
  onViewRequests: () => void;
};

export default function MiPoolNoPoolView({
  inviteInput,
  onInviteInputChange,
  onExplore,
  onJoinInvite,
  blocked,
  onCompleteJoinRequest,
  onViewRequests,
}: Props) {
  return (
    <>
      <View style={styles.emptyHeroCard}>
        <View style={styles.emptyIconWrap}>
          <MaterialCommunityIcons name="office-building-outline" size={32} color={riderUi.accent} />
        </View>
        <Text style={styles.emptyHeroTitle}>Sin pool asignado</Text>
        <Text style={styles.emptyHeroText}>
          Explorá pools cercanos o ingresá con un link de invitación del administrador.
        </Text>
      </View>
      <JoinRequestBanner onComplete={onCompleteJoinRequest} onViewRequests={onViewRequests} />
      <PoolJoinEntryCard
        inviteInput={inviteInput}
        onInviteInputChange={onInviteInputChange}
        onExplore={onExplore}
        onJoinInvite={onJoinInvite}
        blocked={blocked}
      />
    </>
  );
}

const styles = StyleSheet.create({
  emptyHeroCard: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    ...riderUi.shadow,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyHeroTitle: { fontSize: 18, fontWeight: '800', color: riderUi.ink },
  emptyHeroText: {
    fontSize: 14,
    color: riderUi.inkMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
});
