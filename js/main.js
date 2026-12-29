/* ==========================================================================
   Matias Moya — Portafolio · Interacciones
   Dirección de arte: carbón incandescente · retícula, vidrio y cubos
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return [].slice.call((ctx || document).querySelectorAll(sel)); };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;

  var TONES = ['ambar', 'cobalto', 'jade'];

  /* ── Selector de tono: ámbar · cobalto · jade ─────────────────────────── */
  function initToneSwitch() {
    var box = $('#tone-switch');
    if (!box) return;
    var btns = $$('.tone-switch__btn', box);
    var wipe = $('#wipe');
    var timer = 0;

    /* Persiana de columnas; el tono cambia cuando cubre la pantalla */
    function playWipe(swap) {
      if (!wipe || reducedMotion) { swap(); return; }
      wipe.classList.remove('is-on');
      void wipe.offsetWidth;
      wipe.classList.add('is-on');
      clearTimeout(timer);
      setTimeout(swap, 520);
      timer = setTimeout(function () { wipe.classList.remove('is-on'); }, 1500);
    }

    function apply(btn, animate) {
      var name = btn.getAttribute('data-tone');
      btns.forEach(function (b) {
        var on = b === btn;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      function swap() {
        if (btn.getAttribute('aria-checked') !== 'true') return;   // ya se eligió otro
        root.setAttribute('data-tone', name);
        if (animate) document.dispatchEvent(new CustomEvent('tonechange'));
      }
      if (!animate) { swap(); return; }
      try { localStorage.setItem('mm-tone', name); } catch (e) { /* sin almacenamiento */ }
      playWipe(swap);
    }

    btns.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        if (btn.getAttribute('aria-checked') !== 'true') apply(btn, true);
      });
      btn.addEventListener('keydown', function (e) {
        var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        var next = btns[(idx + step + btns.length) % btns.length];
        apply(next, true);
        next.focus();
      });
    });

    // Sincroniza con lo que dejó theme-init.js
    var i = TONES.indexOf(root.getAttribute('data-tone'));
    apply(btns[i > -1 ? i : 0], false);
  }

  /* ── Menú desplegable ─────────────────────────────────────────────────── */
  function initMenu() {
    var btn = $('#menu-btn'), menu = $('#menu');
    if (!btn || !menu) return;
    var label = $('span', btn);
    $$('.nav__links li', menu).forEach(function (li, i) { li.style.setProperty('--i', i); });

    function set(open) {
      root.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      label.textContent = open ? 'Cerrar' : 'Menú';
    }
    btn.addEventListener('click', function () { set(!root.classList.contains('menu-open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.nav')) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('menu-open')) { set(false); btn.focus(); }
    });
  }

  /* ── Carrusel (sección Perfil) ─────────────────────────────────── */
  function initCarousel() {
    var box = $('#carousel');
    if (!box) return;
    var track = $('.carousel__track', box);
    var cards = $$('.card', box);
    var folio = $('#carousel-folio', box);
    var n = cards.length, current = 0, opened = false;

    cards.forEach(function (c) {
      $$('.card__list li', c).forEach(function (li, i) { li.style.setProperty('--li', i); });
    });

    /* Cada tarjeta se ubica según su distancia (circular) a la activa */
    function layout() {
      var gap = Math.max(230, Math.min(370, window.innerWidth * .27));
      cards.forEach(function (c, i) {
        var d = (i - current + n) % n;
        if (d > n / 2) d -= n;
        var far = Math.abs(d), side = d < 0 ? -1 : 1;
        var push = opened && far ? 150 : 0;           // la tarjeta abierta aparta a las vecinas
        c.style.setProperty('--x', d * gap + side * push + 'px');
        c.style.setProperty('--y', Math.pow(far, 1.5) * 56 + 'px');
        c.style.setProperty('--rot', d * 13 + 'deg');
        c.style.setProperty('--s', far ? .82 : 1);
        c.style.setProperty('--o', far > 1 ? 0 : far ? (opened ? .35 : .8) : 1);
        c.style.zIndex = 10 - far;
        c.classList.toggle('is-active', !far);
        c.classList.toggle('is-open', !far && opened);
        c.style.pointerEvents = far > 1 ? 'none' : '';
        $('.card__open', c).setAttribute('aria-expanded', !far && opened ? 'true' : 'false');
      });
      if (folio) folio.textContent = (current + 1) + ' / ' + n;
    }

    /* La afinidad sube de 0 al valor final */
    function countUp(card) {
      var el = $('[data-meter]', card), end = +el.getAttribute('data-meter');
      if (reducedMotion) return;
      var t0 = performance.now();
      el.textContent = '0';
      (function tick(now) {
        var p = Math.min(1, Math.max(0, (now - t0 - 600) / 1100));
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    }

    function go(i) {
      current = (i + n) % n;
      layout();
      if (opened) countUp(cards[current]);
    }
    function open() {
      opened = true;
      layout();
      countUp(cards[current]);
      $('.card__close', cards[current]).focus({ preventScroll: true });
    }
    function close() {
      opened = false;
      layout();
      $('.card__open', cards[current]).focus({ preventScroll: true });
    }

    var swiped = false;
    cards.forEach(function (c, i) {
      c.addEventListener('click', function (e) {
        if (swiped) return;
        if (i !== current) { go(i); return; }
        if (e.target.closest('.card__open')) open();
        else if (e.target.closest('.card__close')) close();
      });
    });
    $$('.round-btn', box).forEach(function (b) {
      b.addEventListener('click', function () { go(current + (+b.getAttribute('data-dir'))); });
    });
    box.addEventListener('keydown', function (e) {
      var inCard = !!document.activeElement.closest('.card');
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        go(current + (e.key === 'ArrowRight' ? 1 : -1));
        if (inCard) $(opened ? '.card__close' : '.card__open', cards[current]).focus({ preventScroll: true });
      } else if (e.key === 'Escape' && opened) close();
    });

    // Arrastrar o deslizar para pasar de tarjeta
    var sx = null, sy = 0;
    track.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; swiped = false; });
    window.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      sx = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        swiped = true;
        go(current + (dx < 0 ? 1 : -1));
        setTimeout(function () { swiped = false; }, 50);
      }
    });
    window.addEventListener('pointercancel', function () { sx = null; });

    window.addEventListener('resize', layout);
    layout();
  }

  /* ── Título del hero: separa letras para animarlas ─────────────────── */
  function splitHeroTitle() {
    var title = $('[data-split]');
    if (!title) return;
    title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
    var i = 0;
    $$('.hero__line', title).forEach(function (line) {
      var text = line.textContent.trim();
      line.textContent = '';
      line.setAttribute('aria-hidden', 'true');
      text.split('').forEach(function (ch) {
        var span = document.createElement('span');
        span.className = 'ch';
        span.style.setProperty('--i', i++);
        span.textContent = ch === ' ' ? '\u00a0' : ch;
        line.appendChild(span);
      });
    });
  }

  /* ── Ticker: duplica el contenido para un loop continuo ────────────────── */
  function initTicker() {
    var track = $('.ticker__track');
    if (!track) return;
    track.innerHTML += track.innerHTML;
  }

  /* ── Hero: hora local de Santiago en vivo ──────────────────────────────── */
  function initClock() {
    var el = $('#local-time');
    if (!el || !window.Intl) return;
    var fmt = new Intl.DateTimeFormat('es-CL', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'America/Santiago'
    });
    function tick() {
      var now = new Date();
      el.textContent = fmt.format(now) + ' CLT';
      el.setAttribute('datetime', now.toISOString());
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ── Hero: rotador de texto que escribe y borra ────────────────────────── */
  function initRoleRotator() {
    var el = $('#role-rotator');
    if (!el || reducedMotion) return;
    var words = el.getAttribute('data-words').split('|');
    var w = 0;
    var i = words[0].length;
    var deleting = true;

    function tick() {
      if (deleting) {
        i--;
        el.textContent = words[w].slice(0, i);
        if (i <= 0) { deleting = false; w = (w + 1) % words.length; }
        return setTimeout(tick, 40);
      }
      i++;
      el.textContent = words[w].slice(0, i);
      if (i >= words[w].length) { deleting = true; return setTimeout(tick, 2200); }
      setTimeout(tick, 75);
    }
    setTimeout(tick, 2600);
  }

  /* ── Experiencia: pestañas accesibles con indicador animado ────────────── */
  function initTabs() {
    $$('[data-tabs]').forEach(function (box) {
      var list = $('[role="tablist"]', box);
      var tabs = $$('[role="tab"]', box);
      if (!list || !tabs.length) return;

      var indicator = document.createElement('span');
      indicator.className = 'xp__indicator';
      indicator.setAttribute('aria-hidden', 'true');
      list.appendChild(indicator);

      function isRow() { return getComputedStyle(list).flexDirection === 'row'; }
      function selected() { return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]; }

      function moveIndicator(tab) {
        if (isRow()) {
          indicator.style.cssText = 'left:' + tab.offsetLeft + 'px;width:' + tab.offsetWidth + 'px';
        } else {
          indicator.style.cssText = 'top:' + tab.offsetTop + 'px;height:' + tab.offsetHeight + 'px';
        }
      }

      function select(tab, focus) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute('aria-controls'));
          if (!panel) return;
          panel.hidden = !on;
          if (on) {
            panel.classList.remove('is-entering');
            void panel.offsetWidth; // reinicia la animación de entrada
            panel.classList.add('is-entering');
          }
        });
        moveIndicator(tab);
        if (focus) tab.focus();
        if (isRow()) list.scrollTo({ left: tab.offsetLeft - 16, behavior: reducedMotion ? 'auto' : 'smooth' });
      }

      tabs.forEach(function (tab, idx) {
        tab.addEventListener('click', function () { select(tab, false); });
        tab.addEventListener('keydown', function (e) {
          var next = null;
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
          if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
          if (e.key === 'Home') next = tabs[0];
          if (e.key === 'End') next = tabs[tabs.length - 1];
          if (next) { e.preventDefault(); select(next, true); }
        });
      });

      moveIndicator(selected());
      var rz = 0;
      window.addEventListener('resize', function () {
        if (rz) return;
        rz = requestAnimationFrame(function () { rz = 0; moveIndicator(selected()); });
      });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveIndicator(selected()); });
    });
  }

  /* ── Aparición al hacer scroll ─────────────────────────────────────────── */
  function initReveal() {
    var items = $$('.reveal');
    if (!('IntersectionObserver' in window) || reducedMotion) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    items.forEach(function (el) {
      var siblings = $$(':scope > .reveal', el.parentElement);
      el.style.setProperty('--d', (siblings.indexOf(el) % 5) * 0.08 + 's');
    });
    // Los títulos se revelan con clip-path: nunca serían "visibles" para el
    // observer, así que se observa el eyebrow previo.
    var proxies = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        (proxies.get(e.target) || []).forEach(function (el) { el.classList.add('is-in'); });
        io.unobserve(e.target);
      });
    }, { threshold: 0.12 });
    items.forEach(function (el) {
      var proxy = el.matches('.section-title') && el.previousElementSibling;
      if (proxy) {
        proxies.set(proxy, (proxies.get(proxy) || []).concat(el));
        io.observe(proxy);
      } else {
        io.observe(el);
      }
    });
  }

  /* ── Contadores animados (stats del hero) ──────────────────────────────── */
  function initCounters() {
    var nums = $$('[data-count]');
    if (reducedMotion || !nums.length || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var el = e.target;
        var end = +el.getAttribute('data-count');
        var pad = +el.getAttribute('data-pad') || 0;
        var from = end > 1000 ? end - 30 : 0;
        var t0 = performance.now(), dur = 1400;
        (function tick(now) {
          var p = Math.min(1, (now - t0) / dur);
          var v = Math.round(from + (end - from) * (1 - Math.pow(1 - p, 3)));
          el.textContent = pad ? String(v).padStart(pad, '0') : v;
          if (p < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.6 });
    nums.forEach(function (n) { io.observe(n); });
  }

  /* ── Servicios: un panel abierto a la vez (mouse, foco o toque) ─────────── */
  function initServices() {
    var items = $$('.service');
    if (!items.length) return;
    function open(item) {
      items.forEach(function (s) { s.classList.toggle('is-open', s === item); });
    }
    items.forEach(function (item) {
      item.addEventListener('mouseenter', function () { open(item); });
      item.addEventListener('focus', function () { open(item); });
      item.addEventListener('click', function () { open(item); });
    });
    open(items[0]);
  }

  /* ── Proceso: la línea avanza con el scroll ────────────────────── */
  function initProcess() {
    var process = $('#process');
    if (!process) return;
    var steps = $$('.process__step', process);
    var ticking = false;

    function update() {
      ticking = false;
      var r = process.getBoundingClientRect();
      var vh = window.innerHeight;
      var p = (vh * 0.85 - r.top) / (r.height + vh * 0.45);
      p = Math.max(0, Math.min(1, p));
      process.style.setProperty('--progress', p.toFixed(3));
      steps.forEach(function (s, i) {
        s.classList.toggle('is-active', p >= i / steps.length + 0.02);
      });
    }

    if (reducedMotion) {
      process.style.setProperty('--progress', '1');
      steps.forEach(function (s) { s.classList.add('is-active'); });
      return;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ── Scroll: barra de progreso, botón arriba, nav activo ─────────────────── */
  function initScroll() {
    var progress = $('#progress');
    var toTop = $('#to-top');
    var sections = $$('main section[id]');
    var links = $$('.nav__links a');
    var now = $('#nav-now');
    var nowDefault = now ? now.textContent : '';
    var ticking = false;

    function update() {
      ticking = false;
      var vh = window.innerHeight;
      var max = root.scrollHeight - vh;
      var y = window.scrollY;
      var current = '';
      sections.forEach(function (s) {
        if (s.getBoundingClientRect().top < vh * 0.5) current = s.id;
      });

      if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
      if (toTop) toTop.classList.toggle('is-visible', y > 500);
      links.forEach(function (a) {
        var active = a.getAttribute('href') === '#' + current;
        a.classList.toggle('is-active', active);
        if (active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      if (now) {
        var here = links.filter(function (a) { return a.classList.contains('is-active'); })[0];
        now.textContent = here ? '[ ' + here.textContent + ' ]' : nowDefault;
      }
    }

    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();

    if (toTop) toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }

  /* ── Efectos de puntero (solo mouse y sin movimiento reducido) ─────────── */
  function initPointerFx() {
    if (!finePointer || reducedMotion) return;

    function perFrame(fn) {
      var pending = null, id = 0;
      return function (e) {
        pending = e;
        if (id) return;
        id = requestAnimationFrame(function () { id = 0; fn(pending); });
      };
    }
    var rectCache = new WeakMap();
    function rectOf(el) {
      var r = rectCache.get(el);
      if (!r) { r = el.getBoundingClientRect(); rectCache.set(el, r); }
      return r;
    }
    function clearRects() { rectCache = new WeakMap(); }
    window.addEventListener('scroll', clearRects, { passive: true });
    window.addEventListener('resize', clearRects);

    // Luz que sigue al cursor
    var aura = $('.aura');
    if (aura) {
      window.addEventListener('mousemove', perFrame(function (e) {
        aura.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
      }), { passive: true });
    }

    // Brillo dentro de las tarjetas
    $$('.glass').forEach(function (g) {
      g.addEventListener('mousemove', perFrame(function (e) {
        var r = rectOf(g);
        g.style.setProperty('--gx', (e.clientX - r.left) + 'px');
        g.style.setProperty('--gy', (e.clientY - r.top) + 'px');
      }), { passive: true });
    });

    // Inclinación 3D de los proyectos
    $$('[data-tilt]').forEach(function (card) {
      var leaving = false;
      card.addEventListener('mouseenter', function () { leaving = false; rectCache.delete(card); });
      card.addEventListener('mousemove', perFrame(function (e) {
        if (leaving) return;
        var r = rectOf(card);
        var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.transform = 'rotateY(' + (x - 0.5) * 10 + 'deg) rotateX(' + (0.5 - y) * 8 + 'deg) translateY(-6px)';
        card.style.setProperty('--gx', x * 100 + '%');
        card.style.setProperty('--gy', y * 100 + '%');
      }), { passive: true });
      card.addEventListener('mouseleave', function () { leaving = true; card.style.transform = ''; });
    });

    // Inclinación del editor
    var editor = $('#editor');
    if (editor) {
      var wrap = editor.parentElement;
      var edLeaving = false;
      wrap.addEventListener('mouseenter', function () { edLeaving = false; rectCache.delete(editor); });
      wrap.addEventListener('mousemove', perFrame(function (e) {
        if (edLeaving) return;
        var r = rectOf(editor);
        var x = (e.clientX - r.left) / r.width - 0.5, y = 0.5 - (e.clientY - r.top) / r.height;
        editor.style.transform = 'perspective(900px) rotateY(' + x * 6 + 'deg) rotateX(' + y * 4 + 'deg)';
      }), { passive: true });
      wrap.addEventListener('mouseleave', function () { edLeaving = true; editor.style.transform = ''; });
    }

    // Botones magnéticos
    $$('[data-magnetic]').forEach(function (b) {
      var r = null;
      b.addEventListener('mouseenter', function () { b.style.transform = ''; r = b.getBoundingClientRect(); });
      b.addEventListener('mousemove', perFrame(function (e) {
        if (!r) return;
        b.style.transform = 'translate(' + (e.clientX - r.left - r.width / 2) * 0.25 + 'px,' + (e.clientY - r.top - r.height / 2) * 0.35 + 'px)';
      }), { passive: true });
      b.addEventListener('mouseleave', function () { r = null; b.style.transform = ''; });
    });
  }

  /* ── Pausa las animaciones CSS de las secciones fuera de pantalla ──────── */
  function initOffscreenPause() {
    if (!('IntersectionObserver' in window)) return;
    var blocks = $$('main > section, main > .ticker');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-paused', !e.isIntersecting); });
    }, { rootMargin: '150px 0px' });
    blocks.forEach(function (b) { io.observe(b); });
  }

  /* ── Destello al pulsar ────────────────────────────────────────── */
  function initBurst() {
    if (reducedMotion) return;
    $$('.btn, .to-top, .icon-btn, .tone-switch__btn, .round-btn').forEach(function (b) {
      b.addEventListener('click', function (e) {
        var r = b.getBoundingClientRect();
        var s = Math.max(r.width, r.height) / 2;
        var dot = document.createElement('span');
        dot.className = 'burst';
        dot.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' +
          (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
        b.appendChild(dot);
        setTimeout(function () { dot.remove(); }, 640);
      });
    });
  }

  /* ── Formulario de contacto (EmailJS) ──────────────────────────────────── */
  var EMAILJS = {
    publicKey: '0277TApkwNr7f0AMh',
    serviceId: 'service_3zmax82',
    templateId: 'template_vqgcofc'
  };

  function initForm() {
    var form = $('#contact-form');
    if (!form) return;
    var btn = $('#form-submit');
    var label = $('span', btn);
    var feedback = $('#form-feedback');

    if (window.emailjs) window.emailjs.init({ publicKey: EMAILJS.publicKey });

    function show(type, msg) {
      feedback.hidden = false;
      feedback.className = 'form__feedback ' + (type === 'ok' ? 'is-ok' : 'is-err');
      feedback.textContent = msg;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (!form.checkValidity()) {
        show('err', 'Completa tu nombre y el mensaje antes de enviar.');
        var invalid = $(':invalid', form);
        if (invalid) invalid.focus();
        return;
      }
      if (!window.emailjs) {
        show('err', 'No se pudo cargar el servicio de correo. Escríbeme por WhatsApp.');
        return;
      }

      btn.disabled = true;
      label.textContent = 'Enviando...';
      feedback.hidden = true;

      var data = new FormData(form);
      window.emailjs.send(EMAILJS.serviceId, EMAILJS.templateId, {
        nombre: String(data.get('nombre') || '').trim(),
        whatsapp: String(data.get('whatsapp') || '').trim(),
        asunto: String(data.get('asunto') || '').trim(),
        mensaje: String(data.get('mensaje') || '').trim()
      }).then(function () {
        show('ok', '✓ Mensaje enviado. Te respondo pronto.');
        form.reset();
        label.textContent = '✓ Enviado';
      }).catch(function () {
        show('err', '✗ Error al enviar. Escríbeme directo por WhatsApp.');
        btn.disabled = false;
        label.textContent = 'Enviar mensaje';
      });
    });
  }

  /* ── 404: muestra la ruta que no existe ────────────────────────────────── */
  function initNotFound() {
    var el = $('#nf-path');
    if (!el) return;
    var path = location.pathname + location.search;
    try { path = decodeURI(path); } catch (e) { /* URL mal codificada: se muestra tal cual */ }
    el.textContent = path;
    el.title = path;
  }

  /* ── Init ──────────────────────────────────────────────────────────────── */
  function init() {
    var year = $('#year');
    if (year) year.textContent = new Date().getFullYear();

    initToneSwitch();
    initMenu();
    initCarousel();
    splitHeroTitle();
    initTicker();
    initRoleRotator();
    initClock();
    initTabs();
    initReveal();
    initCounters();
    initServices();
    initProcess();
    initScroll();
    initPointerFx();
    initOffscreenPause();
    initBurst();
    initForm();
    initNotFound();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
