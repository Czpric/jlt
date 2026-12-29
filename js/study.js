import { isDue } from "./srs.js";

export const STUDY_MODES = [
  { id: "browse", name: "浏览学习", desc: "像阅读教材一样逐词翻阅与听读" },
  { id: "flashcard", name: "卡片记忆", desc: "正面日语词条，背面假名、释义与例句" },
  { id: "dictation", name: "默写测试", desc: "看中文释义回忆并输入日语单词或假名" },
  { id: "listening", name: "听音辨词", desc: "听 ja-JP 发音后选择对应词条" },
  { id: "example", name: "例句理解", desc: "围绕真实例句理解词义与语境" },
  { id: "mistakes", name: "错词复习", desc: "集中复习答错或记忆不牢的单词" }
];

/**
 * 构建学习队列，支持每日新词上限与复习优先。
 * options.newLimit: 本轮允许加入的新词数量（由 App 按“每日上限 - 今日新学”计算）
 * options.reviewFirst: 到期复习排在新词之前
 * options.onlyDueAndNew: true 时只返回到期词 + 新词（严格每日计划）；默认 false，后面仍会接已学非到期词
 */
export function buildQueue(words, progressMap, mode, level = "ALL", options = {}) {
  const {
    newLimit = 20,
    reviewFirst = true,
    onlyDueAndNew = false
  } = options;

  const pool = level === "ALL" ? words : words.filter((w) => w.level === level);

  if (mode === "mistakes") {
    return pool.filter((w) => {
      const p = progressMap[w.id];
      return p && (p.lapses > 0 || p.mastery === "learning" || p.state === 1 || p.state === 3);
    });
  }

  const due = [];
  const fresh = [];
  const rest = [];

  for (const w of pool) {
    const p = progressMap[w.id];
    if (isDue(p)) {
      due.push(w);
    } else if (!p?.learned) {
      fresh.push(w);
    } else {
      rest.push(w);
    }
  }

  const limitedFresh = fresh.slice(0, Math.max(0, newLimit));

  if (onlyDueAndNew) {
    return reviewFirst ? [...due, ...limitedFresh] : [...limitedFresh, ...due];
  }

  return reviewFirst
    ? [...due, ...limitedFresh, ...rest]
    : [...limitedFresh, ...due, ...rest];
}

export function buildListeningOptions(target, allWords, count = 4) {
  const candidates = allWords.filter((w) => w.id !== target.id);
  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, count - 1);
  return [target, ...shuffled].sort(() => Math.random() - 0.5);
}
