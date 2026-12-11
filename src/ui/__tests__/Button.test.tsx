/**
 * @format
 */

import { render, screen, userEvent } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import { Button } from '../Button';
import { layout, themes } from '../tokens';

const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

test('is a button named by its label and reports each press', async () => {
  const onPress = jest.fn();
  const user = userEvent.setup();
  await render(<Button label="Riprova" onPress={onPress} />);

  await user.press(screen.getByRole('button', { name: 'Riprova' }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test('an accessibility label can replace a visual shorthand', async () => {
  await render(
    <Button
      label="4 × 6"
      accessibilityLabel="4 righe, 6 colonne"
      onPress={() => {}}
    />,
  );

  expect(
    screen.getByRole('button', { name: '4 righe, 6 colonne' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('4 × 6')).toBeOnTheScreen();
});

test('exposes its selection state only when it has one', async () => {
  await render(
    <>
      <Button label="Scelto" selected onPress={() => {}} />
      <Button label="Non scelto" selected={false} onPress={() => {}} />
      <Button label="Azione" onPress={() => {}} />
    </>,
  );

  expect(screen.getByRole('button', { name: 'Scelto' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Non scelto' })).not.toBeSelected();
  expect(screen.getByRole('button', { name: 'Azione' })).not.toHaveProp(
    'accessibilityState',
    expect.objectContaining({ selected: expect.anything() }),
  );
});

test('is at least as large as the minimum control size', async () => {
  await render(<Button label="OK" onPress={() => {}} />);

  expect(screen.getByRole('button', { name: 'OK' })).toHaveStyle({
    minHeight: layout.buttonMinHeight,
    minWidth: layout.minControlSize,
  });
  expect(layout.buttonMinHeight).toBeGreaterThanOrEqual(layout.minControlSize);
});

test.each(['light', 'dark'] as const)(
  'a selected button is filled with the %s accent and its label stays readable',
  async scheme => {
    mockedColorScheme.mockReturnValue(scheme);
    await render(
      <>
        <Button label="Scelto" selected onPress={() => {}} />
        <Button label="Libero" selected={false} onPress={() => {}} />
      </>,
    );

    const colors = themes[scheme].colors.app;
    expect(screen.getByRole('button', { name: 'Scelto' })).toHaveStyle({
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    });
    expect(screen.getByText('Scelto')).toHaveStyle({ color: colors.onAccent });
    expect(screen.getByRole('button', { name: 'Libero' })).toHaveStyle({
      borderColor: colors.accent,
    });
    expect(screen.getByText('Libero')).toHaveStyle({ color: colors.accent });
  },
);
