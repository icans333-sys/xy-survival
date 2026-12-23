// 스크롤·줌 지원 26노드 확장 마인드맵 업그레이드 트리
// 월드 크기: 1700 x 1220 px (중앙 제트팩 노드: x=850, y=610)
// 구성: 중앙 1 + 위쪽 채굴/탐지/시간/연료 13 + 아래쪽 전투/기지 방어 12
// 제외 유지: 전체 투시 스캐너 X, 슈트 과열 보호막 X, 광선검 투사체 반사 X
window.UpgradeTree = (function () {
  const WORLD_W = 1700;
  const WORLD_H = 1220;

  const NODES = [
    // ● 중앙 시작점 (튜토리얼)
    {
      id: "jetpack_unlock",
      branch: "center",
      branchLabel: "중앙 핵심 · 튜토리얼",
      title: "제트팩 해금",
      desc: "기본 제트팩(연속 약 0.55초 비행)을 활성화하고 채굴장과 방어선을 엽니다.",
      req: "2x",
      x: 850,
      y: 610,
      parents: [],
      unlocked: false,
    },

    // ▲ 위쪽 가지: 채굴·탐지·채굴 시간·연료 업그레이드 (13노드)
    // Tier 1 (3)
    {
      id: "mine_detector_1",
      branch: "mine",
      branchLabel: "탐지 I",
      title: "광물 탐지기 I",
      desc: "탐광자 물약처럼 어둠 속 반경 5칸 이내의 광석·상자 위치가 반짝입니다.",
      req: "x + y",
      x: 520,
      y: 455,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },
    {
      id: "mine_dmg_1",
      branch: "mine",
      branchLabel: "채굴 출력 I",
      title: "드릴 출력 강화 I",
      desc: "채굴 속도가 +35% 증가하여 블록을 더 빠르게 부숩니다.",
      req: "3x",
      x: 850,
      y: 440,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },
    {
      id: "mine_fuel_1",
      branch: "mine",
      branchLabel: "연료 I",
      title: "연료 탱크 확장 I",
      desc: "제트팩 최대 연료량이 +45% 증가합니다.",
      req: "2y",
      x: 1180,
      y: 455,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },

    // Tier 2 (5)
    {
      id: "mine_time_1",
      branch: "mine",
      branchLabel: "채굴 시간 I",
      title: "채굴 시간 연장 I",
      desc: "채굴 시간 +15초 (40→55초) + 전투 슈트 최대 실드 +10 (보스전 대비)",
      req: "x + 3",
      x: 290,
      y: 300,
      parents: ["mine_detector_1"],
      unlocked: false,
    },
    {
      id: "mine_detector_2",
      branch: "mine",
      branchLabel: "탐지 II",
      title: "광물 탐지기 II",
      desc: "탐광자 반짝임 감지 반경이 8칸으로 넓어집니다. (전체 투시는 아님)",
      req: "2x + y",
      x: 540,
      y: 290,
      parents: ["mine_detector_1"],
      unlocked: false,
    },
    {
      id: "mine_dmg_2",
      branch: "mine",
      branchLabel: "채굴 출력 II",
      title: "합금 드릴 날 II",
      desc: "채굴 속도가 추가로 +50% 증가합니다.",
      req: "x²",
      x: 850,
      y: 280,
      parents: ["mine_dmg_1"],
      unlocked: false,
    },
    {
      id: "mine_charge_1",
      branch: "mine",
      branchLabel: "충전 I",
      title: "급속 착지 충전기",
      desc: "평평한 블록에 착지할 때 연료 충전 속도가 +60% 빨라집니다.",
      req: "3y",
      x: 1130,
      y: 290,
      parents: ["mine_fuel_1"],
      unlocked: false,
    },
    {
      id: "mine_fuel_2",
      branch: "mine",
      branchLabel: "연료 II",
      title: "고밀도 연료 탱크 II",
      desc: "제트팩 최대 연료량이 추가로 +55% 증가합니다.",
      req: "2x + 3",
      x: 1410,
      y: 300,
      parents: ["mine_fuel_1"],
      unlocked: false,
    },

    // Tier 3 (5)
    {
      id: "mine_time_2",
      branch: "mine",
      branchLabel: "채굴 시간 II",
      title: "채굴 시간 연장 II",
      desc: "[무한 모드 추천] 채굴 시간 +20초 + 전투 슈트 최대 실드 +15 (분배법칙)",
      req: "4x + 6",
      x: 200,
      y: 135,
      parents: ["mine_time_1"],
      unlocked: false,
    },
    {
      id: "mine_neg_magnet",
      branch: "mine",
      branchLabel: "특수 채집",
      title: "음수(-1) 추출기",
      desc: "-1 블록 획득량이 2배가 되고 보물상자 등장 확률이 올라갑니다.",
      req: "-x + 2",
      x: 470,
      y: 125,
      parents: ["mine_detector_2"],
      unlocked: false,
    },
    {
      id: "mine_chest_sensor",
      branch: "mine",
      branchLabel: "탐지 III",
      title: "보물·음수 감지기",
      desc: "보물상자(🎁)와 -1 블록만 최대 11칸 거리에서 강하게 반짝입니다.",
      req: "x²y",
      x: 720,
      y: 120,
      parents: ["mine_detector_2"],
      unlocked: false,
    },
    {
      id: "mine_dmg_3",
      branch: "mine",
      branchLabel: "채굴 출력 III",
      title: "플라즈마 드릴 III",
      desc: "[무한 모드 추천] 채굴 속도 +90% 폭증 (심층 고순도 ×2 광맥 고속 굴착)",
      req: "-2x + 3",
      x: 980,
      y: 120,
      parents: ["mine_dmg_2"],
      unlocked: false,
    },
    {
      id: "mine_thrust_1",
      branch: "mine",
      branchLabel: "추진력 강화",
      title: "제트팩 부스터",
      desc: "상승 속도가 빨라지고 연료 소모율이 22% 감소합니다.",
      req: "2x²",
      x: 1310,
      y: 130,
      parents: ["mine_fuel_2"],
      unlocked: false,
    },

    // ▼ 아래쪽 가지: 전투·기지 방어 업그레이드 (12노드)
    // Tier 1 (3)
    {
      id: "laser_dmg_1",
      branch: "combat",
      branchLabel: "화력 I",
      title: "레이저 출력 I",
      desc: "기본 레이저총 공격력이 +6 증가합니다.",
      req: "x + 2",
      x: 520,
      y: 765,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },
    {
      id: "base_hp_1",
      branch: "combat",
      branchLabel: "기지 방어 I",
      title: "기지 외벽 보강 I",
      desc: "중앙 기지 최대 HP +45 증가 및 즉시 +45 회복합니다.",
      req: "2x - y",
      x: 850,
      y: 780,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },
    {
      id: "laser_spd_1",
      branch: "combat",
      branchLabel: "연사 I",
      title: "연사 모듈 I",
      desc: "레이저 발사 간격이 단축되어 연사 속도가 약 30% 빨라집니다.",
      req: "y + 3",
      x: 1180,
      y: 765,
      parents: ["jetpack_unlock"],
      unlocked: false,
    },

    // Tier 2 (5)
    {
      id: "lightsaber_unlock",
      branch: "combat",
      branchLabel: "근접 무장",
      title: "광선검 해금",
      desc: "레이저와 동시 발동! 근접 적 넉백·돌진 차단 & 방패병 1.5배 특효 (투사체 회피).",
      req: "xy",
      x: 290,
      y: 920,
      parents: ["laser_dmg_1"],
      unlocked: false,
    },
    {
      id: "laser_range_1",
      branch: "combat",
      branchLabel: "조준 확장",
      title: "조준 센서 확장",
      desc: "레이저 자동 사거리가 +130 늘어나고 탄속이 증가합니다.",
      req: "2x - 2",
      x: 540,
      y: 930,
      parents: ["laser_dmg_1"],
      unlocked: false,
    },
    {
      id: "auto_turret_1",
      branch: "combat",
      branchLabel: "기지 포탑 I",
      title: "기지 자동 포탑 I",
      desc: "기지 상단에 자동 요격 포탑을 설치해 다가오는 적을 공격합니다.",
      req: "2x + 2y",
      x: 820,
      y: 940,
      parents: ["base_hp_1"],
      unlocked: false,
    },
    {
      id: "dual_laser",
      branch: "combat",
      branchLabel: "화력 II",
      title: "듀얼 레이저 포드",
      desc: "레이저총이 한 번에 2발씩 발사됩니다.",
      req: "3x - 2",
      x: 1100,
      y: 930,
      parents: ["laser_spd_1"],
      unlocked: false,
    },
    {
      id: "combat_thruster",
      branch: "combat",
      branchLabel: "전술 기동",
      title: "회피 스러스터",
      desc: "전투 중 수평 이동 속도가 +28% 증가해 탄환 회피가 수월해집니다.",
      req: "-y + 3",
      x: 1390,
      y: 920,
      parents: ["laser_spd_1"],
      unlocked: false,
    },

    // Tier 3 (4)
    {
      id: "saber_wide",
      branch: "combat",
      branchLabel: "근접 강화",
      title: "고출력 광선검",
      desc: "광선검 범위·피해·넉백 대폭 상승 및 방패병 고속 파쇄 (투사체 반사 없음).",
      req: "-x²",
      x: 240,
      y: 1090,
      parents: ["lightsaber_unlock"],
      unlocked: false,
    },
    {
      id: "laser_pierce",
      branch: "combat",
      branchLabel: "특수 탄환",
      title: "관통 레이저",
      desc: "레이저 탄환이 적을 1회 관통하여 2마리를 동시 타격합니다.",
      req: "x² + 2x",
      x: 540,
      y: 1100,
      parents: ["laser_range_1"],
      unlocked: false,
    },
    {
      id: "auto_turret_2",
      branch: "combat",
      branchLabel: "기지 포탑 II",
      title: "쌍열 자동 포탑",
      desc: "기지 포탑이 2발씩 빠르게 발사하고 웨이브 승리 시 기지 HP +20 자동 수리합니다.",
      req: "3x + 2y",
      x: 880,
      y: 1100,
      parents: ["auto_turret_1"],
      unlocked: false,
    },
    {
      id: "base_fortress",
      branch: "combat",
      branchLabel: "궁극 방벽",
      title: "강화 방벽 코어",
      desc: "기지 최대 HP +80 및 전체 회복, 레이저 위력 +10 추가 강화!",
      req: "-2x - 6",
      x: 1230,
      y: 1090,
      parents: ["dual_laser"],
      unlocked: false,
    },
  ];

  let selectedId = "jetpack_unlock";
  let panX = 0;
  let panY = 0;
  let zoom = 0.92;
  let initializedView = false;

  let isPanning = false;
  let panMoved = false;
  let panPointerId = null;
  let panStartX = 0;
  let panStartY = 0;
  let panOriginX = 0;
  let panOriginY = 0;

  function getNode(id) {
    return NODES.find((n) => n.id === id);
  }

  function getUnlockedCount() {
    return NODES.filter((n) => n.unlocked).length;
  }

  function resetAll() {
    NODES.forEach((n) => {
      n.unlocked = false;
    });
    selectedId = "jetpack_unlock";
    initializedView = false;
    render();
  }

  function isAvailable(node) {
    if (node.unlocked) return false;
    if (node.parents.length === 0) return true;
    return node.parents.every((pid) => {
      const p = getNode(pid);
      return p && p.unlocked;
    });
  }

  function selectNode(id) {
    selectedId = id;
    render();
    if (window.GameMain && window.GameMain.refreshSidebar) {
      window.GameMain.refreshSidebar();
    }
  }

  function getSelectedNode() {
    return getNode(selectedId);
  }

  function applyTransform() {
    const world = document.getElementById("treeWorld");
    const label = document.getElementById("treeZoomLabel");
    if (world) {
      world.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    }
    if (label) {
      label.textContent = `${Math.round(zoom * 100)}%`;
    }
  }

  function clampPan() {
    const vp = document.getElementById("treeViewport");
    if (!vp) return;
    const vw = vp.clientWidth || 700;
    const vh = vp.clientHeight || 420;
    const scaledW = WORLD_W * zoom;
    const scaledH = WORLD_H * zoom;
    const pad = 160;
    panX = Math.max(vw - scaledW - pad, Math.min(pad, panX));
    panY = Math.max(vh - scaledH - pad, Math.min(pad, panY));
  }

  function centerOnNode(nodeId) {
    const vp = document.getElementById("treeViewport");
    const target = getNode(nodeId) || getNode("jetpack_unlock");
    if (!vp || !target) return;
    const vw = vp.clientWidth || 700;
    const vh = vp.clientHeight || 420;
    panX = vw / 2 - target.x * zoom;
    panY = vh / 2 - target.y * zoom;
    clampPan();
    applyTransform();
    if (window.StoryTutorial && window.GameMain && window.GameMain.getState) {
      window.StoryTutorial.updateUI(window.GameMain.getState());
    }
  }

  function adjustZoom(delta) {
    const vp = document.getElementById("treeViewport");
    const oldZoom = zoom;
    zoom = Math.max(0.55, Math.min(1.25, +(zoom + delta).toFixed(2)));
    if (vp) {
      const cx = (vp.clientWidth || 700) / 2;
      const cy = (vp.clientHeight || 420) / 2;
      const wx = (cx - panX) / oldZoom;
      const wy = (cy - panY) / oldZoom;
      panX = cx - wx * zoom;
      panY = cy - wy * zoom;
    }
    clampPan();
    applyTransform();
  }

  function initPanControls() {
    const vp = document.getElementById("treeViewport");
    if (!vp) return;

    vp.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".tree-nav-controls")) return;
      if (window.CraftUI && window.CraftUI.isDragging && window.CraftUI.isDragging()) return;
      isPanning = true;
      panMoved = false;
      panPointerId = e.pointerId;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panOriginX = panX;
      panOriginY = panY;
      vp.classList.add("panning");
    });

    window.addEventListener("pointermove", (e) => {
      if (!isPanning || e.pointerId !== panPointerId) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      if (Math.hypot(dx, dy) > 8) panMoved = true;
      panX = panOriginX + dx;
      panY = panOriginY + dy;
      clampPan();
      applyTransform();
    });

    function endPan(e) {
      if (!isPanning || (e && e.pointerId !== panPointerId)) return;
      isPanning = false;
      panPointerId = null;
      vp.classList.remove("panning");
      setTimeout(() => { panMoved = false; }, 0);
    }

    window.addEventListener("pointerup", endPan);
    window.addEventListener("pointercancel", endPan);
    window.addEventListener("blur", () => endPan(null));

    vp.addEventListener("wheel", (e) => {
      e.preventDefault();
      adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
    }, { passive: false });

    const btnIn = document.getElementById("btnTreeZoomIn");
    const btnOut = document.getElementById("btnTreeZoomOut");
    const btnCenter = document.getElementById("btnTreeCenter");
    if (btnIn) btnIn.addEventListener("click", () => adjustZoom(0.12));
    if (btnOut) btnOut.addEventListener("click", () => adjustZoom(-0.12));
    if (btnCenter) btnCenter.addEventListener("click", () => centerOnNode("jetpack_unlock"));
  }

  let lastUnlockedId = null;

  function tryUnlockNodeById(nodeId, formulaIndex, gameState, onUnlocked) {
    const node = getNode(nodeId);
    if (!node) return false;
    selectedId = nodeId;

    if (node.unlocked) {
      window.GameMain.showToast("이미 해금된 업그레이드입니다.");
      render();
      return false;
    }
    if (!isAvailable(node)) {
      window.GameMain.showToast(`🔒 선행(인접) 노드를 먼저 해금해야 [${node.title}] 노드를 열 수 있습니다.`);
      render();
      return false;
    }

    const entry = gameState.ownedFormulas[formulaIndex];
    if (!entry) return false;

    const normOwned = window.MathEngine.normalizeFormula(entry.formula);
    const normReq = window.MathEngine.normalizeFormula(node.req);

    if (normOwned !== normReq) {
      window.GameMain.showToast(`❌ 식 불일치! [${node.title}] 노드는 [${node.req}] 식이 필요합니다.`);
      render();
      return false;
    }

    gameState.ownedFormulas.splice(formulaIndex, 1);
    node.unlocked = true;
    lastUnlockedId = node.id;
    onUnlocked(node);
    render();
    setTimeout(() => {
      if (lastUnlockedId === node.id) lastUnlockedId = null;
    }, 500);
    return true;
  }

  function tryUnlockWithFormula(formulaIndex, gameState, onUnlocked) {
    return tryUnlockNodeById(selectedId, formulaIndex, gameState, onUnlocked);
  }

  function render() {
    const layer = document.getElementById("treeNodesLayer");
    const svg = document.getElementById("treeLinesSvg");
    if (!layer || !svg) return;

    if (!initializedView) {
      initializedView = true;
      requestAnimationFrame(() => centerOnNode("jetpack_unlock"));
    }

    layer.innerHTML = "";
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${WORLD_W} ${WORLD_H}`);

    NODES.forEach((node) => {
      node.parents.forEach((pid) => {
        const parent = getNode(pid);
        if (!parent) return;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", String(parent.x));
        line.setAttribute("y1", String(parent.y));
        line.setAttribute("x2", String(node.x));
        line.setAttribute("y2", String(node.y));
        line.setAttribute("stroke", node.unlocked ? "#10b981" : isAvailable(node) ? "#38bdf8" : "#334155");
        line.setAttribute("stroke-width", node.unlocked ? "5" : isAvailable(node) ? "3.5" : "2.5");
        svg.appendChild(line);
      });
    });

    NODES.forEach((node) => {
      const avail = isAvailable(node);
      const div = document.createElement("div");
      div.className = `tree-node branch-${node.branch} ${node.id === "jetpack_unlock" ? "center-node" : ""} ${
        node.unlocked ? "unlocked" : avail ? "available" : "locked"
      } ${node.id === selectedId ? "selected" : ""} ${node.id === lastUnlockedId ? "just-unlocked" : ""}`;
      div.dataset.nodeId = node.id;
      div.style.left = `${node.x}px`;
      div.style.top = `${node.y}px`;
      div.innerHTML = `
        <span class="node-tag">${node.branchLabel}</span>
        <div class="node-title">${node.title}</div>
        <span class="node-cost">${node.unlocked ? "✓ 완료" : node.req}</span>
      `;
      div.addEventListener("click", () => {
        if (panMoved) return;
        selectNode(node.id);
      });
      layer.appendChild(div);
    });

    const progEl = document.getElementById("inspProgress");
    if (progEl) {
      progEl.textContent = `해금 ${getUnlockedCount()}/${NODES.length}`;
    }

    const sel = getSelectedNode();
    if (sel) {
      document.getElementById("inspBranch").textContent = sel.branchLabel;
      document.getElementById("inspTitle").textContent = sel.title;
      document.getElementById("inspDesc").textContent = sel.desc;
      document.getElementById("inspReq").textContent = sel.req;
      const st = document.getElementById("inspStatus");
      if (sel.unlocked) {
        st.textContent = "해금 완료";
        st.style.background = "#065f46";
        st.style.color = "#a7f3d0";
      } else if (isAvailable(sel)) {
        st.textContent = "해금 가능 (식 드래그 투입)";
        st.style.background = "#0369a1";
        st.style.color = "#e0f2fe";
      } else {
        st.textContent = "선행 노드 필요";
        st.style.background = "#1e293b";
        st.style.color = "#94a3b8";
      }
    }
    applyTransform();
  }

  function setUnlockedIds(ids) {
    const idSet = new Set(Array.isArray(ids) ? ids : []);
    NODES.forEach((n) => {
      n.unlocked = idSet.has(n.id);
    });
    selectedId = "jetpack_unlock";
    initializedView = false;
    render();
  }

  return {
    NODES,
    getNode,
    getUnlockedCount,
    setUnlockedIds,
    resetAll,
    isAvailable,
    getSelectedNode,
    tryUnlockNodeById,
    tryUnlockWithFormula,
    initPanControls,
    centerOnNode,
    render,
  };
})();
