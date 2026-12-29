import { normalizeEntry, validateEntries, LEVELS } from "./schema.js";
import { storage } from "./storage.js";
import { JapaneseAudioManager } from "./audio.js";
import { createDefaultProgress, reviewProgress, isDue } from "./srs.js";
import { buildQueue, buildListeningOptions } from "./study.js";
import { renderHome, renderCatalog, renderCatalogBody, renderStudy, renderManage } from "./views.js";

const LEVEL_RANK = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
const CLASS_RANK = { A: 0, B: 1, C: 2, "一般": 3, D: 4, "待核实": 5 };
const PAGE_SIZE = 30;

const defaultFilters = () => ({
  q: "",
  level: "ALL",
  cls: "ALL",
  exam: "ALL",
  life: "ALL",
  scene: "ALL",
  scope: "all",
  status: "all",
  review: false,
  sort: "priority"
});

const state = {
  route: "home",
  words: [],
  filtered: [],
  selectedId: null,
  page: 0,
  pageSize: PAGE_SIZE,
  progressMap: storage.getProgressMap(),
  daily: storage.getDailyStats(),
  prefs: storage.getPrefs(),
  filters: defaultFilters(),
  studyMode: "flashcard",
  queue: [],
  queueIndex: 0,
  revealBack: false,
  feedback: "",
  listeningOptions: [],
  backups: [],
  manageMsg: "",
  loadError: ""
};

const audio = new JapaneseAudioManager((info) => {
  const banner = document.getElementById("voiceBanner");
  if (!banner) return;
  if (info.available) {
    banner.classList.add("hidden");
  } else {
    banner.textContent = info.reason;
    banner.classList.remove("hidden");
  }
});

function applyPrefs() {
  document.documentElement.setAttribute("data-theme", state.prefs.theme || "paper");
  const toggle = document.getElementById("toggleRomaji");
  if (toggle) toggle.checked = Boolean(state.prefs.showRomaji);
}

function recomputeFiltered() {
  const f = state.filters;
  const q = f.q.trim().toLowerCase();
  const deleted = storage.getDeletedIds();
  let list = state.words.filter((w) => !deleted.has(w.id));

  if (f.scope === "core") list = list.filter((w) => w.meta.status === "core");
  if (f.scope === "extended") list = list.filter((w) => w.meta.status === "extended");
  if (f.review) list = list.filter((w) => w.meta.review);
  if (f.level !== "ALL") list = list.filter((w) => w.level === f.level);
  if (f.cls !== "ALL") list = list.filter((w) => w.meta.cls === f.cls);
  if (f.exam !== "ALL") list = list.filter((w) => w.meta.exam === f.exam);
  if (f.life !== "ALL") list = list.filter((w) => w.meta.life === f.life);
  if (f.scene !== "ALL") list = list.filter((w) => (w.scenes || []).includes(f.scene));

  if (f.status === "learned") list = list.filter((w) => state.progressMap[w.id]?.learned);
  if (f.status === "unlearned") list = list.filter((w) => !state.progressMap[w.id]?.learned);
  if (f.status === "saved") list = list.filter((w) => state.progressMap[w.id]?.saved);

  if (q) {
    list = list.filter((w) =>
      [
        w.word,
        w.reading,
        w.romaji,
        ...(w.zh || []),
        ...(w.otherForms || []),
        ...(w.readings || [])
      ].join(" ").toLowerCase().includes(q)
    );
  }

  const byPriority = (a, b) => {
    const ca = CLASS_RANK[a.meta.cls] ?? 9;
    const cb = CLASS_RANK[b.meta.cls] ?? 9;
    if (ca !== cb) return ca - cb;
    const la = LEVEL_RANK[a.level] || 9;
    const lb = LEVEL_RANK[b.level] || 9;
    if (la !== lb) return la - lb;
    return a.word.localeCompare(b.word, "ja");
  };
  if (f.sort === "kana") {
    list.sort((a, b) => a.reading.localeCompare(b.reading, "ja"));
  } else if (f.sort === "due") {
    list.sort((a, b) => Number(isDue(state.progressMap[b.id])) - Number(isDue(state.progressMap[a.id])) || byPriority(a, b));
  } else if (f.sort === "level") {
    list.sort((a, b) => (LEVEL_RANK[a.level] || 9) - (LEVEL_RANK[b.level] || 9) || a.word.localeCompare(b.word, "ja"));
  } else {
    list.sort(byPriority);
  }

  state.filtered = list;
  const pages = Math.max(1, Math.ceil(list.length / state.pageSize));
  state.page = Math.min(Math.max(0, state.page), pages - 1);
  if (state.selectedId && !list.some((w) => w.id === state.selectedId)) {
    state.selectedId = null;
  }
}

