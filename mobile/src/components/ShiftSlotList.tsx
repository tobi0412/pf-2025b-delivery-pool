import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { ShiftSlotAvailability } from '../services/shift.service';
import { formatShiftTime, shiftSlotKey } from '../utils/shift-format';

type Props = {
  slots: ShiftSlotAvailability[];
  selected: Set<string>;
  onToggle: (slot: ShiftSlotAvailability) => void;
};

export default function ShiftSlotList({ slots, selected, onToggle }: Props) {
  if (slots.length === 0) {
    return <Text style={styles.empty}>No hay franjas con cupo en este período.</Text>;
  }

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {slots.map((s) => {
        const key = shiftSlotKey(s);
        const on = selected.has(key);
        return (
          <TouchableOpacity
            key={key}
            style={[styles.card, on && styles.cardOn]}
            onPress={() => onToggle(s)}
          >
            <Text style={styles.cardTitle}>
              {s.label?.trim() ? s.label.trim() : 'Turno'}
            </Text>
            <Text style={styles.cardSubtitle}>
              {new Date(s.service_date + 'T12:00:00').toLocaleDateString('es-AR', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}{' '}
              {formatShiftTime(s.start_time)}–{formatShiftTime(s.end_time)}
            </Text>
            <Text style={styles.cardMeta}>
              Cupo libre: {s.spots_remaining} de {s.max_motorcycles}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 24 },
  empty: { textAlign: 'center', color: '#888', marginTop: 32, paddingHorizontal: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardOn: { borderColor: '#667eea', backgroundColor: '#f0f3ff' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#222' },
  cardSubtitle: { fontSize: 14, color: '#444', marginTop: 4 },
  cardMeta: { fontSize: 13, color: '#666', marginTop: 4 },
});
