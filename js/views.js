import { LEVELS, SCENES, POS_LABEL, CLS_LABEL } from "./schema.js";
import { STUDY_MODES } from "./study.js";
import { isDue } from "./srs.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const REVIEW_REASON_LABEL = {
  near_exam_threshold: "考试分接近分界",
  near_life_threshold: "生活分接近分界",
  no_wordfreq: "wordfreq 无记录",
  no_written_or_novel: "书面/小说频率表未收录"
};

function renderRuby(text) {
  return esc(text || "").replace(/\{([^{}|]+)\|([^{}]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>");
}

function chip(on, label, value) {
  return `<button class="chip ${on ? "active" : ""}" data-chip="${esc(value)}" type="button">${esc(label)}</button>`;
}

export function renderHome(state) {
  const { words, progressMap, daily } = state;
  const learnedCount = words.filter((w) => progressMap[w.id]?.learned).length;
  const savedWords = words.filter((w) => progressMap[w.id]?.saved);
  const dueWords = words.filter((w) => isDue(progressMap[w.id]));
  const recentWords = (daily.recentIds || []).map((id) => words.find((w) => w.id === id)).filter(Boolean);
  const perDay = Math.max(0, Number(state.prefs?.newCardsPerDay ?? 20) || 0);
  const learnedToday = (daily.learnedIds || []).length;
  const remainingNew = Math.max(0, perDay - learnedToday);

  const levelCards = LEVELS.map((lv) => {
    const list = words.filter((w) => w.level === lv);
    const done = list.filter((w) => progressMap[w.id]?.learned).length;
    const pct = list.length ? Math.round((done / list.length) * 100) : 0;
    return `
      <button class="card level-card" data-go-level="${lv}">
        <div class="level-badge">${lv}</div>
        <div class="muted">${list.length} 词 · 已学 ${done}（${pct}%）</div>
        <div class="progress-bar"><i style="width:${pct}%"></i></div>
      </button>
    `;
  }).join("");

  return `
    ${state.loadError ? `<div class="notice warn" style="margin-bottom:14px">${esc(state.loadError)}</div>` : ""}
    <div class="card hero-card" style="margin-bottom:14px">
      <h2 style="margin:0 0 4px">日本語単語帳</h2>
      <p class="muted" style="margin:0">以日语单词为核心的系统化学习书 · 考试重要度与生活重要度分别判断 · N5–N1</p>
    </div>
    <section class="grid-stats">
      <div class="card"><div class="stat-num">${(daily.learnedIds || []).length}</div><div class="stat-label">今日新学</div></div>
      <div class="card"><div class="stat-num">${(daily.reviewedIds || []).length}</div><div class="stat-label">今日复习</div></div>
      <div class="card"><div class="stat-num">${dueWords.length}</div><div class="stat-label">待复习词条</div></div>
      <div class="card"><div class="stat-num">${learnedCount} / ${words.length}</div><div class="stat-label">总学习进度（已学）</div></div>
      <div class="card"><div class="stat-num">${savedWords.length}</div><div class="stat-label">收藏单词</div></div>
    </section>
    <p class="muted stats-note">统计口径：完成一次训练评分或点击「标记已学」才计入已学；首次计入「今日新学」，之后评分计入「今日复习」。浏览、点击发音、展开详情不计入学习统计。<br>每日计划：新词上限 ${perDay}，今日已学新词 ${learnedToday}，剩余 ${remainingNew}（可在右上角 ⚙ 设置中调整；间隔重复使用 FSRS-5 调度）。</p>

    <section class="grid-levels">${levelCards}</section>

    <section class="grid-2">
      <div class="card">
        <h3>最近学习的单词</h3>
        ${recentWords.length ? recentWords.map((w) => `
          <button class="word-item" data-open-word="${esc(w.id)}">
            <div><span class="jp-word">${esc(w.word)}</span><span class="jp-reading">${esc(w.reading)}</span><div class="muted">${esc((w.zh || []).join("；"))}</div></div>
            <span class="pill">${esc(w.level)}</span>
          </button>
        `).join("") : `<p class="muted">还没有学习记录，前往“单词目录”或“学习训练”开始第一课。</p>`}
      </div>
      <div class="card">
        <h3>收藏单词</h3>
        ${savedWords.length ? savedWords.slice(0, 8).map((w) => `
          <button class="word-item" data-open-word="${esc(w.id)}">
            <div><span class="jp-word">${esc(w.word)}</span><span class="jp-reading">${esc(w.reading)}</span></div>
            <span class="pill">${esc(w.level)}</span>
          </button>
        `).join("") : `<p class="muted">在单词详情卡片中点击“收藏”即可加入书签。</p>`}
      </div>
    </section>
  `;
}

export function renderCatalog(state) {
  const f = state.filters;
  return `
    <div class="card filter-card" style="margin-bottom:14px">
      <div class="toolbar catalog-toolbar">
        <input id="qInput" value="${esc(f.q)}" placeholder="搜索日语、假名、罗马音或中文释义…" autocomplete="off">
        <select id="fLevel" aria-label="JLPT 等级">
          <option value="ALL">全部等级</option>
          ${LEVELS.map((l) => `<option value="${l}" ${f.level === l ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <select id="fCls" aria-label="分类">
          <option value="ALL">全部分类</option>
          ${["A", "B", "C", "D", "一般"].map((c) => `<option value="${c}" ${f.cls === c ? "selected" : ""}>${esc(CLS_LABEL[c])}</option>`).join("")}
        </select>
        <select id="fExam" aria-label="考试重要度">
          <option value="ALL">考试重要度</option>
          ${["高", "中", "低"].map((x) => `<option value="${x}" ${f.exam === x ? "selected" : ""}>考试${x}</option>`).join("")}
        </select>
        <select id="fLife" aria-label="生活重要度">
          <option value="ALL">生活重要度</option>
          ${["高", "中", "低"].map((x) => `<option value="${x}" ${f.life === x ? "selected" : ""}>生活${x}</option>`).join("")}
        </select>
        <select id="fScene" aria-label="生活场景">
          <option value="ALL">全部场景</option>
          ${Object.entries(SCENES).map(([k, v]) => `<option value="${k}" ${f.scene === k ? "selected" : ""}>${v}</option>`).join("")}
        </select>
        <select id="fScope" aria-label="词库范围">
          <option value="all" ${f.scope === "all" ? "selected" : ""}>全部保留词汇</option>
          <option value="core" ${f.scope === "core" ? "selected" : ""}>核心词库</option>
          <option value="extended" ${f.scope === "extended" ? "selected" : ""}>扩展词库（D 类）</option>
        </select>
        <select id="fStatus" aria-label="学习状态">
          <option value="all" ${f.status === "all" ? "selected" : ""}>全部状态</option>
          <option value="unlearned" ${f.status === "unlearned" ? "selected" : ""}>未学</option>
          <option value="learned" ${f.status === "learned" ? "selected" : ""}>已学</option>
          <option value="saved" ${f.status === "saved" ? "selected" : ""}>收藏</option>
        </select>
        <select id="fSort" aria-label="排序">
          <option value="priority" ${f.sort === "priority" ? "selected" : ""}>按学习优先级</option>
          <option value="level" ${f.sort === "level" ? "selected" : ""}>按等级</option>
          <option value="kana" ${f.sort === "kana" ? "selected" : ""}>按假名</option>
          <option value="due" ${f.sort === "due" ? "selected" : ""}>按复习优先</option>
        </select>
      </div>
      <div class="chips">
        ${chip(!f.review && f.cls === "ALL" && f.exam === "ALL" && f.life === "ALL" && f.scope === "all", "全部保留", "all")}
        ${chip(f.exam === "高" && f.cls === "ALL" && f.life === "ALL" && !f.review, "考试高频", "examHigh")}
        ${chip(f.life === "高" && f.cls === "ALL" && f.exam === "ALL" && !f.review, "生活高频", "lifeHigh")}
        ${chip(f.cls === "A" && f.exam === "ALL" && f.life === "ALL" && !f.review, "考试+生活重合 A", "clsA")}
        ${chip(f.review, "待核实", "review")}
        ${chip(f.scope === "extended", "扩展词库", "extended")}
        ${chip(false, "重置筛选", "clear")}
      </div>
      <p class="muted catalog-hint">点击词条主体：播放日语发音并展开详情，再次点击收起；右侧「展开/收起」「收藏」按钮分别操作，不触发发音。</p>
    </div>
    <div id="catalogBody" class="catalog-body">${renderCatalogBody(state)}</div>
  `;
}

export function renderCatalogBody(state) {
  const { filtered, selectedId, progressMap, page = 0, pageSize = 30 } = state;
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const curPage = Math.min(Math.max(0, page), pages - 1);
  const start = curPage * pageSize;
  const items = filtered.slice(start, start + pageSize);
  const selected = selectedId ? (filtered.find((w) => w.id === selectedId) || null) : null;

  const listHtml = items.map((w) => {
    const p = progressMap[w.id] || {};
    const expanded = Boolean(selected && selected.id === w.id);
    return `
      <div class="word-entry ${expanded ? "expanded" : ""}" data-entry-id="${esc(w.id)}">
        <div class="word-row">
          <button class="word-main" data-toggle-word="${esc(w.id)}" type="button" aria-expanded="${expanded}" title="点击播放日语发音并展开/收起详情">
            <span class="jp-word">${esc(w.word)}</span>
            <span class="jp-reading">${esc(w.reading)}</span>
            <div class="muted">${esc((w.zh || []).join("；") || "待补充")}</div>
          </button>
          <div class="word-side">
            <div class="meta-pills">
              <span class="pill">${esc(w.level)}</span>
              <span class="pill cls${esc(w.meta.cls)}">${esc(w.meta.cls)}</span>
              <span class="pill">考${esc(w.meta.exam)}·生${esc(w.meta.life)}</span>
              ${w.meta.status === "extended" ? `<span class="pill ext">扩展</span>` : ""}
              ${p.learned ? `<span class="pill mastered">已学</span>` : ""}
              ${isDue(p) ? `<span class="pill due">待复习</span>` : ""}
            </div>
            <div class="row-actions">
              <button class="btn small" data-expand-word="${esc(w.id)}" type="button" aria-expanded="${expanded}">${expanded ? "收起" : "展开"}</button>
              <button class="btn small ghost" data-fav-word="${esc(w.id)}" type="button" aria-label="${p.saved ? "取消收藏" : "收藏"}" title="${p.saved ? "取消收藏" : "收藏"}">${p.saved ? "★" : "☆"}</button>
            </div>
          </div>
        </div>
        ${expanded ? `<div class="inline-detail">${renderWordDetail(w, state)}</div>` : ""}
      </div>
    `;
  }).join("");

  return `
    <div>
      <div class="muted" style="margin-bottom:8px">
        共 ${total} 个词条 · 第 ${curPage + 1} / ${pages} 页${total ? `（${start + 1}–${Math.min(start + pageSize, total)}）` : ""}
      </div>
      <div class="word-list">${listHtml || `<div class="card muted">没有匹配的词条，请调整筛选条件。</div>`}</div>
      <div class="pager">
        <button class="btn" data-page-prev type="button" ${curPage === 0 ? "disabled" : ""}>上一页</button>
        <span class="muted">${curPage + 1} / ${pages}</span>
        <button class="btn" data-page-next type="button" ${curPage >= pages - 1 ? "disabled" : ""}>下一页</button>
      </div>
    </div>
  `;
}

export function renderWordDetail(w, state) {
  const p = state.progressMap[w.id] || {};
  const posText = (w.pos || []).map((x) => POS_LABEL[x] || x).join("、") || "词性待补充";
  const examplesHtml = w.examples.length
    ? w.examples.map((ex) => `
      <div class="example-box">
        <div class="example-ja">${renderRuby(ex.furigana || ex.ja)}</div>
        <div class="example-zh">${esc(ex.zh || "中文翻译待补充")}${ex.zhSrc === "机器翻译" ? '<span class="source-note">机器翻译，待校对</span>' : ""}</div>
        <div class="example-actions">
          <button class="btn" data-play-ex="${esc(ex.id)}" data-rate="0.95" type="button">▶ 例句发音</button>
          <button class="btn ghost" data-play-ex="${esc(ex.id)}" data-rate="0.65" type="button">🐢 例句慢速</button>
        </div>
      </div>
    `).join("")
    : `<p class="muted">该词条暂无例句。</p>`;

  const renderGroup = (label, arr) => arr && arr.length
    ? `<div class="section"><h3>${label}</h3><div class="row">${arr.map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</div></div>`
    : "";

  const senses = [];
  const seenSenses = new Set();
  for (const s of w.senses || []) {
    const zh = (s.zh || []).filter(Boolean);
    if (!zh.length) continue;
    const key = zh.join("|");
    if (seenSenses.has(key)) continue;
    seenSenses.add(key);
    senses.push(zh);
  }
  const senseHtml = senses.length
    ? (senses.length === 1
        ? `<div>${esc(senses[0].join("；"))}</div>`
        : senses.map((zh, i) => `<div><b>${i + 1}.</b> ${esc(zh.join("；"))}</div>`).join(""))
    : `<div class="muted">中文释义待补充</div>`;

  const reviewHtml = w.meta.review
    ? `<div class="notice warn">待核实：${esc((w.meta.reviewReasons || []).map((r) => REVIEW_REASON_LABEL[r] || r).join("；") || "重要度接近阈值或缺少语料证据")}。未删除，建议人工复核。</div>`
    : "";
  const notesHtml = w.notes && w.notes.length
    ? `<div class="section"><h3>使用注意</h3><div class="row">${w.notes.map((n) => `<span class="pill">${esc(n)}</span>`).join("")}</div></div>`
    : "";
  const fsrsState = { 0: "新词", 1: "学习中", 2: "复习中", 3: "重学中" };
  const nextReview = p.nextReviewAt ? new Date(p.nextReviewAt).toLocaleString() : "—";
  const memoryHtml = p.learned
    ? `<div class="section"><h3>记忆状态（FSRS-5）</h3><p class="muted" style="margin:0">稳定性 S ${Number.isFinite(Number(p.stability)) ? Number(p.stability).toFixed(2) : "—"} · 难度 D ${Number.isFinite(Number(p.difficulty)) ? Number(p.difficulty).toFixed(2) : "—"} · 状态 ${esc(fsrsState[p.state] || "新词")} · 下次复习：${esc(nextReview)}${isDue(p) ? "（已到期）" : ""}</p></div>`
    : "";
  const sourceBits = [];
  if (w.meta.zhSrc) sourceBits.push(`中文释义来源：${w.meta.zhSrc}`);
  if (w.meta.source === "manual") sourceBits.push("人工补充词条");
  if (w.meta.levelNote) sourceBits.push(w.meta.levelNote);
  if (w.pitch) sourceBits.push("声调核来自 Kanjium（待校对）");

  return `
    <div class="row">
      <div class="row">
        <span class="pill">${esc(w.level)}</span>
        <span class="pill cls${esc(w.meta.cls)}">${esc(CLS_LABEL[w.meta.cls] || w.meta.cls)}</span>
        <span class="pill">${esc(posText)}</span>
        ${w.meta.status === "extended" ? `<span class="pill ext">扩展词库</span>` : ""}
        ${w.meta.source === "manual" ? `<span class="pill">人工补充</span>` : ""}
        ${w.meta.review ? `<span class="pill due">待核实</span>` : ""}
      </div>
    </div>

    <div class="hero-jp">${esc(w.word)}</div>
    <div class="hero-reading">${esc(w.reading)} ${w.pitch ? `<span class="pill">声调核 ${esc(w.pitch)}</span>` : ""}</div>
    ${state.prefs.showRomaji && w.romaji ? `<div class="hero-romaji">${esc(w.romaji)}</div>` : ""}

    <div class="imp-grid">
      <div class="imp-box"><span class="stat-label">考试重要度</span><b class="imp-${esc(w.meta.exam)}">${esc(w.meta.exam)}</b></div>
      <div class="imp-box"><span class="stat-label">生活重要度</span><b class="imp-${esc(w.meta.life)}">${esc(w.meta.life)}</b></div>
    </div>
    ${reviewHtml}

    <div class="section">
      <h3>中文释义</h3>
      ${senseHtml}
    </div>

    <div class="row" style="margin-top:12px">
      <button class="btn primary" id="playWordBtn" type="button">▶ 正常发音</button>
      <button class="btn" id="playWordSlowBtn" type="button">🐢 慢速发音</button>
      <button class="btn" id="markLearnedBtn" type="button" ${p.learned ? "disabled" : ""}>${p.learned ? "已标记学习" : "标记已学"}</button>
    </div>

    <div class="section">
      <h3>例句学习</h3>
      ${examplesHtml}
    </div>

    ${renderGroup("常见搭配", w.collocations.length ? w.collocations : ["待补充（暂无可靠来源）"])}
    ${renderGroup("近义词 / 易混词", w.synonyms.length ? w.synonyms : ["待补充（暂无可靠来源）"])}
    ${renderGroup("使用场景", (w.scenes || []).map((s) => SCENES[s] || s))}
    ${w.otherForms.length ? renderGroup("其他写法", w.otherForms) : ""}
    ${notesHtml}
    ${memoryHtml}
    <div class="section">
      <h3>数据说明</h3>
      <p class="muted" style="margin:0">${esc(sourceBits.join("；") || "数据来源见词库管理说明")}。考试/生活重要度为规则初筛，不是 JLPT 官方统计。</p>
    </div>
  `;
}

export function renderStudy(state) {
  const { studyMode, queue, queueIndex, revealBack, listeningOptions, prefs } = state;
  const session = state.session || { total: 0, correct: 0, wrong: 0, wrongIds: [], finished: false };
  const answeredResult = state.answeredResult || null;
  const modeTabs = STUDY_MODES.map((m) => `
    <button class="chip ${studyMode === m.id ? "active" : ""}" data-study-mode="${m.id}" type="button">${m.name}</button>
  `).join("");

  const perDay = Math.max(0, Number(state.prefs?.newCardsPerDay ?? 20) || 0);
  const learnedToday = (state.daily?.learnedIds || []).length;
  const remainingNew = Math.max(0, perDay - learnedToday);
  const header = `
    <div class="card" style="margin-bottom:14px">
      <div class="row">${modeTabs}</div>
      <p class="muted" style="margin:10px 0 0">等级筛选：${state.filters.level === "ALL" ? "全部等级" : state.filters.level}（可在“单词目录”调整） · 每轮最多 20 词${session.total ? ` · 本轮 ${Math.min(queueIndex + 1, session.total)} / ${session.total}` : ""}</p>
      <p class="muted" style="margin:4px 0 0">每日计划：新词上限 ${perDay}，今日已学新词 ${learnedToday}，剩余 ${remainingNew}；复习优先（FSRS-5）</p>
    </div>
  `;

  if (session.finished && session.total > 0) {
    const total = session.total;
    const correct = session.correct || 0;
    const wrong = session.wrong || 0;
    const acc = total ? Math.round((correct / total) * 100) : 0;
    const wrongWords = (session.wrongIds || []).map((id) => state.words.find((w) => w.id === id)).filter(Boolean);
    return `${header}
      <div class="card session-summary">
        <h3>本轮训练完成</h3>
        <div class="grid-stats">
          <div class="card"><div class="stat-num">${total}</div><div class="stat-label">本轮词数</div></div>
          <div class="card"><div class="stat-num">${correct}</div><div class="stat-label">答对 / 记得</div></div>
          <div class="card"><div class="stat-num">${wrong}</div><div class="stat-label">答错 / 忘记</div></div>
          <div class="card"><div class="stat-num">${acc}%</div><div class="stat-label">本轮正确率</div></div>
        </div>
        ${wrongWords.length ? `<div class="section"><h3>本轮错词</h3><div class="row">${wrongWords.map((w) => `<span class="pill">${esc(w.word)}（${esc(w.reading)}）</span>`).join("")}</div></div>` : `<p class="muted">本轮全部答对或记住，继续保持。</p>`}
        <div class="row" style="margin-top:14px">
          <button class="btn primary" id="retryWrongBtn" type="button" ${wrongWords.length ? "" : "disabled"}>再练错词（${wrongWords.length}）</button>
          <button class="btn" id="restartSessionBtn" type="button">再练一轮</button>
          <button class="btn ghost" id="backToCatalogBtn" type="button">回单词目录</button>
        </div>
      </div>
    `;
  }

  const current = queue[queueIndex] || null;
  if (!current) {
    return `${header}
      <div class="card">
        <p class="muted">当前模式下没有待训练词条。可以到“单词目录”调整等级/筛选后开始，或切换其他训练模式。</p>
      </div>
    `;
  }

  const stepLabel = `第 ${queueIndex + 1} / ${queue.length} 词`;
  const autoGraded = studyMode === "dictation" || studyMode === "listening";
  const nextLabel = queueIndex + 1 >= queue.length ? "查看本轮小结" : "下一题";
  let body = "";

  if (studyMode === "flashcard" || studyMode === "browse") {
    body = `
      <div class="flashcard">
        <div class="pill">${esc(current.level)} · ${stepLabel}</div>
        <div class="hero-jp">${esc(current.word)}</div>
        <div class="row">
          <button class="btn primary" id="studyPlayBtn" type="button">▶ 发音</button>
          <button class="btn" id="studySlowBtn" type="button">🐢 慢速</button>
          ${studyMode === "flashcard" ? `<button class="btn" id="flipCardBtn" type="button">${revealBack ? "隐藏释义" : "显示释义与例句"}</button>` : ""}
        </div>
        ${(studyMode === "browse" || revealBack) ? `
          <div style="margin-top:10px;max-width:640px">
            <div class="hero-reading">${esc(current.reading)}</div>
            ${prefs.showRomaji && current.romaji ? `<div class="hero-romaji">${esc(current.romaji)}</div>` : ""}
            <div style="margin-top:6px"><b>${esc((current.zh || []).join("；") || "待补充")}</b></div>
            ${current.examples[0] ? `<div class="example-box" style="margin-top:10px"><div class="example-ja">${renderRuby(current.examples[0].furigana)}</div><div class="example-zh">${esc(current.examples[0].zh || "")}</div></div>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  } else if (studyMode === "dictation") {
    body = `
      <div>
        <div class="pill">${esc(current.level)} · 默写测试 · ${stepLabel}</div>
        <h3 style="margin:12px 0 6px">中文释义：${esc((current.zh || []).join("；") || "待补充")}</h3>
        ${answeredResult ? `
          <div class="notice ${answeredResult.ok ? "info" : "warn"}" style="margin:10px 0">${esc(answeredResult.text)}</div>
          <div class="row"><button class="btn primary" id="nextQuestionBtn" type="button">${nextLabel}</button></div>
        ` : `
          <form id="dictationForm" class="row">
            <input id="dictationInput" placeholder="输入日语单词或假名…" autocomplete="off" style="flex:1;padding:10px">
            <button class="btn primary" type="submit">提交核对</button>
          </form>
          <p class="muted">提交后立即记录本次复习；确认答案后再点“下一题”，避免误触跳过。</p>
        `}
      </div>
    `;
  } else if (studyMode === "listening") {
    body = `
      <div>
        <div class="pill">${esc(current.level)} · 听音辨词 · ${stepLabel}</div>
        <div class="row" style="margin:12px 0">
          <button class="btn primary" id="studyPlayBtn" type="button">▶ 播放日语发音</button>
          <button class="btn" id="studySlowBtn" type="button">🐢 慢速播放</button>
        </div>
        <div class="options-grid">
          ${(listeningOptions || []).map((opt) => {
            let cls = "";
            if (answeredResult) {
              if (opt.id === current.id) cls = "correct";
              else if (answeredResult.selectedId === opt.id) cls = "wrong";
            }
            return `
              <button class="card option-btn ${cls}" data-listen-pick="${esc(opt.id)}" type="button" ${answeredResult ? "disabled" : ""}>
                <div class="jp-word">${esc(opt.word)}</div>
                <div class="muted">${esc(opt.reading)} · ${esc((opt.zh || []).join("；"))}</div>
              </button>
            `;
          }).join("")}
        </div>
        ${answeredResult ? `
          <div class="notice ${answeredResult.ok ? "info" : "warn"}" style="margin-top:12px">${esc(answeredResult.text)}</div>
          <div class="row" style="margin-top:10px"><button class="btn primary" id="nextQuestionBtn" type="button">${nextLabel}</button></div>
        ` : ""}
      </div>
    `;
  } else if (studyMode === "example") {
    const ex = current.examples[0];
    body = `
      <div>
        <div class="pill">${esc(current.level)} · 例句理解 · ${stepLabel}</div>
        <div class="hero-jp">${esc(current.word)}</div>
        ${ex ? `
          <div class="example-box" style="margin-top:12px">
            <div class="example-ja">${renderRuby(ex.furigana)}</div>
            <div class="example-zh">${revealBack ? esc(ex.zh || "中文翻译待补充") : "点击“显示中文翻译”核对语境"}</div>
          </div>
          <div class="row">
            <button class="btn primary" id="studyPlayExBtn" type="button">▶ 播放例句</button>
            <button class="btn" id="flipCardBtn" type="button">${revealBack ? "隐藏翻译" : "显示中文翻译"}</button>
          </div>
        ` : `<p class="muted">该词条暂无例句，可直接评分进入下一个词条。</p>`}
      </div>
    `;
  } else if (studyMode === "mistakes") {
    const p = state.progressMap[current.id] || {};
    body = `
      <div class="flashcard">
        <div class="pill due">错词复习 · 错误 ${p.lapses || 0} 次 · ${stepLabel}</div>
        <div class="hero-jp">${esc(current.word)}</div>
        <div class="hero-reading">${esc(current.reading)}</div>
        <div>${esc((current.zh || []).join("；") || "待补充")}</div>
        <button class="btn primary" id="studyPlayBtn" type="button">▶ 发音</button>
      </div>
    `;
  }

  return `${header}
    <div class="card">
      ${body}
      ${!autoGraded ? `
        <div class="section">
          <h3>间隔重复评分（SM-2）</h3>
          <div class="row">
            <button class="btn danger" data-rate-q="0" type="button">忘记 / 重学</button>
            <button class="btn" data-rate-q="1" type="button">模糊</button>
            <button class="btn primary" data-rate-q="2" type="button">顺利</button>
            <button class="btn" data-rate-q="3" type="button">轻松</button>
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

export function renderManage(state) {
  const clsCounts = {};
  state.words.forEach((w) => { clsCounts[w.meta.cls] = (clsCounts[w.meta.cls] || 0) + 1; });
  const reviewCount = state.words.filter((w) => w.meta.review).length;
  return `
    <div class="card" style="margin-bottom:14px">
      <h3>词库概览</h3>
      <p class="muted">当前 ${state.words.length} 条词条；A ${clsCounts.A || 0} · B ${clsCounts.B || 0} · C ${clsCounts.C || 0} · 一般 ${clsCounts["一般"] || 0} · D 扩展 ${clsCounts.D || 0}；待核实 ${reviewCount}。考试/生活重要度为规则初筛，不是官方统计；中文释义与例句翻译中的机器初稿已标注“待校对”。</p>
      <details>
        <summary class="muted" style="cursor:pointer">查看词库方法与来源说明</summary>
        <p class="muted">基础词条来自 OpenJLPT（CC BY-SA 4.0）；中文释义来自 zh-ja-dict（含 LLM 生成，待校对）、人工校对与机器翻译初稿；例句来自 Tatoeba 与机器翻译初稿；声调来自 Kanjium。完整方法与审计文件见仓库 data/README.md、data/audit/。</p>
      </details>
    </div>
    <div class="grid-2">
      <div class="card">
        <h3>JSON 词库导入 / 导出</h3>
        <p class="muted">支持批量导入符合 Schema 的日语词库数组，导入前会自动校验并写入本地备份。</p>
        <div class="row" style="margin-bottom:10px">
          <button class="btn primary" id="exportJsonBtn" type="button">导出当前词库 JSON</button>
          <button class="btn" id="backupNowBtn" type="button">创建本地备份</button>
          <button class="btn danger" id="restoreDeletedBtn" type="button">恢复已删除内置词条</button>
        </div>
        <textarea id="importJsonArea" class="json-box" placeholder='[{"id":"custom-1","word":"勉強","reading":"べんきょう","level":"N5","zh":["学习"],"examples":[]}]'></textarea>
        <div class="row" style="margin-top:8px">
          <button class="btn primary" id="importJsonBtn" type="button">批量导入 / 合并词条</button>
        </div>
        <div id="manageMsg" class="muted" style="margin-top:8px">${esc(state.manageMsg || "")}</div>
      </div>
      <div class="card">
        <h3>本地备份快照（最近 10 条）</h3>
        ${state.backups.length ? state.backups.map((b, i) => `
          <div class="example-box">
            <div><b>${new Date(b.createdAt).toLocaleString()}</b></div>
            <div class="muted">词条数：${b.payload?.wordsCount ?? "—"} · 进度键：${b.payload?.progressCount ?? "—"}</div>
            <div class="row" style="margin-top:6px">
              <button class="btn" data-restore-backup="${i}" type="button">恢复此备份</button>
            </div>
          </div>
        `).join("") : `<p class="muted">暂无备份记录。点击“创建本地备份”保存当前学习进度与自定义词条。</p>`}
      </div>
    </div>
  `;
}
