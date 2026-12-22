// v14 무한 모드 확장 모듈 (전투 유물 6종 — 호위 미니 드론 추가):
// 1) 탕탕특공대식 3택 1 전투 유물 별 강화 (6종 전투 특화 × ★1~★5)
//    - 식 투입 조건 보류 -> 선택 즉시 강화 적용!
//    - 광선검·검기·반동 충격파의 투사체 반사 제외 원칙 유지
// 2) 무한 모드(W7+) 웨이브 변이 5종
window.InfiniteRelics = (function () {
  const MAX_STAR = 5;

  const RELICS = [
    {
      id: "chain_lightning",
      icon: "⚡",
      name: "연쇄 감전 코어",
      tag: "전투 · 연쇄",
      levels: [
        "적중 시 인근 적 1기에게 35% 피해 번개 전이",
        "적중 시 인근 적 1기에게 45% 피해 번개 전이",
        "적중 시 인근 적 2기에게 50% 피해 번개 전이",
        "적중 시 인근 적 2기에게 60% 피해 번개 전이",
        "★MAX: 인근 적 3기에게 70% 피해 연쇄 번개!",
      ],
    },
    {
      id: "saber_wave",
      icon: "🌊",
      name: "광선검 충격파",
      tag: "전투 · 검기",
      levels: [
        "베기 시 관통 검기 발사 (미해금 시 0.9s 자동 검기)",
        "검기 피해 +30% · 크기 확대",
        "검기 피해 +55% · 발사 속도 상승",
        "검기 피해 +85% · 쿨다운 단축",
        "★MAX: 쌍열 관통 검기(2발) 발사!",
      ],
    },
    {
      id: "multi_shot",
      icon: "🔫",
      name: "다연장 탄창",
      tag: "전투 · 발수",
      levels: [
        "레이저총 동시 발사 +1발 (부채꼴 전개)",
        "레이저총 동시 발사 +1발 · 탄속 +12%",
        "레이저총 동시 발사 +2발 (부채꼴 전개)",
        "레이저총 동시 발사 +2발 · 피해 +15%",
        "★MAX: 레이저총 동시 발사 +3발 집중 포화!",
      ],
    },
    {
      id: "turret_overdrive",
      icon: "🎯",
      name: "포탑 오버드라이브",
      tag: "방어 · 포탑",
      levels: [
        "포탑 연사 +20% · 1회 관통 (미해금 시 미니 포탑)",
        "포탑 연사 +35% · 피해 +18%",
        "포탑 연사 +45% · 2회 관통",
        "포탑 연사 +55% · 추가 보조 탄환",
        "★MAX: 고속 관통 쌍열/삼열 포탑 풀가동!",
      ],
    },
    {
      id: "shield_reactor",
      icon: "🛡️",
      name: "실드 리액터",
      tag: "전투 · 생존",
      levels: [
        "적 처치 시 실드 +6 · 과열 냉각 2.5s → 2.0s",
        "적 처치 시 실드 +9 · 과열 냉각 1.8s",
        "적 처치 시 실드 +12 · 과열 냉각 1.6s",
        "적 처치 시 실드 +16 · 과열 냉각 1.4s",
        "★MAX: 적 처치 시 실드 +22 · 과열 냉각 1.1s!",
      ],
    },
    {
      id: "mini_drone",
      icon: "🤖",
      name: "호위 미니 드론",
      tag: "전투 · 보조",
      levels: [
        "병사를 따라다니는 미니 드론 1기 배치 (피해 10 · 연사 0.75s)",
        "미니 드론 화력·연사 강화 (피해 14 · 연사 0.62s)",
        "미니 드론 관통탄 해금 (피해 18 · 연사 0.52s · 1회 관통)",
        "미니 드론 방패 무력화 (피해 22 · 연사 0.42s · 방패병 반감 무시)",
        "★MAX: 호위 미니 드론 2기 동시 편대! (각 피해 24 · 연사 0.38s)",
      ],
    },
  ];

  const FALLBACK_RELIC = {
    id: "__overcharge_pack",
    icon: "🌟",
    name: "코어 초과충전 보급",
    tag: "보너스",
    desc: "모든 전투 유물이 ★5 MAX입니다! 점수 +2,000점, 기지 HP 전체 회복, 기본 재료 각 +2 지급.",
  };

  const MUTATIONS = [
    {
      id: "shield_phalanx",
      icon: "🛡️",
      name: "방패 군단",
      shortDesc: "방패형 돌진병 대폭 증가 · 처치 점수 +20%",
      desc: "방패형 돌진병이 대거 출현합니다! 광선검이나 검기로 방패를 파쇄하세요. (처치 점수 +20%)",
      scoreMult: 1.2,
    },
    {
      id: "low_gravity",
      icon: "🌌",
      name: "저중력 공중전",
      shortDesc: "중력 -32% · 연료 소모 -30% · 공중 적 급증",
      desc: "중력과 제트팩 연료 소모가 크게 줄어드는 대신 공중 요격기와 드론이 몰려옵니다! (처치 점수 +20%)",
      scoreMult: 1.2,
    },
    {
      id: "blitz_rush",
      icon: "⚡",
      name: "고속 돌격",
      shortDesc: "근접 적 속도 +22% · 적 HP -12% · 점수 +25%",
      desc: "근접 적들의 이동과 돌진이 빨라지지만 체력이 12% 낮아집니다. (처치 점수 +25%)",
      scoreMult: 1.25,
    },
    {
      id: "heavy_armor",
      icon: "🧱",
      name: "중장갑 웨이브",
      shortDesc: "적 수 -25% · 적 HP +45% · 점수 +30%",
      desc: "적 숫자는 줄어들지만 체력이 45% 늘어난 중장갑 부대가 전진합니다! (처치 점수 +30%)",
      scoreMult: 1.3,
    },
    {
      id: "overcharge_field",
      icon: "🔋",
      name: "과충전 폭풍",
      shortDesc: "아군 연사 +25% · 연료 충전 +40% · 적 물량 +25%",
      desc: "아군 무기와 연료 충전이 빨라지지만 적의 물량도 25% 쏟아집니다! (처치 점수 +25%)",
      scoreMult: 1.25,
    },
  ];

  function getRelic(id) {
    return RELICS.find((r) => r.id === id) || null;
  }

  function ensureRelicMap(gameState) {
    if (!gameState) return {};
    if (!gameState.relicLevels || typeof gameState.relicLevels !== "object") {
      gameState.relicLevels = {};
    }
    return gameState.relicLevels;
  }

  function getRelicLevel(gameState, id) {
    if (!gameState) return 0;
    const map = ensureRelicMap(gameState);
    return Math.max(0, Math.min(MAX_STAR, Number(map[id]) || 0));
  }

  function hasRelic(gameState, id) {
    return getRelicLevel(gameState, id) > 0;
  }

  function setRelicLevel(gameState, id, level) {
    const map = ensureRelicMap(gameState);
    const lv = Math.max(0, Math.min(MAX_STAR, Math.floor(Number(level) || 0)));
    if (lv === 0) {
      delete map[id];
    } else {
      map[id] = lv;
    }
    // 호환용: 보유 배열 동기화
    gameState.relics = Object.keys(map);
    return lv;
  }

  function upgradeRelic(gameState, id) {
    const cur = getRelicLevel(gameState, id);
    return setRelicLevel(gameState, id, cur + 1);
  }

  function getTotalStarCount(gameState) {
    const map = ensureRelicMap(gameState);
    return Object.values(map).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }

  function formatStars(lv) {
    if (lv <= 0) return "NEW";
    return "★".repeat(lv) + "☆".repeat(Math.max(0, MAX_STAR - lv));
  }

  function getMutation(id) {
    return MUTATIONS.find((m) => m.id === id) || null;
  }

  function rollWaveMutation(gameState) {
    if (!gameState.infiniteMode || window.GameMain.isBossWave(gameState.wave)) {
      gameState.currentMutationId = null;
      return null;
    }
    const pool = MUTATIONS.filter((m) => m.id !== gameState.lastMutationId);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || MUTATIONS[0];
    gameState.currentMutationId = chosen.id;
    gameState.lastMutationId = chosen.id;
    return chosen;
  }

  function getActiveMutation(gameState) {
    if (!gameState || !gameState.infiniteMode || !gameState.currentMutationId) return null;
    if (window.GameMain.isBossWave(gameState.wave)) return null;
    return getMutation(gameState.currentMutationId);
  }

  function pickThreeRelics(gameState) {
    const avail = RELICS.filter((r) => getRelicLevel(gameState, r.id) < MAX_STAR);
    if (avail.length === 0) return [FALLBACK_RELIC];

    // Fisher-Yates shuffle
    const copy = [...avail];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy.slice(0, 3);
  }

  function openRelicSelection(gameState, bossWaveNum, onPicked) {
    const modal = document.getElementById("relicModal");
    const sub = document.getElementById("relicModalSub");
    const grid = document.getElementById("relicChoiceGrid");
    if (!modal || !grid) {
      if (onPicked) onPicked(null);
      return;
    }

    const choices = pickThreeRelics(gameState);
    if (sub) {
      sub.textContent = `웨이브 ${bossWaveNum} 보스 격파 보상! 전투 유물을 선택하거나 기존 유물의 별(★1~★5)을 강화하세요. (총 별 ${getTotalStarCount(gameState)}/${RELICS.length * MAX_STAR})`;
    }

    grid.innerHTML = "";
    choices.forEach((rel) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "relic-choice-card";

      if (rel.id === "__overcharge_pack") {
        card.innerHTML = `
          <div class="relic-icon">${rel.icon}</div>
          <span class="relic-tag">${rel.tag}</span>
          <h3>${rel.name}</h3>
          <p>${rel.desc}</p>
          <span class="relic-pick-cta">✨ 보급 받기</span>
        `;
      } else {
        const curLv = getRelicLevel(gameState, rel.id);
        const nextLv = curLv + 1;
        const badgeText = curLv === 0 ? "NEW ★1" : `★${curLv} → ★${nextLv}`;
        const descText = rel.levels[nextLv - 1] || rel.levels[rel.levels.length - 1];
        card.innerHTML = `
          <div class="relic-card-top">
            <span class="relic-level-badge ${curLv === 0 ? "is-new" : "is-up"}">${badgeText}</span>
          </div>
          <div class="relic-icon">${rel.icon}</div>
          <span class="relic-tag">${rel.tag}</span>
          <h3>${rel.name}</h3>
          <div class="relic-stars">${formatStars(nextLv)}</div>
          <p>${descText}</p>
          <span class="relic-pick-cta">${curLv === 0 ? "✨ 새로 장착" : `⬆️ ★${nextLv} 강화`}</span>
        `;
      }

      card.addEventListener("click", () => {
        modal.classList.add("hidden");
        if (rel.id === "__overcharge_pack") {
          window.CodexScore.addScore(gameState, "bonus", 2000);
          gameState.coreHp = gameState.maxCoreHp;
          ["x", "y", "2", "3", "-1"].forEach((k) => {
            gameState.materials[k] = (gameState.materials[k] || 0) + 2;
          });
          window.GameMain.syncCoreHp();
          window.GameMain.showToast("🌟 코어 초과충전 보급 획득! (+2,000점 · 기지 HP 완충 · 재료 각 +2)");
        } else {
          const newLv = upgradeRelic(gameState, rel.id);
          const bonusPts = 350 + newLv * 150;
          window.CodexScore.addScore(gameState, "bonus", bonusPts);
          window.GameMain.showToast(`${rel.icon} [${rel.name}] ★${newLv} 적용! (+${bonusPts}점)`);
        }
        renderRelicHud(gameState);
        const tc = document.getElementById("touchControls");
        if (tc && (gameState.phase === "BASE" || gameState.phase === "MINE" || gameState.phase === "COMBAT")) {
          tc.classList.remove("hidden");
        }
        if (onPicked) onPicked(rel);
      });
      grid.appendChild(card);
    });

    document.getElementById("touchControls").classList.add("hidden");
    modal.classList.remove("hidden");
  }

  function renderRelicHud(gameState) {
    const bar = document.getElementById("relicHudBar");
    if (!bar) return;
    const map = ensureRelicMap(gameState);
    const ownedIds = RELICS.map((r) => r.id).filter((id) => (map[id] || 0) > 0);
    if (ownedIds.length === 0) {
      bar.classList.add("hidden");
      bar.innerHTML = "";
      return;
    }
    bar.classList.remove("hidden");
    bar.innerHTML = ownedIds
      .map((id) => {
        const r = getRelic(id);
        const lv = map[id];
        if (!r) return "";
        const tip = r.levels[Math.min(lv, MAX_STAR) - 1];
        return `<span class="relic-pill ${lv >= MAX_STAR ? "is-max" : ""}" title="${r.name} ★${lv}: ${tip}">${r.icon} ${r.name} <b>★${lv}</b></span>`;
      })
      .join("");
  }

  return {
    MAX_STAR,
    RELICS,
    MUTATIONS,
    getRelic,
    getRelicLevel,
    hasRelic,
    setRelicLevel,
    upgradeRelic,
    getTotalStarCount,
    formatStars,
    getMutation,
    rollWaveMutation,
    getActiveMutation,
    openRelicSelection,
    renderRelicHud,
  };
})();
