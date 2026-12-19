/**
 * @format
 */

import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { Text } from 'react-native';
import { Disclosure } from '../Disclosure';
import { layout } from '../tokens';

function Harness() {
  const [expanded, setExpanded] = useState(false);
  return (
    <Disclosure
      title="Lingua"
      summary="Italiano"
      expanded={expanded}
      onToggle={() => setExpanded(value => !value)}
    >
      <Text>Contenuto</Text>
    </Disclosure>
  );
}

const header = () => screen.getByRole('button', { name: 'Lingua, Italiano' });

test('is one button named by its title and current value, collapsed at first', async () => {
  await render(<Harness />);

  expect(header()).toBeCollapsed();
  expect(screen.getByText('Lingua')).toBeOnTheScreen();
  expect(screen.getByText('Italiano')).toBeOnTheScreen();
  expect(screen.queryByText('Contenuto')).toBeNull();
});

test('shows its content only while expanded and toggles on each press', async () => {
  const user = userEvent.setup();
  await render(<Harness />);

  await user.press(header());
  expect(header()).toBeExpanded();
  expect(screen.getByText('Contenuto')).toBeOnTheScreen();

  await user.press(header());
  expect(header()).toBeCollapsed();
  expect(screen.queryByText('Contenuto')).toBeNull();
});

test('the header is a large touch target', async () => {
  await render(<Harness />);

  expect(header()).toHaveStyle({
    minHeight: layout.buttonMinHeight + 16,
  });
});
