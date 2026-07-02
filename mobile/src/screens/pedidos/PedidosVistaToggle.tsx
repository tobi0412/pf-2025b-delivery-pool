import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import OpacityPressable from '../../components/OpacityPressable';
import { riderUi } from '../../theme/rider-ui';

type VistaOperativa = 'ruta' | 'inicio';

type PedidosVistaToggleProps = {
  vistaOperativa: VistaOperativa;
  onChangeVista: (vista: VistaOperativa) => void;
};

export default function PedidosVistaToggle({
  vistaOperativa,
  onChangeVista,
}: PedidosVistaToggleProps) {
  return (
    <View style={styles.vistaToggle}>
      <OpacityPressable
        style={[
          styles.vistaToggleBtn,
          vistaOperativa === 'ruta' && styles.vistaToggleBtnActive,
        ]}
        onPress={() => onChangeVista('ruta')}
      >
        <Text
          style={[
            styles.vistaToggleText,
            vistaOperativa === 'ruta' && styles.vistaToggleTextActive,
          ]}
        >
          Ruta
        </Text>
      </OpacityPressable>
      <OpacityPressable
        style={[
          styles.vistaToggleBtn,
          vistaOperativa === 'inicio' && styles.vistaToggleBtnActive,
        ]}
        onPress={() => onChangeVista('inicio')}
      >
        <Text
          style={[
            styles.vistaToggleText,
            vistaOperativa === 'inicio' && styles.vistaToggleTextActive,
          ]}
        >
          Inicio
        </Text>
      </OpacityPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  vistaToggle: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  vistaToggleBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  vistaToggleBtnActive: {
    backgroundColor: riderUi.accent,
  },
  vistaToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: riderUi.inkMuted,
  },
  vistaToggleTextActive: {
    color: '#fff',
  },
});
