/* MiddleLands — интерфейс личного кабинета (окно входа и профиль игрока).
   Данные берёт только через window.MLAuth из js/auth-service.js. */
(function () {
  'use strict';
  var dlg = document.getElementById('cabinet');
  var Auth = window.MLAuth;
  if (!dlg || !Auth) return;

  var $ = function (s, r) { return (r || dlg).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || dlg).querySelectorAll(s)); };
  var toast = function (t, k) { if (window.MLToast) window.MLToast(t, k); };
  var esc = window.MLEscape || function (s) { return s; };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var loginForm = $('[data-cab-login]');
  var passForm = $('[data-cab-pass]');
  var views = { login: $('[data-view="login"]'), profile: $('[data-view="profile"]') };

  // Путь к магазину относительно текущей страницы (главная или guides/…)
  var brand = document.querySelector('.topbar .brand');
  var shopHref = brand ? brand.getAttribute('href').replace(/index\.html$/, 'shop.html') : 'shop.html';
  $('[data-shop-link]').setAttribute('href', shopHref + '#privileges');

  $$('[data-demo-note]').forEach(function (n) { n.hidden = !Auth.DEMO_MODE; });

  /* ---------------------------------------------------------- открыть / закрыть */
  function open(tab) {
    closeMenu();
    show(Auth.session() ? 'profile' : 'login');
    if (Auth.session()) selectTab(tab === 'password' ? tabs[1] : tabs[0]);
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
    var s = Auth.session();
    if (s) renderProfile(s);
    if (s) Auth.refresh().then(renderProfile, function (e) {
      if (!Auth.session()) { show('login'); renderHeader(); toast(esc(e.message), 'info'); }
    });
    else setTimeout(function () { loginForm.elements.nick.focus(); }, 60);
  }
  function close() {
    if (!dlg.open) return;
    if (reduce) { dlg.close(); return; }
    dlg.classList.add('is-closing');
    setTimeout(function () { dlg.classList.remove('is-closing'); dlg.close(); }, 240);
  }
  /* мини-профиль в шапке: вошедшему — выпадающее меню, гостю — окно входа */
  var menus = Array.prototype.slice.call(document.querySelectorAll('[data-cab-menu]'));
  function closeMenu() {
    menus.forEach(function (m) { m.hidden = true; });
    document.querySelectorAll('[data-cab-open]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-cab-open]');
    if (btn) {
      e.preventDefault();
      var menu = btn.parentNode.querySelector('[data-cab-menu]');
      if (!Auth.session() || !menu) { open(); return; }
      var willOpen = menu.hidden;
      closeMenu();
      menu.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) { var first = menu.querySelector('[role="menuitem"]'); if (first) first.focus({ preventScroll: true }); }
      return;
    }
    var go = e.target.closest('[data-cab-go]');
    if (go) { open(go.getAttribute('data-cab-go')); return; }
    if (e.target.closest('[data-cab-logout-menu]')) { closeMenu(); doLogout(); return; }
    if (!e.target.closest('[data-cab-menu]')) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMenu();
    var m = e.target.closest && e.target.closest('[data-cab-menu]');
    if (m && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      var items = Array.prototype.slice.call(m.querySelectorAll('[role="menuitem"]'));
      var i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }
  });
  window.MLOpenCabinet = open;
  $$('[data-cab-close]').forEach(function (b) { b.addEventListener('click', close); });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  // клик по затемнённому фону закрывает окно
  dlg.addEventListener('mousedown', function (e) {
    if (e.target !== dlg) return;
    var r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  if (location.hash === '#cabinet') setTimeout(open, 0);

  function show(name) {
    dlg.dataset.mode = name;
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
    if (name === 'profile') renderProfile(Auth.session());
  }

  /* ---------------------------------------------------------- кнопка в шапке */
  function renderHeader() {
    var s = Auth.session();
    document.querySelectorAll('[data-cab-ava]').forEach(function (a) {
      if (s) {
        a.innerHTML = '<img src="' + Auth.skin(s.nick).head + '" alt="" width="34" height="34">';
      } else {
        a.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
      }
    });
    document.querySelectorAll('[data-cab-label]').forEach(function (l) { l.textContent = s ? s.nick : 'Личный кабинет'; });
    document.documentElement.classList.toggle('is-authed', !!s);
    var prof = (s && s.profile) || {};
    document.querySelectorAll('[data-cab-staff]').forEach(function (l) { l.hidden = !(s && !s.demo && prof.staff); });
    document.querySelectorAll('[data-sup-unread]').forEach(function (b) {
      var n = (s && prof.supportUnread) || 0;
      b.hidden = !n; b.textContent = n > 9 ? '9+' : n;
    });
    document.querySelectorAll('[data-cab-mypage]').forEach(function (l) {
      var base = l.getAttribute('href').split('?')[0];
      l.setAttribute('href', s && !s.demo ? base + '?nick=' + encodeURIComponent(s.nick) : base);
      l.hidden = !s || s.demo;
    });
    menus.forEach(function (m) {
      if (!s) { m.hidden = true; return; }
      var p = s.profile || {};
      m.querySelector('[data-cab-menu-ava]').src = Auth.skin(s.nick).head;
      m.querySelector('[data-cab-menu-nick]').textContent = s.nick;
      m.querySelector('[data-cab-menu-rank]').textContent = p.rank ? p.rank.tier + ' · ' + p.rank.name : (p.role || (s.demo ? 'Демо-вход' : 'Странник'));
    });
    document.querySelectorAll('[data-cab-open]').forEach(function (b) { b.setAttribute('aria-label', s ? 'Личный кабинет: ' + s.nick : 'Личный кабинет'); });
  }
  renderHeader();
  document.addEventListener('ml:auth', renderHeader);
  // тихо обновляем профиль при заходе на страницу (и узнаём, не истёк ли вход)
  if (Auth.session() && !Auth.DEMO_MODE) Auth.refresh().then(null, function () {});

  /* ---------------------------------------------------------- вход */
  var nickInput = loginForm.elements.nick;
  var preview = $('[data-nick-preview]');
  var pt;
  nickInput.addEventListener('input', function () {
    var v = nickInput.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
    if (v !== nickInput.value) nickInput.value = v;
    nickInput.removeAttribute('aria-invalid');
    clearTimeout(pt);
    if (Auth.validateNick(v)) { preview.hidden = true; return; }
    pt = setTimeout(function () {
      preview.onload = function () { preview.hidden = false; };
      preview.onerror = function () { preview.hidden = true; };
      preview.src = Auth.skin(v).head;
    }, 350);
  });
  $$('[data-eye]').forEach(function (b) {
    b.addEventListener('click', function () {
      var inp = b.parentNode.querySelector('input');
      var showPass = inp.type === 'password';
      inp.type = showPass ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(showPass));
      b.setAttribute('aria-label', showPass ? 'Скрыть пароль' : 'Показать пароль');
    });
  });

  function fail(form, msg, field) {
    $('[data-cab-err]', form).textContent = msg;
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
    form.classList.remove('is-shake'); void form.offsetWidth; form.classList.add('is-shake');
  }
  function busy(form, on) {
    var b = form.querySelector('[type="submit"]');
    b.classList.toggle('is-loading', on);
    b.disabled = on;
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = loginForm.elements;
    $('[data-cab-err]', loginForm).textContent = '';
    var bad = Auth.validateNick(f.nick.value.trim());
    if (bad) return fail(loginForm, bad, f.nick);
    if (!f.password.value) return fail(loginForm, 'Впиши пароль, которым входишь на сервер', f.password);
    busy(loginForm, true);
    Auth.login(f.nick.value, f.password.value).then(function (s) {
      busy(loginForm, false);
      f.password.value = '';
      renderHeader();
      show('profile');
      toast('С возвращением, <b>' + esc(s.nick) + '</b>!', 'ok');
    }, function (err) {
      busy(loginForm, false);
      fail(loginForm, err.message, f.password);
    });
  });

  /* ---------------------------------------------------------- профиль */
  function hoursText(h) {
    if (h == null) return null;
    if (h < 1) return Math.round(h * 60) + ' мин';
    return (h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h).toLocaleString('ru-RU')) + ' ч';
  }
  function money(v) {
    if (v == null) return null;
    return v.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ⛃';
  }
  function place(n) { return n ? ' <small class="prof-place">#' + n + ' в топе</small>' : ''; }
  function date(ms) {
    return ms ? new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  }
  function renderProfile(s) {
    if (!s) return;
    var p = s.profile || {};
    var sk = Auth.skin(s.nick);
    var body = $('[data-prof-body]');
    body.alt = 'Скин игрока ' + s.nick;
    if (body.getAttribute('src') !== sk.body) body.src = sk.body;
    mount3d(s.nick);
    $('[data-prof-head]').src = sk.head;
    $('[data-prof-nick]').textContent = s.nick;

    var rank = $('[data-prof-rank]');
    if (p.rank) rank.innerHTML = '<span class="rank">' + (p.rank.tier ? '<i>' + esc(p.rank.tier) + '</i>' : '') + esc(p.rank.name) + '</span>';
    else if (p.role) rank.innerHTML = '<span class="rank">' + esc(p.role) + '</span>';
    else rank.textContent = s.demo ? 'Станет известен после подключения' : 'Странник — без привилегии';
    var link = $('[data-shop-link]');
    link.setAttribute('href', shopHref + '#' + (p.rank && p.rank.slug ? p.rank.slug : 'privileges'));

    var bal = money(p.balance);
    $('[data-prof-balance]').innerHTML = bal ? esc(bal) + place(p.placeBalance) : (s.demo ? 'Нет данных в демо' : '—');
    var t = hoursText(p.hours);
    $('[data-prof-time]').innerHTML = t ? esc(t) + place(p.placePlaytime) : (s.demo ? 'Нет данных в демо' : '—');

    var since = $('[data-prof-since]');
    var first = date(p.firstPlayed || p.registered);
    since.hidden = !first;
    if (first) since.textContent = 'На сервере с ' + first + (p.lastLogin ? ' · последний вход ' + date(p.lastLogin) : '');
    renderOnline();
  }
  var model = null, modelNick = null, modelPending = null;
  function mount3d(nick) {
    if (!window.MLSkin3D || !dlg.open) return;
    if (model) { if (modelNick !== nick) { modelNick = nick; model.setNick(nick); } return; }
    if (modelPending) return;
    modelNick = nick;
    modelPending = window.MLSkin3D.mount($('[data-prof-skin]'), { nick: nick, pose: 'hero', zoom: 0.78, angle: -0.35 })
      .then(function (m) { model = m; modelPending = null; if (modelNick !== nick) m.setNick(modelNick); });
  }
  function renderOnline() {
    var s = Auth.session();
    var el = $('[data-prof-online]');
    if (!s || !el) return;
    var d = window.MLStatus;
    var here = null;
    if (s.profile && typeof s.profile.online === 'boolean' && !s.demo) here = s.profile.online;
    if (d && d.online) {
      var list = (d.players && d.players.list) || [];
      if (list.length) here = list.some(function (n) { return String(n.name || n).toLowerCase() === s.nick.toLowerCase(); });
    }
    if (here === null) {
      if (d === undefined) { el.textContent = 'Проверяем…'; return; }
      if (!d || !d.online) { el.textContent = 'Сервер перезагружается'; el.classList.remove('is-ok'); return; }
      here = false;
    }
    el.textContent = here ? 'В игре' : 'Не в игре';
    el.classList.toggle('is-ok', here);
  }
  document.addEventListener('ml:status', renderOnline);

  // вкладки профиля
  var tabs = $$('.prof-tabs [role="tab"]');
  function selectTab(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      selectTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });

  // смена пароля
  passForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = passForm.elements;
    $$('input', passForm).forEach(function (i) { i.removeAttribute('aria-invalid'); });
    $('[data-cab-err]', passForm).textContent = '';
    if (!f.old.value) return fail(passForm, 'Впиши текущий пароль', f.old);
    if (f.new.value.length < Auth.MIN_PASS || f.new.value.length > Auth.MAX_PASS) return fail(passForm, 'Новый пароль — от ' + Auth.MIN_PASS + ' до ' + Auth.MAX_PASS + ' символов', f.new);
    if (f.new.value !== f.again.value) return fail(passForm, 'Пароли не совпадают', f.again);
    busy(passForm, true);
    Auth.changePassword(f.old.value, f.new.value).then(function (r) {
      busy(passForm, false);
      passForm.reset();
      toast(r && r.demo ? 'Демо-режим: пароль на сервере не изменился' : 'Пароль изменён — теперь входи на сервер с новым', r && r.demo ? 'info' : 'ok');
      selectTab(tabs[0]);
      if (r && !r.demo) renderProfile(r);
    }, function (err) {
      busy(passForm, false);
      if (!Auth.session()) { show('login'); renderHeader(); toast(esc(err.message), 'info'); return; }
      fail(passForm, err.message, err.status === 403 ? f.old : null);
    });
  });

  // выход
  $('[data-cab-logout]').addEventListener('click', doLogout);
  function doLogout() {
    var s = Auth.session();
    Auth.logout().then(function () {
      renderHeader();
      selectTab(tabs[0]);
      show('login');
      toast('До встречи' + (s ? ', <b>' + esc(s.nick) + '</b>' : '') + '!', 'info');
    });
  }
})();
