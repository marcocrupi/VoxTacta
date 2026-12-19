import { languages, type Language } from '../preferences';

type Counts = readonly (readonly [string, number])[];
export type Model = {
  step: number;
  words: Counts;
  pairs: Counts;
  triples: Counts;
};
export type AdaptiveData = {
  version: 2;
  enabled: boolean;
  models: Partial<Record<Language, Model>>;
};
const WORDS = 384;
const PAIRS = 512;
// The largest canonical file for five languages must stay below the
// 512 KiB native limit (about 500,000 bytes with 160 contexts each).
const TRIPLES = 160;
const CAP = 16;
const INTERVAL = 32;
// Distinct words and pairs, and separately three-word contexts, that one
// composition may contribute.
const FEATURES = 256;

function valid(word: string) {
  return (
    word.length <= 24 && /^[a-zßà-öø-ÿœ]+(?:['-][a-zßà-öø-ÿœ]+)*$/.test(word)
  );
}

function order([a, x]: Counts[number], [b, y]: Counts[number]) {
  return y - x || (a < b ? -1 : a > b ? 1 : 0);
}

// A composition can contribute each feature only once. The caller drops
// this bounded set when the field empties or the privacy setting changes.
// It holds words and pairs as in P3, plus three-word contexts.
export function observe(
  previous: Model | undefined,
  message: string,
  seen: Set<string>,
) {
  let known = 0;
  for (const feature of seen) if (feature.split(' ').length < 3) known++;
  if (message.length > 2048 || known >= FEATURES) return previous;
  const words = new Set<string>();
  const pairs = new Set<string>();
  let triples = new Set<string>();
  let before = '';
  let last = '';
  for (const word of message
    .normalize('NFC')
    .replace(/’/g, "'")
    .toLowerCase()
    .split(/\s+/)) {
    if (!valid(word)) {
      before = last = '';
      continue;
    }
    if (!seen.has(word)) words.add(word);
    if (last && !seen.has(last + ' ' + word)) pairs.add(last + ' ' + word);
    const triple = before + ' ' + last + ' ' + word;
    if (before && !seen.has(triple)) triples.add(triple);
    before = last;
    last = word;
  }
  if (known + words.size + pairs.size > FEATURES) return previous;
  // A very long composition still teaches words and pairs as in P3.
  if (seen.size - known + triples.size > FEATURES) triples = new Set();
  if (!words.size && !pairs.size && !triples.size) return previous;
  const first = !seen.size;
  const step = ((previous?.step ?? 0) + (first ? 1 : 0)) % INTERVAL;
  const decay = first && step === 0;
  function update(old: Counts = [], additions: Set<string>) {
    const counts = new Map<string, number>();
    for (const [key, n] of old) {
      const value = decay ? Math.floor(n / 2) : n;
      if (value) counts.set(key, value);
    }
    for (const key of additions) {
      seen.add(key);
      counts.set(key, Math.min(CAP, (counts.get(key) ?? 0) + 1));
    }
    return Array.from(counts).sort(order);
  }
  const vocabulary = update(previous?.words, words).slice(0, WORDS);
  const kept = new Map(vocabulary);
  const bigrams = update(previous?.pairs, pairs)
    .filter(([pair]) => pair.split(' ').every(w => kept.has(w)))
    .slice(0, PAIRS);
  const linked = new Map(bigrams);
  return {
    step,
    words: vocabulary,
    pairs: bigrams,
    // A context never outlives either of its pairs.
    triples: update(previous?.triples, triples)
      .filter(([triple]) => {
        const [a, b, c] = triple.split(' ');
        return linked.has(a + ' ' + b) && linked.has(b + ' ' + c);
      })
      .slice(0, TRIPLES),
  };
}

// Every entry needs a smaller key and its own parts with at least its count.
function validCounts(
  rows: Counts,
  limit: number,
  member: (key: string, n: number) => boolean,
) {
  if (!Array.isArray(rows) || rows.length > limit) return false;
  return (
    rows.every((row, i) => {
      if (!Array.isArray(row) || row.length !== 2) return false;
      const [key, n] = row;
      return (
        typeof key === 'string' &&
        Number.isInteger(n) &&
        n >= 1 &&
        n <= CAP &&
        (i === 0 || order(rows[i - 1], [key, n]) < 0) &&
        member(key, n)
      );
    }) && new Map(rows).size === rows.length
  );
}

function within(counts: Map<string, number>, keys: string[], n: number) {
  return keys.every(key => (counts.get(key) ?? 0) >= n);
}

// Accept only our bounded, canonical wire representation. A partial
// document must never authorize collection. Version 1 (P3) has no
// contexts and is migrated in memory; it is rewritten on the next save.
export function decode(text: string): AdaptiveData | undefined {
  try {
    if (text.length > 512 * 1024) return;
    const { version, enabled, models } = JSON.parse(text);
    if (
      (version !== 1 && version !== 2) ||
      typeof enabled !== 'boolean' ||
      !models ||
      typeof models !== 'object' ||
      Array.isArray(models)
    )
      return;
    const current: AdaptiveData['models'] = {};
    for (const lang of Object.keys(models) as Language[]) {
      if (!languages.includes(lang)) return;
      const model = models[lang];
      const { step, words, pairs } = model;
      const triples = version === 1 ? [] : model.triples;
      if (
        Object.keys(model).length !== version + 2 ||
        !Number.isInteger(step) ||
        step < 0 ||
        step >= INTERVAL ||
        !validCounts(words, WORDS, valid)
      )
        return;
      const vocabulary = new Map<string, number>(words);
      const pair = (key: string, n: number) => {
        const parts = key.split(' ');
        return parts.length === 2 && within(vocabulary, parts, n);
      };
      if (!validCounts(pairs, PAIRS, pair)) return;
      const linked = new Map<string, number>(pairs);
      const triple = (key: string, n: number) => {
        const [a, b, c, ...rest] = key.split(' ');
        return (
          c !== undefined &&
          !rest.length &&
          within(linked, [a + ' ' + b, b + ' ' + c], n)
        );
      };
      if (!validCounts(triples, TRIPLES, triple)) return;
      current[lang] = { step, words, pairs, triples };
    }
    if (JSON.stringify({ version, enabled, models }) === text)
      return { version: 2, enabled, models: current };
  } catch {
    return;
  }
}
