import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { riderUi } from '../theme/rider-ui';

export type ShiftDayTab = {
  key: string;
  label: string;
  sublabel?: string;
};

type Props = {
  tabs: ShiftDayTab[];
  selectedKey: string;
  onSelect: (key: string) => void;
  allLabel?: string;
};

export function buildDayTabsFromDates(dates: string[]): ShiftDayTab[] {
  const unique = [...new Set(dates)].sort();
  return unique.map((iso) => {
    const d = new Date(iso + 'T12:00:00');
    return {
      key: iso,
      label: d.toLocaleDateString('es-AR', { weekday: 'short' }),
      sublabel: d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }),
    };
  });
}

const WEEKDAYS = [
  ['MONDAY', 'Lun'],
  ['TUESDAY', 'Mar'],
  ['WEDNESDAY', 'Mié'],
  ['THURSDAY', 'Jue'],
  ['FRIDAY', 'Vie'],
  ['SATURDAY', 'Sáb'],
  ['SUNDAY', 'Dom'],
] as const;

export function buildDayTabsFromWeekdays(days: (string | null | undefined)[]): ShiftDayTab[] {
  const present = new Set(days.filter((day): day is string => Boolean(day)));
  return WEEKDAYS
    .filter(([key]) => present.has(key))
    .map(([key, label]) => ({ key, label }));
}

export default function ShiftDayTabs({
  tabs,
  selectedKey,
  onSelect,
  allLabel = 'Todos',
}: Props) {
  if (tabs.length === 0) return null;

  const showAll = tabs.length > 1;

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {showAll ? (
          <TouchableOpacity
            style={[styles.chip, selectedKey === '__all__' && styles.chipOn]}
            onPress={() => onSelect('__all__')}
          >
            <Text style={[styles.chipLabel, selectedKey === '__all__' && styles.chipLabelOn]}>
              {allLabel}
            </Text>
          </TouchableOpacity>
        ) : null}
        {tabs.map((tab) => {
          const on = selectedKey === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => onSelect(tab.key)}
            >
              <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{tab.label}</Text>
              {tab.sublabel ? (
                <Text style={[styles.chipSub, on && styles.chipSubOn]}>{tab.sublabel}</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: riderUi.surface,
  },
  row: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    minWidth: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  chipOn: {
    backgroundColor: riderUi.accentSoft,
    borderColor: riderUi.accentBorder,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: riderUi.inkMuted,
    textTransform: 'capitalize',
  },
  chipLabelOn: {
    color: riderUi.accent,
  },
  chipSub: {
    fontSize: 11,
    color: riderUi.inkSoft,
    marginTop: 2,
    fontWeight: '500',
  },
  chipSubOn: {
    color: '#6366f1',
  },
});
