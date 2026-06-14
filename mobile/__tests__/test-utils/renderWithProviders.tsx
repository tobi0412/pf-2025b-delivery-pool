import React, { type ReactElement } from 'react';
import { render, type RenderOptions } from '@testing-library/react-native';

export {
  mockAuthValue,
  mockOfflineSyncValue,
  mockPushNavValue,
  resetMockProviders,
  type MockAuthValue,
  type MockOfflineSyncValue,
  type MockPushNavValue,
} from './mockContextValues';

export function renderWithProviders(
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>,
) {
  return render(ui, options);
}
