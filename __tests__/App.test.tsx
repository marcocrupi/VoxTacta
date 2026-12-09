/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { NewAppScreen } from '@react-native/new-app-screen';
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';
import App from '../App';

// Without native inset metrics SafeAreaProvider renders no children in Jest;
// the library's official mock supplies them so the app content is rendered.
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

test('renders correctly', async () => {
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  expect(renderer?.root.findAllByType(NewAppScreen)).toHaveLength(1);
});
