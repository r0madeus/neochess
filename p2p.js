/*
 * NeoChess - Serverless WebRTC P2P Transport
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
    var json = decodeURIComponent(escape(atob(clean)));
    return JSON.parse(json);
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
    createP2PSession: createP2PSession
  };
})(window);
