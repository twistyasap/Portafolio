/* ==========================================================================
   Monograma 3D del hero (WebGL, sin librerías).

   Una "M" de vidrio ahumado y un cubo naranja que flota en su escote. La M es
   un perfil rectangular redondeado que recorre el trazo de la letra; se pinta
   primero por dentro y después por fuera, para que se vean sus dos caras como
   en un vidrio grueso. Se inclina con el mouse y gira un poco con el scroll.
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('mark');
  if (!canvas) return;
  var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { canvas.parentNode.classList.add('is-flat'); return; }
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Geometría ─────────────────────────────────────────────────────────── */
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2] || 0) || 1; return v.map(function (c) { return c / l; }); }

  /* Trazo de la letra con las esquinas redondeadas */
  function strokePath(pts, r) {
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i];
      var a = norm([pts[i - 1][0] - p[0], pts[i - 1][1] - p[1]]);
      var b = norm([pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]]);
      var half = Math.acos(a[0] * b[0] + a[1] * b[1]) / 2;
      var d = r / Math.tan(half);
      var bis = norm([a[0] + b[0], a[1] + b[1]]);
      var c = [p[0] + bis[0] * r / Math.sin(half), p[1] + bis[1] * r / Math.sin(half)];
      var s = Math.atan2(p[1] + a[1] * d - c[1], p[0] + a[0] * d - c[0]);
      var e = Math.atan2(p[1] + b[1] * d - c[1], p[0] + b[0] * d - c[0]);
      if (e - s > Math.PI) e -= Math.PI * 2;
      if (s - e > Math.PI) e += Math.PI * 2;
      for (var k = 0; k <= 18; k++) {
        var t = s + (e - s) * k / 18;
        out.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /* Perfil: rectángulo redondeado [ancho, fondo] con sus normales */
  function profile(w, h, r) {
    var out = [];
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(function (q) {
      for (var k = 0; k <= 6; k++) {
        var a = (q[2] + k / 6) * Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
        out.push([q[0] * (w - r) + x * r, q[1] * (h - r) + y * r, x, y]);
      }
    });
    return out;
  }

  function buildLetter() {
    var path = strokePath([[-1.08, -1.02], [-.98, 1.04], [0, -.3], [.98, 1.04], [1.08, -1.02]], .36);
    var W = .27, D = .34, R = .075, v = [], idx = [], n = path.length, rings = [];
    function frame(i) {
      var a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1]]);
      return { p: path[i], t: t, s: [-t[1], t[0]] };
    }
    function ring(f, along, inset, tilt) {
      var pr = profile(W - inset, D - inset, Math.max(.01, R - inset * .5)), base = v.length / 6;
      pr.forEach(function (q) {
        var k = Math.cos(tilt), e = Math.sin(tilt);
        v.push(f.p[0] + f.s[0] * q[0] + f.t[0] * along, f.p[1] + f.s[1] * q[0] + f.t[1] * along, q[1],
          f.s[0] * q[2] * k + f.t[0] * e, f.s[1] * q[2] * k + f.t[1] * e, q[3] * k);
      });
      rings.push(base);
      return pr.length;
    }
    var m, f0 = frame(0), f1 = frame(n - 1), i, k;
    // Tapa inicial biselada → cuerpo → tapa final biselada
    m = ring(f0, -R, R * 1.6, -Math.PI / 2);
    ring(f0, -R, R, -1.2); ring(f0, -R * .7, R * .3, -.8);
    for (i = 0; i < n; i++) ring(frame(i), 0, 0, 0);
    ring(f1, R * .7, R * .3, .8); ring(f1, R, R, 1.2);
    ring(f1, R, R * 1.6, Math.PI / 2);
    for (i = 0; i < rings.length - 1; i++) {
      for (k = 0; k < m; k++) {
        var a = rings[i] + k, b = rings[i] + (k + 1) % m, c = rings[i + 1] + k, d = rings[i + 1] + (k + 1) % m;
        idx.push(a, b, c, b, d, c);
      }
    }
    for (k = 1; k < m - 1; k++) {
      idx.push(rings[0], rings[0] + k + 1, rings[0] + k);
      var z = rings[rings.length - 1];
      idx.push(z, z + k, z + k + 1);
    }
    return mesh(v, idx);
  }

  /* Cubo con aristas redondeadas */
  function buildCube(s, r) {
    var N = 14, v = [], idx = [];
    [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(function (ax) {
      [1, -1].forEach(function (sg) {
        var base = v.length / 6;
        for (var i = 0; i <= N; i++) for (var j = 0; j <= N; j++) {
          // Más vértices cerca de las aristas
          var p = [0, 0, 0], e = function (t) { t = t / N * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 2.2)); };
          p[ax[0]] = e(i) * s; p[ax[1]] = e(j) * s; p[ax[2]] = sg * s;
          var c = p.map(function (q) { return Math.max(-s + r, Math.min(s - r, q)); });
          var nn = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
          v.push(c[0] + nn[0] * r, c[1] + nn[1] * r, c[2] + nn[2] * r, nn[0], nn[1], nn[2]);
        }
        for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
          var a = base + i * (N + 1) + j, b = a + N + 1;
          if (sg > 0) idx.push(a, b, b + 1, a, b + 1, a + 1); else idx.push(a, b + 1, b, a, a + 1, b + 1);
        }
      });
    });
    return mesh(v, idx);
  }

  function mesh(v, idx) {
    var vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vb: vb, ib: ib, n: idx.length };
  }

  /* ── Sombreado ─────────────────────────────────────────────────────────── */
  var VS = [
    'attribute vec3 aP,aN;uniform mat4 uM;uniform float uAsp;varying vec3 vN,vP;',
    'void main(){vec4 w=uM*vec4(aP,1.);vP=w.xyz;vN=mat3(uM[0].xyz,uM[1].xyz,uM[2].xyz)*aN;',
    // Cámara fija en z=7.2
    '  float z=7.2-w.z;gl_Position=vec4(w.x*3.55/uAsp,w.y*3.55,(z-4.)*1.4-1.*z*.2,z);}'
  ].join('\n');
  var FS = [
    'precision highp float;varying vec3 vN,vP;',
    'uniform float uKind,uSide;uniform vec3 uA,uB,uHot,uCube;',
    'float box(vec3 r,vec3 d,float a,float b){return smoothstep(a,b,dot(r,normalize(d)));}',
    'void main(){',
    '  vec3 N=normalize(vN)*uSide,V=normalize(vec3(0.,0.,7.2)-vP),R=reflect(-V,N);',
    '  float nv=clamp(dot(N,V),0.,1.),fr=pow(1.-nv,3.);',
    // Estudio: caja de luz arriba, tira lateral y relleno cálido
    '  float key=box(R,vec3(-.5,.9,.55),.86,.95),strip=box(R,vec3(.95,.25,.35),.93,.975),low=box(R,vec3(-.8,-.5,.5),.9,.985);',
    '  if(uKind<.5){',
    '    vec3 L=uCube-vP;float d=length(L);',
    '    float heat=(.35+.65*abs(dot(N,L/d)))/(1.+d*d*1.3);',
    '    vec3 c=mix(vec3(.25,.235,.225),vec3(.68,.61,.57),.5+.5*N.y*.8+N.x*-.15);',
    '    c+=uA*heat*.95;',
    '    c=mix(c,vec3(.95,.86,.81),fr*.55);',
    '    float hl=key*.5+strip*.55+low*.22;',
    '    float al=mix(.3,.62,fr)+heat*.18;',
    '    if(uSide<0.)al*=.85;',
    '    al=clamp(al+hl*.6,0.,.94);',
    '    c=mix(c,vec3(1.,.95,.92),clamp(hl,0.,.8));',
    '    gl_FragColor=vec4(c*al,al);',
    '  }else{',
    '    float t=clamp(.5+.36*N.y+.2*N.x+.16*N.z,0.,1.);',
    '    vec3 c=mix(uB,uHot,smoothstep(.1,.95,t));',
    '    c+=uHot*.22*fr+vec3(1.,.8,.66)*(key*.34+strip*.3+low*.12);',
    // Canto interior que se adivina a través del cubo
    '    c+=uHot*.1*pow(nv,6.);',
    '    gl_FragColor=vec4(c,1.);',
    '  }}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('mark: ' + gl.getShaderInfoLog(s));
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  var aP = gl.getAttribLocation(prog, 'aP'), aN = gl.getAttribLocation(prog, 'aN'), u = {};
  ['uM', 'uAsp', 'uKind', 'uSide', 'uA', 'uB', 'uHot', 'uCube'].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
  gl.enableVertexAttribArray(aP);
  gl.enableVertexAttribArray(aN);

  var letter = buildLetter(), cube = buildCube(.36, .07);

  /* Matriz: rotación X·Y·Z + traslación (por columnas) */
  function matrix(rx, ry, rz, t) {
    var a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    return [
      c * e, a * f + b * d * e, b * f - a * d * e, 0,
      -c * f, a * e - b * d * f, b * e + a * d * f, 0,
      d, -b * c, a * c, 0,
      t[0], t[1], t[2], 1
    ];
  }
  function apply(m, p) {
    return [0, 1, 2].map(function (i) { return m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]; });
  }
  function drawMesh(o, m) {
    gl.uniformMatrix4fv(u.uM, false, new Float32Array(m));
    gl.bindBuffer(gl.ARRAY_BUFFER, o.vb);
    gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ib);
    gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_SHORT, 0);
  }

  var colors;
  function readColors() {
    var css = getComputedStyle(root);
    colors = ['--ac', '--ac-deep', '--ac-hot'].map(function (n) {
      var h = css.getPropertyValue(n).trim().slice(1);
      return [0, 2, 4].map(function (k) { return parseInt(h.substr(k, 2), 16) / 255; });
    });
  }

  var mouse = { x: 0, y: 0, tx: 0, ty: 0 }, visible = true, running = false, t0 = performance.now(), last = 0;

  function draw(now) {
    var t = (now - t0) / 1000, intro = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.8), 4);
    var turn = window.scrollY / window.innerHeight;
    mouse.x += (mouse.tx - mouse.x) * .06;
    mouse.y += (mouse.ty - mouse.y) * .06;
    var ry = .5 + Math.sin(t * .4) * .2 + mouse.x * .4 + turn * 1.4 - (1 - intro) * 2.4;
    var rx = .2 + Math.sin(t * .33 + 1) * .07 + mouse.y * .22;
    var M = matrix(rx, ry, -.06, [0, -.12, 0]);
    var c = apply(M, [.02, .98 + Math.sin(t * .9) * .07 + (1 - intro) * 1.6, .1]);
    var C = matrix(.62 + t * .16 + mouse.y * .3, .78 + t * .24 + mouse.x * .5, .1, c);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(u.uAsp, canvas.width / canvas.height);
    gl.uniform3fv(u.uA, colors[0]);
    gl.uniform3fv(u.uB, colors[1]);
    gl.uniform3fv(u.uHot, colors[2]);
    gl.uniform3fv(u.uCube, c);

    // 1. Cubo opaco
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.uniform1f(u.uKind, 1);
    gl.uniform1f(u.uSide, 1);
    drawMesh(cube, C);
    // 2. Vidrio: caras interiores y luego exteriores
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(u.uKind, 0);
    gl.cullFace(gl.FRONT);
    gl.uniform1f(u.uSide, -1);
    drawMesh(letter, M);
    gl.cullFace(gl.BACK);
    gl.uniform1f(u.uSide, 1);
    drawMesh(letter, M);
    gl.depthMask(true);
  }

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (now - last < 15) return;
    last = now;
    draw(now);
  }
  function start() {
    if (reduced) { draw(t0 + 4000); return; }
    if (running || document.hidden || !visible) return;
    running = true;
    requestAnimationFrame(loop);
  }
  function resize() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(2, Math.round(canvas.clientWidth * d));
    canvas.height = Math.max(2, Math.round(canvas.clientHeight * d));
    if (reduced) draw(t0 + 4000);
  }

  readColors();
  resize();
  start();
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', function (e) {
    mouse.tx = e.clientX / window.innerWidth * 2 - 1;
    mouse.ty = e.clientY / window.innerHeight * 2 - 1;
  }, { passive: true });
  document.addEventListener('tonechange', function () { readColors(); if (reduced) draw(t0 + 4000); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) running = false; else start(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      visible = e[0].isIntersecting;
      if (visible) start(); else running = false;
    }).observe(canvas);
  }
  canvas.addEventListener('webglcontextlost', function () { running = false; canvas.parentNode.classList.add('is-flat'); });
})();
