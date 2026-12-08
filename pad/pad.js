// Mando de tablet (iPad / cualquier navegador moderno). Se conecta a la TV por WebRTC.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var U = window.PictoUI, esc = U.esc;

  var params = {};
  location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (_, k, v) { params[k] = decodeURIComponent(v); });
  var pid = params.pid || store.get('picto-pid'); // ?pid= solo para pruebas con varias pestañas en un mismo navegador
  if (!pid) { pid = Math.random().toString(36).slice(2, 12); store.set('picto-pid', pid); }
  var room = (params.r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var view = null, client = null, joined = false, lastRx = 0, retryTimer = null;

  // ---------- pantallas ----------
  var SCREENS = ['s-join', 's-lobby', 's-msg', 's-ready', 's-draw', 's-guess', 's-end'];
  function show(id) { SCREENS.forEach(function (s) { $(s).className = $(s).className.replace(/ ?\bon\b/, '') + (s === id ? ' on' : ''); }); if (id === 's-draw') fitCanvas(); }
  var LOCAL_WARN = 'MODO DE PRUEBAS (?local=1): solo conecta con una TV abierta en este mismo navegador. Quita «?local=1» de la dirección.';
  function setStatus(t) { if (!t && PictoNet.isLocal) t = LOCAL_WARN; $('status').textContent = t || ''; $('status').className = 'status' + (t ? ' on' : ''); }
  // mensaje bajo el botón Entrar (siempre visible en la pantalla de entrada)
  function joinMsg(t, info) { $('joinMsg').textContent = t || ''; $('joinMsg').className = 'joinMsg' + (info ? ' info' : ''); }
  var joinTimer = null;
  function msg(title, body, word, emoji) {
    $('msgEmoji').textContent = emoji || '👀';
    $('msgTitle').textContent = title || ''; $('msgBody').textContent = body || ''; $('msgWord').textContent = word || ''; show('s-msg');
  }

  // ---------- conexión ----------
  function send(m) { if (client) client.send(m); }
  function connect() {
    if (client) { try { client.close(); } catch (e) {} client = null; }
    clearTimeout(retryTimer);
    client = PictoNet.client(room, {
      onOpen: function () { lastRx = Date.now(); setStatus(''); joinMsg('Conectado, entrando…', true); send({ t: 'join', pid: pid, name: $('nameIn').value }); },
      onMessage: onMessage,
      onClose: function () { lost(); }, onError: function (e) { lost(e); }
    });
  }
  function lost(e) {
    var type = e && e.type ? e.type : '';
    if (!joined) {
      var m;
      if (type === 'peer-unavailable') m = 'No existe la sala ' + room.slice(0, 4) + '-' + room.slice(4) + '. Mira el código que muestra la TV ahora mismo (cambia si se recarga la página de la TV).';
      else if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') m = 'No llego al servicio de emparejamiento (' + type + '). Comprueba que la tablet tiene internet.';
      else m = 'No consigo conectar con la TV' + (type ? ' (' + type + ')' : '') + '. Reintentando…';
      joinMsg(m);
      show('s-join');
    } else setStatus('Reconectando con la TV…');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 2500);
  }
  setInterval(function () {
    if (!joined) return;
    send({ t: 'ping' });
    if (Date.now() - lastRx > 14000) { lastRx = Date.now(); lost(); }
  }, 4000);

  function onMessage(m) {
    lastRx = Date.now();
    if (m.t === 'welcome') { joined = true; setStatus(''); joinMsg(''); clearTimeout(joinTimer); }
    else if (m.t === 'denied') {
      joined = false; clearTimeout(retryTimer); clearTimeout(joinTimer); if (client) client.close(); client = null; setStatus(''); joinMsg('');
      msg(m.reason === 'full' ? 'Sala llena' : 'La partida ya ha empezado', 'Espera a que termine o pide al anfitrión otra partida.', '', '🚪');
    }
    else if (m.t === 'view') { view = m.v; render(); }
    else if (m.t === 'toast') { $('startErr').textContent = m.text; }
    else if (m.t === 'guessRes') guessFeedback(m);
  }

  // ---------- entrada ----------
  setStatus('');
  $('nameIn').value = store.get('picto-name') || '';
  if (room) $('roomRow').style.display = 'none'; else $('roomIn').value = '';
  $('btnJoin').onclick = function () {
    var n = $('nameIn').value.replace(/^\s+|\s+$/g, '');
    if (!room || $('roomRow').style.display !== 'none') room = $('roomIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '') || room;
    room = room.replace(/[^A-Z0-9]/g, '');
    if (room.length !== 8) { joinMsg('Escribe el código de sala de 8 letras y números que aparece en la TV (por ejemplo ABCD-EFGH).'); $('roomRow').style.display = 'block'; $('roomIn').focus(); return; }
    if (!n) { joinMsg('Escribe tu nombre para entrar.'); $('nameIn').focus(); return; }
    store.set('picto-name', n);
    $('roomLbl').textContent = room;
    joinMsg('Conectando con la sala ' + room.slice(0, 4) + '-' + room.slice(4) + '…', true);
    clearTimeout(joinTimer);
    joinTimer = setTimeout(function () { if (!joined) joinMsg('Sigue sin conectar. Comprueba que la TV muestra el código ' + room.slice(0, 4) + '-' + room.slice(4) + ' y que ambos tenéis internet. Sigo reintentando…'); }, 12000);
    connect();
  };
  (function () {
    var t = 'Garabatea', h = '';
    for (var i = 0; i < t.length; i++) h += '<span style="color:' + U.COLORS[i % U.COLORS.length] + ';--r:' + (i % 2 ? 4 : -4) + 'deg;animation-delay:' + (i * 0.12).toFixed(2) + 's">' + t.charAt(i) + '</span>';
    $('logo').innerHTML = h;
  })();
  show('s-join');

  // ---------- lobby / configuración ----------
  var cfg = null;
  function pushCfg() { cfg.t = 'config'; send(cfg); }
  function markSeg(id, val) {
    var b = $(id).getElementsByTagName('button');
    for (var i = 0; i < b.length; i++) b[i].className = b[i].getAttribute('data-v') === val ? 'sel' : '';
  }
  function bindSeg(id, key) {
    $(id).onclick = function (e) {
      var v = e.target.getAttribute && e.target.getAttribute('data-v');
      if (!v || !cfg) return; cfg[key] = v; markSeg(id, v); pushCfg();
    };
  }
  bindSeg('segMode', 'mode'); bindSeg('segAge', 'age'); bindSeg('segLevel', 'level'); bindSeg('segEnd', 'endOn');
  function bindBool(id, key) {
    $(id).onclick = function (e) {
      var v = e.target.getAttribute && e.target.getAttribute('data-v');
      if (v === null || v === undefined || !cfg) return; cfg[key] = v === '1'; markSeg(id, v); pushCfg();
    };
  }
  bindBool('segBlanks', 'showBlanks'); bindBool('segHints', 'hints');
  $('btnHint').onclick = function () { send({ t: 'hint' }); };
  Array.prototype.forEach.call(document.querySelectorAll('.stepper'), function (st) {
    var b = st.getElementsByTagName('button');
    function bump(d) {
      if (!cfg) return;
      var k = st.getAttribute('data-k'), mn = +st.getAttribute('data-min'), mx = +st.getAttribute('data-max'), inc = +st.getAttribute('data-inc');
      cfg[k] = Math.max(mn, Math.min(mx, cfg[k] + d * inc));
      st.getElementsByTagName('b')[0].textContent = cfg[k]; pushCfg();
    }
    b[0].onclick = function () { bump(-1); };
    b[1].onclick = function () { bump(1); };
  });
  $('btnStart').onclick = function () { $('startErr').textContent = ''; send({ t: 'start' }); };
  $('btnAgain').onclick = function () { send({ t: 'again' }); };

  var LV = { facil: 'fácil', media: 'media', dificil: 'difícil', mixta: 'mezcla' };
  function renderLobby(v) {
    var h = '', i;
    for (i = 0; i < v.players.length; i++) h += '<li class="' + (v.players[i].connected ? '' : 'off') + '">' + U.avatar(v.players[i].name, i, 40) + (v.players[i].id === v.hostId ? '👑 ' : '') + esc(v.players[i].name) + '</li>';
    $('plist').innerHTML = h;
    cfg = {}; for (var k in v.config) cfg[k] = v.config[k];
    $('cfgHost').style.display = v.isHost ? 'block' : 'none';
    $('cfgGuest').style.display = v.isHost ? 'none' : 'block';
    var c = v.config;
    if (v.isHost) {
      markSeg('segMode', c.mode); markSeg('segLevel', c.level);
      markSeg('segEnd', c.endOn); markSeg('segBlanks', c.showBlanks ? '1' : '0'); markSeg('segHints', c.hints ? '1' : '0');
      var ag = '';
      for (i = 0; i < v.words.ages.length; i++) ag += '<button data-v="' + v.words.ages[i].id + '">' + esc(v.words.ages[i].name) + '</button>';
      if ($('segAge').getAttribute('data-sig') !== ag) { $('segAge').innerHTML = ag; $('segAge').setAttribute('data-sig', ag); }
      markSeg('segAge', c.age);
      Array.prototype.forEach.call(document.querySelectorAll('.stepper'), function (st) {
        st.getElementsByTagName('b')[0].textContent = c[st.getAttribute('data-k')];
      });
      $('modeNote').textContent = c.mode === 'teams' ?
        'Se forman parejas por orden de llegada (hace falta un número par). Uno dibuja y su compañero adivina; se turnan en cada ronda.' :
        'Uno dibuja y todos los demás deben acertar. La ronda acaba cuando todos aciertan o se acaba el tiempo.';
      var last = Math.max(15, c.seconds - (c.rounds - 1) * c.step);
      $('timeNote').textContent = c.step ? 'El tiempo baja de ' + c.seconds + ' s en la ronda 1 a ' + last + ' s en la ronda ' + c.rounds + ' (mínimo 15 s).' : 'Mismo tiempo en todas las rondas.';
      $('wordNote').textContent = v.words.count + ' palabras disponibles con esta combinación.';
      var err = v.canStart[c.mode];
      $('btnStart').disabled = !!err;
      if (err) $('startErr').textContent = err; else if ($('startErr').textContent.indexOf('Se necesitan') === 0 || $('startErr').textContent.indexOf('Por parejas') === 0) $('startErr').textContent = '';
    } else {
      $('guestNote').textContent = 'Esperando a que ' + (nameOf(v, v.hostId) || 'el anfitrión') + ' empiece la partida. ' +
        (c.mode === 'teams' ? 'Modo por parejas.' : 'Modo individual.') + ' ' + c.rounds + ' rondas de ' + c.seconds + ' s.';
    }
    show('s-lobby');
  }
  function nameOf(v, id) { for (var i = 0; i < v.players.length; i++) if (v.players[i].id === id) return v.players[i].name; return ''; }

  // ---------- lienzo ----------
  var COLORS = ['#111111', '#555b66', '#a0a7b4', '#ffffff', '#7b4a1e', '#c98a4b', '#f5c9a0',
    '#b00020', '#ff3b30', '#ff7a1a', '#ffb300', '#ffe14d', '#c6e03a',
    '#2e9e3f', '#0b6b3a', '#19c9a6', '#00b8d9', '#3ea8ff', '#1457d6',
    '#1b2a8a', '#7a4dff', '#b66dff', '#ff5fb0', '#e0267a', '#ff9aa8'];
  var SIZES = [0.003, 0.007, 0.014, 0.026, 0.045];
  var color = COLORS[0], size = SIZES[1], erasing = false;
  var cv = $('pad'), cx = cv.getContext('2d');
  var strokes = [], cur = null, queue = [], flushT = null;

  (function buildTools() {
    var h = '', i;
    for (i = 0; i < COLORS.length; i++) h += '<button data-c="' + COLORS[i] + '" style="background:' + COLORS[i] + '" class="' + (i === 0 ? 'sel' : '') + '"></button>';
    h += '<button class="era" data-c="eraser">🧽</button>';
    $('colors').innerHTML = h;
    h = '';
    for (i = 0; i < SIZES.length; i++) { var d = 4 + i * 6; h += '<button data-s="' + SIZES[i] + '" class="' + (i === 1 ? 'sel' : '') + '"><i style="width:' + d + 'px;height:' + d + 'px"></i></button>'; }
    $('sizes').innerHTML = h;
  })();
  $('colors').onclick = function (e) {
    var b = e.target.closest ? e.target.closest('button') : e.target; if (!b || !b.getAttribute('data-c')) return;
    var c = b.getAttribute('data-c'); erasing = c === 'eraser'; if (!erasing) color = c;
    Array.prototype.forEach.call($('colors').children, function (x) { x.className = (x === b ? 'sel ' : '') + (x.className.indexOf('era') >= 0 ? 'era' : ''); });
  };
  $('sizes').onclick = function (e) {
    var b = e.target.closest ? e.target.closest('button') : e.target; if (!b || !b.getAttribute('data-s')) return;
    size = parseFloat(b.getAttribute('data-s'));
    Array.prototype.forEach.call($('sizes').children, function (x) { x.className = x === b ? 'sel' : ''; });
  };

  function fitCanvas() {
    var clip = $('clip');
    clip.style.width = '10px'; clip.style.height = '8px'; cv.style.width = '10px'; cv.style.height = '8px'; // medir el hueco libre
    var host = $('canvasHost'), w = host.clientWidth - 24, h = host.clientHeight - 24;
    if (w < 50 || h < 50) return;
    var cw = Math.floor(Math.min(w, h * 4 / 3)), ch = Math.floor(cw * 0.75);
    clip.style.width = cw + 'px'; clip.style.height = ch + 'px'; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    applyZoom();
  }
  // ---- zoom SOLO en el lienzo (la página no se puede ampliar)
  var Z = { z: 1, x: 0, y: 0 }, ptrs = {}, pinch = null, panning = null;
  function applyZoom() {
    var cw = parseFloat(cv.style.width) || 1, ch = parseFloat(cv.style.height) || 1;
    Z.z = Math.max(1, Math.min(5, Z.z));
    Z.x = Math.min(0, Math.max(cw * (1 - Z.z), Z.x)); Z.y = Math.min(0, Math.max(ch * (1 - Z.z), Z.y));
    if (Z.z === 1) { Z.x = 0; Z.y = 0; }
    cv.style.transform = Z.z === 1 ? 'none' : 'translate(' + Z.x + 'px,' + Z.y + 'px) scale(' + Z.z + ')';
  }
  function zoomAt(f, cxp, cyp) { // cxp,cyp: punto en px relativos al clip
    var nz = Math.max(1, Math.min(5, Z.z * f)), k = nz / Z.z;
    Z.x = cxp - (cxp - Z.x) * k; Z.y = cyp - (cyp - Z.y) * k; Z.z = nz; applyZoom();
  }
  function clipPt(e) { var r = $('clip').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function zoomCenter(f) { var cw = parseFloat(cv.style.width) || 1, ch = parseFloat(cv.style.height) || 1; zoomAt(f, cw / 2, ch / 2); }
  $('zIn').onclick = function () { zoomCenter(1.5); };
  $('zOut').onclick = function () { zoomCenter(1 / 1.5); };
  $('zReset').onclick = function () { Z.z = 1; Z.x = 0; Z.y = 0; applyZoom(); };
  $('clip').addEventListener('wheel', function (e) { e.preventDefault(); var p = clipPt(e); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p[0], p[1]); }, { passive: false });
  function pinchState() {
    var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]], r = $('clip').getBoundingClientRect();
    return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
  }
  window.addEventListener('resize', fitCanvas);
  window.addEventListener('orientationchange', function () { setTimeout(fitCanvas, 200); });

  function line(c, w, a, b) {
    cx.strokeStyle = c; cx.lineWidth = w * 1000; cx.lineCap = 'round'; cx.lineJoin = 'round';
    cx.beginPath(); cx.moveTo(a[0] * 1000, a[1] * 1000); cx.lineTo(b[0] * 1000, b[1] * 1000); cx.stroke();
  }
  function dotAt(c, w, p) { cx.fillStyle = c; cx.beginPath(); cx.arc(p[0] * 1000, p[1] * 1000, w * 500, 0, 6.2832); cx.fill(); }
  function repaint() {
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, 1000, 750);
    strokes.forEach(function (s) { if (s.pts.length === 1) dotAt(s.c, s.w, s.pts[0]); for (var j = 1; j < s.pts.length; j++) line(s.c, s.w, s.pts[j - 1], s.pts[j]); });
  }
  function resetBoard() { strokes = []; cur = null; queue = []; repaint(); }

  function pos(e) {
    var r = cv.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(0.75, (e.clientY - r.top) / r.width))];
  }
  function flush() {
    flushT = null;
    if (queue.length) { send({ t: 'draw', op: 'pt', pts: queue }); queue = []; }
  }
  cv.addEventListener('pointerdown', function (e) {
    if (!view || view.phase !== 'draw' || view.role !== 'drawer') return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (e.button === 1 || e.shiftKey) { panning = { x: e.clientX, y: e.clientY }; return; }
    if (Object.keys(ptrs).length >= 2) { // gesto de pellizco: cancelar el trazo que se hubiera empezado
      if (cur) { strokes.pop(); cur = null; queue = []; repaint(); send({ t: 'draw', op: 'undo' }); }
      pinch = pinchState(); return;
    }
    var c = erasing ? '#ffffff' : color, w = (erasing ? 0.045 : size) / Math.sqrt(Z.z), p = pos(e);
    cur = { c: c, w: w, pts: [p] }; strokes.push(cur); dotAt(c, w, p);
    send({ t: 'draw', op: 'begin', c: c, w: w, x: p[0], y: p[1] });
  });
  cv.addEventListener('pointermove', function (e) {
    if (ptrs[e.pointerId]) { ptrs[e.pointerId].x = e.clientX; ptrs[e.pointerId].y = e.clientY; }
    if (panning) { Z.x += e.clientX - panning.x; Z.y += e.clientY - panning.y; panning = { x: e.clientX, y: e.clientY }; applyZoom(); return; }
    if (pinch && Object.keys(ptrs).length >= 2) {
      var n = pinchState(); e.preventDefault();
      zoomAt(n.d / pinch.d, n.mx, n.my); Z.x += n.mx - pinch.mx; Z.y += n.my - pinch.my; applyZoom(); pinch = n; return;
    }
    if (!cur) return; e.preventDefault();
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (!evs.length) evs = [e];
    for (var i = 0; i < evs.length; i++) {
      var p = pos(evs[i]), last = cur.pts[cur.pts.length - 1];
      if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.002) continue;
      line(cur.c, cur.w, last, p); cur.pts.push(p); queue.push([+p[0].toFixed(4), +p[1].toFixed(4)]);
    }
    if (!flushT) flushT = setTimeout(flush, 40);
  });
  function endStroke(e) {
    delete ptrs[e.pointerId]; if (Object.keys(ptrs).length < 2) pinch = null; if (!Object.keys(ptrs).length) panning = null;
    if (!cur) return; flush(); send({ t: 'draw', op: 'end' }); cur = null;
  }
  cv.addEventListener('pointerup', endStroke); cv.addEventListener('pointercancel', endStroke);
  $('btnUndo').onclick = function () { strokes.pop(); repaint(); send({ t: 'draw', op: 'undo' }); };
  $('btnClear').onclick = function () { strokes = []; repaint(); send({ t: 'draw', op: 'clear' }); };
  $('btnSkip').onclick = function () { send({ t: 'skip' }); };
  $('btnMark').onclick = function () { send({ t: 'mark' }); };
  $('btnReroll').onclick = function () { send({ t: 'skip' }); };
  $('choices').onclick = function (e) {
    var b = e.target.closest ? e.target.closest('button') : e.target; if (!b || b.getAttribute('data-i') === null) return;
    send({ t: 'ready', i: parseInt(b.getAttribute('data-i'), 10) });
  };
  // evitar gestos de zoom/scroll de iOS sobre el lienzo
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (e.target === cv) e.preventDefault(); }, { passive: false });

  // ---------- adivinar ----------
  var dRing = U.ring($('dRing'), 84), gRing = U.ring($('gRing'), 150);
  var feed = [], turnKey = '';
  $('gForm').onsubmit = function (e) {
    e.preventDefault();
    var t = $('gIn').value.replace(/^\s+|\s+$/g, '');
    if (!t) return;
    send({ t: 'guess', text: t }); $('gIn').value = '';
    return false;
  };
  function guessFeedback(m) {
    if (m.r === 'ok') { feed.unshift('<div class="good">🎉 ¡Correcto!</div>'); U.confetti($('pConf'), 60); U.sfx('ok'); }
    else feed.unshift('<div class="bad">✖ «' + esc(m.text) + '» no es</div>');
    feed = feed.slice(0, 4); $('gFeed').innerHTML = feed.join('');
  }

  // ---------- render principal ----------
  function render() {
    var v = view, t = v.turn, i, h;
    if (v.phase === 'lobby') { turnKey = ''; return renderLobby(v); }
    if (v.phase === 'end') {
      h = '';
      for (i = 0; i < v.scores.length; i++) h += '<li>' + esc(v.scores[i].name) + '<span>' + v.scores[i].score + '</span></li>';
      $('ranking').innerHTML = h; $('btnAgain').style.display = v.isHost ? 'inline-block' : 'none';
      return show('s-end');
    }
    var key = v.phase === 'draw' || v.phase === 'ready' ? t.idx + ':' + t.drawerId : turnKey;
    if (key !== turnKey && (v.phase === 'ready')) { turnKey = key; feed = []; $('gFeed').innerHTML = ''; resetBoard(); }

    if (v.phase === 'ready') {
      if (v.role === 'drawer') {
        $('readyWho').textContent = v.mode === 'teams' ? 'Tu compañero (' + t.guessers[0].name + ') debe adivinar. Que nadie vea la pantalla.' : 'Todos los demás deben adivinar. Que nadie vea la pantalla.';
        var ch = '', j;
        for (j = 0; j < (v.choices || []).length; j++) ch += '<button data-i="' + j + '">' + esc(v.choices[j].w) + (v.choices[j].bonus ? '<small>⭐ acción: ×1,5 puntos</small>' : '') + '</button>';
        $('choices').innerHTML = ch;
        $('btnReroll').style.display = v.canSkip ? 'inline-block' : 'none';
        return show('s-ready');
      }
      return msg('Turno de ' + t.drawerName, v.role === 'guesser' ? '¡Prepárate para adivinar! Mira la TV.' : 'Mira la TV.', '', v.role === 'guesser' ? '🤔' : '👀');
    }
    if (v.phase === 'draw') {
      var low = v.secondsLeft <= 10;
      if (v.role === 'drawer') {
        if ($('drawWord').textContent !== (v.word || '')) { Z.z = 1; Z.x = 0; Z.y = 0; applyZoom(); }
        $('drawWord').textContent = v.word || '';
        $('drawWord').title = v.bonus ? '⭐ acción' : '';
        dRing.set(v.secondsLeft / v.turnSeconds, String(v.secondsLeft), low);
        $('btnSkip').style.display = v.canSkip ? 'inline-block' : 'none';
        $('btnMark').style.display = v.canMark ? 'inline-block' : 'none';
        if ($('s-draw').className.indexOf('on') < 0) show('s-draw');
        return;
      }
      if (v.role === 'guesser') {
        var me = null; for (i = 0; i < t.guessers.length; i++) if (t.guessers[i].id === v.you) me = t.guessers[i];
        gRing.set(v.secondsLeft / v.turnSeconds, String(v.secondsLeft), low);
        $('gWho').textContent = '✏️ ' + t.drawerName + ' está dibujando · mira la TV';
        $('gHint').innerHTML = v.hint ? U.tiles(v.hint) : '';
        var cat = v.hintCat || v.publicCat;
        $('gCat').textContent = cat ? '💡 Categoría: ' + cat + (v.autoHint ? ' (pista para todos)' : '') : '';
        $('btnHint').style.display = v.canHint ? 'inline-block' : 'none';
        $('btnHint').textContent = '💡 Pista (−' + (v.hintPenalty || 5) + ' pts si aciertas)';
        var done = me && me.done;
        $('gForm').style.display = done ? 'none' : 'block';
        if (done) $('gFeed').innerHTML = '<div class="good">✅ ¡Acertaste! +' + me.pts + '<br><small>Espera a los demás…</small></div>';
        if ($('s-guess').className.indexOf('on') < 0) { show('s-guess'); if (!done) setTimeout(function () { $('gIn').focus(); }, 50); }
        return;
      }
      return msg(t.drawerName + ' está dibujando', 'Mira la TV.', '', '📺');
    }
    if (v.phase === 'reveal') {
      var title = v.endReason === 'time' ? '¡Se acabó el tiempo!' : '¡Acertado!';
      return msg(title, 'La palabra era', v.word, v.endReason === 'time' ? '⏰' : '🎉');
    }
  }
})();
