// App de TV (webOS). Es el "servidor" de la partida: las tablets se conectan a ella por WebRTC.
(function () {
  var C = window.PICTO_CONFIG;
  var $ = function (id) { return document.getElementById(id); };
  var U = window.PictoUI, COLORS = U.COLORS;

  // ---------- escala del escenario ----------
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    var st = $('stage');
    st.style.transform = 'scale(' + s + ')';
    st.style.left = Math.round((window.innerWidth - 1920 * s) / 2) + 'px';
    st.style.top = Math.round((window.innerHeight - 1080 * s) / 2) + 'px';
  }
  window.addEventListener('resize', fit); fit();

  // botón "atrás" del mando de LG
  document.addEventListener('keydown', function (e) {
    if (e.keyCode === 461 || e.keyCode === 27) { try { window.close(); } catch (x) {} }
  });

  // ---------- estado ----------
  var game = new PictoGame(window.PICTO_WORDS);
  var room = PictoNet.newRoomCode();
  var conns = {};    // pid -> conn
  var byConn = {};   // conn.id -> pid
  var lastSeen = {}; // pid -> ms
  var secrets = {};  // secreto de tablet -> id público de jugador
  var seq = 0, openConns = 0;
  var strokes = [];  // trazos del dibujo actual
  var cur = null;    // trazo en curso
  var ctx = $('board').getContext('2d');

  // ---------- lienzo ----------
  function seg(c, w, a, b) {
    var W = $('board').width;
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = w * W; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(a[0] * W, a[1] * W); ctx.lineTo(b[0] * W, b[1] * W); ctx.stroke();
  }
  function dot(c, w, p) {
    var W = $('board').width;
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * W, w * W / 2, 0, 6.2832); ctx.fill();
  }
  function redraw() {
    var b = $('board');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, b.width, b.height);
    for (var i = 0; i < strokes.length; i++) {
      var s = strokes[i];
      if (s.pts.length === 1) dot(s.c, s.w, s.pts[0]);
      for (var j = 1; j < s.pts.length; j++) seg(s.c, s.w, s.pts[j - 1], s.pts[j]);
    }
  }
  game.onEvent = function (name) { if (name === 'clear') { strokes = []; cur = null; redraw(); } };

  function onDraw(m) {
    if (m.op === 'begin') {
      cur = { c: String(m.c || '#000'), w: Math.max(0.002, Math.min(0.1, +m.w || 0.008)), pts: [[+m.x, +m.y]] };
      strokes.push(cur); dot(cur.c, cur.w, cur.pts[0]);
    } else if (m.op === 'pt' && cur) {
      for (var i = 0; i < m.pts.length; i++) {
        var p = [+m.pts[i][0], +m.pts[i][1]];
        seg(cur.c, cur.w, cur.pts[cur.pts.length - 1], p);
        cur.pts.push(p);
      }
    } else if (m.op === 'end') { cur = null; }
    else if (m.op === 'undo') { strokes.pop(); cur = null; redraw(); }
    else if (m.op === 'clear') { strokes = []; cur = null; redraw(); }
  }

  // ---------- red ----------
  function sendTo(pid, msg) { var c = conns[pid]; if (c) { try { c.send(msg); } catch (e) {} } }
  function broadcast() { for (var pid in conns) sendTo(pid, { t: 'view', v: game.view(pid) }); }

  function setBanner(txt) { var b = $('banner'); b.textContent = txt || ''; b.className = 'banner' + (txt ? ' on' : ''); }

  function onMessage(conn, m) {
    if (!m || !m.t) return;
    var pid = byConn[conn.id];
    if (m.t === 'join') {
      // m.pid es un secreto de la tablet (no se comparte con nadie); el id público que ven los demás es otro
      var secret = String(m.pid || '').slice(0, 40);
      if (!secret) return;
      pid = secrets[secret] || (secrets[secret] = 'u' + (++seq));
      var r = game.join(pid, m.name);
      if (!r.ok) { conn.send({ t: 'denied', reason: r.reason }); return; }
      conns[pid] = conn; byConn[conn.id] = pid; lastSeen[pid] = Date.now();
      sendTo(pid, { t: 'welcome', pid: pid });
      broadcast();
      return;
    }
    if (!pid) return;
    lastSeen[pid] = Date.now();
    switch (m.t) {
      case 'ping': sendTo(pid, { t: 'pong' }); break;
      case 'start':
        var r2 = game.start(pid, m);
        if (!r2.ok && r2.reason) sendTo(pid, { t: 'toast', text: r2.reason });
        break;
      case 'config': game.setConfig(pid, m); break;
      case 'ready': game.begin(pid, m.i); break;
      case 'skip': game.skip(pid); break;
      case 'hint': game.hint(pid); break;
      case 'mark': game.markCorrect(pid); break;
      case 'again': game.playAgain(pid); break;
      case 'guess':
        var res = game.guess(pid, m.text);
        if (res !== 'ignored') sendTo(pid, { t: 'guessRes', r: res, text: String(m.text || '').slice(0, 40) });
        break;
      case 'draw':
        if (game.phase === 'draw' && game.turn && game.turn.drawerId === pid) onDraw(m);
        break;
    }
  }

  function onClose(conn) {
    if (openConns > 0) openConns--;
    var pid = byConn[conn.id];
    delete byConn[conn.id];
    if (pid && conns[pid] === conn) { delete conns[pid]; game.setConnected(pid, false); }
  }

  PictoNet.host(room, {
    onReady: function () { if (!PictoNet.isLocal) setBanner(''); },
    onError: function (e) {
      if (e && e.type === 'unavailable-id') { location.reload(); return; }
      setBanner('Sin conexión con el servicio de emparejamiento (' + (e && e.type || 'error') + '). Revisa internet en la TV.');
    },
    onConnect: function (conn) { if (++openConns > 24) { openConns--; try { conn.close(); } catch (e) {} } },
    onMessage: onMessage,
    onClose: onClose
  });

  // ---------- palabras actualizables: si hay words.json publicado, sustituye al incluido en la app ----------
  (function () {
    if (PictoNet.isLocal || !C.WORDS_URL) return;
    try {
      var x = new XMLHttpRequest();
      x.open('GET', C.WORDS_URL + '?t=' + Date.now()); x.timeout = 6000;
      x.onload = function () {
        if (x.status !== 200) return;
        try { var d = JSON.parse(x.responseText); if (game.phase === 'lobby') game.setWords(d); } catch (e) {}
      };
      x.send();
    } catch (e) {}
  })();

  // ---------- render ----------
  function padUrl() {
    if (PictoNet.isLocal) return new URL('../pad/', location.href).href + '?local=1&r=' + room;
    return C.PAD_BASE_URL + '?r=' + room;
  }
  var esc = U.esc;
  function idxOf(pid) {
    for (var i = 0; i < game.players.length; i++) if (game.players[i].id === pid) return i;
    return 0;
  }
  function show(id) {
    ['s-lobby', 's-game', 's-end'].forEach(function (s) {
      var on = s === id, el = $(s), has = el.className.indexOf(' on') >= 0;
      if (on !== has) el.className = 'screen' + (on ? ' on' : '');
    });
  }

  // logotipo con letras de colores
  (function () {
    var t = 'Garabatea', h = '';
    for (var i = 0; i < t.length; i++) h += '<span style="color:' + COLORS[i % COLORS.length] + ';--r:' + (i % 2 ? 4 : -4) + 'deg;animation-delay:' + (i * 0.12).toFixed(2) + 's">' + t.charAt(i) + '</span>';
    $('logo').innerHTML = h;
  })();

  if (PictoNet.isLocal) setBanner('MODO DE PRUEBAS (?local=1): las tablets NO pueden conectarse. Abre esta página sin «?local=1».');
  var url = padUrl();
  var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  $('qr').src = qr.createDataURL(10, 0);
  $('room').textContent = room.slice(0, 4) + '-' + room.slice(4);
  $('url').textContent = url.replace(/^https?:\/\//, '');

  var ring = U.ring($('ring'), 190);
  var prev = { phase: '', secs: -1, players: 0, scores: {}, turn: '' };

  function burst(n) { U.confetti($('confetti'), n); }
  function clearBurst() { $('confetti').innerHTML = ''; }

  function render() {
    var v = game.view(null), i, h;
    // --- sonidos / efectos por cambio de estado
    var phaseChanged = v.phase !== prev.phase;
    if (v.phase === 'lobby' && v.players.length > prev.players) U.sfx('pop');

    if (v.phase === 'lobby') {
      show('s-lobby'); clearBurst();
      $('pcount').textContent = v.players.length ? '(' + v.players.length + ')' : '';
      h = '';
      for (i = 0; i < v.players.length; i++) {
        var p = v.players[i];
        h += '<li class="' + (p.connected ? '' : 'off') + '">' + U.avatar(p.name, i, 64) + esc(p.name) +
          (p.id === v.hostId ? '<small>👑 anfitrión</small>' : '') + '</li>';
      }
      $('plist').innerHTML = h;
      var cf = v.config, ageName = '', lv = { facil: 'fácil', media: 'media', dificil: 'difícil', mixta: 'mixta' };
      for (i = 0; i < v.words.ages.length; i++) if (v.words.ages[i].id === cf.age) ageName = v.words.ages[i].name;
      $('cfg').innerHTML = (cf.mode === 'teams' ? '👫 Por parejas' : '🙋 Individual: todos adivinan') + ' · ' + cf.rounds + ' rondas<br>⏱ ' +
        cf.seconds + ' s' + (cf.step ? ' (−' + cf.step + ' s cada ronda)' : '') + ' · ' + esc(ageName) + ' · ' + lv[cf.level] +
        '<br>👥 Máx. ' + cf.maxPlayers + ' jugadores';
      $('lobbyHint').textContent = v.players.length < 2 ? 'Esperando jugadores… El primero en conectarse es el anfitrión.' :
        'El anfitrión elige el modo y pulsa «Empezar» en su tablet.';
      prev.phase = v.phase; prev.players = v.players.length;
      return;
    }
    prev.players = v.players.length;

    if (v.phase === 'end') {
      show('s-end');
      if (phaseChanged) { burst(90); U.sfx('win'); }
      var sc = v.scores, medal = ['pc1', 'pc2', 'pc3'];
      h = '';
      for (i = 0; i < Math.min(3, sc.length); i++) {
        var pid0 = sc[i].id.charAt(0) === 'p' ? sc[i].id.slice(1) : null;
        var av = pid0 ? U.avatar(sc[i].name, idxOf(pid0), 90) : '<span style="font-size:80px">' + ['🥇', '🥈', '🥉'][i] + '</span>';
        h += '<div class="pcol ' + medal[i] + '"><div class="av">' + (i === 0 ? '<div style="font-size:70px">👑</div>' : '') + av + '</div><div class="nm">' + esc(sc[i].name) +
          '</div><div class="pt">' + sc[i].score + ' pts</div><div class="bar">' + (i + 1) + '</div></div>';
      }
      $('podium').innerHTML = h;
      h = '';
      for (i = 3; i < sc.length; i++) h += '<li>' + esc(sc[i].name) + '<span>' + sc[i].score + ' pts</span></li>';
      $('ranking').setAttribute('start', 4);
      $('ranking').innerHTML = h;
      prev.phase = v.phase;
      return;
    }

    show('s-game');
    var t = v.turn, turnKey = t.idx + ':' + v.phase;
    $('roundChip').textContent = 'Ronda ' + t.round + ' · Turno ' + t.idx + '/' + t.total;
    var di = idxOf(t.drawerId);
    $('turnInfo').innerHTML = '✏️ <b>' + esc(t.drawerName) + '</b> dibuja' + (v.mode === 'teams' ? ' · 🤔 <b>' + esc(t.guessers[0].name) + '</b> adivina' : ' · todos adivinan');

    // contador grande
    if (v.phase === 'draw') {
      ring.set(v.secondsLeft / v.turnSeconds, String(v.secondsLeft), v.secondsLeft <= 10);
      if (v.secondsLeft <= 5 && v.secondsLeft !== prev.secs) U.sfx('tick');
    } else if (v.phase === 'ready') ring.set(1, '⏸', false);
    else ring.set(0, '✔', false);
    prev.secs = v.secondsLeft;

    // letras
    if (v.phase === 'draw' || v.phase === 'ready') $('hint').innerHTML = (v.hint ? U.tiles(v.hint) : '') + (v.publicCat ? '<div class="pubcat">💡 Pista: ' + esc(v.publicCat) + '</div>' : '');
    else $('hint').innerHTML = '';

    // marcador (con efecto al subir)
    var leader = v.scores.length && v.scores[0].score > 0 ? v.scores[0].id : null;
    h = '';
    for (i = 0; i < v.scores.length; i++) {
      var s = v.scores[i];
      var isCur = (v.mode === 'ffa' && s.id === 'p' + t.drawerId) || (v.mode === 'teams' && game.turn && s.id === game.turn.team);
      var bumped = prev.scores[s.id] !== undefined && s.score > prev.scores[s.id];
      var idx = s.id.charAt(0) === 'p' ? idxOf(s.id.slice(1)) : (parseInt(s.id.slice(1), 10) * 2);
      h += '<li class="' + (isCur ? 'cur ' : '') + (bumped ? 'bump' : '') + '">' + U.avatar(s.name, idx, 54) + (s.id === leader ? '👑 ' : '') + esc(s.name) + '<span class="sc">' + s.score + '</span></li>';
      prev.scores[s.id] = s.score;
    }
    $('scores').innerHTML = h;

    h = '<li class="draw">' + U.avatar(t.drawerName, di, 40) + '✏️ ' + esc(t.drawerName) + ' dibuja</li>';
    for (i = 0; i < t.guessers.length; i++) {
      var g = t.guessers[i];
      h += '<li class="' + (g.done ? 'ok' : '') + '">' + U.avatar(g.name, idxOf(g.id), 40) + (g.done ? '✔ ' + esc(g.name) + ' +' + g.pts : '🤔 ' + esc(g.name)) + (g.hinted && !g.done ? ' 💡' : '') + '</li>';
    }
    $('guessers').innerHTML = h;

    // superposiciones
    var ov = $('overlay');
    if (v.phase === 'ready') {
      ov.className = 'overlay on';
      ov.innerHTML = '<div style="margin:6px 0 10px">' + U.avatar(t.drawerName, di, 170) + '</div><div class="mid">Es el turno de</div><div class="big">' + esc(t.drawerName) +
        '</div><div class="mid">Coge la tablet y pulsa «Ver palabra»</div>';
      if (phaseChanged) { U.sfx('pop'); clearBurst(); }
    } else if (v.phase === 'reveal') {
      var done = 0, pts = '';
      for (i = 0; i < t.guessers.length; i++) if (t.guessers[i].done) { done++; pts += '<span class="pts">+' + t.guessers[i].pts + ' ' + esc(t.guessers[i].name) + '</span>'; }
      var all = done === t.guessers.length || v.endReason === 'first';
      ov.className = 'overlay on';
      ov.innerHTML = '<div class="emoji">' + (all ? '🎉' : (done ? '👏' : '⏰')) + '</div><div class="mid">' +
        (all ? '¡Acertado!' : (done ? 'Acertaron ' + done + ' de ' + t.guessers.length : '¡Se acabó el tiempo!')) + '</div><div class="mid">La palabra era</div>' +
        '<div class="tiles">' + U.tiles('', v.word) + '</div><div style="margin-top:14px">' + pts + '</div>';
      if (phaseChanged) { if (done) { burst(done === t.guessers.length ? 70 : 35); U.sfx('ok'); } else U.sfx('time'); }
    } else {
      ov.className = 'overlay';
      if (phaseChanged) clearBurst();
    }
    prev.phase = v.phase;
  }

  game.onChange = function () { render(); broadcast(); };
  render();

  setInterval(function () {
    game.tick();
    var now = Date.now();
    for (var pid in lastSeen) {
      var p = game.find(pid);
      if (p && p.connected && now - lastSeen[pid] > 15000) game.setConnected(pid, false);
    }
  }, 500);
})();
