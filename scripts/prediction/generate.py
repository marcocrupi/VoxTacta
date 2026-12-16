"""Build offline ranking tables. Python 3 standard library only. See README.md."""
import bz2
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import unicodedata

HERE = Path(__file__).resolve().parent
LANGUAGES = dict(ita='it', eng='en', spa='es', fra='fr', deu='de')
PHRASES = json.loads((HERE / 'phrases.json').read_text())
# Do not learn across punctuation, numbers, unsupported scripts or template names.
TOKEN = re.compile(r"[a-zßà-öø-ÿœ]+(?:['-][a-zßà-öø-ÿœ]+)*|[^\s]")
SKIP = set("""tom mary john boston tatoeba tom's mary's toms marie sami ziri yanni maria
fuck fucking fucked shit bullshit asshole bitch cunt
merda cazzo vaffanculo stronzo puttana mierda puta joder
merde putain connard scheiße scheisse arschloch""".split())


def sequences(path, iso, owners):
    with bz2.open(path, 'rt', encoding='utf8') as stream:
        for number, line in enumerate(stream):
            # Suppress bursts of near-identical template exercises in ID order.
            if number % 1000 == 0:
                seen = Counter()
            fields = line.rstrip('\n').split('\t')
            if len(fields) != 6 or fields[1] != iso or fields[3] in ('', r'\N'):
                continue
            owners.add(fields[3])
            sentence = unicodedata.normalize('NFC', fields[2].lower()).replace('’', "'")
            tokens = TOKEN.findall(sentence)
            if len(tokens) >= 5:
                start = tuple(tokens[:3])
                seen[start] += 1
                if seen[start] > 12:
                    continue
            run = []
            for word in tokens:
                if word not in SKIP and len(word) <= 24 and re.match('[a-zßà-öø-ÿœ]', word):
                    run.append(word)
                elif run:
                    yield run
                    run = []
            if run:
                yield run


def count(path, iso, lang):
    owners = set()
    words, pairs, triples = Counter(), Counter(), Counter()
    # Restrict histories to frequent words on the second pass to bound memory.
    for run in sequences(path, iso, owners):
        words.update(run)
    core = dict(words.most_common(2200))
    for run in sequences(path, iso, owners):
        for i in range(1, len(run)):
            if run[i - 1] in core and words[run[i]] >= 5:
                pairs[run[i - 1], run[i]] += 1
                if i > 1 and run[i - 2] in core and run[i] in core:
                    triples[run[i - 2], run[i - 1], run[i]] += 1
    # Small first-party conversational prior. Order resolves equal counts.
    for phrase in PHRASES[lang]:
        seq = phrase.split()
        for i, word in enumerate(seq):
            words[word] += 6000 if len(seq) == 1 else 500
            if i == 1 or (i == 2 and len(seq) == 3):
                pairs[seq[i - 1], word] += 40000
            if i > 1:
                triples[seq[i - 2], seq[i - 1], word] += 40000
    lexicon = dict((w, n) for w, n in words.most_common(32000) if n >= 3)
    print(lang, 'words', len(lexicon), 'owners', len(owners), flush=True)
    return lexicon, sum(words.values()), contexts(pairs, lexicon, 20000), contexts(triples, lexicon, 14000), owners


def contexts(counts, vocab, limit):
    rows = defaultdict(list)
    size = 0
    for seq, n in counts.most_common():
        if size == limit or n < 5:
            break
        if not all(w in vocab for w in seq):
            continue
        key = ' '.join(seq[:-1])
        if len(rows[key]) < 12:
            rows[key].append(seq[-1])
            size += 1
    print(len(rows), 'histories', size, 'continuations', flush=True)
    return '\n'.join(k + ':' + ' '.join(v) for k, v in rows.items())


def buckets(entries):
    # One-letter shortcuts and full two-character buckets, both in rank order.
    result = defaultdict(list)
    for entry in entries:
        base = unicodedata.normalize('NFD', entry.lstrip('*'))
        key = re.sub(r"[\u0300-\u036f'-]", "", base)
        key = key.replace('ß', 'ss').replace('œ', 'oe').replace('æ', 'ae')
        if len(result[key[0]]) < 48 or len(key) == 1:
            result[key[0]].append(entry)
        if len(key) > 1:
            result[key[:2]].append(entry)
    return '\n'.join(k + ': ' + ' '.join(v) + ' ' for k, v in result.items())


def main(cache, dest):
    tables = {}
    for line in (HERE / 'sources.sha256').read_text().splitlines():
        digest, name = line.split()
        path = cache / name
        if sha256(path.read_bytes()).hexdigest() != digest:
            sys.exit(f'{name}: snapshot mismatch')
        iso = name[:3]
        lang = LANGUAGES[iso]
        tables[lang] = count(path, iso, lang)
    dest.mkdir(parents=True, exist_ok=True)
    for lang, (lexicon, total, pairs, triples, owners) in tables.items():
        # Mark ambiguous words. They remain valid completions but cannot on
        # their own establish the language of a stored card.
        shared = {w for key, (other, *_) in tables.items() if key != lang
                  for w in list(other)[:1000]}
        def distinctive(word, count):
            if word in shared:
                return False
            return all(count * other_total >= 4 * other.get(word, 0) * total
                       for key, (other, other_total, *_) in tables.items() if key != lang)
        words = [w if distinctive(w, n) else '*' + w for w, n in lexicon.items()]
        data = {
            'credit': 'Adapted frequency tables from Tatoeba sentences (2026-12-12), '
                      'https://tatoeba.org/en/downloads CC BY 2.0 FR '
                      'https://creativecommons.org/licenses/by/2.0/fr/ '
                      'Contributors: ' + ', '.join(sorted(owners)),
            'starts': ' '.join(dict.fromkeys(p.split()[0] for p in PHRASES[lang][:4])),
            'words': buckets(words), 'pairs': pairs, 'triples': triples,
        }
        raw = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode()
        (dest / (lang + '.json')).write_bytes(raw)
        print(lang, len(raw), sha256(raw).hexdigest(), flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
