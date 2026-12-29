// srs.js  ——  FSRS 版本（兼容现有 progress 结构，同时支持每日限额）
// 按用户提供的 Grok 代码落地；仅修复 todayKey 模板字符串的转义，并保留 configureFsrs 兼容导出。

const DAY_MS = 24 * 60 * 60 * 1000;

// FSRS 默认参数（官方推荐，可后续做成可配置）
const FSRS_PARAMS = {
  w: [
    0.4072, 1.1829, 3.1611, 15.6910, 7.1940, 0.5347, 1.4599, 0.1195, 1.9390,
    0.1986, 1.0691, 1.9656, 0.1023, 1.6788, 0.1780, 1.3926, 0.2033, 1.1236,
    0.1742, 0.2216
  ],
  requestRetention: 0.9,   // 目标保留率
  maximumInterval: 365,    // 最大间隔（天）
  enableFuzz: true
};

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

// 兼容现有设置面板：允许调整目标保留率/最大间隔/随机化
export function configureFsrs(options = {}) {
  if (Number.isFinite(Number(options.requestRetention))) {
    FSRS_PARAMS.requestRetention = clamp(Number(options.requestRetention), 0.7, 0.99);
  }
  if (Number.isFinite(Number(options.maximumInterval))) {
    FSRS_PARAMS.maximumInterval = clamp(Math.round(Number(options.maximumInterval)), 30, 36500);
  }
  if (typeof options.enableFuzz === "boolean") FSRS_PARAMS.enableFuzz = options.enableFuzz;
}

function createDefaultProgress(wordId) {
  return {
    wordId,
    learned: false,
    saved: false,
    mastery: "new",          // new | learning | reviewing | mastered
    // FSRS 核心状态
    stability: 0,            // S
    difficulty: 0,           // D
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 0,                // 0=New, 1=Learning, 2=Review, 3=Relearning
    lastReviewedAt: null,
    nextReviewAt: null,
    // 兼容旧字段
    ease: 2.5,
    intervalDays: 0,
    streak: 0,
    lastStudiedAt: null
  };
}

/**
 * 将用户评分映射到 FSRS rating
 * quality: 0=忘记, 1=模糊, 2=顺利, 3=轻松
 * → FSRS: 1=Again, 2=Hard, 3=Good, 4=Easy
 */
function toFsrsRating(quality) {
  return [1, 2, 3, 4][clamp(quality, 0, 3)];
}

function initDifficulty(rating) {
  // 第一次评分时初始化难度
  return clamp(FSRS_PARAMS.w[4] - (rating - 3) * FSRS_PARAMS.w[5], 1, 10);
}

function nextDifficulty(d, rating) {
  const delta = -FSRS_PARAMS.w[6] * (rating - 3);
  return clamp(d + delta * (10 / 9) * (1 - 1 / (1 + Math.exp(-(d - 4)))), 1, 10);
}

function nextStabilityAfterSuccess(s, d, rating, elapsed) {
  const hardPenalty = rating === 2 ? FSRS_PARAMS.w[15] : 1;
  const easyBonus = rating === 4 ? FSRS_PARAMS.w[16] : 1;
  const factor = Math.exp(FSRS_PARAMS.w[8]) *
    (11 - d) *
    Math.pow(s, -FSRS_PARAMS.w[9]) *
    (Math.exp((1 - elapsed / s) * FSRS_PARAMS.w[10]) - 1) *
    hardPenalty *
    easyBonus;
  return s * (1 + factor);
}

function nextStabilityAfterFail(d, s) {
  return FSRS_PARAMS.w[11] *
    Math.pow(d, -FSRS_PARAMS.w[12]) *
    (Math.pow(s + 1, FSRS_PARAMS.w[13]) - 1) *
    Math.exp((1 - 1) * FSRS_PARAMS.w[14]); // 简化
}

function nextInterval(stability) {
  const interval = (stability / Math.log(FSRS_PARAMS.requestRetention)) * Math.log(0.9);
  let days = Math.round(interval);
  days = clamp(days, 1, FSRS_PARAMS.maximumInterval);

  if (FSRS_PARAMS.enableFuzz) {
    const fuzz = 0.05; // ±5%
    days = Math.round(days * (1 + (Math.random() * 2 - 1) * fuzz));
  }
  return Math.max(1, days);
}

/**
 * 主调度函数（兼容旧调用方式）
 * @param {object} prev 旧 progress
 * @param {number} quality 0~3
 */
export function reviewProgress(prev, quality, now = Date.now()) {
  const base = { ...createDefaultProgress(prev.wordId), ...prev };
  const rating = toFsrsRating(quality);
  const isNew = base.state === 0 || !base.learned;

  let stability = base.stability || 0;
  let difficulty = base.difficulty || 0;
  let state = base.state || 0;
  let reps = base.reps || 0;
  let lapses = base.lapses || 0;
  let scheduledDays = 0;

  if (isNew) {
    // 第一次学习
    difficulty = initDifficulty(rating);
    if (rating === 1) {          // Again
      stability = FSRS_PARAMS.w[0];
      state = 1; // Learning
      scheduledDays = 0; // 马上再来（实际可设为几分钟，这里简化为当天）
    } else if (rating === 2) {
      stability = FSRS_PARAMS.w[1];
      state = 1;
      scheduledDays = 1;
    } else if (rating === 3) {
      stability = FSRS_PARAMS.w[2];
      state = 2;
      scheduledDays = nextInterval(stability);
    } else { // Easy
      stability = FSRS_PARAMS.w[3];
      state = 2;
      scheduledDays = nextInterval(stability);
    }
    reps = 1;
  } else {
    // 已有记录
    const elapsed = base.lastReviewedAt
      ? (now - base.lastReviewedAt) / DAY_MS
      : 0;

    if (rating === 1) { // Again
      lapses += 1;
      stability = nextStabilityAfterFail(difficulty, stability);
      difficulty = nextDifficulty(difficulty, rating);
      state = 3; // Relearning
      scheduledDays = 0; // 短间隔
      reps = 0;
    } else {
      stability = nextStabilityAfterSuccess(stability, difficulty, rating, Math.max(elapsed, 0.1));
      difficulty = nextDifficulty(difficulty, rating);
      state = 2; // Review
      scheduledDays = nextInterval(stability);
      reps += 1;
    }
  }

  // 兼容旧字段
  const intervalDays = scheduledDays;
  const mastery =
    state === 0 ? "new" :
    state === 1 || state === 3 ? "learning" :
    intervalDays >= 21 && reps >= 3 ? "mastered" : "reviewing";

  return {
    ...base,
    learned: true,
    stability: Number(stability.toFixed(4)),
    difficulty: Number(difficulty.toFixed(4)),
    state,
    reps,
    lapses,
    scheduledDays,
    intervalDays,
    ease: Number((2.5 + (3 - difficulty) * 0.15).toFixed(2)), // 近似兼容
    mastery,
    streak: rating >= 3 ? (base.streak || 0) + 1 : 0,
    lastStudiedAt: base.lastStudiedAt || now,
    lastReviewedAt: now,
    nextReviewAt: now + scheduledDays * DAY_MS,
    elapsedDays: 0
  };
}

export function isDue(progress, now = Date.now()) {
  if (!progress || !progress.learned) return false;
  return (progress.nextReviewAt || 0) <= now;
}

export function todayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export { createDefaultProgress };
