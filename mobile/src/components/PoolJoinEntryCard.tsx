import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';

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
        <Text style={styles.blockedText}>
          No podés solicitar ingreso a pools por una sanción previa.
        </Text>
      ) : (
        <>
          <Text style={styles.title}>Unite a un pool</Text>
          <Text style={styles.hint}>
            Explorá pools cercanos o usá un link de invitación del administrador.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={onExplore}>
            <Text style={styles.primaryBtnText}>Explorar pools cercanos</Text>
          </TouchableOpacity>
          <Text style={styles.secondaryLabel}>¿Tenés invitación?</Text>
          <TextInput
            style={styles.input}
            value={inviteInput}
            onChangeText={onInviteInputChange}
            placeholder="Código o link de invitación"
            placeholderTextColor="#9ca3af"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={styles.secondaryBtn} onPress={onJoinInvite}>
            <Text style={styles.secondaryBtnText}>Continuar con invitación</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#fcd34d',
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '700', color: '#92400e' },
  hint: { fontSize: 13, color: '#b45309', lineHeight: 18 },
  blockedText: { fontSize: 13, color: '#b91c1c', lineHeight: 18, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: '#667eea',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondaryLabel: { fontSize: 12, fontWeight: '600', color: '#92400e', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    fontSize: 14,
    color: '#111827',
  },
  secondaryBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#667eea', fontWeight: '600', fontSize: 14 },
});
