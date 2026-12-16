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
  cache previously evaluated data modules. No telemetry is collected.

## Local learning (P3)

The opt-in model is per installation and selected language. Use the same
case, NFC, apostrophe and prefix handling as the shipped tables. An explicit
Read is the intent signal even if speech is muted or fails. Start with an
empty field while enabled and the library ready. Emptying the field or a
restart ends the composition. Do not mix languages within one composition.
Changing language and editing an existing draft suspends learning until
the field is cleared. Language choice cannot detect foreign text typed
manually on the same board.

- Count each distinct word and adjacent pair once per composition. Keep
  only a transient set for deduplication. Replaying, navigating away and
  back, adding a space or undoing an edit cannot reinforce the same word.
  New features in edited messages count on the next Read. Skip submissions
  over 2,048 UTF-16 units or beyond 256 distinct features per composition.
- Split on whitespace. Require a whole supported Latin token up to 24
  letters and internal separators, allowing apostrophes and hyphens only
  between letter runs. Reject a token containing digits, URL or email
  punctuation, or other unsupported content. Break pairs across rejections.
- Two independent observations qualify a word or pair. This conservative
  rule applies even to known words. A repeated pair for the last word
  takes priority over a plain matching prefix. German SS falls back to a
  learned ß history only when there is no literal one. Without a prefix,
  require a matching pair. Do not personalize an empty field.
- Promote at most one matching candidate. Give it the second position
  initially, then first at three observations for a pair or four for a
  word. Keep any better existing position. Two observations screen out
  single slips. The lower first-place threshold rewards context. Preserve
  the relative order of remaining grid and general choices. A narrow
  window can show only the leader, so this trade-off matters there.
- Cap counts at 16. Every 32 contributing compositions in that language
  halve counts, rounding down before adding new evidence. This needs no
  clock and gives even saturated unused entries a finite lifetime. Remove
  zeros. Keep the top 384 words and 512 pairs, dropping pairs with missing
  members. Ties use ascending UTF-16 key order for repeatable eviction.
  These limits bound the work per key and the [file](../../docs/DATA_MODEL.md#adaptive-statistics-p3).
  Rare vocabulary can be displaced. An observed name or a pair can reveal
  private information even without a message log.
