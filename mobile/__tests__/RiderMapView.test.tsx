jest.mock('../src/services/route.service', () => ({
  routeService: {
    calculateRoute: jest.fn().mockResolvedValue({
      coordinates: [
        { latitude: -34.6, longitude: -58.38 },
        { latitude: -34.61, longitude: -58.39 },
      ],
      distance: 1000,
      duration: 120,
      steps: [
        {
          instruction: 'Turn right',
          distance: 100,
          duration: 30,
          maneuverType: 'turn',
          maneuverModifier: 'right',
        },
      ],
    }),
    formatDistance: (m: number) => `${Math.round(m)} m`,
    formatDuration: (s: number) => `${Math.round(s / 60)} min`,
  },
}));

jest.mock('../src/utils/rider-route-plan', () => {
  const actual = jest.requireActual('../src/utils/rider-route-plan');
  return {
    ...actual,
    resolveActiveOrderCoordinates: jest.fn().mockResolvedValue(
      new Map([
        [
          42,
          {
            business: { latitude: -34.6, longitude: -58.38 },
            destination: { latitude: -34.61, longitude: -58.39 },
          },
        ],
      ]),
    ),
    buildRiderRoutePlan: jest.fn(() => ({
      orderedStops: [
        {
          key: 'pickup-1',
          kind: 'pickup',
          coordinates: { latitude: -34.6, longitude: -58.38 },
          businessId: 1,
          businessName: 'Pizzería Roma',
          orderIds: [42],
          label: 'Retiro',
        },
      ],
      siguienteParada: {
        key: 'pickup-1',
        kind: 'pickup',
        coordinates: { latitude: -34.6, longitude: -58.38 },
        businessId: 1,
        businessName: 'Pizzería Roma',
        orderIds: [42],
        label: 'Retiro',
      },
      siguienteTitulo: 'Retirá en Pizzería Roma',
      siguienteSubtitulo: 'Pedido #42',
    })),
  };
});

import React from 'react';
import RiderMapView from '../src/components/RiderMapView';
import { sampleOrder } from './test-utils/sampleRider';
import { renderWithProviders } from './test-utils/renderWithProviders';

describe('RiderMapView', () => {
  it('renderiza mapa con pedidos activos', async () => {
    const { toJSON } = renderWithProviders(
      <RiderMapView
        pedidosActivos={[sampleOrder]}
        repartidorLocation={{ latitude: -34.6, longitude: -58.38 }}
        onNavInstruction={jest.fn()}
      />,
    );
    expect(toJSON()).toBeTruthy();
  });
});