function prepareStudyQueue(mode = state.studyMode) {
  state.studyMode = mode;
  state.queue = buildQueue(state.words, state.progressMap, mode, state.filters.level);
  state.queueIndex = 0;
  state.revealBack = false;
  state.feedback = "";
  const cur = state.queue[0];
  state.listeningOptions = cur ? buildListeningOptions(cur, state.words) : [];
}

function syncCatalogControls() {
  const f = state.filters;
  const map = { qInput: f.q, fLevel: f.level, fCls: f.cls, fExam: f.exam, fLife: f.life, fScene: f.scene, fScope: f.scope, fStatus: f.status, fSort: f.sort };
  for (const [id, val] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el && el.value !== val) el.value = val;
  }
  const chipState = {
    all: !f.review && f.cls === "ALL" && f.exam === "ALL" && f.life === "ALL" && f.scope === "all",
    examHigh: f.exam === "高" && f.cls === "ALL" && f.life === "ALL" && !f.review,
    lifeHigh: f.life === "高" && f.cls === "ALL" && f.exam === "ALL" && !f.review,
    clsA: f.cls === "A" && f.exam === "ALL" && f.life === "ALL" && !f.review,
    review: f.review,
    extended: f.scope === "extended"
  };
  document.querySelectorAll(".chip[data-chip]").forEach((btn) => {
    const key = btn.dataset.chip;
    if (key in chipState) btn.classList.toggle("active", Boolean(chipState[key]));
  });
}

function updateCatalogBody() {
  const body = document.getElementById("catalogBody");
  if (!body) return;
  body.innerHTML = renderCatalogBody(state);
  bindCatalogBody();
}

function updateCatalog({ resetPage = true } = {}) {
  if (resetPage) state.page = 0;
  recomputeFiltered();
  syncCatalogControls();
  updateCatalogBody();
}

function applyChip(chip) {
  const f = state.filters;
  if (chip === "clear") {
    state.filters = defaultFilters();
    state.page = 0;
  } else if (chip === "all") {
    Object.assign(f, { cls: "ALL", exam: "ALL", life: "ALL", review: false, scope: "all" });
    state.page = 0;
  } else if (chip === "examHigh") {
    Object.assign(f, { cls: "ALL", exam: "高", life: "ALL", review: false, scope: "all" });
    state.page = 0;
  } else if (chip === "lifeHigh") {
    Object.assign(f, { cls: "ALL", exam: "ALL", life: "高", review: false, scope: "all" });
    state.page = 0;
  } else if (chip === "clsA") {
    Object.assign(f, { cls: "A", exam: "ALL", life: "ALL", review: false, scope: "all" });
    state.page = 0;
  } else if (chip === "review") {
    Object.assign(f, { cls: "ALL", exam: "ALL", life: "ALL", review: true, scope: "all" });
    state.page = 0;
  } else if (chip === "extended") {
    Object.assign(f, { cls: "ALL", exam: "ALL", life: "ALL", review: false, scope: "extended" });
    state.page = 0;
  }
  recomputeFiltered();
  syncCatalogControls();
  updateCatalogBody();
}

async function render() {
  applyPrefs();
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.route === state.route);
  });
  const nav = document.querySelector(".nav");
  const activeNav = document.querySelector(".nav-btn.active");
  if (nav && activeNav && nav.scrollWidth > nav.clientWidth) {
    const nr = nav.getBoundingClientRect();
    const ar = activeNav.getBoundingClientRect();
    const relLeft = ar.left - nr.left + nav.scrollLeft;
    nav.scrollLeft = Math.max(0, relLeft - (nav.clientWidth - ar.width) / 2);
  }

  const container = document.getElementById("appView");
  if (state.route === "home") {
    container.innerHTML = renderHome(state);
  } else if (state.route === "catalog") {
    recomputeFiltered();
    container.innerHTML = renderCatalog(state);
  } else if (state.route === "study") {
    container.innerHTML = renderStudy(state);
  } else if (state.route === "manage") {
    state.backups = await storage.listBackups();
    container.innerHTML = renderManage(state);
  }
  bindViewEvents();
}

