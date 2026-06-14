import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import LoginScreen from '../src/screens/LoginScreen';
import {
  mockAuthValue,
  renderWithProviders,
  resetMockProviders,
} from './test-utils/renderWithProviders';

describe('LoginScreen', () => {
  beforeEach(() => {
    resetMockProviders();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renderiza título, inputs y botón de login', () => {
    const { getByPlaceholderText, getByText } = renderWithProviders(
      <LoginScreen onIrARegistro={jest.fn()} />,
    );
    expect(getByText('DeliveryPool')).toBeTruthy();
    expect(getByText('Iniciá sesión como repartidor')).toBeTruthy();
    expect(getByPlaceholderText('Email')).toBeTruthy();
    expect(getByPlaceholderText('Contraseña')).toBeTruthy();
    expect(getByText('Iniciar sesión')).toBeTruthy();
  });

  it('muestra alerta si faltan datos', () => {
    const { getByText } = renderWithProviders(<LoginScreen onIrARegistro={jest.fn()} />);
    fireEvent.press(getByText('Iniciar sesión'));
    expect(Alert.alert).toHaveBeenCalledWith('Datos incompletos', expect.any(String));
  });

  it('llama iniciarSesion con email y contraseña', async () => {
    mockAuthValue.iniciarSesion.mockResolvedValue(undefined);
    const { getByPlaceholderText, getByText } = renderWithProviders(
      <LoginScreen onIrARegistro={jest.fn()} />,
    );
    fireEvent.changeText(getByPlaceholderText('Email'), 'ana@test.com');
    fireEvent.changeText(getByPlaceholderText('Contraseña'), 'secret');
    fireEvent.press(getByText('Iniciar sesión'));
    await waitFor(() => {
      expect(mockAuthValue.iniciarSesion).toHaveBeenCalledWith('ana@test.com', 'secret');
    });
  });

  it('navega a registro al tocar el link', () => {
    const onIrARegistro = jest.fn();
    const { getByText } = renderWithProviders(<LoginScreen onIrARegistro={onIrARegistro} />);
    fireEvent.press(getByText(/Registrate/));
    expect(onIrARegistro).toHaveBeenCalled();
  });
});
