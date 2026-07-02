import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ShiftSlotAvailability } from '../services/shift.service';
import { formatShiftTime, formatShiftWeekday, shiftSlotKey } from '../utils/shift-format';
import ShiftDayTabs from './ShiftDayTabs';
import { buildDayTabsFromWeekdays } from '../utils/shift-day-tabs';
import { riderUi } from '../theme/rider-ui';

type Props = {
  slots: ShiftSlotAvailability[];
  selected: Set<string>;
  onToggle: (slot: ShiftSlotAvailability) => void;
};

export default function ShiftSlotList({ slots, selected, onToggle }: Props) {
  const dayTabs = useMemo(
    () => buildDayTabsFromWeekdays(slots.map((s) => s.day_of_week)),
    [slots]
  );
  const [dayKey, setDayKey] = useState('__all__');

  const visibleSlots = useMemo(() => {
    if (dayKey === '__all__' || dayTabs.length <= 1) return slots;
    return slots.filter((s) => s.day_of_week === dayKey);
  }, [slots, dayKey, dayTabs.length]);

  if (slots.length === 0) {
    return <Text style={styles.empty}>No hay franjas con cupo disponibles.</Text>;
  }

  const dayHeading =
    dayKey !== '__all__' && dayTabs.length > 1
      ? formatShiftWeekday(dayKey)
      : null;

  return (
    <View style={styles.wrap}>
      {dayTabs.length > 1 ? (
        <ShiftDayTabs tabs={dayTabs} selectedKey={dayKey} onSelect={setDayKey} />
      ) : null}
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {dayHeading ? <Text style={styles.dayHeading}>{dayHeading}</Text> : null}
        {visibleSlots.length === 0 ? (
          <Text style={styles.emptyDay}>No hay turnos disponibles este día.</Text>
        ) : (
          visibleSlots.map((s) => {
            const key = shiftSlotKey(s);
            const on = selected.has(key);
            return (
              <OpacityPressable
                key={key}
                style={[styles.card, on && styles.cardOn]}
                onPress={() => onToggle(s)}
                activeOpacity={0.85}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on ? (
                      <MaterialCommunityIcons name="check" size={16} color="#fff" />
                    ) : null}
                  </View>
                  <View style={styles.cardMain}>
                    <Text style={styles.cardTitle}>
                      {s.label?.trim() ? s.label.trim() : 'Turno'}
                    </Text>
                    <Text style={styles.cardSubtitle}>
                      {formatShiftWeekday(s.day_of_week, s.service_date)} · {formatShiftTime(s.start_time)} – {formatShiftTime(s.end_time)}
                    </Text>
                    <Text style={styles.recurring}>
                      {s.day_of_week
                        ? 'Se repite todas las semanas'
                        : `Cobertura puntual · ${new Date(s.service_date + 'T12:00:00').toLocaleDateString('es-AR')}`}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaRow}>
                  <MaterialCommunityIcons name="account-group-outline" size={14} color={riderUi.inkMuted} />
                  <Text style={styles.cardMeta}>
                    Cupo libre: {s.spots_remaining} de {s.max_motorcycles}
                  </Text>
                </View>
              </OpacityPressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  list: { padding: 16, paddingBottom: 24, gap: 10 },
  dayHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: riderUi.ink,
    textTransform: 'capitalize',
    marginBottom: 4,
  },
  empty: { textAlign: 'center', color: riderUi.inkMuted, marginTop: 32, paddingHorizontal: 24 },
  emptyDay: { textAlign: 'center', color: riderUi.inkSoft, paddingVertical: 24 },
  card: {
    backgroundColor: riderUi.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    ...riderUi.shadow,
  },
  cardOn: {
    borderColor: riderUi.accent,
    backgroundColor: riderUi.accentSoft,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkOn: {
    backgroundColor: riderUi.accent,
    borderColor: riderUi.accent,
  },
  cardMain: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: riderUi.ink },
  cardSubtitle: { fontSize: 14, color: riderUi.inkMuted, marginTop: 4 },
  recurring: { fontSize: 12, color: riderUi.accent, marginTop: 4, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  cardMeta: { fontSize: 13, color: riderUi.inkMuted },
});
