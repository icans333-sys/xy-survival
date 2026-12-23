// 기지 내부 씬: 식 제작 공간 / 업그레이드 / 방어선 / 채굴장으로 이동
// 채굴 1회 완료 시 방어선 클리어 전까지 채굴 해치가 잠기는 1:1 사이클 표시
window.BasePhase = (function () {
  const player = { x: 0.5, y: 0, vx: 0, vy: 0, w: 28, h: 38, grounded: true, fuel: 25, maxFuel: 25, rechargeDelay: 0, refuelLocked: false };

  const STATIONS = [
    { id: "craft", title: "식 제작 공간", sub: "덧셈 · 곱셈 · -1 상수", xRatio: 0.24, yType: "upper", color: "#0284c7" },
    { id: "upgrade", title: "업그레이드", sub: "26노드 마인드맵", xRatio: 0.50, yType: "upper", color: "#10b981" },
    { id: "combat", title: "방어선", sub: "기지 디펜스 출격", xRatio: 0.76, yType: "upper", color: "#dc2626" },
    { id: "mine", title: "채굴장으로 이동", sub: "지하 갱도 하강", xRatio: 0.19, yType: "hatch", color: "#d97706" },
  ];

    // v27 테란 커맨드센터풍 도트 기지 배경 이미지 로더 (실패 시 기존 도형 폴백)
  const baseBg = { img: null, ready: false };
  (function loadBaseBg() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.onload = () => {
      baseBg.img = img;
      baseBg.ready = true;
    };
    img.onerror = () => {
      baseBg.ready = false;
    };
    img.src = "./assets/base_bg.png?v=28";
  })();

  let nearStation = null;

  function reset(W, H) {
    const floorY = H * 0.78;
    player.x = W * 0.46;
    player.y = floorY - player.h / 2;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.maxFuel = 25;
    player.fuel = 25;
    player.rechargeDelay = 0;
    player.refuelLocked = false;
  }

  function getNearStation() {
    return nearStation;
  }

  function getButtonLabel(stationId, gameState) {
    if (stationId === "craft") return "⚗️ 식 제작 공간 열기";
    if (stationId === "upgrade") return "💎 업그레이드 열기";
    if (stationId === "combat") {
      if (!gameState.stats.jetpackUnlocked) return "🔒 방어선 (제트팩 필요)";
      const isBoss = window.GameMain.isBossWave(gameState.wave);
      if (isBoss) return gameState.mineLocked ? "👑 보스전 출격! (필수)" : "👑 보스전 시작";
      return gameState.mineLocked ? "⚔️ 방어선 출격! (필수)" : "⚔️ 방어선 전투 시작";
    }
    if (stationId === "mine") {
      if (!gameState.stats.jetpackUnlocked) return "🔒 채굴장 (제트팩 필요)";
      if (gameState.mineLocked) return "🔒 방어 후 채굴 가능";
      return `⛏️ 채굴장 (${gameState.stats.mineDuration}초)`;
    }
    return "✨ 구역 열기";
  }

  function update(dt, input, gameState, W, H) {
    const floorY = H * 0.78;
    const ceilingY = H * 0.14;
    const leftWall = W * 0.08 + 20;
    const rightWall = W * 0.92 - 20;

    if (player.y === 0) reset(W, H);

    player.vx = input.jx * 260;

    player.maxFuel = gameState.stats.maxFuel;
    if (player.fuel > player.maxFuel) player.fuel = player.maxFuel;

    const thrustAccel = gameState.stats.hasJetpackBoost ? 1800 : 1650;
    const maxRise = gameState.stats.hasJetpackBoost ? -270 : -220;
    const burnPerSec = gameState.stats.hasJetpackBoost ? 35 : 45;

    if (input.jetpackJustPressed && player.grounded) {
      player.vy = -335;
      player.grounded = false;
    } else if (gameState.stats.jetpackUnlocked && input.jetpackHeld && player.fuel > 0 && !player.refuelLocked) {
      player.vy -= thrustAccel * dt;
      if (player.vy < maxRise) player.vy = maxRise;
      player.fuel = Math.max(0, player.fuel - burnPerSec * dt);
      if (player.fuel <= 0) player.refuelLocked = true;
    }

    player.vy += 1100 * dt;
    if (player.vy > 520) player.vy = 520;
    player.x = Math.max(leftWall, Math.min(rightWall, player.x + player.vx * dt));
    player.y += player.vy * dt;

    if (player.y - player.h / 2 < ceilingY) {
      player.y = ceilingY + player.h / 2;
      player.vy = 0;
    }

    if (player.y + player.h / 2 >= floorY) {
      if (!player.grounded) {
        player.rechargeDelay = 0.28;
      }
      player.y = floorY - player.h / 2;
      player.vy = 0;
      player.grounded = true;
      if (player.rechargeDelay > 0) {
        player.rechargeDelay = Math.max(0, player.rechargeDelay - dt);
      } else {
        const recharge = 28 * gameState.stats.fuelChargeMult;
        player.fuel = Math.min(player.maxFuel, player.fuel + recharge * dt);
        if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
          player.refuelLocked = false;
        }
      }
    } else {
      player.grounded = false;
      // 도감 30종 마일스톤: 공중에서 분사하지 않을 때도 서서히 연료 자연 회복
      if (gameState.stats.passiveFuelRegen && !input.jetpackHeld) {
        player.fuel = Math.min(player.maxFuel, player.fuel + 10 * dt);
        if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
          player.refuelLocked = false;
        }
      }
    }

    let closest = null;
    let bestDist = Infinity;
    STATIONS.forEach((st) => {
      const sx = W * st.xRatio;
      const sy = st.yType === "hatch" ? floorY - 10 : H * 0.56;
      const d = Math.hypot(player.x - sx, player.y - sy);
      if (d < 92 && d < bestDist) {
        bestDist = d;
        closest = st;
      }
    });
    nearStation = closest;

    const btn = document.getElementById("btnInteract");
    if (btn) {
      if (nearStation) {
        btn.classList.remove("hidden");
        btn.textContent = getButtonLabel(nearStation.id, gameState);
      } else {
        btn.classList.add("hidden");
      }
    }
  }

  function handleCanvasTap(tapX, tapY, W, H, onTriggerStation) {
    const floorY = H * 0.78;
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const sx = W * st.xRatio;
      const sy = st.yType === "hatch" ? floorY - 12 : H * 0.45;
      if (Math.abs(tapX - sx) < 92 && Math.abs(tapY - sy) < 78) {
        player.x = sx;
        onTriggerStation(st.id);
        return;
      }
    }
  }

  function render(ctx, W, H, gameState, time) {
    const floorY = H * 0.78;
    const baseLeft = W * 0.06;
    const baseRight = W * 0.94;
    const baseTop = H * 0.10;

    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, W, H);

    if (baseBg.ready && baseBg.img) {
      // 이미지 비율을 유지하면서 기지 프레임 영역(전체 내부)에 꽉 차게 렌더링
      const frameW = baseRight - baseLeft;
      const frameH = floorY - baseTop;
      const imgRatio = baseBg.img.width / baseBg.img.height;
      const frameRatio = frameW / frameH;
      let sx = 0, sy = 0, sw = baseBg.img.width, sh = baseBg.img.height;
      if (imgRatio > frameRatio) {
        sw = baseBg.img.height * frameRatio;
        sx = (baseBg.img.width - sw) / 2;
      } else {
        sh = baseBg.img.width / frameRatio;
        sy = (baseBg.img.height - sh) / 2;
      }
      ctx.save();
      ctx.drawImage(baseBg.img, sx, sy, sw, sh, baseLeft, baseTop, frameW, frameH);
      // 텍스트·캐릭터 가독성을 위한 은은한 하단 비네팅
      const grad = ctx.createLinearGradient(0, baseTop, 0, floorY);
      grad.addColorStop(0, "rgba(8, 12, 20, 0.22)");
      grad.addColorStop(0.75, "rgba(8, 12, 20, 0.08)");
      grad.addColorStop(1, "rgba(8, 12, 20, 0.35)");
      ctx.fillStyle = grad;
      ctx.fillRect(baseLeft, baseTop, frameW, frameH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#111827";
      ctx.fillRect(baseLeft, baseTop, baseRight - baseLeft, floorY - baseTop);
    }
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 4;
    ctx.strokeRect(baseLeft, baseTop, baseRight - baseLeft, floorY - baseTop);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`🛰️ 알제브라-7 전초기지  (업그레이드 ${window.UpgradeTree.getUnlockedCount()}/${window.UpgradeTree.NODES.length})`, baseRight - 14, baseTop + 22);

    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.fillStyle = "#334155";
    ctx.fillRect(baseLeft, floorY, baseRight - baseLeft, 6);

    drawStationBox(
      ctx,
      W * 0.24,
      H * 0.42,
      154,
      116,
      "⚗️ 식 제작 공간",
      "덧셈 · 곱셈 · -1 상수",
      "#0284c7",
      nearStation && nearStation.id === "craft",
      false
    );

    const upX = W * 0.50;
    const upY = H * 0.46;
    const isNearUp = nearStation && nearStation.id === "upgrade";
    ctx.fillStyle = "#334155";
    ctx.fillRect(upX - 28, upY + 26, 56, 36);
    ctx.strokeStyle = isNearUp ? "#fbbf24" : "#64748b";
    ctx.lineWidth = 2;
    ctx.strokeRect(upX - 28, upY + 26, 56, 36);

    const bob = Math.sin(time * 3) * 4;
    ctx.save();
    ctx.translate(upX, upY - 4 + bob);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 24);
    ctx.lineTo(-22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    drawLabelPill(ctx, "💎 업그레이드", upX, upY - 46, isNearUp, "#10b981");

    const pulseCombat = gameState.stats.jetpackUnlocked && gameState.mineLocked && Math.sin(time * 6) > 0;
    const activeMut = window.InfiniteRelics ? window.InfiniteRelics.getActiveMutation(gameState) : null;
    const isBossNow = window.GameMain.isBossWave(gameState.wave);
    const combatTitle = isBossNow
      ? (gameState.infiniteMode ? "👑 강화 보스 방어선" : "👑 보스 방어선")
      : activeMut
      ? `${activeMut.icon} ${activeMut.name}`
      : "🛡️ 방어선";
    const combatSub = !gameState.stats.jetpackUnlocked
      ? "제트팩 해금 필요"
      : gameState.mineLocked
      ? (isBossNow ? `👑 웨이브 ${gameState.wave} 보스전 필수!` : `⚠️ 웨이브 ${gameState.wave} 방어 필수!`)
      : (isBossNow ? `👑 웨이브 ${gameState.wave} 보스 출현!` : `웨이브 ${gameState.wave} 출격 가능`);

    drawStationBox(
      ctx,
      W * 0.76,
      H * 0.42,
      174,
      116,
      combatTitle,
      combatSub,
      pulseCombat ? "#f87171" : activeMut ? "#f59e0b" : "#dc2626",
      (nearStation && nearStation.id === "combat") || pulseCombat,
      pulseCombat
    );

    const hatchX = W * 0.19;
    const isNearMine = nearStation && nearStation.id === "mine";
    const hatchLocked = !gameState.stats.jetpackUnlocked || gameState.mineLocked;
    ctx.save();
    ctx.fillStyle = hatchLocked ? "#1f1215" : "#090d16";
    ctx.beginPath();
    ctx.arc(hatchX, floorY + 2, 46, 0, Math.PI, false);
    ctx.fill();
    ctx.strokeStyle = hatchLocked ? "#ef4444" : isNearMine ? "#fbbf24" : "#d97706";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    drawLabelPill(
      ctx,
      !gameState.stats.jetpackUnlocked
        ? "🔒 채굴장 (제트팩 필요)"
        : gameState.mineLocked
        ? "🔒 방어 완료 후 재채굴 가능"
        : `⬇️ 채굴장으로 이동 (${gameState.stats.mineDuration}초)`,
      hatchX,
      floorY + 34,
      isNearMine,
      hatchLocked ? "#ef4444" : "#d97706"
    );

    // 튜토리얼 강조 표식 (현재 가야 할 시설 위에 반짝이는 화살표)
    const tutTarget = window.StoryTutorial ? window.StoryTutorial.getHighlightedStation(gameState) : null;
    if (tutTarget) {
      const stObj = STATIONS.find((s) => s.id === tutTarget);
      if (stObj) {
        const tx = W * stObj.xRatio;
        const ty = stObj.yType === "hatch" ? floorY - 58 : H * 0.42 - 84;
        const bounce = Math.sin(time * 6.5) * 6;
        drawLabelPill(ctx, "👇 여기로!", tx, ty + bounce, true, "#fde047");
      }
    }

    const baseFacing = Math.abs(player.vx) > 4 ? (player.vx >= 0 ? 1 : -1) : 1;
    const baseFuelRatio = player.fuel / player.maxFuel;
    const baseShowFuel = gameState.stats.jetpackUnlocked && player.fuel < player.maxFuel;
    window.GameMain.drawPlayerSprite(ctx, {
      x: player.x,
      y: player.y,
      w: player.w,
      h: player.h,
      facing: baseFacing,
      hasJetpack: gameState.stats.jetpackUnlocked,
      isWalking: Boolean(Math.abs(player.vx) > 8 && player.grounded),
      isThrusting: Boolean(gameState.stats.jetpackUnlocked && player.fuel > 0 && !player.refuelLocked && player.vy < -30),
      isOverheated: false,
      invulnTimer: 0,
      showFuelBar: baseShowFuel,
      fuelRatio: baseFuelRatio,
      refuelLocked: player.refuelLocked,
    });
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("이동 가능", player.x, player.y - player.h / 2 - (baseShowFuel ? 18 : 10));
  }

  function drawStationBox(ctx, cx, cy, w, h, title, sub, accent, active, alertMode) {
    ctx.save();
    ctx.fillStyle = alertMode ? "rgba(69, 10, 10, 0.78)" : active ? "rgba(15, 23, 42, 0.86)" : "rgba(15, 23, 42, 0.68)";
    ctx.strokeStyle = alertMode ? "#ef4444" : active ? "#fbbf24" : accent;
    ctx.lineWidth = active || alertMode ? 3.5 : 2;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, cx, cy - 6);

    ctx.fillStyle = alertMode ? "#fca5a5" : "#94a3b8";
    ctx.font = "bold 11.5px sans-serif";
    ctx.fillText(sub, cx, cy + 16);
    ctx.restore();
  }

  function drawLabelPill(ctx, text, cx, cy, active, accent) {
    ctx.save();
    ctx.font = "bold 11.5px sans-serif";
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = active ? "#fbbf24" : "#0f172a";
    ctx.strokeStyle = active ? "#fef08a" : accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2, cy - 12, tw, 24, 99);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = active ? "#0f172a" : "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy);
    ctx.restore();
  }

  return { reset, update, render, getNearStation, handleCanvasTap };
})();
