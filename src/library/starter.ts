/**
 * The starter grid written at the first launch (D10, PO M2A): one editable
 * 2 x 3 localized grid. Its name and labels are user content, not interface
 * strings: once written they belong to the user and are never translated.
 *
 * Pure TypeScript: no React, React Native or native imports.
 *
 * @format
 */

import { defaultPreferences, type Language } from '../preferences';
import type { LibraryDocument } from './types';

export const STARTER_GRID_NAME = 'Comunicazione quotidiana';

/** The labels by row, left to right (PO M2A). */
const starters = {
  it: {
    name: STARTER_GRID_NAME,
    rows: [
      ['Sì', 'No', 'Aiutami'],
      ['Ho sete', 'Ho dolore', 'Sono stanco'],
    ],
  },
  en: {
    name: 'Everyday communication',
    rows: [
      ['Yes', 'No', 'Help me'],
      ['I am thirsty', 'I am in pain', 'I am tired'],
    ],
  },
  es: {
    name: 'Comunicación diaria',
    rows: [
      ['Sí', 'No', 'Ayúdame'],
      ['Tengo sed', 'Me duele', 'Estoy cansado'],
    ],
  },
  fr: {
    name: 'Communication quotidienne',
    rows: [
      ['Oui', 'Non', 'Aide-moi'],
      ['J’ai soif', 'J’ai mal', 'Je suis fatigué'],
    ],
  },
  de: {
    name: 'Alltagskommunikation',
    rows: [
      ['Ja', 'Nein', 'Hilf mir'],
      ['Ich habe Durst', 'Ich habe Schmerzen', 'Ich bin müde'],
    ],
  },
} as const;

/** A new starter document; newId gives a fresh identifier per call. */
export function createStarterDocument(
  newId: () => string,
  language: Language = 'it',
): LibraryDocument {
  const { name, rows } = starters[language];
  return {
    schemaVersion: 3,
    settings: defaultPreferences(language),
    grids: [
      {
        id: newId(),
        name,
        rows: rows.length,
        columns: rows[0].length,
        cards: rows.flatMap((labels, row) =>
          labels.map((label, column) => ({
            id: newId(),
            label,
            row,
            column,
            imageId: null,
          })),
        ),
      },
    ],
    images: [],
  };
}