function bindViewEvents() {
  // 首页
  document.querySelectorAll("[data-go-level]").forEach((el) => {
    el.onclick = () => {
      state.filters.level = el.dataset.goLevel;
      state.filters.q = "";
      state.filters.cls = "ALL";
      state.filters.exam = "ALL";
      state.filters.life = "ALL";
      state.filters.scope = "all";
      state.filters.review = false;
      state.filters.status = "all";
      state.filters.scene = "ALL";
      state.selectedId = null;
      state.page = 0;
      state.route = "catalog";
      render();
    };
  });
  document.querySelectorAll("[data-open-word]").forEach((el) => {
    el.onclick = () => {
      state.filters = defaultFilters();
      state.selectedId = el.dataset.openWord;
      recomputeFiltered();
      const idx = state.filtered.findIndex((w) => w.id === state.selectedId);
      state.page = idx >= 0 ? Math.floor(idx / state.pageSize) : 0;
      state.route = "catalog";
      const targetId = state.selectedId;
      render().then(() => maybeScrollExpanded(targetId));
    };
  });

  if (state.route === "catalog") {
    bindCatalogToolbar();
    bindCatalogBody();
  }
  if (state.route === "study") bindStudyEvents();
  if (state.route === "manage") bindManageEvents();
}

function bindCatalogToolbar() {
  const qInput = document.getElementById("qInput");
  if (qInput) {
    qInput.oninput = (e) => {
      state.filters.q = e.target.value;
      state.page = 0;
      recomputeFiltered();
      syncCatalogControls();
      updateCatalogBody();
    };
  }
  const bindSelect = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.onchange = (e) => {
      state.filters[key] = e.target.value;
      state.page = 0;
      recomputeFiltered();
      syncCatalogControls();
      updateCatalogBody();
    };
  };
  bindSelect("fLevel", "level");
  bindSelect("fCls", "cls");
  bindSelect("fExam", "exam");
  bindSelect("fLife", "life");
  bindSelect("fScene", "scene");
  bindSelect("fScope", "scope");
  bindSelect("fStatus", "status");
  bindSelect("fSort", "sort");
  document.querySelectorAll(".chip[data-chip]").forEach((btn) => {
    btn.onclick = () => applyChip(btn.dataset.chip);
  });
}

function findEntryEl(id) {
  return Array.from(document.querySelectorAll("[data-entry-id]")).find((el) => el.dataset.entryId === id) || null;
}

function maybeScrollExpanded(id) {
  if (!id) return;
  if (window.matchMedia && !window.matchMedia("(max-width: 900px)").matches) return;
  requestAnimationFrame(() => {
    const el = findEntryEl(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const detail = el.querySelector(".inline-detail");
    const detailRect = detail ? detail.getBoundingClientRect() : rect;
    const viewportH = window.innerHeight || document.documentElement.clientHeight;
    const header = document.querySelector(".topbar");
    const offset = (header ? header.getBoundingClientRect().height : 0) + 12;
    if (rect.top < offset || detailRect.bottom > viewportH) {
      const y = window.scrollY + rect.top - offset;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }
  });
}

function toggleWordExpand(id, { speak = false } = {}) {
  const w = state.words.find((x) => x.id === id);
  if (!w) return;
  if (state.selectedId === id) {
    state.selectedId = null;
    updateCatalogBody();
    return;
  }
  state.selectedId = id;
  state.daily = storage.recordStudyEvent(id, "study");
  updateCatalogBody();
  if (speak) audio.speak(w.word, { rate: 0.95, audioUrl: w.audioUrl });
  maybeScrollExpanded(id);
}

function bindCatalogBody() {
  document.querySelectorAll("[data-toggle-word]").forEach((el) => {
    el.onclick = () => toggleWordExpand(el.dataset.toggleWord, { speak: true });
  });
  document.querySelectorAll("[data-expand-word]").forEach((el) => {
    el.onclick = () => toggleWordExpand(el.dataset.expandWord, { speak: false });
  });
  document.querySelectorAll("[data-fav-word]").forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.favWord;
      const prevP = state.progressMap[id] || createDefaultProgress(id);
      state.progressMap[id] = { ...prevP, saved: !prevP.saved };
      storage.saveProgressMap(state.progressMap);
      updateCatalogBody();
    };
  });

  const prev = document.querySelector("[data-page-prev]");
  const next = document.querySelector("[data-page-next]");
  if (prev) prev.onclick = () => { if (state.page > 0) { state.page -= 1; updateCatalogBody(); } };
  if (next) next.onclick = () => {
    const pages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
    if (state.page < pages - 1) { state.page += 1; updateCatalogBody(); }
  };

  const curWord = state.selectedId ? state.words.find((w) => w.id === state.selectedId) : null;
  if (!curWord || !document.querySelector(".inline-detail")) return;
  const playWord = document.getElementById("playWordBtn");
  const playSlow = document.getElementById("playWordSlowBtn");
  const saveBtn = document.getElementById("toggleSaveBtn");
  const learnBtn = document.getElementById("markLearnedBtn");
  if (playWord) playWord.onclick = () => audio.speak(curWord.word, { rate: 0.95, audioUrl: curWord.audioUrl });
  if (playSlow) playSlow.onclick = () => audio.speak(curWord.word, { rate: 0.65, audioUrl: curWord.audioUrl });
  if (saveBtn) {
    saveBtn.onclick = () => {
      const prevP = state.progressMap[curWord.id] || createDefaultProgress(curWord.id);
      state.progressMap[curWord.id] = { ...prevP, saved: !prevP.saved };
      storage.saveProgressMap(state.progressMap);
      updateCatalogBody();
    };
  }
  if (learnBtn) {
    learnBtn.onclick = () => {
      const prevP = state.progressMap[curWord.id] || createDefaultProgress(curWord.id);
      state.progressMap[curWord.id] = { ...prevP, learned: true, lastStudiedAt: Date.now() };
      storage.saveProgressMap(state.progressMap);
      state.daily = storage.recordStudyEvent(curWord.id, "study");
      updateCatalogBody();
    };
  }
  document.querySelectorAll("[data-play-ex]").forEach((btn) => {
    btn.onclick = () => {
      const ex = curWord.examples.find((x) => x.id === btn.dataset.playEx);
      if (!ex) return;
      audio.speak(ex.ja, { rate: Number(btn.dataset.rate || 0.95), audioUrl: ex.audioUrl });
    };
  });
}

