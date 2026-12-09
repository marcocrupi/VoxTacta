/**
 * @format
 */

import { render, screen } from '@testing-library/react-native';
import App from '../App';

test('renders the starter screen', async () => {
  await render(<App />);

  // getBy* fails on zero or multiple matches: the screen renders exactly once.
  expect(screen.getByText('Welcome to React Native')).toBeOnTheScreen();
});
