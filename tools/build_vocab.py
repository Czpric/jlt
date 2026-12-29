#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Build the optimized JLPT/life vocabulary dataset for Czpric/jlt.

Sources (all open / documented):
  - OpenJLPT (CC BY-SA 4.0): word list, readings, JLPT levels, JMdict senses, Tatoeba examples
  - inakaegg/zh-ja-dict (CC BY-SA 4.0, ja->zh glosses; LLM-generated, labeled 待校对)
  - Kanjium (CC BY-SA 4.0): pitch accents, Wikipedia/novel frequency tables
  - wordfreq (MIT): Japanese corpus frequency proxy
  - Tatoeba (CC BY 2.0 FR): Chinese example translations where available
  - Google Translate public endpoint: machine translations, labeled MT (待校对)

Importance is a transparent rule-based screening, NOT official JLPT statistics.
"""
import bz2, json, math, os, re, unicodedata, collections, hashlib, datetime
from wordfreq import zipf_frequency

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data', 'raw')
OUT = os.path.join(ROOT, 'data')
AUDIT = os.path.join(OUT, 'audit')
LEVELS = ['n5','n4','n3','n2','n1']
LEVEL_RANK = {'N5':1,'N4':2,'N3':3,'N2':4,'N1':5}
SCENE_LABELS = {
    'daily':'日常交流与家庭', 'food':'餐饮与饮食', 'shopping':'购物与便利店',
    'transport':'交通与出行', 'travel':'旅行与住宿', 'work':'工作与职场',
    'school':'学校与学习', 'health':'医疗与健康', 'admin':'银行/邮局/行政',
    'housing':'租房与居住', 'time':'天气/时间/安排', 'contact':'电话/邮件/网络',
}
MISC_LABELS = {
    'uk':'通常写作假名','col':'口语','arch':'古语','dated':'过时','poet':'诗语',
    'abbr':'缩写','form':'书面语','rare':'罕见','obsol':'废弃','sl':'俚语',
    'vulg':'粗俗','derog':'贬义','hon':'敬语','hum':'谦语','sens':'敏感',
    'eup':'委婉','m-sl':'漫画语','net-sl':'网络用语','on-mim':'拟声拟态',
    'ateji':'借字','gikun':'义训','ik':'不规则','ok':'旧假名','sk':'罕用假名',
    'yoji':'四字熟语','proverb':'谚语','work':'作品名','char':'角色名',
    'given':'名字','surname':'姓氏','place':'地名','organization':'组织名',
    'product':'商品名','company':'公司名','serv':'服务用语','uk':'通常假名',
}
REVIEW_REASONS = {
    'near_exam_threshold':'考试分接近高/中/低分界',
    'near_life_threshold':'生活分接近高/中/低分界',
    'no_wordfreq':'wordfreq 无该词记录',
    'no_written_or_novel':'书面/小说频率表均未收录',
    'zh_mt':'中文释义为机器翻译，待人工校对',
    'example_mt':'例句中文为机器翻译，待人工校对',
    'variant_reading':'同词形多读音，需确认是否合并',
}

def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)

def load_freq(path):
    d = {}
    for line in open(path, encoding='utf-8'):
        if line.startswith('#'):
            continue
        p = line.rstrip('\n').split('\t')
        if len(p) >= 2:
            try:
                d[p[0]] = int(p[1])
            except ValueError:
                pass
    return d

def load_zhmap():
    m = {}
    p = os.path.join(RAW, 'glosses.jsonl')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            o = json.loads(line)
            m[o['word']] = [s['s'] for s in o.get('zh', []) if s.get('s')]
    return m

def load_accents():
    m = {}
    p = os.path.join(RAW, 'accents.txt')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            parts = line.rstrip('\n').split('\t')
            if len(parts) >= 3:
                m[(unicodedata.normalize('NFKC', parts[0]), parts[1])] = parts[2]
    return m

def load_tatoeba():
    links, cmn = {}, {}
    lp = os.path.join(RAW, 'jpn-cmn_links.tsv.bz2')
    sp = os.path.join(RAW, 'cmn_sentences.tsv.bz2')
    if os.path.exists(lp) and os.path.exists(sp):
        with bz2.open(lp, 'rt', encoding='utf-8') as f:
            for line in f:
                p = line.rstrip('\n').split('\t')
                if len(p) >= 2:
                    links[p[0]] = p[1]
        with bz2.open(sp, 'rt', encoding='utf-8') as f:
            for line in f:
                p = line.rstrip('\n').split('\t')
                if len(p) >= 3:
                    cmn[p[0]] = p[2]
    return links, cmn

def pos_weight(pos):
    s = set(pos or [])
    if s & {'prt','aux','aux-v','aux-adj','conj','cop','int','pn','exp'}:
        return 1.0
    if s & {'adv','adv-to'}:
        return 0.9
    if any(p.startswith(('v','vs')) for p in s):
        return 0.88
    if any(p.startswith('adj') for p in s):
        return 0.85
    if s & {'n','n-suf','n-pref','n-adv','n-t'}:
        return 0.64
    if s & {'suf','pref','ctr','num'}:
        return 0.55
    return 0.6

LEVEL_W = {'N5':1.0,'N4':0.95,'N3':0.9,'N2':0.78,'N1':0.66}

def main():
    os.makedirs(AUDIT, exist_ok=True)
    words = []
    for l in LEVELS:
        for w in load_json(os.path.join(RAW, f'{l}.json'), []):
            w = dict(w)
            w['_level'] = l.upper()
            words.append(w)
    source_total = len(words)
    # exact duplicate detection (word+reading); OpenJLPT is expected to have none
    seen = {}
    dedup = []
    for w in words:
        key = (w['word'], w['reading'])
        if key in seen:
            dedup.append({'word': w['word'], 'reading': w['reading'], 'level': w['_level'],
                          'reason': 'word+reading 完全重复', 'kept_id': seen[key]['id']})
            continue
        seen[key] = w
    words = list(seen.values())

    zhmap = load_zhmap()
    accents = load_accents()
    wp = load_freq(os.path.join(RAW, 'wikipedia_freq.txt'))
    nv = load_freq(os.path.join(RAW, 'novels_freq.txt'))
    links, cmn = load_tatoeba()
    translations = load_json(os.path.join(RAW, 'translations.json'), {})
    scenes = load_json(os.path.join(ROOT, 'tools', 'scenes.json'), {})
    scene_words = {}
    for scene, ws in scenes.items():
        for x in ws:
            scene_words.setdefault(x, set()).add(scene)
    scene_keywords = load_json(os.path.join(ROOT, 'tools', 'scene_keywords.json'), {}) or {}
    manual = load_json(os.path.join(ROOT, 'tools', 'manual_words.json'), []) or []
    zh_overrides = load_json(os.path.join(ROOT, 'tools', 'zh_overrides.json'), {}) or {}

    wc = collections.Counter(w['word'] for w in words)
    word_forms = {}
    for w in words:
        forms = set([w['word'], w['reading']] + (w.get('other_forms') or []) + (w.get('other_readings') or []))
        word_forms.setdefault(w['word'], set()).update(forms)

    def form_max(fn, forms):
        return max((fn.get(f, 0) for f in forms), default=0)

    def make_entry(w, source='openjlpt'):
        word, reading, level = w['word'], w['reading'], w['_level']
        forms = [word, reading] + (w.get('other_forms') or []) + (w.get('other_readings') or [])
        wf = max(zipf_frequency(f, 'ja') for f in forms)
        wpc = max(wp.get(f, 0) for f in forms)
        nvc = max(nv.get(f, 0) for f in forms)
        wpn = min(1.0, math.log10(1 + wpc) / 5.0)
        nvn = min(1.0, math.log10(1 + nvc) / 6.5)
        written_forms = [word] + (w.get('other_forms') or [])
        matched_scenes_set = {s for f in written_forms for s in scene_words.get(f, ())}
        for sc, kws in scene_keywords.items():
            if any(len(k) >= 2 and k in f for k in kws for f in written_forms):
                matched_scenes_set.add(sc)
        if word in ('こんにちは', 'こんばんは', 'おはよう', 'おやすみ', 'こんにちは'):
            matched_scenes_set.discard('time')
        matched_scenes = sorted(matched_scenes_set)
        sw = 1.0 if matched_scenes else 0.0
        wfn = wf / 8.0
        exam_score = 0.30 * LEVEL_W[level] + 0.25 * wpn + 0.15 * pos_weight(w.get('pos', [])) + 0.15 * wfn + 0.15 * nvn
        life_score = 0.58 * wfn + 0.17 * nvn + 0.15 * sw + 0.10 * wpn
        ex = '高' if exam_score >= 0.62 else ('中' if exam_score >= 0.50 else '低')
        lf = '高' if life_score >= 0.48 else ('中' if life_score >= 0.36 else '低')
        # safeguards against obvious false negatives from missing frequency records
        if wf >= 4.5:
            lf = '高'
        elif wf >= 3.5 and lf == '低':
            lf = '中'
        if level in ('N5', 'N4') and wf >= 3.0:
            if ex == '低': ex = '中'
            if lf == '低': lf = '中'
        if level == 'N3' and matched_scenes and wf >= 2.5 and lf == '低':
            lf = '中'
        nodata = (wf == 0 and wpc == 0 and nvc == 0)
        if nodata:
            ex = lf = '待核实'
        # class
        if nodata:
            cls = '待核实'
        elif ex == '高' and lf == '高':
            cls = 'A'
        elif ex == '高':
            cls = 'B'
        elif lf == '高':
            cls = 'C'
        elif ex == '低' and lf == '低':
            cls = 'D'
        elif ex == '中' and lf == '中':
            cls = '一般'
        elif ex == '中':
            cls = 'B'
        elif lf == '中':
            cls = 'C'
        else:
            cls = '一般'
        status = 'extended' if cls == 'D' else 'core'
        # Chinese gloss
        zh_src = ''
        ZH_OVERRIDE = {'ね': ['价值；价格；成本'], 'がる': ['觉得；显得（接尾词，表示有这样的感觉或样子）']}
        if word in ZH_OVERRIDE:
            zh = ZH_OVERRIDE[word]
            zh_src = '人工编写'
        elif source == 'manual':
            zh = w.get('zh', [])
            zh_src = '人工编写'
        elif wc.get(word, 0) > 1 or word not in zhmap:
            g = '；'.join(w.get('meanings', [])[:4])
            tr = translations.get(g, {}).get('zh')
            if tr:
                zh = [tr]
                zh_src = '机器翻译（Google，待校对）'
            elif word in zhmap:
                zh = zhmap[word]
                zh_src = '社区日汉词表（LLM生成，待校对）'
            else:
                zh = []
                zh_src = '待补充'
        else:
            zh = zhmap[word]
            zh_src = '社区日汉词表（LLM生成，待校对）'
        if (word + '|' + reading) in zh_overrides:
            zh = zh_overrides[word + '|' + reading]
            zh_src = '人工校对'
        # dedupe Chinese gloss strings and repeated sub-phrases
        zh2 = []
        for item in zh:
            parts = [x.strip() for x in item.replace(';', '；').split('；') if x.strip()]
            parts = list(dict.fromkeys(parts))
            if parts:
                zh2.append('；'.join(parts))
        zh = list(dict.fromkeys(zh2))
        # pitch accent
        pitch = accents.get((unicodedata.normalize('NFKC', word), reading))
        # examples with Chinese
        examples = []
        for e in w.get('examples', []):
            ja = e.get('ja', '')
            zh_ex, zh_ex_src = None, None
            if source == 'manual' and e.get('zh'):
                zh_ex, zh_ex_src = e.get('zh'), e.get('zh_src', '人工编写')
                examples.append({'ja': ja, 'furigana': e.get('furigana'), 'zh': zh_ex, 'zh_src': zh_ex_src, 'en': e.get('en'), 'tatoeba_id': e.get('tatoeba_id')})
                continue
            tid = str(e.get('tatoeba_id')) if e.get('tatoeba_id') is not None else None
            if tid and tid in links and links[tid] in cmn:
                zh_ex, zh_ex_src = cmn[links[tid]], 'Tatoeba'
            elif ja in translations:
                zh_ex, zh_ex_src = translations[ja].get('zh'), ('机器翻译' if translations[ja].get('src') == 'MT' else translations[ja].get('src'))
            examples.append({'ja': ja, 'furigana': e.get('furigana'), 'zh': zh_ex, 'zh_src': zh_ex_src, 'en': e.get('en'), 'tatoeba_id': e.get('tatoeba_id')})
        # notes from JMdict misc / note
        notes = []
        seen_notes = set()
        for s in w.get('senses', []):
            for m in s.get('misc', []) or []:
                lab = MISC_LABELS.get(m, m)
                if lab not in seen_notes:
                    seen_notes.add(lab); notes.append(lab)
            note = s.get('note')
            if note and note not in seen_notes:
                seen_notes.add(note); notes.append('JMdict: ' + note)
        # review flags: importance uncertainty vs data-quality flags
        reasons = []
        if abs(exam_score - 0.50) < 0.003 or abs(exam_score - 0.62) < 0.003:
            reasons.append('near_exam_threshold')
        if abs(life_score - 0.36) < 0.003 or abs(life_score - 0.48) < 0.003:
            reasons.append('near_life_threshold')
        if wf == 0:
            reasons.append('no_wordfreq')
        if wpc == 0 and nvc == 0 and wf < 4.0:
            reasons.append('no_written_or_novel')
        data_flags = []
        if zh_src.startswith('机器翻译'):
            data_flags.append('zh_mt')
        if any(e['zh_src'] == '机器翻译' for e in examples):
            data_flags.append('example_mt')
        if wc.get(word, 0) > 1:
            data_flags.append('variant_reading')
        review = bool(reasons)
        entry = {
            'id': w.get('id') or ('add-' + hashlib.sha1((word + reading).encode()).hexdigest()[:8]),
            'word': word, 'reading': reading, 'romaji': w.get('romaji', ''),
            'level': level, 'pos': w.get('pos', []),
            'meanings': w.get('meanings', []),
            'zh': zh, 'zh_src': zh_src,
            'exam': ex, 'life': lf, 'cls': cls, 'status': status,
            'scenes': matched_scenes,
            'pitch': pitch,
            'examples': examples,
            'senses': w.get('senses', []),
            'other_forms': w.get('other_forms') or [],
            'other_readings': w.get('other_readings') or [],
            'notes': notes,
            'collocations': w.get('collocations', []),
            'synonyms': w.get('synonyms', []),
            'freq': {'wf': round(wf, 2), 'wp': wpc, 'nv': nvc},
            'scores': {'exam': round(exam_score, 3), 'life': round(life_score, 3)},
            'review': review, 'review_reasons': reasons, 'data_flags': data_flags,
            'source': source,
            'level_note': w.get('level_note', ''),
        }
        if source == 'manual':
            entry['meanings'] = w.get('meanings', [])
            entry['senses'] = w.get('senses', [])
            entry['notes'] = w.get('notes', [])
            entry['collocations'] = w.get('collocations', [])
            entry['synonyms'] = w.get('synonyms', [])
            entry['source'] = 'manual'
            entry['level_note'] = w.get('level_note', '人工判定（非官方）')
            entry['exam'] = w.get('exam', ex)
            entry['life'] = w.get('life', lf)
            me, ml = entry['exam'], entry['life']
            if me == '高' and ml == '高': mc = 'A'
            elif me == '高': mc = 'B'
            elif ml == '高': mc = 'C'
            elif me == '低' and ml == '低': mc = 'D'
            elif me == '中' and ml == '中': mc = '一般'
            elif me == '中': mc = 'B'
            elif ml == '中': mc = 'C'
            else: mc = '一般'
            entry['cls'] = w.get('cls', mc)
            entry['status'] = w.get('status', 'extended' if entry['cls'] == 'D' else 'core')
            entry['importance_basis'] = '人工评估（待复核）'
        return entry

    entries = [make_entry(w, 'openjlpt') for w in words]

    # manual additions (skip exact duplicates by word/reading)
    existing = {(e['word'], e['reading']) for e in entries}
    added = []
    for m in manual:
        if not m.get('word') or not m.get('reading'):
            continue
        key = (m['word'], m['reading'])
        if key in existing:
            continue
        m2 = dict(m)
        m2['_level'] = m.get('level', 'N3')
        e = make_entry(m2, 'manual')
        existing.add(key)
        entries.append(e)
        added.append(e)

    # sort: priority class, level, then original order
    cls_order = {'A':0,'B':1,'C':2,'一般':3,'D':4,'待核实':5}
    entries.sort(key=lambda e: (cls_order.get(e['cls'], 9), LEVEL_RANK.get(e['level'], 9), e['word']))

    # write data
    with open(os.path.join(OUT, 'vocab.json'), 'w', encoding='utf-8') as f:
        json.dump(entries, f, ensure_ascii=False, separators=(',', ':'))

    # audits
    extended = [e for e in entries if e['status'] == 'extended']
    review = [e for e in entries if e.get('review')]
    removed = []
    for e in extended:
        removed.append({
            'id': e['id'], 'word': e['word'], 'reading': e['reading'], 'level': e['level'],
            'exam': e['exam'], 'life': e['life'], 'cls': e['cls'],
            'reason': '考试低 + 生活低（D类，移出核心词库、保留在扩展词库，可恢复）',
            'scores': e['scores'], 'freq': e['freq'], 'source': e['source'],
        })
    for d in dedup:
        removed.append(d)
    with open(os.path.join(AUDIT, 'removed.json'), 'w', encoding='utf-8') as f:
        json.dump({'note': '未物理删除任何原始词条；这里记录从核心词库移出的条目与重复项。', 'items': removed}, f, ensure_ascii=False, indent=1)
    pending = []
    for e in review:
        pending.append({
            'id': e['id'], 'word': e['word'], 'reading': e['reading'], 'level': e['level'],
            'exam': e['exam'], 'life': e['life'], 'cls': e['cls'], 'status': e['status'],
            'reasons': [REVIEW_REASONS.get(r, r) for r in e['review_reasons']],
            'scores': e['scores'], 'freq': e['freq'],
        })
    with open(os.path.join(AUDIT, 'pending_review.json'), 'w', encoding='utf-8') as f:
        json.dump({'note': '自动初筛中接近阈值或缺乏语料证据的条目，建议人工复核；未删除。', 'items': pending}, f, ensure_ascii=False, indent=1)

    # summary
    def count_by_level(es):
        return {lv: sum(1 for e in es if e['level'] == lv) for lv in ['N5','N4','N3','N2','N1']}
    core = [e for e in entries if e['status'] == 'core']
    summary = {
        'generated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'source_total': source_total,
        'exact_duplicates_removed': len(dedup),
        'manual_added': len(added),
        'total_retained': len(entries),
        'core_total': len(core),
        'extended_total': len(extended),
        'class_counts': dict(collections.Counter(e['cls'] for e in entries)),
        'exam_counts': dict(collections.Counter(e['exam'] for e in entries)),
        'life_counts': dict(collections.Counter(e['life'] for e in entries)),
        'level_counts_all': count_by_level(entries),
        'level_counts_core': count_by_level(core),
        'level_counts_extended': count_by_level(extended),
        'review_total': len(review),
        'review_reason_counts': dict(collections.Counter(r for e in review for r in e['review_reasons'])),
        'data_flag_counts': dict(collections.Counter(r for e in entries for r in e.get('data_flags', []))),
        'field_coverage': {
            'zh': sum(1 for e in entries if e.get('zh')),
            'pitch': sum(1 for e in entries if e.get('pitch')),
            'examples': sum(1 for e in entries if e.get('examples')),
            'examples_with_zh': sum(1 for e in entries if any(x.get('zh') for x in e.get('examples', []))),
            'collocations': sum(1 for e in entries if e.get('collocations')),
            'synonyms': sum(1 for e in entries if e.get('synonyms')),
        },
        'method': {
            'exam_score': '0.30*level + 0.25*wikipedia_norm + 0.15*pos + 0.15*wordfreq_norm + 0.15*novel_norm',
            'life_score': '0.58*wordfreq_norm + 0.17*novel_norm + 0.15*scene_match + 0.10*wikipedia_norm',
            'thresholds': {'exam_high':0.62,'exam_mid':0.50,'life_high':0.48,'life_mid':0.36},
            'note': '规则初筛，不是JLPT官方频率统计；详见 data/README.md',
        },
    }
    with open(os.path.join(AUDIT, 'summary.json'), 'w', encoding='utf-8') as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)
    print(json.dumps(summary, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main()
