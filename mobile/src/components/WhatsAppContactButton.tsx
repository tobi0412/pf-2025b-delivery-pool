import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { riderUi } from '../theme/rider-ui';

type Props = {
  phone?: string | null;
  message?: string;
  label?: string;
  compact?: boolean;
};

export default function WhatsAppContactButton({
  phone,
  message,
  label = 'WhatsApp',
  compact = false,
}: Props) {
  const url = buildWhatsAppUrl(phone, message);
  if (!url) return null;

  return (
    <TouchableOpacity
      style={[styles.btn, compact && styles.btnCompact]}
      accessibilityRole="button"
      accessibilityLabel="Contactar por WhatsApp (fuera de la app)"
      onPress={() => {
        void Linking.openURL(url);
      }}
    >
      <MaterialCommunityIcons name="whatsapp" size={compact ? 16 : 18} color="#fff" />
      <Text style={[styles.text, compact && styles.textCompact]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: riderUi.radiusSm,
  },
  btnCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  text: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  textCompact: {
    fontSize: 12,
  },
});
