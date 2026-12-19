import { decode, observe, type Model } from '../../library/adaptive';
import { createPredictor } from '../prediction';

const it = createPredictor('it', []);

// Each message is a separate composition, read once.
function train(messages: readonly string[], initial?: Model) {
  let model = initial;
  for (const message of messages) model = observe(model, message, new Set());
  return model!;
}
const repeat = (messages: readonly string[], times: number) =>
  Array.from({ length: times }, () => messages).flat();
// The same profile without its two-word contexts behaves exactly as P3.
const bigramsOnly = (model: Model): Model => ({ ...model, triples: [] });

const po = [
  ['VOGLIO CAMBIARE', 'POSIZIONE'],
  ['POSSIAMO CAMBIARE', 'CANALE'],
  ['DEVO CAMBIARE', 'MAGLIETTA'],
] as const;
const phrases = po.map(([context, next]) => context + ' ' + next);

test('two previous words distinguish continuations of the same last word', () => {
  const model = train(repeat(phrases, 3));
  for (const [context, next] of po) {
    expect(it(context + ' ', model)[0]).toBe(next);
    expect(it(context + ' ' + next.slice(0, 2), model)[0]).toBe(next);
    expect(it(context + ' ', model)).toHaveLength(3);
  }
  // Equal pair counts: the bigram alone gives every context one answer.
  const shared = po.map(
    ([context]) => it(context + ' ', bigramsOnly(model))[0],
  );
  expect(new Set(shared).size).toBe(1);
});

test('a trigram needs two independent compositions and unseen contexts keep P3 ranking', () => {
  const habit = train(repeat(['VOGLIO CAMBIARE POSIZIONE'], 3));
  const once = train(['POSSIAMO CAMBIARE CANALE'], habit);
  expect(once.triples).toContainEqual(['possiamo cambiare canale', 1]);
  expect(it('POSSIAMO CAMBIARE ', once)).toEqual(
    it('POSSIAMO CAMBIARE ', bigramsOnly(once)),
  );
  expect(it('POSSIAMO CAMBIARE ', once)[0]).toBe('POSIZIONE');
  // Reading the same composition again adds nothing.
  const seen = new Set<string>();
  const first = observe(habit, 'POSSIAMO CAMBIARE CANALE', seen)!;
  expect(observe(first, 'POSSIAMO CAMBIARE CANALE', seen)).toBe(first);

  // Two independent compositions of the exact context lead at once, even
  // against a stronger pair: one visible slot must show it.
  const twice = train(['POSSIAMO CAMBIARE CANALE'], once);
  const ranked = it('POSSIAMO CAMBIARE ', twice);
  expect(ranked[0]).toBe('CANALE');
  expect(ranked.slice(1)).toEqual(
    it('POSSIAMO CAMBIARE ')
      .filter(word => word !== 'CANALE')
      .slice(0, 2),
  );
  for (const context of [
    'DOBBIAMO CAMBIARE ',
    'CAMBIARE ',
    'DOBBIAMO CAMBIARE P',
  ])
    expect(it(context, twice)).toEqual(it(context, bigramsOnly(twice)));
  expect(it('VOGLIO CAMBIARE ', twice)[0]).toBe('POSIZIONE');
});

test('one adaptive promotion per set, the remaining general order is preserved', () => {
  const model = train([
    ...repeat(['VOGLIO CAMBIARE POSIZIONE'], 5),
    ...repeat(['POSSIAMO CAMBIARE CANALE'], 3),
  ]);
  const general = it('POSSIAMO CAMBIARE ');
  expect(general).not.toContain('POSIZIONE');
  const result = it('POSSIAMO CAMBIARE ', model);
  expect(result[0]).toBe('CANALE');
  expect(result.slice(1)).toEqual(
    general.filter(word => word !== 'CANALE').slice(0, 2),
  );
  // A typed prefix that excludes the trigram falls back to the pair.
  expect(it('POSSIAMO CAMBIARE PO', model)[0]).toBe('POSIZIONE');
});

test('each distinct trigram counts once per composition and never across rejected tokens', () => {
  const seen = new Set<string>();
  const model = observe(undefined, 'IO VADO IO VADO IO', seen)!;
  expect(model.triples).toEqual([
    ['io vado io', 1],
    ['vado io vado', 1],
  ]);
  expect(observe(model, 'IO VADO IO VADO IO VADO', seen)).toBe(model);
  // An edit adds only the new context on the next Read.
  const edited = observe(model, 'IO VADO IO VADO VIA', seen)!;
  expect(edited.triples).toContainEqual(['io vado via', 1]);
  expect(edited.triples).toContainEqual(['io vado io', 1]);

  const broken = observe(
    undefined,
    'IO VADO 3 CASA ORA SUBITO A@B.IT DOMANI POI',
    new Set(),
  )!;
  expect(broken.triples).toEqual([['casa ora subito', 1]]);
  expect(broken.pairs.map(([pair]) => pair)).toEqual([
    'casa ora',
    'domani poi',
    'io vado',
    'ora subito',
  ]);
});

