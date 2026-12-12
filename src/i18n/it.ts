/**
 * Italian interface strings, the only catalog (D13).
 *
 * @format
 */

import type { Strings } from './strings';

export const it: Strings = {
  speechErrorNoVoice:
    'Nessuna voce italiana disponibile su questo iPad. Puoi aggiungerne una nelle impostazioni di Accessibilità.',
  speechErrorAudio:
    "L'audio non è disponibile in questo momento. Riprova tra poco.",
  speechErrorGeneric:
    'Non è stato possibile pronunciare il messaggio. Riprova.',
  demoGridFormat: (rows, columns) => `${rows} × ${columns}`,
  demoGridName: (rows, columns) =>
    `Griglia di prova: ${rows} righe, ${columns} colonne`,
};
