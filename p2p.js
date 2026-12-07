/*
 * NeoChess - Serverless WebRTC P2P Transport + Zero-Dep MQTT WebSocket Signaling
 * Copyright (C) 2026 r0madeus
 * Licensed under GNU GPLv3.
 */
(function (global) {
  "use strict";

  var ICE_CONFIG = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
  };

  var RELAY_URLS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
    "wss://test.mosquitto.org:8081/mqtt"
  ];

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

  function utf8Bytes(str) {
    var bin = unescape(encodeURIComponent(str));
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function bytesToUtf8(arr) {
    var bin = "";
    for (var i = 0; i < arr.length; i++) {
      bin += String.fromCharCode(arr[i]);
    }
    return decodeURIComponent(escape(bin));
  }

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

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return out;
  }

  function bytesToBase64(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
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

  function generateRoomCode() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var code = "";
    for (var i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function canonicalSetupString(color, placements, reserve, salt, swapOpt) {
    var sortedPlacements = placements.slice().sort(function (a, b) {
      return a.r !== b.r ? a.r - b.r : a.c - b.c;
    });
    var sortedReserve = reserve.slice().sort();
    return JSON.stringify({
      color: color,
      placements: sortedPlacements,
      reserve: sortedReserve,
      swap: swapOpt || null,
      salt: salt
    });
  }

  function hashSetupCommitment(color, placements, reserve, salt, swapOpt) {
    return sha256HexSync(canonicalSetupString(color, placements, reserve, salt, swapOpt));
  }

  // Encrypt/Decrypt signaling SDP payloads using room code (AES-GCM when crypto.subtle exists)
  function deriveAesKey(roomCode) {
    var raw = hexToBytes(sha256HexSync("neochess-aes:" + roomCode));
    return global.crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }

  function encryptSignalPayload(roomCode, obj) {
    var plainBytes = utf8Bytes(JSON.stringify(obj));
    if (global.crypto && global.crypto.subtle) {
      var iv = new Uint8Array(12);
      global.crypto.getRandomValues(iv);
      return deriveAesKey(roomCode).then(function (key) {
        return global.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plainBytes);
      }).then(function (cipherBuf) {
        return {
          v: 1,
          iv: bytesToBase64(iv),
          ct: bytesToBase64(new Uint8Array(cipherBuf))
        };
      });
    }
    // Fallback stream XOR for insecure file:// testing
    var nonce = generateSalt();
    var out = new Uint8Array(plainBytes.length);
    var stream = [];
    var blk = 0;
    while (stream.length < plainBytes.length) {
      var h = hexToBytes(sha256HexSync(roomCode + ":" + nonce + ":" + blk));
      for (var i = 0; i < h.length; i++) stream.push(h[i]);
      blk++;
    }
    for (var j = 0; j < plainBytes.length; j++) out[j] = plainBytes[j] ^ stream[j];
    return Promise.resolve({ v: 0, n: nonce, ct: bytesToBase64(out) });
  }

  function decryptSignalPayload(roomCode, env) {
    if (env.v === 1 && global.crypto && global.crypto.subtle) {
      var iv = base64ToBytes(env.iv);
      var ct = base64ToBytes(env.ct);
      return deriveAesKey(roomCode).then(function (key) {
        return global.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ct);
      }).then(function (plainBuf) {
        return JSON.parse(bytesToUtf8(new Uint8Array(plainBuf)));
      });
    }
    if (env.v === 0) {
      var bytes = base64ToBytes(env.ct);
      var stream = [];
      var blk = 0;
      while (stream.length < bytes.length) {
        var h = hexToBytes(sha256HexSync(roomCode + ":" + env.n + ":" + blk));
        for (var i = 0; i < h.length; i++) stream.push(h[i]);
        blk++;
      }
      var out = new Uint8Array(bytes.length);
      for (var j = 0; j < bytes.length; j++) out[j] = bytes[j] ^ stream[j];
      return Promise.resolve(JSON.parse(bytesToUtf8(out)));
    }
    return Promise.reject(new Error("Unsupported signal cipher"));
  }

  // Minimal MQTT 3.1.1 over WebSocket framing (CONNECT, SUBSCRIBE, PUBLISH)
  function mqttEncodeRemLen(len) {
    var out = [];
    do {
      var digit = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) digit |= 0x80;
      out.push(digit);
    } while (len > 0);
    return out;
  }

  function mqttUtf8Field(str) {
    var b = utf8Bytes(str);
    return [(b.length >> 8) & 0xff, b.length & 0xff].concat(Array.prototype.slice.call(b));
  }

  function mqttConnectPacket(clientId) {
    var vh = [0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x3c];
    var pl = mqttUtf8Field(clientId);
    var body = vh.concat(pl);
    return new Uint8Array([0x10].concat(mqttEncodeRemLen(body.length)).concat(body));
  }

  function mqttSubscribePacket(packetId, topic) {
    var vh = [(packetId >> 8) & 0xff, packetId & 0xff];
    var pl = mqttUtf8Field(topic).concat([0x00]);
    var body = vh.concat(pl);
    return new Uint8Array([0x82].concat(mqttEncodeRemLen(body.length)).concat(body));
  }

  function mqttPublishPacket(topic, textPayload) {
    var vh = mqttUtf8Field(topic);
    var pl = Array.prototype.slice.call(utf8Bytes(textPayload));
    var body = vh.concat(pl);
    return new Uint8Array([0x30].concat(mqttEncodeRemLen(body.length)).concat(body));
  }

  function mqttParsePublish(bytes) {
    if (!bytes || bytes.length < 4 || (bytes[0] & 0xf0) !== 0x30) return null;
    var qos = (bytes[0] >> 1) & 0x03;
    var idx = 1;
    var mult = 1;
    var remLen = 0;
    while (idx < bytes.length) {
      var b = bytes[idx++];
      remLen += (b & 0x7f) * mult;
      if ((b & 0x80) === 0) break;
      mult *= 128;
    }
    var varStart = idx;
    if (idx + 2 > bytes.length) return null;
    var topicLen = (bytes[idx] << 8) | bytes[idx + 1];
    idx += 2;
    var topic = bytesToUtf8(bytes.subarray(idx, idx + topicLen));
    idx += topicLen;
    if (qos > 0) idx += 2;
    var end = Math.min(bytes.length, varStart + remLen);
    var payload = bytesToUtf8(bytes.subarray(idx, end));
    return { topic: topic, payload: payload };
  }

  function openMqttTopic(brokerIndex, topic, onMessage) {
    return new Promise(function (resolve, reject) {
      if (brokerIndex >= RELAY_URLS.length) {
        reject(new Error("All signaling relays unavailable"));
        return;
      }
      var url = RELAY_URLS[brokerIndex];
      var settled = false;
      var ws = null;
      var timer = setTimeout(function () {
        if (!settled) {
          settled = true;
          try { if (ws) ws.close(); } catch (e) {}
          openMqttTopic(brokerIndex + 1, topic, onMessage).then(resolve, reject);
        }
      }, 3500);

      try {
        ws = new WebSocket(url, "mqtt");
        ws.binaryType = "arraybuffer";
      } catch (e) {
        clearTimeout(timer);
        openMqttTopic(brokerIndex + 1, topic, onMessage).then(resolve, reject);
        return;
      }

      ws.onopen = function () {
        ws.send(mqttConnectPacket("nc_" + generateSalt().slice(0, 12)));
      };

      ws.onerror = function () {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { ws.close(); } catch (e) {}
          openMqttTopic(brokerIndex + 1, topic, onMessage).then(resolve, reject);
        }
      };

      ws.onmessage = function (ev) {
        var bytes = new Uint8Array(ev.data);
        var pktType = bytes[0] & 0xf0;
        if (pktType === 0x20) {
          if (bytes[3] === 0) {
            ws.send(mqttSubscribePacket(1, topic));
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve({
                publish: function (obj) {
                  if (ws.readyState === 1) {
                    ws.send(mqttPublishPacket(topic, JSON.stringify(obj)));
                  }
                },
                close: function () {
                  try { ws.close(); } catch (e) {}
                }
              });
            }
          } else if (!settled) {
            settled = true;
            clearTimeout(timer);
            try { ws.close(); } catch (e) {}
            openMqttTopic(brokerIndex + 1, topic, onMessage).then(resolve, reject);
          }
        } else if (pktType === 0x30) {
          var parsed = mqttParsePublish(bytes);
          if (parsed && parsed.payload) {
            try {
              onMessage(JSON.parse(parsed.payload));
            } catch (e) {}
          }
        }
      };
    });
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
    var relayHandle = null;
    var clientTag = generateSalt().slice(0, 8);

    function closeRelay() {
      if (relayHandle) {
        relayHandle.close();
        relayHandle = null;
      }
    }

    function cleanup() {
      closeRelay();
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
        closeRelay();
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

    function hostRoom(roomCodeInput) {
      cleanup();
      role = "w";
      var roomCode = String(roomCodeInput || generateRoomCode()).trim().toUpperCase();
      var topic = "neochess/v1/" + sha256HexSync("topic:" + roomCode).slice(0, 24);
      pc = new RTCPeerConnection(ICE_CONFIG);
      var dc = pc.createDataChannel("neochess", { ordered: true });
      wireChannel(dc);

      var offerTokenPromise = pc.createOffer().then(function (offer) {
        return pc.setLocalDescription(offer);
      }).then(function () {
        return waitForIceComplete(pc, 2500);
      }).then(function () {
        return { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
      });

      var answerApplied = false;
      return Promise.all([
        offerTokenPromise,
        openMqttTopic(0, topic, function (msg) {
          if (!msg || msg.from === clientTag) return;
          if (msg.k === "join_req") {
            offerTokenPromise.then(function (desc) {
              return encryptSignalPayload(roomCode, desc);
            }).then(function (enc) {
              if (relayHandle) relayHandle.publish({ k: "offer", from: clientTag, d: enc });
            });
          } else if (msg.k === "answer" && !answerApplied) {
            answerApplied = true;
            decryptSignalPayload(roomCode, msg.d).then(function (ansDesc) {
              return pc.setRemoteDescription(new RTCSessionDescription(ansDesc));
            }).catch(function () {});
          }
        })
      ]).then(function (res) {
        relayHandle = res[1];
        return roomCode;
      });
    }

    function joinRoom(roomCodeInput) {
      cleanup();
      role = "b";
      var roomCode = String(roomCodeInput || "").trim().toUpperCase();
      if (!roomCode) return Promise.reject(new Error("Empty room code"));
      var topic = "neochess/v1/" + sha256HexSync("topic:" + roomCode).slice(0, 24);
      pc = new RTCPeerConnection(ICE_CONFIG);
      pc.ondatachannel = function (ev) {
        wireChannel(ev.channel);
      };

      var offerHandled = false;
      var pingTimer = null;

      return openMqttTopic(0, topic, function (msg) {
        if (!msg || msg.from === clientTag) return;
        if (msg.k === "offer" && !offerHandled) {
          offerHandled = true;
          if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
          decryptSignalPayload(roomCode, msg.d).then(function (offerDesc) {
            return pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
          }).then(function () {
            return pc.createAnswer();
          }).then(function (answer) {
            return pc.setLocalDescription(answer);
          }).then(function () {
            return waitForIceComplete(pc, 2500);
          }).then(function () {
            return encryptSignalPayload(roomCode, {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp
            });
          }).then(function (encAns) {
            if (relayHandle) relayHandle.publish({ k: "answer", from: clientTag, d: encAns });
          }).catch(function () {});
        }
      }).then(function (handle) {
        relayHandle = handle;
        handle.publish({ k: "join_req", from: clientTag });
        pingTimer = setInterval(function () {
          if (offerHandled || !relayHandle) {
            clearInterval(pingTimer);
            pingTimer = null;
            return;
          }
          handle.publish({ k: "join_req", from: clientTag });
        }, 1800);
        return roomCode;
      });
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
      hostRoom: hostRoom,
      joinRoom: joinRoom,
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
    generateRoomCode: generateRoomCode,
    hashSetupCommitment: hashSetupCommitment,
    encryptSignalPayload: encryptSignalPayload,
    decryptSignalPayload: decryptSignalPayload,
    mqttConnectPacket: mqttConnectPacket,
    mqttSubscribePacket: mqttSubscribePacket,
    mqttPublishPacket: mqttPublishPacket,
    mqttParsePublish: mqttParsePublish
  };
})(window);
