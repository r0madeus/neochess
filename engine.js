/*
 * NeoChess - 6x6 Mirrored-Deck & Blind-Setup Chess Engine
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var ROWS = 6;
  var COLS = 6;
  var MAX_RESERVE = 2;
  var WHITE = "w";
  var BLACK = "b";
  var FILES = ["a", "b", "c", "d", "e", "f"];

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

  function isSetupRow(color, r) {
    if (color === WHITE) {
      return r === 4 || r === 5;
    }
    return r === 0 || r === 1;
  }

  function coordToAlgebraic(r, c) {
    return FILES[c] + String(ROWS - r);
  }

  /**
   * Generates a mirrored deck of 8 pieces (1 King + 7 variable pieces).
   * Guarantees at least one mating-capable heavy/minor piece or pawn mix.
   */
  function generateMirroredDeck(seedInput) {
    var seed = typeof seedInput === "number" ? seedInput >>> 0 : (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    var rng = mulberry32(seed);

    var counts = { K: 1, Q: 0, R: 0, B: 0, N: 0, P: 0 };
    var pool = ["Q", "R", "R", "B", "B", "N", "N", "N", "P", "P", "P", "P"];
    var deck = ["K"];

    // Guarantee at least 1 heavy or 2 minor pieces so checkmate is achievable.
    var starterRoll = rng();
    if (starterRoll < 0.35) {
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

    var safety = 0;
    while (deck.length < 8 && safety < 100) {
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

    var order = { K: 0, Q: 1, R: 2, B: 3, N: 4, P: 5 };
    deck.sort(function (a, b) {
      return order[a] - order[b];
    });

    return {
      seed: seed,
      pieces: deck
    };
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

  function isSquareAttacked(board, targetR, targetC, byColor) {
    // Pawns
    var pawnDir = byColor === WHITE ? -1 : 1;
    var pr = targetR - pawnDir;
    if (isInside(pr, targetC - 1)) {
      var p1 = board[pr][targetC - 1];
      if (p1 && p1.color === byColor && p1.type === "P") return true;
    }
    if (isInside(pr, targetC + 1)) {
      var p2 = board[pr][targetC + 1];
      if (p2 && p2.color === byColor && p2.type === "P") return true;
    }

    // Knights
    var knightD = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (var i = 0; i < knightD.length; i++) {
      var nr = targetR + knightD[i][0];
      var nc = targetC + knightD[i][1];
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
        var kc = targetC + dc;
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
      var c = targetC + ortho[o][1];
      while (isInside(r, c)) {
        var op = board[r][c];
        if (op) {
          if (op.color === byColor && (op.type === "R" || op.type === "Q")) return true;
          break;
        }
        r += ortho[o][0];
        c += ortho[o][1];
      }
    }

    // Diagonal rays (Bishop / Queen)
    var diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (var d = 0; d < diag.length; d++) {
      var rr = targetR + diag[d][0];
      var cc = targetC + diag[d][1];
      while (isInside(rr, cc)) {
        var dp = board[rr][cc];
        if (dp) {
          if (dp.color === byColor && (dp.type === "B" || dp.type === "Q")) return true;
          break;
        }
        rr += diag[d][0];
        cc += diag[d][1];
      }
    }

    return false;
  }

  function isInCheck(board, color) {
    var king = findKing(board, color);
    if (!king) return false;
    var enemy = color === WHITE ? BLACK : WHITE;
    return isSquareAttacked(board, king.r, king.c, enemy);
  }

  function getPseudoMovesForPiece(board, r, c) {
    var piece = board[r][c];
    if (!piece) return [];
    var moves = [];
    var color = piece.color;
    var enemy = color === WHITE ? BLACK : WHITE;

    function addSlide(dirs) {
      for (var i = 0; i < dirs.length; i++) {
        var nr = r + dirs[i][0];
        var nc = c + dirs[i][1];
        while (isInside(nr, nc)) {
          var target = board[nr][nc];
          if (!target) {
            moves.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          } else {
            if (target.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, capture: true });
            }
            break;
          }
          nr += dirs[i][0];
          nc += dirs[i][1];
        }
      }
    }

    if (piece.type === "P") {
      var dir = color === WHITE ? -1 : 1;
      var fwdR = r + dir;
      if (isInside(fwdR, c) && !board[fwdR][c]) {
        moves.push({ fromR: r, fromC: c, toR: fwdR, toC: c });
      }
      var capCols = [c - 1, c + 1];
      for (var k = 0; k < capCols.length; k++) {
        var cc = capCols[k];
        if (isInside(fwdR, cc) && board[fwdR][cc] && board[fwdR][cc].color === enemy) {
          moves.push({ fromR: r, fromC: c, toR: fwdR, toC: cc, capture: true });
        }
      }
    } else if (piece.type === "N") {
      var jumps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];
      for (var j = 0; j < jumps.length; j++) {
        var jr = r + jumps[j][0];
        var jc = c + jumps[j][1];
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
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var kr = r + dr;
          var kc = c + dc;
          if (isInside(kr, kc)) {
            var kt = board[kr][kc];
            if (!kt || kt.color === enemy) {
              moves.push({ fromR: r, fromC: c, toR: kr, toC: kc, capture: Boolean(kt) });
            }
          }
        }
      }
    }

    return moves;
  }

  function applyBoardMove(board, move, promotionType) {
    var next = cloneBoard(board);
    var moving = next[move.fromR][move.fromC];
    next[move.fromR][move.fromC] = null;
    var finalType = moving.type;
    if (moving.type === "P" && (move.toR === 0 || move.toR === ROWS - 1)) {
      finalType = promotionType || "Q";
    }
    next[move.toR][move.toC] = { color: moving.color, type: finalType };
    return next;
  }

  function getLegalBoardMoves(board, color) {
    var legal = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = board[r][c];
        if (!p || p.color !== color) continue;
        var pseudo = getPseudoMovesForPiece(board, r, c);
        for (var i = 0; i < pseudo.length; i++) {
          var m = pseudo[i];
          var target = board[m.toR][m.toC];
          if (target && target.type === "K") continue;
          var nextBoard = applyBoardMove(board, m, "Q");
          if (!isInCheck(nextBoard, color)) {
            legal.push(m);
          }
        }
      }
    }
    return legal;
  }

  function getLegalDeploys(board, color, reserve) {
    if (!reserve || reserve.length === 0) return [];
    var deploys = [];
    var seenTypes = {};
    for (var i = 0; i < reserve.length; i++) {
      var type = reserve[i];
      if (seenTypes[type]) continue;
      seenTypes[type] = true;
      for (var r = 0; r < ROWS; r++) {
        if (!isSetupRow(color, r)) continue;
        for (var c = 0; c < COLS; c++) {
          if (board[r][c]) continue;
          var next = cloneBoard(board);
          next[r][c] = { color: color, type: type };
          if (!isInCheck(next, color)) {
            deploys.push({ reserveIndex: i, type: type, toR: r, toC: c });
          }
        }
      }
    }
    return deploys;
  }

  function hasInsufficientMaterial(board, reserves) {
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
    var state = {
      seed: generated.seed,
      deck: generated.pieces.slice(),
      phase: "setup_w", // setup_w | privacy | setup_b | play | over
      turn: WHITE,
      board: createEmptyBoard(),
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
      revealCheckNote: false,
      winner: null, // "w" | "b" | "draw" | null
      endReason: null, // "checkmate" | "stalemate" | "insufficient" | null
      history: []
    };
    return state;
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
    var targetReserve = typeof keepReserveCount === "number" ? Math.min(MAX_RESERVE, keepReserveCount) : 1;

    // Ensure King is placed first if still in unplaced
    var kingIdx = pool.indexOf("K");
    var validCells = [];
    for (var r = 0; r < ROWS; r++) {
      if (!isSetupRow(color, r)) continue;
      for (var c = 0; c < COLS; c++) {
        if (!sb[r][c]) validCells.push({ r: r, c: c });
      }
    }
    // Shuffle cells deterministically/randomly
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
    if (state.unplaced[color].length > MAX_RESERVE) return { ok: false, error: "maxReserveError" };
    return { ok: true };
  }

  function confirmSetup(state, color) {
    var check = validateSetup(state, color);
    if (!check.ok) return check;
    state.reserves[color] = state.unplaced[color].slice();
    state.unplaced[color] = [];

    if (color === WHITE) {
      state.phase = "privacy";
      return { ok: true };
    }

    // Merge both blind setups onto the live board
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

    // If Black is in check right on reveal (and White is not), Black moves first to resolve it.
    var whiteInCheck = isInCheck(state.board, WHITE);
    var blackInCheck = isInCheck(state.board, BLACK);
    if (blackInCheck && !whiteInCheck) {
      state.turn = BLACK;
      state.revealCheckNote = true;
    } else {
      state.turn = WHITE;
      state.revealCheckNote = false;
    }

    state.phase = "play";
    evaluateMatchEnd(state);
    return { ok: true };
  }

  function evaluateMatchEnd(state) {
    if (hasInsufficientMaterial(state.board, state.reserves)) {
      state.phase = "over";
      state.winner = "draw";
      state.endReason = "insufficient";
      return;
    }

    var legalMoves = getLegalBoardMoves(state.board, state.turn);
    var legalDeploys = getLegalDeploys(state.board, state.turn, state.reserves[state.turn]);
    if (legalMoves.length === 0 && legalDeploys.length === 0) {
      state.phase = "over";
      if (isInCheck(state.board, state.turn)) {
        state.winner = state.turn === WHITE ? BLACK : WHITE;
        state.endReason = "checkmate";
      } else {
        state.winner = "draw";
        state.endReason = "stalemate";
      }
    }
  }

  function executeBoardMove(state, move, promotionType) {
    if (state.phase !== "play") return false;
    var legal = getLegalBoardMoves(state.board, state.turn);
    var found = null;
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.fromR === move.fromR && m.fromC === move.fromC && m.toR === move.toR && m.toC === move.toC) {
        found = m;
        break;
      }
    }
    if (!found) return false;

    var movingPiece = state.board[found.fromR][found.fromC];
    var isPromo = movingPiece.type === "P" && (found.toR === 0 || found.toR === ROWS - 1);
    var promo = isPromo ? (promotionType || "Q") : null;

    state.board = applyBoardMove(state.board, found, promo);
    var notation =
      (movingPiece.type === "P" ? "" : movingPiece.type) +
      coordToAlgebraic(found.fromR, found.fromC) +
      (found.capture ? "x" : "-") +
      coordToAlgebraic(found.toR, found.toC) +
      (promo ? "=" + promo : "");

    state.history.push({
      color: state.turn,
      kind: "move",
      text: notation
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
    if (!isSetupRow(color, toR) || state.board[toR][toC]) return false;

    var type = reserve[reserveIndex];
    var next = cloneBoard(state.board);
    next[toR][toC] = { color: color, type: type };
    if (isInCheck(next, color)) return false;

    reserve.splice(reserveIndex, 1);
    state.board = next;
    state.history.push({
      color: color,
      kind: "deploy",
      type: type,
      sq: coordToAlgebraic(toR, toC)
    });

    state.turn = color === WHITE ? BLACK : WHITE;
    evaluateMatchEnd(state);
    return true;
  }

  global.NeoChessEngine = {
    ROWS: ROWS,
    COLS: COLS,
    MAX_RESERVE: MAX_RESERVE,
    WHITE: WHITE,
    BLACK: BLACK,
    FILES: FILES,
    coordToAlgebraic: coordToAlgebraic,
    isSetupRow: isSetupRow,
    isInCheck: isInCheck,
    createMatch: createMatch,
    placeSetupPiece: placeSetupPiece,
    removeSetupPiece: removeSetupPiece,
    autoFillSetup: autoFillSetup,
    clearSetup: clearSetup,
    validateSetup: validateSetup,
    confirmSetup: confirmSetup,
    getLegalBoardMoves: getLegalBoardMoves,
    getLegalDeploys: getLegalDeploys,
    executeBoardMove: executeBoardMove,
    executeDeploy: executeDeploy
  };
})(window);
