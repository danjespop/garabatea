// Capa de red. Dos transportes:
//  - PeerJS (WebRTC, producción). Sin servidor propio: el broker público solo empareja.
//  - Local (BroadcastChannel, solo pruebas: añade ?local=1 a la URL de TV y mando).
// Todo en ES5 para que funcione en webOS antiguos.
(function () {
  var C = window.PICTO_CONFIG;
  var useLocal = /[?&]local=1/.test(location.search);

  function rid(n, alphabet) {
    var s = '';
    for (var i = 0; i < n; i++) s += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return s;
  }
  var ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  function peerOpts() {
    var o = { debug: 1 };
    for (var k in C.PEER) if (C.PEER.hasOwnProperty(k)) o[k] = C.PEER[k];
    return o;
  }

  // ---------- Local ----------
  function localHost(code, h) {
    var ch = new BroadcastChannel('picto-' + code);
    var conns = {};
    ch.onmessage = function (e) {
      var d = e.data;
      if (d.to !== 'host') return;
      var c = conns[d.from];
      if (!c) {
        c = conns[d.from] = {
          id: d.from,
          send: function (m) { ch.postMessage({ to: d.from, m: m }); },
          close: function () {}
        };
        if (h.onConnect) h.onConnect(c);
      }
      if (d.bye) { if (h.onClose) h.onClose(c); delete conns[d.from]; return; }
      h.onMessage(c, d.m);
    };
    setTimeout(function () { if (h.onReady) h.onReady(); }, 0);
    return { destroy: function () { ch.close(); } };
  }
  function localClient(code, h) {
    var id = rid(8, 'abcdefghijkl');
    var ch = new BroadcastChannel('picto-' + code);
    ch.onmessage = function (e) { if (e.data.to === id) h.onMessage(e.data.m); };
    window.addEventListener('beforeunload', function () { ch.postMessage({ to: 'host', from: id, bye: 1 }); });
    setTimeout(function () { if (h.onOpen) h.onOpen(); }, 0);
    return {
      send: function (m) { ch.postMessage({ to: 'host', from: id, m: m }); },
      close: function () { ch.close(); }
    };
  }

  // ---------- PeerJS ----------
  function peerHost(code, h) {
    var peer = new Peer(C.ID_PREFIX + code, peerOpts());
    peer.on('open', function () { if (h.onReady) h.onReady(); });
    peer.on('error', function (e) { if (h.onError) h.onError(e); });
    peer.on('disconnected', function () { try { peer.reconnect(); } catch (e) {} });
    peer.on('connection', function (dc) {
      var c = {
        id: dc.connectionId,
        send: function (m) { if (dc.open) dc.send(m); },
        close: function () { dc.close(); }
      };
      dc.on('open', function () { if (h.onConnect) h.onConnect(c); });
      dc.on('data', function (m) { h.onMessage(c, m); });
      dc.on('close', function () { if (h.onClose) h.onClose(c); });
      dc.on('error', function () { if (h.onClose) h.onClose(c); });
    });
    return { destroy: function () { peer.destroy(); } };
  }
  function peerClient(code, h) {
    var peer = new Peer(undefined, peerOpts());
    var dc = null;
    peer.on('open', function () {
      dc = peer.connect(C.ID_PREFIX + code, { reliable: true, serialization: 'json' });
      dc.on('open', function () { if (h.onOpen) h.onOpen(); });
      dc.on('data', function (m) { h.onMessage(m); });
      dc.on('close', function () { if (h.onClose) h.onClose(); });
      dc.on('error', function (e) { if (h.onError) h.onError(e); });
    });
    peer.on('error', function (e) { if (h.onError) h.onError(e); });
    return {
      send: function (m) { if (dc && dc.open) dc.send(m); },
      close: function () { try { peer.destroy(); } catch (e) {} }
    };
  }

  window.PictoNet = {
    // 8 caracteres (~40 bits): no se puede adivinar por fuerza bruta mientras la sala está abierta
    newRoomCode: function () { return rid(8, ROOM_ALPHABET); },
    // handlers: onReady, onError, onConnect(conn), onMessage(conn,msg), onClose(conn)
    host: function (code, handlers) { return (useLocal ? localHost : peerHost)(code, handlers); },
    // handlers: onOpen, onMessage(msg), onClose, onError
    client: function (code, handlers) { return (useLocal ? localClient : peerClient)(code, handlers); },
    isLocal: useLocal
  };
})();
