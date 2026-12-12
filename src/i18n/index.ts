/**
 * Interface strings and their lookup (ADR-0002: no i18n library). The
 * interface is Italian (D13); another language is added as another catalog
 * implementing Strings.
 *
 * @format
 */

import { it } from './it';
import type { Strings } from './strings';

export type { Strings } from './strings';

export type InterfaceLanguage = 'it';

/** The language of the interface: always Italian for now (D13). */
export const interfaceLanguage: InterfaceLanguage = 'it';

const catalogs: Readonly<Record<InterfaceLanguage, Strings>> = { it };

/** The message for a key in the interface language. */
export function t<K extends keyof Strings>(key: K): Strings[K] {
  return catalogs[interfaceLanguage][key];
}
