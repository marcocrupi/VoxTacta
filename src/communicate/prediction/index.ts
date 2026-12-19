import type { Model } from '../../library/adaptive';
import type { Grid } from '../../library/types';
import type { Language } from '../../preferences';

type Tables = { starts: string; words: string; pairs: string; triples: string };

// Metro bundles these offline. Card classification can consult the other
// vocabularies, but only the active language provides predictions.
const loaders: Record<Language, () => Tables> = {
  it: () => require('./data/it.json'),
  en: () => require('./data/en.json'),
  es: () => require('./data/es.json'),
  fr: () => require('./data/fr.json'),
  de: () => require('./data/de.json'),
};

export function complete(message: string, word: string) {
  return message.slice(0, message.lastIndexOf(' ') + 1) + word + ' ';
}

function canonical(text: string) {
  return text.normalize('NFC').replace(/’/g, "'").toLowerCase();
}

// The letter board has no punctuation keys. Let LEAU find L'EAU and
// MOCH find MÖCHTE, but respect an explicitly entered accent.
function fold(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'-]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae');
}

function display(word: string, prefix: string) {
  return prefix.includes('ß')
    ? word
        .split('ß')
        .map(part => part.toUpperCase())
        .join('ß')
    : word.toUpperCase();
}

function matches(word: string, prefix: string, key: string) {
  if (word.startsWith(prefix)) return true;
  if (prefix.length === 1 || !/[^a-z]/.test(word)) return false;
  if (prefix !== key) {
    const literal = word.replace(/['-]/g, '');
    return (
      literal.startsWith(prefix) ||
      literal.replace(/ß/g, 'ss').startsWith(prefix)
    );
  }
  return fold(word).startsWith(key);
}

function prefixIndex(words: string) {
  const index = new Map<string, string>();
  for (const row of words.split('\n')) {
    const colon = row.indexOf(':');
    index.set(row.slice(0, colon), row.slice(colon + 1));
  }
  return index;
}

// A grid often repeats the same words. Cache only for this comparison.
function distinctive(index: Map<string, string>) {
  const known = new Map<string, boolean>();
  return (word: string) => {
    let result = known.get(word);
    if (result === undefined) {
      const bucket = index.get(fold(word).slice(0, 2));
      result = !!bucket?.includes(' ' + word + ' ');
      known.set(word, result);
    }
    return result;
  };
}

function personalVocabulary(
  grids: readonly Grid[],
  language: Language,
  prefixes: Map<string, string>,
) {
  const personal = new Map<string, Set<string>>();
  const local = distinctive(prefixes);
  let others: ReturnType<typeof distinctive>[] | null | undefined;
  function eligible(words: string[]) {
    const tokens = [...new Set(words)];
    const remaining = tokens.filter(word => !local(word));
    const own = tokens.length - remaining.length;
    if (!own) return false;
    // The generator marks a token distinctive in at most one language.
    // A strict majority cannot be challenged even if all other tokens vote.
    if (own > remaining.length) return true;
    if (others === undefined) {
      try {
        others = (Object.keys(loaders) as Language[])
          .filter(id => id !== language)
          .map(id => distinctive(prefixIndex(loaders[id]().words)));
      } catch {
        others = null;
      }
    }
    return (
      !!others && others.every(match => own > remaining.filter(match).length)
    );
  }
  function append(key: string, word: string) {
    const values = personal.get(key);
    if (values) values.add(word);
    else personal.set(key, new Set([word]));
  }
  // v3 has no card language. Require evidence in this very phrase, never
  // infer it from the current setting or another card. '*' means ambiguous.
  for (const grid of grids) {
    for (const { label } of grid.cards) {
      for (const phrase of canonical(label).split(/[.,;:!?\n]/)) {
        const words = phrase.match(/[a-zßà-öø-ÿœ]+(?:['-][a-zßà-öø-ÿœ]+)*/g);
        if (!words || !eligible(words)) continue;
        words.forEach((word, i) => {
          if (word.length > 24) return;
          if (word.length > 1) append('#' + fold(word)[0], word);
          if (i) append(words[i - 1], word);
          if (i > 1) append(words[i - 2] + ' ' + words[i - 1], word);
        });
      }
    }
  }
  if (language === 'de') {
    for (const [key, values] of personal) {
      if (key.includes('ß')) {
        const expanded = key.replace(/ß/g, 'ss');
        if (!personal.has(expanded)) personal.set(expanded, values);
      }
    }
  }
  return personal;
}

function continuations(table: string, language: Language) {
  // Uppercasing expands ß. Keep the assets literal and fall back only
  // when there is no exact history (e.g. "ich muss" and "ich muß").
  const aliases = new Map<string, string>();
  if (language === 'de') {
    for (const row of table.split('\n')) {
      const history = row.slice(0, row.indexOf(':'));
      if (history.includes('ß'))
        aliases.set(history.replace(/ß/g, 'ss'), history);
    }
  }
  const rows = '\n' + table + '\n';
  function lookup(history: string) {
    const key = '\n' + history + ':';
    const position = rows.indexOf(key);
    if (position === -1) return;
    const start = position + key.length;
    return rows.slice(start, rows.indexOf('\n', start)).split(' ');
  }
  return (history: string) => {
    const alias = aliases.get(history);
    return lookup(history) ?? (alias ? lookup(alias) : undefined);
  };
}

export function createPredictor(
  language: Language,
  grids: readonly Grid[],
  load: () => Tables | null = loaders[language],
): (message: string, model?: Model) => string[] {
  let data;
  try {
    data = load();
  } catch {
    return () => [];
  }
  if (
    !data ||
    [data.words, data.pairs, data.triples, data.starts].some(
      field => typeof field !== 'string' || !field.length,
    )
  )
    return () => [];

  const prefixes = prefixIndex(data.words);
  const personal = personalVocabulary(grids, language, prefixes);
  const starts = data.starts.split(' ');
  const pairs = continuations(data.pairs, language);
  const triples = continuations(data.triples, language);

  return (message, model) => {
    // Limit work on long messages to the two histories and current token.
    const parts = canonical(message.slice(-100)).split(' ');
    const prefix = parts.pop()!;
    const last = parts.pop() ?? '';
    const history = parts.length ? parts.pop() + ' ' + last : '';
    const key = fold(prefix);
    const results: string[] = [];
    function add(words: Iterable<string> | undefined) {
      if (!words || results.length === 3) return;
      for (const entry of words) {
        const word = entry.startsWith('*') ? entry.slice(1) : entry;
        if (!word || word === prefix || !matches(word, prefix, key)) continue;
        const label = display(word, prefix);
        if (label === prefix.toUpperCase()) continue;
        if (!results.includes(label)) results.push(label);
        if (results.length === 3) break;
      }
    }
    if (history) add(personal.get(history));
    if (last) add(personal.get(last));
    if (history && results.length < 3) add(triples(history));
    if (last && results.length < 3) add(pairs(last));
    if (prefix) {
      add(personal.get('#' + key[0]));
      if (results.length < 3)
        add(prefixes.get(key.slice(0, 2))?.trim().split(' '));
    } else {
      add(starts);
    }
    if (model && (last || prefix)) {
      // Learned histories keep a typed ß. Uppercasing expands it, so try
      // the expanded spelling only without any literal history.
      function learned(entries: Model['words'], context: string) {
        const literal = context + ' ';
        if (
          language !== 'de' ||
          !context.includes('ss') ||
          entries.some(([entry]) => entry.startsWith(literal))
        )
          return literal;
        const alias = entries.find(([entry]) => {
          const head = entry.slice(0, entry.lastIndexOf(' '));
          return head.replace(/ß/g, 'ss') === context;
        });
        return alias
          ? alias[0].slice(0, alias[0].lastIndexOf(' ') + 1)
          : literal;
      }
      // One slot at most. The most specific repeated context chooses the
      // word: two words, then one word, then a frequent prefix. Keep the
      // leading general/grid option until evidence strengthens.
      function promote(
        entries: Model['words'],
        context: string,
        first: number,
      ) {
        for (const [entry, count] of entries) {
          if (count < 2) break;
          if (!entry.startsWith(context)) continue;
          const word = entry.slice(context.length);
          if (!matches(word, prefix, key)) continue;
          const label = display(word, prefix);
          if (label === prefix.toUpperCase()) continue;
          const index = results.indexOf(label);
          const slot = count >= first ? 0 : 1;
          if (index >= 0 && index <= slot) return true;
          if (index >= 0) results.splice(index, 1);
          results.splice(slot, 0, label);
          results.splice(3);
          return true;
        }
        return false;
      }
      if (
        !(
          history && promote(model.triples, learned(model.triples, history), 2)
        ) &&
        !(last && promote(model.pairs, learned(model.pairs, last), 3)) &&
        prefix
      )
        promote(model.words, '', 4);
    }
    return results;
  };
}
