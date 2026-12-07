/*
 * NeoChess - UI Controller (Monokrom + REC, Hotseat & Serverless P2P PvP)
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var E = global.NeoChessEngine;
  var AI = global.NeoChessAI;
  var i18n = global.NeoChessI18n.createI18n("tr");

  var state = E.createMatch();
  var playMode = "vs_ai"; // "vs_ai" | "hotseat" | "online"
  var humanAiColor = E.WHITE; // "w" | "b"
  var isDailyMatch = false;
  var aiTimer = null;
  var myOnlineColor = null; // "w" | "b"

  function getAiColor() {
    return humanAiColor === E.WHITE ? E.BLACK : E.WHITE;
  }
  var onlineReady = { w: false, b: false };
  var onlineCommits = { w: null, b: null };
  var pendingMyReveal = null; // { color, placements, reserve, salt }
  var onlineWaiting = false;
  var p2pStatusKey = "p2pIdle";
  var soundEnabled = true;
  var boardFlipped = false;
  var showThreats = false;
  var activeDrawerTab = "log";
  var currentScreen = "menu"; // "menu" | "lobby" | "game"
  var activeModal = null; // "settings" | "rules" | "stats" | "log" | null
  var aiTier = "tactician"; // "apprentice" | "tactician" | "grandmaster"
  var timeControl = "off"; // "off" | "3+2" | "5+0"
  var clocks = { w: 0, b: 0 };
  var clockInterval = null;
  var lastTickSec = { w: null, b: null };
  var curtainActive = false;
  var curtainTimer = null;
  var markedSquares = {};
  var matchMerges = 0;
  var tipsShown = {};
  var toastTimer = null;
  var replayIndex = null;
  var statsRecordedForMatch = false;
  var introStage = null; // "reveal" | "swap" | null
  var revealTimers = [];
  var swapTimer = null;
  var swapTimeLeft = 15;
  var swapSelDeckIdx = null;
  var swapSelOfferIdx = null;

  var BADGE_KEYS = [
    { id: "first_win", i18n: "badgeFirstWin" },
    { id: "hill_king", i18n: "badgeHillKing" },
    { id: "pawn_forge", i18n: "badgePawnForge" },
    { id: "reserve_ambush", i18n: "badgeReserveAmbush" },
    { id: "beat_tac", i18n: "badgeBeatTac" },
    { id: "beat_gm", i18n: "badgeBeatGm" },
    { id: "blitz_win", i18n: "badgeBlitzWin" },
    { id: "swift_mate", i18n: "badgeSwiftMate" }
  ];

  var selectedSetupIndex = 0;
  var selectedBoardSq = null; // { r, c }
  var selectedReserveIndex = null;
  var pendingChoice = null; // { mode: "promo"|"merge", move }
  var lastMoveSquares = null; // { fromR, fromC, toR, toC }
  var pendingAnim = null; // { kind: "slide"|"pop"|"pulse", fromR, fromC, toR, toC }
  var errorKey = null;
  var dragPayload = null; // { kind: "setup"|"setupBoard"|"board"|"reserve", index?, r?, c? }
  var activeDrag = null;
  var suppressClickUntil = 0;

  var audioCtx = null;

  function playTone(ctx, freqStart, freqEnd, duration, type, volume, delay) {
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    }
    gain.gain.setValueAtTime(volume || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  function playNoiseBurst(ctx, duration, filterFreq, qVal, volume, delay) {
    var t = ctx.currentTime + (delay || 0);
    var sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    var buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq || 680, t);
    filter.Q.setValueAtTime(qVal || 1.6, t);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(volume || 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  function playSfx(kind) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        var Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (kind === "capture") {
        playNoiseBurst(audioCtx, 0.065, 520, 1.3, 0.24, 0);
        playTone(audioCtx, 170, 58, 0.085, "triangle", 0.14, 0);
      } else if (kind === "merge") {
        playNoiseBurst(audioCtx, 0.04, 820, 2.0, 0.12, 0);
        playTone(audioCtx, 392, 392, 0.09, "triangle", 0.09, 0);
        playTone(audioCtx, 587, 587, 0.14, "triangle", 0.1, 0.07);
      } else if (kind === "check") {
        playNoiseBurst(audioCtx, 0.04, 940, 2.2, 0.15, 0);
        playTone(audioCtx, 540, 440, 0.09, "sine", 0.11, 0);
        playTone(audioCtx, 680, 520, 0.11, "sine", 0.1, 0.07);
      } else if (kind === "curtain") {
        playNoiseBurst(audioCtx, 0.08, 600, 1.2, 0.14, 0);
        playTone(audioCtx, 220, 440, 0.18, "triangle", 0.08, 0);
      } else if (kind === "tick") {
        playTone(audioCtx, 1080, 920, 0.022, "sine", 0.05, 0);
      } else if (kind === "mate") {
        playNoiseBurst(audioCtx, 0.07, 620, 1.4, 0.2, 0);
        playTone(audioCtx, 330, 330, 0.12, "triangle", 0.1, 0);
        playTone(audioCtx, 440, 440, 0.12, "triangle", 0.1, 0.08);
        playTone(audioCtx, 587, 587, 0.24, "triangle", 0.12, 0.16);
      } else {
        playNoiseBurst(audioCtx, 0.035, 760, 1.8, 0.16, 0);
        playTone(audioCtx, 130, 68, 0.04, "sine", 0.08, 0);
      }
    } catch (e) {}
  }

  function showToast(text) {
    var box = el("toastBanner");
    if (!box) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    box.textContent = text;
    box.classList.remove("hidden");
    toastTimer = setTimeout(function () {
      box.classList.add("hidden");
      toastTimer = null;
    }, 3200);
  }

  function triggerBoardShake() {
    var frame = el("boardFrame");
    if (!frame) return;
    frame.classList.remove("board-shake");
    void frame.offsetWidth;
    frame.classList.add("board-shake");
  }

  // Sculpted layered Staunton piece artwork (32x32 viewBox)
  var PIECE_TEMPLATES = {
    K:
      '<path d="M16 2.8v4.6M13.7 5h4.6" stroke="{trim}" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M10.8 10c-2.9 0-4.9 1.9-4.9 4.5 0 1.9 1.1 3.5 2.8 4.4l1.1 3.4h12.4l1.1-3.4c1.7-.9 2.8-2.5 2.8-4.4 0-2.6-2-4.5-4.9-4.5-1.7 0-3.3.9-5.2 2.6C14.1 10.9 12.5 10 10.8 10z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<path d="M16 12.6c1.9-1.7 3.5-2.6 5.2-2.6 2.1 0 3.7 1.1 4.4 2.8-.6 1.5-1.7 2.8-3.2 3.5l-1.1 3.9H16z" fill="{shade}" opacity="0.55"/>' +
      '<rect x="9.2" y="22" width="13.6" height="2.2" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.15"/>' +
      '<path d="M8 25h16v3.2H8z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M8.6 26.8h14.8" stroke="{shade}" stroke-width="1.2"/>',
    Q:
      '<path d="M7 9.8l3.2 11.4h11.6L25 9.8l-4.4 5L16 7.8l-4.6 7-4.4-5z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<path d="M16 7.8l4.6 7 4.4-5-3.2 11.4H16z" fill="{shade}" opacity="0.5"/>' +
      '<circle cx="6.2" cy="8.4" r="1.5" fill="{trim}" stroke="{ink}" stroke-width="1"/>' +
      '<circle cx="11" cy="6.2" r="1.5" fill="{trim}" stroke="{ink}" stroke-width="1"/>' +
      '<circle cx="16" cy="5.2" r="1.7" fill="{trim}" stroke="{ink}" stroke-width="1"/>' +
      '<circle cx="21" cy="6.2" r="1.5" fill="{trim}" stroke="{ink}" stroke-width="1"/>' +
      '<circle cx="25.8" cy="8.4" r="1.5" fill="{trim}" stroke="{ink}" stroke-width="1"/>' +
      '<rect x="9.4" y="21.6" width="13.2" height="2.2" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.15"/>' +
      '<path d="M8 24.8h16v3.4H8z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>',
    R:
      '<path d="M8.6 5.6h3v2.7h2.6V5.6h3.6v2.7h2.6V5.6h3v4.7l-2.1 1.9v9.4h-10.6v-9.4L8.6 10.3V5.6z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<path d="M16 8.3h1.8V5.6h2.6v2.7h3v2l-2.1 1.9v9.4H16z" fill="{shade}" opacity="0.45"/>' +
      '<path d="M10.7 12.2h10.6" stroke="{ink}" stroke-width="1.2"/>' +
      '<rect x="9.4" y="21.6" width="13.2" height="2.2" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.15"/>' +
      '<path d="M8 24.8h16v3.4H8z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>',
    B:
      '<circle cx="16" cy="5.4" r="1.8" fill="{trim}" stroke="{ink}" stroke-width="1.1"/>' +
      '<path d="M16 7.6c-4 2.4-5.8 5.8-4.7 10l-.8 3.9h11l-.8-3.9c1.1-4.2-.7-7.6-4.7-10z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<path d="M16 7.6c4 2.4 5.8 5.8 4.7 10l.8 3.9H16z" fill="{shade}" opacity="0.48"/>' +
      '<path d="M13.8 13.8l4.4-4.2" stroke="{trim}" stroke-width="1.8" stroke-linecap="round"/>' +
      '<rect x="9.6" y="21.6" width="12.8" height="2.2" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.15"/>' +
      '<path d="M8.2 24.8h15.6v3.4H8.2z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>',
    N:
      '<path d="M10.4 21.8h12.2v-2.4c0-4.3-2.2-7.6-4.6-10l2-2.2-2.8-2.7-5.5 1.8-4.6 5.2 2.4 2.4 3.6-1.4c.2 2.4-2.7 4.9-2.7 9.3z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<path d="M17.4 9.9c2 2.2 3.4 5 3.6 9.5h1.6c0-4.3-2.2-7.6-4.6-10z" fill="{shade}" opacity="0.55"/>' +
      '<circle cx="13.2" cy="9.9" r="1.05" fill="{trim}"/>' +
      '<rect x="9.4" y="21.8" width="13.2" height="2.1" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.15"/>' +
      '<path d="M8 24.9h16v3.3H8z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>',
    P:
      '<circle cx="16" cy="9.2" r="3.8" fill="{body}" stroke="{ink}" stroke-width="1.35"/>' +
      '<path d="M16 5.4a3.8 3.8 0 0 1 0 7.6z" fill="{shade}" opacity="0.45"/>' +
      '<rect x="11.8" y="12.8" width="8.4" height="1.9" rx="0.9" fill="{trim}" stroke="{ink}" stroke-width="1.1"/>' +
      '<path d="M12.8 14.8h6.4l2.3 7H10.5l2.3-7z" fill="{body}" stroke="{ink}" stroke-width="1.35" stroke-linejoin="round"/>' +
      '<rect x="9.6" y="21.8" width="12.8" height="2.1" rx="1" fill="{trim}" stroke="{ink}" stroke-width="1.1"/>' +
      '<path d="M8.6 24.9h14.8v3.2H8.6z" fill="{body}" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>'
  };

  function createPieceSvg(type, color) {
    var isWhite = color === E.WHITE;
    var body = isWhite ? "#F7EED8" : "#222724";
    var shade = isWhite ? "#D6C197" : "#111512";
    var trim = isWhite ? "#C48E3F" : "#D4A359";
    var ink = isWhite ? "#231D15" : "#C9B78E";
    var svgBody = (PIECE_TEMPLATES[type] || "")
      .split("{body}").join(body)
      .split("{shade}").join(shade)
      .split("{trim}").join(trim)
      .split("{ink}").join(ink);
    return (
      '<svg class="piece-svg" viewBox="0 0 32 32" aria-hidden="true">' +
      svgBody +
      "</svg>"
    );
  }

  function el(id) {
    return document.getElementById(id);
  }

  function clearSelection() {
    selectedSetupIndex = null;
    selectedBoardSq = null;
    selectedReserveIndex = null;
    errorKey = null;
  }

  function getActiveSetupColor() {
    if (state.phase === "setup") {
      if (playMode === "online") {
        return state.turn === myOnlineColor ? myOnlineColor : null;
      }
      if (playMode === "vs_ai") {
        return state.turn === humanAiColor ? humanAiColor : null;
      }
      return state.turn;
    }
    if (playMode === "online") {
      if (state.phase === "setup_online" && !onlineWaiting) {
        return myOnlineColor;
      }
      return null;
    }
    if (state.phase === "setup_w") return E.WHITE;
    if (state.phase === "setup_b") return E.BLACK;
    return null;
  }

  function finalizeOnlineReveal() {
    state.board = [];
    for (var r = 0; r < E.ROWS; r++) {
      var row = [];
      for (var c = 0; c < E.COLS; c++) {
        var wCell = state.setupBoards.w[r][c];
        var bCell = state.setupBoards.b[r][c];
        row.push(wCell ? { color: E.WHITE, type: wCell.type } : bCell ? { color: E.BLACK, type: bCell.type } : null);
      }
      state.board.push(row);
    }

    var whiteInCheck = E.isInCheck(state.board, E.WHITE);
    var blackInCheck = E.isInCheck(state.board, E.BLACK);
    if (blackInCheck && !whiteInCheck) {
      state.turn = E.BLACK;
      state.revealCheckNote = true;
    } else {
      state.turn = E.WHITE;
      state.revealCheckNote = false;
    }

    state.phase = "play";
    onlineWaiting = false;
    resetClocks();
    clearSelection();
    triggerCurtainReveal();
  }

  function verifyOpponentReveal(color, placements, reserve, salt, swapOpt) {
    if (!onlineCommits[color]) return false;
    var expectedHash = global.NeoChessP2P.hashSetupCommitment(color, placements, reserve, salt, swapOpt);
    if (expectedHash !== onlineCommits[color]) return false;
    if (!Array.isArray(reserve) || reserve.length > E.getMaxReserve(state.mutation)) return false;
    if (reserve.indexOf("K") !== -1) return false;

    var seenCoords = {};
    var hasKing = false;
    var combined = reserve.slice();
    for (var i = 0; i < placements.length; i++) {
      var p = placements[i];
      if (!E.isSetupRow(color, p.r) || p.c < 0 || p.c >= E.COLS) return false;
      var key = p.r + "," + p.c;
      if (seenCoords[key]) return false;
      seenCoords[key] = true;
      if (p.type === "K") hasKing = true;
      combined.push(p.type);
    }
    if (!hasKing) return false;

    var expectedDeck = state.deck.slice();
    if (swapOpt) {
      if (swapOpt.outType === "K") return false;
      var validOffers = E.generateSwapOffers(state.seed, color);
      if (validOffers.indexOf(swapOpt.inType) === -1) return false;
      var outIdx = expectedDeck.indexOf(swapOpt.outType);
      if (outIdx === -1) return false;
      expectedDeck[outIdx] = swapOpt.inType;
    }

    expectedDeck.sort();
    var actualDeck = combined.slice().sort();
    return JSON.stringify(expectedDeck) === JSON.stringify(actualDeck);
  }

  function trySendMyReveal() {
    if (!pendingMyReveal || !onlineCommits.w || !onlineCommits.b) return;
    p2p.send({
      type: "setup_reveal",
      color: pendingMyReveal.color,
      placements: pendingMyReveal.placements,
      reserve: pendingMyReveal.reserve,
      swap: pendingMyReveal.swap || null,
      salt: pendingMyReveal.salt
    });
    pendingMyReveal = null;
  }

  function cancelIntroTimers() {
    while (revealTimers.length > 0) {
      clearTimeout(revealTimers.pop());
    }
    if (swapTimer) {
      clearInterval(swapTimer);
      swapTimer = null;
    }
    if (curtainTimer) {
      clearTimeout(curtainTimer);
      curtainTimer = null;
    }
    curtainActive = false;
  }

  function resetClocks() {
    stopClockLoop();
    var secs = timeControl === "3+2" ? 180 : timeControl === "5+0" ? 300 : 0;
    clocks = { w: secs, b: secs };
    lastTickSec = { w: secs, b: secs };
  }

  function applyClockIncrement(color) {
    if (timeControl === "3+2" && clocks[color] > 0) {
      clocks[color] += 2;
    }
  }

  function formatClock(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (rem < 10 ? "0" : "") + rem;
  }

  function renderClockElements() {
    var topEl = el("topClock");
    var botEl = el("bottomClock");
    if (!topEl || !botEl) return;
    if (timeControl === "off" || (state.phase !== "play" && state.phase !== "over")) {
      topEl.classList.add("hidden");
      botEl.classList.add("hidden");
      return;
    }
    var topColor = boardFlipped ? E.WHITE : E.BLACK;
    var bottomColor = boardFlipped ? E.BLACK : E.WHITE;
    var running = state.phase === "play" && !introStage && !curtainActive && replayIndex === null;

    topEl.textContent = formatClock(clocks[topColor]);
    botEl.textContent = formatClock(clocks[bottomColor]);
    topEl.classList.remove("hidden");
    botEl.classList.remove("hidden");
    topEl.classList.toggle("active", running && state.turn === topColor);
    botEl.classList.toggle("active", running && state.turn === bottomColor);
    topEl.classList.toggle("low", clocks[topColor] <= 10);
    botEl.classList.toggle("low", clocks[bottomColor] <= 10);
  }

  function stopClockLoop() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function startClockLoop() {
    stopClockLoop();
    if (timeControl === "off" || state.phase !== "play" || introStage || curtainActive) return;
    clockInterval = setInterval(function () {
      if (state.phase !== "play" || introStage || curtainActive || replayIndex !== null) {
        stopClockLoop();
        return;
      }
      var turn = state.turn;
      clocks[turn] = Math.max(0, clocks[turn] - 0.25);
      var secCeil = Math.ceil(clocks[turn]);
      if (secCeil <= 10 && secCeil > 0 && lastTickSec[turn] !== secCeil) {
        lastTickSec[turn] = secCeil;
        playSfx("tick");
      }
      renderClockElements();
      if (clocks[turn] <= 0) {
        stopClockLoop();
        E.timeoutMatch(state, turn);
        if (playMode === "online" && turn === myOnlineColor) {
          p2p.send({ type: "timeout", loser: turn });
        }
        playSfx("mate");
        markDailyClearedIfWon();
        recordMatchEndStatsIfNeeded();
        render();
      }
    }, 250);
  }

  function hasAdjacentFriendlyPawns(board, color) {
    for (var r = 0; r < E.ROWS; r++) {
      for (var c = 0; c < E.COLS; c++) {
        var p = board[r][c];
        if (!p || p.color !== color || p.type !== "P") continue;
        var dirs = [[0, 1], [1, 0]];
        for (var d = 0; d < dirs.length; d++) {
          var nr = r + dirs[d][0];
          var nc = c + dirs[d][1];
          if (nr < E.ROWS && nc < E.COLS && board[nr][nc] && board[nr][nc].color === color && board[nr][nc].type === "P") {
            return true;
          }
        }
      }
    }
    return false;
  }

  function checkContextualTips() {
    if (state.phase !== "play" || curtainActive || introStage) return;
    var myColor = playMode === "online" && myOnlineColor ? myOnlineColor : state.turn;
    if (playMode === "vs_ai" && state.turn === E.BLACK) return;
    if (!tipsShown.reserve && state.reserves[myColor] && state.reserves[myColor].length > 0) {
      tipsShown.reserve = true;
      showToast(i18n.t("tipReserve"));
      return;
    }
    if (!tipsShown.merge && hasAdjacentFriendlyPawns(state.board, myColor)) {
      tipsShown.merge = true;
      showToast(i18n.t("tipMerge"));
    }
  }

  function triggerCurtainReveal() {
    cancelIntroTimers();
    curtainActive = true;
    playSfx("curtain");
    render();
    curtainTimer = setTimeout(function () {
      curtainTimer = null;
      curtainActive = false;
      render();
      startClockLoop();
      scheduleAiTurn();
      checkContextualTips();
    }, 680);
  }

  function getActiveSwapColor() {
    if (playMode === "online") return myOnlineColor;
    if (playMode === "hotseat") return state.phase === "setup_b" ? E.BLACK : E.WHITE;
    return humanAiColor;
  }

  function finishSecretSwap(applyChosen) {
    cancelIntroTimers();
    var color = getActiveSwapColor();
    if (applyChosen && swapSelDeckIdx !== null && swapSelOfferIdx !== null && color) {
      var offers = state.swapOffers[color] || [];
      if (E.applyDeckSwap(state, color, swapSelDeckIdx, offers[swapSelOfferIdx])) {
        playSfx("merge");
      }
    }
    if (playMode === "vs_ai") {
      AI.chooseSecretSwap(state, getAiColor(), aiTier);
    }
    introStage = null;
    swapSelDeckIdx = null;
    swapSelOfferIdx = null;
    selectedSetupIndex = 0;
    try {
      if (!localStorage.getItem("neochess_seen_guide_v1")) {
        localStorage.setItem("neochess_seen_guide_v1", "1");
        activeModal = "rules";
      }
    } catch (_err) {}
    render();
    scheduleAiSetupStep();
  }

  function enterSecretSwap() {
    cancelIntroTimers();
    introStage = "swap";
    swapTimeLeft = 15;
    swapSelDeckIdx = null;
    swapSelOfferIdx = null;
    render();

    swapTimer = setInterval(function () {
      swapTimeLeft = Math.max(0, swapTimeLeft - 0.25);
      var badge = el("swapTimerBadge");
      var fill = el("swapTimerFill");
      if (badge && fill) {
        var secs = Math.ceil(swapTimeLeft);
        badge.textContent = i18n.t("swapTimeUnit", { n: secs });
        fill.style.width = String((swapTimeLeft / 15) * 100) + "%";
        badge.classList.toggle("urgent", secs <= 4);
        fill.classList.toggle("urgent", secs <= 4);
      }
      if (swapTimeLeft <= 0) {
        finishSecretSwap(false);
      }
    }, 250);
  }

  function startPackReveal() {
    cancelIntroTimers();
    introStage = "reveal";
    swapSelDeckIdx = null;
    swapSelOfferIdx = null;
    render();

    var grid = el("revealDeckGrid");
    var mutBox = el("revealMutationBox");
    grid.innerHTML = "";
    mutBox.classList.add("hidden");

    state.deck.forEach(function (type, idx) {
      var slot = document.createElement("div");
      slot.className = "reveal-slot" + (type === "Q" || type === "R" ? " rare-card" : "");
      slot.innerHTML = createCardHtml(type, E.WHITE);
      grid.appendChild(slot);

      var t = setTimeout(function () {
        slot.classList.add("shown");
        try {
          if (soundEnabled) {
            if (!audioCtx) {
              var Ctx = global.AudioContext || global.webkitAudioContext;
              if (Ctx) audioCtx = new Ctx();
            }
            if (audioCtx) playTone(audioCtx, 280 + idx * 36, 310 + idx * 36, 0.06, "triangle", 0.06, 0);
          }
        } catch (e) {}
      }, 60 + idx * 90);
      revealTimers.push(t);
    });

    var mutTimer = setTimeout(function () {
      el("revealMutationLabel").textContent = i18n.t("packRevealMutation");
      el("revealMutationText").textContent = getMutationText();
      mutBox.classList.remove("hidden");
      playSfx("merge");
    }, 60 + state.deck.length * 90 + 120);
    revealTimers.push(mutTimer);
  }

  var p2p = global.NeoChessP2P.createP2PSession({
    onOpen: function (role) {
      myOnlineColor = role;
      boardFlipped = role === E.BLACK;
      activeModal = null;
      p2pStatusKey = "p2pConnected";
      onlineReady = { w: false, b: false };
      onlineCommits = { w: null, b: null };
      pendingMyReveal = null;
      onlineWaiting = false;
      replayIndex = null;
      statsRecordedForMatch = false;
      if (role === E.WHITE) {
        currentScreen = "game";
        matchMerges = 0;
        markedSquares = {};
        resetClocks();
        state = E.createMatch();
        p2p.send({ type: "hello", seed: state.seed, timeControl: timeControl });
        selectedSetupIndex = 0;
        lastMoveSquares = null;
        startPackReveal();
      }
    },
    onClose: function () {
      stopClockLoop();
      p2pStatusKey = "p2pIdle";
      render();
    },
    onMessage: function (msg) {
      if (msg.type === "hello") {
        currentScreen = "game";
        activeModal = null;
        matchMerges = 0;
        markedSquares = {};
        if (msg.timeControl) timeControl = msg.timeControl;
        resetClocks();
        state = E.createMatch(msg.seed);
        onlineReady = { w: false, b: false };
        onlineCommits = { w: null, b: null };
        pendingMyReveal = null;
        onlineWaiting = false;
        selectedSetupIndex = 0;
        lastMoveSquares = null;
        startPackReveal();
      } else if (msg.type === "setup_place") {
        if (msg.swap && state.swaps && !state.swaps[msg.color]) {
          var outIdx = state.unplaced[msg.color].indexOf(msg.swap.outType);
          if (outIdx !== -1) {
            E.applyDeckSwap(state, msg.color, outIdx, msg.swap.inType);
          }
        }
        var pIdx = state.unplaced[msg.color].indexOf(msg.pieceType);
        if (pIdx !== -1) {
          var stepRes = E.placeSetupStep(state, msg.color, pIdx, msg.r, msg.c);
          if (stepRes.ok) {
            playSfx("move");
            selectedSetupIndex = 0;
            if (stepRes.finalized) {
              resetClocks();
              clearSelection();
              triggerCurtainReveal();
            } else {
              render();
            }
          }
        }
      } else if (msg.type === "setup_finish") {
        var finRes = E.finishSetupTurn(state, msg.color);
        if (finRes.ok) {
          playSfx("move");
          selectedSetupIndex = 0;
          if (finRes.finalized) {
            resetClocks();
            clearSelection();
            triggerCurtainReveal();
          } else {
            render();
          }
        }
      } else if (msg.type === "setup_commit") {
        onlineCommits[msg.color] = msg.hash;
        trySendMyReveal();
        render();
      } else if (msg.type === "setup_reveal") {
        var opp = msg.color;
        if (!verifyOpponentReveal(opp, msg.placements, msg.reserve, msg.salt, msg.swap)) {
          errorKey = "p2pTamperError";
          render();
          return;
        }
        state.setupBoards[opp] = [];
        for (var r = 0; r < E.ROWS; r++) {
          var row = [];
          for (var c = 0; c < E.COLS; c++) {
            row.push(null);
          }
          state.setupBoards[opp].push(row);
        }
        msg.placements.forEach(function (p) {
          state.setupBoards[opp][p.r][p.c] = { color: opp, type: p.type };
        });
        state.reserves[opp] = msg.reserve.slice();
        state.unplaced[opp] = [];
        onlineReady[opp] = true;
        if (onlineReady.w && onlineReady.b) {
          finalizeOnlineReveal();
        } else {
          render();
        }
      } else if (msg.type === "move") {
        var moverColor = state.turn;
        var ok = E.executeBoardMove(state, msg.move, msg.promo);
        if (ok) {
          applyClockIncrement(moverColor);
          if (msg.clocks) clocks = { w: msg.clocks.w, b: msg.clocks.b };
          lastMoveSquares = msg.move;
          var inChkMove = E.isInCheck(state.board, state.turn, state.mutation);
          if (inChkMove) triggerBoardShake();
          playSfx(
            state.phase === "over"
              ? "mate"
              : inChkMove
              ? "check"
              : msg.move.capture
              ? "capture"
              : "move"
          );
          if (state.phase === "over") stopClockLoop();
          else startClockLoop();
          recordMatchEndStatsIfNeeded();
          clearSelection();
          render();
        }
      } else if (msg.type === "deploy") {
        var depMover = state.turn;
        var depOk = E.executeDeploy(state, msg.reserveIndex, msg.toR, msg.toC);
        if (depOk) {
          applyClockIncrement(depMover);
          if (msg.clocks) clocks = { w: msg.clocks.w, b: msg.clocks.b };
          lastMoveSquares = { fromR: msg.toR, fromC: msg.toC, toR: msg.toR, toC: msg.toC };
          var inChkDep = E.isInCheck(state.board, state.turn, state.mutation);
          if (inChkDep) triggerBoardShake();
          playSfx(state.phase === "over" ? "mate" : inChkDep ? "check" : "move");
          if (state.phase === "over") stopClockLoop();
          else startClockLoop();
          recordMatchEndStatsIfNeeded();
          clearSelection();
          render();
        }
      } else if (msg.type === "timeout") {
        if (E.timeoutMatch(state, msg.loser)) {
          stopClockLoop();
          playSfx("mate");
          recordMatchEndStatsIfNeeded();
          render();
        }
      } else if (msg.type === "rematch") {
        if (msg.timeControl) timeControl = msg.timeControl;
        if (msg.swapColors && myOnlineColor) {
          myOnlineColor = myOnlineColor === E.WHITE ? E.BLACK : E.WHITE;
          boardFlipped = myOnlineColor === E.BLACK;
        }
        matchMerges = 0;
        markedSquares = {};
        resetClocks();
        state = E.createMatch(msg.seed);
        onlineReady = { w: false, b: false };
        onlineCommits = { w: null, b: null };
        pendingMyReveal = null;
        onlineWaiting = false;
        replayIndex = null;
        statsRecordedForMatch = false;
        selectedSetupIndex = 0;
        lastMoveSquares = null;
        clearSelection();
        startPackReveal();
      }
    }
  });

  function loadStats() {
    try {
      var raw = global.localStorage.getItem("neochess_stats_v1");
      if (raw) {
        var parsed = JSON.parse(raw);
        if (!parsed.aiBeaten) parsed.aiBeaten = {};
        if (!Array.isArray(parsed.badges)) parsed.badges = [];
        return parsed;
      }
    } catch (e) {}
    return { played: 0, wins: 0, bestMatePlies: null, merges: 0, dailyStreak: 0, lastDailyDate: null, aiBeaten: {}, badges: [] };
  }

  function saveStats(st) {
    try {
      global.localStorage.setItem("neochess_stats_v1", JSON.stringify(st));
    } catch (e) {}
  }

  function unlockBadge(id) {
    var st = loadStats();
    if (!Array.isArray(st.badges)) st.badges = [];
    if (st.badges.indexOf(id) !== -1) return;
    st.badges.push(id);
    saveStats(st);
    var entry = BADGE_KEYS.find(function (b) { return b.id === id; });
    if (entry) {
      showToast(i18n.t("badgeUnlockedToast", { name: i18n.t(entry.i18n) }));
    }
  }

  function recordMergeStat() {
    matchMerges++;
    var st = loadStats();
    st.merges = (st.merges || 0) + 1;
    saveStats(st);
    unlockBadge("pawn_forge");
  }

  function recordMatchEndStatsIfNeeded() {
    if (statsRecordedForMatch || state.phase !== "over") return;
    statsRecordedForMatch = true;
    stopClockLoop();
    var st = loadStats();
    st.played = (st.played || 0) + 1;

    var humanColor = playMode === "online" && myOnlineColor ? myOnlineColor : (playMode === "vs_ai" ? humanAiColor : E.WHITE);
    var humanWon = state.winner === humanColor || (playMode === "hotseat" && Boolean(state.winner));

    if (state.winner === humanColor) {
      st.wins = (st.wins || 0) + 1;
      if (!st.bestMatePlies || state.history.length < st.bestMatePlies) {
        st.bestMatePlies = state.history.length;
      }
    }
    if (playMode === "vs_ai" && state.winner === humanAiColor) {
      if (!st.aiBeaten) st.aiBeaten = {};
      st.aiBeaten[aiTier] = true;
    }
    saveStats(st);

    if (humanWon) {
      unlockBadge("first_win");
      if (state.endReason === "king_hill") unlockBadge("hill_king");
      if (playMode === "vs_ai" && (aiTier === "tactician" || aiTier === "grandmaster")) unlockBadge("beat_tac");
      if (playMode === "vs_ai" && aiTier === "grandmaster") unlockBadge("beat_gm");
      if (timeControl !== "off") unlockBadge("blitz_win");
      if (state.endReason === "checkmate" && state.history.length <= 16) unlockBadge("swift_mate");
    }
  }

  function getMutationText() {
    if (state.mutation === "BOUNTY" && state.bountyTarget) {
      return i18n.t("mut_BOUNTY", { piece: i18n.t("piece" + state.bountyTarget) });
    }
    return i18n.t("mut_" + state.mutation);
  }

  function getOutcomeText() {
    if (state.endReason === "checkmate") {
      return state.winner === E.WHITE ? i18n.t("checkmateWhite") : i18n.t("checkmateBlack");
    }
    if (state.endReason === "king_hill") {
      return state.winner === E.WHITE ? i18n.t("kingHillWhite") : i18n.t("kingHillBlack");
    }
    if (state.endReason === "timeout") {
      var winnerLabel = state.winner === E.WHITE ? i18n.t("playerWhiteLabel") : i18n.t("playerBlackLabel");
      return i18n.t("timeoutWin", { winner: winnerLabel });
    }
    if (state.endReason === "stalemate") {
      return i18n.t("stalemate");
    }
    return i18n.t("insufficient");
  }

  function isDailyCleared() {
    try {
      return Boolean(global.localStorage.getItem("neochess_daily_" + E.getDailyDateKey()));
    } catch (e) {
      return false;
    }
  }

  function markDailyClearedIfWon() {
    if (isDailyMatch && state.phase === "over" && state.winner === E.WHITE) {
      var todayKey = E.getDailyDateKey();
      try {
        var alreadyToday = Boolean(global.localStorage.getItem("neochess_daily_" + todayKey));
        global.localStorage.setItem("neochess_daily_" + todayKey, "1");
        if (!alreadyToday) {
          var st = loadStats();
          var yDate = new Date(Date.now() - 86400000);
          var yKey = E.getDailyDateKey(yDate);
          st.dailyStreak = st.lastDailyDate === yKey ? (st.dailyStreak || 0) + 1 : 1;
          st.lastDailyDate = todayKey;
          saveStats(st);
        }
      } catch (e) {}
    }
  }

  function cancelAiTurn() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function scheduleAiTurn() {
    cancelAiTurn();
    var aiColor = getAiColor();
    if (playMode !== "vs_ai" || state.phase !== "play" || state.turn !== aiColor || curtainActive) return;
    aiTimer = setTimeout(function () {
      aiTimer = null;
      if (playMode !== "vs_ai" || state.phase !== "play" || state.turn !== aiColor || curtainActive) return;
      var action = AI.chooseAction(state, aiTier);
      if (!action) return;
      if (action.kind === "move") {
        commitMove(action.move, action.transform);
      } else if (action.kind === "deploy") {
        commitDeploy(action.deploy.reserveIndex, action.deploy.toR, action.deploy.toC);
      }
    }, 280);
  }

  function scheduleAiSetupStep() {
    cancelAiTurn();
    var aiColor = getAiColor();
    if (playMode !== "vs_ai" || state.phase !== "setup" || state.turn !== aiColor || introStage || curtainActive) return;
    aiTimer = setTimeout(function () {
      aiTimer = null;
      if (playMode !== "vs_ai" || state.phase !== "setup" || state.turn !== aiColor || introStage || curtainActive) return;
      var step = AI.chooseSetupStep(state, aiColor, aiTier);
      if (!step) return;
      var res = step.kind === "finish"
        ? E.finishSetupTurn(state, aiColor)
        : E.placeSetupStep(state, aiColor, step.unplacedIndex, step.r, step.c);
      if (res && res.ok) {
        playSfx("move");
        if (res.finalized) {
          resetClocks();
          clearSelection();
          triggerCurtainReveal();
        } else {
          render();
          if (state.phase === "setup" && state.turn === aiColor) {
            scheduleAiSetupStep();
          }
        }
      }
    }, 320);
  }

  function clearDragVisuals() {
    if (activeDrag && activeDrag.ghost && activeDrag.ghost.parentNode) {
      activeDrag.ghost.parentNode.removeChild(activeDrag.ghost);
    }
    var hovered = document.querySelectorAll(".square.drag-over");
    for (var i = 0; i < hovered.length; i++) {
      hovered[i].classList.remove("drag-over");
    }
    activeDrag = null;
  }

  function highlightLegalTargetsInPlace(payload) {
    var cells = document.querySelectorAll("#board .square");
    for (var i = 0; i < cells.length; i++) {
      cells[i].classList.remove("legal-target", "legal-capture", "legal-special", "selected");
    }

    if (payload.kind === "board") {
      var moves = E.getLegalBoardMoves(state.board, state.turn, state).filter(function (m) {
        return m.fromR === payload.r && m.fromC === payload.c;
      });
      for (var j = 0; j < cells.length; j++) {
        var r = Number(cells[j].getAttribute("data-r"));
        var c = Number(cells[j].getAttribute("data-c"));
        if (r === payload.r && c === payload.c) cells[j].classList.add("selected");
        var matched = moves.find(function (m) { return m.toR === r && m.toC === c; });
        if (matched) {
          if (matched.merge || matched.swap) cells[j].classList.add("legal-special");
          else cells[j].classList.add(state.board[r][c] ? "legal-capture" : "legal-target");
        }
      }
    } else if (payload.kind === "reserve") {
      var deploys = E.getLegalDeploys(
        state.board,
        state.turn,
        state.reserves[state.turn],
        state.mutation
      ).filter(function (d) { return d.reserveIndex === payload.index; });
      for (var k = 0; k < cells.length; k++) {
        var dr = Number(cells[k].getAttribute("data-r"));
        var dc = Number(cells[k].getAttribute("data-c"));
        if (deploys.some(function (d) { return d.toR === dr && d.toC === dc; })) {
          cells[k].classList.add("legal-target");
        }
      }
    }
  }

  function attachPointerDrag(elem, payloadFactory, pieceHtmlFactory) {
    elem.addEventListener("pointerdown", function (ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      var payload = payloadFactory();
      if (!payload) return;
      clearDragVisuals();
      activeDrag = {
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        dragging: false,
        payload: payload,
        pieceHtml: pieceHtmlFactory(),
        ghost: null
      };
    });
  }

  document.addEventListener("pointermove", function (ev) {
    if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
    var dx = ev.clientX - activeDrag.startX;
    var dy = ev.clientY - activeDrag.startY;
    if (!activeDrag.dragging && Math.hypot(dx, dy) > 6) {
      activeDrag.dragging = true;
      dragPayload = activeDrag.payload;
      var ghost = document.createElement("div");
      ghost.className = "drag-ghost";
      ghost.innerHTML = activeDrag.pieceHtml;
      document.body.appendChild(ghost);
      activeDrag.ghost = ghost;
      if (activeDrag.payload.kind === "board") {
        selectedBoardSq = { r: activeDrag.payload.r, c: activeDrag.payload.c };
        selectedReserveIndex = null;
        highlightLegalTargetsInPlace(activeDrag.payload);
      } else if (activeDrag.payload.kind === "reserve") {
        selectedBoardSq = null;
        selectedReserveIndex = activeDrag.payload.index;
        highlightLegalTargetsInPlace(activeDrag.payload);
      }
    }
    if (!activeDrag.dragging || !activeDrag.ghost) return;
    activeDrag.ghost.style.left = String(ev.clientX) + "px";
    activeDrag.ghost.style.top = String(ev.clientY) + "px";

    var hovered = document.querySelectorAll(".square.drag-over");
    for (var i = 0; i < hovered.length; i++) hovered[i].classList.remove("drag-over");
    var under = document.elementFromPoint(ev.clientX, ev.clientY);
    var sq = under && under.closest ? under.closest(".square") : null;
    if (sq) sq.classList.add("drag-over");
  });

  function finishPointerDrag(ev) {
    if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
    var wasDragging = activeDrag.dragging;
    clearDragVisuals();
    if (!wasDragging) return;
    suppressClickUntil = Date.now() + 250;
    var under = document.elementFromPoint(ev.clientX, ev.clientY);
    var sq = under && under.closest ? under.closest(".square") : null;
    if (sq) {
      var r = Number(sq.getAttribute("data-r"));
      var c = Number(sq.getAttribute("data-c"));
      onSquareDrop(r, c);
    } else {
      dragPayload = null;
      render();
    }
  }

  document.addEventListener("pointerup", finishPointerDrag);
  document.addEventListener("pointercancel", function (ev) {
    if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
    clearDragVisuals();
    dragPayload = null;
  });

  function triggerMutationFlash() {
    var bar = el("mutationBar");
    if (!bar) return;
    bar.classList.remove("flash");
    void bar.offsetWidth;
    bar.classList.add("flash");
  }

  function createCardHtml(type, color) {
    var pts = type === "K" ? "K" : String(E.PIECE_VALUES[type] || 0);
    return createPieceSvg(type, color) + '<span class="card-pts mono">' + pts + "</span>";
  }

  function renderTopbar() {
    el("screenMenu").classList.toggle("hidden", currentScreen !== "menu");
    el("screenLobby").classList.toggle("hidden", currentScreen !== "lobby");
    el("screenGame").classList.toggle("hidden", currentScreen !== "game");

    el("settingsModal").classList.toggle("hidden", activeModal !== "settings");
    el("rulesModal").classList.toggle("hidden", activeModal !== "rules");
    el("statsModal").classList.toggle("hidden", activeModal !== "stats");
    el("logModal").classList.toggle("hidden", activeModal !== "log");

    el("appTitle").textContent = i18n.t("appTitle");
    el("menuTagline").textContent = i18n.t("menuTagline");
    el("menuPlayAiLabel").textContent = i18n.t("menuPlayAi");
    var st = loadStats();
    var beaten = st.aiBeaten || {};
    el("aiApprenticeBtn").textContent = i18n.t("aiApprentice");
    el("aiTacticianBtn").textContent = i18n.t("aiTactician");
    el("aiGrandmasterBtn").textContent = i18n.t("aiGrandmaster");
    el("aiApprenticeBtn").classList.toggle("active", aiTier === "apprentice");
    el("aiTacticianBtn").classList.toggle("active", aiTier === "tactician");
    el("aiGrandmasterBtn").classList.toggle("active", aiTier === "grandmaster");
    el("aiApprenticeBtn").classList.toggle("beaten", Boolean(beaten.apprentice));
    el("aiTacticianBtn").classList.toggle("beaten", Boolean(beaten.tactician));
    el("aiGrandmasterBtn").classList.toggle("beaten", Boolean(beaten.grandmaster));

    el("menuClockLabel").textContent = i18n.t("clockLabel");
    el("clockOffBtn").textContent = i18n.t("clockOff");
    el("clock3p2Btn").textContent = i18n.t("clock3p2");
    el("clock5Btn").textContent = i18n.t("clock5");
    el("clockOffBtn").classList.toggle("active", timeControl === "off");
    el("clock3p2Btn").classList.toggle("active", timeControl === "3+2");
    el("clock5Btn").classList.toggle("active", timeControl === "5+0");

    var dailyCleared = isDailyCleared();
    el("menuDailyLabel").textContent = dailyCleared ? i18n.t("dailyDone") : i18n.t("menuDaily");
    el("menuDailyBtn").classList.toggle("menu-btn-daily-done", dailyCleared);
    el("menuDailySeedTag").textContent = E.getDailyDateKey() + (st.dailyStreak ? " · 🔥" + String(st.dailyStreak) : "");
    el("menuHotseatLabel").textContent = i18n.t("menuHotseat");
    el("menuOnlineLabel").textContent = i18n.t("menuOnline");
    el("menuRulesBtn").textContent = i18n.t("menuRules");
    el("menuStatsBtn").textContent = i18n.t("menuStats");
    el("menuSettingsBtn").textContent = i18n.t("menuSettings");

    el("lobbyBackBtn").textContent = i18n.t("backToMenu");
    el("lobbyTitle").textContent = i18n.t("lobbyTitle");

    el("gameMenuBtn").textContent = i18n.t("backToMenu");
    el("seedLabel").textContent = i18n.t("seedLabel");
    el("seedValue").textContent = String(state.seed);
    el("gameLogLabel").textContent = i18n.t("tabLog");
    el("gameSettingsBtn").textContent = i18n.t("menuSettings");
    el("gameRestartBtn").textContent = i18n.t("gameRestart");

    el("flipBtn").textContent = i18n.t("flipBoard");
    el("threatBtn").textContent = showThreats ? i18n.t("threatOn") : i18n.t("threatOff");
    el("threatBtn").classList.toggle("active-toggle", showThreats);

    el("settingsTitle").textContent = i18n.t("settingsTitle");
    el("settingLangLabel").textContent = i18n.t("settingLang");
    el("langBtn").textContent = i18n.t("langToggle");
    el("settingSoundLabel").textContent = i18n.t("settingSound");
    el("soundBtn").textContent = soundEnabled ? i18n.t("onLabel") : i18n.t("offLabel");
    el("settingThreatsLabel").textContent = i18n.t("settingThreats");
    el("settingThreatsBtn").textContent = showThreats ? i18n.t("onLabel") : i18n.t("offLabel");
    el("settingFlipLabel").textContent = i18n.t("settingFlip");
    el("settingFlipBtn").textContent = i18n.t("flipBoard");
    renderClockElements();
  }

  function renderStatusBar() {
    el("mutationLabel").textContent = i18n.t("mutationLabel");
    el("mutationDesc").textContent = getMutationText();

    var phaseEl = el("phaseLabel");
    var turnEl = el("turnLabel");
    var checkBadge = el("checkBadge");

    if (replayIndex !== null) {
      phaseEl.textContent = i18n.t("replayViewing", { n: replayIndex + 1 });
      turnEl.textContent = getOutcomeText();
      checkBadge.classList.add("hidden");
      return;
    }

    if (state.phase === "setup") {
      phaseEl.textContent = state.turn === E.WHITE ? i18n.t("phaseSetupWhite") : i18n.t("phaseSetupBlack");
      if (playMode === "vs_ai" && state.turn === getAiColor()) {
        turnEl.textContent = i18n.t("aiThinking");
      } else if (playMode === "online" && myOnlineColor && state.turn !== myOnlineColor) {
        turnEl.textContent = i18n.t("waitingOpponentSetupTurn");
      } else {
        turnEl.textContent = state.turn === E.WHITE ? i18n.t("turnWhite") : i18n.t("turnBlack");
      }
      checkBadge.classList.add("hidden");
      return;
    }

    if (playMode === "online" && state.phase === "setup_online") {
      phaseEl.textContent = myOnlineColor === E.WHITE ? i18n.t("phaseSetupWhite") : i18n.t("phaseSetupBlack");
      turnEl.textContent = onlineWaiting
        ? i18n.t("waitingOpponentSetup")
        : myOnlineColor === E.WHITE
        ? i18n.t("youAreWhite")
        : i18n.t("youAreBlack");
      checkBadge.classList.add("hidden");
      return;
    }

    if (state.phase === "setup_w") {
      phaseEl.textContent = i18n.t("phaseSetupWhite");
      turnEl.textContent = "";
      checkBadge.classList.add("hidden");
    } else if (state.phase === "privacy") {
      phaseEl.textContent = i18n.t("phasePrivacy");
      turnEl.textContent = "";
      checkBadge.classList.add("hidden");
    } else if (state.phase === "setup_b") {
      phaseEl.textContent = i18n.t("phaseSetupBlack");
      turnEl.textContent = "";
      checkBadge.classList.add("hidden");
    } else if (state.phase === "play") {
      phaseEl.textContent = i18n.t("phasePlay");
      var baseTurn = state.turn === E.WHITE ? i18n.t("turnWhite") : i18n.t("turnBlack");
      if (playMode === "vs_ai" && state.turn === getAiColor()) {
        turnEl.textContent = i18n.t("aiThinking");
      } else if (playMode === "online" && myOnlineColor && state.turn !== myOnlineColor) {
        turnEl.textContent = i18n.t("waitingOpponentMove");
      } else {
        turnEl.textContent = baseTurn;
      }
      if (E.isInCheck(state.board, state.turn, state.mutation)) {
        checkBadge.textContent = i18n.t("checkBanner");
        checkBadge.classList.remove("hidden");
      } else {
        checkBadge.classList.add("hidden");
      }
    } else {
      phaseEl.textContent = i18n.t("phaseOver");
      turnEl.textContent = getOutcomeText();
      checkBadge.classList.add("hidden");
    }
  }

  function canInteractBoard() {
    if (introStage || curtainActive) return false;
    if (state.phase === "setup") {
      if (playMode === "vs_ai") return state.turn === humanAiColor;
      if (playMode === "online") return p2p.isConnected() && state.turn === myOnlineColor;
      return true;
    }
    if (playMode === "vs_ai") {
      if (state.phase === "setup_w") return true;
      if (state.phase === "play") return state.turn === humanAiColor;
      return false;
    }
    if (playMode === "online") {
      if (state.phase === "setup_online") return !onlineWaiting && Boolean(myOnlineColor);
      if (state.phase === "play") return p2p.isConnected() && state.turn === myOnlineColor;
      return false;
    }
    return state.phase === "setup_w" || state.phase === "setup_b" || state.phase === "play";
  }

  function renderBoard() {
    var boardEl = el("board");
    boardEl.innerHTML = "";
    var setupColor = getActiveSetupColor();
    if (!setupColor && playMode === "online" && state.phase === "setup_online" && onlineWaiting) {
      setupColor = myOnlineColor;
    }

    var legalMovesForSelected = [];
    var legalDeploysForSelected = [];
    if (state.phase === "play" && canInteractBoard()) {
      if (selectedBoardSq) {
        legalMovesForSelected = E.getLegalBoardMoves(state.board, state.turn, state).filter(function (m) {
          return m.fromR === selectedBoardSq.r && m.fromC === selectedBoardSq.c;
        });
      } else if (selectedReserveIndex !== null) {
        legalDeploysForSelected = E.getLegalDeploys(
          state.board,
          state.turn,
          state.reserves[state.turn],
          state.mutation
        ).filter(function (d) {
          return d.reserveIndex === selectedReserveIndex;
        });
      }
    }

    var activeBoard =
      replayIndex !== null && state.history[replayIndex]
        ? state.history[replayIndex].snapshot
        : state.board;

    var whiteInCheck = state.phase === "play" && replayIndex === null && E.isInCheck(activeBoard, E.WHITE, state.mutation);
    var blackInCheck = state.phase === "play" && replayIndex === null && E.isInCheck(activeBoard, E.BLACK, state.mutation);
    var threatViewerColor =
      playMode === "online" && myOnlineColor
        ? myOnlineColor
        : playMode === "vs_ai"
        ? E.WHITE
        : state.turn;
    var threatEnemyColor = threatViewerColor === E.WHITE ? E.BLACK : E.WHITE;

    var setupCombined = null;
    var setupOppColor = setupColor === E.WHITE ? E.BLACK : E.WHITE;
    if (state.phase === "setup" && setupColor) {
      setupCombined = E.cloneBoard(state.board);
      for (var sr = 0; sr < E.ROWS; sr++) {
        for (var sc = 0; sc < E.COLS; sc++) {
          if (state.setupBoards.w[sr][sc]) setupCombined[sr][sc] = { color: E.WHITE, type: state.setupBoards.w[sr][sc].type };
          else if (state.setupBoards.b[sr][sc]) setupCombined[sr][sc] = { color: E.BLACK, type: state.setupBoards.b[sr][sc].type };
        }
      }
    }

    for (var vr = 0; vr < E.ROWS; vr++) {
      for (var vc = 0; vc < E.COLS; vc++) {
        var r = boardFlipped ? E.ROWS - 1 - vr : vr;
        var c = boardFlipped ? E.COLS - 1 - vc : vc;
        var sq = document.createElement("div");
        var isLight = (r + c) % 2 === 0;
        sq.className = "square " + (isLight ? "light" : "dark");
        sq.setAttribute("role", "gridcell");
        sq.setAttribute("data-r", String(r));
        sq.setAttribute("data-c", String(c));

        if (state.mutation === "CYLINDER") {
          if (vc === 0) sq.classList.add("cyl-edge-left");
          if (vc === E.COLS - 1) sq.classList.add("cyl-edge-right");
        }

        if (state.mutation === "KING_HILL" && E.isCenterHillSquare(r, c)) {
          sq.classList.add("hill-zone");
          var hillBadge = document.createElement("span");
          hillBadge.className = "hill-badge";
          hillBadge.textContent = "▲";
          sq.appendChild(hillBadge);
        }

        if (setupColor && E.isSetupRow(setupColor, r)) {
          sq.classList.add("setup-zone");
          if (selectedSetupIndex !== null && !state.setupBoards[setupColor][r][c]) {
            sq.classList.add("setup-target");
          }
          if (
            setupCombined &&
            !state.setupBoards[setupColor][r][c] &&
            E.isSquareAttacked(setupCombined, r, c, setupOppColor, state.mutation)
          ) {
            sq.classList.add("setup-threat");
            var setupThreatDot = document.createElement("span");
            setupThreatDot.className = "threat-dot-enemy";
            sq.appendChild(setupThreatDot);
          }
        }

        if (
          state.phase === "play" &&
          replayIndex === null &&
          lastMoveSquares &&
          ((lastMoveSquares.fromR === r && lastMoveSquares.fromC === c) ||
            (lastMoveSquares.toR === r && lastMoveSquares.toC === c))
        ) {
          sq.classList.add("last-move");
        }

        var piece = null;
        if (state.phase === "setup") {
          piece = state.setupBoards.w[r][c] || state.setupBoards.b[r][c];
        } else if (setupColor) {
          piece = state.setupBoards[setupColor][r][c];
        } else if (state.phase === "play" || state.phase === "over") {
          piece = activeBoard[r][c];
        }

        if (selectedBoardSq && selectedBoardSq.r === r && selectedBoardSq.c === c) {
          sq.classList.add("selected");
        }

        if (markedSquares[r + "," + c]) {
          sq.classList.add("marked-sq");
        }

        if (piece && piece.type === "K") {
          if ((piece.color === E.WHITE && whiteInCheck) || (piece.color === E.BLACK && blackInCheck)) {
            sq.classList.add("in-check");
          }
        }

        if (
          state.mutation === "BOUNTY" &&
          !state.bountyClaimed &&
          piece &&
          piece.type === state.bountyTarget &&
          (state.phase === "play" || state.phase === "over")
        ) {
          sq.classList.add("bounty-piece");
        }

        var matchedMove = legalMovesForSelected.find(function (m) {
          return m.toR === r && m.toC === c;
        });
        var isLegalDeployTarget = legalDeploysForSelected.some(function (d) {
          return d.toR === r && d.toC === c;
        });

        if (matchedMove) {
          if (matchedMove.merge || matchedMove.swap) {
            sq.classList.add("legal-special");
            if (matchedMove.merge) {
              var mBadge = document.createElement("span");
              mBadge.className = "merge-badge";
              mBadge.textContent = "+";
              sq.appendChild(mBadge);
            }
          } else {
            sq.classList.add(piece ? "legal-capture" : "legal-target");
          }
        } else if (isLegalDeployTarget) {
          sq.classList.add("legal-target");
        }

        if (showThreats && (state.phase === "play" || state.phase === "over") && !setupColor) {
          if (E.isSquareAttacked(activeBoard, r, c, threatEnemyColor, state.mutation)) {
            var tEnemy = document.createElement("span");
            tEnemy.className = "threat-dot-enemy";
            sq.appendChild(tEnemy);
          }
          if (E.isSquareAttacked(activeBoard, r, c, threatViewerColor, state.mutation)) {
            var tAlly = document.createElement("span");
            tAlly.className = "threat-dot-ally";
            sq.appendChild(tAlly);
          }
        }

        if (piece) {
          var wrap = document.createElement("div");
          wrap.className = "piece-wrap";
          if (pendingAnim && pendingAnim.toR === r && pendingAnim.toC === c) {
            if (pendingAnim.kind === "slide") {
              var sqPx = boardEl.clientWidth ? boardEl.clientWidth / E.COLS : 76;
              var sign = boardFlipped ? -1 : 1;
              wrap.style.setProperty("--dx", String((pendingAnim.fromC - pendingAnim.toC) * sqPx * sign) + "px");
              wrap.style.setProperty("--dy", String((pendingAnim.fromR - pendingAnim.toR) * sqPx * sign) + "px");
              wrap.classList.add("anim-slide");
            } else {
              wrap.classList.add("anim-pop");
            }
          }
          if (pendingAnim && pendingAnim.pulse && pendingAnim.toR === r && pendingAnim.toC === c) {
            sq.classList.add("rec-pulse");
          }
          wrap.innerHTML = createPieceSvg(piece.type, piece.color);

          var isDraggable =
            replayIndex === null &&
            canInteractBoard() &&
            ((state.phase !== "setup" && setupColor && E.isSetupRow(setupColor, r)) ||
              (state.phase === "play" && piece.color === state.turn));

          if (isDraggable) {
            (function (row, col, isSetup, pType, pColor) {
              attachPointerDrag(
                wrap,
                function () {
                  return isSetup
                    ? { kind: "setupBoard", r: row, c: col }
                    : { kind: "board", r: row, c: col };
                },
                function () {
                  return createPieceSvg(pType, pColor);
                }
              );
            })(r, c, Boolean(setupColor), piece.type, piece.color);
          }
          sq.appendChild(wrap);
        }

        if (vr === E.ROWS - 1) {
          var fSpan = document.createElement("span");
          fSpan.className = "coord-file mono";
          fSpan.textContent = E.FILES[c];
          sq.appendChild(fSpan);
        }
        if (vc === 0) {
          var rSpan = document.createElement("span");
          rSpan.className = "coord-rank mono";
          rSpan.textContent = String(E.ROWS - r);
          sq.appendChild(rSpan);
        }

        (function (row, col, cellEl) {
          cellEl.addEventListener("click", function () {
            if (Date.now() < suppressClickUntil) return;
            if (Object.keys(markedSquares).length > 0) {
              markedSquares = {};
            }
            onSquareClick(row, col);
          });
          cellEl.addEventListener("contextmenu", function (ev) {
            ev.preventDefault();
            var k = row + "," + col;
            if (markedSquares[k]) delete markedSquares[k];
            else markedSquares[k] = true;
            cellEl.classList.toggle("marked-sq", Boolean(markedSquares[k]));
          });
        })(r, c, sq);

        boardEl.appendChild(sq);
      }
    }
    pendingAnim = null;
  }

  function getPlayerLabel(color) {
    if (playMode === "vs_ai") {
      if (color === getAiColor()) return i18n.t("playerAiLabel");
      var hBase = color === E.WHITE ? i18n.t("playerWhiteLabel") : i18n.t("playerBlackLabel");
      return hBase + " (" + i18n.t("playerYouTag") + ")";
    }
    if (playMode === "online" && myOnlineColor) {
      var base = color === E.WHITE ? i18n.t("playerWhiteLabel") : i18n.t("playerBlackLabel");
      return color === myOnlineColor ? base + " (" + i18n.t("playerYouTag") + ")" : base;
    }
    return color === E.WHITE ? i18n.t("playerWhiteLabel") : i18n.t("playerBlackLabel");
  }

  function renderMaterialAndCaptured() {
    var bar = el("materialBar");
    var fill = el("materialFill");
    var boardFrame = el("boardFrame");

    var topColor = boardFlipped ? E.WHITE : E.BLACK;
    var bottomColor = boardFlipped ? E.BLACK : E.WHITE;

    el("topPlayerName").textContent = getPlayerLabel(topColor);
    el("bottomPlayerName").textContent = getPlayerLabel(bottomColor);

    var isPlay = state.phase === "play" && replayIndex === null;
    el("topStrip").classList.toggle("active-turn", isPlay && state.turn === topColor);
    el("bottomStrip").classList.toggle("active-turn", isPlay && state.turn === bottomColor);

    var inCheckNow = isPlay && E.isInCheck(state.board, state.turn, state.mutation);
    boardFrame.classList.toggle("in-check-frame", inCheckNow);

    // Closed reserve card pips for top player (and opponent)
    var topResEl = el("topReserveSlots");
    topResEl.innerHTML = "";
    if (state.phase === "play" || state.phase === "over") {
      var topResCount = state.reserves[topColor].length;
      for (var i = 0; i < topResCount; i++) {
        topResEl.innerHTML += '<span class="closed-card-pip">?</span>';
      }
    }

    var topCapEl = el("topCaptured");
    var botCapEl = el("bottomCaptured");
    topCapEl.innerHTML = "";
    botCapEl.innerHTML = "";

    if (state.phase === "play" || state.phase === "over") {
      bar.classList.remove("hidden");
      var bal = E.getMaterialBalance(state.board);
      var diffPerspective = boardFlipped ? -bal.diff : bal.diff;
      var pct = Math.max(15, Math.min(85, 50 + diffPerspective * 3.5));
      fill.style.height = String(pct) + "%";

      var topVictimColor = topColor === E.WHITE ? E.BLACK : E.WHITE;
      var botVictimColor = bottomColor === E.WHITE ? E.BLACK : E.WHITE;
      (state.captured ? state.captured[topColor] : []).forEach(function (t) {
        topCapEl.innerHTML += createPieceSvg(t, topVictimColor);
      });
      (state.captured ? state.captured[bottomColor] : []).forEach(function (t) {
        botCapEl.innerHTML += createPieceSvg(t, botVictimColor);
      });
    } else {
      fill.style.height = "50%";
    }
  }

  function renderCheckVector() {
    var svg = el("checkVectorSvg");
    if (state.phase !== "play" || replayIndex !== null || !E.isInCheck(state.board, state.turn, state.mutation)) {
      svg.classList.add("hidden");
      svg.innerHTML = "";
      return;
    }
    var king = E.findKing(state.board, state.turn);
    var checkers = E.getCheckers(state.board, state.turn, state.mutation);
    if (!king || checkers.length === 0) {
      svg.classList.add("hidden");
      svg.innerHTML = "";
      return;
    }

    var kvc = boardFlipped ? E.COLS - 1 - king.c : king.c;
    var kvr = boardFlipped ? E.ROWS - 1 - king.r : king.r;
    var kx = kvc * 100 + 50;
    var ky = kvr * 100 + 50;
    var parts = [];
    checkers.forEach(function (atk) {
      var avc = boardFlipped ? E.COLS - 1 - atk.c : atk.c;
      var avr = boardFlipped ? E.ROWS - 1 - atk.r : atk.r;
      var ax = avc * 100 + 50;
      var ay = avr * 100 + 50;
      parts.push(
        '<line x1="' + ax + '" y1="' + ay + '" x2="' + kx + '" y2="' + ky +
        '" stroke="#D94848" stroke-width="3.5" stroke-dasharray="10 6" opacity="0.85"/>' +
        '<circle cx="' + ax + '" cy="' + ay + '" r="6" fill="#D94848" opacity="0.9"/>'
      );
    });
    svg.innerHTML = parts.join("");
    svg.classList.remove("hidden");
  }

  function renderOnlinePanel() {
    var panel = el("onlinePanel");
    if (playMode !== "online") {
      panel.classList.add("hidden");
      return;
    }
    panel.classList.remove("hidden");
    el("onlineTitle").textContent = i18n.t("onlineTitle");
    el("onlineDesc").textContent = i18n.t("onlineDesc");
    el("p2pStatusTag").textContent = i18n.t(p2pStatusKey);
    el("hostMatchBtn").textContent = i18n.t("hostMatch");
    el("joinMatchBtn").textContent = i18n.t("joinMatch");
    el("roomCodeLabel").textContent = i18n.t("roomCodeLabel");
    el("roomLinkLabel").textContent = i18n.t("roomLinkLabel");
    el("copyRoomLinkBtn").textContent = i18n.t("copyRoomLink");
    el("joinRoomLabel").textContent = i18n.t("joinRoomLabel");
    el("joinRoomBtn").textContent = i18n.t("joinRoomBtn");
    el("manualFallbackLabel").textContent = i18n.t("manualFallbackLabel");
    el("manualHostBtn").textContent = i18n.t("createInviteBtn");
    el("inviteCodeLabel").textContent = i18n.t("inviteCodeLabel");
    el("pasteReplyLabel").textContent = i18n.t("pasteReplyLabel");
    el("connectReplyBtn").textContent = i18n.t("connectReplyBtn");
    el("pasteInviteLabel").textContent = i18n.t("pasteInviteLabel");
    el("acceptInviteBtn").textContent = i18n.t("acceptInviteBtn");
    el("replyCodeLabel").textContent = i18n.t("replyCodeLabel");
    el("copyInviteBtn").textContent = i18n.t("copyCode");
    el("copyReplyBtn").textContent = i18n.t("copyCode");

    if (p2p.isConnected()) {
      el("roomHostBox").classList.add("hidden");
      el("roomJoinBox").classList.add("hidden");
      el("manualFallbackBox").classList.add("hidden");
    } else {
      el("manualFallbackBox").classList.remove("hidden");
    }
  }

  function renderSidePanels() {
    el("introTitle").textContent = i18n.t("introTitle");
    el("introRule1").textContent = i18n.t("introRule1");
    el("introRule2").textContent = i18n.t("introRule2", { n: E.getMaxReserve(state ? state.mutation : null) });
    el("introRule3").textContent = i18n.t("introRule3");
    if (el("rulesGotItBtn")) el("rulesGotItBtn").textContent = i18n.t("introDismiss");

    el("statsTitle").textContent = i18n.t("statsTitle");
    el("statsResetBtn").textContent = i18n.t("statsReset");
    var st = loadStats();
    el("statsGrid").innerHTML =
      '<div class="stat-cell"><span class="kicker">' + i18n.t("statsPlayed") + '</span><span class="stat-val">' + String(st.played || 0) + "</span></div>" +
      '<div class="stat-cell"><span class="kicker">' + i18n.t("statsWins") + '</span><span class="stat-val">' + String(st.wins || 0) + "</span></div>" +
      '<div class="stat-cell"><span class="kicker">' + i18n.t("statsBestMate") + '</span><span class="stat-val">' + (st.bestMatePlies ? String(st.bestMatePlies) : "-") + "</span></div>" +
      '<div class="stat-cell"><span class="kicker">' + i18n.t("dailyStreakLabel") + '</span><span class="stat-val">' + String(st.dailyStreak || 0) + "</span></div>";

    el("badgesTitle").textContent = i18n.t("badgesTitle");
    var unlockedList = st.badges || [];
    var badgesEl = el("badgesGrid");
    badgesEl.innerHTML = "";
    BADGE_KEYS.forEach(function (b) {
      var chip = document.createElement("div");
      var isUnlocked = unlockedList.indexOf(b.id) !== -1;
      chip.className = "badge-chip" + (isUnlocked ? " unlocked" : "");
      chip.textContent = (isUnlocked ? "★ " : "○ ") + i18n.t(b.i18n);
      badgesEl.appendChild(chip);
    });

    renderOnlinePanel();

    var setupColor = getActiveSetupColor();
    var deckPanel = el("deckPanel");
    var deckTray = el("deckTray");
    var setupControls = el("setupControlsPanel");
    var reservePanel = el("reservePanel");
    var hintLine = el("hintLine");
    var errorLine = el("errorLine");

    el("deckLabel").textContent = i18n.t("setupTrayTitle");
    deckTray.innerHTML = "";

    if (state.phase === "setup" || setupColor || (playMode === "online" && state.phase === "setup_online")) {
      deckPanel.classList.remove("hidden");
      var activeSetup =
        state.phase === "setup"
          ? setupColor || (playMode === "online" ? myOnlineColor : E.WHITE)
          : setupColor || myOnlineColor;
      var canControlSetup = state.phase === "setup" ? Boolean(setupColor) : (!onlineWaiting && Boolean(activeSetup));
      setupControls.classList.toggle("hidden", !canControlSetup);
      reservePanel.classList.add("hidden");

      if (activeSetup) {
        var pool = state.unplaced[activeSetup];
        el("deckCount").textContent = String(pool.length) + "/" + String(state.deck.length);

        pool.forEach(function (type, idx) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "tray-piece" + (canControlSetup && selectedSetupIndex === idx ? " selected" : "");
          btn.innerHTML = createCardHtml(type, activeSetup);
          btn.title = i18n.t("piece" + type);
          btn.disabled = !canControlSetup;
          if (canControlSetup) {
            attachPointerDrag(
              btn,
              function () { return { kind: "setup", index: idx }; },
              function () { return createPieceSvg(type, activeSetup); }
            );
          }
          btn.addEventListener("click", function () {
            if (Date.now() < suppressClickUntil || !canControlSetup) return;
            selectedSetupIndex = selectedSetupIndex === idx ? null : idx;
            errorKey = null;
            render();
          });
          deckTray.appendChild(btn);
        });
      } else {
        el("deckCount").textContent = String(state.deck.length);
      }

      el("autoFillBtn").textContent = i18n.t("autoFillSetup");
      el("clearSetupBtn").textContent = i18n.t("clearSetup");
      el("clearSetupBtn").classList.toggle("hidden", state.phase === "setup");

      if (state.phase === "setup") {
        var maxRes = E.getMaxReserve(state.mutation);
        var canFinish = Boolean(setupColor && E.canFinishSetup(state, setupColor));
        var showReserveBtn = Boolean(setupColor && maxRes > 0 && state.unplaced[setupColor].length > 0);
        el("confirmSetupBtn").classList.toggle("hidden", !showReserveBtn);
        el("confirmSetupBtn").disabled = !canFinish;
        if (showReserveBtn) {
          el("confirmSetupBtn").textContent = canFinish
            ? i18n.t("finishSetupReserve", { n: state.unplaced[setupColor].length })
            : i18n.t("setupReserveLocked", { n: maxRes });
        }
        hintLine.textContent = !canControlSetup
          ? (playMode === "vs_ai" ? i18n.t("aiThinking") : i18n.t("waitingOpponentSetupTurn"))
          : selectedSetupIndex !== null
          ? i18n.t("clickSquareToPlace")
          : i18n.t("setupStepHint", { n: maxRes });
      } else {
        el("confirmSetupBtn").disabled = false;
        el("confirmSetupBtn").classList.remove("hidden");
        el("confirmSetupBtn").textContent =
          playMode === "online"
            ? i18n.t("confirmOnlineSetup")
            : playMode === "vs_ai"
            ? i18n.t("confirmAiSetup")
            : activeSetup === E.WHITE
            ? i18n.t("confirmWhiteSetup")
            : i18n.t("confirmBlackSetup");

        hintLine.textContent =
          onlineWaiting
            ? i18n.t("waitingOpponentSetup")
            : selectedSetupIndex !== null
            ? i18n.t("clickSquareToPlace")
            : i18n.t("setupHint");
      }
    } else {
      deckPanel.classList.add("hidden");
      setupControls.classList.add("hidden");
      reservePanel.classList.remove("hidden");

      var viewColor =
        playMode === "online" && myOnlineColor
          ? myOnlineColor
          : playMode === "vs_ai"
          ? E.WHITE
          : state.turn;
      var oppColor = viewColor === E.WHITE ? E.BLACK : E.WHITE;
      var myReserve = state.reserves[viewColor];
      var oppReserve = state.reserves[oppColor];

      el("reserveLabel").textContent = i18n.t("reserveLabel");
      el("reserveCount").textContent = String(myReserve.length);
      el("reserveHint").textContent = i18n.t("reserveHint");
      el("oppReserveLabel").textContent = i18n.t("opponentReserveLabel");
      el("oppReserveValue").textContent = i18n.t("hiddenCount", { n: oppReserve.length });

      var reserveTray = el("reserveTray");
      reserveTray.innerHTML = "";
      if (myReserve.length === 0) {
        var emptySpan = document.createElement("span");
        emptySpan.className = "muted-text";
        emptySpan.textContent = i18n.t("noReserve");
        reserveTray.appendChild(emptySpan);
      } else {
        myReserve.forEach(function (type, idx) {
          var rBtn = document.createElement("button");
          rBtn.type = "button";
          rBtn.className = "tray-piece" + (selectedReserveIndex === idx ? " selected" : "");
          rBtn.innerHTML = createCardHtml(type, viewColor);
          rBtn.title = i18n.t("piece" + type);
          if (canInteractBoard() && state.phase === "play") {
            attachPointerDrag(
              rBtn,
              function () { return { kind: "reserve", index: idx }; },
              function () { return createPieceSvg(type, viewColor); }
            );
          }
          rBtn.addEventListener("click", function () {
            if (Date.now() < suppressClickUntil || !canInteractBoard() || state.phase !== "play") return;
            selectedBoardSq = null;
            selectedReserveIndex = selectedReserveIndex === idx ? null : idx;
            render();
          });
          reserveTray.appendChild(rBtn);
        });
      }

      hintLine.textContent = state.revealCheckNote ? i18n.t("revealCheckNote") : "";
    }

    if (errorKey) {
      errorLine.textContent = i18n.t(errorKey, { n: E.getMaxReserve(state.mutation) });
      errorLine.classList.remove("hidden");
    } else {
      errorLine.classList.add("hidden");
    }

    renderLog();
  }

  function renderLog() {
    el("logLabel").textContent = i18n.t("moveHistory");
    el("moveCount").textContent = String(state.history.length);
    var canReplay = state.phase === "over" && state.history.length > 0;
    el("replayPrevBtn").classList.toggle("hidden", !canReplay);
    el("replayNextBtn").classList.toggle("hidden", !canReplay);
    el("replayLiveBtn").classList.toggle("hidden", !canReplay || replayIndex === null);
    el("replayLiveBtn").textContent = i18n.t("replayLive");

    var logEl = el("moveLog");
    logEl.innerHTML = "";
    state.history.forEach(function (entry, idx) {
      var li = document.createElement("li");
      if (replayIndex === idx) li.classList.add("active-replay");
      var prefix = entry.color === E.WHITE ? "W: " : "B: ";
      if (entry.kind === "deploy") {
        li.textContent =
          prefix +
          i18n.t("moveDeploy", {
            piece: i18n.t("piece" + entry.type),
            sq: entry.sq
          });
      } else if (entry.kind === "merge") {
        li.textContent =
          prefix +
          i18n.t("moveMerge", {
            from: entry.fromSq,
            to: entry.toSq,
            piece: i18n.t("piece" + entry.type)
          });
      } else if (entry.kind === "swap") {
        li.textContent =
          prefix +
          i18n.t("moveSwap", {
            from: entry.fromSq,
            to: entry.toSq
          });
      } else {
        li.textContent = prefix + entry.text;
      }
      if (state.phase === "over" && entry.snapshot) {
        li.addEventListener("click", function () {
          replayIndex = idx;
          render();
        });
      }
      logEl.appendChild(li);
    });
    if (replayIndex === null) logEl.scrollTop = logEl.scrollHeight;
  }

  function renderOverlays() {
    var privacyOverlay = el("privacyOverlay");
    if (playMode === "hotseat" && state.phase === "privacy") {
      el("privacyKicker").textContent = i18n.t("phasePrivacy");
      el("privacyTitle").textContent = i18n.t("privacyTitle");
      el("privacyDesc").textContent = i18n.t("privacyDesc");
      el("revealBlackBtn").textContent = i18n.t("revealBlackSetup");
      privacyOverlay.classList.remove("hidden");
    } else {
      privacyOverlay.classList.add("hidden");
    }

    var promoOverlay = el("promoOverlay");
    if (pendingChoice) {
      el("promoTitle").textContent =
        pendingChoice.mode === "merge" ? i18n.t("mergeTitle") : i18n.t("promoteTitle");
      var choicesEl = el("promoChoices");
      choicesEl.innerHTML = "";
      var options = pendingChoice.mode === "merge" ? ["R", "B", "N"] : ["Q", "R", "B", "N"];
      options.forEach(function (type) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "promo-btn";
        btn.innerHTML = createPieceSvg(type, state.turn);
        btn.addEventListener("click", function () {
          var move = pendingChoice.move;
          pendingChoice = null;
          commitMove(move, type);
        });
        choicesEl.appendChild(btn);
      });
      promoOverlay.classList.remove("hidden");
    } else {
      promoOverlay.classList.add("hidden");
    }

    var curtainOverlay = el("curtainOverlay");
    if (curtainActive) {
      el("curtainTitle").textContent = i18n.t("curtainTitle");
      el("curtainSubtitle").textContent = i18n.t("curtainSubtitle");
      curtainOverlay.classList.remove("hidden");
    } else {
      curtainOverlay.classList.add("hidden");
    }

    var overOverlay = el("gameOverOverlay");
    if (state.phase === "over" && replayIndex === null) {
      el("gameOverKicker").textContent = i18n.t("phaseOver");
      el("gameOverTitle").textContent = getOutcomeText();
      el("gameOverMeta").textContent =
        i18n.t("movesStat", { n: state.history.length }) + " · " + getMutationText().split("—")[0].trim();

      var capPts = 0;
      var humanCol = playMode === "online" && myOnlineColor ? myOnlineColor : (playMode === "vs_ai" ? humanAiColor : E.WHITE);
      (state.captured && state.captured[humanCol] ? state.captured[humanCol] : []).forEach(function (t) {
        capPts += E.PIECE_VALUES[t] || 0;
      });
      var sumEl = el("gameOverSummary");
      sumEl.textContent =
        i18n.t("summaryCaptured", { n: capPts }) + " · " + i18n.t("summaryMerges", { n: matchMerges });
      sumEl.classList.remove("hidden");

      el("rematchSameBtn").textContent = i18n.t("rematchSameDeck");
      el("rematchSwapBtn").textContent = i18n.t("rematchSwapSides");
      el("rematchNewBtn").textContent = i18n.t("rematchNewDeck");
      overOverlay.classList.remove("hidden");
    } else {
      overOverlay.classList.add("hidden");
    }

    var revealOverlay = el("revealOverlay");
    if (introStage === "reveal") {
      el("revealTitle").textContent = i18n.t("packRevealTitle");
      el("revealContinueBtn").textContent = i18n.t("packRevealContinue");
      revealOverlay.classList.remove("hidden");
    } else {
      revealOverlay.classList.add("hidden");
    }

    var swapOverlay = el("swapOverlay");
    if (introStage === "swap") {
      var swapColor = getActiveSwapColor();
      el("swapTitle").textContent = i18n.t("swapTitle");
      el("swapSubtitle").textContent = i18n.t("swapSubtitle");
      el("swapYourDeckLabel").textContent = i18n.t("swapYourDeck");
      el("swapOffersLabel").textContent = i18n.t("swapOffersLabel");
      el("swapSkipBtn").textContent = i18n.t("swapSkipBtn");
      el("swapConfirmBtn").textContent = i18n.t("swapConfirmBtn");
      el("swapTimerBadge").textContent = i18n.t("swapTimeUnit", { n: Math.ceil(swapTimeLeft) });
      el("swapTimerFill").style.width = String((swapTimeLeft / 15) * 100) + "%";

      var deckTrayEl = el("swapDeckTray");
      deckTrayEl.innerHTML = "";
      (state.unplaced[swapColor] || []).forEach(function (type, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        var isKing = type === "K";
        btn.className = "tray-piece" + (isKing ? " locked-king" : "") + (swapSelDeckIdx === idx ? " selected" : "");
        btn.innerHTML = createCardHtml(type, swapColor);
        btn.disabled = isKing;
        if (!isKing) {
          btn.addEventListener("click", function () {
            swapSelDeckIdx = swapSelDeckIdx === idx ? null : idx;
            renderOverlays();
          });
        }
        deckTrayEl.appendChild(btn);
      });

      var offersTrayEl = el("swapOffersTray");
      offersTrayEl.innerHTML = "";
      (state.swapOffers[swapColor] || []).forEach(function (type, idx) {
        var oBtn = document.createElement("button");
        oBtn.type = "button";
        oBtn.className = "tray-piece" + (swapSelOfferIdx === idx ? " selected" : "");
        oBtn.innerHTML = createCardHtml(type, swapColor);
        oBtn.addEventListener("click", function () {
          swapSelOfferIdx = swapSelOfferIdx === idx ? null : idx;
          renderOverlays();
        });
        offersTrayEl.appendChild(oBtn);
      });

      el("swapConfirmBtn").disabled = swapSelDeckIdx === null || swapSelOfferIdx === null;
      swapOverlay.classList.remove("hidden");
    } else {
      swapOverlay.classList.add("hidden");
    }
  }

  function render() {
    renderTopbar();
    renderStatusBar();
    renderBoard();
    renderMaterialAndCaptured();
    renderCheckVector();
    renderSidePanels();
    renderOverlays();
  }

  function commitMove(move, promoType) {
    var mover = state.turn;
    var hadTarget = Boolean(state.board[move.toR][move.toC]);
    var isMergeOrSwap = Boolean(move.merge || move.swap);
    if (!E.executeBoardMove(state, move, promoType)) return false;
    applyClockIncrement(mover);
    markedSquares = {};
    lastMoveSquares = move;
    pendingAnim = {
      kind: isMergeOrSwap ? "pop" : "slide",
      pulse: hadTarget || Boolean(move.merge),
      fromR: move.fromR,
      fromC: move.fromC,
      toR: move.toR,
      toC: move.toC
    };
    if (playMode === "online") {
      p2p.send({ type: "move", move: move, promo: promoType || null, clocks: { w: clocks.w, b: clocks.b } });
    }
    if (move.merge) recordMergeStat();
    var inCheckNow = E.isInCheck(state.board, state.turn, state.mutation);
    if (inCheckNow) triggerBoardShake();
    var sfxKind =
      state.endReason === "checkmate" || state.endReason === "king_hill"
        ? "mate"
        : inCheckNow
        ? "check"
        : move.merge
        ? "merge"
        : hadTarget
        ? "capture"
        : "move";
    playSfx(sfxKind);
    markDailyClearedIfWon();
    recordMatchEndStatsIfNeeded();
    clearSelection();
    render();
    if (state.phase === "play") startClockLoop();
    scheduleAiTurn();
    checkContextualTips();
    return true;
  }

  function commitDeploy(reserveIndex, r, c) {
    var mover = state.turn;
    if (!E.executeDeploy(state, reserveIndex, r, c)) return false;
    applyClockIncrement(mover);
    markedSquares = {};
    lastMoveSquares = { fromR: r, fromC: c, toR: r, toC: c };
    pendingAnim = { kind: "pop", pulse: false, fromR: r, fromC: c, toR: r, toC: c };
    if (playMode === "online") {
      p2p.send({ type: "deploy", reserveIndex: reserveIndex, toR: r, toC: c, clocks: { w: clocks.w, b: clocks.b } });
    }
    var inCheckNow = E.isInCheck(state.board, state.turn, state.mutation);
    if (inCheckNow) {
      triggerBoardShake();
      var myHumColor = playMode === "online" && myOnlineColor ? myOnlineColor : E.WHITE;
      if (mover === myHumColor || playMode === "hotseat") {
        unlockBadge("reserve_ambush");
      }
    }
    var sfxKind =
      state.endReason === "checkmate" || state.endReason === "king_hill"
        ? "mate"
        : inCheckNow
        ? "check"
        : "move";
    playSfx(sfxKind);
    markDailyClearedIfWon();
    recordMatchEndStatsIfNeeded();
    clearSelection();
    render();
    if (state.phase === "play") startClockLoop();
    scheduleAiTurn();
    checkContextualTips();
    return true;
  }

  function tryBoardAction(fromR, fromC, toR, toC) {
    var matched = E.getLegalBoardMoves(state.board, state.turn, state).find(function (m) {
      return m.fromR === fromR && m.fromC === fromC && m.toR === toR && m.toC === toC;
    });
    if (!matched) return false;

    if (matched.merge) {
      pendingChoice = { mode: "merge", move: matched };
      render();
      return true;
    }

    var moving = state.board[fromR][fromC];
    if (moving && moving.type === "P" && (toR === 0 || toR === E.ROWS - 1)) {
      pendingChoice = { mode: "promo", move: matched };
      render();
      return true;
    }

    return commitMove(matched);
  }

  function performSetupPlace(color, index, r, c) {
    if (index === null || index < 0 || index >= state.unplaced[color].length) return false;
    var pieceType = state.unplaced[color][index];
    var res = E.placeSetupStep(state, color, index, r, c);
    if (!res.ok) return false;

    playSfx("move");
    selectedSetupIndex = 0;
    errorKey = null;
    if (playMode === "online") {
      p2p.send({
        type: "setup_place",
        color: color,
        pieceType: pieceType,
        r: r,
        c: c,
        swap: state.swaps ? state.swaps[color] : null
      });
    }
    if (res.finalized) {
      resetClocks();
      clearSelection();
      triggerCurtainReveal();
    } else {
      render();
      scheduleAiSetupStep();
    }
    return true;
  }

  function performSetupFinish(color) {
    var res = E.finishSetupTurn(state, color);
    if (!res.ok) {
      errorKey = res.error || null;
      render();
      return false;
    }
    playSfx("move");
    clearSelection();
    if (playMode === "online") {
      p2p.send({ type: "setup_finish", color: color });
    }
    if (res.finalized) {
      resetClocks();
      triggerCurtainReveal();
    } else {
      render();
      scheduleAiSetupStep();
    }
    return true;
  }

  function onSquareDrop(r, c) {
    var payload = dragPayload;
    dragPayload = null;
    if (!payload || !canInteractBoard()) return;

    var setupColor = getActiveSetupColor();
    if (setupColor) {
      if (!E.isSetupRow(setupColor, r)) return;
      if (state.phase === "setup") {
        if (payload.kind === "setup" && !state.setupBoards[setupColor][r][c]) {
          performSetupPlace(setupColor, payload.index, r, c);
        }
        return;
      }
      if (payload.kind === "setup" && !state.setupBoards[setupColor][r][c]) {
        if (E.placeSetupPiece(state, setupColor, payload.index, r, c)) {
          playSfx("move");
          selectedSetupIndex = state.unplaced[setupColor].length > 0 ? 0 : null;
          render();
        }
      } else if (payload.kind === "setupBoard") {
        if (payload.r === r && payload.c === c) return;
        if (!state.setupBoards[setupColor][r][c]) {
          var moved = state.setupBoards[setupColor][payload.r][payload.c];
          if (moved) {
            state.setupBoards[setupColor][payload.r][payload.c] = null;
            state.setupBoards[setupColor][r][c] = moved;
            playSfx("move");
            render();
          }
        } else if (E.swapSetupPieces(state, setupColor, payload.r, payload.c, r, c)) {
          playSfx("move");
          render();
        }
      }
      return;
    }

    if (state.phase !== "play" || pendingChoice) return;
    if (payload.kind === "reserve") {
      commitDeploy(payload.index, r, c);
    } else if (payload.kind === "board") {
      tryBoardAction(payload.r, payload.c, r, c);
    }
  }

  function onSquareClick(r, c) {
    if (!canInteractBoard()) return;

    var setupColor = getActiveSetupColor();
    if (setupColor) {
      if (!E.isSetupRow(setupColor, r)) return;
      if (state.phase === "setup") {
        if (!state.setupBoards[setupColor][r][c] && selectedSetupIndex !== null) {
          performSetupPlace(setupColor, selectedSetupIndex, r, c);
        }
        return;
      }
      var existing = state.setupBoards[setupColor][r][c];
      if (existing) {
        E.removeSetupPiece(state, setupColor, r, c);
        playSfx("move");
        errorKey = null;
        render();
        return;
      }
      if (selectedSetupIndex !== null) {
        E.placeSetupPiece(state, setupColor, selectedSetupIndex, r, c);
        playSfx("move");
        if (selectedSetupIndex >= state.unplaced[setupColor].length) {
          selectedSetupIndex = state.unplaced[setupColor].length > 0 ? 0 : null;
        }
        errorKey = null;
        render();
      }
      return;
    }

    if (state.phase !== "play" || pendingChoice) return;

    if (selectedReserveIndex !== null) {
      if (commitDeploy(selectedReserveIndex, r, c)) return;
    }

    if (selectedBoardSq) {
      if (selectedBoardSq.r === r && selectedBoardSq.c === c) {
        selectedBoardSq = null;
        render();
        return;
      }

      if (tryBoardAction(selectedBoardSq.r, selectedBoardSq.c, r, c)) {
        return;
      }
    }

    var clicked = state.board[r][c];
    if (clicked && clicked.color === state.turn) {
      selectedReserveIndex = null;
      selectedBoardSq = { r: r, c: c };
      render();
    } else {
      selectedBoardSq = null;
      render();
    }
  }

  // Navigation & Game Launchers
  function launchLocalMatch(mode, dailyFlag) {
    cancelAiTurn();
    cancelIntroTimers();
    stopClockLoop();
    playMode = mode;
    humanAiColor = E.WHITE;
    isDailyMatch = Boolean(dailyFlag);
    replayIndex = null;
    statsRecordedForMatch = false;
    matchMerges = 0;
    markedSquares = {};
    resetClocks();
    p2p.cleanup();
    p2pStatusKey = "p2pIdle";
    myOnlineColor = null;
    onlineWaiting = false;
    boardFlipped = false;
    state = dailyFlag ? E.createMatch(E.getDailySeed()) : E.createMatch();
    lastMoveSquares = null;
    pendingChoice = null;
    pendingAnim = null;
    clearSelection();
    selectedSetupIndex = 0;
    currentScreen = "game";
    activeModal = null;
    startPackReveal();
  }

  el("aiApprenticeBtn").addEventListener("click", function () {
    aiTier = "apprentice";
    render();
  });

  el("aiTacticianBtn").addEventListener("click", function () {
    aiTier = "tactician";
    render();
  });

  el("aiGrandmasterBtn").addEventListener("click", function () {
    aiTier = "grandmaster";
    render();
  });

  el("clockOffBtn").addEventListener("click", function () {
    timeControl = "off";
    render();
  });

  el("clock3p2Btn").addEventListener("click", function () {
    timeControl = "3+2";
    render();
  });

  el("clock5Btn").addEventListener("click", function () {
    timeControl = "5+0";
    render();
  });

  el("menuPlayAiBtn").addEventListener("click", function () {
    launchLocalMatch("vs_ai", false);
  });

  el("menuDailyBtn").addEventListener("click", function () {
    launchLocalMatch("vs_ai", true);
  });

  el("menuHotseatBtn").addEventListener("click", function () {
    launchLocalMatch("hotseat", false);
  });

  el("menuOnlineBtn").addEventListener("click", function () {
    cancelAiTurn();
    cancelIntroTimers();
    introStage = null;
    playMode = "online";
    isDailyMatch = false;
    state = E.createMatch();
    lastMoveSquares = null;
    pendingChoice = null;
    pendingAnim = null;
    clearSelection();
    currentScreen = "lobby";
    activeModal = null;
    render();
  });

  el("menuRulesBtn").addEventListener("click", function () {
    activeModal = "rules";
    render();
  });

  el("menuStatsBtn").addEventListener("click", function () {
    activeModal = "stats";
    render();
  });

  el("menuSettingsBtn").addEventListener("click", function () {
    activeModal = "settings";
    render();
  });

  el("lobbyBackBtn").addEventListener("click", function () {
    cancelAiTurn();
    cancelIntroTimers();
    stopClockLoop();
    p2p.cleanup();
    p2pStatusKey = "p2pIdle";
    myOnlineColor = null;
    onlineWaiting = false;
    currentScreen = "menu";
    activeModal = null;
    render();
  });

  el("gameMenuBtn").addEventListener("click", function () {
    cancelAiTurn();
    cancelIntroTimers();
    stopClockLoop();
    introStage = null;
    if (playMode === "online") {
      p2p.cleanup();
      p2pStatusKey = "p2pIdle";
      myOnlineColor = null;
      onlineWaiting = false;
    }
    currentScreen = "menu";
    activeModal = null;
    render();
  });

  el("gameLogBtn").addEventListener("click", function () {
    activeModal = "log";
    render();
  });

  el("gameHelpBtn").addEventListener("click", function () {
    activeModal = "rules";
    render();
  });

  el("gameSettingsBtn").addEventListener("click", function () {
    activeModal = "settings";
    render();
  });

  function wireModalClose(btnId, backdropId) {
    el(btnId).addEventListener("click", function () {
      activeModal = null;
      render();
    });
    el(backdropId).addEventListener("click", function (ev) {
      if (ev.target === el(backdropId)) {
        activeModal = null;
        render();
      }
    });
  }

  wireModalClose("settingsCloseBtn", "settingsModal");
  wireModalClose("rulesCloseBtn", "rulesModal");
  el("rulesGotItBtn").addEventListener("click", function () {
    activeModal = null;
    render();
  });
  wireModalClose("statsCloseBtn", "statsModal");
  wireModalClose("logCloseBtn", "logModal");

  function startJoinRoom(code) {
    var clean = String(code || "").trim().toUpperCase();
    if (!clean) return;
    el("roomJoinBox").classList.remove("hidden");
    el("roomHostBox").classList.add("hidden");
    el("roomCodeIn").value = clean;
    p2pStatusKey = "p2pJoiningRoom";
    errorKey = null;
    render();
    p2p.joinRoom(clean).catch(function () {
      errorKey = "p2pError";
      p2pStatusKey = "p2pIdle";
      render();
    });
  }

  el("hostMatchBtn").addEventListener("click", function () {
    el("roomHostBox").classList.remove("hidden");
    el("roomJoinBox").classList.add("hidden");
    el("roomCodeText").textContent = "...";
    el("roomLinkOut").value = "";
    p2pStatusKey = "p2pGathering";
    errorKey = null;
    render();
    p2p.hostRoom().then(function (roomCode) {
      var base = global.location.href.split("#")[0];
      el("roomCodeText").textContent = roomCode;
      el("roomLinkOut").value = base + "#room=" + encodeURIComponent(roomCode);
      p2pStatusKey = "p2pWaitingRoom";
      render();
    }).catch(function () {
      errorKey = "p2pError";
      p2pStatusKey = "p2pIdle";
      render();
    });
  });

  el("joinMatchBtn").addEventListener("click", function () {
    el("roomJoinBox").classList.remove("hidden");
    el("roomHostBox").classList.add("hidden");
    el("joinBox").classList.remove("hidden");
    el("hostBox").classList.add("hidden");
    el("guestReplyWrap").classList.add("hidden");
    render();
  });

  el("joinRoomBtn").addEventListener("click", function () {
    startJoinRoom(el("roomCodeIn").value);
  });

  el("manualHostBtn").addEventListener("click", function () {
    el("hostBox").classList.remove("hidden");
    el("joinBox").classList.add("hidden");
    el("hostInviteOut").value = "";
    p2pStatusKey = "p2pGathering";
    render();
    p2p.createHostInvite().then(function (token) {
      var base = global.location.href.split("#")[0];
      el("hostInviteOut").value = base + "#join=" + encodeURIComponent(token);
      p2pStatusKey = "p2pWaitingReply";
      render();
    }).catch(function () {
      errorKey = "p2pError";
      p2pStatusKey = "p2pIdle";
      render();
    });
  });

  el("acceptInviteBtn").addEventListener("click", function () {
    var token = el("guestInviteIn").value;
    p2pStatusKey = "p2pGathering";
    errorKey = null;
    render();
    p2p.acceptHostInvite(token).then(function (replyToken) {
      el("guestReplyOut").value = replyToken;
      el("guestReplyWrap").classList.remove("hidden");
      p2pStatusKey = "p2pWaitingReply";
      render();
    }).catch(function () {
      errorKey = "p2pError";
      p2pStatusKey = "p2pIdle";
      render();
    });
  });

  el("connectReplyBtn").addEventListener("click", function () {
    var reply = el("hostReplyIn").value;
    errorKey = null;
    p2p.applyGuestReply(reply).catch(function () {
      errorKey = "p2pError";
      render();
    });
  });

  function wireCopy(btnId, textareaId, labelKey) {
    el(btnId).addEventListener("click", function () {
      var ta = el(textareaId);
      ta.select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ta.value);
      } else {
        document.execCommand("copy");
      }
      el(btnId).textContent = i18n.t("copied");
      setTimeout(function () {
        el(btnId).textContent = i18n.t(labelKey || "copyCode");
      }, 1200);
    });
  }

  wireCopy("copyInviteBtn", "hostInviteOut", "copyCode");
  wireCopy("copyReplyBtn", "guestReplyOut", "copyCode");
  wireCopy("copyRoomLinkBtn", "roomLinkOut", "copyRoomLink");

  el("gameRestartBtn").addEventListener("click", function () {
    cancelAiTurn();
    cancelIntroTimers();
    stopClockLoop();
    isDailyMatch = false;
    replayIndex = null;
    statsRecordedForMatch = false;
    matchMerges = 0;
    markedSquares = {};
    resetClocks();
    if (playMode === "online" && p2p.isConnected()) {
      state = E.createMatch();
      state.phase = "setup_online";
      onlineReady = { w: false, b: false };
      onlineCommits = { w: null, b: null };
      pendingMyReveal = null;
      onlineWaiting = false;
      p2p.send({ type: "rematch", seed: state.seed, timeControl: timeControl });
    } else {
      state = E.createMatch();
    }
    pendingChoice = null;
    lastMoveSquares = null;
    pendingAnim = null;
    clearSelection();
    selectedSetupIndex = 0;
    if (playMode === "online" && !p2p.isConnected()) {
      introStage = null;
      currentScreen = "lobby";
      render();
    } else {
      startPackReveal();
    }
    triggerMutationFlash();
  });

  el("revealContinueBtn").addEventListener("click", function () {
    enterSecretSwap();
  });

  el("swapSkipBtn").addEventListener("click", function () {
    finishSecretSwap(false);
  });

  el("swapConfirmBtn").addEventListener("click", function () {
    finishSecretSwap(true);
  });

  el("soundBtn").addEventListener("click", function () {
    soundEnabled = !soundEnabled;
    render();
  });

  el("statsResetBtn").addEventListener("click", function () {
    saveStats({ played: 0, wins: 0, bestMatePlies: null, merges: 0, dailyStreak: 0, lastDailyDate: null, aiBeaten: {}, badges: [] });
    render();
  });

  el("flipBtn").addEventListener("click", function () {
    boardFlipped = !boardFlipped;
    render();
  });

  el("settingFlipBtn").addEventListener("click", function () {
    boardFlipped = !boardFlipped;
    render();
  });

  el("threatBtn").addEventListener("click", function () {
    showThreats = !showThreats;
    render();
  });

  el("settingThreatsBtn").addEventListener("click", function () {
    showThreats = !showThreats;
    render();
  });

  el("replayPrevBtn").addEventListener("click", function () {
    if (state.phase !== "over" || state.history.length === 0) return;
    if (replayIndex === null) replayIndex = state.history.length - 1;
    else if (replayIndex > 0) replayIndex--;
    render();
  });

  el("replayNextBtn").addEventListener("click", function () {
    if (state.phase !== "over" || replayIndex === null) return;
    if (replayIndex < state.history.length - 1) replayIndex++;
    else replayIndex = null;
    render();
  });

  el("replayLiveBtn").addEventListener("click", function () {
    replayIndex = null;
    render();
  });

  function startRematch(keepSameSeed, swapColors) {
    cancelAiTurn();
    cancelIntroTimers();
    stopClockLoop();
    replayIndex = null;
    statsRecordedForMatch = false;
    matchMerges = 0;
    markedSquares = {};
    resetClocks();
    if (!keepSameSeed) isDailyMatch = false;
    if (swapColors) {
      if (playMode === "online" && myOnlineColor) {
        myOnlineColor = myOnlineColor === E.WHITE ? E.BLACK : E.WHITE;
        boardFlipped = myOnlineColor === E.BLACK;
      } else if (playMode === "vs_ai") {
        humanAiColor = getAiColor();
        boardFlipped = humanAiColor === E.BLACK;
      } else if (playMode === "hotseat") {
        boardFlipped = !boardFlipped;
      }
    }
    var nextSeed = keepSameSeed ? state.seed : undefined;
    if (playMode === "online" && p2p.isConnected()) {
      state = E.createMatch(nextSeed);
      onlineReady = { w: false, b: false };
      onlineCommits = { w: null, b: null };
      pendingMyReveal = null;
      onlineWaiting = false;
      p2p.send({ type: "rematch", seed: state.seed, timeControl: timeControl, swapColors: Boolean(swapColors) });
    } else {
      state = E.createMatch(nextSeed);
    }
    pendingChoice = null;
    lastMoveSquares = null;
    pendingAnim = null;
    clearSelection();
    selectedSetupIndex = 0;
    startPackReveal();
    triggerMutationFlash();
  }

  el("rematchSameBtn").addEventListener("click", function () {
    startRematch(true, false);
  });

  el("rematchSwapBtn").addEventListener("click", function () {
    startRematch(true, true);
  });

  el("rematchNewBtn").addEventListener("click", function () {
    startRematch(false, false);
  });

  el("langBtn").addEventListener("click", function () {
    i18n.setLang(i18n.getLang() === "tr" ? "en" : "tr");
    render();
  });

  el("autoFillBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color) return;
    if (state.phase === "setup") {
      var step = AI.chooseSetupStep(state, color, "tactician");
      if (step && step.kind === "place") {
        performSetupPlace(color, step.unplacedIndex, step.r, step.c);
      } else if (step && step.kind === "finish") {
        performSetupFinish(color);
      }
      return;
    }
    E.autoFillSetup(state, color, 1);
    selectedSetupIndex = state.unplaced[color].length > 0 ? 0 : null;
    errorKey = null;
    playSfx("move");
    render();
  });

  el("clearSetupBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color || state.phase === "setup") return;
    E.clearSetup(state, color);
    selectedSetupIndex = 0;
    errorKey = null;
    render();
  });

  el("confirmSetupBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color) return;

    if (state.phase === "setup") {
      performSetupFinish(color);
      return;
    }

    if (playMode === "online") {
      var check = E.validateSetup(state, color);
      if (!check.ok) {
        errorKey = check.error;
        render();
        return;
      }
      var placements = [];
      for (var r = 0; r < E.ROWS; r++) {
        for (var c = 0; c < E.COLS; c++) {
          if (state.setupBoards[color][r][c]) {
            placements.push({ r: r, c: c, type: state.setupBoards[color][r][c].type });
          }
        }
      }
      state.reserves[color] = state.unplaced[color].slice();
      state.unplaced[color] = [];
      onlineReady[color] = true;
      onlineWaiting = true;

      var salt = global.NeoChessP2P.generateSalt();
      var mySwap = state.swaps ? state.swaps[color] : null;
      var hash = global.NeoChessP2P.hashSetupCommitment(
        color,
        placements,
        state.reserves[color],
        salt,
        mySwap
      );
      onlineCommits[color] = hash;
      pendingMyReveal = {
        color: color,
        placements: placements,
        reserve: state.reserves[color].slice(),
        swap: mySwap,
        salt: salt
      };

      p2p.send({
        type: "setup_commit",
        color: color,
        hash: hash
      });
      trySendMyReveal();
      clearSelection();
      if (onlineReady.w && onlineReady.b) {
        finalizeOnlineReveal();
      } else {
        render();
      }
      return;
    }

    if (playMode === "vs_ai" && color === E.WHITE) {
      var aiCheck = E.validateSetup(state, color);
      if (!aiCheck.ok) {
        errorKey = aiCheck.error;
        render();
        return;
      }
      E.confirmSetup(state, E.WHITE);
      AI.chooseSecretSwap(state, E.BLACK, aiTier);
      AI.setupBlindArmy(state, E.BLACK);
      E.confirmSetup(state, E.BLACK);
      resetClocks();
      clearSelection();
      triggerCurtainReveal();
      return;
    }

    var res = E.confirmSetup(state, color);
    if (!res.ok) {
      errorKey = res.error;
      render();
      return;
    }
    clearSelection();
    if (state.phase === "play") {
      resetClocks();
      triggerCurtainReveal();
    } else {
      render();
    }
  });

  el("revealBlackBtn").addEventListener("click", function () {
    if (state.phase === "privacy") {
      state.phase = "setup_b";
      selectedSetupIndex = 0;
      enterSecretSwap();
    }
  });

  // Register Service Worker for offline PWA support on HTTP/HTTPS
  if (
    "serviceWorker" in navigator &&
    (global.location.protocol === "https:" || global.location.protocol === "http:")
  ) {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }

  // Auto-join if opened with #room=<code> or #join=<token>
  (function checkInviteHash() {
    var hash = global.location.hash || "";
    if (hash.indexOf("#room=") === 0) {
      var roomCode = decodeURIComponent(hash.slice(6).split("&")[0]);
      try {
        global.history.replaceState(null, "", global.location.href.split("#")[0]);
      } catch (e) {}
      playMode = "online";
      currentScreen = "lobby";
      startJoinRoom(roomCode);
      return;
    }
    if (hash.indexOf("#join=") === 0) {
      var token = decodeURIComponent(hash.slice(6).split("&")[0]);
      try {
        global.history.replaceState(null, "", global.location.href.split("#")[0]);
      } catch (e) {}
      playMode = "online";
      currentScreen = "lobby";
      el("manualFallbackBox").open = true;
      el("joinBox").classList.remove("hidden");
      el("hostBox").classList.add("hidden");
      el("guestInviteIn").value = token;
      p2pStatusKey = "p2pGathering";
      render();
      p2p.acceptHostInvite(token).then(function (replyToken) {
        el("guestReplyOut").value = replyToken;
        el("guestReplyWrap").classList.remove("hidden");
        p2pStatusKey = "p2pWaitingReply";
        render();
      }).catch(function () {
        errorKey = "p2pError";
        p2pStatusKey = "p2pIdle";
        render();
      });
      return;
    }
    currentScreen = "menu";
    render();
  })();
})(window);
