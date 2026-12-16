import { card, grid } from '../../library/testing/fixtures';
import { type Language, languages } from '../../preferences';
import { createPredictor, complete } from '../prediction';

const cases: [Language, string, string, string, string][] = [
  ['it', 'PERCH', 'PERCHÉ', 'HO BISOGNO ', 'DI'],
  ['en', 'DON', "DON'T", 'THANK YOU ', 'VERY'],
  ['es', 'MANAN', 'MAÑANA', 'POR ', 'FAVOR'],
  ['fr', 'AUJOUR', "AUJOURD'HUI", 'JE SUIS ', 'FATIGUÉ'],
  ['de', 'MOCHT', 'MÖCHTE', 'ICH HABE ', 'DURST'],
];

test.each(cases)(
  '%s ranks completions and conversational continuations locally',
  (language, prefix, word, message, next) => {
    const predict = createPredictor(language, []);
    expect(predict(prefix)).toContain(word);
    expect(predict(message)).toContain(next);
    expect(predict(message + next.slice(0, -1))).toContain(next);
    expect(predict('QZXQZZ')).toEqual([]);
    expect(predict('QZXQZZ ')).toHaveLength(3);
    const choices = predict('A');
    expect(new Set(choices).size).toBe(3);
    expect(choices.every(item => item.startsWith('A'))).toBe(true);
  },
);

const personal = [
  grid(1, 'ExcludedName', 2, 2, [
    card(2, 0, 0, 'Voglio chiamare Zefirix'),
    card(3, 0, 1, 'I need Quorvax'),
    card(4, 1, 0, 'Ho sete. Voglio acqua'),
    card(5, 1, 1, 'Chiamare domani'),
  ]),
];

test('language evidence belongs to a label and never to a whole library or a grid name', () => {
  const before = JSON.stringify(personal);
  const it = createPredictor('it', personal);
  expect(it('ZEF')[0]).toBe('ZEFIRIX');
  expect(it('VOGLIO CHIAMARE ')[0]).toBe('ZEFIRIX');
  expect(it('QUORV')).toEqual([]);
  expect(it('EXCLUDEDN')).toEqual([]);
  expect(it('SETE ')[0]).not.toBe('VOGLIO');
  expect(createPredictor('en', personal)('I NEED ')[0]).toBe('QUORVAX');
  for (const language of languages.filter(id => id !== 'it')) {
    expect(createPredictor(language, personal)('ZEF')).not.toContain('ZEFIRIX');
  }
  expect(createPredictor('it', [])('ZEF')).not.toContain('ZEFIRIX');
  expect(JSON.stringify(personal)).toBe(before);
});

test('trigram beats competing bigram, then backs off to bigram and frequency', () => {
  const predict = createPredictor('en', []);
  expect(predict('I NEED A ')[0]).toBe('BREAK');
  expect(predict('XYZZY NEED ')[0]).toBe('HELP');
  expect(predict('XYZZY TH')[0]).toBe('THE');
});

test('canonical equivalence, apostrophes, upper case and token boundaries', () => {
  const fr = createPredictor('fr', []);
  expect(fr('J’AI BESOIN ')).toContain("D'AIDE");
  expect(fr('L' + 'EAU')).toContain("L'EAU");
  expect(fr('E\u0301T')).toEqual(fr('ÉT'));
  expect(fr('ÉT').every(w => w.startsWith('ÉT'))).toBe(true);
  expect(complete('🐈  UN PE', 'PEU')).toBe('🐈  UN PEU ');
  expect(complete('BONJOUR ', 'TOUS')).toBe('BONJOUR TOUS ');
});

test('no data disables predictions without affecting edits', () => {
  expect(
    createPredictor('it', personal, () => {
      throw new Error('unavailable');
    })('VO'),
  ).toEqual([]);
  expect(createPredictor('fr', [], () => null)('JE ')).toEqual([]);
});

