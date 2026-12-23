// v17 스토리 & 클래식 게임 대화창(왼쪽 하단 초상화 + 대화창) 튜토리얼 모듈
// 컨셉 A: 외계 행성 전초기지 개척전 — "행성 알제브라-7 방어 작전" (관제 AI 파이(π))
// 규칙:
// - 첫 플레이 시 건너뛰기 없음 (반드시 튜토리얼 완주)
// - 게임오버 후 재도전 시 튜토리얼 건너뛰기 선택 가능
// - 스토리 컷신(#storyModal) & 실시간 튜토리얼(#tutorialDialogue) 모두 왼쪽 하단 초상화 + 게임 대화창 스타일 적용
window.StoryTutorial = (function () {
  // 오프라인 100% 호환 인라인 SVG 캐릭터 초상화 — 관제 AI '파이(π)' (표정 4종)
  function getPortraitSvg(mood) {
    const m = mood || "normal";
    const pal = {
      normal: { bg1: "#0c2d48", bg2: "#081426", ring: "#38bdf8", visor: "#38bdf8", glow: "#7dd3fc", cheek: "#38bdf8" },
      happy:  { bg1: "#064e3b", bg2: "#07181c", ring: "#34d399", visor: "#fde047", glow: "#a7f3d0", cheek: "#fb7185" },
      guide:  { bg1: "#1e3a8a", bg2: "#091326", ring: "#fbbf24", visor: "#38bdf8", glow: "#fde68a", cheek: "#38bdf8" },
      alert:  { bg1: "#450a0a", bg2: "#16070d", ring: "#ef4444", visor: "#f87171", glow: "#fca5a5", cheek: "#ef4444" },
    }[m] || { bg1: "#0c2d48", bg2: "#081426", ring: "#38bdf8", visor: "#38bdf8", glow: "#7dd3fc", cheek: "#38bdf8" };

    let eyesAndMouth = "";
    if (m === "happy") {
      eyesAndMouth = `
        <path d="M34 50 Q40 43 46 50" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M54 50 Q60 43 66 50" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M44 59 Q50 65 56 59" fill="none" stroke="#a7f3d0" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="33" cy="55" r="3" fill="${pal.cheek}" opacity="0.45"/>
        <circle cx="67" cy="55" r="3" fill="${pal.cheek}" opacity="0.45"/>
        <text x="76" y="26" fill="#fde047" font-size="13" font-weight="900">✦</text>
      `;
    } else if (m === "alert") {
      eyesAndMouth = `
        <line x1="33" y1="45" x2="45" y2="49" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
        <line x1="67" y1="45" x2="55" y2="49" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
        <circle cx="40" cy="52" r="3.2" fill="#fef2f2"/>
        <circle cx="60" cy="52" r="3.2" fill="#fef2f2"/>
        <rect x="44" y="60" width="12" height="3.5" rx="1.7" fill="#fca5a5"/>
        <text x="77" y="28" fill="#ef4444" font-size="16" font-weight="900">!</text>
      `;
    } else if (m === "guide") {
      eyesAndMouth = `
        <circle cx="40" cy="50" r="4" fill="#e0f2fe"/>
        <circle cx="41.5" cy="48.5" r="1.4" fill="#0f172a"/>
        <path d="M54 50 Q60 45 66 50" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
        <path d="M45 60 Q50 64 55 60" fill="none" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="79" cy="24" r="5" fill="#fbbf24" opacity="0.9"/>
        <text x="79" y="27.5" text-anchor="middle" fill="#0f172a" font-size="8" font-weight="900">π</text>
      `;
    } else {
      eyesAndMouth = `
        <ellipse cx="40" cy="50" rx="3.8" ry="4.5" fill="#e0f2fe"/>
        <ellipse cx="60" cy="50" rx="3.8" ry="4.5" fill="#e0f2fe"/>
        <circle cx="41.2" cy="48.5" r="1.4" fill="#0f172a"/>
        <circle cx="61.2" cy="48.5" r="1.4" fill="#0f172a"/>
        <path d="M45 59 Q50 63.5 55 59" fill="none" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round"/>
      `;
    }

    return `
      <svg viewBox="0 0 100 100" class="pi-portrait-svg" aria-hidden="true">
        <defs>
          <radialGradient id="piBg_${m}" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stop-color="${pal.bg1}"/>
            <stop offset="100%" stop-color="${pal.bg2}"/>
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="100" height="100" rx="14" fill="url(#piBg_${m})"/>
        <!-- 홀로그램 스캔 그리드 -->
        <line x1="0" y1="22" x2="100" y2="22" stroke="${pal.ring}" stroke-opacity="0.14" stroke-width="1"/>
        <line x1="0" y1="44" x2="100" y2="44" stroke="${pal.ring}" stroke-opacity="0.14" stroke-width="1"/>
        <line x1="0" y1="66" x2="100" y2="66" stroke="${pal.ring}" stroke-opacity="0.14" stroke-width="1"/>
        <!-- 안테나 -->
        <line x1="50" y1="12" x2="50" y2="21" stroke="${pal.glow}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="50" cy="11" r="4.2" fill="${pal.visor}"/>
        <!-- 어깨/유니폼 -->
        <path d="M18 100 C20 79, 32 73, 50 73 C68 73, 80 79, 82 100 Z" fill="#1e293b" stroke="${pal.ring}" stroke-width="2"/>
        <path d="M39 74 L50 85 L61 74" fill="none" stroke="${pal.glow}" stroke-width="2.2"/>
        <text x="50" y="95" text-anchor="middle" fill="${pal.visor}" font-size="11" font-weight="900">π</text>
        <!-- 헤드셋 귀마개 -->
        <rect x="16" y="40" width="9" height="22" rx="4.5" fill="#334155" stroke="${pal.ring}" stroke-width="2"/>
        <rect x="75" y="40" width="9" height="22" rx="4.5" fill="#334155" stroke="${pal.ring}" stroke-width="2"/>
        <!-- 헬멧 / 머리 본체 -->
        <rect x="23" y="21" width="54" height="50" rx="20" fill="#e2e8f0" stroke="${pal.ring}" stroke-width="2.5"/>
        <path d="M31 24 Q50 18 69 24" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.7" stroke-linecap="round"/>
        <!-- 얼굴 디스플레이 바이저 -->
        <rect x="28" y="33" width="44" height="33" rx="12" fill="#0f172a" stroke="${pal.visor}" stroke-width="1.8"/>
        ${eyesAndMouth}
      </svg>
    `;
  }

  const INTRO_SLIDES = [
    {
      tag: "🛰️ 교신 수신 · 행성 알제브라-7",
      speaker: "관제 AI 파이(π)",
      mood: "normal",
      title: "행성 알제브라-7 전초기지 가동",
      body: "반갑습니다, 대원! 우리는 문자(<b>x, y</b>)와 숫자(<b>2, 3, -1</b>) 에너지 결정이 묻힌 미지의 행성 <b>알제브라-7</b>에 중앙 돔 기지를 세웠습니다.",
      accent: "#38bdf8",
    },
    {
      tag: "⚠️ 긴급 경보 · 적 군단 접근",
      speaker: "관제 AI 파이(π)",
      mood: "alert",
      title: "기계 군단과 '수식 군주'의 습격!",
      body: "행성의 수식 에너지를 독점하려는 외계 기계 군단과 <b>수식 군주</b>가 몰려오고 있습니다! 중앙 장갑 돔이 파괴되면 기지는 무너집니다.",
      accent: "#f87171",
    },
    {
      tag: "🚀 작전 브리핑 · 기본 훈련 개시",
      speaker: "관제 AI 파이(π)",
      mood: "guide",
      title: "채굴 → 수식 조립 → 기지 방어!",
      body: "지하 광산에서 문자·숫자를 캐고 올바른 <b>수식</b>을 만들어 장비를 깨우세요.<br/>지금부터 <b>제트팩 가동 및 첫 채굴 훈련</b>을 시작합니다!",
      accent: "#fbbf24",
    },
  ];

  let slideIdx = 0;
  let activeModalKind = null; // "intro" | "mine_guide" | "complete" | "boss6"
  let modalOpen = false;
  let onModalDone = null;
  let dialogueMinimized = false;
  let lastDialogueKey = "";

  function isModalOpen() {
    return modalOpen;
  }

  function isActive(gs) {
    return Boolean(gs && gs.tutorialStep && gs.tutorialStep !== "DONE");
  }

  function showRadioModal(cfg, callback) {
    const modal = document.getElementById("storyModal");
    if (!modal) {
      if (callback) callback();
      return;
    }
    modalOpen = true;
    onModalDone = callback || null;

    document.getElementById("storyTag").textContent = cfg.tag || "🛰️ 관제 무전";
    document.getElementById("storyAvatar").innerHTML = getPortraitSvg(cfg.mood || "normal");
    document.getElementById("storySpeaker").textContent = cfg.speaker || "관제 AI 파이(π)";
    document.getElementById("storyTitle").textContent = cfg.title || "";
    document.getElementById("storyBody").innerHTML = cfg.body || "";
    document.getElementById("storyProgress").textContent = cfg.progress || "";
    const btn = document.getElementById("btnStoryNext");
    btn.textContent = cfg.btnText || "확인 ▶";

    const card = document.getElementById("storyCard");
    if (card) {
      card.style.borderColor = cfg.accent || "#38bdf8";
      card.classList.remove("dlg-pop");
      void card.offsetWidth;
      card.classList.add("dlg-pop");
    }

    // 컷신 대화창이 떠 있을 때는 실시간 튜토리얼 대화창과 터치 컨트롤 숨김
    const liveDlg = document.getElementById("tutorialDialogue");
    if (liveDlg) liveDlg.classList.add("hidden");
    const tc = document.getElementById("touchControls");
    if (tc) tc.classList.add("hidden");
    modal.classList.remove("hidden");
  }

  function closeRadioModal(gs) {
    const modal = document.getElementById("storyModal");
    if (modal) modal.classList.add("hidden");
    modalOpen = false;
    activeModalKind = null;

    const tc = document.getElementById("touchControls");
    if (tc && gs && (gs.phase === "BASE" || gs.phase === "MINE" || gs.phase === "COMBAT")) {
      tc.classList.remove("hidden");
    }
    const cb = onModalDone;
    onModalDone = null;
    if (cb) cb();
    if (gs) updateUI(gs);
  }

  function startOpeningStory(gs) {
    gs.tutorialStep = "STORY_INTRO";
    gs.tutorialMineDug = 0;
    gs.tutorialUsedJetpack = false;
    dialogueMinimized = false;
    lastDialogueKey = "";
    slideIdx = 0;
    activeModalKind = "intro";
    renderIntroSlide(gs);
  }

  function renderIntroSlide(gs) {
    const s = INTRO_SLIDES[slideIdx];
    const isLast = slideIdx >= INTRO_SLIDES.length - 1;
    showRadioModal(
      {
        tag: s.tag,
        speaker: s.speaker,
        mood: s.mood,
        title: s.title,
        body: s.body,
        progress: `${slideIdx + 1} / ${INTRO_SLIDES.length}`,
        btnText: isLast ? "🚀 훈련 시작!" : "다음 ▶",
        accent: s.accent,
      },
      null
    );
    activeModalKind = "intro";
  }

  function showMineGuideModal(gs) {
    activeModalKind = "mine_guide";
    showRadioModal(
      {
        tag: "⛏️ 지하 광산 채굴 훈련 · STEP 6/6",
        speaker: "관제 AI 파이(π)",
        mood: "guide",
        title: "지하 갱도에 도착했습니다!",
        body:
          "1) <b>이동 & 채굴</b>: 왼쪽 조이스틱을 벽 쪽으로 <b>꾹 밀어</b> 블록을 부수세요.<br/>" +
          "2) <b>제트팩</b>: 오른쪽 <b>[🚀 점프 / 제트팩]</b>을 꾹 눌러 비행하고, 블록 위에 <b>착지</b>해 연료를 충전합니다.<br/>" +
          "3) <b>어둠 시야</b>: 탐지기 장착 전에는 <b>바로 인접 1칸</b>의 광석만 보입니다!<br/>" +
          "<span style='color:#fde047;'>블록을 3개 이상 파고 제트팩을 시험해 보며 재료를 모아 오세요!</span>",
        progress: "채굴 가이드",
        btnText: "⛏️ 채굴 시작!",
        accent: "#f59e0b",
      },
      () => {
        updateUI(gs);
      }
    );
  }

  function showTutorialCompleteModal(gs) {
    activeModalKind = "complete";
    showRadioModal(
      {
        tag: "✅ 기본 훈련 완료 · 자유 작전 개시",
        speaker: "관제 AI 파이(π)",
        mood: "happy",
        title: "이제부터는 자유 작전입니다!",
        body:
          "첫 채굴을 훌륭히 마쳤습니다! 이제부터는 대원님 마음대로 전략을 세워 보세요.<br/>" +
          "• <b>강화 먼저!</b> 캔 재료로 <b>[⚗️ 식 제작] → [💎 업그레이드]</b>를 더 올리거나,<br/>" +
          "• <b>바로 출격!</b> <b>[🛡️ 방어선]</b>으로 나가 웨이브 1 전투를 시작할 수 있습니다.<br/>" +
          "<span style='color:#7dd3fc;'>(채굴 1회 ↔ 방어 1회 순환 · 기지 HP 위험 시 <b>x + y</b>로 수리!)</span>",
        progress: "훈련 완료",
        btnText: "⚔️ 자유 작전 시작!",
        accent: "#10b981",
      },
      () => {
        gs.tutorialStep = "DONE";
        gs.tutorialDone = true;
        updateUI(gs);
        if (window.GameMain && window.GameMain.updateBanner) {
          window.GameMain.updateBanner();
        }
        if (window.GameMain && window.GameMain.saveProgress) window.GameMain.saveProgress();
        window.GameMain.showToast("🎉 튜토리얼 완료! 업그레이드하거나 방어선에 출격해 보세요!");
      }
    );
  }

  function showW6BossIntroModal(gs, onStartBattle) {
    activeModalKind = "boss6";
    showRadioModal(
      {
        tag: "👑 최종 경보 · 웨이브 6 보스 출현!",
        speaker: "관제 AI 파이(π)",
        mood: "alert",
        title: "기계 군단의 지배자, '수식 군주' 등장!",
        body:
          "전초기지 상공에 거대한 열원 감지! 드디어 <b>수식 군주</b>가 직접 나타났습니다.<br/>" +
          "• 주변 <b>궤도 위성</b>을 모두 파괴해야 방어막이 깨지며 <b>약점(1.65배 피해)</b>이 노출됩니다.<br/>" +
          "• <b>레이저 스위퍼</b>가 중앙 기지를 훑고 지나가니 제트팩으로 넘으며 반격하세요!",
        progress: "BOSS ALERT",
        btnText: "⚔️ 보스전 출격!",
        accent: "#ef4444",
      },
      onStartBattle
    );
  }

  function forceComplete(gs) {
    if (!gs) return;
    gs.tutorialStep = "DONE";
    gs.tutorialDone = true;
    const modal = document.getElementById("storyModal");
    if (modal) modal.classList.add("hidden");
    const liveDlg = document.getElementById("tutorialDialogue");
    if (liveDlg) liveDlg.classList.add("hidden");
    const banner = document.getElementById("tutorialBanner");
    if (banner) banner.classList.remove("hidden");
    modalOpen = false;
    activeModalKind = null;
    onModalDone = null;
    clearHighlights();
  }

  function clearHighlights() {
    document.querySelectorAll(".tut-pulse").forEach((el) => el.classList.remove("tut-pulse"));
  }

  function getHighlightedStation(gs) {
    if (!isActive(gs)) return null;
    if (gs.tutorialStep === "OPEN_CRAFT") return "craft";
    if (gs.tutorialStep === "UNLOCK_JETPACK") return "upgrade";
    if (gs.tutorialStep === "FIRST_MINE") return "mine";
    return null;
  }

  function allowBaseStation(gs, stationId) {
    if (!isActive(gs)) return true;
    if (gs.tutorialStep === "STORY_INTRO" || gs.tutorialStep === "TUTORIAL_COMPLETE") return false;
    if (gs.tutorialStep === "OPEN_CRAFT") {
      if (stationId !== "craft") {
        window.GameMain.showToast("🤖 [파이(π)] 먼저 왼쪽 [⚗️ 식 제작 공간]으로 들어가 2x 만들기를 익혀 보세요!");
        return false;
      }
      return true;
    }
    if (gs.tutorialStep === "CRAFT_ADD_2X" || gs.tutorialStep === "CRAFT_MUL_2X" || gs.tutorialStep === "SALVAGE_2X") {
      if (stationId !== "craft") {
        window.GameMain.showToast("🤖 [파이(π)] 먼저 [⚗️ 식 제작 공간]에서 제작·분해 훈련을 마쳐 주세요!");
        return false;
      }
      return true;
    }
    if (gs.tutorialStep === "UNLOCK_JETPACK") {
      if (stationId === "mine" || stationId === "combat") {
        window.GameMain.showToast("🤖 [파이(π)] 먼저 중앙 [💎 업그레이드]에서 2x로 제트팩을 해금하세요!");
        return false;
      }
      return true;
    }
    if (gs.tutorialStep === "FIRST_MINE") {
      if (stationId === "combat") {
        window.GameMain.showToast("🤖 [파이(π)] 전투 전에 먼저 왼쪽 아래 [⬇️ 채굴장]에서 채굴 훈련을 해 보세요!");
        return false;
      }
      return true;
    }
    return true;
  }

  function allowBackToBase(gs) {
    if (!isActive(gs)) return true;
    if (gs.tutorialStep === "CRAFT_ADD_2X") {
      window.GameMain.showToast("🤖 [파이(π)] 먼저 x 두 개를 [➕ 덧셈 영역]에 넣어 2x를 완성해 보세요!");
      return false;
    }
    if (gs.tutorialStep === "CRAFT_MUL_2X") {
      window.GameMain.showToast("🤖 [파이(π)] 이번엔 2와 x를 [✖️ 곱셈 영역]에 넣어 2x를 완성해 보세요!");
      return false;
    }
    if (gs.tutorialStep === "SALVAGE_2X") {
      window.GameMain.showToast("🤖 [파이(π)] 만든 2x 중 하나를 [♻️ 분해] 버튼으로 분해해 본 뒤 기지로 돌아가세요!");
      return false;
    }
    return true;
  }

  function validateCraftAttempt(gs, zoneName, formulaStr) {
    if (!isActive(gs)) return { ok: true };
    const norm = window.MathEngine.normalizeFormula(formulaStr);
    if (gs.tutorialStep === "CRAFT_ADD_2X") {
      if (zoneName !== "add") {
        return { ok: false, msg: "🤖 [파이(π)] 먼저 위쪽 [➕ 덧셈 영역]에서 x + x = 2x를 만들어 보세요!" };
      }
      if (norm !== "2x") {
        return { ok: false, msg: "🤖 [파이(π)] x 두 개를 덧셈 영역에 넣어 2x를 만들어 보세요! (슬롯 클릭으로 빼기)" };
      }
      return { ok: true };
    }
    if (gs.tutorialStep === "CRAFT_MUL_2X") {
      if (zoneName !== "mul") {
        return { ok: false, msg: "🤖 [파이(π)] 이번엔 아래쪽 [✖️ 곱셈 영역]에서 2 × x = 2x를 만들어 보세요!" };
      }
      if (norm !== "2x") {
        return { ok: false, msg: "🤖 [파이(π)] 2와 x를 곱셈 영역에 넣어 2x를 만들어 보세요! (슬롯 클릭으로 빼기)" };
      }
      return { ok: true };
    }
    if (gs.tutorialStep === "SALVAGE_2X") {
      return { ok: false, msg: "🤖 [파이(π)] 이제 왼쪽 아래의 2x 식 하나를 [♻️ 분해]해 보세요!" };
    }
    return { ok: true };
  }

  function onPhaseEntered(gs, newPhase) {
    if (!isActive(gs)) {
      updateUI(gs);
      return;
    }
    if (gs.tutorialStep === "OPEN_CRAFT" && newPhase === "CRAFT") {
      gs.tutorialStep = "CRAFT_ADD_2X";
      dialogueMinimized = false;
    } else if (gs.tutorialStep === "FIRST_MINE" && newPhase === "MINE") {
      gs.tutorialMineDug = 0;
      gs.tutorialUsedJetpack = false;
      dialogueMinimized = false;
      showMineGuideModal(gs);
    }
    updateUI(gs);
  }

  function onFormulaCrafted(gs, zoneName, formulaStr) {
    if (!isActive(gs)) return;
    const norm = window.MathEngine.normalizeFormula(formulaStr);
    if (gs.tutorialStep === "CRAFT_ADD_2X" && zoneName === "add" && norm === "2x") {
      gs.tutorialStep = "CRAFT_MUL_2X";
      dialogueMinimized = false;
      window.GameMain.showToast("✨ x + x = 2x 완성! 이제 곱셈으로도 2x를 만들어 보세요!");
      updateUI(gs);
    } else if (gs.tutorialStep === "CRAFT_MUL_2X" && zoneName === "mul" && norm === "2x") {
      gs.tutorialStep = "SALVAGE_2X";
      dialogueMinimized = false;
      window.GameMain.showToast("✨ 2 × x = 2x 완성! 이제 하나를 [♻️ 분해]해 보세요.");
      updateUI(gs);
    }
  }

  function onFormulaSalvaged(gs) {
    if (!isActive(gs)) return;
    if (gs.tutorialStep === "SALVAGE_2X") {
      const stillHas2x = (gs.ownedFormulas || []).some(
        (e) => window.MathEngine.normalizeFormula(e.formula) === "2x"
      );
      if (stillHas2x) {
        gs.tutorialStep = "UNLOCK_JETPACK";
        dialogueMinimized = false;
        window.GameMain.showToast("♻️ 분해 완료! 이제 기지로 돌아가 제트팩을 해금하세요!");
      } else {
        gs.tutorialStep = "CRAFT_MUL_2X";
        window.GameMain.showToast("남은 2x가 없어요! 다시 2x를 하나 만들어 보세요.");
      }
      updateUI(gs);
    }
  }

  function onNodeUnlocked(gs, nodeId) {
    if (!isActive(gs)) return;
    if (gs.tutorialStep === "UNLOCK_JETPACK" && nodeId === "jetpack_unlock") {
      gs.tutorialStep = "FIRST_MINE";
      dialogueMinimized = false;
      window.GameMain.showToast("🚀 제트팩 가동! 이제 지하 채굴장으로 내려가 보세요!");
      updateUI(gs);
    }
  }

  function onMineBlockBroken(gs) {
    if (!isActive(gs) || gs.tutorialStep !== "FIRST_MINE") return;
    gs.tutorialMineDug = (gs.tutorialMineDug || 0) + 1;
    renderLiveDialogue(gs);
  }

  function onMineJetpackUsed(gs) {
    if (!isActive(gs) || gs.tutorialStep !== "FIRST_MINE" || gs.tutorialUsedJetpack) return;
    gs.tutorialUsedJetpack = true;
    renderLiveDialogue(gs);
  }

  function onMiningFinished(gs) {
    if (!isActive(gs)) return;
    if (gs.tutorialStep === "FIRST_MINE") {
      gs.tutorialStep = "TUTORIAL_COMPLETE";
      showTutorialCompleteModal(gs);
    }
  }

  function getLiveDialogueData(gs) {
    if (!isActive(gs)) return null;
    const step = gs.tutorialStep;
    const phase = gs.phase;

    if (step === "OPEN_CRAFT") {
      return {
        key: "OPEN_CRAFT",
        stepTag: "훈련 1/6 · 식 제작 이동",
        mood: "normal",
        text: "먼저 꺼진 장비를 깨워야 합니다! 왼쪽 <b>[⚗️ 식 제작 공간]</b>으로 이동하거나 직접 터치해 들어가세요.",
      };
    }
    if (step === "CRAFT_ADD_2X") {
      return {
        key: "CRAFT_ADD_2X",
        stepTag: "훈련 2/6 · 덧셈으로 2x",
        mood: "guide",
        text: "왼쪽의 재료 <b>x</b> 두 개를 위쪽 <b>[➕ 덧셈 영역]</b>에 끌어다 놓고 <b>[✨ 덧셈 식 완성]</b>을 눌러 <b>2x</b>를 만들어 보세요!",
      };
    }
    if (step === "CRAFT_MUL_2X") {
      return {
        key: "CRAFT_MUL_2X",
        stepTag: "훈련 3/6 · 곱셈으로 2x",
        mood: "happy",
        text: "잘했어요! <b>x + x = 2x</b> 완성! 이번엔 <b>2</b>와 <b>x</b>를 아래쪽 <b>[✖️ 곱셈 영역]</b>에 넣어 보세요. 둘 다 똑같은 <b>2x</b>가 됩니다!",
      };
    }
    if (step === "SALVAGE_2X") {
      return {
        key: "SALVAGE_2X",
        stepTag: "훈련 4/6 · 식 분해하기",
        mood: "happy",
        text: "완벽해요! <b>2x</b>가 2개 모였네요. 하나는 <b>[♻️ 분해]</b> 버튼을 눌러 원래 재료로 되돌려 보세요. 실수해도 언제든 되돌릴 수 있어요!",
      };
    }
    if (step === "UNLOCK_JETPACK") {
      const has2x = (gs.ownedFormulas || []).some((e) => window.MathEngine.normalizeFormula(e.formula) === "2x");
      if (!has2x) {
        return {
          key: "UNLOCK_NO_2X",
          stepTag: "훈련 5/6 · 2x 필요",
          mood: "guide",
          text: "제트팩 해금에 <b>2x</b>가 필요해요! <b>[⚗️ 식 제작 공간]</b>에서 <b>2x</b>를 하나 만들어 오세요.",
        };
      }
      if (phase === "CRAFT") {
        return {
          key: "UNLOCK_LEAVE_CRAFT",
          stepTag: "훈련 5/6 · 기지 복귀",
          mood: "normal",
          text: "분해 완료! 이제 오른쪽 위의 <b>[🏠 기지 화면으로]</b> 버튼을 눌러 기지로 돌아가세요.",
        };
      }
      if (phase === "BASE") {
        return {
          key: "UNLOCK_OPEN_TREE",
          stepTag: "훈련 5/6 · 업그레이드 열기",
          mood: "normal",
          text: "중앙의 빛나는 <b>[💎 업그레이드]</b> 콘솔로 이동하거나 터치해 열어 주세요!",
        };
      }
      return {
        key: "UNLOCK_DRAG_2X",
        stepTag: "훈련 5/6 · 제트팩 해금",
        mood: "guide",
        text: "오른쪽 보유 식 목록의 <b>2x</b>를 끌어 왼쪽 중앙 <b>[제트팩 해금]</b> 노드에 놓아 장비를 가동하세요!",
      };
    }
    if (step === "FIRST_MINE") {
      if (phase === "TREE") {
        return {
          key: "MINE_LEAVE_TREE",
          stepTag: "훈련 6/6 · 광산 출발",
          mood: "happy",
          text: "제트팩 해금 성공! <b>[🏠 기지 화면으로]</b> 돌아가 지하 광산으로 내려가 볼까요?",
        };
      }
      if (phase === "BASE") {
        return {
          key: "MINE_ENTER_HATCH",
          stepTag: "훈련 6/6 · 채굴장 입장",
          mood: "guide",
          text: "왼쪽 아래 <b>[⬇️ 채굴장으로 이동]</b> 해치로 들어가 첫 광석을 캐 보세요!",
        };
      }
      if (phase === "MINE") {
        const dug = Math.min(3, gs.tutorialMineDug || 0);
        const digDone = dug >= 3;
        const jetDone = Boolean(gs.tutorialUsedJetpack);
        const bothDone = digDone && jetDone;
        return {
          key: `MINE_LIVE_${dug}_${jetDone ? 1 : 0}`,
          stepTag: "훈련 6/6 · 지하 채굴 실습",
          mood: bothDone ? "happy" : "guide",
          text: bothDone
            ? "훌륭합니다! 조이스틱 채굴과 제트팩 비행 모두 완료! 남은 시간 동안 광석을 마음껏 모아 오세요."
            : `<span class="tut-chk ${digDone ? "done" : ""}">${digDone ? "✅" : "⬜"} 벽으로 꾹 밀어 블록 파기 (${dug}/3)</span> <span class="tut-chk ${jetDone ? "done" : ""}">${jetDone ? "✅" : "⬜"} 🚀 제트팩 비행</span>`,
        };
      }
    }
    return null;
  }

  function renderLiveDialogue(gs) {
    const box = document.getElementById("tutorialDialogue");
    const banner = document.getElementById("tutorialBanner");
    if (!box) return;

    const showLive = isActive(gs) && !modalOpen && gs.tutorialStep !== "STORY_INTRO" && gs.tutorialStep !== "TUTORIAL_COMPLETE";

    // 튜토리얼 중에는 상단 배너 중복을 숨겨 깔끔한 게임 대화창에 집중!
    if (banner) {
      banner.classList.toggle("hidden", isActive(gs));
    }

    if (!showLive) {
      box.classList.add("hidden");
      return;
    }

    const data = getLiveDialogueData(gs);
    if (!data) {
      box.classList.add("hidden");
      return;
    }

    box.classList.remove("hidden", "phase-base", "phase-craft", "phase-tree", "phase-mine");
    const p = (gs.phase || "BASE").toLowerCase();
    box.classList.add(`phase-${p}`);
    box.classList.toggle("minimized", dialogueMinimized);

    const portraitEl = document.getElementById("tutPortrait");
    const stepEl = document.getElementById("tutStepTag");
    const textEl = document.getElementById("tutDlgText");
    const toggleBtn = document.getElementById("btnTutDlgToggle");

    if (portraitEl && portraitEl.dataset.mood !== data.mood) {
      portraitEl.innerHTML = getPortraitSvg(data.mood);
      portraitEl.dataset.mood = data.mood;
    }
    if (stepEl) stepEl.textContent = data.stepTag;
    if (textEl) textEl.innerHTML = data.text;
    if (toggleBtn) {
      toggleBtn.textContent = dialogueMinimized ? "열기 ▲" : "접기 ▼";
      toggleBtn.title = dialogueMinimized ? "안내 대화창 펼치기" : "대화창 접기";
    }

    if (data.key !== lastDialogueKey) {
      lastDialogueKey = data.key;
      const bubble = document.getElementById("tutDlgBubble");
      if (bubble) {
        bubble.classList.remove("dlg-fade");
        void bubble.offsetWidth;
        bubble.classList.add("dlg-fade");
      }
    }
  }

  function getTutorialBannerHtml(_gs) {
    return null;
  }

  function updateUI(gs) {
    clearHighlights();
    renderLiveDialogue(gs);
    if (!isActive(gs)) return;

    const step = gs.tutorialStep;
    const phase = gs.phase;

    if (step === "CRAFT_ADD_2X" && phase === "CRAFT") {
      const z = document.getElementById("zoneAddCard");
      if (z) z.classList.add("tut-pulse");
    } else if (step === "CRAFT_MUL_2X" && phase === "CRAFT") {
      const z = document.getElementById("zoneMulCard");
      if (z) z.classList.add("tut-pulse");
    } else if (step === "SALVAGE_2X" && phase === "CRAFT") {
      document.querySelectorAll("#craftOwnedFormulaGrid .btn-salvage").forEach((b) => b.classList.add("tut-pulse"));
    } else if (step === "UNLOCK_JETPACK") {
      if (phase === "CRAFT") {
        const b = document.getElementById("btnBackToBase");
        if (b) b.classList.add("tut-pulse");
      } else if (phase === "TREE") {
        const nodeEl = document.querySelector('.tree-node[data-node-id="jetpack_unlock"]');
        if (nodeEl) nodeEl.classList.add("tut-pulse");
        document.querySelectorAll("#ownedFormulaList .formula-chip").forEach((ch) => {
          if (ch.textContent.includes("2x")) ch.classList.add("tut-pulse");
        });
      }
    } else if (step === "FIRST_MINE" && phase === "TREE") {
      const b = document.getElementById("btnBackToBase");
      if (b) b.classList.add("tut-pulse");
    }
  }

  function advanceStoryModal(gs) {
    if (!modalOpen) return;
    if (activeModalKind === "intro") {
      if (slideIdx < INTRO_SLIDES.length - 1) {
        slideIdx += 1;
        renderIntroSlide(gs);
      } else {
        gs.tutorialStep = "OPEN_CRAFT";
        closeRadioModal(gs);
        updateUI(gs);
        if (window.GameMain && window.GameMain.saveProgress) window.GameMain.saveProgress();
      }
    } else {
      closeRadioModal(gs);
    }
  }

  function init(getGameState) {
    const btnNext = document.getElementById("btnStoryNext");
    if (btnNext) {
      btnNext.addEventListener("click", (e) => {
        e.stopPropagation();
        advanceStoryModal(getGameState());
      });
    }
    const storyCard = document.getElementById("storyCard");
    if (storyCard) {
      storyCard.addEventListener("click", () => {
        advanceStoryModal(getGameState());
      });
    }
    window.addEventListener("keydown", (e) => {
      if (!modalOpen) return;
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        advanceStoryModal(getGameState());
      }
    });

    const toggleBtn = document.getElementById("btnTutDlgToggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        dialogueMinimized = !dialogueMinimized;
        renderLiveDialogue(getGameState());
      });
    }
    const portraitBox = document.getElementById("tutPortraitWrap");
    if (portraitBox) {
      portraitBox.addEventListener("click", () => {
        dialogueMinimized = !dialogueMinimized;
        renderLiveDialogue(getGameState());
      });
    }
  }

  return {
    init,
    isModalOpen,
    isActive,
    startOpeningStory,
    showW6BossIntroModal,
    forceComplete,
    getHighlightedStation,
    allowBaseStation,
    allowBackToBase,
    validateCraftAttempt,
    onPhaseEntered,
    onFormulaCrafted,
    onFormulaSalvaged,
    onNodeUnlocked,
    onMineBlockBroken,
    onMineJetpackUsed,
    onMiningFinished,
    getTutorialBannerHtml,
    updateUI,
  };
})();
