// Utilidades visuales compartidas por la TV y las tablets (ES5).
(function () {
  var COLORS = ['#ff5d73', '#3ea8ff', '#3ddc84', '#ffc933', '#b66dff', '#ff8a3d', '#1fd1c2', '#ff6fb5', '#9be12d', '#7a7dff', '#ff6a3d', '#00c2a8'];
  var NS = 'http://www.w3.org/2000/svg';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Avatar redondo con la inicial
  function avatar(name, idx, size) {
    var c = COLORS[(idx || 0) % COLORS.length];
    var ch = esc(String(name || '?').charAt(0).toUpperCase());
    var s = size || 56;
    return '<span class="avatar" style="background:' + c + ';width:' + s + 'px;height:' + s + 'px;line-height:' + s + 'px;font-size:' + Math.round(s * 0.52) + 'px">' + ch + '</span>';
  }

  // Contador circular. container recibe el SVG; devuelve {set(frac, label, low)}
  function ring(container, size) {
    var r = size / 2 - 12, circ = 2 * Math.PI * r;
    container.innerHTML = '';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    function circle(cls) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', size / 2); c.setAttribute('cy', size / 2); c.setAttribute('r', r); c.setAttribute('fill', 'none');
      c.setAttribute('class', cls); c.setAttribute('stroke-width', 14); return c;
    }
    var bg = circle('rbg'), fg = circle('rfg');
    fg.setAttribute('stroke-linecap', 'round');
    fg.setAttribute('stroke-dasharray', circ); fg.setAttribute('stroke-dashoffset', 0);
    fg.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');
    var t = document.createElementNS(NS, 'text');
    t.setAttribute('x', size / 2); t.setAttribute('y', size / 2); t.setAttribute('text-anchor', 'middle'); t.setAttribute('dominant-baseline', 'central');
    t.setAttribute('class', 'rtxt'); t.setAttribute('font-size', Math.round(size * 0.42));
    svg.appendChild(bg); svg.appendChild(fg); svg.appendChild(t); container.appendChild(svg);
    return {
      set: function (frac, label, low) {
        frac = Math.max(0, Math.min(1, frac));
        fg.setAttribute('stroke-dashoffset', circ * (1 - frac));
        var col = frac > 0.5 ? '#3ddc84' : (frac > 0.2 ? '#ffc933' : '#ff5d73');
        fg.setAttribute('stroke', col);
        t.textContent = label;
        container.className = container.className.replace(/ ?\bpulse\b/, '') + (low ? ' pulse' : '');
      }
    };
  }

  // Casillas de letras: hint = "_____ _____" ; word = palabra real (para mostrarla completa)
  function tiles(pattern, word) {
    var h = '', src = word || pattern, i;
    for (i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (ch === ' ') h += '<span class="tsp"></span>';
      else if (ch === '-') h += '<span class="tile">-</span>';
      else h += '<span class="tile' + (word ? ' on' : '') + '">' + (word ? esc(ch.toUpperCase()) : '') + '</span>';
    }
    return h;
  }

  // Confeti (solo transform/opacity: ligero para la TV)
  function confetti(container, n) {
    var h = '', i;
    for (i = 0; i < (n || 50); i++) {
      var c = COLORS[i % COLORS.length], left = Math.random() * 100, delay = Math.random() * 0.8, dur = 2.2 + Math.random() * 1.8;
      var w = 8 + Math.random() * 10, rot = Math.floor(Math.random() * 360);
      h += '<i class="cf" style="left:' + left.toFixed(1) + '%;background:' + c + ';width:' + w.toFixed(0) + 'px;height:' + (w * 1.6).toFixed(0) +
        'px;animation-delay:' + delay.toFixed(2) + 's;animation-duration:' + dur.toFixed(2) + 's;transform:rotate(' + rot + 'deg)"></i>';
    }
    container.innerHTML = h;
  }

  // Sonidos sencillos con WebAudio
  var actx = null;
  function beep(freq, start, dur, type, vol) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + start;
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.15, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function sfx(name) {
    if (name === 'tick') beep(880, 0, 0.08, 'square', 0.06);
    else if (name === 'ok') { beep(523, 0, 0.14, 'triangle'); beep(659, 0.12, 0.14, 'triangle'); beep(784, 0.24, 0.3, 'triangle'); }
    else if (name === 'time') { beep(220, 0, 0.35, 'sawtooth', 0.1); beep(165, 0.3, 0.5, 'sawtooth', 0.1); }
    else if (name === 'win') { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { beep(f, i * 0.16, 0.22, 'triangle'); }); }
    else if (name === 'pop') beep(660, 0, 0.1, 'sine', 0.1);
  }

  window.PictoUI = { COLORS: COLORS, esc: esc, avatar: avatar, ring: ring, tiles: tiles, confetti: confetti, sfx: sfx };
})();
