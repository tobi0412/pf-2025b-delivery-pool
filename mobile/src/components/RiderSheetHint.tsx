import React from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { riderUi } from '../theme/rider-ui';

type Props = {
  label: string;
  onPress: () => void;
};

export default function RiderSheetHint({ label, onPress }: Props) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.touch}>
      <Text style={styles.text}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  touch: { marginBottom: 8 },
  text: {
    fontSize: 12,
    color: riderUi.inkSoft,
    fontWeight: '600',
    textAlign: 'center',
  },
});
