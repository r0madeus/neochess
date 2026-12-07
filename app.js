/*
 * NeoChess - UI Controller (Monokrom + REC, Hotseat Blind-Setup PvP)
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var E = global.NeoChessEngine;
  var i18n = global.NeoChessI18n.createI18n("tr");

  var state = E.createMatch();
  var selectedSetupIndex = null;
  var selectedBoardSq = null; // { r, c }
  var selectedReserveIndex = null;
  var pendingPromotion = null; // { move }
  var errorKey = null;

  var PIECE_PATHS = {
    K: '<path d="M12 3v4M10 5h4M7 18h10l1-6-3.5-2.5L12 11l-2.5-1.5L6 12l1 6zM6 20h12"/>',
    Q: '<path d="M5 17h14l1-9-4 3-4-6-4 6-4-3 1 9zM6 20h12"/><circle cx="4" cy="7" r="1"/><circle cx="12" cy="4" r="1"/><circle cx="20" cy="7" r="1"/>',
    R: '<path d="M7 18h10l-1-8V7h2V4h-3v2h-2V4h-2v2H9V4H6v3h2v3l-1 8zM6 20h12"/>',
    B: '<path d="M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 17h6l1-4c0-3-2-5-4-5s-4 2-4 5l1 4zM10.5 11.5l3 3M6 20h12"/>',
    N: '<path d="M7 18h10v-2c0-3-2-5-4-7l2-2-2-3-4 2-3 4 2 2 2-1c0 2-3 4-3 7zM6 20h12"/>',
    P: '<circle cx="12" cy="7" r="3"/><path d="M9 18h6l-1.5-7h-3L9 18zM7 20h10"/>'
  };

  function createPieceSvg(type, color) {
    var fill = color === E.WHITE ? "#FAFAFA" : "#18181D";
    var stroke = color === E.WHITE ? "#09090B" : "#D4D4D8";
    return (
      '<svg class="piece-svg" viewBox="0 0 24 24" fill="' +
      fill +
      '" stroke="' +
      stroke +
      '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      PIECE_PATHS[type] +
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
    if (state.phase === "setup_w") return E.WHITE;
    if (state.phase === "setup_b") return E.BLACK;
    return null;
  }

  function renderTopbar() {
    el("appTitle").textContent = i18n.t("appTitle");
    el("appSubtitle").textContent = i18n.t("appSubtitle");
    el("seedLabel").textContent = i18n.t("seedLabel");
    el("seedValue").textContent = String(state.seed);
    el("langBtn").textContent = i18n.t("langToggle");
    el("newMatchBtn").textContent = i18n.t("newMatch");
  }

  function renderStatusBar() {
    var phaseEl = el("phaseLabel");
    var turnEl = el("turnLabel");
    var checkBadge = el("checkBadge");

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
      turnEl.textContent = state.turn === E.WHITE ? i18n.t("turnWhite") : i18n.t("turnBlack");
      if (E.isInCheck(state.board, state.turn)) {
        checkBadge.textContent = i18n.t("checkBanner");
        checkBadge.classList.remove("hidden");
      } else {
        checkBadge.classList.add("hidden");
      }
    } else {
      phaseEl.textContent = i18n.t("phaseOver");
      if (state.endReason === "checkmate") {
        turnEl.textContent = state.winner === E.WHITE ? i18n.t("checkmateWhite") : i18n.t("checkmateBlack");
      } else if (state.endReason === "stalemate") {
        turnEl.textContent = i18n.t("stalemate");
      } else {
        turnEl.textContent = i18n.t("insufficient");
      }
      checkBadge.classList.add("hidden");
    }
  }

  function renderBoard() {
    var boardEl = el("board");
    boardEl.innerHTML = "";
    var setupColor = getActiveSetupColor();

    var legalMovesForSelected = [];
    var legalDeploysForSelected = [];
    if (state.phase === "play") {
      if (selectedBoardSq) {
        legalMovesForSelected = E.getLegalBoardMoves(state.board, state.turn).filter(function (m) {
          return m.fromR === selectedBoardSq.r && m.fromC === selectedBoardSq.c;
        });
      } else if (selectedReserveIndex !== null) {
        legalDeploysForSelected = E.getLegalDeploys(
          state.board,
          state.turn,
          state.reserves[state.turn]
        ).filter(function (d) {
          return d.reserveIndex === selectedReserveIndex;
        });
      }
    }

    var whiteInCheck = state.phase === "play" && E.isInCheck(state.board, E.WHITE);
    var blackInCheck = state.phase === "play" && E.isInCheck(state.board, E.BLACK);

    for (var r = 0; r < E.ROWS; r++) {
      for (var c = 0; c < E.COLS; c++) {
        var sq = document.createElement("div");
        var isLight = (r + c) % 2 === 0;
        sq.className = "square " + (isLight ? "light" : "dark");
        sq.setAttribute("role", "gridcell");

        if (setupColor && E.isSetupRow(setupColor, r)) {
          sq.classList.add("setup-zone");
        }

        var piece = null;
        if (setupColor) {
          piece = state.setupBoards[setupColor][r][c];
        } else if (state.phase === "play" || state.phase === "over") {
          piece = state.board[r][c];
        }

        if (selectedBoardSq && selectedBoardSq.r === r && selectedBoardSq.c === c) {
          sq.classList.add("selected");
        }

        if (piece && piece.type === "K") {
          if ((piece.color === E.WHITE && whiteInCheck) || (piece.color === E.BLACK && blackInCheck)) {
            sq.classList.add("in-check");
          }
        }

        var isLegalMoveTarget = legalMovesForSelected.some(function (m) {
          return m.toR === r && m.toC === c;
        });
        var isLegalDeployTarget = legalDeploysForSelected.some(function (d) {
          return d.toR === r && d.toC === c;
        });

        if (isLegalMoveTarget || isLegalDeployTarget) {
          sq.classList.add(piece ? "legal-capture" : "legal-target");
        }

        if (piece) {
          sq.innerHTML += createPieceSvg(piece.type, piece.color);
        }

        if (r === E.ROWS - 1) {
          var fSpan = document.createElement("span");
          fSpan.className = "coord-file mono";
          fSpan.textContent = E.FILES[c];
          sq.appendChild(fSpan);
        }
        if (c === 0) {
          var rSpan = document.createElement("span");
          rSpan.className = "coord-rank mono";
          rSpan.textContent = String(E.ROWS - r);
          sq.appendChild(rSpan);
        }

        (function (row, col) {
          sq.addEventListener("click", function () {
            onSquareClick(row, col);
          });
        })(r, c);

        boardEl.appendChild(sq);
      }
    }
  }

  function renderSidePanels() {
    var setupColor = getActiveSetupColor();
    var deckTray = el("deckTray");
    var setupControls = el("setupControlsPanel");
    var reservePanel = el("reservePanel");
    var hintLine = el("hintLine");
    var errorLine = el("errorLine");

    el("deckLabel").textContent = i18n.t("deckLabel");
    el("deckCount").textContent = String(state.deck.length);
    deckTray.innerHTML = "";

    if (setupColor) {
      setupControls.classList.remove("hidden");
      reservePanel.classList.add("hidden");

      var pool = state.unplaced[setupColor];
      el("deckCount").textContent = String(pool.length) + "/" + String(state.deck.length);

      pool.forEach(function (type, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tray-piece" + (selectedSetupIndex === idx ? " selected" : "");
        btn.innerHTML = createPieceSvg(type, setupColor);
        btn.title = i18n.t("piece" + type);
        btn.addEventListener("click", function () {
          selectedSetupIndex = selectedSetupIndex === idx ? null : idx;
          errorKey = null;
          render();
        });
        deckTray.appendChild(btn);
      });

      el("autoFillBtn").textContent = i18n.t("autoFillSetup");
      el("clearSetupBtn").textContent = i18n.t("clearSetup");
      el("confirmSetupBtn").textContent =
        setupColor === E.WHITE ? i18n.t("confirmWhiteSetup") : i18n.t("confirmBlackSetup");

      hintLine.textContent =
        selectedSetupIndex !== null ? i18n.t("clickSquareToPlace") : i18n.t("setupHint");
    } else {
      setupControls.classList.add("hidden");
      reservePanel.classList.remove("hidden");

      state.deck.forEach(function (type) {
        var chip = document.createElement("div");
        chip.className = "tray-piece";
        chip.innerHTML = createPieceSvg(type, E.WHITE);
        chip.title = i18n.t("piece" + type);
        deckTray.appendChild(chip);
      });

      var activeColor = state.turn;
      var oppColor = activeColor === E.WHITE ? E.BLACK : E.WHITE;
      var myReserve = state.reserves[activeColor];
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
          rBtn.innerHTML = createPieceSvg(type, activeColor);
          rBtn.title = i18n.t("piece" + type);
          rBtn.addEventListener("click", function () {
            if (state.phase !== "play") return;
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
      errorLine.textContent = i18n.t(errorKey);
      errorLine.classList.remove("hidden");
    } else {
      errorLine.classList.add("hidden");
    }

    renderLog();
  }

  function renderLog() {
    el("logLabel").textContent = i18n.t("moveHistory");
    el("moveCount").textContent = String(state.history.length);
    var logEl = el("moveLog");
    logEl.innerHTML = "";
    state.history.forEach(function (entry) {
      var li = document.createElement("li");
      var prefix = entry.color === E.WHITE ? "W: " : "B: ";
      if (entry.kind === "deploy") {
        li.textContent =
          prefix +
          i18n.t("moveDeploy", {
            piece: i18n.t("piece" + entry.type),
            sq: entry.sq
          });
      } else {
        li.textContent = prefix + entry.text;
      }
      logEl.appendChild(li);
    });
    logEl.scrollTop = logEl.scrollHeight;
  }

  function renderOverlays() {
    var privacyOverlay = el("privacyOverlay");
    if (state.phase === "privacy") {
      el("privacyKicker").textContent = i18n.t("phasePrivacy");
      el("privacyTitle").textContent = i18n.t("privacyTitle");
      el("privacyDesc").textContent = i18n.t("privacyDesc");
      el("revealBlackBtn").textContent = i18n.t("revealBlackSetup");
      privacyOverlay.classList.remove("hidden");
    } else {
      privacyOverlay.classList.add("hidden");
    }

    var promoOverlay = el("promoOverlay");
    if (pendingPromotion) {
      el("promoTitle").textContent = i18n.t("promoteTitle");
      var choicesEl = el("promoChoices");
      choicesEl.innerHTML = "";
      ["Q", "R", "B", "N"].forEach(function (type) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "promo-btn";
        btn.innerHTML = createPieceSvg(type, state.turn);
        btn.addEventListener("click", function () {
          var move = pendingPromotion.move;
          pendingPromotion = null;
          E.executeBoardMove(state, move, type);
          clearSelection();
          render();
        });
        choicesEl.appendChild(btn);
      });
      promoOverlay.classList.remove("hidden");
    } else {
      promoOverlay.classList.add("hidden");
    }
  }

  function render() {
    renderTopbar();
    renderStatusBar();
    renderBoard();
    renderSidePanels();
    renderOverlays();
  }

  function onSquareClick(r, c) {
    var setupColor = getActiveSetupColor();
    if (setupColor) {
      if (!E.isSetupRow(setupColor, r)) return;
      var existing = state.setupBoards[setupColor][r][c];
      if (existing) {
        E.removeSetupPiece(state, setupColor, r, c);
        errorKey = null;
        render();
        return;
      }
      if (selectedSetupIndex !== null) {
        E.placeSetupPiece(state, setupColor, selectedSetupIndex, r, c);
        if (selectedSetupIndex >= state.unplaced[setupColor].length) {
          selectedSetupIndex = state.unplaced[setupColor].length > 0 ? 0 : null;
        }
        errorKey = null;
        render();
      }
      return;
    }

    if (state.phase !== "play" || pendingPromotion) return;

    // Try reserve deploy
    if (selectedReserveIndex !== null) {
      if (E.executeDeploy(state, selectedReserveIndex, r, c)) {
        clearSelection();
        render();
        return;
      }
    }

    // Try board move
    if (selectedBoardSq) {
      if (selectedBoardSq.r === r && selectedBoardSq.c === c) {
        selectedBoardSq = null;
        render();
        return;
      }

      var moving = state.board[selectedBoardSq.r][selectedBoardSq.c];
      var candidate = { fromR: selectedBoardSq.r, fromC: selectedBoardSq.c, toR: r, toC: c };
      var isLegal = E.getLegalBoardMoves(state.board, state.turn).some(function (m) {
        return m.fromR === candidate.fromR && m.fromC === candidate.fromC && m.toR === candidate.toR && m.toC === candidate.toC;
      });

      if (isLegal) {
        if (moving && moving.type === "P" && (r === 0 || r === E.ROWS - 1)) {
          pendingPromotion = { move: candidate };
          render();
          return;
        }
        E.executeBoardMove(state, candidate);
        clearSelection();
        render();
        return;
      }
    }

    // Select own piece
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

  // Bind controls
  el("newMatchBtn").addEventListener("click", function () {
    state = E.createMatch();
    pendingPromotion = null;
    clearSelection();
    render();
  });

  el("langBtn").addEventListener("click", function () {
    i18n.setLang(i18n.getLang() === "tr" ? "en" : "tr");
    render();
  });

  el("autoFillBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color) return;
    E.autoFillSetup(state, color, 1);
    selectedSetupIndex = state.unplaced[color].length > 0 ? 0 : null;
    errorKey = null;
    render();
  });

  el("clearSetupBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color) return;
    E.clearSetup(state, color);
    selectedSetupIndex = 0;
    errorKey = null;
    render();
  });

  el("confirmSetupBtn").addEventListener("click", function () {
    var color = getActiveSetupColor();
    if (!color) return;
    var res = E.confirmSetup(state, color);
    if (!res.ok) {
      errorKey = res.error;
      render();
      return;
    }
    clearSelection();
    render();
  });

  el("revealBlackBtn").addEventListener("click", function () {
    if (state.phase === "privacy") {
      state.phase = "setup_b";
      selectedSetupIndex = 0;
      render();
    }
  });

  // Initial selection
  selectedSetupIndex = 0;
  render();
})(window);
