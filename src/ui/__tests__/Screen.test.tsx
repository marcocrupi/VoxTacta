/**
 * @format
 */

import { render, screen } from '@testing-library/react-native';
import { Text, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from '../Screen';
import { layout, themes } from '../tokens';

const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

// The safe-area mock in jest.setup.ts reports zero insets unless the provider
// receives metrics; these mimic an iPad in portrait with a home indicator.
const metrics = {
  frame: { x: 0, y: 0, width: 834, height: 1194 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

test('keeps its content inside the safe area plus the screen margin', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen testID="screen">
        <Text>Contenuto</Text>
      </Screen>
    </SafeAreaProvider>,
  );

  expect(screen.getByText('Contenuto')).toBeOnTheScreen();
  expect(screen.getByTestId('screen')).toHaveStyle({
    paddingTop: 24 + layout.screenMargin,
    paddingBottom: 20 + layout.screenMargin,
    paddingLeft: layout.screenMargin,
    paddingRight: layout.screenMargin,
  });
});

test.each(['light', 'dark'] as const)(
  'uses the %s screen background',
  async scheme => {
    mockedColorScheme.mockReturnValue(scheme);
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Screen testID="screen">
          <Text>Contenuto</Text>
        </Screen>
      </SafeAreaProvider>,
    );

    expect(screen.getByTestId('screen')).toHaveStyle({
      backgroundColor: themes[scheme].colors.app.background,
    });
  },
);
