/* MiddleLands — рейтинг королевств (MLWebAPI GET /kingdoms) и окно профиля лидера.
   Сервер отдаёт только разрешённые поля: никаких координат, нексусов, домов и чанков —
   от территорий приходит лишь их количество (landCount). */
(function () {
  'use strict';
  var Auth = window.MLAuth;
  var list = document.querySelector('[data-kg-list]');
  if (!list || !Auth) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = window.MLEscape || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var ICON = JSON.parse($('#kg-icons').textContent);
  var data = null, tab = 'might';

  function num(n) { return Math.round(n || 0).toLocaleString('ru-RU'); }
  function date(ms) { return new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function safeColor(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#f59e0b'; }
  function members(n) {
    var m = n % 10, h = n % 100;
    return n + ' ' + (m === 1 && h !== 11 ? 'участник' : m >= 2 && m <= 4 && (h < 12 || h > 14) ? 'участника' : 'участников');
  }

  /* ---------------------------------------------------------- загрузка */
  function load() {
    Auth.request('/kingdoms').then(function (d) {
      data = d;
      $('[data-kg-updated]').textContent = 'Королевств на сервере: ' + (d.total || 0) + ' · данные на ' +
        new Date(d.updated || Date.now()).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      render();
    }, function (e) {
      var soon = e.status === 404 || e.status === 503;
      $('[data-kg-updated]').textContent = soon ? 'Рейтинг скоро появится' : 'Сервер недоступен';
      list.innerHTML = '<li class="kg-empty">' + (soon
        ? 'Рейтинг королевств заработает после ближайшего обновления сервера.'
        : esc(e.message || 'Сервер сейчас недоступен') + ' Попробуй обновить страницу через минуту.') + '</li>';
    });
  }

  /* ---------------------------------------------------------- рейтинг */
  function render() {
    var rows = (data && data[tab]) || [];
    $('[data-kg-hint]').hidden = tab !== 'might';
    if (!rows.length) { list.innerHTML = '<li class="kg-empty">Пока ни одного королевства в этом рейтинге. Основай первое — <code class="cmd">/k create</code>.</li>'; return; }
    list.innerHTML = rows.map(function (k, i) {
      var l = k.leader;
      var stats = [
        ['flame', 'Мощь', num(k.might), tab === 'might'],
        ['user', 'Участники', k.members + (k.maxMembers ? ' / ' + k.maxMembers : ''), tab === 'members'],
        ['star', 'Очки ресурсов', num(k.resourcePoints)],
        ['trophy', 'Уровень', k.level],
        ['mountain', 'Земли', num(k.landCount)]
      ];
      return '<li class="kg-card' + (i === 0 ? ' is-first' : '') + '" style="--i:' + i + ';--kc:' + safeColor(k.color) + '">' +
        '<span class="kg-place">' + (i + 1) + '</span>' +
        '<div class="kg-main">' +
          '<h2 class="kg-name">' + (k.tag ? '<span class="kg-tag">' + esc(k.tag) + '</span>' : '') + esc(k.name) +
            (k.pacifist ? '<span class="kg-flag" title="Не участвует в войнах">' + (ICON.shield || '') + 'Пацифисты</span>' : '') + '</h2>' +
          '<p class="kg-sub">' + members(k.members) + (k.online ? ' · <b class="kg-on">' + k.online + ' в игре</b>' : '') +
            (k.since ? ' · основано ' + date(k.since) : '') + '</p>' +
          (k.lore ? '<p class="kg-lore">' + esc(k.lore) + '</p>' : '') +
          '<dl class="kg-stats">' + stats.map(function (s) {
            return '<div' + (s[3] ? ' class="is-key"' : '') + '><dt>' + (ICON[s[0]] || '') + s[1] + '</dt><dd>' + s[2] + '</dd></div>';
          }).join('') + '</dl>' +
        '</div>' +
        (l ? '<button type="button" class="kg-leader" data-kg-leader="' + i + '" aria-label="Профиль лидера ' + esc(l.nick) + '">' +
          '<img src="' + Auth.skin(l.nick).head + '" alt="" width="40" height="40" loading="lazy">' +
          '<span><small>' + (ICON.crown || '') + 'Лидер</small><b>' + esc(l.nick) + '</b></span>' +
          (l.online ? '<i class="kg-dot" title="В игре"></i>' : '') + '</button>' : '') +
      '</li>';
    }).join('');
  }

  var tabs = $$('[data-kg-tab]');
  function select(t, focus) {
    tab = t.getAttribute('data-kg-tab');
    tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    list.setAttribute('aria-labelledby', t.id);
    if (focus) t.focus();
    if (data) render();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      select(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });

  /* ---------------------------------------------------------- профиль лидера */
  var dlg = $('[data-kl]'), model = null, current = null;
  list.addEventListener('click', function (e) {
    var b = e.target.closest('[data-kg-leader]');
    if (!b || !data) return;
    openLeader(data[tab][+b.getAttribute('data-kg-leader')]);
  });

  function openLeader(k) {
    var l = k.leader;
    current = l.nick;
    dlg.style.setProperty('--kc', safeColor(k.color));
    $('[data-kl-name]').textContent = l.nick;
    $('[data-kl-head]').src = Auth.skin(l.nick).head;
    $('[data-kl-role] span').textContent = 'Лидер королевства ' + k.name;
    $('[data-kl-full]').setAttribute('href', 'player.html?nick=' + encodeURIComponent(l.nick));
    $('[data-kl-msg]').hidden = true;
    var places = [];
    if (k.placeMight) places.push('<span class="pl-badge' + (k.placeMight <= 3 ? ' is-top' : '') + '">' + ICON.flame + '<span>#' + k.placeMight + ' по мощи</span></span>');
    if (k.placeMembers) places.push('<span class="pl-badge' + (k.placeMembers <= 3 ? ' is-top' : '') + '">' + ICON.user + '<span>#' + k.placeMembers + ' по участникам</span></span>');
    $('[data-kl-badges]').innerHTML = '<span class="pl-badge is-rank kl-kingdom">' + (ICON.flag || '') + '<span>' + (k.tag ? '<i>' + esc(k.tag) + '</i> ' : '') + esc(k.name) + '</span></span>' + places.join('');
    renderStats(l, null);

    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    if (window.MLSkin3D) {
      if (model) model.setNick(l.nick);
      else window.MLSkin3D.mount($('[data-kl-skin]'), { nick: l.nick, pose: 'hero', zoom: 0.7, angle: 0.4 }).then(function (m) {
        model = m;
        if (current !== l.nick) m.setNick(current);
      });
    }
    // Публичная статистика игрока (тот же белый список, что на его странице)
    Auth.request('/player?nick=' + encodeURIComponent(l.nick)).then(function (d) {
      if (current === l.nick) renderStats(l, d.player || {});
    }, function () {});
  }

  function renderStats(l, p) {
    var rows = [];
    if (l.rank) rows.push(['crown', 'Ранг в королевстве', esc(l.rank)]);
    if (l.donations != null) rows.push(['coins', 'Вклад в королевство', num(l.donations)]);
    if (l.joinedAt) rows.push(['clock', 'В королевстве с', date(l.joinedAt)]);
    if (l.power != null) rows.push(['flame', 'Сила', String(l.power).replace('.', ',')]);
    if (p) {
      if (p.rank) rows.push(['star', 'Привилегия', (p.rank.tier ? esc(p.rank.tier) + ' · ' : '') + esc(p.rank.name)]);
      if (p.hours != null) rows.push(['clock', 'Время в игре', (p.hours < 10 ? String(p.hours).replace('.', ',') : num(p.hours)) + ' ч' + (p.placePlaytime ? ' <small>#' + p.placePlaytime + '</small>' : '')]);
      if (p.firstPlayed) rows.push(['star', 'На сервере с', date(p.firstPlayed)]);
      if (p.balance != null) rows.push(['coins', 'Баланс', num(p.balance) + ' ⛃']);
    }
    $('[data-kl-stats]').innerHTML = rows.map(function (r) {
      return '<div><dt>' + (ICON[r[0]] || '') + r[1] + '</dt><dd>' + r[2] + '</dd></div>';
    }).join('');
  }

  function close() { if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); } }
  $('[data-kl-close]').addEventListener('click', close);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });

  load();
})();
