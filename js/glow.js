/* ==========================================================================
   Brasa — fondo animado (WebGL, sin librerías).

   Dos focos incandescentes sobre carbón: uno grande arriba a la derecha y una
   brasa en el borde izquierdo. El calor ondula despacio, reacciona al mouse y
   se retira hacia los bordes al bajar para no estorbar la lectura.

   Se dibuja a baja resolución (es todo degradado) y el grano lo pone el CSS.
   Los colores salen de las variables --g0..--g6, así que cambia solo con el
   tono del sitio. Sin WebGL queda el degradado de respaldo de .backdrop.
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('glow');
  if (!canvas) return;
  var gl = canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 uRes,uMouse;uniform float uTime,uScroll,uAway;uniform vec3 uC[7];',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){return noise(p)*.6+noise(p*2.1+7.)*.28+noise(p*4.3+3.)*.12;}',
    // Rampa térmica: carbón → vino → rojo → naranja → durazno
    'vec3 ramp(float t){vec3 c=uC[0];',
    '  c=mix(c,uC[1],smoothstep(.0,.2,t));c=mix(c,uC[2],smoothstep(.18,.36,t));',
    '  c=mix(c,uC[3],smoothstep(.34,.5,t));c=mix(c,uC[4],smoothstep(.48,.68,t));',
    '  c=mix(c,uC[5],smoothstep(.68,.86,t));c=mix(c,uC[6],smoothstep(.86,1.02,t));return c;}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;',
    '  float asp=uRes.x/uRes.y;',
    '  vec2 q=uv*vec2(asp,1.)*1.15;',
    '  float n=fbm(q+vec2(uTime*.045,-uTime*.03));',
    '  float m=fbm(q*1.4+vec2(-uTime*.035,uTime*.05)+n);',
    '  vec2 w=uv+(vec2(n,m)-.5)*.2+uMouse*.012;',
    '  float narrow=smoothstep(1.2,.6,asp);',
    // Foco principal: en el hero arriba a la derecha; luego recorre el borde derecho
    '  vec2 c1=mix(vec2(.97,.0),vec2(1.1,.5+.42*sin(uScroll*9.)),uAway);',
    '  vec2 s1=mix(vec2(.5+narrow*.35,.56-narrow*.2),vec2(.36,.62),uAway);',
    '  float a=1.06-length((w-c1)/s1);',
    // Brasa del borde izquierdo
    '  vec2 c2=mix(vec2(-.05,.31),vec2(-.1,.62-.4*sin(uScroll*9.)),uAway);',
    '  float b=.62-length((w-c2)/vec2(.27,.72))*.62;',
    '  float t=max(a,0.)*mix(1.,.62,uAway)+max(b,0.)*mix(.72,.5,uAway);',
    '  gl_FragColor=vec4(ramp(clamp(t,0.,1.05)),1.);',
    '}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('glow: ' + gl.getShaderInfoLog(s));
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  function U(n) { return gl.getUniformLocation(prog, n); }
  var u = { res: U('uRes'), mouse: U('uMouse'), time: U('uTime'), scroll: U('uScroll'), away: U('uAway'), c: U('uC') };

  var from = null, to = null, mix = 1;      // transición suave entre tonos
  function palette() {
    var css = getComputedStyle(root), out = [];
    for (var i = 0; i < 7; i++) {
      var h = css.getPropertyValue('--g' + i).trim().slice(1);
      for (var k = 0; k < 3; k++) out.push(parseInt(h.substr(k * 2, 2), 16) / 255);
    }
    return out;
  }
  function current() { return to.map(function (v, i) { return from[i] + (v - from[i]) * mix; }); }

  var mouse = { x: 0, y: 0, tx: 0, ty: 0 }, scroll = 0, away = 0, last = 0, running = false;
  function targets() {
    var max = root.scrollHeight - window.innerHeight;
    return {
      s: max > 0 ? window.scrollY / max : 0,
      a: Math.min(1, Math.max(0, (window.scrollY / window.innerHeight - .1) / .75))
    };
  }

  function draw(now) {
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform1f(u.time, now / 1000);
    gl.uniform1f(u.scroll, scroll);
    gl.uniform1f(u.away, away);
    gl.uniform3fv(u.c, new Float32Array(current()));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function still() { var t = targets(); scroll = t.s; away = t.a; mix = 1; draw(8000); }

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (now - last < 30) return;
    var dt = Math.min(.1, (now - last) / 1000), t = targets(), k = 1 - Math.exp(-dt * 4);
    last = now;
    scroll += (t.s - scroll) * k;
    away += (t.a - away) * k;
    mouse.x += (mouse.tx - mouse.x) * k;
    mouse.y += (mouse.ty - mouse.y) * k;
    mix = Math.min(1, mix + dt / .7);
    draw(now);
  }
  function start() {
    if (reduced) { still(); return; }
    if (running || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function resize() {
    canvas.width = Math.max(2, Math.round(window.innerWidth / 4));
    canvas.height = Math.max(2, Math.round(window.innerHeight / 4));
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (reduced) still();
  }

  from = to = palette();
  resize();
  start();
  canvas.classList.add('is-ready');

  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', function (e) {
    mouse.tx = 1 - e.clientX / window.innerWidth * 2;
    mouse.ty = 1 - e.clientY / window.innerHeight * 2;
  }, { passive: true });
  if (reduced) window.addEventListener('scroll', still, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) running = false; else start(); });
  document.addEventListener('tonechange', function () {
    from = current(); to = palette(); mix = 0;
    if (reduced) still();
  });
  canvas.addEventListener('webglcontextlost', function () { running = false; canvas.classList.remove('is-ready'); });
})();
