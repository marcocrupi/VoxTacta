/**
 * Synthetic demonstration content for the Design System Foundation (DSF).
 *
 * Not product data: it is not stored, not the D10 starter grid and not read
 * by any feature. The pictograms in ./images were drawn for this
 * demonstration. PO M1 keeps this module until a later milestone replaces it
 * (docs/ROADMAP.md).
 *
 * @format
 */

import type { GridCard } from '../../ui/CardGrid';

export type DemoGrid = {
  id: string;
  rows: number;
  columns: number;
  cards: GridCard[];
};

const images = {
  acqua: require('./images/acqua.png'),
  mela: require('./images/mela.png'),
  casa: require('./images/casa.png'),
  sole: require('./images/sole.png'),
};

type Row = ReadonlyArray<string | null>;

/**
 * Builds the cards of a grid from its rows. `null` is an empty cell. A label
 * that names a demonstration image gets that image.
 */
function cardsFromRows(id: string, rows: readonly Row[]): GridCard[] {
  return rows.flatMap((labels, row) =>
    labels.flatMap((label, column) => {
      if (label === null) {
        return [];
      }
      const imageName = label.toLowerCase();
      const image =
        imageName in images
          ? images[imageName as keyof typeof images]
          : undefined;
      return [{ key: `${id}-${row}-${column}`, row, column, label, image }];
    }),
  );
}

function grid(id: string, rows: readonly Row[]): DemoGrid {
  return {
    id,
    rows: rows.length,
    columns: rows[0].length,
    cards: cardsFromRows(id, rows),
  };
}

export const demoGrids: readonly DemoGrid[] = [
  grid('demo-2x3', [
    ['Sì', 'No', 'Acqua'],
    ['Aiuto', null, 'Basta'],
  ]),
  grid('demo-4x6', [
    ['Sì', 'No', 'Ciao', 'Grazie', 'Per favore', null],
    ['Acqua', 'Mela', 'Casa', 'Sole', null, 'Aiuto'],
    ['Voglio', 'Non voglio', 'Ancora', 'Basta', null, 'Bagno'],
    [
      'Ho fame',
      'Ho sete',
      'Ho bisogno di una pausa',
      null,
      'Mi fa male',
      'Va bene',
    ],
  ]),
  grid('demo-6x6', [
    ['Io', 'Tu', 'Voglio', 'Non', 'Ancora', 'Basta'],
    ['Sì', 'No', 'Ciao', 'Grazie', null, 'Aiuto'],
    ['Acqua', 'Mela', 'Casa', 'Sole', null, 'Bagno'],
    ['Mangiare', 'Bere', 'Andare', 'Giocare', 'Dormire', null],
    ['Mi piace', 'Non mi piace', null, 'Aspetta', 'Finito', 'Dopo'],
    [
      null,
      'Mi fa male',
      'Ho bisogno di una pausa',
      null,
      'Va bene',
      'Non lo so',
    ],
  ]),
];

export const defaultDemoGridId = 'demo-4x6';