function gradeAndAdvance(quality, feedbackText = "") {
  const cur = state.queue[state.queueIndex];
  if (!cur) return;
  const prev = state.progressMap[cur.id] || createDefaultProgress(cur.id);
  state.progressMap[cur.id] = reviewProgress(prev, quality);
  storage.saveProgressMap(state.progressMap);
  state.daily = storage.recordStudyEvent(cur.id, "review");
  state.feedback = feedbackText;
  state.queueIndex = (state.queueIndex + 1) % Math.max(1, state.queue.length);
  state.revealBack = false;
  const next = state.queue[state.queueIndex];
  state.listeningOptions = next ? buildListeningOptions(next, state.words) : [];
  render();
}

function bindStudyEvents() {
  document.querySelectorAll("[data-study-mode]").forEach((btn) => {
    btn.onclick = () => { prepareStudyQueue(btn.dataset.studyMode); render(); };
  });
  const current = state.queue[state.queueIndex];
  if (!current) return;
  const sp = document.getElementById("studyPlayBtn");
  const ss = document.getElementById("studySlowBtn");
  const spEx = document.getElementById("studyPlayExBtn");
  const flip = document.getElementById("flipCardBtn");
  if (sp) sp.onclick = () => audio.speak(current.word, { rate: 0.95, audioUrl: current.audioUrl });
  if (ss) ss.onclick = () => audio.speak(current.word, { rate: 0.65, audioUrl: current.audioUrl });
  if (spEx && current.examples[0]) {
    spEx.onclick = () => audio.speak(current.examples[0].ja, { rate: 0.9, audioUrl: current.examples[0].audioUrl });
  }
  if (flip) flip.onclick = () => { state.revealBack = !state.revealBack; render(); };

  const dForm = document.getElementById("dictationForm");
  if (dForm) {
    dForm.onsubmit = (e) => {
      e.preventDefault();
      const input = document.getElementById("dictationInput");
      const ans = (input?.value || "").trim();
      if (!ans) return;
      const ok = ans === current.word || current.readings.includes(ans);
      gradeAndAdvance(
        ok ? 2 : 0,
        ok ? `正确！${current.word}（${current.reading}）` : `答案：${current.word}（${current.reading}）`
      );
    };
  }

  document.querySelectorAll("[data-listen-pick]").forEach((btn) => {
    btn.onclick = () => {
      const ok = btn.dataset.listenPick === current.id;
      gradeAndAdvance(
        ok ? 2 : 0,
        ok ? `听音正确！${current.word}（${current.reading}）` : `正确词条是：${current.word}（${current.reading}）`
      );
    };
  });

  document.querySelectorAll("[data-rate-q]").forEach((btn) => {
    btn.onclick = () => gradeAndAdvance(Number(btn.dataset.rateQ), "");
  });
}

