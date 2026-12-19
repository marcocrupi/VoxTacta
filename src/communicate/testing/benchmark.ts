// Frozen replacement benchmark for personalized prediction (P4) and its
// method. Test-only: the app never imports it. See the "Benchmark" section
// of scripts/prediction/README.md.
import type { Model } from '../../library/adaptive';
import type { Language } from '../../preferences';
import data from './benchmark.json';

export type Kind = 'context' | 'changed' | 'unseen' | 'general';
export type Sentence = { kind: Kind; text: string };
export const benchmark = data as unknown as Record<
  Language,
  { training: string[]; evaluation: Sentence[] }
>;

type Predict = (message: string, model?: Model) => string[];
type Observe = (
  previous: Model | undefined,
  message: string,
  seen: Set<string>,
) => Model | undefined;

const upper = (text: string) => text.toUpperCase();
const same = (label: string, word: string) =>
  label.toLowerCase().replace(/ß/g, 'ss') ===
  word.toLowerCase().replace(/ß/g, 'ss');

// Each training message is a separate composition, read once, in order.
export function train(observe: Observe, messages: readonly string[]) {
  let model: Model | undefined;
  for (const message of messages)
    model = observe(model, upper(message), new Set());
  return model;
}

// One evaluated word. ranks[j] is its position among the suggestions after
// typing j letters (Infinity when absent). cost[k - 1] is the keystrokes to
// enter it with k visible suggestions: each letter costs one, choosing a
// suggestion costs one and adds the space, otherwise the space costs one.
// Apostrophes and hyphens are not typed.
export type Trace = {
  kind: Kind;
  first: boolean;
  letters: number;
  ranks: number[];
  cost: number[];
};

export function measure(
  predict: Predict,
  model: Model | undefined,
  sentences: readonly Sentence[],
) {
  const traces: Trace[] = [];
  for (const { kind, text } of sentences) {
    const words = text.split(' ');
    words.forEach((word, i) => {
      const before = words.slice(0, i).map(upper).join(' ') + (i ? ' ' : '');
      const letters = word.replace(/['-]/g, '');
      const ranks: number[] = [];
      for (let j = 0; j <= letters.length; j++) {
        const labels = predict(before + upper(letters.slice(0, j)), model);
        const index = labels.findIndex(label => same(label, word));
        ranks.push(index < 0 ? Infinity : index + 1);
      }
      const cost = [1, 2, 3].map(k => {
        const j = ranks.findIndex(rank => rank <= k);
        return j < 0 ? letters.length + 1 : j + 1;
      });
      traces.push({
        kind,
        first: i === 0,
        letters: letters.length,
        ranks,
        cost,
      });
    });
  }
  return traces;
}

const ratio = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 10000) / 10000 : 0;

// Shares for one, two and three visible suggestions. next: the next word
// before typing, after at least one word. one, two: after one or two
// letters of a longer word. saved: keystroke savings against typing every
// letter and space.
export function score(traces: readonly Trace[]) {
  const hits = (list: readonly Trace[], typed: number) =>
    [1, 2, 3].map(k =>
      ratio(list.filter(t => t.ranks[typed] <= k).length, list.length),
    );
  const base = traces.reduce((sum, t) => sum + t.letters + 1, 0);
  return {
    words: traces.length,
    next: hits(
      traces.filter(t => !t.first),
      0,
    ),
    one: hits(
      traces.filter(t => t.letters > 1),
      1,
    ),
    two: hits(
      traces.filter(t => t.letters > 2),
      2,
    ),
    saved: [0, 1, 2].map(k =>
      ratio(base - traces.reduce((sum, t) => sum + t.cost[k], 0), base),
    ),
  };
}

// Words entered with fewer or more keystrokes than the baseline, and the
// keystrokes saved overall, for one, two and three visible suggestions.
export function compare(base: readonly Trace[], other: readonly Trace[]) {
  return [0, 1, 2].map(k => ({
    better: other.filter((t, i) => t.cost[k] < base[i].cost[k]).length,
    worse: other.filter((t, i) => t.cost[k] > base[i].cost[k]).length,
    saved: base.reduce((sum, t, i) => sum + t.cost[k] - other[i].cost[k], 0),
  }));
}
