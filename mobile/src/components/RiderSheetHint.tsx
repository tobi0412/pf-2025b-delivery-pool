import React from 'react';
import { Text, StyleSheet } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { riderUi } from '../theme/rider-ui';

type Props = {
  label: string;
  onPress: () => void;
};

export default function RiderSheetHint({ label, onPress }: Props) {
  return (
    <OpacityPressable onPress={onPress} activeOpacity={0.7} style={styles.touch}>
      <Text style={styles.text}>{label}</Text>
    </OpacityPressable>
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
