import React from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { riderUi } from '../theme/rider-ui';

type Props = {
  inviteInput: string;
  onInviteInputChange: (value: string) => void;
  onExplore: () => void;
  onJoinInvite: () => void;
  blocked?: boolean;
};

export default function PoolJoinEntryCard({
  inviteInput,
  onInviteInputChange,
  onExplore,
  onJoinInvite,
  blocked,
}: Props) {
  return (
    <View style={styles.card}>
      {blocked ? (
        <View style={styles.blockedRow}>
          <MaterialCommunityIcons name="lock-alert-outline" size={20} color={riderUi.danger} />
          <Text style={styles.blockedText}>
            No podés solicitar ingreso a pools por una sanción previa.
          </Text>
        </View>
      ) : (
        <>
          <Text style={styles.title}>Unite a un pool</Text>
          <Text style={styles.hint}>
            Explorá pools cercanos o usá un link de invitación del administrador.
          </Text>
          <OpacityPressable style={styles.primaryBtn} onPress={onExplore}>
            <MaterialCommunityIcons name="map-search-outline" size={18} color="#fff" />
            <Text style={styles.primaryBtnText}>Explorar pools cercanos</Text>
          </OpacityPressable>
          <Text style={styles.secondaryLabel}>¿Tenés invitación?</Text>
          <TextInput
            style={styles.input}
            value={inviteInput}
            onChangeText={onInviteInputChange}
            placeholder="Código o link de invitación"
            placeholderTextColor={riderUi.inkSoft}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <OpacityPressable style={styles.secondaryBtn} onPress={onJoinInvite}>
            <Text style={styles.secondaryBtnText}>Continuar con invitación</Text>
          </OpacityPressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: riderUi.surface,
    borderRadius: riderUi.radius,
    padding: 18,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    gap: 10,
    ...riderUi.shadow,
  },
  blockedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  blockedText: { flex: 1, fontSize: 14, color: riderUi.danger, lineHeight: 20, fontWeight: '500' },
  title: { fontSize: 17, fontWeight: '800', color: riderUi.ink },
  hint: { fontSize: 14, color: riderUi.inkMuted, lineHeight: 20 },
  primaryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: riderUi.accent,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: riderUi.inkMuted,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    backgroundColor: '#f8fafc',
    color: riderUi.ink,
  },
  secondaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.accentSoft,
  },
  secondaryBtnText: { color: riderUi.accent, fontWeight: '700', fontSize: 15 },
});
