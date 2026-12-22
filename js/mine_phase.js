// 지하 채굴 씬 v5:
// 1) 시야 규칙: 탐지기 해금 전에는 '바로 인접 1칸 블록'에만 정체가 보임 (먼 벽은 모두 정체불명 암흑 암석)
// 2) 광물 탐지기 (테라리아 탐광자 물약 방식): 어둠을 다 밝히지 않고, 범위 내 광석/음수 코어/보물상자만 반짝임!
// 3) 블록 파괴 시간(연속 DPS): 흙 ~0.8초, 일반 암석 ~1.4초, 광석 ~1.6~2.45초, -1 블록 ~2.15~3.0초, 보물상자 ~2.7초
//    -> 드릴 출력 업그레이드(I→II→III) 체감 극대화 + 진행 게이지/크랙/미세 흔들림 연출
// 4) 제트팩 연료 v6: 초기 연속 ~0.56초 분사 + 중력 1100 + 착지 지연(0.28s) + 고갈 시 25% 재충전 락
window.MinePhase = (function () {
  const COLS = 32;
  const ROWS = 28;
  const TILE = 44;

  let grid = [];
  let seenBlocks = []; // 실제로 인접(1칸)하여 정체를 확인한 블록 기억
  let visitedAir = []; // 지나갔거나 뚫은 빈 공간
  let particles = [];
  let popups = [];
  let lootCollected = {};
  let mineTimer = 40;
  let finished = false;

  let activeTarget = null; // { r, c, wobble }
  let sparkTimer = 0;

  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 28,
    h: 34,
    grounded: false,
    fuel: 25,
    maxFuel: 25,
    rechargeDelay: 0,
    refuelLocked: false,
  };

  function start(gameState) {
    mineTimer = gameState.stats.mineDuration;
    finished = false;
    lootCollected = {};
    particles = [];
    popups = [];
    activeTarget = null;
    sparkTimer = 0;

    player.maxFuel = gameState.stats.maxFuel;
    player.fuel = player.maxFuel;
    player.rechargeDelay = 0;
    player.refuelLocked = false;

    grid = [];
    seenBlocks = [];
    visitedAir = [];

    // v10 밸런스 가중치: 26노드 트리 요구 비율(x:37%, 2:23%, y:15%, 3:15%, -1:11%)에 맞춤
    const basePool = ["x", "x", "x", "x", "x", "2", "2", "2", "y", "y", "3", "3"];
    const hasMag = gameState.stats.hasNegMagnet;
    const midCol = Math.floor(COLS / 2);

    for (let r = 0; r < ROWS; r++) {
      const row = [];
      const seenRow = [];
      const airRow = [];
      for (let c = 0; c < COLS; c++) {
        seenRow.push(r < 3);
        airRow.push(r < 3);

        if (r < 3) {
          row.push(null);
          continue;
        }
        if (c === 0 || c === COLS - 1 || r === ROWS - 1) {
          row.push({ type: "bedrock", hp: 9999, maxHp: 9999, label: "" });
          continue;
        }

        // 입구 바로 아래는 파기 쉬운 표토 흙
        const isEntrance = r === 3 && Math.abs(c - midCol) <= 1;
        if (isEntrance) {
          row.push({ type: "dirt", hp: 0.8, maxHp: 0.8, label: "" });
          continue;
        }

        const nearStart = r >= 4 && r <= 6 && Math.abs(c - midCol) <= 3;
        const isDeep = r > 14;
        const chestChance = isDeep ? (hasMag ? 0.075 : 0.060) : (hasMag ? 0.042 : 0.030);
        const negChance = isDeep ? (hasMag ? 0.095 : 0.065) : (hasMag ? 0.065 : 0.040);
        const oreChance = isDeep ? 0.34 : (nearStart ? 0.36 : 0.28);
        const roll = Math.random();

        if (roll < chestChance) {
          if (r >= 5) {
            row.push({ type: "chest", hp: 2.7, maxHp: 2.7, label: "🎁", rich: isDeep });
          } else {
            // r === 4에서는 상자 확률이 -1로 새지 않도록 일반 흙으로 처리
            row.push({ type: "dirt", hp: 0.8, maxHp: 0.8, label: "" });
          }
        } else if (roll < chestChance + negChance) {
          const hp = isDeep ? 3.0 : 2.15;
          row.push({ type: "neg", hp, maxHp: hp, label: "-1", rich: false });
        } else if (roll < chestChance + negChance + oreChance) {
          const sym = basePool[Math.floor(Math.random() * basePool.length)];
          const isVar = /^[a-z]/.test(sym);
          const hp = isDeep ? 2.45 : 1.6;
          // 심층(r > 14) 일반 광석은 고순도 광맥(×2 드롭)!
          row.push({ type: isVar ? "var" : "num", hp, maxHp: hp, label: sym, rich: isDeep });
        } else if (isDeep) {
          row.push({ type: "deep_stone", hp: 2.3, maxHp: 2.3, label: "" });
        } else if (r > 7 && Math.random() < 0.45) {
          row.push({ type: "stone", hp: 1.4, maxHp: 1.4, label: "" });
        } else {
          row.push({ type: "dirt", hp: 0.8, maxHp: 0.8, label: "" });
        }
      }
      grid.push(row);
      seenBlocks.push(seenRow);
      visitedAir.push(airRow);
    }

    player.x = midCol * TILE + TILE / 2;
    player.y = 2 * TILE + 12;
    player.vx = 0;
    player.vy = 0;
    revealImmediateNeighbors();
    updateHud(gameState);
  }

  // 오직 플레이어와 바로 인접한 1칸 블록(8방향)에만 정체를 확인·기록!
  function revealImmediateNeighbors() {
    const pCol = Math.floor(player.x / TILE);
    const pRow = Math.floor(player.y / TILE);

    for (let r = Math.max(0, pRow - 1); r <= Math.min(ROWS - 1, pRow + 1); r++) {
      for (let c = Math.max(0, pCol - 1); c <= Math.min(COLS - 1, pCol + 1); c++) {
        seenBlocks[r][c] = true;
        if (!grid[r][c]) {
          visitedAir[r][c] = true;
        }
      }
    }
  }

  function spawnDebris(wx, wy, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 105;
      particles.push({
        x: wx,
        y: wy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        color,
        size: 3 + Math.random() * 3,
        life: 0.3 + Math.random() * 0.25,
      });
    }
  }

  function addLootItem(key, count) {
    lootCollected[key] = (lootCollected[key] || 0) + count;
  }

  function getDetectorLabel(stats) {
    if (stats.detectorTier >= 3) return "Lv.3 보물·음수(11칸)";
    if (stats.detectorTier === 2) return "Lv.2 탐광자(8칸)";
    if (stats.detectorTier === 1) return "Lv.1 탐광자(5칸)";
    return "미장착 (인접 1칸)";
  }

  function updateHud(gameState) {
    const timerBox = document.getElementById("timerBox");
    document.getElementById("timerVal").textContent = `${Math.ceil(mineTimer)}s`;
    if (timerBox) timerBox.classList.toggle("low-time", mineTimer <= 10);

    const depthEl = document.getElementById("hudMineDepth");
    if (depthEl) {
      const depthRow = Math.max(0, Math.floor(player.y / TILE) - 2);
      depthEl.textContent = depthRow > 12 ? `-${depthRow * 2}m (심층×2)` : `-${depthRow * 2}m`;
      depthEl.style.color = depthRow > 12 ? "#fde047" : "#e2e8f0";
    }
    document.getElementById("hudMineDmg").textContent = gameState.stats.mineDps.toFixed(2);
    document.getElementById("hudMineFuel").textContent = `${Math.round((player.fuel / player.maxFuel) * 100)}%${player.refuelLocked ? " (충전 중)" : ""}`;
    document.getElementById("hudMineDetector").textContent = getDetectorLabel(gameState.stats);

    const entries = Object.entries(lootCollected);
    document.getElementById("hudMineLoot").textContent =
      entries.length === 0 ? "없음" : entries.map(([k, v]) => `${k === "-1" ? "(-1)" : k}×${v}`).join(", ");
  }

  function update(dt, input, gameState, onFinish) {
    if (finished) return;
    mineTimer -= dt;
    if (mineTimer <= 0) {
      mineTimer = 0;
      finished = true;
      updateHud(gameState);
      onFinish(lootCollected);
      return;
    }

    const moveSpeed = 195;
    player.vx = input.jx * moveSpeed;

    // 제트팩 v6 (초기 연료 25, 소모 45/s -> 연속 약 0.56초 분사, 중력 1100으로 붕 뜨지 않게 조정)
    const thrustAccel = gameState.stats.hasJetpackBoost ? 1800 : 1650;
    const maxRise = gameState.stats.hasJetpackBoost ? -270 : -220;
    const burnPerSec = gameState.stats.hasJetpackBoost ? 35 : 45;

    if (input.jetpackJustPressed && player.grounded) {
      player.vy = -335;
      player.grounded = false;
    } else if (input.jetpackHeld && player.fuel > 0 && !player.refuelLocked) {
      player.vy -= thrustAccel * dt;
      if (player.vy < maxRise) player.vy = maxRise;
      player.fuel = Math.max(0, player.fuel - burnPerSec * dt);
      if (window.StoryTutorial) window.StoryTutorial.onMineJetpackUsed(gameState);
      if (player.fuel <= 0) {
        player.refuelLocked = true;
      }
    }

    player.vy += 1100 * dt;
    if (player.vy > 520) player.vy = 520;

    player.x += player.vx * dt;
    player.x = Math.max(TILE + player.w / 2, Math.min((COLS - 1) * TILE - player.w / 2, player.x));
    resolveCollisionX();

    const wasGrounded = player.grounded;
    player.grounded = false;
    player.y += player.vy * dt;
    if (player.y < player.h / 2 + 4) {
      player.y = player.h / 2 + 4;
      if (player.vy < 0) player.vy = 0;
    }
    resolveCollisionY();

    if (player.grounded) {
      if (!wasGrounded) {
        player.rechargeDelay = 0.28;
      }
      if (player.rechargeDelay > 0) {
        player.rechargeDelay = Math.max(0, player.rechargeDelay - dt);
      } else {
        const bonusRegen = gameState.stats.passiveFuelRegen ? 8 : 0;
        const rechargePerSec = 22 * gameState.stats.fuelChargeMult + bonusRegen;
        player.fuel = Math.min(player.maxFuel, player.fuel + rechargePerSec * dt);
        if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
          player.refuelLocked = false;
        }
      }
    } else if (gameState.stats.passiveFuelRegen && !input.jetpackHeld) {
      // 도감 30종 마일스톤: 공중에서 분사하지 않을 때도 서서히 자연 회복
      player.fuel = Math.min(player.maxFuel, player.fuel + 10 * dt);
      if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
        player.refuelLocked = false;
      }
    }

    revealImmediateNeighbors();

    // 연속 홀드 채굴 (테라리아/포트리스식 체감 파괴 시간 + 진행 게이지)
    let isDigging = false;
    if (Math.abs(input.jx) > 0.25 || Math.abs(input.jy) > 0.25) {
      const dirX = Math.abs(input.jx) >= Math.abs(input.jy) ? Math.sign(input.jx) : 0;
      const dirY = Math.abs(input.jy) > Math.abs(input.jx) ? Math.sign(input.jy) : 0;
      const targetCol = Math.floor((player.x + dirX * (player.w * 0.65)) / TILE);
      const targetRow = Math.floor((player.y + dirY * (player.h * 0.65)) / TILE);

      if (grid[targetRow] && grid[targetRow][targetCol]) {
        const block = grid[targetRow][targetCol];
        if (block.type !== "bedrock") {
          isDigging = true;
          seenBlocks[targetRow][targetCol] = true;
          activeTarget = { r: targetRow, c: targetCol };
          block.hp -= gameState.stats.mineDps * dt;

          const bx = targetCol * TILE + TILE / 2;
          const by = targetRow * TILE + TILE / 2;
          const pColor =
            block.type === "var"
              ? "#fb923c"
              : block.type === "num"
              ? "#34d399"
              : block.type === "neg"
              ? "#fb7185"
              : block.type === "chest"
              ? "#fde047"
              : "#a8a29e";

          sparkTimer -= dt;
          if (sparkTimer <= 0) {
            spawnDebris(bx, by, pColor, 2);
            sparkTimer = 0.16;
          }

          if (block.hp <= 0) {
            spawnDebris(bx, by, pColor, 10);
            gameState.totalBlocksMined += 1;
            if (window.StoryTutorial) window.StoryTutorial.onMineBlockBroken(gameState);

            if (block.type === "chest") {
              // 보물상자 가중치 (x:3, 2:2, y:1, 3:1, -1:1) — 심층 상자는 3개 드롭!
              const rewards = ["x", "x", "x", "2", "2", "y", "3", "-1"];
              const dropCount = block.rich ? 3 : 2;
              const fmtLoot = (v) => (v === "-1" ? "(-1)" : v);
              const picked = [];
              for (let i = 0; i < dropCount; i++) {
                const g = rewards[Math.floor(Math.random() * rewards.length)];
                addLootItem(g, 1);
                picked.push(fmtLoot(g));
              }
              const chestPts = block.rich ? 160 : 100;
              window.CodexScore.addScore(gameState, "mine", chestPts);
              popups.push({ x: bx, y: by - 8, text: `🎁 ${picked.join(", ")} (+${chestPts})`, color: "#fde047", life: 1.35 });
            } else if (block.label) {
              const bonus = (block.type === "neg" && gameState.stats.hasNegMagnet) ? 2 : (block.rich ? 2 : 1);
              addLootItem(block.label, bonus);
              const orePts = block.rich ? 60 : (block.type === "neg" ? 40 : 25);
              window.CodexScore.addScore(gameState, "mine", orePts);
              popups.push({
                x: bx,
                y: by - 8,
                text: `${block.type === "neg" ? "획득 -1" : `+${block.label}`}${bonus > 1 ? `×${bonus}` : ""} (+${orePts})`,
                color: block.rich ? "#fde047" : (block.type === "neg" ? "#fda4af" : "#f8fafc"),
                life: 1.15,
              });
            }
            grid[targetRow][targetCol] = null;
            visitedAir[targetRow][targetCol] = true;
            activeTarget = null;
            revealImmediateNeighbors();
          }
        }
      }
    }

    if (!isDigging) {
      activeTarget = null;
    }

    particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
    });
    particles = particles.filter((p) => p.life > 0);

    popups.forEach((pp) => {
      pp.y -= 28 * dt;
      pp.life -= dt;
    });
    popups = popups.filter((pp) => pp.life > 0);

    updateHud(gameState);
  }

  function resolveCollisionX() {
    const c0 = Math.floor((player.x - player.w / 2) / TILE);
    const c1 = Math.floor((player.x + player.w / 2) / TILE);
    const r0 = Math.floor((player.y - player.h / 2 + 3) / TILE);
    const r1 = Math.floor((player.y + player.h / 2 - 3) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (grid[r] && grid[r][c]) {
          if (player.vx > 0) player.x = c * TILE - player.w / 2;
          else if (player.vx < 0) player.x = (c + 1) * TILE + player.w / 2;
          player.vx = 0;
        }
      }
    }
  }

  function resolveCollisionY() {
    const c0 = Math.floor((player.x - player.w / 2 + 3) / TILE);
    const c1 = Math.floor((player.x + player.w / 2 - 3) / TILE);
    const r0 = Math.floor((player.y - player.h / 2) / TILE);
    const r1 = Math.floor((player.y + player.h / 2) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (grid[r] && grid[r][c]) {
          if (player.vy > 0) {
            player.y = r * TILE - player.h / 2;
            player.grounded = true;
          } else if (player.vy < 0) {
            player.y = (r + 1) * TILE + player.h / 2;
          }
          player.vy = 0;
        }
      }
    }
  }

  function render(ctx, W, H, input, gameState, time) {
    ctx.fillStyle = "#04060c";
    ctx.fillRect(0, 0, W, H);

    const camX = Math.max(0, Math.min(COLS * TILE - W, player.x - W / 2));
    const camY = Math.max(0, Math.min(ROWS * TILE - H, player.y - H * 0.45));
    const pCol = Math.floor(player.x / TILE);
    const pRow = Math.floor(player.y / TILE);

    const detTier = gameState.stats.detectorTier;
    const oreDetRadius = detTier >= 2 ? 8.2 : detTier === 1 ? 5.2 : 0;
    const rareDetRadius = detTier >= 3 ? 11.2 : 0;

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 지하 배경
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 3 * TILE, COLS * TILE, (ROWS - 3) * TILE);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const bx = c * TILE;
        const by = r * TILE;
        if (bx + TILE < camX || bx > camX + W || by + TILE < camY || by > camY + H) continue;

        const b = grid[r][c];
        const isAdjacentNow = Math.abs(r - pRow) <= 1 && Math.abs(c - pCol) <= 1;
        const isSeen = seenBlocks[r] && seenBlocks[r][c];
        const isVisitedAir = visitedAir[r] && visitedAir[r][c];
        const dist = Math.hypot(c + 0.5 - player.x / TILE, r + 0.5 - player.y / TILE);

        // 빈 공간(지상/파낸 굴)
        if (!b) {
          if (!isVisitedAir && r >= 3) {
            ctx.fillStyle = "#0b101b";
            ctx.fillRect(bx, by, TILE, TILE);
          } else if (r >= 3 && dist > 2.8) {
            ctx.fillStyle = "rgba(4, 6, 12, 0.42)";
            ctx.fillRect(bx, by, TILE, TILE);
          }
          continue;
        }

        // 아직 인접한 적 없는 블록 -> 정체(광석/상자/암석)는 숨기되 갈색 흙 블록으로 통일 표현!
        if (!isSeen && r >= 3) {
          const isDeepLayer = r > 14;
          ctx.fillStyle = isDeepLayer ? "#452615" : "#5a3319";
          ctx.fillRect(bx + 1, by + 1, TILE - 2, TILE - 2);
          ctx.fillStyle = isDeepLayer ? "#331b0e" : "#422411";
          ctx.fillRect(bx + 1, by + TILE - 4, TILE - 2, 3);
          ctx.fillStyle = isDeepLayer ? "rgba(110, 65, 38, 0.22)" : "rgba(145, 86, 46, 0.22)";
          ctx.fillRect(bx + 2, by + 2, TILE - 4, 3);
          ctx.strokeStyle = isDeepLayer ? "#2a150a" : "#381e0e";
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, TILE - 1, TILE - 1);

          // 테라리아 탐광자 물약 느낌: 어둠을 다 밝히지 않고 광석·상자 위치만 반짝임!
          const isOre = b.type === "var" || b.type === "num" || b.type === "neg" || b.type === "chest";
          const isRare = b.type === "neg" || b.type === "chest";
          const canSparkle =
            isOre &&
            ((oreDetRadius > 0 && dist <= oreDetRadius) || (rareDetRadius > 0 && isRare && dist <= rareDetRadius));

          if (canSparkle) {
            const phase = Math.sin(time * 5.2 + r * 1.7 + c * 2.3);
            const alpha = Math.max(0.18, 0.5 + 0.48 * phase);
            const gx = bx + TILE / 2;
            const gy = by + TILE / 2;

            // 광물별 은은한 빛 번짐 (글자나 종류는 직접 드러내지 않고 반짝임 힌트!)
            let glowRgb = "56, 189, 248";
            if (b.type === "chest") glowRgb = "253, 224, 71";
            else if (b.type === "neg") glowRgb = "251, 113, 133";
            else if (b.type === "var" && detTier >= 2) glowRgb = "251, 146, 60";
            else if (b.type === "num" && detTier >= 2) glowRgb = "52, 211, 153";

            const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 15);
            grad.addColorStop(0, `rgba(${glowRgb}, ${alpha})`);
            grad.addColorStop(1, `rgba(${glowRgb}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(gx, gy, 15, 0, Math.PI * 2);
            ctx.fill();

            // 십자 별빛 스파클
            if (phase > 0.15) {
              const arm = 5 + phase * 5;
              ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(gx - arm, gy);
              ctx.lineTo(gx + arm, gy);
              ctx.moveTo(gx, gy - arm);
              ctx.lineTo(gx, gy + arm);
              ctx.stroke();
            }
          }
          continue;
        }

        // 현재 타격 중인 블록 미세 떨림 연출
        let jx = 0;
        let jy = 0;
        const isBeingDug = activeTarget && activeTarget.r === r && activeTarget.c === c;
        if (isBeingDug) {
          jx = (Math.random() - 0.5) * 3;
          jy = (Math.random() - 0.5) * 3;
        }

        if (b.type === "bedrock") ctx.fillStyle = "#1e293b";
        else if (b.type === "dirt") ctx.fillStyle = "#78350f";
        else if (b.type === "stone") ctx.fillStyle = "#475569";
        else if (b.type === "deep_stone") ctx.fillStyle = "#334155";
        else if (b.type === "var") ctx.fillStyle = "#c2410c";
        else if (b.type === "num") ctx.fillStyle = "#047857";
        else if (b.type === "neg") ctx.fillStyle = "#be123c";
        else if (b.type === "chest") ctx.fillStyle = "#b45309";

        ctx.fillRect(bx + 1 + jx, by + 1 + jy, TILE - 2, TILE - 2);

        if (b.type === "chest" || b.rich) {
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = b.type === "chest" ? 2.5 : 2;
          ctx.strokeRect(bx + 2.5 + jx, by + 2.5 + jy, TILE - 5, TILE - 5);
        }

        // 발 디딜 턱 하이라이트
        if (r > 0 && !grid[r - 1][c]) {
          ctx.fillStyle = "rgba(255,255,255,0.28)";
          ctx.fillRect(bx + 1 + jx, by + 1 + jy, TILE - 2, 4);
        }

        // 크랙 단계 & 파괴 진행 바
        if (b.type !== "bedrock" && b.hp < b.maxHp) {
          const dmgRatio = Math.max(0, Math.min(1, 1 - b.hp / b.maxHp));
          ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx + 8 + jx, by + 8 + jy);
          ctx.lineTo(bx + 20 + jx, by + 22 + jy);
          if (dmgRatio >= 0.35) {
            ctx.lineTo(bx + 14 + jx, by + 36 + jy);
          }
          if (dmgRatio >= 0.65) {
            ctx.moveTo(bx + 34 + jx, by + 9 + jy);
            ctx.lineTo(bx + 22 + jx, by + 24 + jy);
            ctx.lineTo(bx + 34 + jx, by + 36 + jy);
          }
          ctx.stroke();

          // 블록 하단 파괴 진행도 바
          ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
          ctx.fillRect(bx + 4 + jx, by + TILE - 8 + jy, TILE - 8, 4);
          ctx.fillStyle = "#fde047";
          ctx.fillRect(bx + 4 + jx, by + TILE - 8 + jy, (TILE - 8) * dmgRatio, 4);
        }

        if (b.label) {
          ctx.fillStyle = "#fff";
          ctx.font = b.type === "neg" ? "bold 18px sans-serif" : "bold 20px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(b.label, bx + TILE / 2 + jx, by + TILE / 2 + jy);
          if (b.rich && (b.type === "var" || b.type === "num")) {
            ctx.fillStyle = "#fde047";
            ctx.font = "bold 10px sans-serif";
            ctx.textAlign = "right";
            ctx.fillText("×2", bx + TILE - 4 + jx, by + 10 + jy);
          }
        }

        // 이미 봤지만 지금 인접하지 않은 블록은 은은한 갈색 음영으로만 구분 (선명한 갈색 유지)
        if (r >= 3 && !isAdjacentNow) {
          ctx.fillStyle = "rgba(24, 12, 6, 0.30)";
          ctx.fillRect(bx + 1, by + 1, TILE - 2, TILE - 2);
        }
      }
    }

    // 파편 파티클
    particles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });

    const mineFacing = Math.abs(player.vx) > 4 ? (player.vx >= 0 ? 1 : -1) : 1;
    window.GameMain.drawPlayerSprite(ctx, {
      x: player.x,
      y: player.y,
      w: player.w,
      h: player.h,
      facing: mineFacing,
      hasJetpack: true,
      isWalking: Boolean(Math.abs(player.vx) > 8 && player.grounded),
      isThrusting: Boolean(input && input.jetpackHeld && player.fuel > 0 && !player.refuelLocked),
      isOverheated: false,
      invulnTimer: 0,
      showFuelBar: player.fuel < player.maxFuel,
      fuelRatio: player.fuel / player.maxFuel,
      refuelLocked: player.refuelLocked,
    });

    // 획득 팝업
    popups.forEach((pp) => {
      ctx.fillStyle = pp.color;
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pp.text, pp.x, pp.y);
    });

    ctx.restore();
  }

  function getLoot() {
    return lootCollected;
  }

  return { start, update, render, getLoot };
})();
