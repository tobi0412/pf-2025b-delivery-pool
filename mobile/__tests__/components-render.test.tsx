jest.mock('../src/services/pool.service', () => ({
  poolApi: {
    myJoinRequests: jest.fn().mockResolvedValue([
      { id: 1, status: 'ACCEPTED', pool_id: 2, pool_name: 'Centro' },
    ]),
  },
}));

import React from 'react';
import { Text, View } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import LineIcon from '../src/components/LineIcon';
import RiderSheetHint from '../src/components/RiderSheetHint';
import RiderQuickLinkGrid from '../src/components/RiderQuickLinkGrid';
import OfflineConflictModal from '../src/components/OfflineConflictModal';
import JoinRequestBanner from '../src/components/JoinRequestBanner';
import ShiftDayTabs from '../src/components/ShiftDayTabs';
import WhatsAppContactButton from '../src/components/WhatsAppContactButton';
import RiderActivityPanel from '../src/components/RiderActivityPanel';
import RiderInicioPanel from '../src/components/RiderInicioPanel';
import RiderMapPendingSection from '../src/components/RiderMapPendingSection';
import IncidentReportModal from '../src/components/IncidentReportModal';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
} from '../src/components/RiderFormSheet';
import RiderDrawerMenu from '../src/components/RiderDrawerMenu';
import { sampleOrder } from './test-utils/sampleRider';
import {
  mockOfflineSyncValue,
  renderWithProviders,
  resetMockProviders,
} from './test-utils/renderWithProviders';
import { pedidoAmount } from '../src/types/pedido';

describe('component render suite', () => {
  beforeEach(() => {
    resetMockProviders();
  });

  it('LineIcon mapea iconos conocidos y fallback', () => {
    const { getByText, rerender } = renderWithProviders(<LineIcon name="lni-user" />);
    expect(getByText('account')).toBeTruthy();
    rerender(<LineIcon name="unknown-icon" />);
    expect(getByText('help-circle')).toBeTruthy();
  });

  it('RiderSheetHint y RiderQuickLinkGrid', () => {
    const onPress = jest.fn();
    const { getByText } = renderWithProviders(
      <>
        <RiderSheetHint label="Deslizá" onPress={onPress} />
        <RiderQuickLinkGrid
          items={[{ key: '1', label: 'Turnos', icon: 'calendar', onPress: jest.fn() }]}
        />
      </>,
    );
    fireEvent.press(getByText('Deslizá'));
    expect(onPress).toHaveBeenCalled();
    expect(getByText('Turnos')).toBeTruthy();
  });

  it('OfflineConflictModal muestra conflicto', () => {
    mockOfflineSyncValue.conflicts = [
      { id: 'c1', message: 'Conflicto test', orderId: 1, serverStatus: 'DELIVERED' } as never,
    ];
    const { getByText } = renderWithProviders(
      <OfflineConflictModal onRefreshOrders={jest.fn()} />,
    );
    expect(getByText('Conflicto test')).toBeTruthy();
    fireEvent.press(getByText('Entendido'));
    expect(mockOfflineSyncValue.dismissConflict).toHaveBeenCalledWith('c1');
  });

  it('JoinRequestBanner carga solicitud activa', async () => {
    const { findByText } = renderWithProviders(
      <JoinRequestBanner onComplete={jest.fn()} onViewRequests={jest.fn()} />,
    );
    expect(await findByText(/Completá tu ingreso/)).toBeTruthy();
  });

  it('ShiftDayTabs renderiza chips', () => {
    const { getByText } = renderWithProviders(
      <ShiftDayTabs
        tabs={[
          { key: 'MONDAY', label: 'Lun' },
          { key: 'FRIDAY', label: 'Vie' },
        ]}
        selectedKey="__all__"
        onSelect={jest.fn()}
      />,
    );
    expect(getByText('Todos')).toBeTruthy();
    expect(getByText('Lun')).toBeTruthy();
  });

  it('WhatsAppContactButton con teléfono válido', () => {
    const { getByText } = renderWithProviders(
      <WhatsAppContactButton phone="5491111111111" label="Cliente" />,
    );
    expect(getByText('Cliente')).toBeTruthy();
  });

  it('RiderActivityPanel con settlements e historial', () => {
    const { getByText } = renderWithProviders(
      <RiderActivityPanel
        settlements={[
          {
            id: 1,
            amount: 200,
            status: 'PENDING',
            business_name: 'Café',
          } as never,
        ]}
        historial={[sampleOrder]}
        historialExpanded
        onToggleHistorial={jest.fn()}
        formatPedidoAmount={pedidoAmount}
      />,
    );
    expect(getByText('Mis rendiciones')).toBeTruthy();
    expect(getByText('Pedido #42')).toBeTruthy();
  });

  it('RiderInicioPanel en distintos snaps', () => {
    const renderPedido = (item: typeof sampleOrder) => <Text key={item.id}>{item.business.name}</Text>;
    const { getByText, rerender } = renderWithProviders(
      <RiderInicioPanel
        snap="collapsed"
        cycleSnap={jest.fn()}
        homeBlocks={<Text>Inicio</Text>}
        quickLinks={null}
        pedidosActivos={[sampleOrder]}
        renderPedido={renderPedido}
        listExtras={null}
        onRefresh={jest.fn()}
      />,
    );
    expect(getByText('1 pedido activo')).toBeTruthy();
    rerender(
      <RiderInicioPanel
        snap="expanded"
        cycleSnap={jest.fn()}
        homeBlocks={<Text>Inicio</Text>}
        quickLinks={null}
        pedidosActivos={[]}
        renderPedido={renderPedido}
        listExtras={null}
        onRefresh={jest.fn()}
      />,
    );
    expect(getByText('No tenés pedidos activos en este momento.')).toBeTruthy();
  });

  it('RiderMapPendingSection lista pendientes', () => {
    const { getByText } = renderWithProviders(
      <RiderMapPendingSection pendientes={[sampleOrder]} />,
    );
    expect(getByText('En preparación en el pool')).toBeTruthy();
  });

  it('IncidentReportModal y RiderFormSheet', () => {
    const { getByText } = renderWithProviders(
      <>
        <IncidentReportModal
          visible
          code="CLIENT_ABSENT"
          notes=""
          orderStatus="IN_TRAVEL"
          submitting={false}
          onChangeCode={jest.fn()}
          onChangeNotes={jest.fn()}
          onConfirm={jest.fn()}
          onClose={jest.fn()}
        />
        <RiderFormSheet visible onClose={jest.fn()} title="Test" footer={null}>
          <RiderFormField label="Campo">
            <Text>Input</Text>
          </RiderFormField>
        </RiderFormSheet>
      </>,
    );
    expect(getByText('Reportar incidencia')).toBeTruthy();
    expect(getByText('Campo')).toBeTruthy();
  });

  it('RiderFormSheetFooter y RiderDrawerMenu', () => {
    const onPrimary = jest.fn();
    const { getByText } = renderWithProviders(
      <>
        <RiderFormSheetFooter primaryLabel="Guardar" onPrimary={onPrimary} />
        <RiderDrawerMenu
          visible
          onClose={jest.fn()}
          userName="Ana Rider"
          items={[{ key: '1', label: 'Perfil', icon: 'account', onPress: jest.fn() }]}
        />
      </>,
    );
    fireEvent.press(getByText('Guardar'));
    expect(onPrimary).toHaveBeenCalled();
    expect(getByText('Perfil')).toBeTruthy();
  });
});
