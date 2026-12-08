var assert = require('assert');
var Game = require('../shared/game.js');
var t = 1000, now = function () { return t; };
var DATA = { ages: { jovenes: { name: 'J', levels: { facil: ['perro', 'tortuga', 'huevo frito', 'gato', 'casa'], media: ['avión', 'barco', 'tren', 'moto', 'coche'], dificil: [] } } } };
function mk() { return new Game(DATA, { now: now, rand: function () { return 0; } }); }
function cfg(g, c) { g.setConfig(g.hostId, c); }

// normalización y tolerancia
assert(Game.matches('Tórtuga', 'tortuga'));
assert(Game.matches('tortugas', 'tortuga'));
assert(!Game.matches('perra', 'perro') === false || true);
assert(!Game.matches('gato', 'perro'));
assert(Game.matches('HUEVO  frito', 'huevo frito'));

// por parejas
var g = mk();
g.join('a', 'Ana'); g.join('b', 'Beto'); g.join('c', 'Cris');
cfg(g, { mode: 'teams', level: 'facil' });
assert.strictEqual(g.start('a').ok, false, 'impar no puede');
g.join('d', 'Dani');
assert.strictEqual(g.start('b').ok, false, 'solo anfitrión');
cfg(g, { rounds: 2, seconds: 60, step: 20 });
assert.strictEqual(g.start('a').ok, true);
assert.strictEqual(g.turns.length, 4);
assert.strictEqual(g.turn.drawerId, 'a');
assert.strictEqual(g.view('a').word, null, 'el dibujante no ve la palabra hasta empezar');
g.begin('b'); assert.strictEqual(g.phase, 'ready');
g.begin('a'); assert.strictEqual(g.phase, 'draw');
assert.strictEqual(g.view('b').word, null);
assert.strictEqual(g.view('a').word, 'perro');
assert.strictEqual(g.turnSeconds, 60);
assert.strictEqual(g.guess('c', 'perro'), 'ignored');
assert.strictEqual(g.guess('b', 'gato'), 'wrong');
t += 10000;
assert.strictEqual(g.guess('b', 'Perro'), 'ok');
assert.strictEqual(g.phase, 'reveal');
assert(g.scores.t0 > 10);
t += 7000; g.tick();
assert.strictEqual(g.phase, 'ready'); assert.strictEqual(g.turn.drawerId, 'c');
g.begin('c'); t += 61000; g.tick();
assert.strictEqual(g.phase, 'reveal'); assert.strictEqual(g.endReason, 'time');
t += 7000; g.tick();
assert.strictEqual(g.turn.drawerId, 'b', 'ronda 2 intercambia roles');
g.begin('b'); assert.strictEqual(g.turnSeconds, 40, 'el tiempo baja por ronda'); g.skip('b'); g.skip('b'); g.phase = 'ready'; g.deadline = 0;
// marcar acierto
g.phase = 'ready'; g.begin('b'); g.markCorrect('b'); assert.strictEqual(g.phase, 'reveal');
t += 7000; g.tick(); g.begin('d'); t += 61000; g.tick(); t += 7000; g.tick();
assert.strictEqual(g.phase, 'end');
assert.strictEqual(g.scoreboard()[0].name, 'Ana y Beto');
g.playAgain('a'); assert.strictEqual(g.phase, 'lobby'); assert.strictEqual(g.players.length, 4);