test.each([
  ['es', 'No'],
  ['it', 'Non'],
] as const)(
  'a shared %s token alone cannot assign a name to that language',
  (language, shared) => {
    const ambiguous = [grid(1, '', 1, 1, [card(2, 0, 0, shared + ' Vazuzix')])];
    expect(createPredictor(language, ambiguous)('VAZU')).not.toContain(
      'VAZUZIX',
    );
  },
);

test('the German extra key and French accents survive completion and implicit punctuation', () => {
  expect(createPredictor('de', [])('STRAß')).toContain('STRAßE');
  expect(createPredictor('fr', [])('LHÔP')).toContain("L'HÔPITAL");
});

test('a saved combination can distinguish two contexts with the same last word', () => {
  const personalGrid = grid(1, 'grid', 1, 2, [
    card(2, 0, 0, 'Voglio chiamare Zefirix'),
    card(3, 0, 1, 'Posso chiamare Nuvora'),
  ]);
  const predict = createPredictor('it', [personalGrid]);
  expect(predict('POSSO CHIAMARE ')[0]).toBe('NUVORA');
  expect(predict('VOGLIO CHIAMARE ')[0]).toBe('ZEFIRIX');
});

function fromLabel(language: Language, label: string) {
  return createPredictor(language, [grid(1, '', 1, 1, [card(2, 0, 0, label)])]);
}

test('stronger phrase evidence wins over a competing word, ties abstain', () => {
  const es = createPredictor('es', []);
  const music = 'Quando torna la maestra di musica';
  for (const prefix of ['QU', 'QUANDO ', 'MAESTRA ']) {
    expect(fromLabel('es', music)(prefix)).toEqual(es(prefix));
  }
  expect(fromLabel('it', music)('QUANDO ')[0]).toBe('TORNA');
  const label = 'Voglio parlare con la maestra Zefulix';
  for (const prefix of ['VO', 'ZEFU', 'MAESTRA ']) {
    expect(fromLabel('es', label)(prefix)).toEqual(es(prefix));
  }
  expect(fromLabel('it', label)('MAESTRA ')[0]).toBe('ZEFULIX');
  expect(fromLabel('it', label.replace('Zefulix', 'Zefumax'))('ZEFU')).toEqual([
    'ZEFUMAX',
  ]);
  expect(createPredictor('it', [])('ZEFU')).toEqual([]);
  for (const language of ['it', 'es'] as const) {
    expect(
      fromLabel(language, 'Voglio maestra maestra Zefulix')('ZEFU'),
    ).toEqual([]);
  }
});

test('expanded German spelling retains one- and two-word histories without merging literal keys', () => {
  const de = createPredictor('de', []);
  expect(de(complete('FUSSB', de('FUSSB')[0]))).toEqual([
    'IST',
    'SPIELEN',
    'GESPIELT',
  ]);
  expect(de('FUSSBALL ')).toEqual(de('FUßBALL '));
  expect(de('STRASSE ')).toEqual(de('STRAßE '));
  expect(de('DIE STRASSE ')).toEqual(de('DIE STRAßE '));
  expect(de('FUSSBALL IST ')).toEqual(de('FUßBALL IST '));
  expect(de('ICH MUSS ')[0]).toBe('ZUR');
  expect(de('ICH MUß ')[0]).toBe('WISSEN');
  expect(de('GRÖSS')).toContain('GRÖSSER');
});

test('German card histories support both spellings and retain exact matches', () => {
  const de = fromLabel(
    'de',
    'Ich will Fußball spielen. Ich mag Fußball schauen',
  );
  expect(de('FUSSBALL ')[0]).toBe('SPIELEN');
  expect(de('MAG FUSSBALL ')[0]).toBe('SCHAUEN');
  expect(de('MAG FUßBALL ')[0]).toBe('SCHAUEN');
  const different = fromLabel(
    'de',
    'Ich will Maße prüfen. Ich will Masse messen',
  );
  expect(different('WILL MASSE ')[0]).toBe('MESSEN');
  expect(different('WILL MAßE ')[0]).toBe('PRÜFEN');
});
