import React, { useMemo, useCallback } from 'react';
import { FlatList, StyleSheet, Text, View, type ListRenderItem } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { riderUi } from '../theme/rider-ui';
import type { ShiftDayTab } from '../utils/shift-day-tabs';

type Props = {
  tabs: ShiftDayTab[];
  selectedKey: string;
  onSelect: (key: string) => void;
  allLabel?: string;
};

type TabRowItem =
  | { kind: 'all'; key: '__all__' }
  | { kind: 'tab'; key: string; tab: ShiftDayTab };

export default function ShiftDayTabs({
  tabs,
  selectedKey,
  onSelect,
  allLabel = 'Todos',
}: Props) {
  const showAll = tabs.length > 1;
  const data = useMemo<TabRowItem[]>(() => {
    const rows: TabRowItem[] = [];
    if (showAll) rows.push({ kind: 'all', key: '__all__' });
    for (const tab of tabs) {
      rows.push({ kind: 'tab', key: tab.key, tab });
    }
    return rows;
  }, [showAll, tabs]);

  const renderTab = useCallback<ListRenderItem<TabRowItem>>(
    ({ item }) => {
      if (item.kind === 'all') {
        const on = selectedKey === '__all__';
        return (
          <OpacityPressable
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onSelect('__all__')}
          >
            <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{allLabel}</Text>
          </OpacityPressable>
        );
      }

      const on = selectedKey === item.tab.key;
      return (
        <OpacityPressable
          style={[styles.chip, on && styles.chipOn]}
          onPress={() => onSelect(item.tab.key)}
        >
          <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{item.tab.label}</Text>
          {item.tab.sublabel ? (
            <Text style={[styles.chipSub, on && styles.chipSubOn]}>{item.tab.sublabel}</Text>
          ) : null}
        </OpacityPressable>
      );
    },
    [allLabel, onSelect, selectedKey],
  );

  if (tabs.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <FlatList
        horizontal
        data={data}
        keyExtractor={(item) => item.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={renderTab}
      />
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
