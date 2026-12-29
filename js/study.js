import { isDue } from "./srs.js";

export const STUDY_MODES = [
  { id: "browse", name: "浏览学习", desc: "像阅读教材一样逐词翻阅与听读" },
  { id: "flashcard", name: "卡片记忆", desc: "正面日语词条，背面假名、释义与例句" },
  { id: "dictation", name: "默写测试", desc: "看中文释义回忆并输入日语单词或假名" },
  { id: "listening", name: "听音辨词", desc: "听 ja-JP 发音后选择对应词条" },
  { id: "example", name: "例句理解", desc: "围绕真实例句理解词义与语境" },
  { id: "mistakes", name: "错词复习", desc: "集中复习答错或记忆不牢的单词" }
];

export function buildQueue(words, progressMap, mode, level = "ALL") {
  const pool = level === "ALL" ? words : words.filter((w) => w.level === level);
  if (mode === "mistakes") {
    return pool.filter((w) => {
      const p = progressMap[w.id];
      return p && (p.lapses > 0 || p.mastery === "learning");
    });
  }
  const due = pool.filter((w) => isDue(progressMap[w.id]));
  const fresh = pool.filter((w) => !progressMap[w.id]?.learned);
  const rest = pool.filter((w) => progressMap[w.id]?.learned && !isDue(progressMap[w.id]));
  return [...due, ...fresh, ...rest];
}

export function buildListeningOptions(target, allWords, count = 4) {
  const candidates = allWords.filter((w) => w.id !== target.id);
  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, count - 1);
  return [target, ...shuffled].sort(() => Math.random() - 0.5);
}

