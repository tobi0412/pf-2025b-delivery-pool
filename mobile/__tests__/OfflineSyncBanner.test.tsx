import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import OfflineSyncBanner from '../src/components/OfflineSyncBanner';
import {
  mockOfflineSyncValue,
  renderWithProviders,
  resetMockProviders,
} from './test-utils/renderWithProviders';

describe('OfflineSyncBanner', () => {
  beforeEach(() => {
    resetMockProviders();
  });

  it('no renderiza nada online sin pendientes', () => {
    const { queryByText } = renderWithProviders(<OfflineSyncBanner />);
    expect(queryByText(/Sin conexión/)).toBeNull();
  });

  it('muestra banner offline simple sin pendientes', () => {
    mockOfflineSyncValue.connectivity = 'offline';
    const { getByText } = renderWithProviders(<OfflineSyncBanner />);
    expect(getByText('Sin conexión')).toBeTruthy();
  });

  it('muestra pendientes offline', () => {
    mockOfflineSyncValue.connectivity = 'offline';
    mockOfflineSyncValue.offlinePendingCount = 2;
    const { getByText } = renderWithProviders(<OfflineSyncBanner />);
    expect(getByText(/2 pendientes/)).toBeTruthy();
  });

  it('muestra estado sincronizando', () => {
    mockOfflineSyncValue.isFlushing = true;
    const { getByText } = renderWithProviders(<OfflineSyncBanner />);
    expect(getByText('Sincronizando…')).toBeTruthy();
  });

  it('muestra error con reintentar', () => {
    mockOfflineSyncValue.offlinePendingCount = 1;
    mockOfflineSyncValue.lastFlushError = 'Error de red';
    const { getByText } = renderWithProviders(<OfflineSyncBanner />);
    fireEvent.press(getByText('Reintentar'));
    expect(getByText('Error de red')).toBeTruthy();
    expect(mockOfflineSyncValue.flushOfflineQueue).toHaveBeenCalled();
  });
});
