// v12 관리자(디버그/검수) 모드 모듈
// 실행 방법:
// 1) URL 끝에 ?admin=1 추가
// 2) 키보드 Ctrl + Shift + D
// 3) 상단 웨이브 배지(#waveBadge) 5회 연속 터치/클릭
window.AdminMode = (function () {
  let tapCount = 0;
  let tapTimer = null;
  let isOpen = false;

  function getState() {
    return window.GameMain && window.GameMain.getState ? window.GameMain.getState() : null;
  }

  function showMsg(msg) {
    if (window.GameMain && window.GameMain.showToast) {
      window.GameMain.showToast(`🛠️ [관리자] ${msg}`);
    }
  }

  function setOpen(open) {
    const modal = document.getElementById("adminModal");
    if (!modal) return;
    isOpen = Boolean(open);
    modal.classList.toggle("hidden", !isOpen);
    if (isOpen) {
      renderPanel();
    }
  }

  function toggle() {
    setOpen(!isOpen);
  }

  function jumpToWave(targetWave, infinite) {
    const gs = getState();
    if (!gs) return;
    gs.wave = Math.max(1, Math.floor(targetWave));
    gs.infiniteMode = Boolean(infinite);
    gs.mineLocked = false;
    gs.stats.jetpackUnlocked = true;
    gs.tutorialDone = true;
    if (window.StoryTutorial) window.StoryTutorial.forceComplete(gs);
    if (window.UpgradeTree && !window.UpgradeTree.getNode("jetpack_unlock").unlocked) {
      window.UpgradeTree.getNode("jetpack_unlock").unlocked = true;
    }
    if (gs.infiniteMode && !window.GameMain.isBossWave(gs.wave)) {
      window.InfiniteRelics.rollWaveMutation(gs);
    } else {
      gs.currentMutationId = null;
    }
    if (window.GameMain.updateBanner) window.GameMain.updateBanner();
    window.GameMain.syncAllHud();
    if (gs.phase !== "BASE") {
      window.GameMain.setPhase("BASE");
    }
    setOpen(false);
    showMsg(`웨이브 ${gs.wave}${gs.infiniteMode ? " (무한)" : ""}로 이동했습니다. (채굴 잠금 해제)`);
  }

  function grantMaterials(amount) {
    const gs = getState();
    if (!gs) return;
    ["x", "y", "2", "3", "-1"].forEach((k) => {
      gs.materials[k] = (gs.materials[k] || 0) + amount;
    });
    if (gs.phase === "CRAFT" && window.CraftUI) {
      window.CraftUI.render(gs);
    }
    renderPanel();
    showMsg(`모든 기본 재료(x, y, 2, 3, -1) 각 +${amount} 지급`);
  }

  function quickAddFormula(rawFormula) {
    const gs = getState();
    if (!gs) return;
    const f = (rawFormula || "").trim();
    if (!f) return;
    if (gs.ownedFormulas.length >= 12) {
      gs.ownedFormulas.shift();
    }
    const validBase = ["x", "y", "2", "3", "-1"];
    const safeIng = validBase.includes(f) ? [f] : [];
    gs.ownedFormulas.push({ formula: f, ingredients: safeIng });
    window.CodexScore.onFormulaCrafted(f, gs, (ms) => window.GameMain.onCodexMilestone(ms));
    window.CraftUI.renderSidebarList(gs);
    if (gs.phase === "CRAFT") window.CraftUI.render(gs);
    renderPanel();
    showMsg(`식 [${f}] 즉시 추가 및 도감 등록`);
  }

  function unlockCodexBatch(count) {
    const gs = getState();
    if (!gs || !window.CodexScore) return;
    let added = 0;
    for (let i = 0; i < window.CodexScore.CATALOG.length && added < count; i++) {
      const entry = window.CodexScore.CATALOG[i];
      const norm = window.MathEngine.normalizeFormula(entry.formula);
      if (!gs.discoveredNormSet[norm]) {
        window.CodexScore.onFormulaCrafted(entry.formula, gs, (ms) => window.GameMain.onCodexMilestone(ms));
        added += 1;
      }
    }
    window.CodexScore.syncScoreHud(gs);
    renderPanel();
    showMsg(`도감 신규 ${added}종 해금 (현재 ${gs.discoveredFormulas.length}/36)`);
  }

  function unlockAllNodes() {
    const gs = getState();
    if (!gs || !window.UpgradeTree) return;
    let count = 0;
    window.UpgradeTree.NODES.forEach((n) => {
      if (!n.unlocked) {
        n.unlocked = true;
        window.GameMain.onNodeUnlocked(n);
        count += 1;
      }
    });
    if (window.StoryTutorial) window.StoryTutorial.forceComplete(gs);
    if (gs.phase === "TREE") window.UpgradeTree.render();
    window.GameMain.syncAllHud();
    renderPanel();
    showMsg(`업그레이드 노드 ${count}개 즉시 해금 (26/26 완료)`);
  }

  function unlockSelectedNode() {
    const gs = getState();
    if (!gs || !window.UpgradeTree) return;
    const node = window.UpgradeTree.getSelectedNode();
    if (!node) return;
    if (node.unlocked) {
      showMsg(`[${node.title}] 노드는 이미 해금됨`);
      return;
    }
    node.unlocked = true;
    window.GameMain.onNodeUnlocked(node);
    window.UpgradeTree.render();
    window.GameMain.syncAllHud();
    renderPanel();
    showMsg(`선택 노드 [${node.title}] 즉시 해금`);
  }

  function renderPanel() {
    const gs = getState();
    if (!gs) return;

    const statusEl = document.getElementById("adminStatusLine");
    if (statusEl) {
      statusEl.textContent = `현재: ${gs.phase} | W${gs.wave}${gs.infiniteMode ? " (무한)" : ""} | 점수 ${gs.score.toLocaleString()} | 도감 ${gs.discoveredFormulas.length}/36 | 유물별 ${window.InfiniteRelics.getTotalStarCount(gs)}/30 | 노드 ${window.UpgradeTree.getUnlockedCount()}/26`;
    }

    const relicWrap = document.getElementById("adminRelicList");
    if (relicWrap && window.InfiniteRelics) {
      relicWrap.innerHTML = "";
      window.InfiniteRelics.RELICS.forEach((r) => {
        const lv = window.InfiniteRelics.getRelicLevel(gs, r.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `admin-chip ${lv > 0 ? "active" : ""} ${lv >= 5 ? "maxed" : ""}`;
        btn.title = "클릭할 때마다 별 단계가 ★0 → ★1 → ... → ★5 → ★0 순환합니다.";
        btn.textContent = `${r.icon} ${r.name} ${lv === 0 ? "OFF" : `★${lv}`}`;
        btn.addEventListener("click", () => {
          const next = lv >= 5 ? 0 : lv + 1;
          window.InfiniteRelics.setRelicLevel(gs, r.id, next);
          window.InfiniteRelics.renderRelicHud(gs);
          renderPanel();
          showMsg(`[${r.name}] → ${next === 0 ? "해제(OFF)" : `★${next}`}`);
        });
        relicWrap.appendChild(btn);
      });
    }
  }

  function init() {
    // 1) 단축키 Ctrl + Shift + D
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && (e.code === "KeyD" || e.key.toLowerCase() === "d")) {
        e.preventDefault();
        toggle();
      }
      if (e.code === "Escape" && isOpen) {
        setOpen(false);
      }
    });

    // 2) 상단 웨이브 배지 5회 연속 터치
    const waveBadge = document.getElementById("waveBadge");
    if (waveBadge) {
      waveBadge.addEventListener("click", () => {
        tapCount += 1;
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => { tapCount = 0; }, 1200);
        if (tapCount >= 5) {
          tapCount = 0;
          toggle();
        }
      });
    }

    // 3) 버튼 바인딩
    const btnClose = document.getElementById("btnCloseAdmin");
    if (btnClose) btnClose.addEventListener("click", () => setOpen(false));

    const adminModal = document.getElementById("adminModal");
    if (adminModal) {
      adminModal.addEventListener("click", (e) => {
        if (e.target === adminModal) setOpen(false);
      });
    }

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };

    bind("admWave1", () => jumpToWave(1, false));
    bind("admWave5", () => jumpToWave(5, false));
    bind("admWave6", () => jumpToWave(6, false));
    bind("admWave10", () => jumpToWave(10, true));
    bind("admWave11", () => jumpToWave(11, true));
    bind("admNextWave", () => {
      const gs = getState();
      if (gs) jumpToWave(gs.wave + 1, gs.wave >= 6 || gs.infiniteMode);
    });

    bind("admMat10", () => grantMaterials(10));
    bind("admQuickFormulaBtn", () => {
      const inp = document.getElementById("admFormulaInput");
      if (inp) quickAddFormula(inp.value);
    });
    bind("admUnlockSelNode", unlockSelectedNode);
    bind("admUnlockAllNodes", unlockAllNodes);

    bind("admCodex10", () => unlockCodexBatch(10));
    bind("admCodexAll", () => unlockCodexBatch(36));
    bind("admOpenRelicModal", () => {
      const gs = getState();
      if (!gs) return;
      setOpen(false);
      window.InfiniteRelics.openRelicSelection(gs, gs.wave, () => {
        window.GameMain.syncAllHud();
      });
    });

    bind("admHealAll", () => {
      const gs = getState();
      if (!gs) return;
      gs.coreHp = gs.maxCoreHp;
      gs.suitShield = gs.maxSuitShield;
      window.GameMain.syncAllHud();
      showMsg("기지 HP 및 슈트 실드 100% 회복");
    });

    bind("admUnlockMine", () => {
      const gs = getState();
      if (!gs) return;
      gs.mineLocked = false;
      window.GameMain.syncAllHud();
      showMsg("채굴장 잠금 해제 완료");
    });

    bind("admKillEnemies", () => {
      const gs = getState();
      if (!gs || gs.phase !== "COMBAT") {
        showMsg("전투 중에만 사용할 수 있습니다.");
        return;
      }
      if (window.CombatPhase && window.CombatPhase.adminClearEnemies) {
        window.CombatPhase.adminClearEnemies();
        setOpen(false);
        showMsg("현재 적 전멸 (웨이브 클리어 처리)");
      }
    });

    bind("admResetStorage", () => {
      if (window.confirm("localStorage 최고 점수 기록을 초기화할까요?")) {
        if (window.CodexScore && window.CodexScore.resetRecords) {
          window.CodexScore.resetRecords();
        } else {
          try { window.localStorage.removeItem("formula_core_defense_v11_records"); } catch (_err) {}
        }
        window.GameMain.syncAllHud();
        renderPanel();
        showMsg("최고 점수 기록 즉시 초기화 완료");
      }
    });

    // 4) URL ?admin=1 지원
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("admin") === "1") {
        setTimeout(() => {
          showMsg("URL ?admin=1 감지됨 (Ctrl+Shift+D 또는 웨이브 배지 5회 터치로 열기)");
          setOpen(true);
        }, 300);
      }
    } catch (_err) {}
  }

  return { init, toggle, setOpen, renderPanel };
})();
