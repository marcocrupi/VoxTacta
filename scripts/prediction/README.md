# Offline keyboard data

The app ships the five generated tables in
[`src/communicate/prediction/data`](../../src/communicate/prediction/data).
Neither building nor using the app requires any data download.

## Origin and redistribution

We used the 2026-12-12 **detailed sentences** TSV exports from
[Tatoeba](https://tatoeba.org/en/downloads). [Tatoeba's terms](https://tatoeba.org/en/terms_of_use)
and [reuse guide](https://en.wiki.tatoeba.org/articles/show/using-the-tatoeba-corpus)
cover the contributed text. The export includes contributions originally
in the public domain, including English examples from the Tanaka Corpus.
The export and our adapted rankings use [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/legalcode.fr).
Retain the [notice](../../NOTICE), license URL and all names in the
`credit` field of each file, including in binary distributions. No audio,
external dictionaries or upstream executable code are included.
The generator and the short original examples in `phrases.json` are
first-party Apache-2.0 material.

## Reproduce

Run from the repository root with Python 3 (reference build 3.9.6, standard
library only). Use a new ignored directory. The upstream URLs rotate weekly.
Keep the five compressed input files together with their hashes. For a
historical rebuild use the matching cached snapshot if the live export has
changed. The generator rejects a different snapshot. The checked-in output
can always be verified offline with `shasum -a 256 -c scripts/prediction/assets.sha256`.

```sh
set -eu
mkdir -p .agent-artifacts/runs
run=$(mktemp -d ".agent-artifacts/runs/$(date -u +%Y%m%dT%H%M%SZ)-prediction-data-XXXXXX")
mkdir "$run/tmp"
for iso in ita eng spa fra deu; do
  file="${iso}_sentences_detailed.tsv.bz2"
  curl -fsSL "https://downloads.tatoeba.org/exports/per_language/$iso/$file" -o "$run/tmp/$file"
done
python3 scripts/prediction/generate.py "$run/tmp" "$run/generated"
for file in "$run"/generated/*.json; do
  cmp "$file" "src/communicate/prediction/data/$(basename "$file")"
done
```

## Model and limitations

- Use local words with an internal apostrophe or hyphen, canonical Unicode
  and lower case. Skip records without an owner. Break sequences at punctuation,
  unsupported tokens and a small set of overrepresented names and coarse
  expressions. Limit repeated openings in consecutive groups of 1,000 records.
  This reduces template bias. Community translations can still contain errors,
  adult vocabulary and unusual combinations.
- Count words and frequent transitions. Limit corpus histories to the 2,200
  most frequent tokens. Adjust frequencies for common communication needs
  using the explicit weights in `generate.py`. Boost the opening pair, both
  pairs in a three-word example and all triples. These are ranking weights,
  not estimates of population prevalence. First occurrence breaks ties.
- Retain 32,000 words per language with at least three weighted occurrences.
  `words` stores ordered one-letter shortcuts and full two-letter buckets
  keyed by accent- and punctuation-insensitive prefixes. `pairs` and
  `triples` contain up to 12 choices per history and at most 20,000
  and 14,000 transitions, respectively. `starts` gives opening words.
- The asterisk marks words that cannot identify a card's language on their
  own. They are frequent in another supported language or fail the 4×
  relative-frequency test. Each distinct word counts once per phrase. For
  personalization the active language needs more distinctive words than
  each other language. Ties and phrases without evidence are excluded.
  A qualifying phrase can support an unfamiliar name. Short or mixed
  phrases can still be misclassified. No card metadata is changed.
- German histories prefer the literal spelling. When a history with SS is
  missing, the keyboard can use the corresponding ß history from a card or
  a bundled table. This lookup leaves the displayed message unchanged.
- Suggestions are approximate. They have no effect until selected.
  When comparing card evidence the engine may temporarily index the other
  vocabularies. Only the active language supplies predictions. Metro can
  cache previously evaluated data modules. The app records no usage.
