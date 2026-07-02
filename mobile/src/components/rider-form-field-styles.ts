import { StyleSheet } from 'react-native';
import { riderUi } from '../theme/rider-ui';

export const riderFormFieldStyles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '700', color: riderUi.ink, marginBottom: 4 },
  hint: { fontSize: 13, color: riderUi.inkMuted, marginBottom: 8, lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: riderUi.ink,
    backgroundColor: '#f8fafc',
  },
});

export function riderFormInputStyle() {
  return riderFormFieldStyles.input;
}
