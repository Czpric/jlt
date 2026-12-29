export const LEVELS = ["N5", "N4", "N3", "N2", "N1"];

export const SCENES = {
  daily: "日常交流与家庭",
  food: "餐饮与饮食",
  shopping: "购物与便利店",
  transport: "交通与出行",
  travel: "旅行与住宿",
  work: "工作与职场",
  school: "学校与学习",
  health: "医疗与健康",
  admin: "银行/邮局/行政",
  housing: "租房与居住",
  time: "天气/时间/安排",
  contact: "电话/邮件/网络"
};

export const POS_LABEL = {
  v1: "一段动词",
  v5: "五段动词",
  vk: "カ变动词",
  vs: "サ变动词",
  vt: "他动词",
  vi: "自动词",
  n: "名词",
  "adj-i": "い形容词",
  "adj-na": "な形容词",
  "adj-no": "の形容词",
  adv: "副词",
  exp: "惯用表达",
  conj: "接续词",
  prt: "助词",
  pn: "代词",
  int: "感叹词",
  ctr: "量词",
  suf: "接尾词",
  pref: "接头词",
  num: "数词",
  "aux-v": "助动词",
  "aux-adj": "助形容词"
};

export const CLS_LABEL = {
  A: "A 重合（考试高+生活高）",
  B: "B 备考优先",
  C: "C 生活实用",
  D: "D 扩展词库",
  "一般": "一般保留",
  "待核实": "待核实"
};

function slugId(raw, fallback) {
  const base = String(raw || fallback || "").trim();
  return base || `w-${Math.random().toString(36).slice(2, 10)}`;
}

function uniqueStrings(list) {
  return Array.from(new Set((list || []).map((x) => String(x ?? "").trim()).filter(Boolean)));
}

export function normalizeEntry(raw, index = 0) {
  const word = String(raw.word || raw.kanji || "").trim();
  const reading = String(raw.reading || raw.kana || word).trim();
  const level = LEVELS.includes(raw.level) ? raw.level : "N3";
  const id = slugId(raw.id, `${level}-${word}-${reading}-${index}`);

  const zhList = uniqueStrings(
    Array.isArray(raw.zh) && raw.zh.length
      ? raw.zh
      : Array.isArray(raw.senses)
        ? raw.senses.flatMap((s) => s.zh || s.glosses_zh || [])
        : []
  );

  const rawSenses = Array.isArray(raw.senses) ? raw.senses : [];
  const hasZhSense = rawSenses.some(
    (s) => (Array.isArray(s.zh) && s.zh.length) || (Array.isArray(s.glosses_zh) && s.glosses_zh.length)
  );
  let senses;
  if (hasZhSense) {
    senses = rawSenses.map((s, i) => ({
      id: s.id || `${id}-s${i + 1}`,
      zh: uniqueStrings(Array.isArray(s.zh) ? s.zh : (s.glosses_zh || zhList)),
      pos: Array.isArray(s.pos) ? s.pos.map(String) : (raw.pos || []),
      note: s.note || ""
    }));
  } else {
    senses = [{ id: `${id}-s1`, zh: zhList, pos: Array.isArray(raw.pos) ? raw.pos : [], note: "" }];
  }

  const examples = Array.isArray(raw.examples)
    ? raw.examples
        .filter((ex) => ex && (ex.ja || ex.text))
        .map((ex, i) => ({
          id: ex.id || `${id}-ex${i + 1}`,
          ja: String(ex.ja || ex.text).trim(),
          furigana: String(ex.furigana || ex.ja || ex.text).trim(),
          zh: String(ex.zh || ex.translation_zh || "").trim(),
          zhSrc: ex.zh_src || ex.zhSrc || "",
          audioUrl: ex.audioUrl || null
        }))
    : [];

  const cls = raw.cls || raw.meta?.cls || "一般";
  const exam = raw.exam || raw.meta?.exam || "待核实";
  const life = raw.life || raw.meta?.life || "待核实";
  const scenes = Array.isArray(raw.scenes) ? raw.scenes.map(String) : [];

  const tags = new Set(Array.isArray(raw.tags) ? raw.tags.map(String) : []);
  if (cls) tags.add(cls);
  if (exam === "高") tags.add("考高");
  if (life === "高") tags.add("生高");
  if (raw.status === "core" || raw.meta?.status === "core") tags.add("核心");

  const unit = raw.unit || `${level}-${cls}`;
  const otherForms = uniqueStrings([
    ...(Array.isArray(raw.other_forms) ? raw.other_forms : []),
    ...(Array.isArray(raw.forms) ? raw.forms : [])
  ]);
  const notes = Array.isArray(raw.notes)
    ? raw.notes.filter((n) => typeof n === "string" && /[\u4e00-\u9fff]/.test(n) && !/^[A-Za-z]/.test(n))
    : [];
  const reviewReasons = Array.isArray(raw.review_reasons) ? raw.review_reasons.map(String) : [];

  return {
    id,
    word,
    readings: uniqueStrings([reading, ...(raw.other_readings || []), ...(raw.readings || [])]),
    reading,
    romaji: String(raw.romaji || "").trim(),
    level,
    pos: Array.isArray(raw.pos) ? raw.pos.map(String) : [],
    unit,
    senses,
    zh: zhList,
    examples,
    otherForms,
    notes,
    collocations: Array.isArray(raw.collocations) ? raw.collocations.map(String) : [],
    expressions: Array.isArray(raw.expressions) ? raw.expressions.map(String) : [],
    synonyms: Array.isArray(raw.synonyms) ? raw.synonyms.map(String) : [],
    antonyms: Array.isArray(raw.antonyms) ? raw.antonyms.map(String) : [],
    related: Array.isArray(raw.related) ? raw.related.map(String) : [],
    scenes,
    tags: Array.from(tags),
    pitch: raw.pitch ? String(raw.pitch) : "",
    audioUrl: raw.audioUrl || null,
    meta: {
      status: raw.status || raw.meta?.status || "core",
      cls,
      exam,
      life,
      source: raw.source || raw.meta?.source || "imported",
      review: Boolean(raw.review ?? raw.meta?.review),
      reviewReasons,
      flags: Array.isArray(raw.data_flags) ? raw.data_flags : (raw.meta?.flags || []),
      zhSrc: raw.zh_src || raw.meta?.zhSrc || "",
      levelNote: raw.level_note || raw.meta?.levelNote || "",
      importanceBasis: raw.importance_basis || raw.meta?.importanceBasis || "",
      scores: raw.scores || raw.meta?.scores || null,
      freq: raw.freq || raw.meta?.freq || null
    }
  };
}

export function validateEntries(list) {
  if (!Array.isArray(list)) return { ok: false, error: "词库必须是 JSON 数组" };
  const valid = [];
  const errors = [];
  list.forEach((item, idx) => {
    if (!item || typeof item !== "object" || !(item.word || item.kanji)) {
      errors.push(`第 ${idx + 1} 条缺少日语原词`);
      return;
    }
    valid.push(normalizeEntry(item, idx));
  });
  return { ok: errors.length === 0, valid, errors };
}
