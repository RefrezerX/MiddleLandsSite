/* MiddleLands — интерактив сайта.
   Без библиотек и сборки: один файл, работает на GitHub Pages как есть. */
(function () {
  'use strict';

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var ICON = {
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    ok: '<path d="m4 12 5 5L20 6"/>',
    err: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>',
    info: '<path d="M12 11v5M12 7.5v.01"/><circle cx="12" cy="12" r="9"/>'
  };

  /* ---------------------------------------------------------- уведомления (toast) */
  var box = $('.toasts');
  function toast(html, kind) {
    if (!box) return;
    kind = kind || 'ok';
    var t = document.createElement('div');
    t.className = 'toast';
    t.dataset.kind = kind;
    t.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICON[kind === 'copy' ? 'copy' : kind] || ICON.ok) + '</svg><span>' + html + '</span>';
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () {
      t.classList.add('is-out');
      setTimeout(function () { t.remove(); }, 320);
    }, 2600);
  }
  window.MLToast = toast;
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  window.MLEscape = escapeHtml;

  /* ---------------------------------------------------------- копирование адреса */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (ok, fail) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? ok() : fail(); } catch (e) { fail(e); }
      ta.remove();
    });
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-copy]');
    if (!el) return;
    var ip = el.dataset.copy;
    copyText(ip).then(function () {
      el.classList.add('is-copied');
      var label = el.querySelector('.ipx-label');
      if (label) label.textContent = 'Скопировано';
      toast('Адрес <b>' + escapeHtml(ip) + '</b> скопирован', 'copy');
      clearTimeout(el._t);
      el._t = setTimeout(function () {
        el.classList.remove('is-copied');
        if (label) label.textContent = 'Копировать';
      }, 2200);
    }, function () {
      toast('Не получилось скопировать. Адрес: <b>' + escapeHtml(ip) + '</b>', 'err');
    });
  });

  /* ---------------------------------------------------------- переключатель IP: основной / для РФ */
  var IP_KEY = 'ml-ip-choice';
  function setIp(index, animate) {
    $$('[data-ipx]').forEach(function (w) {
      var tabs = $$('[data-ip]', w);
      var tab = tabs[index] || tabs[0];
      tabs.forEach(function (t) { t.setAttribute('aria-checked', t === tab ? 'true' : 'false'); });
      w.dataset.active = String(tabs.indexOf(tab));
      var copy = $('[data-copy]', w), text = $('[data-ipx-text]', w);
      if (copy) copy.dataset.copy = tab.dataset.ip;
      if (text) {
        text.textContent = tab.dataset.ip;
        if (animate) { text.classList.remove('is-swap'); void text.offsetWidth; text.classList.add('is-swap'); }
      }
    });
  }
  try { var saved = +localStorage.getItem(IP_KEY) || 0; if (saved) setIp(saved, false); } catch (e) {}
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-ipx] [data-ip]');
    if (!t) return;
    var i = $$('[data-ip]', t.closest('[data-ipx]')).indexOf(t);
    setIp(i, true);
    try { localStorage.setItem(IP_KEY, String(i)); } catch (er) {}
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target.closest && e.target.closest('[data-ipx] [data-ip]');
    if (!t || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    var tabs = $$('[data-ip]', t.closest('[data-ipx]'));
    var i = (tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setIp(i, true); tabs[i].focus();
    try { localStorage.setItem(IP_KEY, String(i)); } catch (er) {}
  });

  /* ---------------------------------------------------------- живой онлайн сервера */
  var STATUS_URL = 'https://api.mcsrvstat.us/3/play.middlelands.fun';
  var STATUS_KEY = 'ml-status';
  var VERSION = '1.21.11';
  var statusEls = $$('[data-status]');
  var miniEls = $$('[data-status-mini]');
  function plural(n, a, b, c) { n = Math.abs(n) % 100; var m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; if (m === 1) return a; return c; }
  function renderStatus(d) {
    var state = !d ? 'restart' : d.online ? 'online' : 'restart';
    var online = d && d.players ? d.players.online : 0;
    var max = d && d.players ? d.players.max : 0;
    var ver = (d && d.protocol && d.protocol.name) || (d && d.version) || VERSION;
    if (!/\d/.test(ver)) ver = VERSION;
    window.MLStatus = d || null;
    statusEls.forEach(function (el) {
      el.dataset.state = state;
      $('[data-status-title]', el).textContent = state === 'online'
        ? 'Сервер онлайн'
        : 'Сервер перезагружается';
      $('[data-status-sub]', el).textContent = state === 'online'
        ? 'Java ' + ver + ' · ' + online + ' ' + plural(online, 'игрок', 'игрока', 'игроков') + ' в мире'
        : 'Скоро вернёмся — Java ' + VERSION;
      $('[data-status-max]', el).textContent = state === 'online' ? max : '—';
      countTo($('[data-status-online]', el), state === 'online' ? online : null);
      var bar = $('[data-status-bar]', el);
      if (bar) bar.style.width = state === 'online' && max ? Math.max(4, Math.min(100, online / max * 100)) + '%' : '';
    });
    miniEls.forEach(function (el) {
      el.dataset.state = state;
      $('[data-status-online]', el).textContent = state === 'online' ? online : '—';
      el.title = state === 'online' ? 'Сейчас на сервере: ' + online : 'Сервер перезагружается';
    });
    document.dispatchEvent(new CustomEvent('ml:status', { detail: d }));
  }
  function countTo(el, to) {
    if (!el) return;
    if (to === null) { el.textContent = '—'; return; }
    var from = parseInt(el.textContent, 10) || 0;
    if (reduce || from === to) { el.textContent = to; return; }
    var t0 = performance.now(), dur = 900;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur);
      k = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  function loadStatus(force) {
    if (!statusEls.length && !miniEls.length) return;
    if (!force) {
      try {
        var c = JSON.parse(sessionStorage.getItem(STATUS_KEY) || 'null');
        if (c && Date.now() - c.t < 60000) { renderStatus(c.d); return; }
      } catch (e) {}
    }
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    fetch(STATUS_URL, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        var slim = { online: !!d.online, players: d.players ? { online: d.players.online || 0, max: d.players.max || 0, list: (d.players.list || []).map(function (p) { return p.name || p; }) } : null, protocol: d.protocol || null, version: d.version || '' };
        try { sessionStorage.setItem(STATUS_KEY, JSON.stringify({ t: Date.now(), d: slim })); } catch (e) {}
        renderStatus(slim);
      })
      .catch(function () { renderStatus(null); })
      .then(function () { clearTimeout(timer); });
  }
  window.MLLoadStatus = loadStatus;
  loadStatus(false);
  setInterval(function () { if (!document.hidden) loadStatus(true); }, 60000);

  /* ---------------------------------------------------------- меню на телефоне */
  var burger = $('.burger'), topnav = $('#topnav');
  function closeMenu() { if (!topnav) return; topnav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }
  if (burger && topnav) {
    burger.addEventListener('click', function () {
      var open = topnav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(open));
    });
    topnav.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.topbar')) closeMenu(); });
  }

  /* ---------------------------------------------------------- скролл: панель, параллакс, прогресс, «наверх» */
  var bar = $('.topbar'), prog = $('.progress'), up = $('.to-top');
  var par = $$('[data-parallax]'), depth = $('.depth'), layers = $$('[data-layer]');
  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = scrollY;
    if (bar) bar.classList.toggle('is-scrolled', y > 30);
    if (!reduce) par.forEach(function (p) { if (y < innerHeight * 1.2) p.style.setProperty('--par', (y * 0.3) + 'px'); });
    if (prog) {
      var h = document.documentElement.scrollHeight - innerHeight;
      prog.style.setProperty('--p', h > 0 ? (y / h).toFixed(4) : 0);
      prog.classList.toggle('is-on', y > 200);
    }
    if (depth) {
      // «глубиномер»: от Y 72 наверху до Y −64 у бедрока
      var full = document.documentElement.scrollHeight - innerHeight, name = 'Поверхность';
      layers.forEach(function (s) { if (s.getBoundingClientRect().top < innerHeight * 0.55) name = s.getAttribute('data-layer'); });
      depth.classList.toggle('is-on', y > 200);
      depth.firstElementChild.textContent = 'Y ' + String(Math.round(72 - 136 * (full > 0 ? y / full : 0))).replace('-', '−');
      depth.lastElementChild.textContent = name;
    }
    if (up) up.classList.toggle('is-on', y > 900);
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  if (up) up.addEventListener('click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });

  /* ---------------------------------------------------------- появление секций */
  var reveals = $$('.reveal');
  if (reduce || !('IntersectionObserver' in window)) reveals.forEach(function (e) { e.classList.add('is-in'); });
  else {
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (e) { io.observe(e); });
  }

  /* ---------------------------------------------------------- 3D-наклон и свечение за курсором */
  if (finePointer) {
    document.addEventListener('pointermove', function (e) {
      var g = e.target.closest && e.target.closest('.glow');
      if (!g) return;
      var r = g.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      g.style.setProperty('--mx', x + 'px');
      g.style.setProperty('--my', y + 'px');
      if (reduce || !g.hasAttribute('data-tilt')) return;
      var max = r.width > 500 ? 3 : 6;
      g.classList.add('is-tilting');
      g.style.setProperty('--ry', ((x / r.width - 0.5) * max * 2).toFixed(2) + 'deg');
      g.style.setProperty('--rx', ((0.5 - y / r.height) * max * 2).toFixed(2) + 'deg');
      g.style.setProperty('--ty', '-4px');
    }, { passive: true });
    document.addEventListener('pointerout', function (e) {
      var g = e.target.closest && e.target.closest('[data-tilt]');
      if (!g || (e.relatedTarget && g.contains(e.relatedTarget))) return;
      g.classList.remove('is-tilting');
      g.style.removeProperty('--rx'); g.style.removeProperty('--ry'); g.style.removeProperty('--ty');
    });
  }

  /* ---------------------------------------------------------- фильтр механик */
  var tilesBox = $('[data-tiles]');
  if (tilesBox) {
    var tiles = $$('.tile', tilesBox);
    $$('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.dataset.filter;
        $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var apply = function () { tiles.forEach(function (t) { t.hidden = !(f === '*' || t.dataset.group === f); }); };
        if (document.startViewTransition && !reduce) {
          var vt = document.startViewTransition(apply);
          // быстрые повторные клики прерывают анимацию — это нормально, не шумим в консоль
          [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function (p) { if (p) p.catch(function () {}); });
        } else apply();
      });
    });
  }

  /* ---------------------------------------------------------- события: вкладки */
  var evTabs = $$('.ev-tab');
  if (evTabs.length) {
    var selectEv = function (tab, focus) {
      evTabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
      if (matchMedia('(max-width: 1000px)').matches) tab.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
    };
    evTabs.forEach(function (t, i) {
      t.addEventListener('click', function () { selectEv(t, false); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = null;
        if (k === 'ArrowDown' || k === 'ArrowRight') n = evTabs[(i + 1) % evTabs.length];
        if (k === 'ArrowUp' || k === 'ArrowLeft') n = evTabs[(i - 1 + evTabs.length) % evTabs.length];
        if (k === 'Home') n = evTabs[0];
        if (k === 'End') n = evTabs[evTabs.length - 1];
        if (n) { e.preventDefault(); selectEv(n, true); }
      });
    });
  }

  /* ---------------------------------------------------------- оглавление гайда */
  var toc = $$('.g-toc a');
  if (toc.length && 'IntersectionObserver' in window) {
    var map = {};
    toc.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var so = new IntersectionObserver(function (list) {
      list.forEach(function (e) {
        if (!e.isIntersecting) return;
        toc.forEach(function (a) { a.classList.remove('is-active'); });
        var a = map[e.target.id];
        if (a) { a.classList.add('is-active'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    $$('.g-sec').forEach(function (s) { so.observe(s); });
  }
})();

/* ---------------------------------------------------------- атмосферные искры и угли (Canvas) */
(function () {
  var canvas = document.querySelector('.embers');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = canvas.getContext('2d');
  var w, h, dpr, parts = [], flakes = [], visible = true, running = false;
  var winter = document.documentElement.classList.contains('is-winter');
  var sprite = (function () {
    // Одна заранее нарисованная «искра» — квадрат, как частицы в игре, с мягким свечением.
    var s = document.createElement('canvas'); s.width = s.height = 32;
    var c = s.getContext('2d'), g = c.createRadialGradient(16, 16, 2, 16, 16, 16);
    g.addColorStop(0, 'rgba(251,150,40,.55)'); g.addColorStop(1, 'rgba(245,110,20,0)');
    c.fillStyle = g; c.fillRect(0, 0, 32, 32); c.fillStyle = '#ffd27a'; c.fillRect(11, 11, 10, 10); return s;
  })();
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function spawn(fromBottom) {
    return {
      x: Math.random() * w, y: fromBottom ? h + Math.random() * 40 : Math.random() * h,
      r: Math.random() * 2.2 + 0.8, vy: -(Math.random() * 0.55 + 0.2), vx: (Math.random() - 0.5) * 0.2,
      life: Math.random() * 0.6 + 0.4, t: Math.random() * 6.28, sw: Math.random() * 0.3 + 0.1
    };
  }
  function init() {
    resize();
    var n = Math.round(Math.min(90, w / 16));
    parts = [];
    if (winter) n = Math.round(n / 3);
    for (var i = 0; i < n; i++) parts.push(spawn(false));
    flakes = [];
    if (winter) for (i = 0; i < Math.min(130, w / 9); i++) flakes.push({ x: Math.random() * w, y: Math.random() * h, s: 2 + Math.floor(Math.random() * 3) * 1.5, t: Math.random() * 6.28 });
  }
  function tick() {
    if (!visible || document.hidden) { running = false; return; }
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.t += 0.02; p.x += p.vx + Math.sin(p.t) * p.sw; p.y += p.vy;
      var fade = Math.max(0, Math.min(1, p.y / h)) * p.life;
      if (p.y < -10 || fade <= 0.02) { parts[i] = spawn(true); continue; }
      ctx.globalAlpha = fade * (0.75 + Math.sin(p.t * 3) * 0.25);
      var s = p.r * 6;
      ctx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s);
    }
    if (flakes.length) {
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#e8f1fa';
      for (i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.t += 0.012; f.y += 0.25 + f.s * 0.13; f.x += Math.sin(f.t) * 0.35 - 0.12;
        if (f.y > h - 90) { f.y = -8; f.x = Math.random() * w; }
        if (f.x < -8) f.x = w + 4;
        ctx.globalAlpha = 0.25 + f.s * 0.11;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  function start() { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(tick); } }
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; start(); }).observe(canvas);
  document.addEventListener('visibilitychange', start);
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(init, 150); });
  init(); start();
})();

