/**
 * @format
 */

import { interfaceLanguage, t } from '..';
import { it } from '../it';

test('the interface is Italian', () => {
  expect(interfaceLanguage).toBe('it');
  expect(t('speechErrorGeneric')).toBe(it.speechErrorGeneric);
});

test('every message has Italian text', () => {
  for (const [key, value] of Object.entries(it)) {
    const text = typeof value === 'function' ? value(4, 6) : value;
    expect(typeof text).toBe('string');
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text).not.toMatch(/\{\w+\}/);
    expect(key.length).toBeGreaterThan(0);
  }
});

test('the speech errors tell what happened and what to do, in Italian', () => {
  expect(t('speechErrorNoVoice')).toMatch(/voce italiana/);
  expect(t('speechErrorNoVoice')).toMatch(/Accessibilità/);
  expect(t('speechErrorAudio')).toMatch(/audio/);
  expect(t('speechErrorGeneric')).toMatch(/Riprova/);
});

test('messages with values format them', () => {
  expect(t('demoGridFormat')(4, 6)).toBe('4 × 6');
  expect(t('demoGridName')(2, 3)).toBe('Griglia di prova: 2 righe, 3 colonne');
});