function bindManageEvents() {
  const exportBtn = document.getElementById("exportJsonBtn");
  if (!exportBtn) return;
  exportBtn.onclick = () => {
    const blob = new Blob([JSON.stringify(state.words, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vocab-book-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  document.getElementById("backupNowBtn").onclick = async () => {
    const ok = await storage.createBackup({
      wordsCount: state.words.length,
      progressCount: Object.keys(state.progressMap).length,
      progressMap: state.progressMap,
      customWords: storage.getCustomWords(),
      prefs: state.prefs,
      daily: state.daily
    });
    state.manageMsg = ok ? "已创建本地备份。" : "当前浏览器不支持 IndexedDB，备份失败。";
    await render();
  };
  document.getElementById("restoreDeletedBtn").onclick = () => {
    storage.saveDeletedIds(new Set());
    state.manageMsg = "已恢复被删除的内置词条。";
    render();
  };
  document.querySelectorAll("[data-restore-backup]").forEach((btn) => {
    btn.onclick = async () => {
      const payload = await storage.restoreBackup(Number(btn.dataset.restoreBackup));
      if (!payload) { state.manageMsg = "恢复失败：备份不存在。"; await render(); return; }
      state.progressMap = storage.getProgressMap();
      state.prefs = storage.getPrefs();
      state.daily = payload.daily || state.daily;
      await loadVocabulary();
      state.manageMsg = "已恢复备份中的学习进度、收藏与自定义词条。";
      await render();
    };
  });
  document.getElementById("importJsonBtn").onclick = async () => {
    const msg = document.getElementById("manageMsg");
    try {
      const parsed = JSON.parse(document.getElementById("importJsonArea").value);
      const res = validateEntries(parsed);
      if (!res.valid.length) {
        state.manageMsg = `导入失败：${res.errors.join("；") || "没有有效词条"}`;
        await render();
        return;
      }
      await storage.createBackup({
        wordsCount: state.words.length,
        progressCount: Object.keys(state.progressMap).length,
        progressMap: state.progressMap,
        customWords: storage.getCustomWords(),
        prefs: state.prefs,
        daily: state.daily
      });
      const custom = storage.getCustomWords();
      const map = new Map(custom.map((w) => [w.id, w]));
      res.valid.forEach((w) => map.set(w.id, w));
      storage.saveCustomWords([...map.values()]);
      await loadVocabulary();
      state.manageMsg = `成功导入/更新 ${res.valid.length} 条词条（已自动备份）。`;
      await render();
    } catch (err) {
      state.manageMsg = `JSON 解析失败：${err.message}`;
      await render();
    }
  };
}

async function loadVocabulary() {
  let rawList = [];
  state.loadError = "";
  try {
    const res = await fetch("data/vocab.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawList = await res.json();
  } catch (err) {
    state.loadError = `词库加载失败：${err.message}。请检查网络或确认 data/vocab.json 存在。`;
    rawList = [];
  }
  const normalizedBase = Array.isArray(rawList) ? rawList.map((w, i) => normalizeEntry(w, i)) : [];
  const custom = storage.getCustomWords().map((w, i) => normalizeEntry(w, normalizedBase.length + i));
  const merged = new Map(normalizedBase.map((w) => [w.id, w]));
  custom.forEach((w) => merged.set(w.id, w));
  state.words = [...merged.values()];
  recomputeFiltered();
  prepareStudyQueue(state.studyMode);
}

function migrateLegacyFavorites() {
  try {
    const legacy = JSON.parse(localStorage.getItem("vocab-saved") || "[]");
    if (!Array.isArray(legacy) || !legacy.length) return;
    const ids = new Set(state.words.map((w) => w.id));
    let changed = false;
    legacy.forEach((id) => {
      if (!ids.has(id)) return;
      const prev = state.progressMap[id] || createDefaultProgress(id);
      if (!prev.saved) {
        state.progressMap[id] = { ...prev, saved: true };
        changed = true;
      }
    });
    if (changed) storage.saveProgressMap(state.progressMap);
  } catch { /* ignore */ }
}

function initGlobalControls() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.onclick = () => {
      audio.stop();
      if (btn.dataset.route === "catalog") state.selectedId = null;
      state.route = btn.dataset.route;
      if (state.route === "study") prepareStudyQueue(state.studyMode);
      render();
    };
  });
  document.getElementById("themeBtn").onclick = () => {
    state.prefs.theme = state.prefs.theme === "dark" ? "paper" : "dark";
    storage.savePrefs(state.prefs);
    applyPrefs();
  };
  document.getElementById("toggleRomaji").onchange = (e) => {
    state.prefs.showRomaji = e.target.checked;
    storage.savePrefs(state.prefs);
    render();
  };
}

async function boot() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  initGlobalControls();
  await loadVocabulary();
  migrateLegacyFavorites();
  await render();
}

boot();
