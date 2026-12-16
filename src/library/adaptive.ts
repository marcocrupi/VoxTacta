import { languages, type Language } from '../preferences';

type Counts = readonly (readonly [string, number])[];
export type Model = { step: number; words: Counts; pairs: Counts };
export type AdaptiveData = {
  version: 1;
  enabled: boolean;
  models: Partial<Record<Language, Model>>;
};
const WORDS = 384;
const PAIRS = 512;
const CAP = 16;
const INTERVAL = 32;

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
export function observe(
  previous: Model | undefined,
  message: string,
  seen: Set<string>,
) {
  if (message.length > 2048 || seen.size >= 256) return previous;
  const words = new Set<string>();
  const pairs = new Set<string>();
  let last = '';
  for (const word of message
    .normalize('NFC')
    .replace(/’/g, "'")
    .toLowerCase()
    .split(/\s+/)) {
    if (!valid(word)) {
      last = '';
      continue;
    }
    if (!seen.has(word)) words.add(word);
    if (last && !seen.has(last + ' ' + word)) pairs.add(last + ' ' + word);
    last = word;
  }
  if ((!words.size && !pairs.size) || seen.size + words.size + pairs.size > 256)
    return previous;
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
  return {
    step,
    words: vocabulary,
    pairs: update(previous?.pairs, pairs)
      .filter(([pair]) => pair.split(' ').every(w => kept.has(w)))
      .slice(0, PAIRS),
  };
}

function validCounts(
  rows: Counts,
  limit: number,
  vocabulary?: Map<string, number>,
) {
  if (!Array.isArray(rows) || rows.length > limit) return false;
  return (
    rows.every((row, i) => {
      if (!Array.isArray(row) || row.length !== 2) return false;
      const [key, n] = row;
      if (
        typeof key !== 'string' ||
        !Number.isInteger(n) ||
        n < 1 ||
        n > CAP ||
        (i > 0 && order(rows[i - 1], [key, n]) >= 0)
      )
        return false;
      if (!vocabulary) return valid(key);
      const parts = key.split(' ');
      return (
        parts.length === 2 && parts.every(w => (vocabulary.get(w) ?? 0) >= n)
      );
    }) && new Map(rows).size === rows.length
  );
}

// Accept only our bounded, canonical wire representation. A partial
// document must never authorize collection.
export function decode(text: string): AdaptiveData | undefined {
  try {
    if (text.length > 512 * 1024) return;
    const { version, enabled, models } = JSON.parse(text);
    if (
      version !== 1 ||
      typeof enabled !== 'boolean' ||
      !models ||
      typeof models !== 'object' ||
      Array.isArray(models)
    )
      return;
    for (const lang of Object.keys(models) as Language[]) {
      if (!languages.includes(lang)) return;
      const model = models[lang];
      const { step, words, pairs } = model;
      if (
        Object.keys(model).length !== 3 ||
        !Number.isInteger(step) ||
        step < 0 ||
        step >= INTERVAL ||
        !validCounts(words, WORDS) ||
        !validCounts(pairs, PAIRS, new Map(words))
      )
        return;
    }
    const data = { version, enabled, models };
    if (JSON.stringify(data) === text) return data;
  } catch {
    return;
  }
}
