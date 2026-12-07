/*
 * NeoChess - Serverless WebRTC P2P Transport & Commit-Reveal Helpers
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var ICE_CONFIG = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
  };

  function encodeSignal(obj) {
    var json = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(json)));
  }

  function decodeSignal(str) {
    var clean = String(str || "").trim();
    if (clean.indexOf("#join=") !== -1) {
      clean = decodeURIComponent(clean.split("#join=")[1].split("&")[0]);
    }
    var json = decodeURIComponent(escape(atob(clean)));
    return JSON.parse(json);
  }

  // Pure-JS SHA-256 fallback so Commit-Reveal works on file:// where crypto.subtle may be absent.
  function sha256HexSync(asciiStr) {
    var bytes = unescape(encodeURIComponent(asciiStr));
    var words = [];
    for (var i = 0; i < bytes.length; i++) {
      words[i >> 2] |= (bytes.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    }
    var bitLen = bytes.length * 8;
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

    for (var offset = 0; offset < words.length; offset += 16) {
      var w = new Array(64);
      for (var t = 0; t < 16; t++) w[t] = words[offset + t] | 0;
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = rotr(w[t2 - 15], 7) ^ rotr(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
        var s1 = rotr(w[t2 - 2], 17) ^ rotr(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var j = 0; j < 64; j++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + K[j] + w[j]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }

    return H.map(function (val) {
      return ("00000000" + (val >>> 0).toString(16)).slice(-8);
    }).join("");
  }

  function generateSalt() {
    var arr = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
    }
    var hex = "";
    for (var j = 0; j < arr.length; j++) {
      hex += ("0" + arr[j].toString(16)).slice(-2);
    }
    return hex;
  }

  function canonicalSetupString(color, placements, reserve, salt) {
    var sortedPlacements = placements.slice().sort(function (a, b) {
      return a.r !== b.r ? a.r - b.r : a.c - b.c;
    });
    var sortedReserve = reserve.slice().sort();
    return JSON.stringify({
      color: color,
      placements: sortedPlacements,
      reserve: sortedReserve,
      salt: salt
    });
  }

  function hashSetupCommitment(color, placements, reserve, salt) {
    return sha256HexSync(canonicalSetupString(color, placements, reserve, salt));
  }

  function waitForIceComplete(pc, timeoutMs) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === "complete") {
        resolve();
        return;
      }
      var done = false;
      var timer = setTimeout(function () {
        if (!done) {
          done = true;
          resolve();
        }
      }, timeoutMs || 2500);

      pc.addEventListener("icegatheringstatechange", function () {
        if (!done && pc.iceGatheringState === "complete") {
          done = true;
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }

  function createP2PSession(handlers) {
    var pc = null;
    var channel = null;
    var role = null; // "w" (host) | "b" (guest)

    function cleanup() {
      if (channel) {
        try { channel.close(); } catch (e) {}
        channel = null;
      }
      if (pc) {
        try { pc.close(); } catch (e) {}
        pc = null;
      }
      role = null;
    }

    function wireChannel(dc) {
      channel = dc;
      dc.onopen = function () {
        if (handlers.onOpen) handlers.onOpen(role);
      };
      dc.onclose = function () {
        if (handlers.onClose) handlers.onClose();
      };
      dc.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (handlers.onMessage) handlers.onMessage(msg);
        } catch (e) {}
      };
    }

    function createHostInvite() {
      cleanup();
      role = "w";
      pc = new RTCPeerConnection(ICE_CONFIG);
      var dc = pc.createDataChannel("neochess", { ordered: true });
      wireChannel(dc);

      return pc.createOffer().then(function (offer) {
        return pc.setLocalDescription(offer);
      }).then(function () {
        return waitForIceComplete(pc, 2500);
      }).then(function () {
        return encodeSignal({
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp
        });
      });
    }

    function acceptHostInvite(inviteToken) {
      cleanup();
      role = "b";
      var remoteDesc = decodeSignal(inviteToken);
      pc = new RTCPeerConnection(ICE_CONFIG);
      pc.ondatachannel = function (ev) {
        wireChannel(ev.channel);
      };

      return pc.setRemoteDescription(new RTCSessionDescription(remoteDesc)).then(function () {
        return pc.createAnswer();
      }).then(function (answer) {
        return pc.setLocalDescription(answer);
      }).then(function () {
        return waitForIceComplete(pc, 2500);
      }).then(function () {
        return encodeSignal({
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp
        });
      });
    }

    function applyGuestReply(replyToken) {
      if (!pc) return Promise.reject(new Error("No peer connection"));
      var remoteDesc = decodeSignal(replyToken);
      return pc.setRemoteDescription(new RTCSessionDescription(remoteDesc));
    }

    function send(payload) {
      if (channel && channel.readyState === "open") {
        channel.send(JSON.stringify(payload));
        return true;
      }
      return false;
    }

    function isConnected() {
      return Boolean(channel && channel.readyState === "open");
    }

    function getRole() {
      return role;
    }

    return {
      createHostInvite: createHostInvite,
      acceptHostInvite: acceptHostInvite,
      applyGuestReply: applyGuestReply,
      send: send,
      isConnected: isConnected,
      getRole: getRole,
      cleanup: cleanup
    };
  }

  global.NeoChessP2P = {
    createP2PSession: createP2PSession,
    generateSalt: generateSalt,
    hashSetupCommitment: hashSetupCommitment
  };
})(window);
