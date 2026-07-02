import React from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import OpacityPressable from './OpacityPressable';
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
    <OpacityPressable
      style={[styles.btn, compact && styles.btnCompact]}
      accessibilityRole="button"
      accessibilityLabel="Contactar por WhatsApp (fuera de la app)"
      activeOpacity={0.82}
      onPress={() => {
        void Linking.openURL(url);
      }}
    >
      <MaterialCommunityIcons name="whatsapp" size={compact ? 16 : 18} color="#fff" />
      <Text style={[styles.text, compact && styles.textCompact]} numberOfLines={1}>
        {label}
      </Text>
    </OpacityPressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    borderWidth: 1,
    borderColor: '#1fb858',
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 999,
    maxWidth: '100%',
    boxShadow: '0px 2px 4px rgba(15, 122, 52, 0.18)',
  },
  btnCompact: {
    paddingHorizontal: 10,
    minHeight: 32,
  },
  text: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  textCompact: {
    fontSize: 12,
  },
});
