/**
 * @format
 */

import { render, screen, userEvent } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import { TextField } from '../TextField';
import { themes } from '../tokens';

const mockedColorScheme = jest.mocked(useColorScheme);

afterEach(() => {
  mockedColorScheme.mockReset();
  mockedColorScheme.mockReturnValue('light');
});

test('shows its label, and the input is named by it', async () => {
  await render(<TextField label="Nome" initialValue="Casa" onChangeText={() => {}} />);

  expect(screen.getByText('Nome')).toBeOnTheScreen();
  expect(screen.getByLabelText('Nome')).toHaveDisplayValue('Casa');
});

test('reports every change, never limiting the length: nothing is cut silently', async () => {
  const onChangeText = jest.fn();
  const user = userEvent.setup();
  await render(
    <TextField label="Nome" initialValue="" onChangeText={onChangeText} />,
  );

  const input = screen.getByLabelText('Nome');
  expect(input).not.toHaveProp('maxLength', expect.anything());
  await user.type(input, 'Ciao');

  expect(onChangeText).toHaveBeenLastCalledWith('Ciao');
  expect(input).toHaveDisplayValue('Ciao');
});

test('shows an error below the input and outlines it in the notice color', async () => {
  await render(
    <TextField
      label="Nome"
      initialValue=""
      error="Scrivi un nome."
      onChangeText={() => {}}
    />,
  );

  const colors = themes.light.colors.app;
  expect(screen.getByText('Scrivi un nome.')).toHaveStyle({ color: colors.notice });
  expect(screen.getByLabelText('Nome')).toHaveStyle({ borderColor: colors.notice });
  expect(screen.getByLabelText('Nome')).toHaveProp('accessibilityHint', 'Scrivi un nome.');
});

test('without an error, the input has the field colors of the appearance', async () => {
  mockedColorScheme.mockReturnValue('dark');
  await render(<TextField label="Nome" initialValue="" onChangeText={() => {}} />);

  const colors = themes.dark.colors.app;
  expect(screen.getByLabelText('Nome')).toHaveStyle({
    backgroundColor: colors.surface,
    borderColor: colors.border,
    color: colors.textPrimary,
  });
});

test('a read-only field cannot be edited', async () => {
  await render(
    <TextField label="Nome" initialValue="Casa" editable={false} onChangeText={() => {}} />,
  );

  expect(screen.getByLabelText('Nome')).toHaveProp('editable', false);
});

// A controlled input lost keystrokes on the simulator: the field must never
// receive its text back from React.
test('owns its text: it is uncontrolled and starts from the initial value', async () => {
  await render(
    <TextField label="Nome" initialValue="Casa" onChangeText={() => {}} />,
  );

  const input = screen.getByLabelText('Nome');
  expect(input).toHaveProp('defaultValue', 'Casa');
  expect(input).not.toHaveProp('value', expect.anything());
});
