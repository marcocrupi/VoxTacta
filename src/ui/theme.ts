/**
 * @format
 */

import { useColorScheme } from 'react-native';
import { themes, type Theme } from './tokens';

/**
 * The theme for the current system appearance. VoxTacta follows the system
 * appearance (D14); useColorScheme re-renders on every change. When the
 * appearance is unavailable (null), the light theme applies.
 */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? themes.dark : themes.light;
}
