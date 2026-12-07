/*
 * NeoChess - Localizable UI dictionary (TR / EN)
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var TRANSLATIONS = {
    en: {
      appTitle: "NEOCHESS",
      appSubtitle: "6x6 MIRRORED DECK // BLIND SETUP",
      newMatch: "New Match",
      langToggle: "TR",
      phaseSetupWhite: "SETUP // WHITE",
      phaseSetupBlack: "SETUP // BLACK",
      phasePrivacy: "HAND OFF DEVICE",
      phasePlay: "IN PLAY",
      phaseOver: "MATCH OVER",
      turnWhite: "White to move",
      turnBlack: "Black to move",
      setupHint: "Place your King and pieces on your back 2 rows. Leave up to 2 non-King pieces in reserve.",
      clickSquareToPlace: "Select a piece from your deck, then click a highlighted setup square.",
      clickBoardToReturn: "Click a placed piece on your setup zone to return it to your deck.",
      confirmWhiteSetup: "Lock White Setup",
      confirmBlackSetup: "Lock Black Setup & Start",
      autoFillSetup: "Auto-Place",
      clearSetup: "Clear",
      privacyTitle: "Pass Device to Black",
      privacyDesc: "White's setup and reserve are hidden. Hand the device to Black to arrange their pieces.",
      revealBlackSetup: "Start Black Setup",
      deckLabel: "MIRRORED DECK",
      reserveLabel: "RESERVE",
      opponentReserveLabel: "OPPONENT RESERVE",
      reserveHint: "Click a reserve piece, then click an empty square in your back 2 rows to deploy (uses turn).",
      noReserve: "None",
      hiddenCount: "{n} hidden",
      checkBanner: "CHECK",
      checkmateWhite: "CHECKMATE — WHITE WINS",
      checkmateBlack: "CHECKMATE — BLACK WINS",
      stalemate: "STALEMATE — DRAW",
      insufficient: "INSUFFICIENT MATERIAL — DRAW",
      revealCheckNote: "Black starts first to resolve check from blind setup.",
      kingRequired: "King must be placed on the board.",
      maxReserveError: "At most 2 pieces can remain in reserve.",
      promoteTitle: "Promote Pawn",
      moveHistory: "LOG",
      moveDeploy: "Deploy {piece} -> {sq}",
      pieceK: "King",
      pieceQ: "Queen",
      pieceR: "Rook",
      pieceB: "Bishop",
      pieceN: "Knight",
      pieceP: "Pawn",
      seedLabel: "SEED",
      copySeed: "Copy",
      copied: "Copied"
    },
    tr: {
      appTitle: "NEOCHESS",
      appSubtitle: "6x6 AYNA DESTE // GIZLI DIZILIM",
      newMatch: "Yeni Mac",
      langToggle: "EN",
      phaseSetupWhite: "DIZILIM // BEYAZ",
      phaseSetupBlack: "DIZILIM // SIYAH",
      phasePrivacy: "CIHAZI DEVRET",
      phasePlay: "OYUNDA",
      phaseOver: "MAC BITTI",
      turnWhite: "Sira Beyazda",
      turnBlack: "Sira Siyahta",
      setupHint: "Sahini ve taslarini arka 2 sirana diz. En fazla 2 tas (Sah haric) yedekte kalabilir.",
      clickSquareToPlace: "Desteden bir tas sec, sonra isaretli dizilim karesine tikla.",
      clickBoardToReturn: "Dizilimdeki bir tasa tiklayarak desteye geri alabilirsin.",
      confirmWhiteSetup: "Beyaz Dizilimi Kilitle",
      confirmBlackSetup: "Siyah Dizilimi Kilitle ve Basla",
      autoFillSetup: "Otomatik Diz",
      clearSetup: "Temizle",
      privacyTitle: "Cihazi Siyaha Ver",
      privacyDesc: "Beyazin dizilimi ve yedekleri gizlendi. Siyah kendi taslarini dizmek icin devralabilir.",
      revealBlackSetup: "Siyah Dizilimine Gec",
      deckLabel: "AYNA DESTE",
      reserveLabel: "YEDEK TASLAR",
      opponentReserveLabel: "RAKIP YEDEK",
      reserveHint: "Yedekten bir tas secip kendi arka 2 sirandaki bos kareye inebilirsin (hamle yerine gecer).",
      noReserve: "Yok",
      hiddenCount: "{n} gizli",
      checkBanner: "SAH",
      checkmateWhite: "MAT — BEYAZ KAZANDI",
      checkmateBlack: "MAT — SIYAH KAZANDI",
      stalemate: "PAT — BERABERE",
      insufficient: "YETERSIZ TAS — BERABERE",
      revealCheckNote: "Gizli dizilim sonrasi sah altinda oldugu icin ilk hamle Siyahin.",
      kingRequired: "Sah tahtaya yerlestirilmelidir.",
      maxReserveError: "En fazla 2 tas yedekte kalabilir.",
      promoteTitle: "Piyon Terfisi",
      moveHistory: "KAYIT",
      moveDeploy: "Inis {piece} -> {sq}",
      pieceK: "Sah",
      pieceQ: "Vezir",
      pieceR: "Kale",
      pieceB: "Fil",
      pieceN: "At",
      pieceP: "Piyon",
      seedLabel: "TOHUM",
      copySeed: "Kopyala",
      copied: "Kopyalandi"
    }
  };

  function createI18n(initialLang) {
    var lang = TRANSLATIONS[initialLang] ? initialLang : "tr";
    return {
      getLang: function () {
        return lang;
      },
      setLang: function (nextLang) {
        if (TRANSLATIONS[nextLang]) {
          lang = nextLang;
        }
      },
      t: function (key, params) {
        var dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
        var text = dict[key] || TRANSLATIONS.en[key] || key;
        if (params) {
          Object.keys(params).forEach(function (k) {
            text = text.replace("{" + k + "}", String(params[k]));
          });
        }
        return text;
      }
    };
  }

  global.NeoChessI18n = {
    createI18n: createI18n,
    TRANSLATIONS: TRANSLATIONS
  };
})(window);
