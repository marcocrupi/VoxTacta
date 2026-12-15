/** Typed catalog selection. The React tree owns the current language. */
import { createContext, useContext } from 'react';
import { locales, type Language } from '../preferences';
import { it } from './it';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import type { Strings } from './strings';

export type { Strings } from './strings';
export const catalogs: Readonly<Record<Language, Strings>> = {
  it,
  en,
  es,
  fr,
  de,
};
export const languageNames = {
  it: 'Italiano',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
};
export const LanguageContext = createContext<Language>('it');
export type Translate = <K extends keyof Strings>(key: K) => Strings[K];
export function translator(language: Language): Translate {
  return key => catalogs[language][key];
}
const translations = {
  it: translator('it'),
  en: translator('en'),
  es: translator('es'),
  fr: translator('fr'),
  de: translator('de'),
};
/** Default Italian catalog for isolated tests. */
export const t = translations.it;
export function useI18n() {
  const language = useContext(LanguageContext);
  return { language, locale: locales[language], t: translations[language] };
}
