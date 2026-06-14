import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import PoolJoinEntryCard from '../src/components/PoolJoinEntryCard';
import { renderWithProviders } from './test-utils/renderWithProviders';

describe('PoolJoinEntryCard', () => {
  it('renderiza formulario de invitación', () => {
    const onExplore = jest.fn();
    const onJoinInvite = jest.fn();
    const onInviteInputChange = jest.fn();
    const { getByText, getByPlaceholderText } = renderWithProviders(
      <PoolJoinEntryCard
        inviteInput=""
        onInviteInputChange={onInviteInputChange}
        onExplore={onExplore}
        onJoinInvite={onJoinInvite}
      />,
    );
    expect(getByText('Unite a un pool')).toBeTruthy();
    fireEvent.press(getByText('Explorar pools cercanos'));
    expect(onExplore).toHaveBeenCalled();
    fireEvent.changeText(getByPlaceholderText('Código o link de invitación'), 'token123');
    expect(onInviteInputChange).toHaveBeenCalledWith('token123');
    fireEvent.press(getByText('Continuar con invitación'));
    expect(onJoinInvite).toHaveBeenCalled();
  });

  it('muestra mensaje bloqueado por sanción', () => {
    const { getByText, queryByText } = renderWithProviders(
      <PoolJoinEntryCard
        inviteInput=""
        onInviteInputChange={jest.fn()}
        onExplore={jest.fn()}
        onJoinInvite={jest.fn()}
        blocked
      />,
    );
    expect(getByText(/sanción previa/)).toBeTruthy();
    expect(queryByText('Unite a un pool')).toBeNull();
  });
});
