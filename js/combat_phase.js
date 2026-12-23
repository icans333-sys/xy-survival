// 지상 제트팩 기지 디펜스 전투 씬 v15 (대형 장갑 돔 기지 · 탄환/스위퍼/위성 기지 피격 · W3 방패병 완화 · W7+ 무한 압축):
// - 보스 패턴 리뉴얼:
//   1) 궤도 위성 약점 파괴(boss_sat): 위성이 살아 있는 동안 보스 방어막(피해 65% 감소) 작동!
//      모든 위성을 파괴하면 방어막이 깨지며 그로기(약점 노출 · 받는 피해 1.65배 · 3.5~4.0초) 돌입!
//   2) 진자 레이저 스위퍼(Pendulum Sweeper): 상단 중앙에서 예고선(0.95s/0.78s) 후
//      좌↔우로 훑고 지나가는 레이저 빔 전개(2페이즈/강화 보스는 2갈래) — 제트팩 점프·비행으로 회피!
//   3) 보조 추적 버스트 / (Lv.2+) 중앙 링 탄막 / HP 구간 지원군 소환
// - 유물 6종(★1~★5) 중 [🤖 호위 미니 드론] 추가: 병사를 따라다니며 자동 보조 사격 (★5 편대 2기)
// - 광선검/검기 투사체 반사 제외 원칙 유지
window.CombatPhase = (function () {
  // v28 우주(지구·달) + 화성 바닥 배경 로더 (combat_bg.png 있으면 사용, 없으면 우주·화성 기본 배경 폴백)
  const combatBg = { img: null, ready: false };
  (function loadCombatBg() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.onload = () => {
      combatBg.img = img;
      combatBg.ready = true;
    };
    img.onerror = () => {
      combatBg.ready = false;
    };
    img.src = "./assets/combat_bg.png?v=28";
  })();


  // v26 저그풍 도트 픽셀 스프라이트 로더 (경량 PNG 6종, 실패 시 기존 도형 폴백)
  const enemySprites = {
    rusher: { img: null, ready: false, src: "./assets/zerg_rusher.png?v=28" },
    shield_rusher: { img: null, ready: false, src: "./assets/zerg_shield.png?v=28" },
    shooter: { img: null, ready: false, src: "./assets/zerg_shooter.png?v=28" },
    hunter: { img: null, ready: false, src: "./assets/zerg_hunter.png?v=28" },
    boss: { img: null, ready: false, src: "./assets/zerg_boss.png?v=28" },
    boss_sat: { img: null, ready: false, src: "./assets/zerg_sat.png?v=28" },
  };
  (function loadEnemySprites() {
    if (typeof Image === "undefined") return;
    Object.keys(enemySprites).forEach((k) => {
      const entry = enemySprites[k];
      const img = new Image();
      img.onload = () => {
        entry.img = img;
        entry.ready = true;
      };
      img.onerror = () => {
        entry.ready = false;
      };
      img.src = entry.src;
    });
  })();

  function drawEnemyPixelSprite(ctx, kind, x, y, drawW, drawH, flipX, scaleY, hitFlash, dimMode) {
    const sp = enemySprites[kind];
    if (!sp || !sp.ready || !sp.img) return false;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flipX < 0 ? -1 : 1, scaleY || 1);
    ctx.imageSmoothingEnabled = false;
    if (dimMode) {
      ctx.globalAlpha = 0.62;
    }
    ctx.drawImage(sp.img, -drawW / 2, -drawH / 2, drawW, drawH);
    if (hitFlash > 0) {
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = "rgba(254, 240, 138, 0.72)";
      ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.restore();
    return true;
  }


  let enemies = [];
  let lasers = [];
  let enemyShots = [];
  let particles = [];
  let popups = [];
  let lightningArcs = [];
  let swordWaves = [];
  let miniDrones = [];
  let autoWaveCd = 0;
  let activeMutation = null;
  let saberSlashTimer = 0;
  let saberRadiusShown = 74;
  let laserCooldown = 0;
  let turretCooldown = 0;
  let spawnQueue = 0;
  let spawnTimer = 0;
  let globalShooterCd = 0;
  let shakeTimer = 0;
  let shakeMag = 0;
  let bossSpawned = false;
  let bossWaveActive = false;

  const core = { x: 0, y: 0, w: 140, h: 112, hitFlash: 0 };
  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 28,
    h: 36,
    facing: 1,
    grounded: false,
    fuel: 25,
    maxFuel: 25,
    rechargeDelay: 0,
    refuelLocked: false,
    overheatTimer: 0,
    invulnTimer: 0,
  };

  function relicLv(gameState, id) {
    return window.InfiniteRelics && window.InfiniteRelics.getRelicLevel
      ? window.InfiniteRelics.getRelicLevel(gameState, id)
      : 0;
  }

  function getInfSteps(wave) {
    return Math.max(0, wave - 6);
  }

  function getInfHpMult(wave) {
    const n = getInfSteps(wave);
    return 1 + n * 0.11 + n * n * 0.015;
  }

  function getInfSpdMult(wave) {
    const n = getInfSteps(wave);
    return 1 + Math.min(0.45, n * 0.045);
  }

  function damageCore(amount, gameState, hitX, hitY, labelColor) {
    const val = Math.max(1, Math.round(amount));
    gameState.coreHp = Math.max(0, gameState.coreHp - val);
    core.hitFlash = 0.18;
    addShake(val >= 12 ? 5.5 : 3.2, 0.15);
    spawnSparks(hitX != null ? hitX : core.x, hitY != null ? hitY : core.y, labelColor || "#fb923c", val >= 12 ? 10 : 6, 145);
    addPopup(hitX != null ? hitX : core.x, (hitY != null ? hitY : (core.y - core.h / 2)) - 10, `기지 -${val}`, labelColor || "#f87171", 0.85);
    window.GameMain.syncCoreHp();
  }

  // 원형 탄환 vs 대형 중앙 기지(하단 장갑 본체 + 상단 돔 아치) 충돌 판정
  function circleHitsCore(cx, cy, cr, floorY) {
    const left = core.x - core.w / 2;
    const right = core.x + core.w / 2;
    const top = floorY - core.h;
    const closestX = Math.max(left, Math.min(cx, right));
    const closestY = Math.max(top, Math.min(cy, floorY));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= cr * cr;
  }

  function addShake(mag, dur) {
    if (mag >= shakeMag) {
      shakeMag = mag;
      shakeTimer = Math.max(shakeTimer, dur);
    }
  }

  function addPopup(x, y, text, color, life) {
    popups.push({ x, y, text, color: color || "#f8fafc", life: life || 0.75, maxLife: life || 0.75 });
  }

  function spawnSparks(x, y, color, count, speed) {
    const spdBase = speed || 130;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = spdBase * (0.4 + Math.random() * 0.8);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        color,
        size: 2.5 + Math.random() * 3,
        life: 0.25 + Math.random() * 0.25,
      });
    }
  }

  function syncMiniDrones(gameState) {
    const lv = relicLv(gameState, "mini_drone");
    const desiredCount = lv >= 5 ? 2 : lv >= 1 ? 1 : 0;
    while (miniDrones.length < desiredCount) {
      const idx = miniDrones.length;
      miniDrones.push({
        x: player.x + (idx === 0 ? -36 : 36),
        y: player.y - 34,
        fireCd: 0.25 + idx * 0.18,
        bobPhase: idx * Math.PI,
      });
    }
    if (miniDrones.length > desiredCount) {
      miniDrones.length = desiredCount;
    }
  }

  function start(gameState, W, H) {
    const floorY = H * 0.78;
    core.x = W / 2;
    core.y = floorY - core.h / 2;
    core.hitFlash = 0;

    player.maxFuel = gameState.stats.maxFuel;
    player.fuel = player.maxFuel;
    player.rechargeDelay = 0;
    player.refuelLocked = false;
    player.x = W / 2;
    player.y = floorY - core.h - 24;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.overheatTimer = 0;
    player.invulnTimer = 0;

    gameState.suitShield = gameState.maxSuitShield;
    window.GameMain.syncSuitShield();

    enemies = [];
    lasers = [];
    enemyShots = [];
    particles = [];
    popups = [];
    lightningArcs = [];
    swordWaves = [];
    miniDrones = [];
    autoWaveCd = 0;
    saberSlashTimer = 0;
    laserCooldown = 0;
    turretCooldown = 0;
    globalShooterCd = 0.6;
    shakeTimer = 0;
    shakeMag = 0;

    syncMiniDrones(gameState);

    bossWaveActive = window.GameMain.isBossWave(gameState.wave);
    activeMutation = window.InfiniteRelics ? window.InfiniteRelics.getActiveMutation(gameState) : null;
    bossSpawned = false;

    const bossTag = document.getElementById("hudBossTag");
    if (bossTag) {
      bossTag.classList.toggle("hidden", !bossWaveActive);
      if (bossWaveActive) {
        const tier = Math.max(1, Math.floor((gameState.wave - 6) / 5) + 1);
        bossTag.textContent = tier >= 2 ? `👑 강화 보스 Lv.${tier}!` : "👑 최종 보스전!";
      }
    }

    const mutTag = document.getElementById("hudMutationTag");
    if (mutTag) {
      mutTag.classList.toggle("hidden", !activeMutation);
      if (activeMutation) {
        mutTag.textContent = `${activeMutation.icon} 변이: ${activeMutation.name}`;
        mutTag.title = activeMutation.desc;
      }
    }

    if (bossWaveActive) {
      spawnQueue = 0;
      spawnTimer = 0.6;
      spawnBoss(W, H, gameState.wave);
      bossSpawned = true;
      const tier = Math.max(1, Math.floor((gameState.wave - 6) / 5) + 1);
      window.GameMain.showToast(
        tier >= 2
          ? `👑 강화 보스 Lv.${tier} 출현! 궤도 위성을 부수고 쌍열 스위퍼 빔을 넘어가세요!`
          : `👑 수식 군주 등장! 주변 궤도 위성을 먼저 파괴해 방어막을 깨세요!`
      );
    } else {
      const infSteps = getInfSteps(gameState.wave);
      let baseCount = 5 + gameState.wave * 3 + Math.floor(infSteps / 2);
      if (activeMutation && activeMutation.id === "heavy_armor") baseCount = Math.max(6, Math.round(baseCount * 0.75));
      if (activeMutation && activeMutation.id === "overcharge_field") baseCount = Math.round(baseCount * 1.25);
      spawnQueue = baseCount;
      spawnTimer = 0.45;
      if (activeMutation) {
        window.GameMain.showToast(`${activeMutation.icon} 웨이브 변이 [${activeMutation.name}]: ${activeMutation.shortDesc}`);
      }
    }

    document.getElementById("hudOverheatBox").classList.add("hidden");
    updateHud(gameState);
  }

  function makeRusher(fromLeft, W, floorY, wave, shielded) {
    const hpMult = getInfHpMult(wave);
    const spdMult = getInfSpdMult(wave);
    if (shielded) {
      const hp = Math.round((32 + wave * 9) * hpMult);
      return {
        kind: "shield_rusher",
        x: fromLeft ? -24 : W + 24,
        y: floorY - 20,
        r: 18,
        hp,
        maxHp: hp,
        speed: Math.round((54 + wave * 3) * spdMult),
        dir: fromLeft ? 1 : -1,
        aiState: "march",
        stateTimer: 0,
        chargeCd: 1.4,
        hitFlash: 0,
        contactCd: 0,
      };
    }
    const hp = Math.round((22 + wave * 9) * hpMult);
    return {
      kind: "rusher",
      x: fromLeft ? -20 : W + 20,
      y: floorY - 18,
      r: 16,
      hp,
      maxHp: hp,
      speed: Math.round((64 + wave * 3.5) * spdMult),
      dir: fromLeft ? 1 : -1,
      aiState: "march",
      stateTimer: 0,
      chargeCd: 1.1,
      hitFlash: 0,
      contactCd: 0,
    };
  }

  function makeHunter(fromLeft, W, floorY, wave) {
    const hp = Math.round((22 + wave * 8) * getInfHpMult(wave));
    return {
      kind: "hunter",
      x: fromLeft ? -20 : W + 20,
      y: floorY - 135 - Math.random() * 90,
      r: 14,
      hp,
      maxHp: hp,
      speed: Math.round((94 + wave * 4) * getInfSpdMult(wave)),
      aiState: "chase",
      stateTimer: 0,
      lungeCd: 1.1 + Math.random() * 0.5,
      lockAngle: 0,
      lockX: player.x,
      lockY: player.y,
      lungeVx: 0,
      lungeVy: 0,
      hitFlash: 0,
      contactCd: 0,
    };
  }

  function makeShooter(fromLeft, W, floorY, wave) {
    const hp = Math.round((18 + wave * 5) * getInfHpMult(wave));
    return {
      kind: "shooter",
      side: fromLeft ? -1 : 1,
      x: fromLeft ? -20 : W + 20,
      y: floorY - 150 - Math.random() * 85,
      r: 15,
      hp,
      maxHp: hp,
      speed: Math.round((94 + wave * 5) * getInfSpdMult(wave)),
      fireCd: 1.2 + Math.random() * 0.6,
      chargeTimer: 0,
      burstRemaining: 0,
      burstCd: 0,
      patternIdx: Math.floor(Math.random() * 3), // 0: 추적 버스트, 1: 부채꼴 산탄, 2: 기지 포격탄!
      hitFlash: 0,
    };
  }

  function deployBossSatellites(boss, count) {
    // 배열 재할당 없이 기존 잔여 위성만 비활성화(점수 중복 방지) 후 새 위성 추가
    enemies.forEach((m) => {
      if (m.kind === "boss_sat") {
        m.hp = 0;
        m.scored = true;
      }
    });
    const satHp = 190 + (boss.bossTier - 1) * 170 + (boss.phase === 2 ? 40 : 0);
    const orbitR = boss.r + 42;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      enemies.push({
        kind: "boss_sat",
        orbitAngle: ang,
        orbitR,
        x: boss.x + Math.cos(ang) * orbitR,
        y: boss.y + Math.sin(ang) * orbitR,
        r: 16,
        hp: satHp,
        maxHp: satHp,
        fireCd: 2.0 + i * 1.0,
        targetCore: i % 2 === 1,
        hitFlash: 0,
      });
    }
    boss.satellitesActive = true;
    boss.satRegenCycles = 0;
    spawnSparks(boss.x, boss.y, "#38bdf8", 20, 170);
    addPopup(boss.x, boss.y - boss.r - 22, `🛰️ 궤도 위성 ${count}기 전개!`, "#67e8f9", 1.2);
  }

  function spawnBoss(W, H, wave) {
    const floorY = H * 0.78;
    const bossTier = Math.max(1, Math.floor((wave - 6) / 5) + 1);
    const maxHp = 2600 + (bossTier - 1) * 2000;
    const boss = {
      kind: "boss",
      bossTier,
      x: W / 2,
      y: -70,
      r: bossTier >= 2 ? 46 : 42,
      hp: maxHp,
      maxHp,
      phase: 1, // 1: >50% HP, 2: <=50% HP (분노)
      side: 1,
      aiState: "enter", // enter | hover | sweep_prep | sweep_telegraph | sweep_active | burst_charge | burst_fire | core_ring_charge | groggy | recover
      stateTimer: 0,
      actionCd: 1.2,
      nextAction: 0, // 0: 진자 스위퍼, 1: 추적 버스트, (Lv.2+) 2: 링 탄막
      sweepAngle: Math.PI * 0.5,
      sweepStart: Math.PI * 0.2,
      sweepEnd: Math.PI * 0.8,
      sweepDir: 1,
      sweepDual: false,
      sweepDuration: 2.2,
      sweepElapsed: 0,
      sweepHitCore: false,
      satellitesActive: false,
      satRegenCycles: 0,
      burstRemaining: 0,
      burstCd: 0,
      summoned75: false,
      summoned50: false,
      summoned25: false,
      extraSummonCd: 17,
      hitFlash: 0,
      contactCd: 0,
      ringAngle: 0,
    };
    enemies.push(boss);
    const initSatCount = bossTier >= 2 ? 3 : 2;
    deployBossSatellites(boss, initSatCount);
  }

  function applyMutationToEnemy(e) {
    if (!activeMutation || !e || e.kind === "boss" || e.kind === "boss_sat") return e;
    if (activeMutation.id === "heavy_armor") {
      e.hp = Math.round(e.hp * 1.45);
      e.maxHp = e.hp;
    } else if (activeMutation.id === "blitz_rush") {
      e.hp = Math.max(12, Math.round(e.hp * 0.88));
      e.maxHp = e.hp;
      if (e.kind !== "shooter") e.speed = Math.round(e.speed * 1.22);
    }
    return e;
  }

  function spawnEnemy(W, H, wave) {
    const floorY = H * 0.78;
    const roll = Math.random();
    const fromLeft = Math.random() < 0.5;

    const activeShooters = enemies.filter((m) => m.kind === "shooter").length;
    const maxShooters = wave <= 2 ? 1 : (wave >= 10 ? 3 : 2);
    const canSpawnShooter = activeShooters < maxShooters;

    let spawned = null;
    if (activeMutation && activeMutation.id === "shield_phalanx") {
      if (roll < 0.56) spawned = makeRusher(fromLeft, W, floorY, wave, true);
      else if (roll < 0.72) spawned = makeRusher(fromLeft, W, floorY, wave, false);
      else if (roll < 0.86 && canSpawnShooter) spawned = makeShooter(fromLeft, W, floorY, wave);
      else spawned = makeHunter(fromLeft, W, floorY, wave);
    } else if (activeMutation && activeMutation.id === "low_gravity") {
      if (roll < 0.42 && canSpawnShooter) spawned = makeShooter(fromLeft, W, floorY, wave);
      else if (roll < 0.80) spawned = makeHunter(fromLeft, W, floorY, wave);
      else spawned = makeRusher(fromLeft, W, floorY, wave, true);
    } else if (wave <= 2) {
      // W1~W2는 방패병 미출현: 초반 채굴 우선 투자 시 급사 완화
      if (roll < 0.44) spawned = makeRusher(fromLeft, W, floorY, wave, false);
      else if (roll < 0.72 && canSpawnShooter) spawned = makeShooter(fromLeft, W, floorY, wave);
      else spawned = makeHunter(fromLeft, W, floorY, wave);
    } else if (wave === 3) {
      // W3부터 방패형 돌진병 소량 등장 시작
      if (roll < 0.30) spawned = makeRusher(fromLeft, W, floorY, wave, false);
      else if (roll < 0.46) spawned = makeRusher(fromLeft, W, floorY, wave, true);
      else if (roll < 0.73 && canSpawnShooter) spawned = makeShooter(fromLeft, W, floorY, wave);
      else spawned = makeHunter(fromLeft, W, floorY, wave);
    } else {
      if (roll < 0.24) spawned = makeRusher(fromLeft, W, floorY, wave, false);
      else if (roll < 0.48) spawned = makeRusher(fromLeft, W, floorY, wave, true);
      else if (roll < 0.74 && canSpawnShooter) spawned = makeShooter(fromLeft, W, floorY, wave);
      else spawned = makeHunter(fromLeft, W, floorY, wave);
    }
    if (spawned) enemies.push(applyMutationToEnemy(spawned));
  }

  function damageSoldier(amount, sourceX, gameState, W, H) {
    if (player.invulnTimer > 0 || player.overheatTimer > 0) return;
    gameState.suitShield = Math.max(0, gameState.suitShield - amount);
    window.GameMain.syncSuitShield();
    player.invulnTimer = 0.72;
    addShake(4.5, 0.14);
    spawnSparks(player.x, player.y, "#38bdf8", 8, 150);

    const pushDir = player.x >= sourceX ? 1 : -1;
    player.vx = pushDir * 200;
    player.vy = -145;

    if (gameState.suitShield <= 0) {
      const floorY = H * 0.78;
      player.x = core.x;
      player.y = floorY - core.h - player.h / 2;
      player.vx = 0;
      player.vy = 0;
      const shieldLv = relicLv(gameState, "shield_reactor");
      const coolTime = [2.5, 2.0, 1.8, 1.6, 1.4, 1.1][shieldLv] || 2.5;
      player.overheatTimer = coolTime;
      document.getElementById("hudOverheatBox").classList.remove("hidden");
      window.GameMain.showToast(`⚠️ 슈트 실드 고갈! 기지 지붕에서 ${coolTime.toFixed(1)}초간 긴급 냉각합니다.`);
    }
  }

  function updateHud(gameState) {
    const list = [];
    list.push(gameState.stats.dualLaser ? "듀얼 레이저" : "레이저총");
    if (gameState.stats.laserPierce) list.push("관통");
    if (gameState.stats.hasLightsaber) list.push(gameState.stats.wideSaber ? "고출력 광선검" : "광선검");
    if (gameState.stats.turretTier >= 2) list.push("쌍열 포탑");
    else if (gameState.stats.turretTier === 1) list.push("자동 포탑");
    const droneLv = relicLv(gameState, "mini_drone");
    if (droneLv > 0) list.push(droneLv >= 5 ? "미니 드론×2" : `미니 드론★${droneLv}`);

    document.getElementById("hudWeaponList").textContent = list.join(" + ");
    document.getElementById("hudCombatFuel").textContent = `${Math.round((player.fuel / player.maxFuel) * 100)}%${player.refuelLocked ? " (충전 중)" : ""}`;
    document.getElementById("hudEnemiesLeft").textContent = String(spawnQueue + enemies.length);
  }

  // 조준 우선순위: 일반 적/보스 위성을 자연스럽게 조준 (위성이 살아있으면 방어막 보스보다 위성 우선!)
  function findBestTarget(ox, oy, maxRange) {
    let best = null;
    let bestScore = maxRange;
    const hasSat = enemies.some((m) => m.kind === "boss_sat" && m.hp > 0);
    enemies.forEach((e) => {
      if (e.hp <= 0) return;
      const d = Math.hypot(e.x - ox, e.y - oy);
      if (d >= maxRange) return;
      // 위성이 살아 있을 때는 위성에 소폭 거리 보너스(-90px)를 줘 자연스럽게 약점을 먼저 타격!
      const effectiveDist = e.kind === "boss_sat" ? Math.max(0, d - 90) : (e.kind === "boss" && hasSat ? d + 75 : d);
      if (effectiveDist < bestScore) {
        bestScore = effectiveDist;
        best = e;
      }
    });
    return best;
  }

  function getAimAngle(ox, oy, shotSpd, leadFactor) {
    const dist = Math.hypot(player.x - ox, player.y - oy);
    const travelT = Math.min(0.65, dist / shotSpd) * leadFactor;
    const tx = player.x + player.vx * travelT;
    const ty = player.y + Math.max(-220, Math.min(220, player.vy)) * travelT * 0.55;
    return Math.atan2(ty - oy, tx - ox);
  }

  function spawnEnemyShot(x, y, ang, speed, r, color, coreDmg, playerDmg) {
    enemyShots.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      r: r || 6,
      color: color || "#ef4444",
      coreDmg: coreDmg != null ? coreDmg : 5,
      playerDmg: playerDmg != null ? playerDmg : 12,
      life: 4.0,
    });
  }

  function circleHitsPlayer(cx, cy, cr) {
    const halfW = player.w / 2;
    const halfH = player.h / 2;
    const closestX = Math.max(player.x - halfW, Math.min(cx, player.x + halfW));
    const closestY = Math.max(player.y - halfH, Math.min(cy, player.y + halfH));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= cr * cr;
  }

  // 점(px, py)과 선분(x1,y1)-(x2,y2) 사이의 최단 거리 (스위퍼 빔 피격 판정)
  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  function getSweeperBeamAngles(boss) {
    if (boss.sweepDual) {
      // 2갈래 대칭 스위퍼: 사이에 충분한 안전 각도(1.02 rad ≈ 58°) 유지
      return [boss.sweepAngle - 0.51, boss.sweepAngle + 0.51];
    }
    return [boss.sweepAngle];
  }

  function triggerBossSummon(boss, W, floorY, wave, kindList) {
    kindList.forEach((k, idx) => {
      const fromLeft = idx % 2 === 0;
      if (k === "rusher") enemies.push(makeRusher(fromLeft, W, floorY, wave, false));
      else if (k === "shield_rusher") enemies.push(makeRusher(fromLeft, W, floorY, wave, true));
      else if (k === "hunter") enemies.push(makeHunter(fromLeft, W, floorY, wave));
    });
    spawnSparks(boss.x, boss.y, "#c084fc", 16, 180);
    addPopup(boss.x, boss.y - boss.r - 18, "⚠️ 지원군 소환!", "#f0abfc", 1.1);
  }

  // 보스 피격 배율 계산: 위성 생존 시 35%(방어막), 그로기 시 165%(약점 노출)
  function applyBossDamageModifier(e, rawDmg) {
    if (e.kind !== "boss") return { dmg: rawDmg, tag: "" };
    const hasSat = enemies.some((m) => m.kind === "boss_sat" && m.hp > 0);
    if (hasSat) {
      return { dmg: Math.max(1, Math.round(rawDmg * 0.35)), tag: "shield" };
    }
    if (e.aiState === "groggy") {
      return { dmg: Math.round(rawDmg * 1.65), tag: "groggy" };
    }
    return { dmg: rawDmg, tag: "" };
  }

  // 유물 [🌊 광선검 충격파] ★1~★5: 적 관통 검기 발사 (★5 쌍검기, 투사체 반사 없음!)
  function fireSwordWave(gameState) {
    const lv = relicLv(gameState, "saber_wave");
    if (lv <= 0) return;
    const target = findBestTarget(player.x, player.y, 480);
    if (!target) return;
    const baseAng = Math.atan2(target.y - player.y, target.x - player.x);
    const baseDmg = gameState.stats.wideSaber ? 36 : 26;
    const dmgMult = [1, 1.0, 1.3, 1.55, 1.85, 1.85][lv] || 1.0;
    const dmg = Math.round(baseDmg * dmgMult);
    const spd = lv >= 3 ? 500 : 430;
    const rad = lv >= 2 ? 30 : 24;
    const offsets = lv >= 5 ? [-0.14, 0.14] : [0];
    offsets.forEach((off) => {
      const ang = baseAng + off;
      swordWaves.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ang,
        dmg,
        r: rad,
        life: 0.66,
        hitIds: [],
      });
    });
  }

  // 유물 [⚡ 연쇄 감전 코어] ★1~★5: 전이 수(1→1→2→2→3) & 피해(35%→70%)
  function triggerChainLightning(sourceEnemy, dealtDmg, gameState) {
    const lv = relicLv(gameState, "chain_lightning");
    if (lv <= 0) return;
    const maxTargets = [0, 1, 1, 2, 2, 3][lv] || 1;
    const dmgPct = [0, 0.35, 0.45, 0.50, 0.60, 0.70][lv] || 0.35;
    const range = 160 + lv * 12;

    const candidates = enemies
      .filter((o) => o !== sourceEnemy && o.hp > 0)
      .map((o) => ({ e: o, d: Math.hypot(o.x - sourceEnemy.x, o.y - sourceEnemy.y) }))
      .filter((x) => x.d < range)
      .sort((a, b) => a.d - b.d)
      .slice(0, maxTargets);

    candidates.forEach(({ e: target }) => {
      const rawChain = Math.max(4, Math.round(dealtDmg * dmgPct));
      const mod = applyBossDamageModifier(target, rawChain);
      target.hp -= mod.dmg;
      target.hitFlash = 0.1;
      lightningArcs.push({
        x1: sourceEnemy.x,
        y1: sourceEnemy.y,
        x2: target.x,
        y2: target.y,
        life: 0.16,
      });
      spawnSparks(target.x, target.y, "#fde047", 4, 110);
    });
  }

  function update(dt, input, gameState, W, H, onVictory, onDefeat) {
    const floorY = H * 0.78;
    core.x = W / 2;
    core.y = floorY - core.h / 2;

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer <= 0) shakeMag = 0;
    }

    if (core.hitFlash > 0) core.hitFlash = Math.max(0, core.hitFlash - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (globalShooterCd > 0) globalShooterCd = Math.max(0, globalShooterCd - dt);

    syncMiniDrones(gameState);

    // 일반 웨이브 적 스폰
    if (!bossWaveActive && spawnQueue > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy(W, H, gameState.wave);
        spawnQueue--;
        const infS = getInfSteps(gameState.wave);
        let nextSpawn = gameState.wave <= 6 ? Math.max(0.75, 1.55 - gameState.wave * 0.11) : Math.max(0.50, 0.88 - infS * 0.04);
        if (activeMutation && activeMutation.id === "overcharge_field") nextSpawn *= 0.80;
        spawnTimer = nextSpawn;
      }
    }

    // 기지 자동 포탑 (Lv.1 / Lv.2 쌍열 + 유물 [🎯 포탑 오버드라이브] ★1~★5)
    const turretLv = relicLv(gameState, "turret_overdrive");
    const effectiveTurretTier = gameState.stats.turretTier >= 1 ? gameState.stats.turretTier : (turretLv > 0 ? 1 : 0);
    if (effectiveTurretTier >= 1 && enemies.length > 0) {
      turretCooldown -= dt;
      if (turretCooldown <= 0) {
        const tx = core.x;
        const ty = floorY - core.h - 10;
        const target = findBestTarget(tx, ty, 600);
        if (target) {
          const baseAng = Math.atan2(target.y - ty, target.x - tx);
          let offsets = effectiveTurretTier >= 2 ? [-0.07, 0.07] : [0];
          if (turretLv >= 5) offsets = [-0.14, 0, 0.14];
          else if (turretLv >= 4 && offsets.length === 1) offsets = [-0.07, 0.07];
          const pierce = turretLv >= 3 ? 2 : (turretLv >= 1 ? 1 : 0);
          const dmgMult = turretLv >= 2 ? 1.18 : 1.0;
          const tDmg = Math.round((effectiveTurretTier >= 2 ? 17 : 13) * dmgMult);
          offsets.forEach((off) => {
            const a = baseAng + off;
            lasers.push({
              x: tx,
              y: ty,
              vx: Math.cos(a) * 600,
              vy: Math.sin(a) * 600,
              dmg: tDmg,
              life: 1.05,
              pierceLeft: pierce,
              ignoreShield: false,
              hitIds: [],
              color: turretLv > 0 ? "#fde047" : "#34d399",
            });
          });
          const baseTcd = effectiveTurretTier >= 2 ? 0.50 : 0.72;
          const spdMult = [1, 0.80, 0.65, 0.55, 0.45, 0.38][turretLv] || 1.0;
          turretCooldown = baseTcd * spdMult;
        }
      }
    }

    // 플레이어 이동 / 제트팩 / 자동 무기
    const isLowGrav = activeMutation && activeMutation.id === "low_gravity";
    const isOvercharge = activeMutation && activeMutation.id === "overcharge_field";

    if (player.overheatTimer > 0) {
      player.overheatTimer -= dt;
      player.x = core.x;
      player.y = floorY - core.h - player.h / 2;
      player.vx = 0;
      player.vy = 0;
      player.fuel = Math.min(player.maxFuel, player.fuel + 45 * dt);
      if (player.overheatTimer <= 0) {
        player.overheatTimer = 0;
        player.fuel = player.maxFuel;
        player.refuelLocked = false;
        gameState.suitShield = gameState.maxSuitShield;
        window.GameMain.syncSuitShield();
        document.getElementById("hudOverheatBox").classList.add("hidden");
        window.GameMain.showToast("🛡️ 슈트 실드 & 연료 복구 완료! 다시 출격합니다.");
      }
    } else {
      const horizSpeed = gameState.stats.hasCombatThruster ? 315 : 245;
      const thrustAccel = gameState.stats.hasJetpackBoost ? 1900 : 1750;
      const maxRise = gameState.stats.hasJetpackBoost ? -295 : -250;
      let burnPerSec = gameState.stats.hasJetpackBoost ? 32 : 42;
      if (isLowGrav) burnPerSec *= 0.70;
      const gravity = isLowGrav ? 750 : 1100;

      player.vx = input.jx * horizSpeed;
      if (Math.abs(input.jx) > 0.15) player.facing = input.jx > 0 ? 1 : -1;

      if (input.jetpackJustPressed && player.grounded) {
        player.vy = isLowGrav ? -330 : -365;
        player.grounded = false;
      } else if (input.jetpackHeld && player.fuel > 0 && !player.refuelLocked) {
        player.vy -= thrustAccel * dt;
        if (player.vy < maxRise) player.vy = maxRise;
        player.fuel = Math.max(0, player.fuel - burnPerSec * dt);
        if (player.fuel <= 0) {
          player.refuelLocked = true;
        }
      }

      player.vy += gravity * dt;
      if (player.vy > 520) player.vy = 520;
      player.x = Math.max(28, Math.min(W - 28, player.x + player.vx * dt));
      player.y += player.vy * dt;
      if (player.y < 46 + player.h / 2) {
        player.y = 46 + player.h / 2;
        if (player.vy < 0) player.vy = 0;
      }

      const wasGrounded = player.grounded;
      player.grounded = false;
      let onRoof = false;
      if (
        Math.abs(player.x - core.x) <= core.w / 2 + 10 &&
        player.y + player.h / 2 >= floorY - core.h &&
        player.y + player.h / 2 <= floorY - core.h + 15 &&
        player.vy >= 0
      ) {
        player.y = floorY - core.h - player.h / 2;
        player.vy = 0;
        player.grounded = true;
        onRoof = true;
      } else if (player.y + player.h / 2 >= floorY) {
        player.y = floorY - player.h / 2;
        player.vy = 0;
        player.grounded = true;
      }

      if (player.grounded) {
        if (!wasGrounded) player.rechargeDelay = 0.25;
        if (player.rechargeDelay > 0) {
          player.rechargeDelay = Math.max(0, player.rechargeDelay - dt);
        } else {
          const roofBonus = onRoof ? 1.35 : 1.0;
          const mutCharge = isOvercharge ? 1.40 : 1.0;
          const bonusRegen = gameState.stats.passiveFuelRegen ? 8 : 0;
          const recharge = (24 * gameState.stats.fuelChargeMult + bonusRegen) * roofBonus * mutCharge;
          player.fuel = Math.min(player.maxFuel, player.fuel + recharge * dt);
          if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
            player.refuelLocked = false;
          }
        }
      } else if (gameState.stats.passiveFuelRegen && !input.jetpackHeld) {
        player.fuel = Math.min(player.maxFuel, player.fuel + 10 * dt);
        if (player.refuelLocked && player.fuel >= player.maxFuel * 0.25) {
          player.refuelLocked = false;
        }
      }

      // 1) 자동 레이저총 발사
      laserCooldown -= dt;
      if (laserCooldown <= 0 && enemies.length > 0) {
        const nearest = findBestTarget(player.x, player.y, gameState.stats.laserRange);
        if (nearest) {
          const baseAng = Math.atan2(nearest.y - player.y, nearest.x - player.x);
          const multiLv = relicLv(gameState, "multi_shot");
          const extraShots = [0, 1, 1, 2, 2, 3][multiLv] || 0;
          const totalShots = (gameState.stats.dualLaser ? 2 : 1) + extraShots;
          const spread = 0.085;
          const offsets = [];
          for (let si = 0; si < totalShots; si++) {
            offsets.push((si - (totalShots - 1) / 2) * spread);
          }
          const baseSpd = gameState.stats.laserRange > 500 ? 640 : 540;
          const spd = multiLv >= 2 ? baseSpd * 1.12 : baseSpd;
          const shotDmg = Math.round(gameState.stats.laserDamage * (multiLv >= 4 ? 1.15 : 1.0));
          offsets.forEach((off) => {
            const a = baseAng + off;
            lasers.push({
              x: player.x,
              y: player.y,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              dmg: shotDmg,
              life: 1.05,
              pierceLeft: gameState.stats.laserPierce ? 1 : 0,
              ignoreShield: false,
              hitIds: [],
              color: multiLv >= 5 ? "#fde047" : (gameState.stats.laserPierce ? "#a78bfa" : "#38bdf8"),
            });
          });
          laserCooldown = isOvercharge ? gameState.stats.laserInterval * 0.78 : gameState.stats.laserInterval;
        }
      }

      // 2) 근접 광선검 자동 베기 (투사체 반사 없음!)
      if (gameState.stats.hasLightsaber) {
        saberSlashTimer -= dt;
        const saberRadius = gameState.stats.wideSaber ? 108 : 78;
        const saberDmg = gameState.stats.wideSaber ? 42 : 26;
        const pushForce = gameState.stats.wideSaber ? 92 : 68;
        saberRadiusShown = saberRadius;

        if (saberSlashTimer <= 0) {
          const targets = enemies.filter((e) => Math.hypot(e.x - player.x, e.y - player.y) < saberRadius + e.r * 0.6);
          if (targets.length > 0) {
            targets.forEach((e) => {
              const isShielded = e.kind === "shield_rusher";
              const isCrit = gameState.stats.critUnlocked && Math.random() < 0.25;
              const baseS = isShielded ? saberDmg * 1.5 : saberDmg;
              const rawDmg = Math.round(isCrit ? baseS * 1.5 : baseS);
              const mod = applyBossDamageModifier(e, rawDmg);
              const finalDmg = mod.dmg;
              e.hp -= finalDmg;
              e.hitFlash = 0.14;

              if (isCrit) {
                spawnSparks(e.x, e.y, "#fde047", 8, 175);
                addPopup(e.x, e.y - e.r - 24, `⚡CRIT -${finalDmg}!`, "#fde047", 0.75);
              }

              if (e.kind === "boss" || e.kind === "boss_sat") {
                spawnSparks(e.x, e.y, mod.tag === "groggy" ? "#fde047" : "#a7f3d0", 7, 130);
                addPopup(e.x, e.y - e.r - 12, mod.tag === "shield" ? `🛡️ -${finalDmg}` : `-${finalDmg}`, mod.tag === "groggy" ? "#fde047" : "#a7f3d0", 0.55);
              } else {
                const ang = Math.atan2(e.y - player.y, e.x - player.x);
                const pxDir = e.x >= player.x ? 1 : -1;
                if (e.kind === "rusher" || e.kind === "shield_rusher") {
                  e.x = Math.max(-10, Math.min(W + 10, e.x + pxDir * pushForce));
                } else {
                  e.x = Math.max(20, Math.min(W - 20, e.x + Math.cos(ang) * pushForce));
                  e.y = Math.max(60, Math.min(floorY - 22, e.y + Math.sin(ang) * pushForce * 0.6));
                }

                let interrupted = false;
                if (
                  (e.kind === "rusher" || e.kind === "shield_rusher") &&
                  (e.aiState === "telegraph" || e.aiState === "charge")
                ) {
                  e.aiState = "stunned";
                  e.stateTimer = 0.6;
                  e.chargeCd = 1.8;
                  interrupted = true;
                } else if (
                  e.kind === "hunter" &&
                  (e.aiState === "telegraph" || e.aiState === "lunge")
                ) {
                  e.aiState = "stunned";
                  e.stateTimer = 0.65;
                  e.lungeCd = 2.0;
                  e.lungeVx = 0;
                  e.lungeVy = 0;
                  interrupted = true;
                }

                if (interrupted) {
                  spawnSparks(e.x, e.y, "#fde047", 10, 170);
                  addPopup(e.x, e.y - e.r - 18, "⚡ 차단!", "#fde047", 0.8);
                  addShake(3.2, 0.1);
                } else if (isShielded) {
                  spawnSparks(e.x, e.y, "#67e8f9", 9, 155);
                  addPopup(e.x, e.y - e.r - 14, `파쇄 -${finalDmg}!`, "#67e8f9", 0.7);
                } else {
                  spawnSparks(e.x, e.y, "#a7f3d0", 6, 120);
                }
              }
            });
            fireSwordWave(gameState);
            saberSlashTimer = isOvercharge ? 0.34 : 0.44;
          }
        }
      } else if (relicLv(gameState, "saber_wave") > 0) {
        autoWaveCd -= dt;
        if (autoWaveCd <= 0 && enemies.some((e) => Math.hypot(e.x - player.x, e.y - player.y) < 220)) {
          fireSwordWave(gameState);
          const swLv = relicLv(gameState, "saber_wave");
          const swBase = swLv >= 4 ? 0.65 : 0.90;
          autoWaveCd = isOvercharge ? swBase * 0.78 : swBase;
        }
      }
    }

    // 3) 유물 [🤖 호위 미니 드론] ★1~★5 추적 이동 및 자동 보조 사격 (과열 중에도 호위 유지!)
    const droneLv = relicLv(gameState, "mini_drone");
    if (droneLv > 0 && miniDrones.length > 0) {
      const droneDmg = [0, 10, 14, 18, 22, 24][droneLv] || 10;
      const droneCdBase = [1, 0.75, 0.62, 0.52, 0.42, 0.38][droneLv] || 0.75;
      const dronePierce = droneLv >= 3 ? 1 : 0;
      const droneIgnoreShield = droneLv >= 4;

      miniDrones.forEach((d, idx) => {
        d.bobPhase += dt * 4.2;
        const sideOffset = miniDrones.length === 2 ? (idx === 0 ? -42 : 42) : (-38 * player.facing);
        const goalX = Math.max(24, Math.min(W - 24, player.x + sideOffset));
        const goalY = Math.max(54, Math.min(floorY - 36, player.y - 34 + Math.sin(d.bobPhase) * 7));
        d.x += (goalX - d.x) * Math.min(1, dt * 8.5);
        d.y += (goalY - d.y) * Math.min(1, dt * 8.5);

        d.fireCd -= dt;
        if (d.fireCd <= 0 && enemies.length > 0) {
          const target = findBestTarget(d.x, d.y, 490);
          if (target) {
            const ang = Math.atan2(target.y - d.y, target.x - d.x);
            lasers.push({
              x: d.x,
              y: d.y,
              vx: Math.cos(ang) * 610,
              vy: Math.sin(ang) * 610,
              dmg: droneDmg,
              life: 0.95,
              pierceLeft: dronePierce,
              ignoreShield: droneIgnoreShield,
              hitIds: [],
              color: droneLv >= 4 ? "#22d3ee" : "#67e8f9",
            });
            d.fireCd = isOvercharge ? droneCdBase * 0.8 : droneCdBase;
          }
        }
      });
    }

    // 아군 레이저(본체 + 포탑 + 미니 드론) 이동 및 적중/관통
    lasers.forEach((l) => {
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.life -= dt;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.hp <= 0 || l.hitIds.includes(e)) continue;
        if (Math.hypot(e.x - l.x, e.y - l.y) < e.r + 6) {
          const isCrit = gameState.stats.critUnlocked && Math.random() < 0.25;
          let dealt = isCrit ? Math.round(l.dmg * 1.5) : l.dmg;
          if (e.kind === "shield_rusher" && !l.ignoreShield) {
            dealt = Math.max(1, Math.ceil(dealt * 0.5));
            spawnSparks(l.x, l.y, isCrit ? "#fde047" : "#94a3b8", isCrit ? 6 : 3, 110);
            if (isCrit) addPopup(e.x, e.y - e.r - 14, `CRIT -${dealt}`, "#fde047", 0.55);
            else if (Math.random() < 0.45) addPopup(e.x, e.y - e.r - 10, "반감!", "#93c5fd", 0.5);
          } else {
            const mod = applyBossDamageModifier(e, dealt);
            dealt = mod.dmg;
            if (mod.tag === "shield") {
              spawnSparks(l.x, l.y, "#67e8f9", 3, 95);
              if (Math.random() < 0.28) addPopup(e.x, e.y - e.r - 10, "🛡️ 위성 방어!", "#67e8f9", 0.5);
            } else if (mod.tag === "groggy") {
              spawnSparks(l.x, l.y, "#fde047", 6, 140);
              if (isCrit || Math.random() < 0.35) addPopup(e.x, e.y - e.r - 14, `💥 -${dealt}!`, "#fde047", 0.6);
            } else {
              spawnSparks(l.x, l.y, isCrit ? "#fde047" : (l.color || "#38bdf8"), isCrit ? 7 : 3, isCrit ? 145 : 95);
              if (isCrit) addPopup(e.x, e.y - e.r - 14, `CRIT -${dealt}!`, "#fde047", 0.6);
            }
          }
          e.hp -= dealt;
          e.hitFlash = 0.08;
          triggerChainLightning(e, dealt, gameState);
          l.hitIds.push(e);
          if (l.pierceLeft > 0) {
            l.pierceLeft -= 1;
          } else {
            l.life = 0;
            break;
          }
        }
      }
    });
    lasers = lasers.filter((l) => l.life > 0);

    // 광선검 충격파(검기) 이동 및 관통 적중 (투사체 반사 없음!)
    swordWaves.forEach((sw) => {
      sw.x += sw.vx * dt;
      sw.y += sw.vy * dt;
      sw.life -= dt;
      enemies.forEach((e) => {
        if (e.hp <= 0 || sw.hitIds.includes(e)) return;
        if (Math.hypot(e.x - sw.x, e.y - sw.y) < e.r + sw.r) {
          const isShield = e.kind === "shield_rusher";
          const isCrit = gameState.stats.critUnlocked && Math.random() < 0.25;
          const rawD = Math.round((isShield ? sw.dmg * 1.4 : sw.dmg) * (isCrit ? 1.5 : 1.0));
          const mod = applyBossDamageModifier(e, rawD);
          e.hp -= mod.dmg;
          e.hitFlash = 0.12;
          sw.hitIds.push(e);
          if (e.kind !== "boss" && e.kind !== "boss_sat") {
            const pushDir = sw.vx >= 0 ? 1 : -1;
            e.x = Math.max(12, Math.min(W - 12, e.x + pushDir * 36));
          }
          spawnSparks(e.x, e.y, "#67e8f9", 5, 130);
          if (isCrit) addPopup(e.x, e.y - e.r - 16, `🌊CRIT -${mod.dmg}!`, "#fde047", 0.65);
        }
      });
    });
    swordWaves = swordWaves.filter((sw) => sw.life > 0);

    lightningArcs.forEach((a) => { a.life -= dt; });
    lightningArcs = lightningArcs.filter((a) => a.life > 0);

    // 적 탄막 이동 및 정밀 충돌 판정 (병사 몸체 막기 우선 -> 통과 시 대형 중앙 기지 피격!)
    enemyShots.forEach((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.x < -60 || s.x > W + 60 || s.y < -60 || s.y > H + 60) {
        s.life = 0;
        return;
      }
      if (player.overheatTimer <= 0 && circleHitsPlayer(s.x, s.y, s.r)) {
        damageSoldier(s.playerDmg || 12, s.x, gameState, W, H);
        s.life = 0;
        return;
      }
      if (circleHitsCore(s.x, s.y, s.r, floorY)) {
        const infBonus = Math.floor(getInfSteps(gameState.wave) / 2);
        damageCore((s.coreDmg || 5) + infBonus, gameState, s.x, s.y, s.color === "#f59e0b" ? "#fbbf24" : "#f87171");
        s.life = 0;
      }
    });
    enemyShots = enemyShots.filter((s) => s.life > 0);

    // 적 AI 업데이트
    let bossDiedThisFrame = false;
    const bossRef = enemies.find((m) => m.kind === "boss" && m.hp > 0) || null;

    enemies.forEach((e) => {
      if (e.hp <= 0) {
        if (e.kind === "boss" && !bossDiedThisFrame) {
          bossDiedThisFrame = true;
          const bossPts = 1500 * (e.bossTier || 1);
          window.CodexScore.addScore(gameState, "combat", bossPts);
          addPopup(e.x, e.y - 20, `👑 +${bossPts.toLocaleString()}점!`, "#fde047", 1.3);
          spawnSparks(e.x, e.y, "#fde047", 36, 260);
          spawnSparks(e.x, e.y, "#f43f5e", 24, 200);
          addShake(10, 0.4);
        }
        return;
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.contactCd > 0) e.contactCd = Math.max(0, e.contactCd - dt);

      // 0) 보스 궤도 위성 (boss_sat)
      if (e.kind === "boss_sat") {
        if (!bossRef) {
          e.hp = 0;
          return;
        }
        const rotSpd = bossRef.phase === 2 ? 1.55 : 1.15;
        e.orbitAngle += dt * rotSpd;
        e.x = bossRef.x + Math.cos(e.orbitAngle) * e.orbitR;
        e.y = bossRef.y + Math.sin(e.orbitAngle) * e.orbitR;

        // 위성은 스위퍼 빔 시전 중이 아닐 때 병사와 기지 코어를 번갈아 조준해 견제탄 발사!
        if (bossRef.aiState !== "sweep_active" && bossRef.aiState !== "enter" && bossRef.aiState !== "groggy") {
          e.fireCd -= dt;
          if (e.fireCd <= 0 && enemyShots.length < 12) {
            const spd = 210 + bossRef.bossTier * 14;
            const tx = e.targetCore ? core.x : player.x;
            const ty = e.targetCore ? (floorY - core.h * 0.55) : player.y;
            const ang = Math.atan2(ty - e.y, tx - e.x);
            const cDmg = 6 + (bossRef.bossTier - 1) * 2;
            spawnEnemyShot(e.x, e.y, ang, spd, e.targetCore ? 6.5 : 5.5, e.targetCore ? "#f59e0b" : "#38bdf8", cDmg, 10);
            e.targetCore = !e.targetCore;
            e.fireCd = bossRef.phase === 2 ? 2.8 : 3.4;
          }
        }
        return;
      }

      // 1) & 2) 지상 돌진병 / 방패형 돌진병 (항상 바닥 접지!)
      if (e.kind === "rusher" || e.kind === "shield_rusher") {
        e.y = floorY - e.r;
        e.dir = e.x < core.x ? 1 : -1;
        const isShield = e.kind === "shield_rusher";

        if (e.aiState === "stunned" || e.aiState === "recover") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) e.aiState = "march";
        } else if (e.aiState === "telegraph") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "charge";
            e.stateTimer = isShield ? 0.52 : 0.50;
          }
        } else if (e.aiState === "charge") {
          const blitzMult = (activeMutation && activeMutation.id === "blitz_rush") ? 1.22 : 1.0;
          const chargeSpd = (isShield ? 215 + gameState.wave * 6 : 240 + gameState.wave * 7) * blitzMult * getInfSpdMult(gameState.wave);
          e.x += e.dir * chargeSpd * dt;
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "recover";
            e.stateTimer = isShield ? 0.55 : 0.45;
            e.chargeCd = isShield ? 2.8 : 2.5;
          }
        } else {
          e.x += e.dir * e.speed * dt;
          e.chargeCd -= dt;
          const distCore = Math.abs(e.x - core.x);
          const distPlayer = Math.hypot(e.x - player.x, e.y - player.y);
          const onScreen = e.x >= 32 && e.x <= W - 32;
          if (onScreen && e.chargeCd <= 0 && (distCore < 245 || (distPlayer < 215 && Math.abs(player.y - e.y) < 75))) {
            e.aiState = "telegraph";
            e.stateTimer = isShield ? 0.46 : 0.38;
          }
        }

        if (e.contactCd <= 0 && circleHitsPlayer(e.x, e.y, e.r)) {
          const dmg = e.aiState === "charge" ? (isShield ? 20 : 18) : (isShield ? 16 : 14);
          damageSoldier(dmg, e.x, gameState, W, H);
          e.contactCd = 0.7;
        }

        if (Math.abs(e.x - core.x) < core.w / 2 + e.r * 0.65) {
          const infCoreBonus = getInfSteps(gameState.wave);
          const coreDmg = (isShield ? 18 : 14) + ((activeMutation && activeMutation.id === "heavy_armor") ? 4 : 0) + infCoreBonus;
          e.hitCore = true;
          e.hp = 0;
          damageCore(coreDmg, gameState, e.x, floorY - 28, "#fb923c");
        }
      }
      // 3) 공중 사격 드론
      else if (e.kind === "shooter") {
        const desiredDist = Math.min(260, Math.max(150, W * 0.22));
        const desiredX = Math.max(46, Math.min(W - 46, player.x + e.side * desiredDist));
        const desiredY = Math.max(76, Math.min(floorY - 92, player.y - 115));

        const dx = desiredX - e.x;
        const dy = desiredY - e.y;
        const distToGoal = Math.hypot(dx, dy);
        if (distToGoal > 14) {
          e.x += (dx / distToGoal) * e.speed * dt;
          e.y += (dy / distToGoal) * e.speed * 0.65 * dt;
        }
        e.x = Math.max(20, Math.min(W - 20, e.x));

        const onScreen = e.x >= 26 && e.x <= W - 26;
        const shotSpd = Math.min(315, 225 + gameState.wave * 9);
        const volleyCd = Math.max(2.15, 2.75 - gameState.wave * 0.08);
        const maxLiveShots = bossWaveActive ? 12 : (gameState.wave >= 10 ? 11 : 8);

        if (e.burstRemaining > 0) {
          e.burstCd -= dt;
          if (e.burstCd <= 0) {
            const aimAng = player.overheatTimer > 0
              ? Math.atan2(floorY - core.h * 0.55 - e.y, core.x - e.x)
              : getAimAngle(e.x, e.y, shotSpd, 0.20);
            spawnEnemyShot(e.x, e.y, aimAng, shotSpd, 5.5, "#ef4444", 5, 12);
            e.burstRemaining -= 1;
            e.burstCd = 0.36;
            if (e.burstRemaining <= 0) e.fireCd = volleyCd;
          }
        } else if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0) {
            if (player.overheatTimer > 0 || e.patternIdx === 2) {
              // 기지 포격탄: 주황색 큰 탄환으로 중앙 기지를 직접 포격! (병사가 몸으로 막기 가능)
              const siegeAng = Math.atan2(floorY - core.h * 0.5 - e.y, core.x - e.x);
              const siegeSpd = Math.min(260, 200 + gameState.wave * 6);
              spawnEnemyShot(e.x, e.y, siegeAng, siegeSpd, 7.5, "#f59e0b", 7, 10);
              e.fireCd = volleyCd;
            } else if (e.patternIdx === 0) {
              const totalBurst = gameState.wave >= 5 ? 3 : 2;
              const aimAng = getAimAngle(e.x, e.y, shotSpd, 0.20);
              spawnEnemyShot(e.x, e.y, aimAng, shotSpd, 5.5, "#ef4444", 5, 12);
              e.burstRemaining = totalBurst - 1;
              e.burstCd = 0.36;
            } else {
              const aimAng = Math.atan2(player.y - e.y, player.x - e.x);
              const offsets = gameState.wave >= 10 ? [-0.45, -0.15, 0.15, 0.45] : [-0.38, 0, 0.38];
              offsets.forEach((off) => spawnEnemyShot(e.x, e.y, aimAng + off, shotSpd * 0.92, 5.5, "#ef4444", 5, 12));
              e.fireCd = volleyCd;
            }
            e.patternIdx = (e.patternIdx + 1) % 3;
          }
        } else if (onScreen) {
          e.fireCd -= dt;
          if (e.fireCd <= 0 && globalShooterCd <= 0 && enemyShots.length < maxLiveShots) {
            e.chargeTimer = 0.45;
            globalShooterCd = gameState.wave >= 10 ? 0.95 : 1.15;
          }
        }
      }
      // 4) 추격 요격기 (hunter)
      else if (e.kind === "hunter") {
        if (e.aiState === "stunned" || e.aiState === "recover") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "chase";
            e.lungeCd = Math.max(1.6, 2.35 - gameState.wave * 0.08);
          }
        } else if (e.aiState === "telegraph") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            const lungeSpd = Math.min(480, 375 + gameState.wave * 10);
            e.lungeVx = Math.cos(e.lockAngle) * lungeSpd;
            e.lungeVy = Math.sin(e.lockAngle) * lungeSpd;
            e.aiState = "lunge";
            e.stateTimer = 0.42;
          }
        } else if (e.aiState === "lunge") {
          e.x += e.lungeVx * dt;
          e.y += e.lungeVy * dt;
          e.stateTimer -= dt;
          if (e.x < 22 || e.x > W - 22 || e.y < 52 || e.y > floorY - 18) {
            e.x = Math.max(22, Math.min(W - 22, e.x));
            e.y = Math.max(52, Math.min(floorY - 18, e.y));
            e.stateTimer = 0;
          }
          if (e.stateTimer <= 0) {
            e.aiState = "recover";
            e.stateTimer = 0.68;
          }
        } else {
          const ang = Math.atan2(player.y - e.y, player.x - e.x);
          e.x += Math.cos(ang) * e.speed * dt;
          e.y += Math.sin(ang) * e.speed * dt;
          e.lungeCd -= dt;
          const distP = Math.hypot(player.x - e.x, player.y - e.y);
          const onScreen = e.x >= 32 && e.x <= W - 32;
          if (onScreen && e.lungeCd <= 0 && distP < 275) {
            e.aiState = "telegraph";
            e.stateTimer = 0.42;
            e.lockX = player.x;
            e.lockY = player.y;
            e.lockAngle = Math.atan2(e.lockY - e.y, e.lockX - e.x);
          }
        }

        if (e.contactCd <= 0 && circleHitsPlayer(e.x, e.y, e.r)) {
          const dmg = e.aiState === "lunge" ? 18 : 14;
          damageSoldier(dmg, e.x, gameState, W, H);
          e.contactCd = 0.7;
          if (e.aiState === "lunge") {
            e.aiState = "recover";
            e.stateTimer = 0.55;
          }
        }
      }
      // 5) 보스 (수식 군주 v14 — 궤도 위성 약점 파괴 + 진자 레이저 스위퍼!)
      else if (e.kind === "boss") {
        e.ringAngle += dt * (e.phase === 2 ? 2.6 : 1.4);

        const aliveSats = enemies.filter((m) => m.kind === "boss_sat" && m.hp > 0).length;

        // 모든 궤도 위성 파괴 시 즉시 그로기(약점 노출)!
        if (e.satellitesActive && aliveSats === 0 && e.aiState !== "enter" && e.aiState !== "groggy") {
          e.satellitesActive = false;
          e.aiState = "groggy";
          e.stateTimer = e.phase === 2 ? 3.5 : 4.0;
          e.satRegenCycles = 0;
          addShake(8, 0.3);
          spawnSparks(e.x, e.y, "#fde047", 28, 220);
          addPopup(e.x, e.y - e.r - 22, "💥 방어막 파괴! 약점 노출 (1.65배)!", "#fde047", 1.5);
          window.GameMain.showToast("💥 모든 궤도 위성 파괴! 보스가 그로기 상태가 되어 1.65배 피해를 받습니다!");
        }

        // 페이즈 2 전환 & 구간별 지원군 소환
        const hpRatio = e.hp / e.maxHp;
        if (e.hp > 0 && e.aiState !== "enter") {
          if (!e.summoned75 && hpRatio <= 0.75) {
            e.summoned75 = true;
            const list75 = e.bossTier >= 2 ? ["shield_rusher", "hunter", "rusher"] : ["rusher", "hunter"];
            triggerBossSummon(e, W, floorY, gameState.wave, list75);
          }
          if (!e.summoned50 && hpRatio <= 0.50) {
            e.summoned50 = true;
            e.phase = 2;
            addShake(7, 0.3);
            spawnSparks(e.x, e.y, "#f43f5e", 26, 220);
            const p2Sats = e.bossTier >= 2 ? 4 : 3;
            deployBossSatellites(e, p2Sats);
            if (e.aiState === "groggy") {
              e.aiState = "hover";
              e.actionCd = 0.8;
            }
            window.GameMain.showToast(
              `🔥 보스 2페이즈 돌입! 궤도 위성 ${p2Sats}기 전개 & 쌍열 레이저 스위퍼 해금!`
            );
            const list50 = e.bossTier >= 2
              ? ["shield_rusher", "shield_rusher", "hunter"]
              : ["shield_rusher", "hunter"];
            triggerBossSummon(e, W, floorY, gameState.wave, list50);
          }
          if (!e.summoned25 && hpRatio <= 0.25) {
            e.summoned25 = true;
            const list25 = e.bossTier >= 2 ? ["shield_rusher", "shield_rusher", "hunter"] : ["shield_rusher", "rusher"];
            triggerBossSummon(e, W, floorY, gameState.wave, list25);
          }

          const minions = enemies.filter((m) => m.kind !== "boss" && m.kind !== "boss_sat");
          if (minions.length < 2 && e.aiState !== "groggy") {
            e.extraSummonCd -= dt;
            if (e.extraSummonCd <= 0) {
              triggerBossSummon(e, W, floorY, gameState.wave, [Math.random() < 0.5 ? "shield_rusher" : "rusher"]);
              e.extraSummonCd = e.phase === 2 ? 13 : 17;
            }
          }
        }

        const topCenterY = Math.max(96, floorY - 245);

        if (e.aiState === "enter") {
          e.x += (W / 2 - e.x) * Math.min(1, dt * 3.0);
          e.y += (topCenterY - e.y) * Math.min(1, dt * 2.5);
          if (Math.abs(e.y - topCenterY) < 10) {
            e.aiState = "hover";
            e.actionCd = 1.1;
          }
        } else if (e.aiState === "groggy") {
          // 그로기 상태: 중앙 중저공으로 내려앉아 공격 중단 + 약점 노출!
          const grogY = Math.min(floorY - core.h - 70, topCenterY + 70);
          e.x += (W / 2 - e.x) * Math.min(1, dt * 3.0);
          e.y += (grogY - e.y) * Math.min(1, dt * 3.2);
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "hover";
            e.actionCd = 0.7;
          }
        } else if (e.aiState === "hover") {
          const targetX = W / 2 + Math.sin(performance.now() * 0.0014) * Math.min(190, W * 0.22);
          const targetY = topCenterY + Math.sin(performance.now() * 0.003) * 16;
          e.x += (targetX - e.x) * Math.min(1, dt * 2.8);
          e.y += (targetY - e.y) * Math.min(1, dt * 2.8);
          e.actionCd -= dt;
          if (e.actionCd <= 0) {
            // 위성이 없어진 뒤 2사이클이 지나면 위성 재전개!
            if (!e.satellitesActive && e.satRegenCycles >= 2) {
              const cnt = e.phase === 2 ? (e.bossTier >= 2 ? 4 : 3) : (e.bossTier >= 2 ? 3 : 2);
              deployBossSatellites(e, cnt);
              e.actionCd = 1.0;
              return;
            }
            const actionCount = e.bossTier >= 2 ? 3 : 2;
            if (e.nextAction === 0) {
              e.aiState = "sweep_prep";
            } else if (e.nextAction === 1) {
              e.aiState = "burst_charge";
              e.stateTimer = e.phase === 2 ? 0.52 : 0.65;
            } else {
              e.aiState = "core_ring_charge";
              e.stateTimer = 0.70;
            }
            e.nextAction = (e.nextAction + 1) % actionCount;
          }
        } else if (e.aiState === "sweep_prep") {
          // 상단 중앙으로 정렬 후 진자 스위퍼 예고 시작
          const dx = W / 2 - e.x;
          const dy = topCenterY - e.y;
          const d = Math.hypot(dx, dy);
          if (d < 12) {
            e.x = W / 2;
            e.y = topCenterY;
            e.sweepDir = Math.random() < 0.5 ? 1 : -1;
            e.sweepDual = e.phase === 2 || e.bossTier >= 2;
            const halfArc = e.sweepDual ? 0.62 : 0.92; // P1: 약 ±53°, P2 쌍열: 중심 ±35° (양 갈래가 ±65°까지 스윕)
            e.sweepStart = Math.PI * 0.5 - e.sweepDir * halfArc;
            e.sweepEnd = Math.PI * 0.5 + e.sweepDir * halfArc;
            e.sweepAngle = e.sweepStart;
            e.sweepDuration = e.phase === 2 ? 2.45 : 2.25;
            e.sweepElapsed = 0;
            e.aiState = "sweep_telegraph";
            e.stateTimer = e.phase === 2 ? 0.80 : 0.95;
          } else {
            e.x += (dx / d) * 280 * dt;
            e.y += (dy / d) * 280 * dt;
          }
        } else if (e.aiState === "sweep_telegraph") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "sweep_active";
            e.sweepElapsed = 0;
            e.sweepHitCore = false;
            addShake(4.5, 0.22);
          }
        } else if (e.aiState === "sweep_active") {
          e.sweepElapsed += dt;
          const t = Math.min(1, e.sweepElapsed / e.sweepDuration);
          // 부드러운 S-커브(easeInOutSine) 진자 움직임
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
          e.sweepAngle = e.sweepStart + (e.sweepEnd - e.sweepStart) * eased;

          // 스위퍼 레이저 빔 피격 판정
          const beamLen = Math.hypot(W, H);
          const angles = getSweeperBeamAngles(e);
          angles.forEach((ang) => {
            const ex = e.x + Math.cos(ang) * beamLen;
            const ey = e.y + Math.sin(ang) * beamLen;
            const dist = pointToSegmentDist(player.x, player.y, e.x, e.y, ex, ey);
            if (dist <= 19) {
              damageSoldier(16, e.x, gameState, W, H);
            }
            // 스위퍼 빔이 중앙 기지 돔을 통과하면 스윕당 1회 기지 피해!
            if (!e.sweepHitCore) {
              const coreDist = pointToSegmentDist(core.x, floorY - core.h * 0.5, e.x, e.y, ex, ey);
              if (coreDist <= core.w * 0.36) {
                e.sweepHitCore = true;
                const beamCoreDmg = (e.phase === 2 ? 10 : 8) + (e.bossTier - 1) * 3;
                damageCore(beamCoreDmg, gameState, core.x, floorY - core.h + 18, "#f43f5e");
              }
            }
          });

          if (t >= 1) {
            e.satRegenCycles += 1;
            e.aiState = "recover";
            e.stateTimer = e.phase === 2 ? 0.85 : 1.05;
          }
        } else if (e.aiState === "burst_charge") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "burst_fire";
            e.burstRemaining = e.phase === 2 ? 3 : 2;
            e.burstCd = 0;
          }
        } else if (e.aiState === "burst_fire") {
          e.burstCd -= dt;
          if (e.burstCd <= 0) {
            const spd = e.phase === 2 ? 275 : 245;
            const aim = getAimAngle(e.x, e.y, spd, 0.20);
            spawnEnemyShot(e.x, e.y, aim, spd, 6.5, "#f43f5e", 7, 13);
            e.burstRemaining -= 1;
            e.burstCd = e.phase === 2 ? 0.32 : 0.38;
            if (e.burstRemaining <= 0) {
              e.satRegenCycles += 1;
              e.aiState = "recover";
              e.stateTimer = e.phase === 2 ? 0.85 : 1.05;
            }
          }
        } else if (e.aiState === "core_ring_charge") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            const count = e.phase === 2 ? 10 : 8;
            const ringSpd = e.phase === 2 ? 205 : 185;
            const baseRot = Math.random() * 0.4;
            for (let k = 0; k < count; k++) {
              const a = baseRot + (Math.PI * 2 * k) / count;
              spawnEnemyShot(e.x, e.y, a, ringSpd, 6.5, "#c084fc", 6, 12);
            }
            addShake(4.5, 0.18);
            e.satRegenCycles += 1;
            e.aiState = "recover";
            e.stateTimer = e.phase === 2 ? 0.95 : 1.15;
          }
        } else if (e.aiState === "recover") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.aiState = "hover";
            e.actionCd = e.phase === 2 ? 0.85 : 1.15;
          }
        }

        if (e.contactCd <= 0 && e.aiState !== "groggy" && circleHitsPlayer(e.x, e.y, e.r - 4)) {
          damageSoldier(16, e.x, gameState, W, H);
          e.contactCd = 0.75;
        }
      }
    });

    // 사망 폭발 파티클 및 처치 점수 지급 (기지 자폭 제외)
    enemies.forEach((e) => {
      if (e.hp <= 0 && e.kind !== "boss") {
        const col =
          e.kind === "boss_sat" ? "#38bdf8"
          : e.kind === "rusher" ? "#fb923c"
          : e.kind === "shield_rusher" ? "#38bdf8"
          : e.kind === "shooter" ? "#f43f5e"
          : "#c084fc";
        spawnSparks(e.x, e.y, col, e.kind === "boss_sat" ? 16 : 10, 150);
        if (!e.hitCore && !e.scored) {
          e.scored = true;
          const basePts =
            e.kind === "boss_sat" ? 150
            : e.kind === "shield_rusher" ? 85
            : e.kind === "shooter" ? 65
            : e.kind === "hunter" ? 55
            : 40;
          const mutMult = activeMutation ? activeMutation.scoreMult : 1.0;
          const killPts = Math.round(basePts * mutMult);
          window.CodexScore.addScore(gameState, "combat", killPts);
          addPopup(e.x, e.y - e.r - 4, e.kind === "boss_sat" ? `🛰️ 위성 격파 +${killPts}` : `+${killPts}`, "#fde68a", 0.85);

          // 유물 [🛡️ 실드 리액터] ★1~★5: 적 처치 시 슈트 실드 회복 (+6 → +22)
          const srLv = relicLv(gameState, "shield_reactor");
          if (srLv > 0 && player.overheatTimer <= 0 && gameState.suitShield < gameState.maxSuitShield) {
            const healAmt = [0, 6, 9, 12, 16, 22][srLv] || 6;
            gameState.suitShield = Math.min(gameState.maxSuitShield, gameState.suitShield + healAmt);
            window.GameMain.syncSuitShield();
          }
        }
      }
    });

    if (bossDiedThisFrame) {
      enemies.forEach((m) => {
        if (m.kind !== "boss" && m.hp > 0) spawnSparks(m.x, m.y, "#fde047", 8, 120);
      });
      enemies = [];
      enemyShots = [];
    } else {
      enemies = enemies.filter((e) => e.hp > 0);
    }

    particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      p.life -= dt;
    });
    particles = particles.filter((p) => p.life > 0);

    popups.forEach((pp) => {
      pp.y -= 32 * dt;
      pp.life -= dt;
    });
    popups = popups.filter((pp) => pp.life > 0);

    updateHud(gameState);

    if (gameState.coreHp <= 0) {
      onDefeat();
      return;
    }

    if (bossWaveActive && bossDiedThisFrame) {
      onVictory();
      return;
    }

    if (!bossWaveActive && spawnQueue === 0 && enemies.length === 0) {
      onVictory();
    }
  }

  function render(ctx, W, H, gameState, input) {
    const floorY = H * 0.78;
    const sx = shakeTimer > 0 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
    const sy = shakeTimer > 0 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

    ctx.save();
    ctx.translate(sx, sy);

    if (combatBg.ready && combatBg.img) {
      // 비율을 유지하며 전투 캔버스 전체에 꽉 차게 렌더링 (화성 바닥이 floorY에 자연스럽게 맞도록)
      const imgRatio = combatBg.img.width / combatBg.img.height;
      const viewRatio = W / H;
      let sx = 0, sy = 0, sw = combatBg.img.width, sh = combatBg.img.height;
      if (imgRatio > viewRatio) {
        sw = combatBg.img.height * viewRatio;
        sx = (combatBg.img.width - sw) / 2;
      } else {
        sh = combatBg.img.width / viewRatio;
        sy = (combatBg.img.height - sh) / 2;
      }
      ctx.drawImage(combatBg.img, sx, sy, sw, sh, 0, 0, W, H);
      if (bossWaveActive) {
        ctx.fillStyle = "rgba(88, 28, 135, 0.22)";
        ctx.fillRect(0, 0, W, floorY);
      }
    } else {
      ctx.fillStyle = bossWaveActive ? "#12091d" : "#090d16";
      ctx.fillRect(-12, -12, W + 24, H + 24);

      // 화성 느낌 기본 바닥 (combat_bg.png 미삽입 시 폴백)
      ctx.fillStyle = "#7c2d12";
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = "#c2410c";
      ctx.fillRect(0, floorY, W, 6);
    }

    // 보스 진자 레이저 스위퍼 렌더링 (예고선 & 활성 빔)
    const activeBoss = enemies.find((e) => e.kind === "boss");
    const aliveSatCount = enemies.filter((e) => e.kind === "boss_sat" && e.hp > 0).length;

    if (activeBoss && (activeBoss.aiState === "sweep_telegraph" || activeBoss.aiState === "sweep_active")) {
      const beamLen = Math.hypot(W, H);
      const angles = getSweeperBeamAngles(activeBoss);

      if (activeBoss.aiState === "sweep_telegraph") {
        const pulse = 0.45 + 0.45 * Math.sin(performance.now() * 0.03);
        angles.forEach((ang) => {
          ctx.save();
          ctx.strokeStyle = `rgba(253, 224, 71, ${pulse})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.moveTo(activeBoss.x, activeBoss.y);
          ctx.lineTo(activeBoss.x + Math.cos(ang) * beamLen, activeBoss.y + Math.sin(ang) * beamLen);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        });
        ctx.fillStyle = "#fef08a";
        ctx.font = "bold 13.5px sans-serif";
        ctx.textAlign = "center";
        const dirTxt = activeBoss.sweepDir > 0 ? "우 → 좌" : "좌 → 우";
        ctx.fillText(
          `⚡ ${activeBoss.sweepDual ? "쌍열 " : ""}레이저 스위퍼 예고 (${dirTxt})! 제트팩으로 넘으세요!`,
          W / 2,
          activeBoss.y + activeBoss.r + 34
        );
      } else {
        angles.forEach((ang) => {
          const ex = activeBoss.x + Math.cos(ang) * beamLen;
          const ey = activeBoss.y + Math.sin(ang) * beamLen;
          ctx.save();
          ctx.lineCap = "round";
          ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
          ctx.lineWidth = 26;
          ctx.beginPath();
          ctx.moveTo(activeBoss.x, activeBoss.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = "#f43f5e";
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(activeBoss.x, activeBoss.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = "#fef2f2";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(activeBoss.x, activeBoss.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.restore();
        });
      }
    }

    // 대형 중앙 기지 (장갑 돔 + 상단 착지 발판 + HP 연동 균열/피격 플래시)
    const coreHpRatio = Math.max(0, gameState.coreHp / gameState.maxCoreHp);
    const domeLeft = core.x - core.w / 2;
    const domeTop = floorY - core.h;

    ctx.save();
    // 외곽 에너지 돔 아치 (히트박스 체감 강화)
    ctx.fillStyle = core.hitFlash > 0
      ? "rgba(254, 202, 202, 0.55)"
      : coreHpRatio <= 0.4
      ? "rgba(239, 68, 68, 0.16)"
      : "rgba(56, 189, 248, 0.14)";
    ctx.strokeStyle = core.hitFlash > 0
      ? "#fef08a"
      : coreHpRatio <= 0.4
      ? "#f87171"
      : "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(core.x, floorY, core.w / 2, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 내부 장갑 코어 본체
    const bodyW = core.w * 0.78;
    const bodyH = core.h * 0.88;
    ctx.fillStyle = core.hitFlash > 0 ? "#ef4444" : (coreHpRatio <= 0.4 ? "#7f1d1d" : "#0369a1");
    ctx.beginPath();
    ctx.roundRect(core.x - bodyW / 2, floorY - bodyH, bodyW, bodyH, [16, 16, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = core.hitFlash > 0 ? "#fef08a" : "#7dd3fc";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 중앙 에너지 코어 창
    ctx.fillStyle = coreHpRatio <= 0.4 ? "#f87171" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(core.x, floorY - bodyH * 0.48, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(core.x, floorY - bodyH * 0.48, 7, 0, Math.PI * 2);
    ctx.fill();

    // HP 60% 이하 시 장갑 균열 표시
    if (coreHpRatio <= 0.6) {
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(core.x - 30, floorY - bodyH + 14);
      ctx.lineTo(core.x - 14, floorY - bodyH + 34);
      ctx.lineTo(core.x - 24, floorY - bodyH + 54);
      if (coreHpRatio <= 0.35) {
        ctx.moveTo(core.x + 28, floorY - bodyH + 18);
        ctx.lineTo(core.x + 12, floorY - bodyH + 42);
        ctx.lineTo(core.x + 26, floorY - bodyH + 66);
      }
      ctx.stroke();
    }

    // 상단 지붕 착지 패드 (기존 착지 높이 floorY - core.h 와 정확히 일치!)
    ctx.fillStyle = "#34d399";
    ctx.fillRect(domeLeft + 10, domeTop - 3, core.w - 20, 5);
    ctx.restore();

    const showTurret = gameState.stats.turretTier >= 1 || relicLv(gameState, "turret_overdrive") > 0;
    if (showTurret) {
      ctx.fillStyle = (gameState.stats.turretTier >= 2 || relicLv(gameState, "turret_overdrive") > 0) ? "#fde047" : "#10b981";
      ctx.fillRect(core.x - 11, floorY - core.h - 14, 22, 11);
    }

    // 광선검 베기 호 연출
    if (gameState.stats.hasLightsaber && saberSlashTimer > 0.22) {
      ctx.strokeStyle = gameState.stats.wideSaber ? "rgba(253, 224, 71, 0.9)" : "rgba(167, 243, 208, 0.9)";
      ctx.lineWidth = gameState.stats.wideSaber ? 7 : 5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, saberRadiusShown, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 아군 레이저
    lasers.forEach((l) => {
      ctx.strokeStyle = l.color || "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x - l.vx * 0.032, l.y - l.vy * 0.032);
      ctx.stroke();
    });

    // 유물 [🌊 광선검 충격파] 관통 검기 아크
    swordWaves.forEach((sw) => {
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.rotate(sw.ang);
      ctx.strokeStyle = "rgba(103, 232, 249, 0.95)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, sw.r, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.strokeStyle = "rgba(254, 249, 195, 0.9)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(2, 0, sw.r - 4, -Math.PI * 0.28, Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();
    });

    // 유물 [⚡ 연쇄 감전 코어] 번개 아크
    lightningArcs.forEach((arc) => {
      ctx.save();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.5;
      const mx = (arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 18;
      const my = (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 18;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    });

    // 적 탄막
    enemyShots.forEach((s) => {
      ctx.fillStyle = s.color === "#c084fc" ? "rgba(192, 132, 252, 0.32)" : s.color === "#38bdf8" ? "rgba(56, 189, 248, 0.32)" : s.color === "#f59e0b" ? "rgba(245, 158, 11, 0.40)" : "rgba(239, 68, 68, 0.30)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = s.color || "#ef4444";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fef2f2";
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2, s.r - 3.5), 0, Math.PI * 2);
      ctx.fill();
    });

    // 보스-위성 에너지 연결선
    if (activeBoss && aliveSatCount > 0) {
      enemies.forEach((sat) => {
        if (sat.kind !== "boss_sat" || sat.hp <= 0) return;
        ctx.save();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(activeBoss.x, activeBoss.y);
        ctx.lineTo(sat.x, sat.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      });
    }

    // 적 렌더링
    enemies.forEach((e) => {
      if (e.kind === "hunter" && e.aiState === "telegraph") {
        const lineLen = 280;
        ctx.save();
        ctx.strokeStyle = "rgba(248, 113, 113, 0.9)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.lockAngle) * lineLen, e.y + Math.sin(e.lockAngle) * lineLen);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (e.kind === "shooter" && e.chargeTimer > 0) {
        ctx.strokeStyle = "rgba(253, 224, 71, 0.9)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 4 + e.chargeTimer * 28, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (e.kind === "boss") {
        // 위성 방어막 연출 (위성이 살아있을 때 푸른 쉴드 링!)
        if (aliveSatCount > 0) {
          ctx.save();
          ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
          ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (e.aiState === "groggy") {
          // 그로기 약점 노출 연출
          const gPulse = 0.5 + 0.4 * Math.sin(performance.now() * 0.025);
          ctx.save();
          ctx.strokeStyle = `rgba(253, 224, 71, ${gPulse})`;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 16, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 회전 에너지 링
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.ringAngle);
        ctx.strokeStyle = e.aiState === "groggy" ? "#fde047" : (e.phase === 2 ? "#f43f5e" : "#c084fc");
        ctx.lineWidth = 4;
        ctx.setLineDash([18, 12]);
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (e.aiState === "burst_charge" || e.aiState === "core_ring_charge") {
          ctx.strokeStyle = "rgba(253, 224, 71, 0.92)";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 24 + e.stateTimer * 24, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 본체 (저그 오버로드/레비아탄 도트 스프라이트 + 폴백)
        const bossPulse = 1 + Math.sin(performance.now() * 0.006) * 0.04;
        const bossSize = e.r * 2.55;
        if (e.phase === 2 && e.aiState !== "groggy") {
          ctx.save();
          ctx.fillStyle = "rgba(244, 63, 94, 0.22)";
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (!drawEnemyPixelSprite(ctx, "boss", e.x, e.y + 4, bossSize, bossSize, 1, bossPulse, e.hitFlash, e.aiState === "groggy")) {
          ctx.fillStyle = e.hitFlash > 0 ? "#fef08a" : e.aiState === "groggy" ? "#854d0e" : (e.phase === 2 ? "#9f1239" : "#6b21a8");
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = e.aiState === "groggy" ? "#fde047" : (e.phase === 2 ? "#fda4af" : "#e9d5ff");
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.fillStyle = e.aiState === "groggy" ? "#fef08a" : (e.phase === 2 ? "#fde047" : "#38bdf8");
          ctx.beginPath();
          ctx.arc(e.x + (player.x > e.x ? 7 : -7), e.y, 12, 0, Math.PI * 2);
          ctx.fill();
        }

        if (e.aiState === "groggy") {
          ctx.fillStyle = "#fde047";
          ctx.font = "bold 12px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`💥 약점 노출 (${e.stateTimer.toFixed(1)}s)`, e.x, e.y - e.r - 12);
        }
        return;
      }

      // 보스 궤도 위성 (boss_sat — 저그 생체 고치 도트 스프라이트)
      if (e.kind === "boss_sat") {
        const satPulse = 1 + Math.sin(performance.now() * 0.008 + e.orbitAngle) * 0.07;
        if (!drawEnemyPixelSprite(ctx, "boss_sat", e.x, e.y, e.r * 2.6, e.r * 2.6, 1, satPulse, e.hitFlash, false)) {
          ctx.save();
          ctx.fillStyle = e.hitFlash > 0 ? "#fef08a" : "#0284c7";
          ctx.strokeStyle = "#67e8f9";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(e.x, e.y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const bw = 30;
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 9, bw, 4);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 9, bw * ratio, 4);
        return;
      }

      // Rusher (저글링) / Shield Rusher (중장갑 방패 저그)
      const nowMs = performance.now();
      if (e.kind === "rusher" || e.kind === "shield_rusher") {
        const isTele = e.aiState === "telegraph";
        const isStun = e.aiState === "stunned";
        const isCharge = e.aiState === "charge";
        const bobY = (isStun || isTele) ? 0 : -Math.abs(Math.sin(nowMs * (isCharge ? 0.028 : 0.014) + e.x * 0.05)) * (isCharge ? 5 : 3);
        const drawSz = e.kind === "shield_rusher" ? e.r * 2.9 : e.r * 2.85;

        if (isTele) {
          ctx.save();
          ctx.fillStyle = "rgba(239, 68, 68, 0.32)";
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const drawn = drawEnemyPixelSprite(ctx, e.kind, e.x, e.y + bobY - 2, drawSz, drawSz, e.dir, 1, e.hitFlash, isStun);
        if (!drawn) {
          ctx.fillStyle = e.hitFlash > 0
            ? "#fef08a"
            : isTele
            ? "#ef4444"
            : isStun
            ? "#64748b"
            : e.kind === "shield_rusher"
            ? "#9a3412"
            : "#fb923c";
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (e.kind === "shield_rusher") {
          ctx.strokeStyle = "rgba(103, 232, 249, 0.9)";
          ctx.lineWidth = 4;
          ctx.beginPath();
          const startA = e.dir > 0 ? -Math.PI * 0.40 : Math.PI * 0.60;
          const endA = e.dir > 0 ? Math.PI * 0.40 : Math.PI * 1.40;
          ctx.arc(e.x + e.dir * 5, e.y + bobY, e.r + 5, startA, endA);
          ctx.stroke();
        }
        if (isTele) {
          ctx.fillStyle = "#fde047";
          ctx.font = "bold 16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("!", e.x, e.y - e.r - 14);
        }
      } else if (e.kind === "shooter") {
        // 공중 포격 충 (히드라/산성 포드 도트 스프라이트)
        const hoverY = Math.sin(nowMs * 0.0055 + e.x * 0.04) * 3.5;
        const faceDir = player.x >= e.x ? 1 : -1;
        const drawSz = e.r * 3.0;
        if (!drawEnemyPixelSprite(ctx, "shooter", e.x, e.y + hoverY, drawSz, drawSz, faceDir, 1, e.hitFlash, false)) {
          ctx.fillStyle = e.hitFlash > 0 ? "#fef08a" : "#f43f5e";
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.kind === "hunter") {
        // 추격 요격기 (뮤탈리스크 도트 스프라이트)
        const isDim = e.aiState === "recover" || e.aiState === "stunned";
        const flapY = 1 + Math.sin(nowMs * 0.022 + e.x * 0.05) * 0.10;
        const faceDir = e.aiState === "lunge" ? (e.lungeVx >= 0 ? 1 : -1) : (player.x >= e.x ? 1 : -1);
        const drawSz = e.r * 3.1;
        if (e.aiState === "telegraph") {
          ctx.save();
          ctx.fillStyle = "rgba(239, 68, 68, 0.30)";
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (!drawEnemyPixelSprite(ctx, "hunter", e.x, e.y, drawSz, drawSz, faceDir, flapY, e.hitFlash, isDim)) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.fillStyle = e.hitFlash > 0
            ? "#fef08a"
            : e.aiState === "telegraph"
            ? "#ef4444"
            : isDim
            ? "#a8a29e"
            : "#c084fc";
          ctx.beginPath();
          ctx.moveTo(0, -e.r - 2);
          ctx.lineTo(e.r + 3, 0);
          ctx.lineTo(0, e.r + 2);
          ctx.lineTo(-e.r - 3, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      const bw = e.kind === "shield_rusher" ? 34 : 28;
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 9, bw, 4);
      ctx.fillStyle = e.kind === "shield_rusher" ? "#38bdf8" : "#22c55e";
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 9, bw * ratio, 4);
    });

    // 유물 [🤖 호위 미니 드론] 렌더링
    const droneLv = relicLv(gameState, "mini_drone");
    miniDrones.forEach((d) => {
      ctx.save();
      ctx.fillStyle = droneLv >= 5 ? "#fde047" : "#0ea5e9";
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 드론 눈 + 날개
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#67e8f9";
      ctx.beginPath();
      ctx.arc(d.x, d.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x - 14, d.y - 4);
      ctx.lineTo(d.x - 9, d.y - 1);
      ctx.moveTo(d.x + 14, d.y - 4);
      ctx.lineTo(d.x + 9, d.y - 1);
      ctx.stroke();
      ctx.restore();
    });

    window.GameMain.drawPlayerSprite(ctx, {
      x: player.x,
      y: player.y,
      w: player.w,
      h: player.h,
      facing: player.facing,
      hasJetpack: true,
      isWalking: Boolean(Math.abs(player.vx) > 8 && player.grounded && player.overheatTimer <= 0),
      isThrusting: Boolean(input && input.jetpackHeld && player.fuel > 0 && !player.refuelLocked && player.overheatTimer <= 0),
      isOverheated: player.overheatTimer > 0,
      invulnTimer: player.invulnTimer,
      showFuelBar: player.fuel < player.maxFuel,
      fuelRatio: player.fuel / player.maxFuel,
      refuelLocked: player.refuelLocked,
    });

    // 파티클 & 전투 텍스트 팝업
    particles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });

    popups.forEach((pp) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pp.life / pp.maxLife));
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.restore();
    });

    // 보스 상단 HP 바 오버레이 (위성 방어막 / 그로기 상태 함께 표시)
    if (activeBoss) {
      const barW = Math.min(480, W * 0.65);
      const bx = W / 2 - barW / 2;
      const by = 48;
      const ratio = Math.max(0, activeBoss.hp / activeBoss.maxHp);
      const stateTag = aliveSatCount > 0
        ? ` · 🛡️ 위성 ${aliveSatCount}기 (피해 65%↓)`
        : activeBoss.aiState === "groggy"
        ? " · 💥 약점 노출 (1.65배!)"
        : (activeBoss.phase === 2 ? " · 분노!" : "");

      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle = activeBoss.aiState === "groggy" ? "#fde047" : (activeBoss.phase === 2 ? "#f43f5e" : "#c084fc");
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - 10, by - 18, barW + 20, 38, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = activeBoss.aiState === "groggy" ? "#fef08a" : (activeBoss.phase === 2 ? "#fda4af" : "#e9d5ff");
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        `👑 수식 군주 Lv.${activeBoss.bossTier} (${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp})${stateTag}`,
        W / 2,
        by - 4
      );
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, by + 4, barW, 10);
      ctx.fillStyle = activeBoss.aiState === "groggy" ? "#eab308" : (activeBoss.phase === 2 ? "#ef4444" : "#a855f7");
      ctx.fillRect(bx, by + 4, barW * ratio, 10);
    }

    ctx.restore();
  }

  function adminClearEnemies() {
    spawnQueue = 0;
    enemies.forEach((e) => { e.hp = 0; });
    enemyShots = [];
  }

  return { start, update, render, adminClearEnemies };
})();
