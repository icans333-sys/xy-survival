// 식 제작 공간 + 업그레이드 트리 오른쪽 보유 식 목록 (왼쪽 인접 노드로 드래그 투입)
// v11 수정:
// - getGameState() 콜백으로 항상 현재 판의 최신 gameState를 참조 (재시작 후 제작/드래그 먹통 버그 완전 수정)
// - returnAllSlotItems()로 제작 공간 이탈 시 슬롯에 남아 있는 재료/식 자동 반환
// - 식 완성 시 CodexScore.onFormulaCrafted() 호출로 도감 등록 · 신규 점수 · 마일스톤 보상 연계
window.CraftUI = (function () {
  const MAX_FORMULAS = 12;

  const zones = {
    add: { slotA: null, slotB: null, pending: null, pendingIngredients: [] },
    mul: { slotA: null, slotB: null, pending: null, pendingIngredients: [] },
  };

  let getStateFn = null;
  let draggingItem = null; // { kind: 'mat'|'formula'|'tree_formula', ... }
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  let hoveredDropEl = null;

  function isDragging() {
    return draggingItem !== null;
  }

  function returnItemToInventory(item, gameState) {
    if (!item || !gameState) return;
    if (item.kind === "mat") {
      gameState.materials[item.value] = (gameState.materials[item.value] || 0) + 1;
    } else if (item.kind === "formula") {
      gameState.ownedFormulas.push({
        formula: item.value,
        ingredients: [...item.ingredients],
      });
    }
  }

  function returnAllSlotItems(gameState) {
    clearZone("add", gameState);
    clearZone("mul", gameState);
  }

  function resetZonesWithoutReturn() {
    zones.add = { slotA: null, slotB: null, pending: null, pendingIngredients: [] };
    zones.mul = { slotA: null, slotB: null, pending: null, pendingIngredients: [] };
    clearHoverClasses();
    draggingItem = null;
    dragPointerId = null;
    hoveredDropEl = null;
    const ghost = document.getElementById("dragGhost");
    if (ghost) ghost.classList.add("hidden");
    const vp = document.getElementById("treeViewport");
    if (vp) vp.classList.remove("dragging-formula");
  }

  function clearHoverClasses() {
    if (hoveredDropEl) {
      hoveredDropEl.classList.remove("drag-over", "drop-match", "drop-mismatch", "drop-locked");
      hoveredDropEl = null;
    }
  }

  function init(getGameState, onStateChanged) {
    getStateFn = getGameState;

    ["add", "mul"].forEach((z) => {
      ["A", "B"].forEach((s) => {
        const el = document.getElementById(`${z}Slot${s}`);
        el.addEventListener("click", () => {
          const gs = getStateFn();
          const prop = s === "A" ? "slotA" : "slotB";
          const item = zones[z][prop];
          if (item) {
            returnItemToInventory(item, gs);
            zones[z][prop] = null;
            render(gs);
          }
        });
      });
    });

    document.getElementById("btnClearAdd").addEventListener("click", () => {
      const gs = getStateFn();
      clearZone("add", gs);
      render(gs);
    });

    document.getElementById("btnClearMul").addEventListener("click", () => {
      const gs = getStateFn();
      clearZone("mul", gs);
      render(gs);
    });

    document.getElementById("btnCreateAdd").addEventListener("click", () => {
      finalizeFormula("add", getStateFn(), onStateChanged);
    });

    document.getElementById("btnCreateMul").addEventListener("click", () => {
      finalizeFormula("mul", getStateFn(), onStateChanged);
    });

    window.addEventListener("pointermove", (e) => {
      if (!draggingItem || e.pointerId !== dragPointerId) return;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 10) {
        dragMoved = true;
      }

      const ghost = document.getElementById("dragGhost");
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;

      const target = document.elementFromPoint(e.clientX, e.clientY);
      let nextHover = null;
      let nextClass = "drag-over";

      if (draggingItem.kind === "tree_formula") {
        const nodeEl = target ? target.closest(".tree-node") : null;
        const repairBtn = target ? target.closest("#btnRepairBase") : null;

        if (nodeEl) {
          nextHover = nodeEl;
          const node = window.UpgradeTree.getNode(nodeEl.dataset.nodeId);
          if (!node || node.unlocked || !window.UpgradeTree.isAvailable(node)) {
            nextClass = "drop-locked";
          } else {
            const normOwned = window.MathEngine.normalizeFormula(draggingItem.label);
            const normReq = window.MathEngine.normalizeFormula(node.req);
            nextClass = normOwned === normReq ? "drop-match" : "drop-mismatch";
          }
        } else if (repairBtn) {
          nextHover = repairBtn;
          const normOwned = window.MathEngine.normalizeFormula(draggingItem.label);
          const normRepair = window.MathEngine.normalizeFormula("x + y");
          nextClass = normOwned === normRepair ? "drop-match" : "drop-mismatch";
        }
      } else {
        nextHover = target ? target.closest(".drop-slot") : null;
        nextClass = "drag-over";
      }

      if (hoveredDropEl !== nextHover) {
        clearHoverClasses();
        hoveredDropEl = nextHover;
        if (hoveredDropEl) hoveredDropEl.classList.add(nextClass);
      } else if (hoveredDropEl) {
        hoveredDropEl.classList.remove("drag-over", "drop-match", "drop-mismatch", "drop-locked");
        hoveredDropEl.classList.add(nextClass);
      }
    });

    function finishDrag(e, cancelled) {
      if (!draggingItem || e.pointerId !== dragPointerId) return;
      const gs = getStateFn();
      const ghost = document.getElementById("dragGhost");
      ghost.classList.add("hidden");

      const vp = document.getElementById("treeViewport");
      if (vp) vp.classList.remove("dragging-formula");

      clearHoverClasses();

      const item = draggingItem;
      const wasMoved = dragMoved;
      draggingItem = null;
      dragPointerId = null;

      if (!cancelled) {
        const target = document.elementFromPoint(e.clientX, e.clientY);

        if (item.kind === "tree_formula") {
          const nodeEl = target ? target.closest(".tree-node") : null;
          const repairBtn = target ? target.closest("#btnRepairBase") : null;
          if (nodeEl) {
            window.UpgradeTree.tryUnlockNodeById(
              nodeEl.dataset.nodeId,
              item.formulaIdx,
              gs,
              (unlockedNode) => window.GameMain.onNodeUnlocked(unlockedNode)
            );
          } else if (repairBtn) {
            window.GameMain.tryRepairBaseWithFormula(item.formulaIdx);
          } else if (!wasMoved) {
            window.GameMain.showToast("💡 식을 왼쪽의 해금 가능한(인접) 노드로 드래그해 놓으세요!");
          }
          renderSidebarList(gs);
          return;
        }

        const slotEl = target ? target.closest(".drop-slot") : null;
        const zoneCard = target ? target.closest(".op-zone-card") : null;

        if (slotEl) {
          placeDraggedIntoSlot(item, slotEl.dataset.zone, slotEl.dataset.slot, gs);
        } else if (zoneCard) {
          const z = zoneCard.id === "zoneAddCard" ? "add" : "mul";
          const targetSlot = !zones[z].slotA ? "A" : !zones[z].slotB ? "B" : "A";
          placeDraggedIntoSlot(item, z, targetSlot, gs);
        }
      }

      render(gs);
    }

    window.addEventListener("pointerup", (e) => finishDrag(e, false));
    window.addEventListener("pointercancel", (e) => finishDrag(e, true));
    window.addEventListener("blur", () => {
      if (!draggingItem) return;
      const ghost = document.getElementById("dragGhost");
      if (ghost) ghost.classList.add("hidden");
      const vp = document.getElementById("treeViewport");
      if (vp) vp.classList.remove("dragging-formula");
      clearHoverClasses();
      draggingItem = null;
      dragPointerId = null;
    });
  }

  function placeDraggedIntoSlot(dragItem, zoneName, slotLetter, gameState) {
    const zObj = zones[zoneName];
    const prop = slotLetter === "A" ? "slotA" : "slotB";

    if (dragItem.kind === "mat") {
      const k = dragItem.key;
      if ((gameState.materials[k] || 0) <= 0) return;
      if (zObj[prop]) returnItemToInventory(zObj[prop], gameState);
      zObj[prop] = { kind: "mat", value: k, ingredients: [k] };
      gameState.materials[k] -= 1;
    } else if (dragItem.kind === "formula") {
      const idx = dragItem.formulaIdx;
      const entry = gameState.ownedFormulas[idx];
      if (!entry) return;
      if (zObj[prop]) returnItemToInventory(zObj[prop], gameState);
      gameState.ownedFormulas.splice(idx, 1);
      zObj[prop] = {
        kind: "formula",
        value: entry.formula,
        ingredients: [...entry.ingredients],
      };
    }
  }

  function clearZone(zoneName, gameState) {
    const zObj = zones[zoneName];
    if (zObj.slotA) {
      returnItemToInventory(zObj.slotA, gameState);
      zObj.slotA = null;
    }
    if (zObj.slotB) {
      returnItemToInventory(zObj.slotB, gameState);
      zObj.slotB = null;
    }
    zObj.pending = null;
    zObj.pendingIngredients = [];
  }

  function salvageFormula(idx, gameState) {
    const entry = gameState.ownedFormulas[idx];
    if (!entry) return;
    gameState.ownedFormulas.splice(idx, 1);
    if (entry.ingredients && entry.ingredients.length > 0) {
      entry.ingredients.forEach((mat) => {
        gameState.materials[mat] = (gameState.materials[mat] || 0) + 1;
      });
      window.GameMain.showToast(`♻️ [${entry.formula}] 식을 원래 재료(${entry.ingredients.join(", ")})로 분해했습니다.`);
    } else {
      window.GameMain.showToast(`🗑️ [${entry.formula}] 식을 목록에서 제거했습니다.`);
    }
    render(gameState);
    if (window.StoryTutorial) {
      window.StoryTutorial.onFormulaSalvaged(gameState);
    }
    if (window.GameMain && window.GameMain.saveProgress) {
      window.GameMain.saveProgress();
    }
  }

  function finalizeFormula(zoneName, gameState, onStateChanged) {
    const zObj = zones[zoneName];
    if (!zObj.pending) return;
    if (window.StoryTutorial) {
      const check = window.StoryTutorial.validateCraftAttempt(gameState, zoneName, zObj.pending);
      if (!check.ok) {
        window.GameMain.showToast(check.msg);
        return;
      }
    }
    if (gameState.ownedFormulas.length >= MAX_FORMULAS) {
      window.GameMain.showToast(`보유 식 목록(최대 ${MAX_FORMULAS}개)이 가득 찼습니다.`);
      return;
    }
    const created = zObj.pending;
    gameState.ownedFormulas.push({
      formula: created,
      ingredients: [...zObj.pendingIngredients],
    });
    gameState.totalCrafted += 1;
    zObj.slotA = null;
    zObj.slotB = null;
    zObj.pending = null;
    zObj.pendingIngredients = [];

    // 도감 등록 & 최초 발견 점수 & 마일스톤 보상 체크
    const codexRes = window.CodexScore.onFormulaCrafted(created, gameState, (ms) => {
      window.GameMain.onCodexMilestone(ms);
    });

    if (codexRes.unlockedMilestones.length > 0) {
      const ms = codexRes.unlockedMilestones[codexRes.unlockedMilestones.length - 1];
      window.GameMain.showToast(`🌟 도감 ${ms.count}종 달성! [${ms.title}] 해금 (+${codexRes.points + ms.bonusScore}점)`);
    } else if (codexRes.isNew) {
      window.GameMain.showToast(`📖 도감 NEW! 식 [${created}] 최초 발견 (+${codexRes.points}점)`);
    } else {
      window.GameMain.showToast(`식 [${created}] 완성! 보유 식 목록에 담겼습니다.`);
    }

    onStateChanged();
    if (window.StoryTutorial) {
      window.StoryTutorial.onFormulaCrafted(gameState, zoneName, created);
    }
    if (window.GameMain && window.GameMain.saveProgress) {
      window.GameMain.saveProgress();
    }
  }

  function updateZoneUI(zoneName) {
    const zObj = zones[zoneName];
    const sA = document.getElementById(`${zoneName}SlotA`);
    const sB = document.getElementById(`${zoneName}SlotB`);
    const prev = document.getElementById(`${zoneName}ResultPreview`);
    const fb = document.getElementById(`${zoneName}Feedback`);
    const btn = document.getElementById(`btnCreate${zoneName === "add" ? "Add" : "Mul"}`);

    sA.textContent = zObj.slotA ? zObj.slotA.value : "항 1 드롭";
    sA.classList.toggle("filled", Boolean(zObj.slotA));
    sB.textContent = zObj.slotB ? zObj.slotB.value : "항 2 드롭";
    sB.classList.toggle("filled", Boolean(zObj.slotB));

    if (!zObj.slotA || !zObj.slotB) {
      zObj.pending = null;
      zObj.pendingIngredients = [];
      prev.textContent = "?";
      fb.textContent =
        zoneName === "add"
          ? "재료(-1 포함)나 완성된 식을 덧셈 영역에 드래그해 넣으세요."
          : "재료(-1 포함)나 단항식·다항식(상수×)을 곱셈 영역에 드래그해 넣으세요.";
      btn.disabled = true;
      return;
    }

    const res =
      zoneName === "add"
        ? window.MathEngine.combineAdd(zObj.slotA.value, zObj.slotB.value)
        : window.MathEngine.combineMul(zObj.slotA.value, zObj.slotB.value);

    if (res.ok) {
      zObj.pending = res.formula;
      zObj.pendingIngredients = [...zObj.slotA.ingredients, ...zObj.slotB.ingredients];
      prev.textContent = res.formula;
      fb.textContent = res.note;
      btn.disabled = false;
    } else {
      zObj.pending = null;
      zObj.pendingIngredients = [];
      prev.textContent = "!";
      fb.textContent = res.error;
      btn.disabled = true;
    }
  }

  function startGhostDrag(e, item) {
    draggingItem = item;
    dragPointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragMoved = false;
    const ghost = document.getElementById("dragGhost");
    ghost.textContent = item.label;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    ghost.classList.remove("hidden");

    if (item.kind === "tree_formula") {
      const vp = document.getElementById("treeViewport");
      if (vp) vp.classList.add("dragging-formula");
    }
  }

  function render(gameState) {
    const grid = document.getElementById("materialGrid");
    if (grid) {
      grid.innerHTML = "";
      const order = ["x", "y", "2", "3", "-1"];
      order.forEach((k) => {
        const cnt = gameState.materials[k] || 0;
        const isNeg = k === "-1";
        const isVar = /^[a-z]/.test(k);
        const card = document.createElement("div");
        card.className = `mat-card ${isNeg ? "neg-card" : isVar ? "var-card" : "num-card"} ${cnt <= 0 ? "empty" : ""}`;
        card.innerHTML = `<span class="mat-sym">${k}</span><span class="mat-cnt">${isNeg ? `음수 ${cnt}개` : `보유 ${cnt}개`}</span>`;

        if (cnt > 0) {
          card.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            startGhostDrag(e, { kind: "mat", key: k, label: k });
          });
        }
        grid.appendChild(card);
      });
    }

    const fGrid = document.getElementById("craftOwnedFormulaGrid");
    if (fGrid) {
      fGrid.innerHTML = "";
      if (gameState.ownedFormulas.length === 0) {
        const msg = document.createElement("div");
        msg.style.cssText = "grid-column: 1 / -1; font-size: 11px; color: #64748b; padding: 8px 4px;";
        msg.textContent = "아직 만든 식이 없습니다. 위 재료(-1 포함)를 덧셈·곱셈 슬롯에 끌어다 놓아 보세요.";
        fGrid.appendChild(msg);
      } else {
        gameState.ownedFormulas.forEach((entry, idx) => {
          const card = document.createElement("div");
          card.className = "mat-card formula-card";
          card.dataset.formulaIdx = String(idx);
          card.innerHTML = `<span class="mat-sym" style="font-size:17px;">${entry.formula}</span>`;

          const btnDel = document.createElement("button");
          btnDel.type = "button";
          btnDel.className = "btn-salvage";
          btnDel.textContent = "♻️ 분해";
          btnDel.addEventListener("pointerdown", (e) => e.stopPropagation());
          btnDel.addEventListener("click", (e) => {
            e.stopPropagation();
            salvageFormula(idx, gameState);
          });
          card.appendChild(btnDel);

          card.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            startGhostDrag(e, { kind: "formula", formulaIdx: idx, label: entry.formula });
          });
          fGrid.appendChild(card);
        });
      }
    }

    updateZoneUI("add");
    updateZoneUI("mul");
    renderSidebarList(gameState);
    if (window.StoryTutorial) window.StoryTutorial.updateUI(gameState);
  }

  function renderSidebarList(gameState) {
    const list = document.getElementById("ownedFormulaList");
    const badge = document.getElementById("formulaCountBadge");
    if (!list || !badge) return;

    badge.textContent = `${gameState.ownedFormulas.length}/${MAX_FORMULAS}`;
    list.innerHTML = "";

    const selNode = window.UpgradeTree.getSelectedNode();
    const reqNorm = selNode ? window.MathEngine.normalizeFormula(selNode.req) : "";

    if (gameState.ownedFormulas.length === 0) {
      const empty = document.createElement("div");
      empty.style.cssText = "font-size:12px; color:#64748b; text-align:center; padding:18px 6px; white-space:pre-line;";
      empty.textContent = "보유한 식이 없습니다.\n제작 공간에서 식을 만들어 보세요.";
      list.appendChild(empty);
      return;
    }

    gameState.ownedFormulas.forEach((entry, idx) => {
      const isMatch =
        selNode &&
        !selNode.unlocked &&
        window.UpgradeTree.isAvailable(selNode) &&
        window.MathEngine.normalizeFormula(entry.formula) === reqNorm;

      const chip = document.createElement("div");
      chip.className = `formula-chip ${isMatch ? "match" : ""}`;
      chip.dataset.formulaIdx = String(idx);
      chip.innerHTML = `<span>${entry.formula}</span><span class="use-tag">${isMatch ? "드래그!" : "드래그"}</span>`;

      chip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        startGhostDrag(e, { kind: "tree_formula", formulaIdx: idx, label: entry.formula });
      });

      list.appendChild(chip);
    });
  }

  function getSlotItemsSnapshot() {
    const items = [];
    ["add", "mul"].forEach((z) => {
      if (zones[z].slotA) items.push(zones[z].slotA);
      if (zones[z].slotB) items.push(zones[z].slotB);
    });
    return items;
  }

  return { init, render, renderSidebarList, returnAllSlotItems, resetZonesWithoutReturn, getSlotItemsSnapshot, isDragging };
})();