function name(i: number) {
  return 'nome' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
}
const chain = (i: number) => [name(i), name(i + 1), name(i + 2)].join(' ');
// Four compositions of 50 separate three-word chains (a digit breaks them).
function chains(count: number) {
  const all = Array.from({ length: count }, (_, i) => chain(i));
  return Array.from({ length: Math.ceil(count / 50) }, (_, i) =>
    all.slice(i * 50, i * 50 + 50).join(' 1 '),
  );
}

test('trigrams have their own budget and leave the P3 word and pair limits intact', () => {
  const long = Array.from({ length: 100 }, (_, i) => name(i)).join(' ');
  const model = observe(undefined, long, new Set())!;
  expect(model.words).toHaveLength(100);
  expect(model.pairs).toHaveLength(99);
  expect(model.triples).toHaveLength(98);

  // Few words and pairs, but more than 256 distinct contexts.
  let state = 7;
  const tokens = Array.from({ length: 600 }, () => {
    state = (state * 48271) % 2147483647;
    return 'abcdefgh'[state % 8];
  });
  const contexts = new Set(
    tokens.slice(2).map((t, i) => tokens[i] + tokens[i + 1] + t),
  );
  expect(contexts.size).toBeGreaterThan(256);
  const crowded = observe(undefined, tokens.join(' '), new Set())!;
  expect(crowded.words).toHaveLength(8);
  expect(crowded.pairs.length).toBeGreaterThan(8);
  expect(crowded.triples).toEqual([]);
});

test('trigram counts are capped, decay with the profile and are evicted deterministically', () => {
  const capped = train(repeat(['VOGLIO CAMBIARE CANALE'], 20));
  expect(capped.triples).toEqual([['voglio cambiare canale', 16]]);

  const strong = train(repeat(['POSSIAMO CAMBIARE CANALE'], 4));
  const later = train(repeat(['BUONA SERA'], 60), strong);
  expect(later.triples).toEqual([['possiamo cambiare canale', 1]]);
  expect(later.pairs).toContainEqual(['cambiare canale', 1]);
  expect(it('POSSIAMO CAMBIARE ', later)).toEqual(
    it('POSSIAMO CAMBIARE ', bigramsOnly(later)),
  );
  expect(train(repeat(['BUONA SERA'], 128), strong).triples).toEqual([]);

  const fill = (list: string[]) =>
    train(list, train(repeat(['IO VADO VIA'], 2)));
  const full = fill(chains(200));
  expect(full.triples).toHaveLength(160);
  expect(full.triples[0]).toEqual(['io vado via', 2]);
  expect(full.triples).toEqual(fill([...chains(200)].reverse()).triples);
  const keys = full.triples.slice(1).map(([key]) => key);
  expect(keys).toEqual([...keys].sort());
  expect(keys[0]).toBe(chain(0));
  const pairs = new Set(full.pairs.map(([pair]) => pair));
  for (const [key] of full.triples) {
    const [a, b, c] = key.split(' ');
    expect(pairs.has(a + ' ' + b) && pairs.has(b + ' ' + c)).toBe(true);
  }
});

test('a context cannot outlive either of its pairs', () => {
  const base = train(['ALFA BETA GAMMA']);
  expect(base.triples).toEqual([['alfa beta gamma', 1]]);
  // 600 pairs that sort first, every chain broken after two words.
  const early = (i: number) => 'aa' + String.fromCharCode(97 + i);
  const flood: string[] = [];
  for (let a = 0; a < 26; a++)
    for (let b = 0; b < 26; b++)
      if (a !== b) flood.push(early(a) + ' ' + early(b));
  const messages = Array.from({ length: 6 }, (_, i) =>
    flood.slice(i * 100, i * 100 + 100).join(' 1 '),
  );
  const model = train(messages, base);
  expect(model.words.map(([word]) => word)).toContain('gamma');
  expect(model.pairs.map(([pair]) => pair)).not.toContain('alfa beta');
  expect(model.triples).toEqual([]);
  const doc = { version: 2, enabled: true, models: { it: model } };
  expect(decode(JSON.stringify(doc))).toEqual(doc);
});

