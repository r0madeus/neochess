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
      soundOn: "SFX: ON",
      soundOff: "SFX: OFF",
      modeHotseat: "Hotseat",
      modeOnline: "Online P2P",
      onlineTitle: "ONLINE P2P MATCH",
      onlineDesc: "Direct browser-to-browser connection. No server or account required.",
      hostMatch: "Host Match (White)",
      joinMatch: "Join Match (Black)",
      inviteCodeLabel: "1. Send this Invite Link (or code) to your opponent:",
      pasteInviteLabel: "1. Paste Invite Code from Host:",
      pasteReplyLabel: "2. Paste opponent's Reply Code:",
      replyCodeLabel: "2. Send this Reply Code back to Host:",
      createInviteBtn: "Generate Invite Code",
      acceptInviteBtn: "Generate Reply Code",
      connectReplyBtn: "Connect",
      copyCode: "Copy",
      copyLink: "Copy Link",
      copied: "Copied",
      p2pIdle: "Offline",
      p2pGathering: "Gathering network path...",
      p2pWaitingReply: "Waiting for Reply Code",
      p2pConnected: "Connected",
      p2pError: "Connection failed or invalid code.",
      p2pTamperError: "Setup verification failed: opponent data mismatch.",
      waitingOpponentSetup: "Setup locked. Waiting for opponent...",
      waitingOpponentMove: "Waiting for opponent's move...",
      youAreWhite: "You: White",
      youAreBlack: "You: Black",
      phaseSetupWhite: "SETUP // WHITE",
      phaseSetupBlack: "SETUP // BLACK",
      phasePrivacy: "HAND OFF DEVICE",
      phasePlay: "IN PLAY",
      phaseOver: "MATCH OVER",
      turnWhite: "White to move",
      turnBlack: "Black to move",
      setupHint: "Drag or click pieces onto your back 2 rows. Keep up to 2 non-King pieces in reserve.",
      clickSquareToPlace: "Click or drag onto a highlighted setup square.",
      confirmWhiteSetup: "Lock White Setup",
      confirmBlackSetup: "Lock Black Setup & Start",
      confirmOnlineSetup: "Lock Setup",
      autoFillSetup: "Auto-Place",
      clearSetup: "Clear",
      privacyTitle: "Pass Device to Black",
      privacyDesc: "White's setup and reserve are hidden. Hand the device to Black to arrange their pieces.",
      revealBlackSetup: "Start Black Setup",
      deckLabel: "MIRRORED DECK",
      reserveLabel: "RESERVE",
      opponentReserveLabel: "OPPONENT RESERVE",
      reserveHint: "Click or drag a reserve piece onto an empty square in your back 2 rows (uses turn).",
      noReserve: "None",
      hiddenCount: "{n} hidden",
      checkBanner: "CHECK",
      checkmateWhite: "CHECKMATE — WHITE WINS",
      checkmateBlack: "CHECKMATE — BLACK WINS",
      stalemate: "STALEMATE — DRAW",
      insufficient: "INSUFFICIENT MATERIAL — DRAW",
      revealCheckNote: "Black starts first to resolve check from blind setup.",
      kingRequired: "King must be placed on the board.",
      maxReserveError: "At most {n} pieces can remain in reserve.",
      promoteTitle: "Promote Pawn",
      mergeTitle: "Merge Pawns (R / B / N)",
      mutationLabel: "RULE",
      mut_DEPLOY_MID: "Forward Deploy — Reserve pieces can also deploy onto the middle 2 rows.",
      mut_PAWN_RETREAT: "Nimble Pawns — Pawns may also step 1 square straight backward.",
      mut_ROYAL_SWAP: "Royal Swap — Once per match, your King can swap with an adjacent friendly piece.",
      mut_OPEN_RESERVE: "Deep Reserve — Up to 3 non-King pieces may be kept in reserve.",
      moveHistory: "LOG",
      moveDeploy: "Deploy {piece} -> {sq}",
      moveMerge: "Merge {from}+{to} -> {piece}",
      moveSwap: "Swap {from}<->{to}",
      pieceK: "King",
      pieceQ: "Queen",
      pieceR: "Rook",
      pieceB: "Bishop",
      pieceN: "Knight",
      pieceP: "Pawn",
      seedLabel: "SEED"
    },
    tr: {
      appTitle: "NEOCHESS",
      appSubtitle: "6x6 AYNA DESTE // GİZLİ DİZİLİM",
      newMatch: "Yeni Maç",
      langToggle: "EN",
      soundOn: "SES: AÇIK",
      soundOff: "SES: KAPALI",
      modeHotseat: "Aynı Cihaz",
      modeOnline: "Online PvP",
      onlineTitle: "ONLINE P2P MAÇ",
      onlineDesc: "Sunucusuz ve hesapsız, tarayıcıdan tarayıcıya doğrudan bağlantı.",
      hostMatch: "Maç Kur (Beyaz)",
      joinMatch: "Maça Katıl (Siyah)",
      inviteCodeLabel: "1. Bu Davet Linkini (veya kodu) rakibine gönder:",
      pasteInviteLabel: "1. Kurucudan gelen Davet Kodunu yapıştır:",
      pasteReplyLabel: "2. Rakibin Yanıt Kodunu yapıştır:",
      replyCodeLabel: "2. Bu Yanıt Kodunu kurucuya geri gönder:",
      createInviteBtn: "Davet Kodu Üret",
      acceptInviteBtn: "Yanıt Kodu Üret",
      connectReplyBtn: "Bağlan",
      copyCode: "Kopyala",
      copyLink: "Linki Kopyala",
      copied: "Kopyalandı",
      p2pIdle: "Çevrimdışı",
      p2pGathering: "Ağ yolu hazırlanıyor...",
      p2pWaitingReply: "Yanıt Kodu bekleniyor",
      p2pConnected: "Bağlandı",
      p2pError: "Bağlantı başarısız veya kod geçersiz.",
      p2pTamperError: "Dizilim doğrulaması başarısız: rakip verisi uyuşmuyor.",
      waitingOpponentSetup: "Dizilimin kilitlendi. Rakip bekleniyor...",
      waitingOpponentMove: "Rakibin hamlesi bekleniyor...",
      youAreWhite: "Sen: Beyaz",
      youAreBlack: "Sen: Siyah",
      phaseSetupWhite: "DİZİLİM // BEYAZ",
      phaseSetupBlack: "DİZİLİM // SİYAH",
      phasePrivacy: "CİHAZI DEVRET",
      phasePlay: "OYUNDA",
      phaseOver: "MAÇ BİTTİ",
      turnWhite: "Sıra Beyazda",
      turnBlack: "Sıra Siyahta",
      setupHint: "Taşları arka 2 sırana sürükle veya tıkla. En fazla 2 taş (Şah hariç) yedekte kalabilir.",
      clickSquareToPlace: "İşaretli dizilim karesine tıkla veya sürükle.",
      confirmWhiteSetup: "Beyaz Dizilimi Kilitle",
      confirmBlackSetup: "Siyah Dizilimi Kilitle ve Başla",
      confirmOnlineSetup: "Dizilimi Kilitle",
      autoFillSetup: "Otomatik Diz",
      clearSetup: "Temizle",
      privacyTitle: "Cihazı Siyaha Ver",
      privacyDesc: "Beyazın dizilimi ve yedekleri gizlendi. Siyah kendi taşlarını dizmek için devralabilir.",
      revealBlackSetup: "Siyah Dizilimine Geç",
      deckLabel: "AYNA DESTE",
      reserveLabel: "YEDEK TAŞLAR",
      opponentReserveLabel: "RAKİP YEDEK",
      reserveHint: "Yedek taşı arka 2 sırandaki boş kareye tıkla veya sürükle (hamle yerine geçer).",
      noReserve: "Yok",
      hiddenCount: "{n} gizli",
      checkBanner: "ŞAH",
      checkmateWhite: "MAT — BEYAZ KAZANDI",
      checkmateBlack: "MAT — SİYAH KAZANDI",
      stalemate: "PAT — BERABERE",
      insufficient: "YETERSİZ TAŞ — BERABERE",
      revealCheckNote: "Gizli dizilim sonrası şah altında olduğu için ilk hamle Siyahın.",
      kingRequired: "Şah tahtaya yerleştirilmelidir.",
      maxReserveError: "En fazla {n} taş yedekte kalabilir.",
      promoteTitle: "Piyon Terfisi",
      mergeTitle: "İki Piyonu Birleştir (K / F / A)",
      mutationLabel: "MUTASYON",
      mut_DEPLOY_MID: "İleri İniş — Yedek taşlar orta 2 sıraya da inebilir.",
      mut_PAWN_RETREAT: "Çevik Piyonlar — Piyonlar geriye doğru da 1 kare yürüyebilir.",
      mut_ROYAL_SWAP: "Kraliyet Takası — Maçta 1 kez Şah, bitişik kendi taşıyla yer değiştirebilir.",
      mut_OPEN_RESERVE: "Geniş Yedek — Dizilimde en fazla 3 taş (Şah hariç) yedekte kalabilir.",
      moveHistory: "KAYIT",
      moveDeploy: "İniş {piece} -> {sq}",
      moveMerge: "Birleş {from}+{to} -> {piece}",
      moveSwap: "Takas {from}<->{to}",
      pieceK: "Şah",
      pieceQ: "Vezir",
      pieceR: "Kale",
      pieceB: "Fil",
      pieceN: "At",
      pieceP: "Piyon",
      seedLabel: "TOHUM"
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
