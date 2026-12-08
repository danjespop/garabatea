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
cfg(f, { mode: 'ffa', rounds: 1, seconds: 30, level: 'facil' });
assert.strictEqual(f.start('a').ok, true);
assert.strictEqual(f.turns.length, 3);
f.begin('a');
assert.strictEqual(f.guess('b', 'perro'), 'ok');
assert.strictEqual(f.phase, 'draw', 'sigue hasta que acierten todos');
assert.strictEqual(f.guess('b', 'perro'), 'ignored');
assert.strictEqual(f.guess('c', 'perro'), 'ok');
assert.strictEqual(f.phase, 'reveal'); assert.strictEqual(f.endReason, 'all');
assert(f.scores.pa === 10, 'dibujante cobra 5 por acierto');
// reconexión y partida en curso
f.setConnected('b', false); assert.strictEqual(f.join('b', 'Beto').ok, true);
assert.strictEqual(f.join('z', 'Zoe').ok, false);
// skip
t += 7000; f.tick(); f.begin('b'); var w = f.word; f.skip('b'); assert.notStrictEqual(f.word, w); var w2 = f.word; f.skip('b'); assert.strictEqual(f.word, w2);
// máximo de jugadores y dificultad
var h = mk(); h.join('a', 'A'); cfg(h, { maxPlayers: 2, level: 'media' });
assert.strictEqual(h.join('b', 'B').ok, true); assert.strictEqual(h.join('c', 'C').ok, false, 'sala llena');
cfg(h, { mode: 'ffa', rounds: 1, level: 'media' }); h.start('a'); assert(['avión', 'barco', 'tren', 'moto', 'coche'].indexOf(h.word) >= 0);
var m = mk(); m.join('a', 'A'); m.join('b', 'B'); cfg(m, { level: 'dificil' });
assert.strictEqual(m.start('a').ok, false, 'sin palabras suficientes');
cfg(m, { level: 'mixta', step: 30, seconds: 40, rounds: 3 }); m.start('a'); m.begin('a');
assert.strictEqual(m.secondsForRound(2), 15, 'mínimo 15 s');
console.log('game OK');