test('German contexts prefer literal spelling, then recover the uppercase expansion', () => {
  const de = createPredictor('de', []);
  const football = train([
    ...repeat(['DER FUßBALL ROLLT'], 3),
    ...repeat(['MEIN FUßBALL PLATZT'], 4),
  ]);
  expect(de('DER FUSSBALL ', football)[0]).toBe('ROLLT');
  expect(de('DER FUßBALL ', football)[0]).toBe('ROLLT');
  expect(de('MEIN FUSSBALL ', football)[0]).toBe('PLATZT');
  const both = train([
    ...repeat(['DIE MAßE STIMMEN'], 4),
    ...repeat(['DIE MASSE WÄCHST'], 3),
    ...repeat(['GROßE MASSE ZÄHLT'], 5),
  ]);
  expect(de('DIE MASSE ', both)[0]).toBe('WÄCHST');
  expect(de('DIE MAßE ', both)[0]).toBe('STIMMEN');
});

test('P3 statistics migrate without losing words, pairs or the switch', () => {
  const p3 = {
    version: 1,
    enabled: true,
    models: {
      it: {
        step: 3,
        words: [
          ['ciao', 2],
          ['mamma', 2],
        ],
        pairs: [['ciao mamma', 2]],
      },
      de: { step: 0, words: [['hallo', 1]], pairs: [] },
    },
  };
  expect(decode(JSON.stringify(p3))).toEqual({
    version: 2,
    enabled: true,
    models: {
      it: { ...p3.models.it, triples: [] },
      de: { ...p3.models.de, triples: [] },
    },
  });
  const off = { version: 1, enabled: false, models: {} };
  expect(decode(JSON.stringify(off))).toEqual({ ...off, version: 2 });
  const model = train(repeat(phrases, 2));
  const current = { version: 2, enabled: true, models: { it: model } };
  expect(decode(JSON.stringify(current))).toEqual(current);
});

const valid = train(repeat(['VOGLIO CAMBIARE CANALE'], 2));
test.each([
  ['v1 with contexts', { version: 1, enabled: true, models: { it: valid } }],
  [
    'v2 without contexts',
    {
      version: 2,
      enabled: true,
      models: { it: { ...valid, triples: undefined } },
    },
  ],
  ['above its pair', { ...valid, triples: [['voglio cambiare canale', 3]] }],
  ['missing pair', { ...valid, triples: [['voglio cambiare posto', 1]] }],
  ['four words', { ...valid, triples: [['voglio cambiare canale ora', 1]] }],
  ['two words', { ...valid, triples: [['voglio cambiare', 1]] }],
  ['double space', { ...valid, triples: [['voglio  cambiare', 1]] }],
  ['zero', { ...valid, triples: [['voglio cambiare canale', 0]] }],
  [
    'duplicate',
    {
      ...valid,
      triples: [
        ['voglio cambiare canale', 1],
        ['voglio cambiare canale', 1],
      ],
    },
  ],
  ['future version', { version: 3, enabled: true, models: { it: valid } }],
])('inconsistent contexts fail closed: %s', (_, value) => {
  const doc =
    'version' in value
      ? value
      : { version: 2, enabled: true, models: { it: value } };
  expect(decode(JSON.stringify(doc))).toBeUndefined();
});

test('an oversized trigram table fails closed', () => {
  const model = train(chains(200));
  const table = (count: number) =>
    Array.from({ length: count }, (_, i) => [chain(i), 1]).sort(([a], [b]) =>
      a < b ? -1 : 1,
    );
  const doc = (count: number) => ({
    version: 2,
    enabled: true,
    models: { it: { ...model, triples: table(count) } },
  });
  expect(decode(JSON.stringify(doc(161)))).toBeUndefined();
  expect(decode(JSON.stringify(doc(160)))).toEqual(doc(160));
});

// Every key at the maximum length with two-byte letters, every count at
// the cap: the largest canonical file must fit the 512 KiB native limit.
test('the largest possible profile fits the native file limit', () => {
  const alphabet = 'àáâãäåæçèéêëìíîïðñòóôõö';
  const word = (i: number) => {
    let text = '';
    for (let n = i, k = 0; k < 24; k++, n = Math.floor(n / alphabet.length))
      text = alphabet[n % alphabet.length] + text;
    return text;
  };
  const words = Array.from({ length: 384 }, (_, i) => word(i));
  const edges = [
    ...words.map((w, i) => w + ' ' + words[(i + 1) % 384]),
    ...words.slice(0, 128).map((w, i) => w + ' ' + words[i + 2]),
  ];
  const contexts = words
    .slice(0, 160)
    .map((w, i) => [w, words[i + 1], words[i + 2]].join(' '));
  const ranked = (keys: string[]) => [...keys].sort().map(key => [key, 16]);
  const model = {
    step: 31,
    words: ranked(words),
    pairs: ranked(edges),
    triples: ranked(contexts),
  };
  const doc = {
    version: 2,
    enabled: false,
    models: { it: model, en: model, es: model, fr: model, de: model },
  };
  const text = JSON.stringify(doc);
  expect(decode(text)).toEqual(doc);
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  expect(bytes).toBeGreaterThan(490_000);
  expect(bytes).toBeLessThanOrEqual(512 * 1024);
});
