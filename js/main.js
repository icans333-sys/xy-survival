// 구형 태블릿 WebView / 브라우저 호환용 Canvas roundRect 폴리필
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    const rawR = Array.isArray(radii) ? (Number(radii[0]) || 0) : (typeof radii === "number" ? radii : 0);
    const r = Math.min(rawR, Math.abs(w) / 2, Math.abs(h) / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}

// 전체 게임 상태 및 씬 전환 (v17: 왼쪽 하단 캐릭터 초상화(관제 AI 파이 SVG 4표정) 클래식 게임 대화창 튜토리얼 & 스토리, 근접 적 강화, 방패형 돌진병, 광선검 넉백/차단, 웨이브 6 보스전 & 무한 모드, 탐광자 어둠 채굴, 연속 파괴 시간, 연료 축소, 채굴↔방어 강제 1:1 사이클, 패배 시 리셋)
window.GameMain = (function () {
  function createInitialState() {
    return {
      phase: "BASE",
      runId: `${Date.now()}_${Math.floor(Math.random() * 100000)}`,
      wave: 1,
      bossWaveTarget: 6,
      infiniteMode: false,
      elapsedPlaySec: 0,
      tutorialDone: false,
      tutorialStep: "STORY_INTRO",
      tutorialMineDug: 0,
      tutorialUsedJetpack: false,
      boss6IntroShown: false,
      mineLocked: false, // 채굴 1회 종료 시 true -> 방어선 클리어 시 false
      coreHp: 120,
      maxCoreHp: 120,
      suitShield: 60,
      maxSuitShield: 60,
      totalCrafted: 0,
      totalBlocksMined: 0,
      score: 0,
      scoreBreakdown: { math: 0, mine: 0, combat: 0, bonus: 0 },
      discoveredFormulas: [],
      discoveredNormSet: {},
      codexMilestones: {},
      relics: [],
      relicLevels: {},
      currentMutationId: null,
      lastMutationId: null,
      materials: {
        x: 3,
        y: 1,
        2: 1,
        3: 1,
        "-1": 1,
      },
      ownedFormulas: [],
      stats: {
        jetpackUnlocked: false,
        mineDuration: 40, // 연장 노드 I(+15s), II(+20s) -> 최대 75s
        mineDps: 1.0, // 초기 1.0 DPS (흙 ~0.8초, 광석 ~1.6초, -1 ~2.15초, 보물 ~2.7초)
        maxFuel: 25, // 초기 연속 분사 약 0.56초 (중력 1100, 발판 착지 충전)
        fuelChargeMult: 1.0,
        hasJetpackBoost: false,
        detectorTier: 0, // 0: 인접 1칸만, 1: 5칸, 2: 8칸, 3: 보물·음수 11칸
        hasNegMagnet: false,
        laserDamage: 12,
        laserInterval: 0.50,
        laserRange: 440,
        laserPierce: false,
        dualLaser: false,
        hasLightsaber: false,
        wideSaber: false,
        turretTier: 0, // 0: 없음, 1: 단일, 2: 쌍열 + 웨이브 종료 시 자동 수리
        hasCombatThruster: false,
        critUnlocked: false,
        passiveFuelRegen: false,
      },
    };
  }

  let gameState = createInitialState();

  const SAVE_STORAGE_KEY = "formula_core_defense_v24_autosave";

  function clearSavedProgress() {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch (_err) {}
  }

  function saveProgress() {
    if (!gameState) return;
    if (gameState.phase === "GAMEOVER") return;
    try {
      const matsCopy = { ...gameState.materials };
      const formulasCopy = (gameState.ownedFormulas || []).map((e) => ({
        formula: e.formula,
        ingredients: Array.isArray(e.ingredients) ? [...e.ingredients] : [],
      }));

      // 제작 화면 슬롯에 올려둔 재료/식이 새로고침 시 증발하지 않도록 스냅샷에 합산 저장
      if (gameState.phase === "CRAFT" && window.CraftUI && window.CraftUI.getSlotItemsSnapshot) {
        const slotItems = window.CraftUI.getSlotItemsSnapshot();
        slotItems.forEach((it) => {
          if (it.kind === "mat") {
            matsCopy[it.value] = (matsCopy[it.value] || 0) + 1;
          } else if (it.kind === "formula") {
            formulasCopy.push({
              formula: it.value,
              ingredients: Array.isArray(it.ingredients) ? [...it.ingredients] : [],
            });
          }
        });
      }

      const safePhase = (gameState.phase === "CRAFT" || gameState.phase === "TREE") ? gameState.phase : "BASE";
      const payload = {
        version: 24,
        savedAt: Date.now(),
        resumePhase: safePhase,
        unlockedNodeIds: window.UpgradeTree ? window.UpgradeTree.NODES.filter((n) => n.unlocked).map((n) => n.id) : [],
        state: {
          runId: gameState.runId,
          wave: gameState.wave,
          bossWaveTarget: gameState.bossWaveTarget,
          infiniteMode: gameState.infiniteMode,
          elapsedPlaySec: gameState.elapsedPlaySec,
          tutorialDone: gameState.tutorialDone,
          tutorialStep: gameState.tutorialStep,
          tutorialMineDug: gameState.tutorialMineDug,
          tutorialUsedJetpack: gameState.tutorialUsedJetpack,
          boss6IntroShown: gameState.boss6IntroShown,
          mineLocked: gameState.mineLocked,
          coreHp: gameState.coreHp,
          maxCoreHp: gameState.maxCoreHp,
          suitShield: gameState.suitShield,
          maxSuitShield: gameState.maxSuitShield,
          totalCrafted: gameState.totalCrafted,
          totalBlocksMined: gameState.totalBlocksMined,
          score: gameState.score,
          scoreBreakdown: { ...gameState.scoreBreakdown },
          discoveredFormulas: (gameState.discoveredFormulas || []).map((d) => ({ ...d })),
          discoveredNormSet: { ...gameState.discoveredNormSet },
          codexMilestones: { ...gameState.codexMilestones },
          relics: [...(gameState.relics || [])],
          relicLevels: { ...(gameState.relicLevels || {}) },
          currentMutationId: gameState.currentMutationId,
          lastMutationId: gameState.lastMutationId,
          materials: matsCopy,
          ownedFormulas: formulasCopy,
          stats: { ...gameState.stats },
        },
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch (_err) {
      // 사생활 보호 모드 등 저장소 제한 환경에서도 정상 작동
    }
  }

  function loadSavedProgress() {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.state || typeof parsed.state !== "object") return null;

      const base = createInitialState();
      const s = parsed.state;
      gameState = {
        ...base,
        ...s,
        phase: "BASE",
        scoreBreakdown: { ...base.scoreBreakdown, ...(s.scoreBreakdown || {}) },
        materials: { ...base.materials, ...(s.materials || {}) },
        stats: { ...base.stats, ...(s.stats || {}) },
        discoveredNormSet: { ...(s.discoveredNormSet || {}) },
        codexMilestones: { ...(s.codexMilestones || {}) },
        relicLevels: { ...(s.relicLevels || {}) },
        discoveredFormulas: Array.isArray(s.discoveredFormulas) ? s.discoveredFormulas : [],
        ownedFormulas: Array.isArray(s.ownedFormulas) ? s.ownedFormulas : [],
        relics: Array.isArray(s.relics) ? s.relics : Object.keys(s.relicLevels || {}),
      };

      if (gameState.tutorialStep === "TUTORIAL_COMPLETE") {
        gameState.tutorialStep = "DONE";
        gameState.tutorialDone = true;
      }

      if (window.UpgradeTree && window.UpgradeTree.setUnlockedIds) {
        window.UpgradeTree.setUnlockedIds(parsed.unlockedNodeIds || []);
      }

      let resumePhase = parsed.resumePhase === "CRAFT" || parsed.resumePhase === "TREE" ? parsed.resumePhase : "BASE";
      if (
        gameState.tutorialStep === "CRAFT_ADD_2X" ||
        gameState.tutorialStep === "CRAFT_MUL_2X" ||
        gameState.tutorialStep === "SALVAGE_2X"
      ) {
        resumePhase = "CRAFT";
      }
      return { resumePhase };
    } catch (_err) {
      return null;
    }
  }



  const input = {
    jx: 0,
    jy: 0,
    jetpackHeld: false,
    jetpackJustPressed: false,
  };

  let resetInputHook = null;

  function resetInputs() {
    input.jx = 0;
    input.jy = 0;
    input.jetpackHeld = false;
    input.jetpackJustPressed = false;
    if (resetInputHook) resetInputHook();
  }

  let toastTimer = null;
  let lastTime = performance.now();

  function showToast(msg) {
    const el = document.getElementById("toastMsg");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2700);
  }

  function syncCoreHp() {
    const pct = Math.max(0, Math.min(100, (gameState.coreHp / gameState.maxCoreHp) * 100));
    const bar = document.getElementById("coreHpBar");
    bar.style.width = `${pct}%`;
    bar.classList.toggle("low-hp", pct <= 50);
    document.getElementById("coreHpText").textContent = `${gameState.coreHp}/${gameState.maxCoreHp}`;
    const repBtn = document.getElementById("btnRepairBase");
    if (repBtn) {
      repBtn.classList.toggle("urgent-repair", pct <= 50 && gameState.coreHp > 0);
      repBtn.textContent = pct <= 50 ? "🚨 기지 긴급 수리 (x + y)" : "🔧 기지 수리 (x + y)";
    }
  }

  function syncSuitShield() {
    const pct = Math.max(0, Math.min(100, (gameState.suitShield / gameState.maxSuitShield) * 100));
    document.getElementById("suitShieldBar").style.width = `${pct}%`;
    document.getElementById("suitShieldText").textContent = `${gameState.suitShield}/${gameState.maxSuitShield}`;
  }

  function isBossWave(w) {
    if (w === gameState.bossWaveTarget) return true;
    return w > gameState.bossWaveTarget && (w - gameState.bossWaveTarget) % 5 === 0;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function syncWaveBadge() {
    const el = document.getElementById("waveBadge");
    if (!el) return;
    el.classList.remove("boss-wave", "infinite-wave");
    const boss = isBossWave(gameState.wave);
    if (gameState.infiniteMode) {
      el.textContent = boss ? `무한 W${gameState.wave} 보스` : `무한 W${gameState.wave}`;
      el.classList.add(boss ? "boss-wave" : "infinite-wave");
    } else if (boss) {
      el.textContent = `W${gameState.wave} 최종 보스!`;
      el.classList.add("boss-wave");
    } else {
      el.textContent = `웨이브 ${gameState.wave} / ${gameState.bossWaveTarget}`;
    }
  }

  function syncCycleBadge() {
    const el = document.getElementById("cycleBadge");
    if (!el) return;
    el.classList.remove("defense-required", "in-progress");
    if (gameState.phase === "MINE") {
      el.textContent = "⛏️ 채굴 진행 중";
      el.classList.add("in-progress");
    } else if (gameState.phase === "COMBAT") {
      el.textContent = "⚔️ 방어 진행 중";
      el.classList.add("in-progress");
    } else if (!gameState.stats.jetpackUnlocked) {
      el.textContent = "제트팩 해금 필요";
    } else if (gameState.mineLocked) {
      el.textContent = "⚔️ 방어 필요 (채굴 잠김)";
      el.classList.add("defense-required");
    } else {
      el.textContent = "⛏️ 채굴 가능";
    }
  }

  function refreshSidebar() {
    window.CraftUI.renderSidebarList(gameState);
  }

  function setPhase(newPhase) {
    const prevPhase = gameState.phase;
    if (prevPhase === "CRAFT" && newPhase !== "CRAFT") {
      // 제작 공간을 벗어날 때 슬롯에 남아 있는 재료/식을 자동으로 인벤토리에 반환
      window.CraftUI.returnAllSlotItems(gameState);
    }
    resetInputs();
    const codexModal = document.getElementById("codexModal");
    if (codexModal) codexModal.classList.add("hidden");

    gameState.phase = newPhase;
    const isBase = newPhase === "BASE";
    const isTree = newPhase === "TREE";
    const isCraft = newPhase === "CRAFT";
    const isMine = newPhase === "MINE";
    const isCombat = newPhase === "COMBAT";

    document.getElementById("viewBase").classList.toggle("active", isBase);
    document.getElementById("viewTree").classList.toggle("active", isTree);
    document.getElementById("viewCraft").classList.toggle("active", isCraft);
    document.getElementById("viewMine").classList.toggle("active", isMine);
    document.getElementById("viewCombat").classList.toggle("active", isCombat);

    document.getElementById("touchControls").classList.toggle("hidden", isTree || isCraft);
    document.getElementById("timerBox").classList.toggle("hidden", !isMine);
    document.getElementById("btnBackToBase").classList.toggle("hidden", !(isTree || isCraft));
    document.getElementById("shieldHudWrap").classList.toggle("hidden", !isCombat);
    const codexBtn = document.getElementById("btnOpenCodex");
    if (codexBtn) codexBtn.classList.toggle("hidden", isMine || isCombat);

    const btnInteract = document.getElementById("btnInteract");
    if (!isBase && btnInteract) btnInteract.classList.add("hidden");

    const badge = document.getElementById("phaseBadge");
    if (isBase) {
      badge.textContent = gameState.tutorialDone ? "기지 · 정비" : "기지 · 튜토리얼";
      resizeCanvases();
      syncCycleBadge();
      updateBanner();
    } else if (isTree) {
      badge.textContent = "업그레이드 트리";
      window.UpgradeTree.render();
      window.CraftUI.renderSidebarList(gameState);
    } else if (isCraft) {
      badge.textContent = "식 제작 공간";
      window.CraftUI.render(gameState);
    } else if (isMine) {
      badge.textContent = "지하 채굴 중";
      document.getElementById("timerLabel").textContent = "채굴 남은 시간";
      resizeCanvases();
      syncCycleBadge();
      window.MinePhase.start(gameState);
    } else if (isCombat) {
      badge.textContent = "방어선 전투";
      resizeCanvases();
      const canvas = document.getElementById("combatCanvas");
      syncCycleBadge();
      window.CombatPhase.start(gameState, canvas.width, canvas.height);
      if (gameState.wave === gameState.bossWaveTarget && !gameState.infiniteMode && !gameState.boss6IntroShown && window.StoryTutorial) {
        gameState.boss6IntroShown = true;
        window.StoryTutorial.showW6BossIntroModal(gameState, null);
      }
    }

    if (window.StoryTutorial) {
      window.StoryTutorial.onPhaseEntered(gameState, newPhase);
    }
    if (isBase || isTree || isCraft) {
      saveProgress();
    }
  }

  function triggerBaseStation(stationId) {
    if (window.StoryTutorial && !window.StoryTutorial.allowBaseStation(gameState, stationId)) return;
    if (stationId === "craft") {
      setPhase("CRAFT");
    } else if (stationId === "upgrade") {
      setPhase("TREE");
    } else if (stationId === "mine") {
      if (!gameState.stats.jetpackUnlocked) {
        showToast("🔒 먼저 중앙 [💎 업그레이드]에서 2x로 제트팩을 해금하세요!");
        return;
      }
      if (gameState.mineLocked) {
        showToast(`🔒 이미 채굴을 다녀왔습니다! ${isBossWave(gameState.wave) ? `👑 웨이브 ${gameState.wave} 보스전` : `[🛡️ 방어선] 웨이브 ${gameState.wave}`}을 클리어해야 다시 채굴할 수 있습니다.`);
        return;
      }
      setPhase("MINE");
    } else if (stationId === "combat") {
      if (!gameState.stats.jetpackUnlocked) {
        showToast("🔒 먼저 중앙 [💎 업그레이드]에서 2x로 제트팩을 해금하세요!");
        return;
      }
      setPhase("COMBAT");
    }
  }

  function onCodexMilestone(ms) {
    if (ms.id === "ms_shield") {
      gameState.maxSuitShield += 20;
      gameState.suitShield = gameState.maxSuitShield;
      syncSuitShield();
    } else if (ms.id === "ms_crit") {
      gameState.stats.critUnlocked = true;
    } else if (ms.id === "ms_regen") {
      gameState.stats.passiveFuelRegen = true;
    }
  }

  function getNodeScore(node) {
    if (node.branch === "center") return 300;
    const lbl = node.branchLabel || "";
    if (lbl.includes("III") || lbl.includes("궁극") || lbl.includes("특수") || lbl.includes("추진") || lbl.includes("근접 강화") || lbl.includes("시간 II") || lbl.includes("포탑 II")) {
      return 1200;
    }
    if (lbl.includes("II") || lbl.includes("조준") || lbl.includes("근접 무장") || lbl.includes("전술") || lbl.includes("충전") || lbl.includes("시간 I") || lbl.includes("포탑 I")) {
      return 750;
    }
    return 450;
  }

  function onNodeUnlocked(node) {
    const nodePts = getNodeScore(node);
    window.CodexScore.addScore(gameState, "math", nodePts);
    showToast(`🎉 [${node.title}] 업그레이드 완료! (+${nodePts}점)`);

    if (node.id === "jetpack_unlock") {
      gameState.stats.jetpackUnlocked = true;
      if (!window.StoryTutorial || !window.StoryTutorial.isActive(gameState)) {
        gameState.tutorialDone = true;
        updateBanner();
      } else {
        window.StoryTutorial.onNodeUnlocked(gameState, "jetpack_unlock");
      }
    } else if (node.id === "mine_detector_1") {
      gameState.stats.detectorTier = Math.max(gameState.stats.detectorTier, 1);
    } else if (node.id === "mine_detector_2") {
      gameState.stats.detectorTier = Math.max(gameState.stats.detectorTier, 2);
    } else if (node.id === "mine_chest_sensor") {
      gameState.stats.detectorTier = Math.max(gameState.stats.detectorTier, 3);
    } else if (node.id === "mine_time_1") {
      gameState.stats.mineDuration += 15;
      gameState.maxSuitShield += 10;
      gameState.suitShield = gameState.maxSuitShield;
      syncSuitShield();
    } else if (node.id === "mine_time_2") {
      gameState.stats.mineDuration += 20;
      gameState.maxSuitShield += 15;
      gameState.suitShield = gameState.maxSuitShield;
      syncSuitShield();
    } else if (node.id === "mine_dmg_1") {
      gameState.stats.mineDps += 0.35;
    } else if (node.id === "mine_dmg_2") {
      gameState.stats.mineDps += 0.50;
    } else if (node.id === "mine_dmg_3") {
      gameState.stats.mineDps += 0.90;
    } else if (node.id === "mine_fuel_1") {
      gameState.stats.maxFuel = Math.round(gameState.stats.maxFuel * 1.45);
    } else if (node.id === "mine_fuel_2") {
      gameState.stats.maxFuel = Math.round(gameState.stats.maxFuel * 1.55);
    } else if (node.id === "mine_charge_1") {
      gameState.stats.fuelChargeMult += 0.6;
    } else if (node.id === "mine_neg_magnet") {
      gameState.stats.hasNegMagnet = true;
    } else if (node.id === "mine_thrust_1") {
      gameState.stats.hasJetpackBoost = true;
    } else if (node.id === "laser_dmg_1") {
      gameState.stats.laserDamage += 6;
    } else if (node.id === "base_hp_1") {
      gameState.maxCoreHp += 45;
      gameState.coreHp = Math.min(gameState.maxCoreHp, gameState.coreHp + 45);
      syncCoreHp();
    } else if (node.id === "laser_spd_1") {
      gameState.stats.laserInterval = Math.max(0.2, +(gameState.stats.laserInterval * 0.72).toFixed(2));
    } else if (node.id === "lightsaber_unlock") {
      gameState.stats.hasLightsaber = true;
    } else if (node.id === "laser_range_1") {
      gameState.stats.laserRange += 130;
    } else if (node.id === "auto_turret_1") {
      gameState.stats.turretTier = Math.max(gameState.stats.turretTier, 1);
    } else if (node.id === "auto_turret_2") {
      gameState.stats.turretTier = Math.max(gameState.stats.turretTier, 2);
    } else if (node.id === "dual_laser") {
      gameState.stats.dualLaser = true;
    } else if (node.id === "combat_thruster") {
      gameState.stats.hasCombatThruster = true;
    } else if (node.id === "saber_wide") {
      gameState.stats.wideSaber = true;
    } else if (node.id === "laser_pierce") {
      gameState.stats.laserPierce = true;
    } else if (node.id === "base_fortress") {
      gameState.maxCoreHp += 80;
      gameState.coreHp = gameState.maxCoreHp;
      gameState.stats.laserDamage += 10;
      syncCoreHp();
    }

    syncCycleBadge();
    window.CraftUI.renderSidebarList(gameState);
    saveProgress();
  }

  function tryRepairBaseWithFormula(idx) {
    if (gameState.coreHp >= gameState.maxCoreHp) {
      showToast("기지 HP가 이미 최대치입니다.");
      return;
    }
    const entry = gameState.ownedFormulas[idx];
    if (!entry) return;
    if (window.MathEngine.normalizeFormula(entry.formula) !== window.MathEngine.normalizeFormula("x + y")) {
      showToast("🔧 기지 수리에는 [x + y] 식이 필요합니다!");
      return;
    }
    gameState.ownedFormulas.splice(idx, 1);
    gameState.coreHp = Math.min(gameState.maxCoreHp, gameState.coreHp + 35);
    syncCoreHp();
    window.CraftUI.renderSidebarList(gameState);
    window.CodexScore.addScore(gameState, "math", 150);
    updateBanner();
    saveProgress();
    showToast("🔧 [x + y] 식을 투입해 중앙 기지 HP +35 수리! (+150점)");
  }

  function tryRepairBase() {
    if (gameState.coreHp >= gameState.maxCoreHp) {
      showToast("기지 HP가 이미 최대치입니다.");
      return;
    }
    const idx = gameState.ownedFormulas.findIndex(
      (entry) => window.MathEngine.normalizeFormula(entry.formula) === window.MathEngine.normalizeFormula("x + y")
    );
    if (idx === -1) {
      showToast("🔧 기지 수리를 위해서는 보유 식 목록에 [x + y] 식이 필요합니다!");
      return;
    }
    gameState.ownedFormulas.splice(idx, 1);
    gameState.coreHp = Math.min(gameState.maxCoreHp, gameState.coreHp + 35);
    syncCoreHp();
    window.CraftUI.renderSidebarList(gameState);
    window.CodexScore.addScore(gameState, "math", 150);
    updateBanner();
    saveProgress();
    showToast("🔧 [x + y] 식을 투입해 중앙 기지 HP +35 수리! (+150점)");
  }

  function finishMining(loot) {
    if (gameState.phase !== "MINE") return;
    const keys = Object.keys(loot);
    keys.forEach((k) => {
      gameState.materials[k] = (gameState.materials[k] || 0) + loot[k];
    });
    // 핵심 규칙: 채굴 1회 종료 시 방어 1회 클리어 전까지 채굴 잠금!
    gameState.mineLocked = true;
    syncCycleBadge();

    const summary = keys.length ? keys.map((k) => `${k === "-1" ? "(-1)" : k}×${loot[k]}`).join(", ") : "없음";
    showToast(`⛏️ 채굴 종료! (획득: ${summary}) — ${isBossWave(gameState.wave) ? `👑 웨이브 ${gameState.wave} 보스전` : `방어선 웨이브 ${gameState.wave}`}을 막아야 재채굴할 수 있습니다!`);
    setPhase("BASE");
    saveProgress();
    if (window.StoryTutorial) {
      window.StoryTutorial.onMiningFinished(gameState);
    }
  }

  function grantWaveBonus(clearedWave, isBoss) {
    const bonusPool = ["x", "y", "2", "3"];
    const b1 = bonusPool[Math.floor(Math.random() * bonusPool.length)];
    gameState.materials[b1] = (gameState.materials[b1] || 0) + 1;
    let bonusTxt = `+${b1}`;
    if (isBoss) {
      gameState.materials["x"] = (gameState.materials["x"] || 0) + 1;
      gameState.materials["y"] = (gameState.materials["y"] || 0) + 1;
      gameState.materials["-1"] = (gameState.materials["-1"] || 0) + 1;
      gameState.coreHp = Math.min(gameState.maxCoreHp, gameState.coreHp + 30);
      syncCoreHp();
      bonusTxt += ", x, y, (-1), 기지HP +30";
    } else if (clearedWave >= 2) {
      if (Math.random() < 0.5) {
        gameState.materials["-1"] = (gameState.materials["-1"] || 0) + 1;
        bonusTxt += ", (-1)";
      } else {
        const b2 = bonusPool[Math.floor(Math.random() * bonusPool.length)];
        gameState.materials[b2] = (gameState.materials[b2] || 0) + 1;
        bonusTxt += `, +${b2}`;
      }
    }

    if (gameState.stats.turretTier >= 2) {
      gameState.coreHp = Math.min(gameState.maxCoreHp, gameState.coreHp + 20);
      syncCoreHp();
      bonusTxt += ", 포탑수리 +20";
    }
    return bonusTxt;
  }

  function handleWaveVictory() {
    const clearedWave = gameState.wave;
    const bossCleared = isBossWave(clearedWave);
    const bonusTxt = grantWaveBonus(clearedWave, bossCleared);

    // 웨이브 클리어 점수 + 기지 HP 보존 보너스
    const hpBonus = Math.round((gameState.coreHp / gameState.maxCoreHp) * 200);
    const clearPts = 300 * clearedWave + hpBonus;
    window.CodexScore.addScore(gameState, "bonus", clearPts);

    // 웨이브 6 첫 보스 격파 시: 기록 저장 + 미션 클리어 모달 표시 (무한 모드 선택 가능!)
    if (!gameState.infiniteMode && clearedWave >= gameState.bossWaveTarget) {
      resetInputs();
      window.CodexScore.recordRunResult(gameState, true);
      const rec = window.CodexScore.getRecords();
      document.getElementById("vicScore").textContent = `${gameState.score.toLocaleString()}점`;
      document.getElementById("vicBestNote").textContent =
        gameState.score >= rec.bestScore ? "🎉 신기록 달성! (자동 저장됨)" : `역대 최고 기록: ${rec.bestScore.toLocaleString()}점`;
      document.getElementById("vicTime").textContent = formatTime(gameState.elapsedPlaySec);
      document.getElementById("vicCodex").textContent = `${gameState.discoveredFormulas.length}종`;
      document.getElementById("vicUnlocks").textContent = `${window.UpgradeTree.getUnlockedCount()} / ${window.UpgradeTree.NODES.length}`;
      document.getElementById("vicCraftMine").textContent = `${gameState.totalCrafted}회 / ${gameState.totalBlocksMined}개`;
      document.getElementById("touchControls").classList.add("hidden");
      document.getElementById("victoryModal").classList.remove("hidden");
      gameState.phase = "VICTORY";
      return;
    }

    if (bossCleared) {
      window.CodexScore.recordRunResult(gameState, true);
      resetInputs();
      gameState.phase = "RELIC";
      window.InfiniteRelics.openRelicSelection(gameState, clearedWave, () => {
        gameState.wave += 1;
        gameState.mineLocked = false;
        const mut = window.InfiniteRelics.rollWaveMutation(gameState);
        syncWaveBadge();
        syncCycleBadge();
        updateInfiniteBanner(mut);
        setPhase("BASE");
        saveProgress();
      });
      return;
    }

    gameState.wave += 1;
    gameState.mineLocked = false;
    const nextMut = window.InfiniteRelics.rollWaveMutation(gameState);
    syncWaveBadge();
    syncCycleBadge();
    updateBanner();
    showToast(`🏆 웨이브 ${clearedWave} 방어 성공! (+${clearPts}점 · 보상: ${bonusTxt})`);
    setPhase("BASE");
    saveProgress();
  }

  function updateBanner() {
    const banner = document.getElementById("tutorialBanner");
    if (!banner) return;
    if (window.StoryTutorial && window.StoryTutorial.isActive(gameState)) {
      banner.classList.add("hidden");
      window.StoryTutorial.updateUI(gameState);
      return;
    }
    banner.classList.remove("hidden");
    if (!gameState.stats.jetpackUnlocked) {
      banner.innerHTML =
        "🛰️ <b>[파이(π)]</b> <b>[⚗️ 식 제작 공간]</b>에서 <b>2x</b>를 만들어 <b>[💎 업그레이드]</b> 중앙의 <b>[제트팩 해금]</b>에 드래그하세요!";
      return;
    }
    if (isBossWave(gameState.wave)) {
      const tier = Math.max(1, Math.floor((gameState.wave - 6) / 5) + 1);
      banner.innerHTML =
        tier >= 2
          ? `👑 <b>무한 W${gameState.wave} 강화 보스(Lv.${tier}) 예고!</b> 궤도 위성을 모두 부숴 방어막을 깨고, 쌍열 레이저 스위퍼를 넘어가며 공략하세요!`
          : `👑 <b>웨이브 ${gameState.wave} 최종 보스 예고!</b> 주변 궤도 위성을 부수면 보스 방어막이 깨지며 약점이 노출됩니다! 레이저 스위퍼를 제트팩으로 넘으세요!`;
      return;
    }
    if (gameState.infiniteMode) {
      const mut = window.InfiniteRelics ? window.InfiniteRelics.getActiveMutation(gameState) : null;
      if (mut) {
        banner.innerHTML = `🔥 <b>무한 모드 W${gameState.wave} 변이 [${mut.icon} ${mut.name}]:</b> ${mut.desc}`;
      } else {
        banner.innerHTML =
          "🔥 <b>무한 모드 진행 중!</b> <b>웨이브 11, 16, 21...</b>마다 강화 보스 격파 시 전투 유물 별(★)을 강화합니다!";
      }
      return;
    }
    if (gameState.coreHp <= gameState.maxCoreHp * 0.5) {
      banner.innerHTML =
        "🚨 <b>기지 HP 위험!</b> <b>[⚗️ 식 제작 공간]</b>에서 <b>x + y</b>를 만들어 <b>[💎 업그레이드]</b> 하단의 <b>[기지 수리]</b>로 회복하세요! (+35 HP)";
      return;
    }
    banner.innerHTML =
      "✅ <b>튜토리얼 완료!</b> <b>채굴 1회 → 정비·업그레이드 → 방어선 1회</b> 순서로 웨이브 6 보스에 도전하세요! (기지 파괴 시 처음부터 재도전)";
  }

  function updateInfiniteBanner(_mut) {
    updateBanner();
  }

  function continueInfiniteMode() {
    document.getElementById("victoryModal").classList.add("hidden");
    document.getElementById("relicModal").classList.add("hidden");
    window.InfiniteRelics.renderRelicHud(gameState);
    gameState.infiniteMode = true;
    gameState.phase = "RELIC";
    window.InfiniteRelics.openRelicSelection(gameState, gameState.wave, () => {
      gameState.wave += 1;
      gameState.mineLocked = false;
      const mut = window.InfiniteRelics.rollWaveMutation(gameState);
      syncWaveBadge();
      syncCycleBadge();
      updateInfiniteBanner(mut);
      setPhase("BASE");
      saveProgress();
      showToast(
        mut
          ? `🔥 무한 모드 W${gameState.wave} 시작! 이번 변이: ${mut.icon} ${mut.name}`
          : `🔥 무한 모드 돌입! 웨이브 ${gameState.wave}부터 계속됩니다.`
      );
    });
  }

  function handleGameOver() {
    clearSavedProgress();
    resetInputs();
    window.CodexScore.recordRunResult(gameState, gameState.infiniteMode);
    const rec = window.CodexScore.getRecords();
    document.getElementById("goScore").textContent = `${gameState.score.toLocaleString()}점`;
    document.getElementById("goBestNote").textContent =
      gameState.score > 0 && gameState.score >= rec.bestScore
        ? "🎉 최고 점수 갱신! (자동 저장됨)"
        : `역대 최고 기록: ${rec.bestScore.toLocaleString()}점`;
    document.getElementById("goWave").textContent = gameState.infiniteMode ? `무한 W${gameState.wave}` : `웨이브 ${gameState.wave}`;
    document.getElementById("goCodex").textContent = `${gameState.discoveredFormulas.length}종`;
    document.getElementById("goUnlocks").textContent = `${window.UpgradeTree.getUnlockedCount()} / ${window.UpgradeTree.NODES.length}`;
    document.getElementById("goTime").textContent = formatTime(gameState.elapsedPlaySec);
    document.getElementById("touchControls").classList.add("hidden");
    document.getElementById("gameOverModal").classList.remove("hidden");
    gameState.phase = "GAMEOVER";
  }

  function restartEntireGame(skipTutorial) {
    clearSavedProgress();
    gameState = createInitialState();
    if (skipTutorial) {
      gameState.tutorialStep = "DONE";
      gameState.tutorialDone = true;
    }
    window.UpgradeTree.resetAll();
    window.CraftUI.resetZonesWithoutReturn();
    document.getElementById("gameOverModal").classList.add("hidden");
    document.getElementById("victoryModal").classList.add("hidden");
    document.getElementById("relicModal").classList.add("hidden");
    document.getElementById("storyModal").classList.add("hidden");
    window.InfiniteRelics.renderRelicHud(gameState);
    syncCoreHp();
    syncSuitShield();
    syncWaveBadge();
    syncCycleBadge();
    window.CodexScore.syncScoreHud(gameState);
    setPhase("BASE");
    const bc = document.getElementById("baseCanvas");
    window.BasePhase.reset(bc.width, bc.height);
    if (skipTutorial) {
      if (window.StoryTutorial) window.StoryTutorial.forceComplete(gameState);
      updateBanner();
      saveProgress();
      showToast("🚀 바로 재도전! 2x로 제트팩을 해금하고 기지를 지켜내세요!");
    } else if (window.StoryTutorial) {
      window.StoryTutorial.startOpeningStory(gameState);
    }
  }

  function setupControls() {
    document.getElementById("btnBackToBase").addEventListener("click", () => {
      if (window.StoryTutorial && !window.StoryTutorial.allowBackToBase(gameState)) return;
      setPhase("BASE");
    });
    document.getElementById("btnGoCraftQuick").addEventListener("click", () => setPhase("CRAFT"));
    document.getElementById("btnInspGoCraft").addEventListener("click", () => setPhase("CRAFT"));
    document.getElementById("btnRepairBase").addEventListener("click", () => tryRepairBase());
    document.getElementById("btnRestartGame").addEventListener("click", () => restartEntireGame(true));
    document.getElementById("btnRestartWithTutorial").addEventListener("click", () => restartEntireGame(false));
    document.getElementById("btnContinueInfinite").addEventListener("click", () => continueInfiniteMode());

    document.getElementById("btnEarlyReturn").addEventListener("click", () => {
      if (gameState.phase !== "MINE") return;
      finishMining(window.MinePhase.getLoot());
    });

    document.getElementById("btnInteract").addEventListener("click", () => {
      if (gameState.phase !== "BASE") return;
      const st = window.BasePhase.getNearStation();
      if (st) triggerBaseStation(st.id);
    });

    const baseCanvas = document.getElementById("baseCanvas");
    baseCanvas.addEventListener("pointerdown", (e) => {
      if (gameState.phase !== "BASE") return;
      const rect = baseCanvas.getBoundingClientRect();
      window.BasePhase.handleCanvasTap(
        e.clientX - rect.left,
        e.clientY - rect.top,
        baseCanvas.width,
        baseCanvas.height,
        (id) => triggerBaseStation(id)
      );
    });

    const touchControlsEl = document.getElementById("touchControls");
    if (touchControlsEl) {
      touchControlsEl.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    const btnJet = document.getElementById("btnJetpack");
    let jetpackPointerId = null;
    btnJet.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      jetpackPointerId = e.pointerId;
      try { btnJet.setPointerCapture(e.pointerId); } catch (_err) {}
      input.jetpackHeld = true;
      input.jetpackJustPressed = true;
    });
    function releaseJetpackPointer(e) {
      if (jetpackPointerId !== null && e.pointerId === jetpackPointerId) {
        jetpackPointerId = null;
        input.jetpackHeld = false;
      }
    }
    btnJet.addEventListener("pointerup", releaseJetpackPointer);
    btnJet.addEventListener("pointercancel", releaseJetpackPointer);
    btnJet.addEventListener("lostpointercapture", releaseJetpackPointer);
    window.addEventListener("pointerup", releaseJetpackPointer);
    window.addEventListener("pointercancel", releaseJetpackPointer);

    const zone = document.getElementById("joystickZone");
    const joyBase = zone.querySelector(".joystick-base") || zone;
    const stick = document.getElementById("joystickStick");
    let activePointer = null;
    let origin = { x: 0, y: 0 };

    function updateJoystickFromPoint(clientX, clientY) {
      const dx = clientX - origin.x;
      const dy = clientY - origin.y;
      const maxR = 36;
      const dist = Math.hypot(dx, dy);
      const clamped = dist > maxR ? maxR / dist : 1;
      const cx = dx * clamped;
      const cy = dy * clamped;
      stick.style.transform = `translate(${cx}px, ${cy}px)`;
      input.jx = dist < 4 ? 0 : cx / maxR;
      input.jy = dist < 4 ? 0 : cy / maxR;
    }

    zone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activePointer !== null && activePointer !== e.pointerId) return;
      activePointer = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch (_err) {}
      const rect = joyBase.getBoundingClientRect();
      origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateJoystickFromPoint(e.clientX, e.clientY);
    });

    function moveJoystickPointer(e) {
      if (e.pointerId !== activePointer) return;
      e.preventDefault();
      updateJoystickFromPoint(e.clientX, e.clientY);
    }
    zone.addEventListener("pointermove", moveJoystickPointer);
    window.addEventListener("pointermove", moveJoystickPointer, { passive: false });

    function releaseJoystickPointer(e) {
      if (activePointer !== null && e.pointerId === activePointer) {
        activePointer = null;
        stick.style.transform = "translate(0px, 0px)";
        input.jx = 0;
        input.jy = 0;
      }
    }
    zone.addEventListener("pointerup", releaseJoystickPointer);
    zone.addEventListener("pointercancel", releaseJoystickPointer);
    zone.addEventListener("lostpointercapture", releaseJoystickPointer);
    window.addEventListener("pointerup", releaseJoystickPointer);
    window.addEventListener("pointercancel", releaseJoystickPointer);

    const keysDown = {};
    window.addEventListener("keydown", (e) => {
      if (!keysDown[e.code] && (e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp")) {
        input.jetpackJustPressed = true;
      }
      if (!keysDown[e.code] && (e.code === "KeyE" || e.code === "Enter") && gameState.phase === "BASE") {
        const st = window.BasePhase.getNearStation();
        if (st) triggerBaseStation(st.id);
      }
      keysDown[e.code] = true;
      updateKeyboardAxis(keysDown);
    });
    window.addEventListener("keyup", (e) => {
      keysDown[e.code] = false;
      updateKeyboardAxis(keysDown);
    });
    resetInputHook = () => {
      Object.keys(keysDown).forEach((k) => { delete keysDown[k]; });
      activePointer = null;
      jetpackPointerId = null;
      stick.style.transform = "translate(0px, 0px)";
    };
    window.addEventListener("blur", () => {
      resetInputs();
    });
  }

  function updateKeyboardAxis(keysDown) {
    let kx = 0;
    let ky = 0;
    if (keysDown["KeyA"] || keysDown["ArrowLeft"]) kx -= 1;
    if (keysDown["KeyD"] || keysDown["ArrowRight"]) kx += 1;
    if (keysDown["KeyS"] || keysDown["ArrowDown"]) ky += 1;
    if (keysDown["KeyW"] || keysDown["ArrowUp"]) ky -= 1;
    input.jx = kx;
    input.jy = ky;
    input.jetpackHeld = Boolean(keysDown["Space"] || keysDown["KeyW"] || keysDown["ArrowUp"]);
  }

  function syncViewportHeight() {
    const vh = (window.visualViewport && window.visualViewport.height)
      ? Math.floor(window.visualViewport.height)
      : window.innerHeight;
    if (vh > 0) {
      document.documentElement.style.setProperty("--app-h", `${vh}px`);
    }
  }

  function resizeCanvases() {
    syncViewportHeight();
    ["baseCanvas", "mineCanvas", "combatCanvas"].forEach((id) => {
      const c = document.getElementById(id);
      if (c && c.parentElement) {
        c.width = c.parentElement.clientWidth || window.innerWidth;
        c.height = c.parentElement.clientHeight || Math.max(200, window.innerHeight - 80);
      }
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const tSec = now / 1000;
    const codexOpen = !document.getElementById("codexModal").classList.contains("hidden");
    const storyOpen = window.StoryTutorial && window.StoryTutorial.isModalOpen();
    if (gameState.phase !== "GAMEOVER" && gameState.phase !== "VICTORY" && gameState.phase !== "RELIC" && !codexOpen && !storyOpen) {
      gameState.elapsedPlaySec += dt;
    }

    if (gameState.phase === "BASE") {
      const c = document.getElementById("baseCanvas");
      if (!storyOpen) window.BasePhase.update(dt, input, gameState, c.width, c.height);
      window.BasePhase.render(c.getContext("2d"), c.width, c.height, gameState, tSec);
    } else if (gameState.phase === "MINE") {
      const c = document.getElementById("mineCanvas");
      if (!storyOpen) window.MinePhase.update(dt, input, gameState, (loot) => finishMining(loot));
      window.MinePhase.render(c.getContext("2d"), c.width, c.height, input, gameState, tSec);
    } else if (gameState.phase === "COMBAT") {
      const c = document.getElementById("combatCanvas");
      if (!storyOpen) {
        window.CombatPhase.update(
          dt,
          input,
          gameState,
          c.width,
          c.height,
          handleWaveVictory,
          handleGameOver
        );
      }
      window.CombatPhase.render(c.getContext("2d"), c.width, c.height, gameState, input);
    }

    input.jetpackJustPressed = false;
    requestAnimationFrame(loop);
  }

  function init() {
    syncViewportHeight();
    resizeCanvases();
    window.addEventListener("resize", resizeCanvases);
    window.addEventListener("orientationchange", () => setTimeout(resizeCanvases, 150));
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", resizeCanvases);
    }
    window.UpgradeTree.initPanControls();
    window.CraftUI.init(() => gameState, () => window.CraftUI.render(gameState));
    window.CodexScore.initModal(() => gameState);
    if (window.StoryTutorial) window.StoryTutorial.init(() => gameState);
    if (window.AdminMode && window.AdminMode.init) window.AdminMode.init();
    setupControls();
    const restored = loadSavedProgress();
    syncAllHud();
    const bc = document.getElementById("baseCanvas");
    window.BasePhase.reset(bc.width, bc.height);

    if (restored && gameState.tutorialStep !== "STORY_INTRO") {
      if (gameState.tutorialStep === "DONE" && window.StoryTutorial) {
        window.StoryTutorial.forceComplete(gameState);
      }
      setPhase(restored.resumePhase);
      updateBanner();
      if (window.StoryTutorial) window.StoryTutorial.updateUI(gameState);
      const wTxt = gameState.infiniteMode ? `무한 W${gameState.wave}` : `웨이브 ${gameState.wave}`;
      showToast(`💾 이전 진행 상황을 이어서 시작합니다! (${wTxt})`);
    } else {
      setPhase("BASE");
      if (window.StoryTutorial) {
        window.StoryTutorial.startOpeningStory(gameState);
      }
    }

    const saveOnLeave = () => {
      if (gameState.phase === "BASE" || gameState.phase === "CRAFT" || gameState.phase === "TREE") {
        saveProgress();
      }
    };
    window.addEventListener("pagehide", saveOnLeave);
    window.addEventListener("beforeunload", saveOnLeave);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveOnLeave();
    });

    requestAnimationFrame(loop);
  }

  window.addEventListener("DOMContentLoaded", init);

  function syncAllHud() {
    syncCoreHp();
    syncSuitShield();
    syncWaveBadge();
    syncCycleBadge();
    if (window.CodexScore) window.CodexScore.syncScoreHud(gameState);
    if (window.InfiniteRelics) window.InfiniteRelics.renderRelicHud(gameState);
  }


  // v19 공용 플레이어 스프라이트 로더 (128x128 기본 + 3프레임 걷기 시트, 실패 시 기존 도형 폴백)
  const playerSprite = { img: null, ready: false, walkImg: null, walkReady: false };
  (function loadPlayerSprite() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.onload = () => {
      playerSprite.img = img;
      playerSprite.ready = true;
    };
    img.onerror = () => {
      playerSprite.ready = false;
    };
    img.src = "./assets/player.png";

    const wImg = new Image();
    wImg.onload = () => {
      playerSprite.walkImg = wImg;
      playerSprite.walkReady = true;
    };
    wImg.onerror = () => {
      playerSprite.walkReady = false;
    };
    wImg.src = "./assets/player_walk.png";
  })();

  function drawPlayerSprite(ctx, opts) {
    const x = opts.x;
    const y = opts.y;
    const w = opts.w || 28;
    const h = opts.h || 36;
    const facing = opts.facing >= 0 ? 1 : -1;
    const hasJetpack = Boolean(opts.hasJetpack);
    const isThrusting = Boolean(opts.isThrusting);
    const isOverheated = Boolean(opts.isOverheated);
    const invulnTimer = opts.invulnTimer || 0;
    const showFuelBar = Boolean(opts.showFuelBar);
    const fuelRatio = Math.max(0, Math.min(1, opts.fuelRatio || 0));
    const refuelLocked = Boolean(opts.refuelLocked);

    if (invulnTimer > 0 && Math.floor(invulnTimer * 20) % 2 !== 0) {
      return;
    }

    // 제트팩 분사 불꽃
    if (isThrusting && !isOverheated) {
      const nozzleX = x - facing * (w * 0.42);
      const nozzleY = y + h * 0.16;
      ctx.save();
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(nozzleX - 5, nozzleY);
      ctx.lineTo(nozzleX, nozzleY + 15 + Math.random() * 9);
      ctx.lineTo(nozzleX + 5, nozzleY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(nozzleX - 2.5, nozzleY);
      ctx.lineTo(nozzleX, nozzleY + 9 + Math.random() * 5);
      ctx.lineTo(nozzleX + 2.5, nozzleY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (playerSprite.ready && playerSprite.img) {
      const drawW = w * 2.05;
      const drawH = h * 1.58;
      const isWalking = Boolean(opts.isWalking) && !isThrusting && !isOverheated;
      const walkPhase = isWalking ? Math.floor((performance.now() / 130) % 4) : 0;
      const frameIdx = walkPhase === 1 ? 1 : (walkPhase === 3 ? 2 : 0);
      const bobY = isWalking && frameIdx !== 0 ? -2.2 : 0;

      ctx.save();
      ctx.translate(x, y + 2 + bobY);
      ctx.scale(facing, 1);
      ctx.imageSmoothingEnabled = false;
      if (isWalking && playerSprite.walkReady && playerSprite.walkImg) {
        const fw = playerSprite.walkImg.width / 3;
        const fh = playerSprite.walkImg.height;
        ctx.drawImage(playerSprite.walkImg, frameIdx * fw, 0, fw, fh, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        ctx.drawImage(playerSprite.img, -drawW / 2, -drawH / 2, drawW, drawH);
      }
      if (isOverheated) {
        ctx.fillStyle = "rgba(239, 68, 68, 0.45)";
        ctx.fillRect(-drawW * 0.42, -drawH * 0.44, drawW * 0.84, drawH * 0.88);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = isOverheated ? "#ef4444" : "#38bdf8";
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      if (hasJetpack) {
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(x - w / 2 - 5, y - 8, 6, 18);
      }
    }

    if (showFuelBar) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(x - 18, y - h / 2 - 12, 36, 5);
      ctx.fillStyle = (refuelLocked || fuelRatio < 0.25) ? "#ef4444" : "#38bdf8";
      ctx.fillRect(x - 18, y - h / 2 - 12, 36 * fuelRatio, 5);
    }
  }

  return { showToast, syncCoreHp, syncSuitShield, syncAllHud, updateBanner, setPhase, onNodeUnlocked, onCodexMilestone, refreshSidebar, tryRepairBaseWithFormula, isBossWave, drawPlayerSprite, saveProgress, clearSavedProgress, restartEntireGame, getState: () => gameState };
})();
