#!/usr/bin/env python3
"""Build a translation cache (Google Translate public endpoint) for example sentences and missing glosses.
Labeled machine translation in output; never presented as authoritative."""
import json, os, sys, time, urllib.parse, urllib.request, threading
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data', 'raw')
CACHE = os.path.join(RAW, 'translations.json')
LOCK = threading.Lock()
URL = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q='

def load_words():
    words = []
    for l in ['n5','n4','n3','n2','n1']:
        for w in json.load(open(os.path.join(RAW, f'{l}.json'), encoding='utf-8')):
            words.append(w)
    return words

def load_zhmap():
    zh = {}
    for line in open(os.path.join(RAW, 'glosses.jsonl'), encoding='utf-8'):
        o = json.loads(line)
        zh[o['word']] = [s['s'] for s in o['zh']]
    return zh

def translate_batch(texts):
    q = '\n'.join(texts)
    url = URL + urllib.parse.quote(q)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                d = json.loads(r.read())
            out = ''.join(seg[0] for seg in d[0]).strip('\n')
            lines = out.split('\n')
            if len(lines) == len(texts) and all(x.strip() for x in lines):
                return lines
            # try translate individually
            return [translate_one(t) for t in texts]
        except Exception as e:
            if attempt == 3:
                return [None] * len(texts)
            time.sleep(1.5 * (attempt + 1))

def translate_one(text):
    url = URL + urllib.parse.quote(text)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                d = json.loads(r.read())
            out = ''.join(seg[0] for seg in d[0]).strip()
            return out or None
        except Exception:
            time.sleep(1.5 * (attempt + 1))
    return None

def main():
    cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
    words = load_words()
    zhmap = load_zhmap()
    # Tatoeba Chinese translations (authentic, when available)
    import bz2
    links = {}
    with bz2.open(os.path.join(RAW, 'jpn-cmn_links.tsv.bz2'), 'rt', encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('\t')
            if len(p) >= 2: links[p[0]] = p[1]
    cmn = {}
    with bz2.open(os.path.join(RAW, 'cmn_sentences.tsv.bz2'), 'rt', encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('\t')
            if len(p) >= 3: cmn[p[0]] = p[2]
    todo = set()
    from collections import Counter
    wc = Counter(w['word'] for w in words)
    for w in words:
        for e in w.get('examples', []):
            tid = str(e.get('tatoeba_id'))
            if tid in links and links[tid] in cmn:
                cache[e['ja']] = {'zh': cmn[links[tid]], 'src': 'Tatoeba'}
            elif e['ja'] not in cache:
                todo.add(e['ja'])
        # gloss translations only for missing zh word / homographs
        if w['word'] not in zhmap or wc[w['word']] > 1:
            g = '；'.join(w.get('meanings', [])[:4])
            if g and g not in cache:
                todo.add(g)
    todo = sorted(todo)
    print('TODO', len(todo), 'cache', len(cache), flush=True)
    B = 20
    batches = [todo[i:i+B] for i in range(0, len(todo), B)]
    done = [0]
    def work(batch):
        res = translate_batch(batch)
        with LOCK:
            for t, z in zip(batch, res):
                if z: cache[t] = {'zh': z, 'src': 'MT'}
            done[0] += 1
            if done[0] % 10 == 0:
                json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)
                print('progress', done[0], '/', len(batches), flush=True)
    with ThreadPoolExecutor(max_workers=4) as ex:
        list(ex.map(work, batches))
    json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)
    print('DONE', len(cache), flush=True)

if __name__ == '__main__':
    main()
