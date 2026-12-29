const DAY_MS = 24 * 60 * 60 * 1000;

export function createDefaultProgress(wordId) {
  return {
    wordId,
    learned: false,
    saved: false,
    mastery: "new", // new | learning | reviewing | mastered
    reps: 0,
    streak: 0,
    lapses: 0,
    ease: 2.5,
    intervalDays: 0,
    lastStudiedAt: null,
    lastReviewedAt: null,
    nextReviewAt: null
  };
}

/**
 * 改进版 SM-2：
 * quality: 0 (完全忘记/答错), 1 (模糊), 2 (顺利), 3 (轻松)
 */
export function reviewProgress(prev, quality, now = Date.now()) {
  const base = { ...createDefaultProgress(prev.wordId), ...prev };
  const isCorrect = quality >= 1;

  let reps = base.reps;
  let streak = isCorrect ? base.streak + 1 : 0;
  let lapses = isCorrect ? base.lapses : base.lapses + 1;
  let intervalDays = base.intervalDays;

  // 调整难度因子（下限 1.3）
  const qMap = [0, 3, 4, 5];
  const q = qMap[Math.max(0, Math.min(3, quality))];
  let ease = base.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ease < 1.3) ease = 1.3;

  if (!isCorrect) {
    reps = 0;
    intervalDays = 0.25; // 6 小时后重学
  } else if (reps === 0) {
    intervalDays = 1;
    reps = 1;
  } else if (reps === 1) {
    intervalDays = 3;
    reps = 2;
  } else {
    intervalDays = Math.round(base.intervalDays * ease * (quality === 3 ? 1.2 : 1));
    reps += 1;
  }

  let mastery = "learning";
  if (!isCorrect && base.learned) mastery = "learning";
  else if (intervalDays >= 21 && streak >= 3) mastery = "mastered";
  else if (reps >= 2) mastery = "reviewing";

  return {
    ...base,
    learned: true,
    mastery,
    reps,
    streak,
    lapses,
    ease: Number(ease.toFixed(2)),
    intervalDays,
    lastStudiedAt: base.lastStudiedAt || now,
    lastReviewedAt: now,
    nextReviewAt: now + intervalDays * DAY_MS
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

