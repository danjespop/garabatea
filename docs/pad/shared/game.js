// Lógica de partida (la ejecuta la TV; las tablets solo reciben "vistas").
// ES5, sin dependencias. Funciona en navegador y en Node (para los tests).
(function () {
  var REVEAL_MS = 6000;
  var MIN_SECONDS = 15;
  var AUTO_HINT_AT = 5; // si a falta esta cifra de segundos nadie ha pedido pista, se muestra a todos
  var HINT_PENALTY = 5;
  var ACTION_MULT = 1.5; // las palabras de categoría «acción» puntúan más
  var CHOICES = 3; // puntos que resta usar la pista (mínimo 5 al acertar)

  function norm(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[^a-z0-9ñ]+/g, ' ').replace(/^ +| +$/g, '');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, i, j, prev = [], cur;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  function matches(guess, word) {
    var g = norm(guess), w = norm(word);
    if (!g) return false;
    if (g === w) return true;
    // tolera 1 error en palabras largas (tildes ya normalizadas, plurales, erratas)
    return w.length >= 5 && lev(g, w) <= 1;
  }

  function Game(words, opts) {
    opts = opts || {};
    this.words = words; // { ages: { id: { name, levels: { facil: [], media: [], dificil: [] } } } }
    this.config = { mode: 'teams', maxPlayers: 8, rounds: 3, seconds: 60, step: 10, age: null, level: 'media', showBlanks: true, hints: true, endOn: 'first' };
    var ids = Object.keys(words.ages);
    this.config.age = words.ages.jovenes ? 'jovenes' : ids[0];
    this.now = opts.now || function () { return Date.now(); };
    this.rand = opts.rand || Math.random;
    this.onChange = function () {};
    this.onEvent = function () {};
    this.players = [];
    this.hostId = null;
    this.resetToLobby();
  }

  Game.norm = norm;
  Game.matches = matches;

  Game.prototype.resetToLobby = function () {
    this.phase = 'lobby';
    this.mode = this.config.mode;
    this.settings = { rounds: this.config.rounds, seconds: this.config.seconds, step: this.config.step };
    this.turnSeconds = 0;
    this.teams = [];
    this.turns = [];
    this.turnIdx = -1;
    this.turn = null;
    this.word = null;
    this.cat = '';
    this.hinted = {};
    this.autoHint = false;
    this.used = {};
    this.scores = {};
    this.correct = {};
    this.skips = 0;
    this.deadline = 0;
    this.revealUntil = 0;
    this.secondsLeft = 0;
    this.endReason = null;
  };

  Game.prototype.find = function (pid) {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].id === pid) return this.players[i];
    return null;
  };

  Game.prototype.join = function (pid, name) {
    name = String(name || '').replace(/^\s+|\s+$/g, '').slice(0, 14) || 'Jugador';
    var p = this.find(pid);
    if (p) {
      p.connected = true;
      p.name = name;
    } else {
      if (this.phase !== 'lobby') return { ok: false, reason: 'started' };
      if (this.players.length >= this.config.maxPlayers) return { ok: false, reason: 'full' };
      p = { id: pid, name: name, connected: true };
      this.players.push(p);
      if (!this.hostId) this.hostId = pid;
    }
    this.onChange();
    return { ok: true };
  };

  Game.prototype.setConnected = function (pid, v) {
    var p = this.find(pid);
    if (!p || p.connected === v) return;
    p.connected = v;
    if (!v && this.phase === 'lobby') {
      // En el lobby, quien se va sale; si era el anfitrión, pasa al siguiente conectado
      this.players = this.players.filter(function (x) { return x.id !== pid; });
      if (this.hostId === pid) {
        var n = this.players.filter(function (x) { return x.connected; })[0];
        this.hostId = n ? n.id : null;
      }
    }
    this.onChange();
  };

  Game.prototype.ageIds = function () { return Object.keys(this.words.ages); };

  Game.prototype.setWords = function (data) {
    if (!data || !data.ages) return false;
    this.words = data;
    if (!this.words.ages[this.config.age]) this.config.age = this.ageIds()[0];
    this.onChange();
    return true;
  };

  Game.prototype.setConfig = function (pid, c) {
    if (pid !== this.hostId || this.phase !== 'lobby' || !c) return;
    var k = this.config;
    function num(v, lo, hi, d) { v = parseInt(v, 10); return isNaN(v) ? d : Math.max(lo, Math.min(hi, v)); }
    if (c.mode === 'teams' || c.mode === 'ffa') k.mode = c.mode;
    if (typeof c.showBlanks === 'boolean') k.showBlanks = c.showBlanks;
    if (typeof c.hints === 'boolean') k.hints = c.hints;
    if (c.endOn === 'first' || c.endOn === 'all') k.endOn = c.endOn;
    k.maxPlayers = Math.max(num(c.maxPlayers, 2, 12, k.maxPlayers), this.players.length);
    k.rounds = num(c.rounds, 1, 10, k.rounds);
    k.seconds = num(c.seconds, 20, 180, k.seconds);
    k.step = num(c.step, 0, 30, k.step);
    if (this.words.ages[c.age]) k.age = c.age;
    if (c.level === 'mixta' || c.level === 'facil' || c.level === 'media' || c.level === 'dificil') k.level = c.level;
    this.mode = k.mode;
    this.onChange();
  };

  // Palabras disponibles para la edad y dificultad elegidas
  Game.prototype.pool = function () {
    var a = this.words.ages[this.config.age], lv = this.config.level, out = [];
    var names = lv === 'mixta' ? ['facil', 'media', 'dificil'] : [lv];
    for (var i = 0; i < names.length; i++) out = out.concat(a.levels[names[i]] || []);
    return out;
  };

  Game.prototype.secondsForRound = function (round) {
    return Math.max(MIN_SECONDS, this.settings.seconds - round * this.settings.step);
  };

  Game.prototype.canStart = function (mode) {
    var n = this.players.length;
    if (n < 2) return 'Se necesitan al menos 2 jugadores';
    if (mode === 'teams' && n % 2 !== 0) return 'Por parejas hace falta un número par de jugadores';
    return null;
  };

  Game.prototype.start = function (pid) {
    if (pid !== this.hostId || (this.phase !== 'lobby')) return { ok: false };
    var mode = this.config.mode;
    var err = this.canStart(mode);
    if (err) return { ok: false, reason: err };
    if (this.pool().length < 5) return { ok: false, reason: 'Hay pocas palabras para esa edad y dificultad' };
    this.mode = mode;
    this.settings = { rounds: this.config.rounds, seconds: this.config.seconds, step: this.config.step };
    var i, r, t, ids = this.players.map(function (p) { return p.id; });
    this.scores = {};
    this.teams = [];
    this.turns = [];
    if (mode === 'teams') {
      for (i = 0; i < ids.length; i += 2) {
        this.teams.push({ id: 't' + (i / 2), members: [ids[i], ids[i + 1]] });
        this.scores['t' + (i / 2)] = 0;
      }
      for (r = 0; r < this.settings.rounds; r++) {
        for (t = 0; t < this.teams.length; t++) {
          var m = this.teams[t].members;
          this.turns.push({ drawerId: m[r % 2], guesserIds: [m[1 - (r % 2)]], team: this.teams[t].id, round: r });
        }
      }
    } else {
      for (i = 0; i < ids.length; i++) this.scores['p' + ids[i]] = 0;
      for (r = 0; r < this.settings.rounds; r++) {
        for (i = 0; i < ids.length; i++) {
          this.turns.push({
            drawerId: ids[i], round: r,
            guesserIds: ids.filter(function (x) { return x !== ids[i]; })
          });
        }
      }
    }
    this.turnIdx = -1;
    this.nextTurn();
    return { ok: true };
  };

  function parseWord(raw) {
    var i = raw.indexOf('|');
    return i < 0 ? { raw: raw, w: raw, c: '' } : { raw: raw, w: raw.slice(0, i), c: raw.slice(i + 1) };
  }
  // n palabras distintas aún sin usar (no las marca como usadas)
  Game.prototype.pickEntries = function (n) {
    var pool = this.pool();
    var free = pool.filter(function (w) { return !this.used[w]; }, this);
    if (free.length < n) { this.used = {}; free = pool.slice(); }
    var out = [];
    while (out.length < n && free.length) out.push(parseWord(free.splice(Math.floor(this.rand() * free.length), 1)[0]));
    return out;
  };
  Game.prototype.setWordEntry = function (e) {
    this.used[e.raw] = true;
    this.word = e.w; this.cat = e.c; this.hinted = {}; this.autoHint = false;
  };

  Game.prototype.nextTurn = function () {
    this.turnIdx++;
    if (this.turnIdx >= this.turns.length) {
      this.phase = 'end';
      this.turn = null;
      this.word = null;
      this.onChange();
      return;
    }
    this.turn = this.turns[this.turnIdx];
    this.word = null; this.cat = ''; this.hinted = {}; this.autoHint = false;
    this.choices = this.pickEntries(CHOICES);
    this.correct = {};
    this.skips = 0;
    this.phase = 'ready';
    this.onEvent('clear');
    this.onChange();
  };

  // El dibujante elige una de las palabras ofrecidas (i = 0..2) y empieza a dibujar
  Game.prototype.begin = function (pid, i) {
    if (this.phase !== 'ready' || !this.turn || pid !== this.turn.drawerId) return;
    i = (i | 0); if (i < 0 || i >= this.choices.length) i = 0;
    this.setWordEntry(this.choices[i]);
    this.phase = 'draw';
    this.turnSeconds = this.secondsForRound(this.turn.round);
    this.deadline = this.now() + this.turnSeconds * 1000;
    this.secondsLeft = this.turnSeconds;
    this.onEvent('clear');
    this.onChange();
  };

  Game.prototype.skip = function (pid) {
    if ((this.phase !== 'draw' && this.phase !== 'ready') || !this.turn || pid !== this.turn.drawerId) return;
    if (this.skips >= 1) return;
    this.skips++;
    if (this.phase === 'ready') this.choices = this.pickEntries(CHOICES); // «otras palabras»
    else this.setWordEntry(this.pickEntries(1)[0]);
    this.onEvent('clear');
    this.onChange();
  };

  Game.prototype.entityOf = function (pid) {
    if (this.mode === 'teams') return this.turn.team;
    return 'p' + pid;
  };

  Game.prototype.award = function (guesserId) {
    var left = Math.max(0, this.deadline - this.now()) / 1000;
    var pts = 10 + Math.floor(10 * left / this.turnSeconds);
    if (this.hinted[guesserId]) pts = Math.max(5, pts - HINT_PENALTY);
    if (this.cat === 'acción') pts = Math.round(pts * ACTION_MULT);
    this.correct[guesserId] = pts;
    this.scores[this.entityOf(guesserId)] += pts;
    // en individual el dibujante cobra la mitad (mín. 5) por cada acierto: se premia pintar bien aunque se adivine mal
    if (this.mode === 'ffa') this.scores['p' + this.turn.drawerId] += Math.max(5, Math.round(pts / 2));
    var all = this.turn.guesserIds.every(function (g) { return this.correct[g] !== undefined; }, this);
    if (all) this.finishTurn('all');
    else if (this.mode === 'ffa' && this.config.endOn === 'first') this.finishTurn('first');
    else this.onChange();
  };

  // El adivinador pide la categoría de la palabra; si luego acierta, cobra HINT_PENALTY puntos menos
  Game.prototype.hint = function (pid) {
    if (this.phase !== 'draw' || !this.turn || !this.config.hints || !this.cat) return;
    if (this.turn.guesserIds.indexOf(pid) < 0 || this.correct[pid] !== undefined || this.hinted[pid]) return;
    this.hinted[pid] = true;
    this.onChange();
  };

  Game.prototype.guess = function (pid, text) {
    if (this.phase !== 'draw' || !this.turn) return 'ignored';
    if (this.turn.guesserIds.indexOf(pid) < 0 || this.correct[pid] !== undefined) return 'ignored';
    if (!matches(text, this.word)) return 'wrong';
    this.award(pid);
    return 'ok';
  };

  // El dibujante da por acertada la palabra (solo por parejas, donde el compañero la dice en voz alta)
  Game.prototype.markCorrect = function (pid) {
    if (this.phase !== 'draw' || this.mode !== 'teams' || pid !== this.turn.drawerId) return;
    var g = this.turn.guesserIds[0];
    if (this.correct[g] === undefined) this.award(g);
  };

  Game.prototype.finishTurn = function (reason) {
    this.phase = 'reveal';
    this.endReason = reason;
    this.revealUntil = this.now() + REVEAL_MS;
    this.onChange();
  };

  Game.prototype.tick = function () {
    var t = this.now();
    if (this.phase === 'draw') {
      var s = Math.max(0, Math.ceil((this.deadline - t) / 1000));
      if (t >= this.deadline) this.finishTurn('time');
      else {
        var changed = false;
        if (s !== this.secondsLeft) { this.secondsLeft = s; changed = true; }
        // a 5 s del final, si nadie ha usado la pista, se muestra a todos y se resta puntos a todos los que acierten después
        if (s <= AUTO_HINT_AT && !this.autoHint && this.config.hints && this.cat && Object.keys(this.hinted).length === 0) {
          this.autoHint = true;
          for (var i = 0; i < this.turn.guesserIds.length; i++) this.hinted[this.turn.guesserIds[i]] = true;
          changed = true;
        }
        if (changed) this.onChange();
      }
    } else if (this.phase === 'reveal' && t >= this.revealUntil) {
      this.nextTurn();
    }
  };

  Game.prototype.playAgain = function (pid) {
    if (pid !== this.hostId || this.phase !== 'end') return;
    this.resetToLobby();
    this.onChange();
  };

  Game.prototype.nameOf = function (pid) { var p = this.find(pid); return p ? p.name : '?'; };

  Game.prototype.entityName = function (e) {
    var self = this;
    if (e.charAt(0) === 't') {
      var tm = this.teams.filter(function (t) { return t.id === e; })[0];
      return tm.members.map(function (m) { return self.nameOf(m); }).join(' y ');
    }
    return this.nameOf(e.slice(1));
  };

  Game.prototype.scoreboard = function () {
    var self = this;
    var list = Object.keys(this.scores).map(function (k) { return { id: k, name: self.entityName(k), score: self.scores[k] }; });
    list.sort(function (a, b) { return b.score - a.score; });
    return list;
  };

  // Vista pública (TV) o privada (tablet de pid). Solo datos serializables.
  Game.prototype.view = function (pid) {
    var self = this;
    var v = {
      phase: this.phase, mode: this.mode, settings: this.settings,
      hostId: this.hostId, you: pid || null, isHost: pid === this.hostId,
      players: this.players.map(function (p) { return { id: p.id, name: p.name, connected: p.connected }; }),
      scores: this.phase === 'lobby' ? [] : this.scoreboard(),
      secondsLeft: this.secondsLeft, role: 'watcher', config: this.config, turnSeconds: this.turnSeconds
    };
    if (this.phase === 'lobby') {
      v.canStart = {
        teams: this.canStart('teams'), ffa: this.canStart('ffa')
      };
      v.words = {
        ages: this.ageIds().map(function (id) { return { id: id, name: self.words.ages[id].name }; }),
        count: this.pool().length
      };
    }
    if (this.turn) {
      var d = this.turn.drawerId;
      v.turn = {
        idx: this.turnIdx + 1, total: this.turns.length, round: this.turn.round + 1,
        drawerId: d, drawerName: this.nameOf(d),
        guessers: this.turn.guesserIds.map(function (g) { return { id: g, name: self.nameOf(g), done: self.correct[g] !== undefined, pts: self.correct[g] || 0, hinted: !!self.hinted[g] }; })
      };
      if (pid === d) v.role = 'drawer';
      else if (this.turn.guesserIds.indexOf(pid) >= 0) v.role = 'guesser';
      var show = this.phase === 'reveal' || (pid === d && this.phase !== 'ready');
      if (this.phase === 'ready' && pid === d) show = false;
      v.word = show ? this.word : null;
      if (this.phase === 'draw') {
        v.hint = this.config.showBlanks ? this.word.replace(/[^ \-]/g, '_') : null;
        if (pid === d) v.bonus = this.cat === 'acción';
      }
      if (this.phase === 'ready' && pid === d) v.choices = this.choices.map(function (c) { return { w: c.w, bonus: c.c === 'acción' }; });
      v.endReason = this.endReason;
      v.canMark = this.mode === 'teams';
      v.autoHint = this.autoHint;
      v.publicCat = this.autoHint && this.phase === 'draw' ? this.cat : null;
      if (v.role === 'guesser' && this.phase === 'draw') {
        v.hintCat = this.hinted[pid] ? this.cat : null;
        v.canHint = this.config.hints && !!this.cat && !this.hinted[pid] && this.correct[pid] === undefined;
        v.hintPenalty = HINT_PENALTY;
      }
      v.nextSeconds = this.secondsForRound(this.turn.round);
      v.canSkip = this.skips < 1;
    }
    return v;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Game;
  else window.PictoGame = Game;
})();
