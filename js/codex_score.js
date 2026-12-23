// 수식 도감(36종 + 자유 발견) · 마일스톤 영구 보상(10/20/30종) · 점수 시스템 · localStorage 최고 점수 기록
window.CodexScore = (function () {
  const STORAGE_KEY = "formula_core_defense_v11_records";
  const MAX_TOP_RUNS = 5;

  // 기본 재료 {x, y, 2, 3, -1} + 덧셈/곱셈/분배법칙으로 100% 제작 가능한 36종 추천 수식 도감
  // (26개 업그레이드 트리 요구 식 전체 포함 + 중1 심화 10종)
  const CATALOG = [
    // 1. 기초 단항식 · 곱셈 생략 (9)
    { formula: "2x", cat: "기초 단항식", hint: "x + x 또는 2 × x" },
    { formula: "3x", cat: "기초 단항식", hint: "3 × x" },
    { formula: "2y", cat: "기초 단항식", hint: "y + y 또는 2 × y" },
    { formula: "3y", cat: "기초 단항식", hint: "3 × y" },
    { formula: "-x", cat: "기초 단항식", hint: "-1 × x (1 생략)" },
    { formula: "-y", cat: "기초 단항식", hint: "-1 × y (1 생략)" },
    { formula: "xy", cat: "기초 단항식", hint: "x × y" },
    { formula: "x²", cat: "기초 단항식", hint: "x × x" },
    { formula: "2x²", cat: "기초 단항식", hint: "2 × x²" },

    // 2. 기초 일차식 · 덧셈 (9)
    { formula: "x + y", cat: "일차식 · 덧셈", hint: "서로 다른 문자 덧셈" },
    { formula: "x + 2", cat: "일차식 · 덧셈", hint: "문자와 상수 덧셈" },
    { formula: "x + 3", cat: "일차식 · 덧셈", hint: "문자와 상수 덧셈" },
    { formula: "y + 3", cat: "일차식 · 덧셈", hint: "문자와 상수 덧셈" },
    { formula: "2x + y", cat: "일차식 · 덧셈", hint: "2x + y" },
    { formula: "2x + 3", cat: "일차식 · 덧셈", hint: "2x + 3" },
    { formula: "x - 1", cat: "일차식 · 덧셈", hint: "x + (-1)" },
    { formula: "2x - y", cat: "일차식 · 덧셈", hint: "2x + (-y)" },
    { formula: "-x + 2", cat: "일차식 · 덧셈", hint: "(-x) + 2" },

    // 3. 음수 · 분배법칙 활용 (9)
    { formula: "2x - 2", cat: "음수 · 분배법칙", hint: "2 × (x - 1)" },
    { formula: "2x + 2y", cat: "음수 · 분배법칙", hint: "2 × (x + y)" },
    { formula: "3x - 2", cat: "음수 · 분배법칙", hint: "3x + (-2)" },
    { formula: "-y + 3", cat: "음수 · 분배법칙", hint: "(-y) + 3" },
    { formula: "-2x + 3", cat: "음수 · 분배법칙", hint: "(-2x) + 3" },
    { formula: "4x + 6", cat: "음수 · 분배법칙", hint: "2 × (2x + 3)" },
    { formula: "3x + 2y", cat: "음수 · 분배법칙", hint: "3x + 2y" },
    { formula: "-2x - 6", cat: "음수 · 분배법칙", hint: "(-2) × (x + 3)" },
    { formula: "-3x - 3", cat: "음수 · 분배법칙", hint: "(-3) × (x + 1) 또는 -1 × (3x + 3)" },

    // 4. 심화 거듭제곱 · 고차 · 복합 (9)
    { formula: "-x²", cat: "심화 · 거듭제곱", hint: "(-1) × x² 또는 x × (-x)" },
    { formula: "x²y", cat: "심화 · 거듭제곱", hint: "x² × y" },
    { formula: "x² + 2x", cat: "심화 · 거듭제곱", hint: "x² + 2x" },
    { formula: "y²", cat: "심화 · 거듭제곱", hint: "y × y" },
    { formula: "x³", cat: "심화 · 거듭제곱", hint: "x² × x" },
    { formula: "3x²", cat: "심화 · 거듭제곱", hint: "3 × x²" },
    { formula: "2xy", cat: "심화 · 거듭제곱", hint: "2 × xy" },
    { formula: "-xy", cat: "심화 · 거듭제곱", hint: "(-1) × xy" },
    { formula: "2x² + 3", cat: "심화 · 거듭제곱", hint: "2x² + 3" },
  ];

  const CATALOG_MAP = {};
  CATALOG.forEach((entry) => {
    CATALOG_MAP[window.MathEngine.normalizeFormula(entry.formula)] = entry;
  });

  const MILESTONES = [
    {
      count: 10,
      id: "ms_shield",
      title: "10종 달성 · 슈트 실드 강화",
      desc: "전투 슈트 최대 실드 +20 영구 증가 (+500점)",
      bonusScore: 500,
    },
    {
      count: 20,
      id: "ms_crit",
      title: "20종 달성 · 자동 무기 치명타",
      desc: "레이저·광선검·포탑 25% 확률 1.5배 치명타 (+1,000점)",
      bonusScore: 1000,
    },
    {
      count: 30,
      id: "ms_regen",
      title: "30종 달성 · 제트팩 연료 자연 회복",
      desc: "분사하지 않을 때 공중에서도 연료 서서히 회복 (+2,000점)",
      bonusScore: 2000,
    },
  ];

  let activeTab = "codex"; // "codex" | "records"
  let recordsCache = loadRecords();

  function defaultRecords() {
    return {
      bestScore: 0,
      bestWave: 0,
      bestCodex: 0,
      topRuns: [],
    };
  }

  function loadRecords() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultRecords();
      const parsed = JSON.parse(raw);
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestWave: Number(parsed.bestWave) || 0,
        bestCodex: Number(parsed.bestCodex) || 0,
        topRuns: Array.isArray(parsed.topRuns) ? parsed.topRuns.slice(0, MAX_TOP_RUNS) : [],
      };
    } catch (_err) {
      return defaultRecords();
    }
  }

  function saveRecords() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recordsCache));
    } catch (_err) {
      // 사생활 보호 모드 등 localStorage 접근 제한 환경에서도 오류 없이 계속 실행
    }
  }

  function getRecords() {
    return recordsCache;
  }

  function resetRecords() {
    recordsCache = defaultRecords();
    saveRecords();
  }

  function calcFormulaDiscoveryScore(formula) {
    if (formula === "0") return 150;
    let pts = 250;
    const trimmed = formula.trim();
    const hasMultiTerm = trimmed.includes(" + ") || trimmed.slice(1).includes(" - ");
    const hasNeg = trimmed.includes("-");
    const hasPower = /[²³⁴⁵⁶⁷⁸⁹]/.test(trimmed);
    if (hasMultiTerm) pts += 50;
    if (hasNeg) pts += 50;
    if (hasPower) pts += 100;
    return pts;
  }

  function addScore(gameState, category, points) {
    const val = Math.max(0, Math.round(points));
    if (val <= 0) return false;
    gameState.score += val;
    if (gameState.scoreBreakdown && Object.prototype.hasOwnProperty.call(gameState.scoreBreakdown, category)) {
      gameState.scoreBreakdown[category] += val;
    }

    let isNewBest = false;
    if (gameState.score > recordsCache.bestScore) {
      recordsCache.bestScore = gameState.score;
      isNewBest = true;
      saveRecords();
    }
    syncScoreHud(gameState);
    return isNewBest;
  }

  function recordRunResult(gameState, clearedBoss) {
    const codexCount = gameState.discoveredFormulas.length;
    const unlocks = window.UpgradeTree.getUnlockedCount();
    const now = new Date();
    const dateStr = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    if (gameState.score > recordsCache.bestScore) recordsCache.bestScore = gameState.score;
    if (gameState.wave > recordsCache.bestWave) recordsCache.bestWave = gameState.wave;
    if (codexCount > recordsCache.bestCodex) recordsCache.bestCodex = codexCount;

    const entry = {
      runId: gameState.runId,
      score: gameState.score,
      wave: gameState.wave,
      infiniteMode: Boolean(gameState.infiniteMode),
      unlocks,
      codexCount,
      relicCount: (gameState.relics || []).length,
      timeSec: Math.floor(gameState.elapsedPlaySec),
      clearedBoss: Boolean(clearedBoss || gameState.infiniteMode),
      dateStr,
    };

    const existingIdx = recordsCache.topRuns.findIndex((r) => r.runId === gameState.runId);
    if (existingIdx !== -1) {
      if (entry.score >= recordsCache.topRuns[existingIdx].score) {
        recordsCache.topRuns[existingIdx] = entry;
      }
    } else {
      recordsCache.topRuns.push(entry);
    }

    recordsCache.topRuns.sort((a, b) => b.score - a.score || b.wave - a.wave);
    recordsCache.topRuns = recordsCache.topRuns.slice(0, MAX_TOP_RUNS);
    saveRecords();
    syncScoreHud(gameState);
  }

  // 식 제작 완료 시 호출: 최초 발견일 때만 도감 등록 + 신규 점수 + 마일스톤 체크
  // (제작 -> 분해 -> 재제작 반복 점수 어뷰징 완벽 차단!)
  function onFormulaCrafted(formula, gameState, onMilestoneUnlocked) {
    const norm = window.MathEngine.normalizeFormula(formula);
    if (!norm) return { isNew: false, points: 0, unlockedMilestones: [] };

    const already = gameState.discoveredNormSet[norm];
    if (already) {
      return { isNew: false, points: 0, unlockedMilestones: [] };
    }

    gameState.discoveredNormSet[norm] = true;
    const catEntry = CATALOG_MAP[norm];
    const canonicalDisplay = catEntry ? catEntry.formula : formula;
    gameState.discoveredFormulas.push({
      norm,
      formula: canonicalDisplay,
      inCatalog: Boolean(catEntry),
    });

    if (gameState.discoveredFormulas.length > recordsCache.bestCodex) {
      recordsCache.bestCodex = gameState.discoveredFormulas.length;
      saveRecords();
    }

    const pts = calcFormulaDiscoveryScore(canonicalDisplay);
    addScore(gameState, "math", pts);

    const unlockedMilestones = [];
    const totalFound = gameState.discoveredFormulas.length;
    MILESTONES.forEach((ms) => {
      if (totalFound >= ms.count && !gameState.codexMilestones[ms.id]) {
        gameState.codexMilestones[ms.id] = true;
        addScore(gameState, "math", ms.bonusScore);
        unlockedMilestones.push(ms);
        if (onMilestoneUnlocked) onMilestoneUnlocked(ms);
      }
    });

    syncScoreHud(gameState);
    return { isNew: true, points: pts, unlockedMilestones };
  }

  function getCatalogFoundCount(gameState) {
    let cnt = 0;
    CATALOG.forEach((c) => {
      if (gameState.discoveredNormSet[window.MathEngine.normalizeFormula(c.formula)]) cnt += 1;
    });
    return cnt;
  }

  function syncScoreHud(gameState) {
    const scEl = document.getElementById("scoreVal");
    const bestEl = document.getElementById("bestScoreVal");
    const codexBtn = document.getElementById("btnOpenCodex");
    if (scEl) scEl.textContent = gameState.score.toLocaleString();
    if (bestEl) bestEl.textContent = Math.max(recordsCache.bestScore, gameState.score).toLocaleString();
    if (codexBtn) {
      const totalFound = gameState.discoveredFormulas.length;
      codexBtn.textContent = `📖 도감 ${totalFound}/${CATALOG.length}`;
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function renderModal(gameState) {
    const modal = document.getElementById("codexModal");
    if (!modal || modal.classList.contains("hidden")) return;

    const tabCodexBtn = document.getElementById("tabBtnCodex");
    const tabRecBtn = document.getElementById("tabBtnRecords");
    const panelCodex = document.getElementById("codexTabPanel");
    const panelRec = document.getElementById("recordsTabPanel");

    tabCodexBtn.classList.toggle("active", activeTab === "codex");
    tabRecBtn.classList.toggle("active", activeTab === "records");
    panelCodex.classList.toggle("hidden", activeTab !== "codex");
    panelRec.classList.toggle("hidden", activeTab !== "records");

    const totalFound = gameState.discoveredFormulas.length;
    const catFound = getCatalogFoundCount(gameState);
    const pct = Math.round((catFound / CATALOG.length) * 100);

    document.getElementById("codexSummaryText").textContent =
      `총 발견 ${totalFound}종 · 추천 도감 ${catFound}/${CATALOG.length} (${pct}%)`;

    // 마일스톤 카드 렌더링
    const msWrap = document.getElementById("codexMilestones");
    msWrap.innerHTML = "";
    MILESTONES.forEach((ms) => {
      const done = Boolean(gameState.codexMilestones[ms.id]);
      const card = document.createElement("div");
      card.className = `ms-card ${done ? "done" : ""}`;
      card.innerHTML = `
        <div class="ms-head">
          <strong>${ms.title}</strong>
          <span class="ms-badge">${done ? "✓ 활성화" : `${Math.min(totalFound, ms.count)}/${ms.count}`}</span>
        </div>
        <p>${ms.desc}</p>
      `;
      msWrap.appendChild(card);
    });

    // 카테고리별 36종 도감 슬롯 렌더링
    const gridWrap = document.getElementById("codexCatalogWrap");
    gridWrap.innerHTML = "";
    const categories = ["기초 단항식", "일차식 · 덧셈", "음수 · 분배법칙", "심화 · 거듭제곱"];
    categories.forEach((catName) => {
      const sec = document.createElement("div");
      sec.className = "codex-cat-section";
      const items = CATALOG.filter((c) => c.cat === catName);
      const foundInCat = items.filter((c) => gameState.discoveredNormSet[window.MathEngine.normalizeFormula(c.formula)]).length;

      const heading = document.createElement("div");
      heading.className = "codex-cat-title";
      heading.innerHTML = `<span>${catName}</span><span>${foundInCat}/${items.length}</span>`;
      sec.appendChild(heading);

      const grid = document.createElement("div");
      grid.className = "codex-grid";
      items.forEach((c) => {
        const norm = window.MathEngine.normalizeFormula(c.formula);
        const found = Boolean(gameState.discoveredNormSet[norm]);
        const cell = document.createElement("div");
        cell.className = `codex-cell ${found ? "found" : "unknown"}`;
        cell.title = found ? `발견 완료: ${c.formula}` : `힌트: ${c.hint}`;
        cell.innerHTML = found
          ? `<span class="codex-formula">${c.formula}</span><span class="codex-hint-sm">✓ 발견</span>`
          : `<span class="codex-formula">???</span><span class="codex-hint-sm">${c.hint}</span>`;
        grid.appendChild(cell);
      });
      sec.appendChild(grid);
      gridWrap.appendChild(sec);
    });

    // 36종 외 자유 발견 식
    const extras = gameState.discoveredFormulas.filter((d) => !d.inCatalog);
    if (extras.length > 0) {
      const extraSec = document.createElement("div");
      extraSec.className = "codex-cat-section";
      extraSec.innerHTML = `<div class="codex-cat-title"><span>✨ 자유 발견 식 (도감 외 추가 식)</span><span>${extras.length}종</span></div>`;
      const extraGrid = document.createElement("div");
      extraGrid.className = "codex-grid";
      extras.forEach((ex) => {
        const cell = document.createElement("div");
        cell.className = "codex-cell found extra";
        cell.innerHTML = `<span class="codex-formula">${ex.formula}</span><span class="codex-hint-sm">자유 조합</span>`;
        extraGrid.appendChild(cell);
      });
      extraSec.appendChild(extraGrid);
      gridWrap.appendChild(extraSec);
    }

    // 탭 2: 점수 상세 & TOP 5 기록 렌더링
    const bd = gameState.scoreBreakdown;
    document.getElementById("recCurTotal").textContent = `${gameState.score.toLocaleString()}점`;
    document.getElementById("recCurMath").textContent = `${bd.math.toLocaleString()}점`;
    document.getElementById("recCurMine").textContent = `${bd.mine.toLocaleString()}점`;
    document.getElementById("recCurCombat").textContent = `${bd.combat.toLocaleString()}점`;
    document.getElementById("recCurBonus").textContent = `${bd.bonus.toLocaleString()}점`;

    document.getElementById("recBestScore").textContent = `${Math.max(recordsCache.bestScore, gameState.score).toLocaleString()}점`;
    document.getElementById("recBestWave").textContent = `웨이브 ${Math.max(recordsCache.bestWave, gameState.wave)}`;
    document.getElementById("recBestCodex").textContent = `${Math.max(recordsCache.bestCodex, totalFound)}종`;

    const listEl = document.getElementById("topRunsList");
    listEl.innerHTML = "";
    if (recordsCache.topRuns.length === 0) {
      listEl.innerHTML = `<div class="empty-record">아직 완료된 게임 기록이 없습니다. 보스를 격파하거나 게임이 끝나면 점수가 자동 저장됩니다!</div>`;
    } else {
      recordsCache.topRuns.forEach((r, idx) => {
        const row = document.createElement("div");
        row.className = `top-run-row ${idx === 0 ? "rank-1" : ""}`;
        const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}위`;
        const waveLabel = r.infiniteMode ? `무한 W${r.wave}` : `W${r.wave}`;
        row.innerHTML = `
          <span class="run-rank">${medal}</span>
          <strong class="run-score">${r.score.toLocaleString()}점</strong>
          <span class="run-meta">${waveLabel}${r.clearedBoss ? " 👑" : ""} · 노드 ${r.unlocks}/26 · 도감 ${r.codexCount}종${r.relicCount ? ` · 유물 ${r.relicCount}` : ""} · ${formatTime(r.timeSec)}</span>
          <span class="run-date">${r.dateStr || ""}</span>
        `;
        listEl.appendChild(row);
      });
    }
  }

  function initModal(getGameState) {
    const modal = document.getElementById("codexModal");
    const btnOpen = document.getElementById("btnOpenCodex");
    const btnClose = document.getElementById("btnCloseCodex");
    const tabCodex = document.getElementById("tabBtnCodex");
    const tabRec = document.getElementById("tabBtnRecords");
    const btnResetRec = document.getElementById("btnResetRecords");

    if (btnOpen) {
      btnOpen.addEventListener("click", () => {
        const gs = getGameState();
        if (gs.phase === "MINE" || gs.phase === "COMBAT") return;
        modal.classList.remove("hidden");
        renderModal(gs);
      });
    }
    if (btnClose) {
      btnClose.addEventListener("click", () => modal.classList.add("hidden"));
    }
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.classList.add("hidden");
      });
    }
    if (tabCodex) {
      tabCodex.addEventListener("click", () => {
        activeTab = "codex";
        renderModal(getGameState());
      });
    }
    if (tabRec) {
      tabRec.addEventListener("click", () => {
        activeTab = "records";
        renderModal(getGameState());
      });
    }
    if (btnResetRec) {
      btnResetRec.addEventListener("click", () => {
        if (window.confirm("이 기기에 저장된 최고 점수 기록(TOP 5)을 모두 초기화할까요?")) {
          resetRecords();
          syncScoreHud(getGameState());
          renderModal(getGameState());
          window.GameMain.showToast("🗑️ 저장된 최고 점수 기록을 초기화했습니다.");
        }
      });
    }
    const btnResetRun = document.getElementById("btnResetRun");
    if (btnResetRun) {
      btnResetRun.addEventListener("click", () => {
        if (window.confirm("현재 자동 저장된 진행 상황을 지우고 처음(웨이브 1)부터 다시 시작할까요?")) {
          modal.classList.add("hidden");
          if (window.GameMain && window.GameMain.restartEntireGame) {
            window.GameMain.restartEntireGame(false);
          }
        }
      });
    }
  }

  return {
    CATALOG,
    MILESTONES,
    addScore,
    onFormulaCrafted,
    recordRunResult,
    syncScoreHud,
    getRecords,
    resetRecords,
    initModal,
    renderModal,
  };
})();
