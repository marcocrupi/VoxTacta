import { observe, decode, type Model } from '../../library/adaptive';
import { grid, card } from '../../library/testing/fixtures';

import { createPredictor } from '../prediction';
const predict = createPredictor('it', []);
test('repeated word and pair evidence promotes one candidate while retaining general alternatives', () => {
  const model = {
    step: 2,
    words: [
      ['di', 2],
      ['zefuli', 2],
    ],
    pairs: [['di zefuli', 2]],
    triples: [],
  } as const;
  const general = predict('DI ');
  expect(general).toHaveLength(3);
  expect(predict('DI ', model)).toEqual([general[0], 'ZEFULI', general[1]]);
  expect(predict('Z', model)).toContain('ZEFULI');
});

function train(message: string, count: number, initial?: Model) {
  let model = initial;
  for (let i = 0; i < count; i++) model = observe(model, message, new Set());
  return model!;
}

test('one composition cannot promote a word, including repeats, edits and replay', () => {
  const seen = new Set<string>();
  const once = observe(undefined, 'ZEFULI ZEFULI ZEFULI', seen)!;
  expect(once.words).toEqual([['zefuli', 1]]);
  expect(predict('ZEF', once)).not.toContain('ZEFULI');
  expect(observe(once, 'ZEFULI ', seen)).toBe(once);
  expect(observe(once, 'ZEFULI QUI', seen)?.words).toContainEqual([
    'zefuli',
    1,
  ]);
  expect(predict('ZEF', train('ZEFULI', 1, once))).toContain('ZEFULI');
});
test('reject whole unsafe tokens and break transitions on either side', () => {
  const message =
    "ciao a@b.com ora https://secret.biz/path domani 12345 ciao3 ++abc zz--abc www.example.com xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx io c'è";
  const model = train(message, 2);
  expect(model.words.map(([w]) => w)).toEqual([
    "c'è",
    'ciao',
    'domani',
    'io',
    'ora',
  ]);
  expect(model.pairs).toEqual([["io c'è", 2]]);
  expect(observe(model, ' ', new Set())).toBe(model);
  expect(observe(model, 'vita '.repeat(500), new Set())).toBe(model);
});
test('repeated bigrams improve rank, retain other choices and decay with use', () => {
  const target = 'HO BISOGNO DI CAMBIARE POSIZIONE';
  const before = predict('DI ');
  const model = train(target, 4);
  expect(predict('DI ', model)[0]).toBe('CAMBIARE');
  expect(predict('CAMBIARE ', model)[0]).toBe('POSIZIONE');
  expect(predict('DI ', model)).toContain(before[0]);
  const later = train('BUONA SERA', 60, model);
  expect(predict('DI ', later)).toEqual(before);
  expect(later.words).toContainEqual(['cambiare', 1]);
  expect(train('BUONA SERA', 59, model).words).toContainEqual(['sera', 16]);
  expect(later.words).toContainEqual(['sera', 9]);
});
test('same-prefix and competing context frequencies leave room for grid and general results', () => {
  const p = createPredictor('it', [
    grid(1, '', 1, 1, [card(2, 0, 0, 'Voglio chiamare Zefirix')]),
  ]);
  const model = train('CHIAMARE ZEFULI', 3, train('ZELINDO', 8));
  expect(p('CHIAMARE Z', model)).toContain('ZEFIRIX');
  expect(p('CHIAMARE Z', model)).toContain('ZEFULI');
  expect(p('Z', model)[0]).toBe('ZELINDO');
  expect(p('Z', model)).toHaveLength(3);
  expect(p('Z', model)).toContain('ZEFIRIX');
  expect(p('Z', model)).not.toContain('ZEFULI');
  expect(p('ZEFULI', model)).not.toContain('ZEFULI');
});
test('eviction is deterministic, bounded and stable on restart', () => {
  const words = Array.from(
    { length: 500 },
    (_, i) =>
      'nome' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26)),
  );
  function fill(list: string[]) {
    let m = train('FISSO', 4);
    for (let i = 0; i < list.length; i += 100)
      m = train(list.slice(i, i + 100).join(' '), 1, m);
    return m;
  }
  const model = fill(words);
  expect(model.words).toHaveLength(384);
  expect(model.words).toEqual(fill([...words].reverse()).words);
  expect(model.words[0]).toEqual(['fisso', 4]);
  const doc = { version: 2, enabled: true, models: { it: model } };
  expect(decode(JSON.stringify(doc))).toEqual(doc);
});
test.each([
  '{',
  'null',
  '{"version":2}',
  JSON.stringify({ version: 1, enabled: 1, models: {} }),
  ...[
    ['zefuli', 0],
    ['zefuli', 17],
    ['a@b.c', 2],
    ['two words', 2],
    ['zefuli', 1.2],
  ].map(row =>
    JSON.stringify({
      version: 1,
      enabled: true,
      models: { it: { step: 1, words: [row], pairs: [] } },
    }),
  ),
])('invalid adaptive file fails closed (%#)', text => {
  expect(decode(text)).toBeUndefined();
});

test('German learned histories prefer literal spelling, then recover uppercase expansion', () => {
  const de = createPredictor('de', []);
  const football = train('FUßBALL ZEFULI', 4);
  expect(de('FUSSBALL ', football)[0]).toBe('ZEFULI');
  expect(de('FUßBALL ', football)[0]).toBe('ZEFULI');
  const both = train('MASSE TANULA', 3, train('MAßE ZEFULI', 8));
  expect(de('MASSE ', both)[0]).toBe('TANULA');
  expect(de('MAßE ', both)[0]).toBe('ZEFULI');
  expect(de('MASSE Z', both)).not.toContain('TANULA');
});

test('pairs are bounded, evicted deterministically and cannot outlive a word', () => {
  const token = (i: number) =>
    'word' + String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26));
  let m: Model | undefined;
  const pairs: string[] = [];
  for (let i = 0; i < 8; i++) {
    const words = Array.from({ length: 110 }, (_, j) =>
      token(((1 + 2 * i) * j) % 113),
    );
    words
      .slice(1)
      .forEach((word, index) => pairs.push(words[index] + ' ' + word));
    m = observe(m, words.join(' '), new Set());
  }
  expect(m?.pairs).toHaveLength(512);
  expect(m?.pairs.map(([pair]) => pair)).toEqual(pairs.sort().slice(0, 512));
  const data = { version: 2, enabled: true, models: { it: m } };
  expect(decode(JSON.stringify(data))).toEqual(data);
  const aged = train('SALUTO', 128, m);
  expect(aged.words).toHaveLength(1);
  expect(aged.pairs).toEqual([]);
});

test('rejects duplicate features, unknown languages and out-of-model pair counts', () => {
  const model = train('HO SETE', 2);
  for (const broken of [
    { ...model, words: [...model.words, ...model.words] },
    { ...model, pairs: [['ho sete', 3]] },
    { ...model, pairs: [['ho fame', 1]] },
    { ...model, raw: 'HO SETE' },
    { ...model, step: 32 },
  ]) {
    expect(
      decode(
        JSON.stringify({ version: 2, enabled: true, models: { it: broken } }),
      ),
    ).toBeUndefined();
  }
  expect(
    decode(
      JSON.stringify({ version: 2, enabled: true, models: { xx: model } }),
    ),
  ).toBeUndefined();
});
