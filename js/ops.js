/* ==========================================================================
   Centro de operaciones: lo que hace propio a este portafolio.

   1. Tablero de salidas  → paletas que giran y estados según lo ya visitado.
   2. Simulador           → demanda por hora contra dotación por turno.
   3. Mapa de cabina      → filtro de herramientas.
   4. Pase de contacto    → se llena mientras se escribe el formulario.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;

  /* ── Tablero ───────────────────────────────────────────────────────────── */
  var GLYPHS = 'ABCDEFGHIJKLMNOPRSTUVXYZ0123456789';

  /* Convierte un texto en celdas; el lector de pantalla recibe la palabra entera */
  function makeFlap(el, size) {
    var text = el.textContent.trim();
    el.textContent = '';
    var real = document.createElement('span');
    real.className = 'visually-hidden';
    real.textContent = text;
    el.appendChild(real);
    var cells = [];
    for (var i = 0; i < size; i++) {
      var c = document.createElement('i');
      c.setAttribute('aria-hidden', 'true');
      el.appendChild(c);
      cells.push(c);
    }
    el._cells = cells;
    el._text = text.toUpperCase();
    paint(el, el._text);
  }
  function paint(el, text) { el._cells.forEach(function (c, i) { c.textContent = text[i] || ''; }); }

  function spin(el, delay) {
    if (reduced || el._spinning) return;
    el._spinning = true;
    var n = 0;
    setTimeout(function step() {
      var done = true;
      el._cells.forEach(function (c, i) {
        var target = el._text[i] || '';
        if (n >= 4 + i * 2) { c.textContent = target; return; }
        done = false;
        c.textContent = i < el._text.length + 1 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : '';
      });
      n++;
      if (done) el._spinning = false; else setTimeout(step, 45);
    }, delay);
  }

  function initBoard() {
    var board = $('#itinerario');
    if (!board) return;
    var rows = $$('.board__rows a', board);
    var flaps = $$('[data-flap]', board);
    var size = Math.max.apply(null, flaps.map(function (f) { return f.textContent.trim().length; }));
    flaps.forEach(function (f) { makeFlap(f, size); });
    rows.forEach(function (r) { r.addEventListener('mouseenter', function () { spin($('[data-flap]', r), 0); }); });
    if (!hasIO) return;

    new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) flaps.forEach(function (f, i) { spin(f, i * 90); });
    }, { threshold: 0.25 }).observe(board);

    // Estados: Aterrizado (ya pasaste) · Embarcando (el siguiente) · A tiempo
    var seen = {};
    function status() {
      var next = true, n = 0;
      rows.forEach(function (r) {
        var id = r.hash.slice(1), em = $('em', r), s = 'A tiempo';
        if (seen[id]) { s = 'Aterrizado'; n++; } else if (next) { s = 'Embarcando'; next = false; }
        em.textContent = s;
        em.className = seen[id] ? 'is-done' : s === 'Embarcando' ? 'is-next' : '';
      });
      $('#board-count').textContent = n + ' / ' + rows.length + ' escalas';
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { seen[e.target.id] = true; io.unobserve(e.target); } });
      status();
    }, { rootMargin: '-50% 0px -50% 0px' });
    rows.forEach(function (r) { var s = $(r.hash); if (s) io.observe(s); });
    status();
  }

  /* ── Simulador ─────────────────────────────────────────────────────────── */
  var SHIFTS = [{ n: 'la noche', from: 0 }, { n: 'el día', from: 8 }, { n: 'la tarde', from: 16 }];

  /* Reparto del volumen por hora: base + dos peaks. Suma 1 en un día normal. */
  function profile(kind) {
    var w = [], sum = 0, h;
    function bump(x, c, s) { return Math.exp(-Math.pow((x - c) / s, 2)); }
    for (h = 0; h < 24; h++) { w[h] = .35 + 1.1 * bump(h, 10, 2.6) + .85 * bump(h, 18.5, 2.2); sum += w[h]; }
    w = w.map(function (v) { return v / sum; });
    if (kind === 'peak') w = w.map(function (v, i) { return v * (1.2 + .35 * bump(i, 11, 4)); });
    if (kind === 'atraso') {
      // La carga de 9 a 11 llega toda junta cinco horas después
      [9, 10, 11].forEach(function (i, k) { var part = w[i] * .75; w[i] -= part; w[14 + Math.floor(k / 2)] += part; });
    }
    return w;
  }

  function initSim() {
    var sim = $('#sim');
    if (!sim) return;
    var chart = $('#chart'), vol = $('#s-vol'), prod = $('#s-prod'), steps = $$('.step', sim);
    var staff = [5, 9, 8], MAX = 99;
    var nf = new Intl.NumberFormat('es-CL', { useGrouping: 'always' });

    var bars = [], caps = [], h;
    for (h = 0; h < 24; h++) {
      var b = document.createElement('div');
      b.className = 'chart__bar';
      b.innerHTML = '<i></i><b></b><span>' + (h % 4 ? '' : ('0' + h).slice(-2)) + '</span>';
      chart.appendChild(b);
      bars.push(b);
    }
    SHIFTS.forEach(function (s, i) {
      var c = document.createElement('u');
      c.style.left = i / 3 * 100 + '%';
      chart.appendChild(c);
      caps.push(c);
    });

    function demand() {
      var w = profile($('input[name=esc]:checked', sim).value);
      return w.map(function (v) { return v * vol.value; });
    }
    function range(list) {                       // [9,10,14] → "09–11 y 14–15 h"
      var out = [], a = list[0], p = a;
      list.slice(1).concat(99).forEach(function (x) {
        if (x !== p + 1) { out.push(('0' + a).slice(-2) + '\u2060–\u2060' + ('0' + (p + 1)).slice(-2)); a = x; }
        p = x;
      });
      return out.join(' y ') + ' h';
    }

    function render() {
      var d = demand(), per = +prod.value;
      var cap = d.map(function (_, i) { return staff[Math.floor(i / 8)] * per; });
      var top = Math.max.apply(null, d.concat(cap)) * 1.08;
      var total = 0, done = 0, room = 0, bad = [];
      d.forEach(function (v, i) {
        var ok = Math.min(v, cap[i]);
        total += v; done += ok; room += cap[i];
        if (v - cap[i] > .5) bad.push(i);
        bars[i].style.setProperty('--ok', ok / top * 100 + '%');
        bars[i].style.setProperty('--bad', (v - ok) / top * 100 + '%');
      });
      caps.forEach(function (c, i) { c.style.setProperty('--y', cap[i * 8] / top * 100 + '%'); });

      var cov = Math.floor(done / total * 1000 + 1e-6) / 10, occ = room ? Math.round(done / room * 100) : 0;
      $('#o-vol').textContent = nf.format(vol.value);
      $('#o-prod').textContent = per;
      [vol, prod].forEach(function (r) { r.style.setProperty('--f', (r.value - r.min) / (r.max - r.min) * 100 + '%'); });
      steps.forEach(function (s, i) {
        $('output', s).textContent = staff[i];
        $('[data-d="-1"]', s).disabled = staff[i] <= 0;
        $('[data-d="1"]', s).disabled = staff[i] >= MAX;
      });
      $('#k-cov').textContent = (bad.length ? cov : 100).toLocaleString('es-CL') + '%';
      $('#k-def').textContent = bad.length;
      $('#k-occ').textContent = occ + '%';
      $('#k-hh').textContent = nf.format(staff.reduce(function (a, b) { return a + b; }, 0) * 8);
      sim.classList.toggle('is-short', bad.length > 0);

      var msg;
      if (bad.length) {
        // El turno al que más gente le falta
        var worst = 0, need = 0;
        staff.forEach(function (n, i) { var m = minimum(d, per, i) - n; if (m > need) { need = m; worst = i; } });
        msg = 'La operación queda corta de ' + range(bad) + '. Donde más falta gente es en ' + SHIFTS[worst].n + ': ' + need + (need === 1 ? ' persona.' : ' personas.');
      } else if (occ < 60) {
        msg = 'Cubres toda la demanda, pero con ' + (100 - occ) + '% de capacidad sin usar. Prueba con menos gente o con turnos escalonados.';
      } else {
        msg = 'Plan equilibrado: cubres toda la demanda con ' + occ + '% de ocupación.';
      }
      $('#sim-verdict').textContent = msg;
      chart.setAttribute('aria-label', 'Demanda y capacidad por hora. ' + msg);
    }

    function minimum(d, per, i) { return Math.ceil(Math.max.apply(null, d.slice(i * 8, i * 8 + 8)) / per - 1e-6); }

    sim.addEventListener('input', render);
    sim.addEventListener('change', render);
    steps.forEach(function (s, i) {
      s.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        staff[i] = Math.max(0, Math.min(MAX, staff[i] + +b.getAttribute('data-d')));
        render();
      });
    });
    $('#sim-opt').addEventListener('click', function () {
      var d = demand(), goal = staff.map(function (_, i) { return Math.min(MAX, minimum(d, +prod.value, i)); });
      if (reduced) { staff = goal; render(); return; }
      // Ajusta de a poco para que se vea el efecto
      (function tick() {
        var moved = false;
        staff = staff.map(function (n, i) { if (n === goal[i]) return n; moved = true; return n + (n < goal[i] ? 1 : -1); });
        render();
        if (moved) setTimeout(tick, 70);
      })();
    });
    render();
  }

  /* ── Mapa de cabina ────────────────────────────────────────────────────── */
  function initCabin() {
    var box = $('#cabin');
    if (!box) return;
    var seats = $$('.cabin__seats li', box), btns = $$('.cabin__filters button', box);
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-f'), n = 0;
        btns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        seats.forEach(function (s) {
          var on = !f || s.getAttribute('data-c') === f;
          s.classList.toggle('is-off', !on);
          s.classList.toggle('is-on', !!f && on);
          if (on) n++;
        });
        $('#cabin-count').textContent = n + ' de ' + seats.length + ' asientos';
      });
    });
  }

  /* ── Pase de contacto ──────────────────────────────────────────────────── */
  function initPass() {
    var form = $('#contact-form');
    if (!form || !$('#pass')) return;
    function fill() {
      $$('[data-pass]').forEach(function (el) {
        el.textContent = $('#' + el.getAttribute('data-pass')).value.trim() || el.getAttribute('data-empty');
      });
    }
    form.addEventListener('input', fill);
    form.addEventListener('reset', function () { setTimeout(fill); });
    fill();
  }

  /* ── Hora UTC, la que usa la aviación ──────────────────────────────────── */
  function initUtc() {
    var el = $('#utc-time');
    if (!el) return;
    function tick() { var s = new Date().toISOString(); el.textContent = s.slice(11, 19) + ' UTC'; el.setAttribute('datetime', s); }
    tick();
    setInterval(tick, 1000);
  }

  function init() { initBoard(); initSim(); initCabin(); initPass(); initUtc(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