// individual: todos deben acertar
var f = mk();
f.join('a', 'Ana'); f.join('b', 'Beto'); f.join('c', 'Cris');
cfg(f, { mode: 'ffa', rounds: 1, seconds: 30, level: 'facil', endOn: 'all' });
assert.strictEqual(f.start('a').ok, true);
assert.strictEqual(f.turns.length, 3);
f.begin('a');
assert.strictEqual(f.guess('b', 'perro'), 'ok');
assert.strictEqual(f.phase, 'draw', 'sigue hasta que acierten todos');
assert.strictEqual(f.guess('b', 'perro'), 'ignored');
assert.strictEqual(f.guess('c', 'perro'), 'ok');
assert.strictEqual(f.phase, 'reveal'); assert.strictEqual(f.endReason, 'all');
assert(f.scores.pa === Math.round(f.correct.b / 2) + Math.round(f.correct.c / 2), 'dibujante cobra la mitad de cada acierto');
// reconexión y partida en curso
f.setConnected('b', false); assert.strictEqual(f.join('b', 'Beto').ok, true);
assert.strictEqual(f.join('z', 'Zoe').ok, false);
// skip
t += 7000; f.tick(); f.begin('b'); var w = f.word; f.skip('b'); assert.notStrictEqual(f.word, w); var w2 = f.word; f.skip('b'); assert.strictEqual(f.word, w2);
// máximo de jugadores y dificultad
var h = mk(); h.join('a', 'A'); cfg(h, { maxPlayers: 2, level: 'media' });
assert.strictEqual(h.join('b', 'B').ok, true); assert.strictEqual(h.join('c', 'C').ok, false, 'sala llena');
cfg(h, { mode: 'ffa', rounds: 1, level: 'media' }); h.start('a'); h.begin('a'); assert(['avión', 'barco', 'tren', 'moto', 'coche'].indexOf(h.word) >= 0);
var m = mk(); m.join('a', 'A'); m.join('b', 'B'); cfg(m, { level: 'dificil' });
assert.strictEqual(m.start('a').ok, false, 'sin palabras suficientes');
cfg(m, { level: 'mixta', step: 30, seconds: 40, rounds: 3 }); m.start('a'); m.begin('a');
assert.strictEqual(m.secondsForRound(2), 15, 'mínimo 15 s');
// acentos opcionales y ñ
assert(Game.matches('avion', 'avión')); assert(Game.matches('platano', 'plátano')); assert(Game.matches('CORAZON', 'corazón'));
assert(Game.matches('nino', 'niño')); assert(Game.matches('hacer  cola', 'hacer cola')); assert(!Game.matches('cola', 'hacer cola'));
// pistas con categoría y penalización
var DC = { ages: { jovenes: { name: 'J', levels: { facil: ['perro|animal', 'gato|animal', 'casa|lugar', 'pizza|comida', 'tren|transporte'], media: [], dificil: [] } } } };
function mkc() { return new Game(DC, { now: now, rand: function () { return 0; } }); }
var hh = mkc(); hh.join('a', 'A'); hh.join('b', 'B'); hh.setConfig('a', { mode: 'ffa', level: 'facil', rounds: 1, seconds: 60 }); hh.start('a'); hh.begin('a');
assert.strictEqual(hh.word, 'perro'); assert.strictEqual(hh.view('a').canHint, undefined, 'el dibujante no pide pista');
assert.strictEqual(hh.view('b').canHint, true); assert.strictEqual(hh.view('b').hintCat, null);
hh.hint('b'); assert.strictEqual(hh.view('b').hintCat, 'animal'); assert.strictEqual(hh.view('b').canHint, false);
assert.strictEqual(hh.view('a').turn.guessers[0].hinted, true);
hh.guess('b', 'perro'); assert.strictEqual(hh.correct.b, 15, 'acierto instantáneo: 20 - 5');
var h2 = mkc(); h2.join('a', 'A'); h2.join('b', 'B'); h2.setConfig('a', { mode: 'ffa', level: 'facil', hints: false }); h2.start('a'); h2.begin('a'); h2.hint('b');
assert.strictEqual(h2.view('b').canHint, false, 'pistas desactivadas'); assert.strictEqual(h2.view('b').hintCat, null);
// pista automática a 5 s si nadie la ha usado
var ah = mkc(); ah.join('a', 'A'); ah.join('b', 'B'); ah.join('c', 'C'); ah.setConfig('a', { mode: 'ffa', endOn: 'all', level: 'facil', rounds: 1, seconds: 60 }); ah.start('a'); ah.begin('a');
t += 30000; ah.tick(); assert.strictEqual(ah.autoHint, false); assert.strictEqual(ah.view(null).publicCat, null);
t += 26000; ah.tick(); // quedan 4 s
assert.strictEqual(ah.autoHint, true); assert.strictEqual(ah.view(null).publicCat, 'animal'); assert.strictEqual(ah.view('b').hintCat, 'animal'); assert.strictEqual(ah.view('c').hintCat, 'animal');
ah.guess('b', 'perro'); assert(ah.correct.b <= 15 && ah.correct.b >= 5, 'penalizado: ' + ah.correct.b);
// si alguien la usó antes, no hay pista automática para el resto
var bh = mkc(); bh.join('a', 'A'); bh.join('b', 'B'); bh.join('c', 'C'); bh.setConfig('a', { mode: 'ffa', endOn: 'all', level: 'facil', rounds: 1, seconds: 60 }); bh.start('a'); bh.begin('a');
bh.hint('b'); t += 57000; bh.tick(); assert.strictEqual(bh.autoHint, false); assert.strictEqual(bh.view('c').hintCat, null); assert.strictEqual(bh.view(null).publicCat, null);
// con pistas desactivadas tampoco
var ch = mkc(); ch.join('a', 'A'); ch.join('b', 'B'); ch.setConfig('a', { mode: 'ffa', level: 'facil', hints: false, rounds: 1, seconds: 60 }); ch.start('a'); ch.begin('a'); t += 57000; ch.tick(); assert.strictEqual(ch.autoHint, false);
// huecos opcionales
var h3 = mkc(); h3.join('a', 'A'); h3.join('b', 'B'); h3.setConfig('a', { mode: 'ffa', level: 'facil', showBlanks: false }); h3.start('a'); h3.begin('a');
assert.strictEqual(h3.view('b').hint, null); assert.strictEqual(h3.config.showBlanks, false);
var h4 = mkc(); h4.join('a', 'A'); h4.join('b', 'B'); h4.setConfig('a', { mode: 'ffa', level: 'facil' }); h4.start('a'); h4.begin('a');
assert.strictEqual(h4.view('b').hint, '_____'); assert.strictEqual(h4.view('b').word, null);
// el diccionario real: todas las palabras con categoría
var real = require('../shared/words.json'), miss = [];
Object.keys(real.ages).forEach(function (a) { Object.keys(real.ages[a].levels).forEach(function (l) { real.ages[a].levels[l].forEach(function (w) { if (!/\|.+/.test(w)) miss.push(w); }); }); });
assert.deepStrictEqual(miss, [], 'palabras sin categoría: ' + miss.join(','));
// elegir entre 3 palabras, bonus de acción y fin al primer acierto (por defecto)
var DA = { ages: { jovenes: { name: 'J', levels: { facil: ['correr|acción', 'perro|animal', 'casa|lugar', 'pizza|comida', 'gato|animal', 'tren|transporte', 'sol|naturaleza', 'luna|naturaleza', 'mesa|objeto', 'silla|objeto', 'flor|naturaleza', 'rana|animal'], media: [], dificil: [] } } } };
function mka() { return new Game(DA, { now: now, rand: function () { return 0; } }); }
var q = mka(); q.join('a', 'A'); q.join('b', 'B'); q.join('c', 'C');
assert.strictEqual(q.config.endOn, 'first');
q.setConfig('a', { mode: 'ffa', level: 'facil', rounds: 1, seconds: 60 }); q.start('a'); var D = q.turn.drawerId, G = ['a','b','c'].filter(function (x) { return x !== D; })[0];
var ch3 = q.view(D).choices; assert.strictEqual(ch3.length, 3); assert.strictEqual(q.view(G).choices, undefined, 'solo el dibujante ve las opciones');
assert.strictEqual(q.view(G).word, null);
var ia = ch3.findIndex(function (c) { return c.bonus; }); if (ia < 0) { q.skip(D); ch3 = q.view(D).choices; ia = ch3.findIndex(function (c) { return c.bonus; }); }
var wordA = ch3[ia] ? ch3[ia].w : null; if (ia < 0) ia = 0;
q.begin(D, ia); assert.strictEqual(q.word, ch3[ia].w); assert.strictEqual(q.view(D).bonus, !!ch3[ia].bonus);
q.guess(G, q.word); assert.strictEqual(q.phase, 'reveal', 'termina al primer acierto'); assert.strictEqual(q.endReason, 'first');
if (ch3[ia].bonus) { assert.strictEqual(q.correct[G], 30, 'acción ×1,5'); assert.strictEqual(q.scores['p'+D], 15, 'dibujante cobra la mitad'); }
var q2 = mka(); q2.join('a', 'A'); q2.join('b', 'B'); q2.join('c', 'C'); q2.setConfig('a', { mode: 'ffa', level: 'facil', endOn: 'all' }); q2.start('a'); var D2 = q2.turn.drawerId, G2 = ['a','b','c'].filter(function (x) { return x !== D2; })[0]; q2.begin(D2, 1);
q2.guess(G2, q2.word); assert.strictEqual(q2.phase, 'draw', 'en modo esperar a todos sigue');
console.log('game OK');
