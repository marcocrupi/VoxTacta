/** Shared values only. Independent of React, storage and native speech. */
export const languages = ['it', 'en', 'es', 'fr', 'de'] as const;
export type Language = (typeof languages)[number];
export const locales = {
  it: 'it-IT',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
} as const;
export const voices = ['automatic', 'male', 'female'] as const;
export type Voice = (typeof voices)[number];
export type Preferences = {
  readonly language: Language;
  readonly voice: Voice;
  readonly keyboardAudioEnabled: boolean;
};
export function defaultPreferences(language: Language = 'it'): Preferences {
  return { language, voice: 'automatic', keyboardAudioEnabled: true };
}
export function initialLanguage(tag?: string): Language {
  const code = tag?.split(/[-_]/)[0].toLowerCase();
  return languages.find(lang => lang === code) ?? 'it';
}
