import phrases from '../../../scripts/prediction/phrases.json';
import { observe, type Model } from '../../library/adaptive';
import { createStarterDocument } from '../../library/starter';
import { sequentialIds } from '../../library/testing/fixtures';
import { languages, type Language } from '../../preferences';
import { createPredictor } from '../prediction';
import {
  benchmark,
  compare,
  measure,
  score,
  train,
  type Kind,
  type Trace,
} from '../testing/benchmark';

// Replacement benchmark for P4 against P3. Method and update rules:
// scripts/prediction/README.md, section "Benchmark".

test('the frozen benchmark keeps 60 evaluation sentences apart from training', () => {
  expect(languages.map(l => benchmark[l].evaluation.length)).toEqual([
    30, 8, 8, 7, 7,
  ]);
  for (const language of languages) {
    const { training, evaluation } = benchmark[language];
    // Below the first halving, so decay plays no part in the comparison.
    expect(training.length).toBeLessThan(32);
    for (const { text } of evaluation) {
      expect(training.some(message => message.includes(text))).toBe(false);
      expect(phrases[language]).not.toContain(text);
    }
    // Every word is an accepted token, so no chain breaks by accident.
    for (const text of [...training, ...evaluation.map(s => s.text)]) {
      const learned = train(observe, [text])!.words.map(([word]) => word);
      expect(learned).toEqual(expect.arrayContaining(text.split(' ')));
    }
  }
});

type Runs = Record<'none' | 'p3' | 'p4', Trace[]>;

function evaluate(language: Language, withGrids: boolean): Runs {
  const grids = withGrids
    ? createStarterDocument(sequentialIds(), language).grids
    : [];
  const predict = createPredictor(language, grids);
  const p4 = train(observe, benchmark[language].training)!;
  // P3 ranks the same profile without its two-word contexts.
  const p3: Model = { ...p4, triples: [] };
  const sentences = benchmark[language].evaluation;
  return {
    none: measure(predict, undefined, sentences),
    p3: measure(predict, p3, sentences),
    p4: measure(predict, p4, sentences),
  };
}

const kinds: Kind[] = ['context', 'changed', 'unseen', 'general'];

describe.each([
  ['without grids', false],
  ['with the starter grid', true],
])('benchmark %s', (_, withGrids) => {
  let runs: Record<Language, Runs>;
  beforeAll(() => {
    runs = Object.fromEntries(
      languages.map(l => [l, evaluate(l, withGrids)]),
    ) as Record<Language, Runs>;
  });
  const all = (engine: keyof Runs, kind?: Kind) =>
    languages
      .flatMap(l => runs[l][engine])
      .filter(t => !kind || t.kind === kind);

  test('two-word contexts help learned habits and change nothing else', () => {
    for (const kind of ['unseen', 'general'] as const)
      expect(all('p4', kind)).toEqual(all('p3', kind));
    const context = [score(all('p3', 'context')), score(all('p4', 'context'))];
    expect(context[1].next[0]).toBeGreaterThan(context[0].next[0]);
    expect(context[1].saved[0]).toBeGreaterThan(context[0].saved[0]);
    const overall = [score(all('p3')), score(all('p4'))];
    for (const k of [0, 1, 2])
      expect(overall[1].saved[k]).toBeGreaterThanOrEqual(overall[0].saved[k]);
  });

  // One row per engine: shares for one, two and three visible suggestions.
  // Change rows: words better, words worse and keystrokes saved by P4.
  test('recorded results', () => {
    const rows: string[] = [];
    const add = (label: string, traces: Trace[]) => {
      const s = score(traces);
      const shares = (list: number[]) => list.map(n => n.toFixed(4)).join(' ');
      rows.push(
        `${label.padEnd(16)} words ${s.words} | next ${shares(s.next)}` +
          ` | one ${shares(s.one)} | two ${shares(s.two)}` +
          ` | saved ${shares(s.saved)}`,
      );
    };
    const pair = (label: string, p3: Trace[], p4: Trace[]) => {
      add(label + ' P3', p3);
      add(label + ' P4', p4);
      const change = compare(p3, p4).map(
        c => `+${c.better} -${c.worse} ${c.saved}`,
      );
      rows.push(`${(label + ' change').padEnd(16)} ${change.join(' | ')}`);
    };
    add('all none', all('none'));
    pair('all', all('p3'), all('p4'));
    for (const kind of kinds) pair(kind, all('p3', kind), all('p4', kind));
    for (const l of languages) pair(l, runs[l].p3, runs[l].p4);
    expect(rows.join('\n')).toMatchSnapshot();
  });
});