/* ---------------------------------------------------------- поиск по таблицам гайда */
(function () {
  var input = document.getElementById('g-search-input');
  if (!input) return;
  var count = document.querySelector('.g-search-count');
  var secs = Array.prototype.slice.call(document.querySelectorAll('.g-sec'));
  function norm(s) { return (s || '').toLowerCase().replace(/ё/g, 'е'); }
  function run() {
    var q = norm(input.value.trim());
    var found = 0;
    secs.forEach(function (sec) {
      var rows = sec.querySelectorAll('tbody tr');
      if (!q) {
        sec.hidden = false;
        rows.forEach(function (r) { r.hidden = false; });
        return;
      }
      var head = norm(sec.querySelector('h2') ? sec.querySelector('h2').textContent : '');
      var any = false;
      rows.forEach(function (r) {
        var hit = head.indexOf(q) >= 0 || norm(r.textContent).indexOf(q) >= 0;
        r.hidden = !hit;
        if (hit) { any = true; found++; }
      });
      sec.hidden = !any && head.indexOf(q) < 0;
    });
    count.textContent = q ? (found ? 'Найдено строк: ' + found : 'Ничего не нашлось. Попробуй другое слово.') : '';
  }
  input.addEventListener('input', run);
})();

/* ---------------------------------------------------------- магазин: ник, срок и ссылки на Donatello */
(function () {
  var nick = document.getElementById('shop-nick-input');
  if (!nick) return;
  var KEY = 'ml-shop-nick';
  try {
    nick.value = localStorage.getItem(KEY) || '';
    // Если игрок вошёл в личный кабинет — подставим его ник
    if (!nick.value) { var s = JSON.parse(localStorage.getItem('ml-auth-session') || 'null'); if (s && s.nick) nick.value = s.nick; }
  } catch (e) {}
  var DN = 'https://donatello.to/middlelands';
  var RUB_PER_BYN = 27.7;

  function clean(s) { return (s || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16); }
  function link(a) {
    var n = clean(nick.value);
    var q = [];
    if (a.dataset.uah) q.push('a=' + encodeURIComponent(a.dataset.uah));
    if (n) q.push('c=' + encodeURIComponent(n));
    var what = a.dataset.name + (a.dataset.variant ? ' (' + a.dataset.variant + ')' : '');
    q.push('m=' + encodeURIComponent('[' + a.dataset.code + '] ' + what + (n ? ' — ник ' + n : '')));
    a.href = DN + '?' + q.join('&');
  }
  function all() { document.querySelectorAll('[data-dn]').forEach(link); }

  nick.addEventListener('input', function () {
    var v = clean(nick.value);
    if (v !== nick.value) nick.value = v;
    nick.classList.remove('is-missing');
    try { localStorage.setItem(KEY, v); } catch (e) {}
    all();
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-dn]');
    if (a && !clean(nick.value)) {
      e.preventDefault();
      nick.classList.add('is-missing');
      nick.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(function () { nick.focus(); }, 350);
      if (window.MLToast) window.MLToast('Сначала впиши ник — без него покупку не выдать', 'err');
      return;
    }
    var b = e.target.closest('.sp-var');
    if (!b) return;
    var card = b.closest('[data-product]');
    card.querySelectorAll('.sp-var').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    var rub = +b.dataset.rub;
    card.querySelector('.sp-price [data-rub]').textContent = rub;
    card.querySelector('.sp-price [data-uah]').textContent = b.dataset.uah;
    var byn = rub / RUB_PER_BYN;
    card.querySelector('.sp-price [data-byn]').textContent = (byn < 100 ? byn.toFixed(1) : byn.toFixed(0)).replace('.', ',');
    var dn = card.querySelector('[data-dn]');
    dn.dataset.uah = b.dataset.uah; dn.dataset.code = b.dataset.code; dn.dataset.variant = b.dataset.label;
    link(dn);
  });
  all();
})();
