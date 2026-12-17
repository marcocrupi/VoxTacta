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
export type PresetVoice = (typeof voices)[number];
export type Voice = PresetVoice | `id:${string}`;

/** Read legacy gender presets without rewriting the saved document. */
export function effectiveVoice(voice: Voice) {
  return voice === 'male' || voice === 'female' ? 'automatic' : voice;
}

/** Opaque system identifier. Never interpret a voice name as its identifier. */
export function validVoiceIdentifier(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.trim() !== value)
    return false;
  for (const char of value) {
    const code = char.codePointAt(0)!;
    if (
      code < 32 ||
      (code >= 127 && code <= 159) ||
      (code >= 0xd800 && code <= 0xdfff)
    )
      return false;
  }
  return true;
}
export type KeyboardLayout = 'alphabetical' | 'qwerty';
export type Preferences = {
  readonly language: Language;
  readonly voice: Voice;
  /** Retained for schema v3 compatibility. Playback always uses normal pitch. */
  readonly lowerPitch: boolean;
  readonly keyboardAudioEnabled: boolean;
};
export function defaultPreferences(language: Language = 'it'): Preferences {
  return {
    language,
    voice: 'automatic',
    lowerPitch: false,
    keyboardAudioEnabled: true,
  };
}
export function initialLanguage(tag?: string): Language {
  const code = tag?.split(/[-_]/)[0].toLowerCase();
  return languages.find(lang => lang === code) ?? 'it';
}
