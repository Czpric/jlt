// FSRS-5 风格的间隔重复调度（接口兼容原 SM-2 progress 结构）
// 参考 Grok 建议的 FSRS 方案，并使用官方 FSRS-5 默认参数与公式修正了 retrievability / 参数索引。
const DAY_MS = 24 * 60 * 60 * 1000;
const DECAY = -0.5;
const FACTOR = 19 / 81;

export const FSRS_PARAMS = {
  // FSRS-5 默认权重（ts-fsrs 4.5 / FSRS-5.0）
  w: [
    0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575,
    0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621
  ],
  requestRetention: 0.9,   // 目标保留率
  maximumInterval: 365,    // 最大间隔（天）
  enableFuzz: true         // 长间隔轻微随机化，避免同一天扎堆
};

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function configureFsrs(options = {}) {
  if (Number.isFinite(Number(options.requestRetention))) {
    FSRS_PARAMS.requestRetention = clamp(Number(options.requestRetention), 0.7, 0.99);
  }
  if (Number.isFinite(Number(options.maximumInterval))) {
    FSRS_PARAMS.maximumInterval = clamp(Math.round(Number(options.maximumInterval)), 30, 36500);
  }
  if (typeof options.enableFuzz === "boolean") FSRS_PARAMS.enableFuzz = options.enableFuzz;
}

export function createDefaultProgress(wordId) {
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

/** quality: 0=忘记, 1=模糊, 2=顺利, 3=轻松 → FSRS rating 1..4 */
function toFsrsRating(quality) {
  return [1, 2, 3, 4][clamp(Number(quality) || 0, 0, 3)];
}

function initStability(rating) {
  return Math.max(FSRS_PARAMS.w[rating - 1], 0.1);
}

function initDifficulty(rating) {
  return clamp(FSRS_PARAMS.w[4] - Math.exp((rating - 1) * FSRS_PARAMS.w[5]) + 1, 1, 10);
}

function forgettingCurve(elapsedDays, stability) {
  if (!stability || stability <= 0) return 0;
  return Math.pow(1 + FACTOR * Math.max(0, elapsedDays) / stability, DECAY);
}

function nextDifficulty(difficulty, rating) {
  const w = FSRS_PARAMS.w;
  const delta = -w[6] * (rating - 3);
  const damped = delta * (10 - difficulty) / 9;
  const next = difficulty + damped;
  const meanReversion = w[7] * initDifficulty(4) + (1 - w[7]) * next;
  return clamp(meanReversion, 1, 10);
}

function nextRecallStability(difficulty, stability, retrievability, rating) {
  const w = FSRS_PARAMS.w;
  const hardPenalty = rating === 2 ? w[15] : 1;
  const easyBonus = rating === 4 ? w[16] : 1;
  const growth = Math.exp(w[8]) *
    (11 - difficulty) *
    Math.pow(stability, -w[9]) *
    (Math.exp((1 - retrievability) * w[10]) - 1) *
    hardPenalty * easyBonus;
  return clamp(stability * (1 + growth), 0.01, 36500);
}

function nextForgetStability(difficulty, stability, retrievability) {
  const w = FSRS_PARAMS.w;
  const value = w[11] *
    Math.pow(difficulty, -w[12]) *
    (Math.pow(stability + 1, w[13]) - 1) *
    Math.exp((1 - retrievability) * w[14]);
  return clamp(value, 0.01, 36500);
}

function nextInterval(stability) {
  const retention = clamp(FSRS_PARAMS.requestRetention, 0.7, 0.99);
  const modifier = (Math.pow(retention, 1 / DECAY) - 1) / FACTOR;
  let days = clamp(Math.round(stability * modifier), 1, FSRS_PARAMS.maximumInterval);
  if (FSRS_PARAMS.enableFuzz && days >= 2.5) {
    const spread = Math.max(1, Math.round(days * 0.05));
    days = clamp(days + Math.round((Math.random() * 2 - 1) * spread), 1, FSRS_PARAMS.maximumInterval);
  }
  return days;
}

/**
 * 主调度函数（兼容旧调用方式）
 * @param {object} prev 旧 progress
 * @param {number} quality 0~3
 */
export function reviewProgress(prev, quality, now = Date.now()) {
  const base = { ...createDefaultProgress(prev.wordId), ...prev };
  const rating = toFsrsRating(quality);
  const isNew = !base.learned || !base.state;

  let stability = Number(base.stability) || 0;
  let difficulty = Number(base.difficulty) || 0;
  let state = Number(base.state) || 0;
  let reps = Number(base.reps) || 0;
  let lapses = Number(base.lapses) || 0;
  let scheduledDays = 0;
  let elapsedDays = 0;

  if (isNew) {
    difficulty = initDifficulty(rating);
    stability = initStability(rating);
    reps = 1;
    if (rating === 1) {
      state = 1; // Learning，当天再来
      scheduledDays = 0;
    } else if (rating === 2) {
      state = 1; // Learning
      scheduledDays = 1;
    } else if (rating === 3) {
      state = 2; // Review
      scheduledDays = nextInterval(stability);
    } else {
      state = 2; // Review
      scheduledDays = nextInterval(stability);
    }
  } else {
    elapsedDays = base.lastReviewedAt ? Math.max(0, (now - base.lastReviewedAt) / DAY_MS) : 0;
    const retrievability = forgettingCurve(elapsedDays, Math.max(stability, 0.01));
    const safeDifficulty = clamp(difficulty || 5, 1, 10);

    if (rating === 1) { // Again
      lapses += 1;
      stability = nextForgetStability(safeDifficulty, Math.max(stability, 0.01), retrievability);
      difficulty = nextDifficulty(safeDifficulty, rating);
      state = 3; // Relearning
      scheduledDays = 0;
      reps = 0;
    } else {
      stability = nextRecallStability(safeDifficulty, Math.max(stability, 0.01), retrievability, rating);
      difficulty = nextDifficulty(safeDifficulty, rating);
      state = 2; // Review
      scheduledDays = nextInterval(stability);
      reps += 1;
    }
  }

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
    elapsedDays: Number(elapsedDays.toFixed(2)),
    ease: Number(clamp(2.5 + (3 - difficulty) * 0.15, 1.3, 3.2).toFixed(2)),
    mastery,
    streak: rating >= 3 ? (Number(base.streak) || 0) + 1 : 0,
    lastStudiedAt: base.lastStudiedAt || now,
    lastReviewedAt: now,
    nextReviewAt: now + scheduledDays * DAY_MS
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

export { createDefaultProgress as defaultProgress };
