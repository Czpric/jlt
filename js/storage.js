import { todayKey } from "./srs.js";

const DB_NAME = "nihongo_vocab_book_db";
const DB_VERSION = 1;
const LS_PROGRESS = "jlt_progress_v1";
const LS_DAILY = "jlt_daily_v1";
const LS_PREFS = "jlt_prefs_v1";
const LS_CUSTOM_WORDS = "jlt_custom_words_v1";
const LS_DELETED_IDS = "jlt_deleted_ids_v1";

function openDB() {
  return new Promise((resolve) => {
    if (!("indexedDB" in window)) return resolve(null);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("backups")) {
        db.createObjectStore("backups", { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

function normalizeDaily(cur) {
  return {
    learnedIds: Array.isArray(cur?.learnedIds) ? cur.learnedIds : [],
    reviewedIds: Array.isArray(cur?.reviewedIds) ? cur.reviewedIds : [],
    recentIds: Array.isArray(cur?.recentIds) ? cur.recentIds : []
  };
}

export const storage = {
  getPrefs() {
    try {
      return {
        theme: "paper",
        showRomaji: false,
        newCardsPerDay: 20,
        requestRetention: 0.9,
        ...JSON.parse(localStorage.getItem(LS_PREFS) || "{}")
      };
    } catch {
      return { theme: "paper", showRomaji: false, newCardsPerDay: 20, requestRetention: 0.9 };
    }
  },

  savePrefs(prefs) {
    localStorage.setItem(LS_PREFS, JSON.stringify(prefs));
  },

  getProgressMap() {
    try {
      return JSON.parse(localStorage.getItem(LS_PROGRESS) || "{}");
    } catch {
      return {};
    }
  },

  saveProgressMap(map) {
    localStorage.setItem(LS_PROGRESS, JSON.stringify(map));
  },

  getDailyStats() {
    const key = todayKey();
    try {
      const all = JSON.parse(localStorage.getItem(LS_DAILY) || "{}");
      return normalizeDaily(all[key]);
    } catch {
      return normalizeDaily(null);
    }
  },

  recordStudyEvent(wordId, type = "learn") {
    const key = todayKey();
    let all = {};
    try { all = JSON.parse(localStorage.getItem(LS_DAILY) || "{}"); } catch { all = {}; }
    const cur = normalizeDaily(all[key]);
    if (type === "learn" && !cur.learnedIds.includes(wordId)) cur.learnedIds.push(wordId);
    if (type === "review" && !cur.reviewedIds.includes(wordId)) cur.reviewedIds.push(wordId);
    if (type === "learn" || type === "review") {
      cur.recentIds = [wordId, ...cur.recentIds.filter((id) => id !== wordId)].slice(0, 12);
    }
    all[key] = cur;
    localStorage.setItem(LS_DAILY, JSON.stringify(all));
    return cur;
  },

  getCustomWords() {
    try { return JSON.parse(localStorage.getItem(LS_CUSTOM_WORDS) || "[]"); } catch { return []; }
  },

  saveCustomWords(list) {
    localStorage.setItem(LS_CUSTOM_WORDS, JSON.stringify(list));
  },

  getDeletedIds() {
    try { return new Set(JSON.parse(localStorage.getItem(LS_DELETED_IDS) || "[]")); } catch { return new Set(); }
  },

  saveDeletedIds(set) {
    localStorage.setItem(LS_DELETED_IDS, JSON.stringify([...set]));
  },

  async createBackup(payload) {
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction("backups", "readwrite");
      tx.objectStore("backups").add({ createdAt: Date.now(), payload });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  },

  async listBackups() {
    const db = await openDB();
    if (!db) return [];
    return new Promise((resolve) => {
      const tx = db.transaction("backups", "readonly");
      const req = tx.objectStore("backups").getAll();
      req.onsuccess = () => resolve((req.result || []).reverse().slice(0, 10));
      req.onerror = () => resolve([]);
    });
  },

  async restoreBackup(index) {
    const backups = await this.listBackups();
    const item = backups[index];
    if (!item || !item.payload) return null;
    const p = item.payload;
    if (p.progressMap && typeof p.progressMap === "object") this.saveProgressMap(p.progressMap);
    if (Array.isArray(p.customWords)) this.saveCustomWords(p.customWords);
    if (p.prefs && typeof p.prefs === "object") this.savePrefs(p.prefs);
    return p;
  }
};

