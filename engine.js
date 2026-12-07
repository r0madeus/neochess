/*
 * NeoChess - 6x6 Mirrored-Deck & Blind-Setup Chess Engine
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var ROWS = 6;
  var COLS = 6;
  var DEFAULT_MAX_RESERVE = 2;
  var WHITE = "w";
  var BLACK = "b";
  var FILES = ["a", "b", "c", "d", "e", "f"];
  var PIECE_VALUES = { K: 0, Q: 9, R: 5, B: 3, N: 3, P: 1 };
  var MUTATIONS = [
    "DEPLOY_MID",
    "PAWN_RETREAT",
    "ROYAL_SWAP",
    "OPEN_RESERVE",
    "KING_HILL",
    "CYLINDER",
    "ALL_IN",
    "PHALANX",
    "BOUNTY"
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createEmptyBoard() {
    var board = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) {
        row.push(null);
      }
      board.push(row);
    }
    return board;
  }

  function cloneBoard(board) {
    return board.map(function (row) {
      return row.map(function (cell) {
        return cell ? { color: cell.color, type: cell.type } : null;
      });
    });
  }

  function isInside(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function wrapCol(c) {
    return ((c % COLS) + COLS) % COLS;
  }

  function isSetupRow(color, r) {
    if (color === WHITE) {
      return r === 4 || r === 5;
    }
    return r === 0 || r === 1;
  }

  function isDeployRow(color, r, mutation) {
    if (isSetupRow(color, r)) return true;
    if (mutation === "DEPLOY_MID" && (r === 2 || r === 3)) return true;
    return false;
  }

  function getMaxReserve(mutation) {
    if (mutation === "ALL_IN") return 0;
    if (mutation === "OPEN_RESERVE") return 3;
    return DEFAULT_MAX_RESERVE;
  }

  function isCenterHillSquare(r, c) {
    return (r === 2 || r === 3) && (c === 2 || c === 3);
  }

  function coordToAlgebraic(r, c) {
    return FILES[c] + String(ROWS - r);
  }

  function deckMaterialValue(deck) {
    var sum = 0;
    for (var i = 0; i < deck.length; i++) {
      sum += PIECE_VALUES[deck[i]] || 0;
    }
    return sum;
  }

  function generateMirroredDeck(seedInput) {
    var seed = typeof seedInput === "number" ? seedInput >>> 0 : (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    var rng = mulberry32(seed);
    var mutation = MUTATIONS[Math.floor(rng() * MUTATIONS.length)];

    var bestDeck = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      var counts = { K: 1, Q: 0, R: 0, B: 0, N: 0, P: 2 };
      var deck = ["K", "P", "P"];

      var starterRoll = rng();
      if (starterRoll < 0.34) {
        deck.push("Q");
        counts.Q++;
      } else if (starterRoll < 0.72) {
        deck.push("R");
        counts.R++;
      } else {
        deck.push("B", "N");
        counts.B++;
        counts.N++;
      }

      var pool = ["Q", "R", "R", "B", "B", "N", "N", "N", "P", "P", "P"];
      var safety = 0;
      while (deck.length < 8 && safety < 80) {
        safety++;
        var pick = pool[Math.floor(rng() * pool.length)];
        if (pick === "Q" && counts.Q >= 1) continue;
        if (pick === "R" && counts.R >= 2) continue;
        if (pick === "B" && counts.B >= 2) continue;
        if (pick === "N" && counts.N >= 3) continue;
        if (pick === "P" && counts.P >= 4) continue;
        deck.push(pick);
        counts[pick]++;
      }

      var value = deckMaterialValue(deck);
      bestDeck = deck;
      if (value >= 16 && value <= 26) {
        break;
      }
    }

    var order = { K: 0, Q: 1, R: 2, B: 3, N: 4, P: 5 };
    bestDeck.sort(function (a, b) {
      return order[a] - order[b];
    });

    var bountyTarget = null;
    if (mutation === "BOUNTY") {
      var candidates = bestDeck.filter(function (t) { return t !== "K" && t !== "P"; });
      bountyTarget = candidates.length > 0 ? candidates[Math.floor(rng() * candidates.length)] : "P";
    }

    return {
      seed: seed,
      pieces: bestDeck,
      mutation: mutation,
      bountyTarget: bountyTarget
    };
  }

  function generateSwapOffers(seed, color) {
    var saltNum = color === WHITE ? 0xa11ce55 : 0xb0b7733;
    var rng = mulberry32((seed ^ saltNum) >>> 0);
    var offers = [];
    var hasQueen = false;
    var pool = ["Q", "R", "R", "B", "B", "N", "N", "N", "P", "P"];
    var safety = 0;
    while (offers.length < 3 && safety < 50) {
      safety++;
      var pick = pool[Math.floor(rng() * pool.length)];
      if (pick === "Q") {
        if (hasQueen || rng() > 0.45) continue;
        hasQueen = true;
      }
      if (offers.indexOf(pick) !== -1 && safety < 25) continue;
      offers.push(pick);
    }
    return offers;
  }

  function findKing(board, color) {
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (p && p.color === color && p.type === "K") {
          return { r: r, c: c };
        }
      }
    }
    return null;
  }

  function isSquareAttacked(board, targetR, targetC, byColor, mutation) {
    var isCyl = mutation === "CYLINDER";

    function resolveCol(c) {
      return isCyl ? wrapCol(c) : c;
    }

    // Pawns
    var pawnDir = byColor === WHITE ? -1 : 1;
    var pr = targetR - pawnDir;
    if (pr >= 0 && pr < ROWS) {
      var pc1 = resolveCol(targetC - 1);
      var pc2 = resolveCol(targetC + 1);
      if (isInside(pr, pc1)) {
        var p1 = board[pr][pc1];
        if (p1 && p1.color === byColor && p1.type === "P") return true;
      }
      if (isInside(pr, pc2)) {
        var p2 = board[pr][pc2];
        if (p2 && p2.color === byColor && p2.type === "P") return true;
      }
    }

    // Knights
    var knightD = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (var i = 0; i < knightD.length; i++) {
      var nr = targetR + knightD[i][0];
      var nc = resolveCol(targetC + knightD[i][1]);
      if (isInside(nr, nc)) {
        var np = board[nr][nc];
        if (np && np.color === byColor && np.type === "N") return true;
      }
    }

    // Kings
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        var kr = targetR + dr;
        var kc = resolveCol(targetC + dc);
        if (isInside(kr, kc)) {
          var kp = board[kr][kc];
          if (kp && kp.color === byColor && kp.type === "K") return true;
        }
      }
    }

    // Orthogonal rays (Rook / Queen)
    var ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (var o = 0; o < ortho.length; o++) {
      var r = targetR + ortho[o][0];
      var c = resolveCol(targetC + ortho[o][1]);
      var steps = 0;
      while (isInside(r, c) && steps < COLS - 1) {
        if (r === targetR && c === targetC) break;
        var op = board[r][c];
        if (op) {
          if (op.color === byColor && (op.type === "R" || op.type === "Q")) return true;
          break;
        }
        steps++;
        r += ortho[o][0];
        c = resolveCol(c + ortho[o][1]);
      }
    }

    // Diagonal rays (Bishop / Queen)
    var diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (var d = 0; d < diag.length; d++) {
      var rr = targetR + diag[d][0];
      var cc = resolveCol(targetC + diag[d][1]);
      var dSteps = 0;
      while (isInside(rr, cc) && dSteps < ROWS - 1) {
        var dp = board[rr][cc];
        if (dp) {
          if (dp.color === byColor && (dp.type === "B" || dp.type === "Q")) return true;
          break;
        }
        dSteps++;
        rr += diag[d][0];
        cc = resolveCol(cc + diag[d][1]);
      }
    }

    return false;
  }

  function isInCheck(board, color, mutation) {
    var king = findKing(board, color);
    if (!king) return false;
    var enemy = color === WHITE ? BLACK : WHITE;
    return isSquareAttacked(board, king.r, king.c, enemy, mutation);
  }

  function getCheckers(board, color, mutation) {
    var king = findKing(board, color);
    if (!king) return [];
    var enemy = color === WHITE ? BLACK : WHITE;
    var attackers = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (!p || p.color !== enemy) continue;
        var moves = getPseudoMovesForPiece(board, r, c, { mutation: mutation });
        for (var i = 0; i < moves.length; i++) {
          if (!moves[i].merge && !moves[i].swap && moves[i].toR === king.r && moves[i].toC === king.c) {
            attackers.push({ r: r, c: c });
            break;
          }
        }
      }
    }
    return attackers;
  }

  function getMaterialBalance(board) {
    var whiteVal = 0;
    var blackVal = 0;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (!p || p.type === "K") continue;
        var v = PIECE_VALUES[p.type] || 0;
        if (p.color === WHITE) whiteVal += v;
        else blackVal += v;
      }
    }
    return { w: whiteVal, b: blackVal, diff: whiteVal - blackVal };
  }

  function getPseudoMovesForPiece(board, r, c, stateOpt) {
    var piece = board[r][c];
    if (!piece) return [];
    var moves = [];
    var color = piece.color;
    var enemy = color === WHITE ? BLACK : WHITE;
    var mutation = stateOpt ? stateOpt.mutation : null;
    var isCyl = mutation === "CYLINDER";

    function resolveCol(col) {
      return isCyl ? wrapCol(col) : col;
    }

    function addSlide(dirs) {
      for (var i = 0; i < dirs.length; i++) {
        var nr = r + dirs[i][0];
        var nc = resolveCol(c + dirs[i][1]);
        var steps = 0;
        while (isInside(nr, nc) && steps < COLS - 1) {
          if (nr === r && nc === c) break;
          var target = board[nr][nc];
          if (!target) {
            moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          } else {
            if (target.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, capture: true });
            }
            break;
          }
          steps++;
          nr += dirs[i][0];
          nc = resolveCol(nc + dirs[i][1]);
        }
      }
    }

    if (piece.type === "P") {
      var dir = color === WHITE ? -1 : 1;
      var fwdR = r + dir;
      if (isInside(fwdR, c) && !board[fwdR][c]) {
        moves.push({ fromR: r, fromC: c, toR: fwdR, toC: c });
      }
      if (mutation === "PAWN_RETREAT") {
        var backR = r - dir;
        if (isInside(backR, c) && !board[backR][c]) {
          moves.push({ fromR: r, fromC: c, toR: backR, toC: c });
        }
      }
      if (mutation === "PHALANX") {
        var sideCols = [resolveCol(c - 1), resolveCol(c + 1)];
        for (var sc = 0; sc < sideCols.length; sc++) {
          var sideC = sideCols[sc];
          if (sideC !== c && isInside(r, sideC) && !board[r][sideC]) {
            moves.push({ fromR: r, fromC: c, toR: r, toC: sideC });
          }
        }
      }
      var capCols = [resolveCol(c - 1), resolveCol(c + 1)];
      for (var k = 0; k < capCols.length; k++) {
        var cc = capCols[k];
        if (isInside(fwdR, cc) && board[fwdR][cc] && board[fwdR][cc].color === enemy) {
          moves.push({ fromR: r, fromC: c, toR: fwdR, toC: cc, capture: true });
        }
      }
      // Adjacent friendly Pawn Merge (8-connected)
      for (var mdr = -1; mdr <= 1; mdr++) {
        for (var mdc = -1; mdc <= 1; mdc++) {
          if (mdr === 0 && mdc === 0) continue;
          var mr = r + mdr;
          var mc = resolveCol(c + mdc);
          if (mr === r && mc === c) continue;
          if (isInside(mr, mc)) {
            var mp = board[mr][mc];
            if (mp && mp.color === color && mp.type === "P") {
              moves.push({ fromR: r, fromC: c, toR: mr, toC: mc, merge: true });
            }
          }
        }
      }
    } else if (piece.type === "N") {
      var jumps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];
      for (var j = 0; j < jumps.length; j++) {
        var jr = r + jumps[j][0];
        var jc = resolveCol(c + jumps[j][1]);
        if (isInside(jr, jc)) {
          var jt = board[jr][jc];
          if (!jt || jt.color === enemy) {
            moves.push({ fromR: r, fromC: c, toR: jr, toC: jc, capture: Boolean(jt) });
          }
        }
      }
    } else if (piece.type === "B") {
      addSlide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
    } else if (piece.type === "R") {
      addSlide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
    } else if (piece.type === "Q") {
      addSlide([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1]
      ]);
    } else if (piece.type === "K") {
      var canSwap =
        mutation === "ROYAL_SWAP" &&
        stateOpt &&
        stateOpt.royalSwapUsed &&
        !stateOpt.royalSwapUsed[color];
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var kr = r + dr;
          var kc = resolveCol(c + dc);
          if (kr === r && kc === c) continue;
          if (isInside(kr, kc)) {
            var kt = board[kr][kc];
            if (!kt || kt.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: kr, toC: kc, capture: Boolean(kt) });
            } else if (canSwap && kt.color === color && kt.type !== "K") {
              moves.push({ fromR: r, fromC: c, toR: kr, toC: kc, swap: true });
            }
          }
        }
      }
    }

    return moves;
  }

  function applyBoardMove(board, move, transformType) {
    var next = cloneBoard(board);
    var moving = next[move.fromR][move.fromC];

    if (move.swap) {
      var partner = next[move.toR][move.toC];
      next[move.toR][move.toC] = { color: moving.color, type: moving.type };
      next[move.fromR][move.fromC] = { color: partner.color, type: partner.type };
      return next;
    }

    if (move.merge) {
      next[move.fromR][move.fromC] = null;
      var mergeTarget = transformType && (transformType === "R" || transformType === "B" || transformType === "N")
        ? transformType
        : "N";
      next[move.toR][move.toC] = { color: moving.color, type: mergeTarget };
      return next;
    }

    next[move.fromR][move.fromC] = null;
    var finalType = moving.type;
    if (moving.type === "P" && (move.toR === 0 || move.toR === ROWS - 1)) {
      finalType = transformType || "Q";
    }
    next[move.toR][move.toC] = { color: moving.color, type: finalType };
    return next;
  }

  function getLegalBoardMoves(board, color, stateOpt) {
    var legal = [];
    var mutation = stateOpt ? stateOpt.mutation : null;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (!p || p.color !== color) continue;
        var pseudo = getPseudoMovesForPiece(board, r, c, stateOpt);
        for (var i = 0; i < pseudo.length; i++) {
          var m = pseudo[i];
          var target = board[m.toR][m.toC];
          if (target && target.type === "K" && !m.swap) continue;
          var testTransform = m.merge ? "N" : "Q";
          var nextBoard = applyBoardMove(board, m, testTransform);
          if (!isInCheck(nextBoard, color, mutation)) {
            legal.push(m);
          }
        }
      }
    }
    return legal;
  }

  function getLegalDeploys(board, color, reserve, mutation) {
    if (!reserve || reserve.length === 0) return [];
    var deploys = [];
    var seenTypes = {};
    for (var i = 0; i < reserve.length; i++) {
      var type = reserve[i];
      if (seenTypes[type]) continue;
      seenTypes[type] = true;
      for (var r = 0; r < ROWS; r++) {
        if (!isDeployRow(color, r, mutation)) continue;
        for (var c = 0; c < COLS; c++) {
          if (board[r][c]) continue;
          var next = cloneBoard(board);
          next[r][c] = { color: color, type: type };
          if (!isInCheck(next, color, mutation)) {
            deploys.push({ reserveIndex: i, type: type, toR: r, toC: c });
          }
        }
      }
    }
    return deploys;
  }

  function hasInsufficientMaterial(board, reserves, mutation) {
    if (mutation === "KING_HILL") return false;
    if (reserves.w.length > 0 || reserves.b.length > 0) return false;
    var pieces = { w: [], b: [] };
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (!p || p.type === "K") continue;
        if (p.type === "Q" || p.type === "R" || p.type === "P") return false;
        pieces[p.color].push(p.type);
      }
    }
    return pieces.w.length <= 1 && pieces.b.length <= 1;
  }

  function createMatch(seedInput) {
    var generated = generateMirroredDeck(seedInput);
    return {
      seed: generated.seed,
      deck: generated.pieces.slice(),
      mutation: generated.mutation,
      bountyTarget: generated.bountyTarget,
      bountyClaimed: false,
      royalSwapUsed: { w: false, b: false },
      swapOffers: {
        w: generateSwapOffers(generated.seed, WHITE),
        b: generateSwapOffers(generated.seed, BLACK)
      },
      swaps: {
        w: null,
        b: null
      },
      phase: "setup",
      turn: WHITE,
      setupLocked: { w: false, b: false },
      board: createEmptyBoard(),
      initialBoard: null,
      setupBoards: {
        w: createEmptyBoard(),
        b: createEmptyBoard()
      },
      unplaced: {
        w: generated.pieces.slice(),
        b: generated.pieces.slice()
      },
      reserves: {
        w: [],
        b: []
      },
      captured: {
        w: [],
        b: []
      },
      revealCheckNote: false,
      winner: null,
      endReason: null,
      history: []
    };
  }

  function applyDeckSwap(state, color, unplacedIndex, offerType) {
    if (state.swaps && state.swaps[color]) return false;
    var pool = state.unplaced[color];
    if (unplacedIndex < 0 || unplacedIndex >= pool.length) return false;
    var outType = pool[unplacedIndex];
    if (outType === "K") return false;
    var allowed = state.swapOffers ? state.swapOffers[color] : [];
    if (allowed.indexOf(offerType) === -1) return false;
    pool[unplacedIndex] = offerType;
    var order = { K: 0, Q: 1, R: 2, B: 3, N: 4, P: 5 };
    pool.sort(function (a, b) {
      return order[a] - order[b];
    });
    state.swaps[color] = { outType: outType, inType: offerType };
    return true;
  }

  function placeSetupPiece(state, color, unplacedIndex, r, c) {
    if (!isSetupRow(color, r)) return false;
    var sb = state.setupBoards[color];
    if (sb[r][c]) return false;
    var pool = state.unplaced[color];
    if (unplacedIndex < 0 || unplacedIndex >= pool.length) return false;
    var type = pool.splice(unplacedIndex, 1)[0];
    sb[r][c] = { color: color, type: type };
    return true;
  }

  function getDailySeed(dateObj) {
    var d = dateObj || new Date();
    var num = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    return ((num * 2654435761) ^ 0x9e3779b9) >>> 0;
  }

  function getDailyDateKey(dateObj) {
    var d = dateObj || new Date();
    var m = ("0" + (d.getMonth() + 1)).slice(-2);
    var day = ("0" + d.getDate()).slice(-2);
    return String(d.getFullYear()) + "-" + m + "-" + day;
  }

  function swapSetupPieces(state, color, r1, c1, r2, c2) {
    if (!isSetupRow(color, r1) || !isSetupRow(color, r2)) return false;
    var sb = state.setupBoards[color];
    if (!sb[r1][c1] || !sb[r2][c2]) return false;
    var tmp = sb[r1][c1];
    sb[r1][c1] = sb[r2][c2];
    sb[r2][c2] = tmp;
    return true;
  }

  function removeSetupPiece(state, color, r, c) {
    if (!isSetupRow(color, r)) return false;
    var sb = state.setupBoards[color];
    var piece = sb[r][c];
    if (!piece) return false;
    sb[r][c] = null;
    state.unplaced[color].push(piece.type);
    return true;
  }

  function autoFillSetup(state, color, keepReserveCount) {
    var sb = state.setupBoards[color];
    var pool = state.unplaced[color];
    var maxRes = getMaxReserve(state.mutation);
    var targetReserve = typeof keepReserveCount === "number" ? Math.min(maxRes, keepReserveCount) : Math.min(maxRes, 1);

    var kingIdx = pool.indexOf("K");
    var validCells = [];
    for (var r = 0; r < ROWS; r++) {
      if (!isSetupRow(color, r)) continue;
      for (var c = 0; c < COLS; c++) {
        if (!sb[r][c]) validCells.push({ r: r, c: c });
      }
    }
    for (var i = validCells.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = validCells[i];
      validCells[i] = validCells[j];
      validCells[j] = tmp;
    }

    if (kingIdx !== -1 && validCells.length > 0) {
      var backCells = validCells.filter(function (cell) {
        return color === WHITE ? cell.r === 5 : cell.r === 0;
      });
      var kingCell = backCells.length > 0 ? backCells[0] : validCells[0];
      validCells = validCells.filter(function (cell) {
        return !(cell.r === kingCell.r && cell.c === kingCell.c);
      });
      placeSetupPiece(state, color, kingIdx, kingCell.r, kingCell.c);
    }

    while (state.unplaced[color].length > targetReserve && validCells.length > 0) {
      var nextCell = validCells.pop();
      placeSetupPiece(state, color, 0, nextCell.r, nextCell.c);
    }
  }

  function clearSetup(state, color) {
    var sb = state.setupBoards[color];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (sb[r][c]) {
          state.unplaced[color].push(sb[r][c].type);
          sb[r][c] = null;
        }
      }
    }
  }

  function validateSetup(state, color) {
    var king = findKing(state.setupBoards[color], color);
    if (!king) return { ok: false, error: "kingRequired" };
    if (state.unplaced[color].length > getMaxReserve(state.mutation)) {
      return { ok: false, error: "maxReserveError" };
    }
    return { ok: true };
  }

  function finalizeSetup(state) {
    state.board = createEmptyBoard();
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (state.setupBoards.w[r][c]) {
          state.board[r][c] = { color: WHITE, type: state.setupBoards.w[r][c].type };
        }
        if (state.setupBoards.b[r][c]) {
          state.board[r][c] = { color: BLACK, type: state.setupBoards.b[r][c].type };
        }
      }
    }
    state.initialBoard = cloneBoard(state.board);

    var whiteInCheck = isInCheck(state.board, WHITE, state.mutation);
    var blackInCheck = isInCheck(state.board, BLACK, state.mutation);
    if (blackInCheck && !whiteInCheck) {
      state.turn = BLACK;
      state.revealCheckNote = true;
    } else {
      state.turn = WHITE;
      state.revealCheckNote = false;
    }

    state.phase = "play";
    evaluateMatchEnd(state);
  }

  function advanceSetupTurn(state, justMovedColor) {
    if (state.setupLocked.w && state.setupLocked.b) {
      finalizeSetup(state);
      return;
    }
    var other = justMovedColor === WHITE ? BLACK : WHITE;
    state.turn = state.setupLocked[other] ? justMovedColor : other;
  }

  function placeSetupStep(state, color, unplacedIndex, r, c) {
    if (!state || state.phase !== "setup" || state.turn !== color) return { ok: false };
    if (state.setupLocked && state.setupLocked[color]) return { ok: false };
    if (!placeSetupPiece(state, color, unplacedIndex, r, c)) return { ok: false };

    if (state.unplaced[color].length === 0) {
      state.setupLocked[color] = true;
    }
    advanceSetupTurn(state, color);
    return { ok: true, finalized: state.phase !== "setup" };
  }

  function canFinishSetup(state, color) {
    if (!state || state.phase !== "setup" || state.turn !== color) return false;
    if (state.setupLocked && state.setupLocked[color]) return false;
    return validateSetup(state, color).ok;
  }

  function finishSetupTurn(state, color) {
    if (!state || state.phase !== "setup" || state.turn !== color) return { ok: false };
    if (state.setupLocked && state.setupLocked[color]) return { ok: false };
    var check = validateSetup(state, color);
    if (!check.ok) return check;
    state.reserves[color] = state.unplaced[color].slice();
    state.unplaced[color] = [];
    state.setupLocked[color] = true;
    advanceSetupTurn(state, color);
    return { ok: true, finalized: state.phase !== "setup" };
  }

  function confirmSetup(state, color) {
    var check = validateSetup(state, color);
    if (!check.ok) return check;
    state.reserves[color] = state.unplaced[color].slice();
    state.unplaced[color] = [];
    if (state.setupLocked) state.setupLocked[color] = true;

    if (state.phase === "setup") {
      advanceSetupTurn(state, color);
      return { ok: true };
    }

    if (color === WHITE) {
      state.phase = "privacy";
      return { ok: true };
    }

    finalizeSetup(state);
    return { ok: true };
  }

  function evaluateMatchEnd(state) {
    if (state.mutation === "KING_HILL") {
      var wKing = findKing(state.board, WHITE);
      var bKing = findKing(state.board, BLACK);
      if (wKing && isCenterHillSquare(wKing.r, wKing.c)) {
        state.phase = "over";
        state.winner = WHITE;
        state.endReason = "king_hill";
        return;
      }
      if (bKing && isCenterHillSquare(bKing.r, bKing.c)) {
        state.phase = "over";
        state.winner = BLACK;
        state.endReason = "king_hill";
        return;
      }
    }

    if (hasInsufficientMaterial(state.board, state.reserves, state.mutation)) {
      state.phase = "over";
      state.winner = "draw";
      state.endReason = "insufficient";
      return;
    }

    var legalMoves = getLegalBoardMoves(state.board, state.turn, state);
    var legalDeploys = getLegalDeploys(state.board, state.turn, state.reserves[state.turn], state.mutation);
    if (legalMoves.length === 0 && legalDeploys.length === 0) {
      state.phase = "over";
      if (isInCheck(state.board, state.turn, state.mutation)) {
        state.winner = state.turn === WHITE ? BLACK : WHITE;
        state.endReason = "checkmate";
      } else {
        state.winner = "draw";
        state.endReason = "stalemate";
      }
    }
  }

  function maybeTriggerBounty(state, capturerColor, capturedType) {
    if (state.mutation !== "BOUNTY" || state.bountyClaimed) return;
    if (capturedType !== state.bountyTarget) return;
    state.bountyClaimed = true;
    var upgradeType = state.history.length % 2 === 0 ? "N" : "B";
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = state.board[r][c];
        if (p && p.color === capturerColor && p.type === "P") {
          state.board[r][c] = { color: capturerColor, type: upgradeType };
          return;
        }
      }
    }
    state.reserves[capturerColor].push(upgradeType);
  }

  function executeBoardMove(state, move, transformType) {
    if (state.phase !== "play") return false;
    var legal = getLegalBoardMoves(state.board, state.turn, state);
    var found = null;
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.fromR === move.fromR && m.fromC === move.fromC && m.toR === move.toR && m.toC === move.toC) {
        found = m;
        break;
      }
    }
    if (!found) return false;

    if (found.merge) {
      if (transformType !== "R" && transformType !== "B" && transformType !== "N") {
        return false;
      }
      state.board = applyBoardMove(state.board, found, transformType);
      state.history.push({
        color: state.turn,
        kind: "merge",
        fromSq: coordToAlgebraic(found.fromR, found.fromC),
        toSq: coordToAlgebraic(found.toR, found.toC),
        type: transformType,
        snapshot: cloneBoard(state.board)
      });
      state.turn = state.turn === WHITE ? BLACK : WHITE;
      evaluateMatchEnd(state);
      return true;
    }

    if (found.swap) {
      state.royalSwapUsed[state.turn] = true;
      state.board = applyBoardMove(state.board, found);
      state.history.push({
        color: state.turn,
        kind: "swap",
        fromSq: coordToAlgebraic(found.fromR, found.fromC),
        toSq: coordToAlgebraic(found.toR, found.toC),
        snapshot: cloneBoard(state.board)
      });
      state.turn = state.turn === WHITE ? BLACK : WHITE;
      evaluateMatchEnd(state);
      return true;
    }

    var movingPiece = state.board[found.fromR][found.fromC];
    var capturedPiece = state.board[found.toR][found.toC];
    if (capturedPiece && state.captured) {
      state.captured[state.turn].push(capturedPiece.type);
    }
    var isPromo = movingPiece.type === "P" && (found.toR === 0 || found.toR === ROWS - 1);
    var promo = isPromo ? (transformType || "Q") : null;

    state.board = applyBoardMove(state.board, found, promo);
    if (capturedPiece) {
      maybeTriggerBounty(state, state.turn, capturedPiece.type);
    }

    var notation =
      (movingPiece.type === "P" ? "" : movingPiece.type) +
      coordToAlgebraic(found.fromR, found.fromC) +
      (found.capture ? "x" : "-") +
      coordToAlgebraic(found.toR, found.toC) +
      (promo ? "=" + promo : "");

    state.history.push({
      color: state.turn,
      kind: "move",
      text: notation,
      snapshot: cloneBoard(state.board)
    });

    state.turn = state.turn === WHITE ? BLACK : WHITE;
    evaluateMatchEnd(state);
    return true;
  }

  function executeDeploy(state, reserveIndex, toR, toC) {
    if (state.phase !== "play") return false;
    var color = state.turn;
    var reserve = state.reserves[color];
    if (reserveIndex < 0 || reserveIndex >= reserve.length) return false;
    if (!isDeployRow(color, toR, state.mutation) || state.board[toR][toC]) return false;

    var type = reserve[reserveIndex];
    var next = cloneBoard(state.board);
    next[toR][toC] = { color: color, type: type };
    if (isInCheck(next, color, state.mutation)) return false;

    reserve.splice(reserveIndex, 1);
    state.board = next;
    state.history.push({
      color: color,
      kind: "deploy",
      type: type,
      sq: coordToAlgebraic(toR, toC),
      snapshot: cloneBoard(state.board)
    });

    state.turn = color === WHITE ? BLACK : WHITE;
    evaluateMatchEnd(state);
    return true;
  }

  function timeoutMatch(state, loserColor) {
    if (!state || state.phase !== "play") return false;
    state.phase = "over";
    state.winner = loserColor === WHITE ? BLACK : WHITE;
    state.endReason = "timeout";
    return true;
  }

  global.NeoChessEngine = {
    ROWS: ROWS,
    COLS: COLS,
    MAX_RESERVE: DEFAULT_MAX_RESERVE,
    WHITE: WHITE,
    BLACK: BLACK,
    FILES: FILES,
    PIECE_VALUES: PIECE_VALUES,
    MUTATIONS: MUTATIONS,
    deckMaterialValue: deckMaterialValue,
    getMaxReserve: getMaxReserve,
    isCenterHillSquare: isCenterHillSquare,
    coordToAlgebraic: coordToAlgebraic,
    isSetupRow: isSetupRow,
    isDeployRow: isDeployRow,
    isSquareAttacked: isSquareAttacked,
    isInCheck: isInCheck,
    findKing: findKing,
    cloneBoard: cloneBoard,
    applyBoardMove: applyBoardMove,
    getCheckers: getCheckers,
    getMaterialBalance: getMaterialBalance,
    createMatch: createMatch,
    generateSwapOffers: generateSwapOffers,
    applyDeckSwap: applyDeckSwap,
    getDailySeed: getDailySeed,
    getDailyDateKey: getDailyDateKey,
    swapSetupPieces: swapSetupPieces,
    placeSetupPiece: placeSetupPiece,
    placeSetupStep: placeSetupStep,
    canFinishSetup: canFinishSetup,
    finishSetupTurn: finishSetupTurn,
    removeSetupPiece: removeSetupPiece,
    autoFillSetup: autoFillSetup,
    clearSetup: clearSetup,
    validateSetup: validateSetup,
    confirmSetup: confirmSetup,
    getLegalBoardMoves: getLegalBoardMoves,
    getLegalDeploys: getLegalDeploys,
    executeBoardMove: executeBoardMove,
    executeDeploy: executeDeploy,
    timeoutMatch: timeoutMatch
  };
})(window);
