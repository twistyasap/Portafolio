/* ==========================================================================
   Pradera — fondo animado en <canvas>.

   Todo está dibujado por código (sin imágenes ni videos):
   colinas con césped, rocas, flores que se mecen con la brisa, burbujas de
   vidrio y partículas que cambian con el momento del día (data-sky en <html>):

   · atardecer → pétalos rosados y polen
   · dia       → pétalos blancos y pompas
   · noche     → luciérnagas, estrellas y alguna estrella fugaz

   Las colinas se pintan una sola vez en capas fuera de pantalla; en cada
   cuadro solo se mueven flores, burbujas y partículas. Se pausa con la
   pestaña oculta y queda quieto si el visitante pidió menos movimiento.
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('meadow');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2;
  var PAD = 36;                 // margen extra de las capas para el parallax
  var FRAME = 1000 / 32;

  /* tint: velo de color sobre el césped y las flores según la hora */
  var SKIES = {
    atardecer: { tint: [255, 150, 120, .1], rim: '255,226,150', petals: ['#FFC2D6', '#F48FBF', '#FFE3A6'], stars: 0, glow: false },
    dia:       { tint: [150, 215, 255, .08], rim: '240,255,190', petals: ['#FFFFFF', '#FFE9F2', '#FFF3B8'], stars: 0, glow: false },
    noche:     { tint: [30, 22, 84, .6],    rim: '170,170,255', petals: ['#F6FF9E', '#FFF2B0', '#D9FF8A'], stars: 120, glow: true }
  };

  var W = 0, H = 0, DPR = 1, sky = SKIES.atardecer;
  var back, front, sprites = {}, plants = [], orbs = [], bits = [], stars = [];
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var shooting = null, nextShot = 2500;
  var last = 0, running = false;

  /* Azar con semilla: la pradera es la misma en cada visita y al redimensionar */
  var seed = 1;
  function rnd() {
    seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rand(a, b) { return a + rnd() * (b - a); }
  function live(a, b) { return a + Math.random() * (b - a); }

  function layer(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * DPR));
    c.height = Math.max(1, Math.round(h * DPR));
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    return { c: c, g: g, w: w, h: h };
  }
  function tint(l) {
    var t = sky.tint;
    l.g.save();
    l.g.setTransform(DPR, 0, 0, DPR, 0, 0);      // los sprites dejan el origen al centro
    l.g.globalCompositeOperation = 'source-atop';
    l.g.fillStyle = 'rgba(' + t.join(',') + ')';
    l.g.fillRect(0, 0, l.w, l.h);
    l.g.restore();
  }

  /* ── Colinas (u = 0..1 a lo ancho, devuelve 0..1 a lo alto) ────────────── */
  function bell(u, c, s) { return 1 - Math.exp(-Math.pow((u - c) / s, 2)); }
  var HILLS = {
    a: function (u) { return .53 + .17 * bell(u, .1, .27); },
    b: function (u) { return .48 + .21 * bell(u, 1.02, .37); },
    c: function (u) { return .7 + .03 * Math.sin(u * 5.2 + .5); },
    d: function (u) { return .87 + .025 * Math.sin(u * 4.4 + 2.6); }
  };

  function hill(l, fn, bottom, hue, dark, size) {
    var g = l.g, w = l.w, x, i;
    var yAt = function (px) { return fn((px - PAD) / W) * H; };

    g.beginPath();
    g.moveTo(0, l.h);
    for (x = 0; x <= w; x += 8) g.lineTo(x, yAt(x));
    g.lineTo(w, yAt(w));
    g.lineTo(w, l.h);
    g.closePath();
    var top = H * .46, grad = g.createLinearGradient(0, top, 0, bottom * H);
    grad.addColorStop(0, 'hsl(' + hue + ',56%,' + (dark + 13) + '%)');
    grad.addColorStop(1, 'hsl(' + (hue + 8) + ',58%,' + (dark - 6) + '%)');
    g.fillStyle = grad;
    g.fill();

    // Césped: briznas cortas arriba, más largas cerca de la cámara
    var n = Math.min(9500, Math.round(W * H / 150));
    g.lineCap = 'round';
    for (i = 0; i < n; i++) {
      x = rand(0, w);
      var y0 = yAt(x), depth = Math.pow(rnd(), 1.25);
      var y = y0 + depth * (bottom * H - y0);
      if (y > l.h + 10) continue;
      var patch = Math.sin(x * .011 + y * .021) * 4 + Math.sin(x * .037 - y * .013) * 3;
      var len = size * (.5 + depth * 1.1) * rand(.6, 1.35);
      g.strokeStyle = 'hsla(' + (hue + rand(-9, 9)) + ',' + rand(48, 68) + '%,' +
        Math.max(9, dark + 9 - depth * 8 + patch + rand(-9, 13)) + '%,.72)';
      g.lineWidth = rand(.6, 1.3) * (size / 9);
      g.beginPath();
      g.moveTo(x, y + len * .3);
      g.quadraticCurveTo(x + rand(-2, 2), y - len * .4, x + rand(-len, len) * .5, y - len * .8);
      g.stroke();
    }
    // Contraluz en la cresta
    g.lineWidth = 1;
    for (x = 0; x < w; x += 2.6) {
      y = yAt(x);
      g.strokeStyle = 'rgba(' + sky.rim + ',' + rand(.12, .5).toFixed(2) + ')';
      g.beginPath();
      g.moveTo(x, y + 3);
      g.lineTo(x + rand(-3, 3), y - rand(2, size * .75));
      g.stroke();
    }
  }

  /* ── Rocas rosadas ─────────────────────────────────────────────────────── */
  function rock(l, cx, base, w, h) {
    var g = l.g, i, pts = [], n = 16;
    for (i = 0; i <= n; i++) {
      var a = Math.PI + (i / n) * Math.PI;
      var k = 1 + rand(-.07, .07);
      pts.push([cx + Math.cos(a) * w / 2 * k, base + Math.sin(a) * h * k]);
    }
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0], base + 1);
    for (i = 0; i < pts.length - 1; i++) {
      g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    g.lineTo(pts[n][0], base + 1);
    g.closePath();
    var grad = g.createLinearGradient(cx - w * .3, base - h, cx + w * .3, base);
    grad.addColorStop(0, '#FAD0D2');
    grad.addColorStop(.5, '#E3A3AC');
    grad.addColorStop(1, '#A9647A');
    g.fillStyle = grad;
    g.fill();
    g.clip();
    // Textura: facetas suaves y moteado
    for (i = 0; i < 46; i++) {
      var x = cx + rand(-.5, .5) * w, y = base - rand(0, 1) * h, s = rand(.04, .16) * w;
      g.fillStyle = rnd() < .5 ? 'rgba(255,236,232,.09)' : 'rgba(130,60,86,.06)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + s, y + rand(-.3, .3) * s);
      g.lineTo(x + s * rand(.2, .8), y + s * rand(.3, .7));
      g.closePath();
      g.fill();
    }
    for (i = 0; i < w * 1.6; i++) {
      g.fillStyle = rnd() < .5 ? 'rgba(255,245,240,.3)' : 'rgba(120,56,80,.2)';
      g.fillRect(cx + rand(-.5, .5) * w, base - rnd() * h, rand(.6, 2), rand(.6, 2));
    }
    g.restore();
    // Césped que tapa la base
    for (i = 0; i < w * 1.6; i++) {
      x = cx + rand(-.52, .52) * w;
      g.strokeStyle = 'hsla(' + rand(74, 92) + ',56%,' + rand(30, 46) + '%,.85)';
      g.lineWidth = rand(1, 2);
      g.beginPath();
      g.moveTo(x, base + rand(2, 9));
      g.lineTo(x + rand(-4, 4), base - rand(-2, 11));
      g.stroke();
    }
  }

  /* ── Flores: se dibujan una vez como sprite ────────────────────────────── */
  function petalRing(g, count, dist, len, wid, color, off) {
    for (var i = 0; i < count; i++) {
      g.save();
      g.rotate(i / count * TAU + off + rand(-.05, .05));
      g.fillStyle = color(i / count);
      g.beginPath();
      g.ellipse(dist, 0, len, wid, 0, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  function pompon(hue, sat, light) {
    var l = layer(150, 150), g = l.g;
    g.translate(75, 75);
    g.scale(1, .9);
    for (var r = 0; r < 8; r++) {
      var k = 1 - r / 8;
      petalRing(g, Math.round(9 + 25 * k), 54 * k, 5 + 13 * k, 3 + 2.8 * k, function () {
        return 'hsl(' + (hue + rand(-5, 5)) + ',' + sat + '%,' + (light - 17 * k + rand(-5, 8)) + '%)';
      }, r * .37);
    }
    shade(g);
    tint(l);
    return l;
  }

  function daisy() {
    var l = layer(150, 150), g = l.g;
    g.translate(75, 75);
    g.scale(1, .84);
    petalRing(g, 17, 42, 27, 8.5, function () { return 'hsl(330,24%,' + rand(80, 87) + '%)'; }, .1);
    petalRing(g, 15, 38, 26, 8, function () { return 'hsl(36,60%,' + rand(94, 99) + '%)'; }, .3);
    g.fillStyle = '#E79A12';
    g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fill();
    for (var i = 0; i < 90; i++) {
      var a = rand(0, TAU), d = Math.sqrt(rnd()) * 16;
      g.fillStyle = 'hsl(' + rand(38, 50) + ',95%,' + rand(48, 68) + '%)';
      g.fillRect(Math.cos(a) * d, Math.sin(a) * d - 1, 2, 2);
    }
    shade(g);
    tint(l);
    return l;
  }

  /* Volumen: luz arriba a la izquierda, sombra abajo */
  function shade(g) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    var s = g.createRadialGradient(-20, -28, 8, 0, 0, 78);
    s.addColorStop(0, 'rgba(255,255,255,.26)');
    s.addColorStop(.5, 'rgba(255,255,255,0)');
    s.addColorStop(1, 'rgba(70,20,50,.34)');
    g.fillStyle = s;
    g.fillRect(-80, -92, 160, 184);
    g.restore();
  }

  function sprig() {
    var l = layer(130, 200), g = l.g;
    (function branch(x, y, a, len, d) {
      var ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      g.strokeStyle = 'hsl(66,30%,' + (38 + d * 4) + '%)';
      g.lineWidth = Math.max(.8, 2.4 - d * .5);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo((x + ex) / 2 + rand(-4, 4), (y + ey) / 2, ex, ey);
      g.stroke();
      if (d >= 3) {
        for (var i = 0; i < 5; i++) {
          g.fillStyle = 'hsl(42,' + rand(40, 70) + '%,' + rand(78, 92) + '%)';
          g.beginPath();
          g.arc(ex + rand(-5, 5), ey + rand(-5, 5), rand(1.8, 3.6), 0, TAU);
          g.fill();
        }
        return;
      }
      var kids = d === 0 ? 3 : 2;
      for (var k = 0; k < kids; k++) branch(ex, ey, a + (k - (kids - 1) / 2) * rand(.5, .8), len * rand(.55, .72), d + 1);
    })(65, 198, -Math.PI / 2, 74, 0);
    tint(l);
    return l;
  }

  /* Desenfoque barato: se reduce y se vuelve a ampliar */
  function soften(src, k) {
    var s = document.createElement('canvas');
    s.width = Math.max(4, Math.round(src.c.width / k));
    s.height = Math.max(4, Math.round(src.c.height / k));
    var g = s.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src.c, 0, 0, s.width, s.height);
    return { c: s, w: src.w, h: src.h };
  }

  /* ── Composición ───────────────────────────────────────────────────────── */
  function build() {
    seed = 20260;
    sky = SKIES[root.getAttribute('data-sky')] || SKIES.atardecer;
    var S = Math.max(.62, Math.min(1.25, Math.min(W / 1440, H / 860)));
    var narrow = W < 700;

    back = layer(W + PAD * 2, H + PAD);
    hill(back, HILLS.a, .8, 84, 27, 7);
    hill(back, HILLS.b, .82, 80, 30, 8);
    rock(back, PAD + W * .815, H * (HILLS.b(.815 - 135 * S / W) + .012), 270 * S, 118 * S);
    tint(back);

    front = layer(W + PAD * 2, H + PAD);
    hill(front, HILLS.c, .98, 80, 31, 12);
    hill(front, HILLS.d, 1.08, 82, 28, 17);
    rock(front, PAD + W * .9, H * 1.02, 400 * S, 190 * S);
    rock(front, PAD - 6, H * 1.03, 190 * S, 110 * S);
    tint(front);

    sprites = {
      pink: pompon(328, 66, 78), yellow: pompon(43, 96, 60), rose: pompon(346, 72, 76),
      daisy: daisy(), sprig: sprig()
    };
    ['pink', 'yellow', 'rose', 'daisy', 'sprig'].forEach(function (k) { sprites[k + 'Far'] = soften(sprites[k], 3.4); });

    /* [tipo, x, y de la cabeza, tamaño en px, plano, largo del tallo] */
    var list = [
      ['sprigFar', .225, .6, 120, 0], ['sprigFar', .925, .455, 105, 0], ['sprigFar', .965, .435, 120, 0],
      ['yellowFar', .355, .672, 72, 0, 50], ['daisyFar', .4, .665, 44, 0, 36], ['pinkFar', .245, .7, 72, 0, 54],
      ['daisyFar', .7, .632, 26, 0, 26], ['daisyFar', .94, .585, 28, 0, 30], ['daisy', .805, .645, 60, 0, 48],
      ['yellow', .905, .7, 76, 0, 60], ['daisyFar', .755, .705, 38, 0, 34], ['pinkFar', .69, .675, 34, 0, 30],
      ['pink', .025, .765, 72, 1, 58], ['yellow', .07, .8, 58, 1, 48], ['yellow', .24, .775, 42, 1, 36],
      ['sprig', .19, .72, 150, 1], ['sprig', .315, .87, 140, 1], ['pink', .348, .815, 84, 1, 66],
      ['sprig', .565, .88, 190, 1], ['daisy', .39, .925, 74, 1, 56], ['yellow', .266, .95, 50, 1, 40],
      ['sprig', .75, .78, 140, 1], ['daisy', .8, .79, 64, 1, 52], ['pink', .843, .765, 70, 1, 58],
      ['rose', .762, .87, 66, 1, 54], ['yellow', .815, .84, 46, 1, 40], ['sprig', .7, .9, 150, 1],
      ['yellowFar', .515, .965, 124, 1, 60], ['yellowFar', .968, .94, 84, 1, 60], ['roseFar', .165, 1, 96, 1, 60]
    ];
    if (narrow) list = list.filter(function (p, i) { return i % 3 !== 1; });
    plants = list.map(function (p) {
      return { s: p[0], x: p[1] * W, y: p[2] * H, d: p[3] * S, z: p[4], stem: (p[5] || 0) * S, ph: rand(0, TAU), sp: rand(.5, .95) };
    });

    orbs = [
      { x: .118 * W, y: .905 * H, r: 80 * S, ph: 0 },
      { x: .657 * W, y: .74 * H, r: 48 * S, ph: 2 },
      { x: .455 * W, y: .81 * H, r: 19 * S, ph: 4 }
    ];
    orbs.forEach(function (o) { o.img = orb(o.r); });

    stars = [];
    for (var i = 0; i < sky.stars; i++) stars.push({ x: rand(0, W), y: rand(0, H * .55), r: rand(.4, 1.5), ph: rand(0, TAU) });
    bits = [];
    var n = reduced ? 14 : Math.round(Math.min(46, Math.max(20, W / 32)));
    for (i = 0; i < n; i++) bits.push(newBit(true));
  }

  /* ── Burbuja de vidrio ─────────────────────────────────────────────────── */
  function orb(r) {
    var l = layer(r * 2 + 8, r * 2 + 8), g = l.g;
    g.translate(r + 4, r + 4);
    g.beginPath(); g.arc(0, 0, r, 0, TAU);
    g.save(); g.clip();
    // El mundo se ve invertido a través del vidrio
    var v = g.createLinearGradient(0, -r, 0, r);
    v.addColorStop(0, 'rgba(126,158,60,.42)');
    v.addColorStop(.52, 'rgba(190,196,130,.3)');
    v.addColorStop(.7, 'rgba(255,206,196,.62)');
    v.addColorStop(1, 'rgba(206,160,220,.78)');
    g.fillStyle = v; g.fillRect(-r, -r, r * 2, r * 2);
    var e = g.createRadialGradient(0, 0, r * .62, 0, 0, r);
    e.addColorStop(0, 'rgba(255,255,255,0)');
    e.addColorStop(.86, 'rgba(255,255,255,.16)');
    e.addColorStop(1, 'rgba(255,255,255,.66)');
    g.fillStyle = e; g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
    g.save();
    g.rotate(-.7);
    var hl = g.createRadialGradient(0, -r * .62, 0, 0, -r * .62, r * .34);
    hl.addColorStop(0, 'rgba(255,255,255,.95)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl;
    g.beginPath(); g.ellipse(0, -r * .62, r * .36, r * .18, 0, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.lineWidth = Math.max(1, r * .03);
    g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, r * .84, .35, 1.25); g.stroke();
    return l;
  }

  /* ── Pétalos, pompas y luciérnagas ─────────────────────────────────────── */
  function newBit(spread) {
    var kind = sky.glow ? 'fly' : Math.random() < .5 ? 'petal' : (Math.random() < .3 ? 'pop' : 'dust');
    var up = kind !== 'petal';
    return {
      k: kind, x: live(-30, W), y: spread ? live(0, H) : (up ? H + 20 : live(-60, -10)),
      r: kind === 'petal' ? live(3.5, 7.5) : kind === 'pop' ? live(4, 13) : live(1, 2.4),
      vx: kind === 'petal' ? live(10, 30) : live(-6, 9),
      vy: kind === 'petal' ? live(12, 30) : -live(6, 24),
      ph: live(0, TAU), rot: live(0, TAU), vr: live(-1.4, 1.4),
      a: live(.45, .95), c: sky.petals[Math.floor(Math.random() * sky.petals.length)]
    };
  }

  function drawBit(b, t) {
    ctx.save();
    ctx.translate(b.x + Math.sin(t * .8 + b.ph) * 12, b.y);
    if (b.k === 'petal') {
      ctx.rotate(b.rot);
      ctx.scale(1, .35 + .5 * Math.abs(Math.sin(t * 1.2 + b.ph)));   // giro en 3D
      ctx.globalAlpha = b.a;
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.moveTo(-b.r, 0);
      ctx.bezierCurveTo(-b.r * .4, -b.r, b.r * .8, -b.r * .9, b.r, 0);
      ctx.bezierCurveTo(b.r * .8, b.r * .9, -b.r * .4, b.r, -b.r, 0);
      ctx.fill();
    } else if (b.k === 'pop') {
      ctx.globalAlpha = b.a * .75;
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF';
      ctx.beginPath(); ctx.arc(-b.r * .35, -b.r * .4, b.r * .16, 0, TAU); ctx.fill();
    } else {
      var pulse = b.k === 'fly' ? .35 + .65 * Math.pow(Math.sin(t * 1.3 + b.ph), 2) : .8;
      ctx.globalAlpha = b.a * pulse;
      ctx.fillStyle = b.c;
      if (b.k === 'fly') {
        ctx.globalAlpha = b.a * pulse * .18;
        ctx.beginPath(); ctx.arc(0, 0, b.r * 6, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, b.r * 3, 0, TAU); ctx.fill();
        ctx.globalAlpha = b.a * pulse;
      }
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ── Cuadro ────────────────────────────────────────────────────────────── */
  function drawPlant(p, t, dx, dy) {
    var sp = sprites[p.s], gust = Math.sin(t * .35 + p.x * .004) * .6 + .6;
    var sway = Math.sin(t * p.sp * 1.5 + p.ph) * gust;
    var x = p.x + dx, y = p.y + dy, w = p.d, h = p.d * sp.h / sp.w;
    if (!p.stem) {                                     // ramita: gira desde la base
      w = p.d * sp.w / sp.h; h = p.d;
      ctx.save();
      ctx.translate(x, y + h * .5);
      ctx.rotate(sway * .045);
      ctx.drawImage(sp.c, -w / 2, -h, w, h);
      ctx.restore();
      return;
    }
    var hx = x + sway * p.stem * .09;
    ctx.strokeStyle = sky.glow ? '#1E2A3C' : '#4F7016';
    ctx.lineWidth = Math.max(1.5, p.d * .04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + p.stem);
    ctx.quadraticCurveTo(x, y + p.stem * .5, hx, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(hx, y);
    ctx.rotate(sway * .07);
    ctx.drawImage(sp.c, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function draw(now, dt) {
    var t = now / 1000, i;
    mouse.x += (mouse.tx - mouse.x) * .06;
    mouse.y += (mouse.ty - mouse.y) * .06;
    var bx = -mouse.x * 9, by = -mouse.y * 4, fx = -mouse.x * 24, fy = -mouse.y * 9;

    ctx.clearRect(0, 0, W, H);

    if (stars.length) {
      ctx.fillStyle = '#FFF';
      for (i = 0; i < stars.length; i++) {
        ctx.globalAlpha = .35 + .6 * Math.abs(Math.sin(t * .7 + stars[i].ph));
        ctx.beginPath(); ctx.arc(stars[i].x + bx * .3, stars[i].y, stars[i].r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      shootingStar(dt);
    }

    ctx.drawImage(back.c, bx - PAD, by, back.w, back.h);
    for (i = 0; i < plants.length; i++) if (!plants[i].z) drawPlant(plants[i], t, bx, by);
    ctx.drawImage(front.c, fx - PAD, fy, front.w, front.h);
    for (i = 0; i < plants.length; i++) if (plants[i].z) drawPlant(plants[i], t, fx, fy);

    orbs.forEach(function (o) {
      var y = o.y + Math.sin(t * .7 + o.ph) * o.r * .1;
      ctx.drawImage(o.img.c, o.x - o.r - 4 + fx * 1.2, y - o.r - 4 + fy, o.img.w, o.img.h);
    });

    for (i = 0; i < bits.length; i++) {
      var b = bits[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
      if (b.x > W + 40 || b.y > H + 30 || b.y < -70) b = bits[i] = newBit(false);
      drawBit(b, t);
    }
  }

  function shootingStar(dt) {
    if (reduced) return;
    if (!shooting) {
      nextShot -= dt * 1000;
      if (nextShot > 0) return;
      shooting = { x: live(W * .1, W * .7), y: live(20, H * .22), t: 0 };
    }
    shooting.t += dt / .9;
    if (shooting.t >= 1) { shooting = null; nextShot = live(4000, 9000); return; }
    var x = shooting.x + shooting.t * 320, y = shooting.y + shooting.t * 120;
    var g = ctx.createLinearGradient(x, y, x - 130, y - 49);
    g.addColorStop(0, 'rgba(255,255,255,' + Math.sin(shooting.t * Math.PI).toFixed(2) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 130, y - 49); ctx.stroke();
  }

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (now - last < FRAME) return;
    var dt = Math.min(.06, (now - last) / 1000);
    last = now;
    draw(now, dt);
  }
  function start() {
    if (reduced) { draw(1200, 0); return; }
    if (running || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function resize() {
    var w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    // En móvil la barra del navegador cambia el alto al hacer scroll: se ignora
    if (w === W && Math.abs(h - H) < 130) return;
    W = w; H = h;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
    if (reduced) draw(1200, 0);
  }

  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(resize, 160); });
  window.addEventListener('mousemove', function (e) {
    mouse.tx = e.clientX / window.innerWidth * 2 - 1;
    mouse.ty = e.clientY / window.innerHeight * 2 - 1;
  }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) running = false; else start(); });
  document.addEventListener('skychange', function () { build(); if (reduced) draw(1200, 0); });

  resize();
  start();
})();
