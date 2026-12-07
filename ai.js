/*
 * NeoChess - Lightweight Local Tactical AI (2-ply Alpha-Beta + Blind Setup)
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var E = global.NeoChessEngine;

  var CENTER_BONUS = [
    [0, 1, 2, 2, 1, 0],
    [1, 3, 4, 4, 3, 1],
    [2, 4, 7, 7, 4, 2],
    [2, 4, 7, 7, 4, 2],
    [1, 3, 4, 4, 3, 1],
    [0, 1, 2, 2, 1, 0]
  ];

  function evaluateState(board, reserves, aiColor, mutation, level) {
    var oppColor = aiColor === E.WHITE ? E.BLACK : E.WHITE;
    var score = 0;
    var posWeight = level === "grandmaster" ? 4.5 : 3;

    for (var r = 0; r < E.ROWS; r++) {
      for (var c = 0; c < E.COLS; c++) {
        var p = board[r][c];
        if (!p) continue;
        var val = (E.PIECE_VALUES[p.type] || 0) * 100;
        var pos = p.type === "K" ? 0 : CENTER_BONUS[r][c] * posWeight;
        if (p.type === "P") {
          var adv = p.color === E.WHITE ? (E.ROWS - 1 - r) : r;
          pos += adv * (level === "grandmaster" ? 11 : 8);
          if (level === "grandmaster" && c + 1 < E.COLS && board[r][c + 1] && board[r][c + 1].type === "P" && board[r][c + 1].color === p.color) {
            pos += 14;
          }
        }
        if (p.color === aiColor) score += val + pos;
        else score -= val + pos;
      }
    }

    // Reserve value is slightly discounted compared to active board pieces
    for (var i = 0; i < reserves[aiColor].length; i++) {
      score += (E.PIECE_VALUES[reserves[aiColor][i]] || 0) * 82;
    }
    for (var j = 0; j < reserves[oppColor].length; j++) {
      score -= (E.PIECE_VALUES[reserves[oppColor][j]] || 0) * 82;
    }

    if (E.isInCheck(board, oppColor, mutation)) score += (level === "grandmaster" ? 48 : 35);
    if (E.isInCheck(board, aiColor, mutation)) score -= (level === "grandmaster" ? 48 : 35);

    if (mutation === "KING_HILL") {
      var myK = E.findKing(board, aiColor);
      var oppK = E.findKing(board, oppColor);
      if (myK && E.isCenterHillSquare(myK.r, myK.c)) score += 40000;
      if (oppK && E.isCenterHillSquare(oppK.r, oppK.c)) score -= 40000;
      if (myK) score += (3 - Math.abs(2.5 - myK.r) - Math.abs(2.5 - myK.c)) * 22;
    }

    return score;
  }

  function listActions(board, reserves, color, stateOpt) {
    var actions = [];
    var boardMoves = E.getLegalBoardMoves(board, color, stateOpt);
    for (var i = 0; i < boardMoves.length; i++) {
      var m = boardMoves[i];
      if (m.merge) {
        actions.push({ kind: "move", move: m, transform: "R", orderScore: 450 });
        actions.push({ kind: "move", move: m, transform: "N", orderScore: 280 });
      } else {
        var moving = board[m.fromR][m.fromC];
        var isPromo = moving && moving.type === "P" && (m.toR === 0 || m.toR === E.ROWS - 1);
        var capVal = board[m.toR][m.toC] ? (E.PIECE_VALUES[board[m.toR][m.toC].type] || 0) * 100 : 0;
        actions.push({
          kind: "move",
          move: m,
          transform: isPromo ? "Q" : null,
          orderScore: capVal + (isPromo ? 800 : 0) + (m.swap ? 40 : 0)
        });
      }
    }

    var deploys = E.getLegalDeploys(board, color, reserves[color], stateOpt ? stateOpt.mutation : null);
    for (var d = 0; d < deploys.length; d++) {
      var dep = deploys[d];
      actions.push({
        kind: "deploy",
        deploy: dep,
        orderScore: (E.PIECE_VALUES[dep.type] || 0) * 35
      });
    }

    actions.sort(function (a, b) {
      return b.orderScore - a.orderScore;
    });
    return actions;
  }

  function simulateAction(board, reserves, color, action) {
    var nextBoard = E.cloneBoard(board);
    var nextRes = {
      w: reserves.w.slice(),
      b: reserves.b.slice()
    };

    if (action.kind === "move") {
      nextBoard = E.applyBoardMove(nextBoard, action.move, action.transform);
    } else {
      var dep = action.deploy;
      nextRes[color].splice(dep.reserveIndex, 1);
      nextBoard[dep.toR][dep.toC] = { color: color, type: dep.type };
    }

    return { board: nextBoard, reserves: nextRes };
  }

  function alphabeta(board, reserves, depth, alpha, beta, maximizing, aiColor, stateOpt, level) {
    var turnColor = maximizing ? aiColor : (aiColor === E.WHITE ? E.BLACK : E.WHITE);
    var actions = listActions(board, reserves, turnColor, stateOpt);

    if (actions.length === 0) {
      if (E.isInCheck(board, turnColor, stateOpt ? stateOpt.mutation : null)) {
        return maximizing ? -50000 - depth * 100 : 50000 + depth * 100;
      }
      return 0;
    }

    if (depth === 0) {
      return evaluateState(board, reserves, aiColor, stateOpt ? stateOpt.mutation : null, level);
    }

    if (maximizing) {
      var bestMax = -Infinity;
      for (var i = 0; i < actions.length; i++) {
        var sim = simulateAction(board, reserves, turnColor, actions[i]);
        var val = alphabeta(sim.board, sim.reserves, depth - 1, alpha, beta, false, aiColor, stateOpt, level);
        if (val > bestMax) bestMax = val;
        if (val > alpha) alpha = val;
        if (beta <= alpha) break;
      }
      return bestMax;
    } else {
      var bestMin = Infinity;
      for (var j = 0; j < actions.length; j++) {
        var simOpp = simulateAction(board, reserves, turnColor, actions[j]);
        var valOpp = alphabeta(simOpp.board, simOpp.reserves, depth - 1, alpha, beta, true, aiColor, stateOpt, level);
        if (valOpp < bestMin) bestMin = valOpp;
        if (valOpp < beta) beta = valOpp;
        if (beta <= alpha) break;
      }
      return bestMin;
    }
  }

  function chooseAction(state, level) {
    var tier = level || "tactician";
    var aiColor = state.turn;
    var actions = listActions(state.board, state.reserves, aiColor, state);
    if (actions.length === 0) return null;

    var bestAction = actions[0];
    var bestScore = -Infinity;
    var depth = 2;
    var noise = 4;

    if (tier === "apprentice") {
      depth = actions.length > 22 ? 0 : 1;
      noise = 65;
    } else if (tier === "grandmaster") {
      depth = actions.length <= 16 ? 3 : 2;
      noise = 0;
    } else {
      depth = actions.length > 26 ? 1 : 2;
      noise = 4;
    }

    for (var i = 0; i < actions.length; i++) {
      var sim = simulateAction(state.board, state.reserves, aiColor, actions[i]);
      var score = alphabeta(sim.board, sim.reserves, depth, -Infinity, Infinity, false, aiColor, state, tier);
      if (noise > 0) score += (Math.random() - 0.5) * noise;
      if (score > bestScore) {
        bestScore = score;
        bestAction = actions[i];
      }
    }
    return bestAction;
  }

  /**
   * Arranges AI's blind setup: King on back row, Pawns on front setup row,
   * heavy pieces behind Pawns, keeping 1 mid/high-value non-King piece in reserve.
   */
  function setupBlindArmy(state, color) {
    E.clearSetup(state, color);
    var backRow = color === E.WHITE ? 5 : 0;
    var frontRow = color === E.WHITE ? 4 : 1;
    var maxRes = E.getMaxReserve(state.mutation);

    // Pick 1 piece to keep in reserve only if allowed by mutation
    var reservePref = ["N", "B", "R", "P"];
    var reservedType = null;
    if (maxRes > 0) {
      for (var rIdx = 0; rIdx < reservePref.length; rIdx++) {
        var idx = state.unplaced[color].indexOf(reservePref[rIdx]);
        if (idx !== -1) {
          reservedType = state.unplaced[color].splice(idx, 1)[0];
          break;
        }
      }
    }

    // Place King on a random back-row square (prefer b/c/d/e)
    var kingIdx = state.unplaced[color].indexOf("K");
    var kingCols = [1, 2, 3, 4, 0, 5];
    var kc = kingCols[Math.floor(Math.random() * 4)];
    if (kingIdx !== -1) {
      E.placeSetupPiece(state, color, kingIdx, backRow, kc);
    }

    // Place Pawns mostly on front row
    var frontCols = [0, 1, 2, 3, 4, 5].sort(function () { return Math.random() - 0.5; });
    var backCols = [0, 1, 2, 3, 4, 5].filter(function (c) { return c !== kc; }).sort(function () { return Math.random() - 0.5; });

    while (state.unplaced[color].length > 0) {
      var pawnIdx = state.unplaced[color].indexOf("P");
      if (pawnIdx !== -1 && frontCols.length > 0) {
        E.placeSetupPiece(state, color, pawnIdx, frontRow, frontCols.pop());
      } else if (backCols.length > 0) {
        E.placeSetupPiece(state, color, 0, backRow, backCols.pop());
      } else if (frontCols.length > 0) {
        E.placeSetupPiece(state, color, 0, frontRow, frontCols.pop());
      } else {
        break;
      }
    }

    if (reservedType) {
      state.unplaced[color].push(reservedType);
    }
  }

  function chooseSecretSwap(state, color, level) {
    if (level === "apprentice" && Math.random() < 0.4) return false;
    var pool = state.unplaced[color];
    var offers = state.swapOffers ? state.swapOffers[color] : [];
    if (!pool || !offers || offers.length === 0) return false;

    var bestOffer = offers[0];
    var bestOfferVal = -1;
    for (var i = 0; i < offers.length; i++) {
      var v = E.PIECE_VALUES[offers[i]] || 0;
      if (v > bestOfferVal) {
        bestOfferVal = v;
        bestOffer = offers[i];
      }
    }

    var worstIdx = -1;
    var worstVal = 999;
    for (var j = 0; j < pool.length; j++) {
      if (pool[j] === "K") continue;
      var pv = E.PIECE_VALUES[pool[j]] || 0;
      if (pv < worstVal) {
        worstVal = pv;
        worstIdx = j;
      }
    }

    if (worstIdx !== -1 && bestOfferVal > worstVal) {
      return E.applyDeckSwap(state, color, worstIdx, bestOffer);
    }
    return false;
  }

  function buildCombinedSetupBoard(state) {
    var board = E.cloneBoard(state.board);
    for (var r = 0; r < E.ROWS; r++) {
      for (var c = 0; c < E.COLS; c++) {
        if (state.setupBoards.w[r][c]) {
          board[r][c] = { color: E.WHITE, type: state.setupBoards.w[r][c].type };
        }
        if (state.setupBoards.b[r][c]) {
          board[r][c] = { color: E.BLACK, type: state.setupBoards.b[r][c].type };
        }
      }
    }
    return board;
  }

  function chooseSetupStep(state, color, level) {
    var pool = state.unplaced[color];
    if (!pool || pool.length === 0) return { kind: "finish" };

    var opp = color === E.WHITE ? E.BLACK : E.WHITE;
    var backRow = color === E.WHITE ? 5 : 0;
    var frontRow = color === E.WHITE ? 4 : 1;
    var maxRes = E.getMaxReserve(state.mutation);
    var kingPlaced = Boolean(E.findKing(state.setupBoards[color], color));

    // Keep 1-2 non-Queen pieces in reserve when allowed (more likely in DEPLOY_MID / OPEN_RESERVE)
    var targetReserve = (state.mutation === "DEPLOY_MID" || state.mutation === "OPEN_RESERVE") ? Math.min(maxRes, 2) : Math.min(maxRes, 1);
    if (kingPlaced && targetReserve > 0 && pool.length <= targetReserve && pool.indexOf("Q") === -1) {
      return { kind: "finish" };
    }

    var combined = buildCombinedSetupBoard(state);
    var emptySquares = [];
    for (var r = 0; r < E.ROWS; r++) {
      if (!E.isSetupRow(color, r)) continue;
      for (var c = 0; c < E.COLS; c++) {
        if (!state.setupBoards[color][r][c]) {
          emptySquares.push({ r: r, c: c });
        }
      }
    }
    if (emptySquares.length === 0) return { kind: "finish" };

    // Choose which piece to place next: Pawns early, then King, then minor/major pieces
    var pieceIdx = -1;
    var pawnIdx = pool.indexOf("P");
    var kingIdx = pool.indexOf("K");
    if (pawnIdx !== -1 && pool.length > 3) {
      pieceIdx = pawnIdx;
    } else if (kingIdx !== -1 && (pool.length <= 4 || Math.random() < 0.35)) {
      pieceIdx = kingIdx;
    } else {
      var order = ["P", "N", "B", "R", "Q", "K"];
      for (var oi = 0; oi < order.length; oi++) {
        var found = pool.indexOf(order[oi]);
        if (found !== -1) {
          pieceIdx = found;
          break;
        }
      }
    }
    if (pieceIdx === -1) pieceIdx = 0;
    var pieceType = pool[pieceIdx];

    var bestSq = emptySquares[0];
    var bestScore = -Infinity;
    var noise = level === "apprentice" ? 35 : level === "tactician" ? 8 : 3;
    var isCyl = state.mutation === "CYLINDER";
    var isHill = state.mutation === "KING_HILL";

    for (var s = 0; s < emptySquares.length; s++) {
      var sq = emptySquares[s];
      var score = 0;
      var attacked = E.isSquareAttacked(combined, sq.r, sq.c, opp, state.mutation);
      var defended = E.isSquareAttacked(combined, sq.r, sq.c, color, state.mutation);

      if (pieceType === "K") {
        if (isHill) {
          if (sq.r === frontRow && !attacked) score += 26;
          else if (sq.r === backRow) score += 18;
          if (sq.c === 2 || sq.c === 3) score += 16;
        } else {
          if (sq.r === backRow) score += 30;
          if (isCyl || (sq.c >= 1 && sq.c <= 4)) score += 14;
        }
        if (attacked) score -= 120;
        if (combined[frontRow][sq.c] && combined[frontRow][sq.c].color === color && combined[frontRow][sq.c].type === "P") {
          score += 22;
        }
      } else if (pieceType === "P") {
        if (sq.r === frontRow) score += 24;
        if (!isCyl && (sq.c === 2 || sq.c === 3)) score += 8;
        if (isHill && (sq.c === 2 || sq.c === 3)) score += 12;
        if (state.mutation === "PHALANX" && sq.r === frontRow) score += 8;
        if (attacked && !defended) score -= 28;
        if (combined[backRow][sq.c] && combined[backRow][sq.c].color === color && combined[backRow][sq.c].type === "K") {
          score += 20;
        }
      } else {
        if (pieceType === "Q" || pieceType === "R") {
          if (sq.r === backRow) score += 12;
        } else {
          if (sq.r === frontRow) score += 10;
        }
        if (isCyl || (sq.c >= 1 && sq.c <= 4)) score += 8;
        if (isHill && (sq.c === 2 || sq.c === 3)) score += 10;
        if (attacked && !defended) score -= (E.PIECE_VALUES[pieceType] || 3) * 15;
        if (state.mutation === "BOUNTY" && pieceType === state.bountyTarget) {
          if (sq.r === backRow) score += 18;
          if (attacked) score -= 30;
        }
      }

      score += (Math.random() - 0.5) * noise;
      if (score > bestScore) {
        bestScore = score;
        bestSq = sq;
      }
    }

    return {
      kind: "place",
      unplacedIndex: pieceIdx,
      r: bestSq.r,
      c: bestSq.c
    };
  }

  global.NeoChessAI = {
    chooseAction: chooseAction,
    setupBlindArmy: setupBlindArmy,
    chooseSetupStep: chooseSetupStep,
    chooseSecretSwap: chooseSecretSwap
  };
})(window);
