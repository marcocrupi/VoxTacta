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
    // Every message with values takes numbers or text; 4 and 6 stand for both.
    const text =
      typeof value === 'function'
        ? (value as (...values: number[]) => string)(4, 6)
        : value;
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

test('messages with values format them, in the singular for one', () => {
  expect(t('gridSize')(2, 3)).toBe('2 righe, 3 colonne');
  expect(t('gridSize')(1, 1)).toBe('1 riga, 1 colonna');
  expect(t('cardCount')(0)).toBe('Nessuna carta');
  expect(t('cardCount')(1)).toBe('1 carta');
  expect(t('cardCount')(6)).toBe('6 carte');
  expect(t('rowsValue')(1)).toBe('1 riga');
  expect(t('columnsValue')(6)).toBe('6 colonne');
  expect(t('emptyCellName')(1, 2)).toBe('Cella vuota, riga 1, colonna 2');
  expect(t('deleteGridTitle')('Casa')).toBe('Eliminare «Casa»?');
  expect(t('gridNameTooLong')(100)).toMatch(/100 caratteri/);
});

test('the storage messages never claim more than is known', () => {
  // Nothing is deleted or overwritten without the user's confirmation.
  expect(t('recoveryBodyPolicy')).toMatch(/senza la tua conferma/);
  expect(t('recoveryBodyDamaged')).not.toMatch(/modificato|cancellato/);
  expect(t('recoveryBodyMissingWithData')).toMatch(/non è stata creata/);
  expect(t('recoveryBodyMissingUnknown')).toMatch(/non è stata creata/);
  expect(t('unsupportedBody')).toMatch(/non sono stati modificati/);
  expect(t('restoreConfirmBody')).toMatch(/restano conservati/);
  // A save whose outcome is unknown is not reported as failed or saved.
  expect(t('recoveryBodyUnconfirmedChange')).toMatch(/potrebbe/);
});
