/* MiddleLands — топы игроков. Таблицы уже есть в HTML (срез data/leaderboards.json);
   скрипт подтягивает живые данные с MLWebAPI (/tops), ставит 3D-модели лидеров
   и меняет модель по клику на строку. */
(function () {
  'use strict';
  var boards = Array.prototype.slice.call(document.querySelectorAll('[data-board]'));
  if (!boards.length) return;
  var models = {};
  var esc = window.MLEscape || function (s) { return String(s); };

  function fmt(v, d) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: d || 0, minimumFractionDigits: 0 }); }
  function value(kind, r) {
    if (kind === 'playtime') return fmt(r.hours, r.hours < 100 ? 1 : 0) + ' ч';
    if (kind === 'balance') return fmt(r.balance) + ' ⛃';
    if (r.rub != null) return fmt(r.rub) + ' ₽';
    return '<span class="tp-tier">' + esc(r.tier || '') + '</span>' + esc(r.rank || '');
  }
  function me() { var s = window.MLAuth && window.MLAuth.session(); return s ? s.nick.toLowerCase() : ''; }

  function render(kind, rows) {
    var list = document.querySelector('[data-tp-list="' + kind + '"]');
    if (!list || !rows || !rows.length) return;
    var mine = me();
    list.innerHTML = rows.map(function (r, i) {
      return '<li><button type="button" class="tp-row' + (i === 0 ? ' is-first' : '') + (r.nick.toLowerCase() === mine ? ' is-me' : '') +
        '" data-nick="' + esc(r.nick) + '" aria-pressed="' + (i === 0) + '">' +
        '<span class="tp-place">' + (r.place || i + 1) + '</span>' +
        '<img class="tp-ava" src="https://mc-heads.net/avatar/' + encodeURIComponent(r.nick) + '/32" alt="" width="28" height="28" loading="lazy">' +
        '<span class="tp-nick">' + esc(r.nick) + '</span><span class="tp-val">' + value(kind, r) + '</span></button></li>';
    }).join('');
    var board = list.closest('[data-board]');
    select(board, rows[0].nick, false);
  }

  function select(board, nick, user) {
    var leader = board.querySelector('[data-tp-leader]');
    if (leader) leader.textContent = nick;
    var prof = board.querySelector('[data-tp-profile]');
    if (prof) prof.setAttribute('href', 'player.html?nick=' + encodeURIComponent(nick));
    board.querySelectorAll('.tp-row').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-nick') === nick)); });
    var m = models[board.getAttribute('data-board')];
    var stage = board.querySelector('[data-tp-stage]');
    if (m) m.setNick(nick);
    else { var f = stage.querySelector('[data-skin-fallback]'); if (f) f.src = 'https://mc-heads.net/body/' + encodeURIComponent(nick) + '/right'; }
    if (user) { stage.classList.remove('is-swap'); void stage.offsetWidth; stage.classList.add('is-swap'); }
  }

  document.addEventListener('click', function (e) {
    var row = e.target.closest('.tp-row');
    if (!row) return;
    select(row.closest('[data-board]'), row.getAttribute('data-nick'), true);
  });

  // 3D-модели лидеров
  function mountAll() {
    if (!window.MLSkin3D) return;
    boards.forEach(function (b) {
      var first = b.querySelector('.tp-row[aria-pressed="true"]') || b.querySelector('.tp-row');
      var kind = b.getAttribute('data-board');
      window.MLSkin3D.mount(b.querySelector('[data-tp-stage]'), {
        nick: first ? first.getAttribute('data-nick') : 'Steve',
        pose: b.getAttribute('data-pose'), zoom: 0.9, rotate: true,
        angle: kind === 'playtime' ? 0.45 : kind === 'balance' ? -0.3 : 0.2
      }).then(function (m) {
        models[kind] = m;
        var cur = b.querySelector('.tp-row[aria-pressed="true"]');
        if (cur && first && cur !== first) m.setNick(cur.getAttribute('data-nick'));
      });
    });
  }
  if (document.readyState === 'complete') mountAll(); else addEventListener('load', mountAll);

  // живые данные
  function apply(d, live) {
    // топ в рублях (MLWebAPI 1.6.0+) занимает место топа привилегий
    if (d.donors && d.donors.length) {
      var b = document.querySelector('[data-board="donate"]');
      if (b) {
        b.querySelector('h2').textContent = 'Топ донатеров';
        b.querySelector('[data-tp-lead]').textContent = 'Больше всех поддержали сервер, в рублях';
        b.querySelector('[data-tp-motto]').textContent = 'Главный меценат сервера';
      }
      d.donate = d.donors;
    } else delete d.donate; // сервер ещё без сумм: оставляем рубли из среза
    ['donate', 'playtime', 'balance'].forEach(function (k) { if (d[k] && d[k].length) render(k, d[k]); });
    var up = document.querySelector('[data-tp-updated]');
    if (up && d.updated) up.textContent = (live ? 'Живые данные с сервера · ' : 'Данные на ') + new Date(d.updated).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }
  var Auth = window.MLAuth;
  if (Auth && Auth.API_URL) {
    Auth.api('/tops').then(function (d) {
      if (d && (d.playtime || []).length) apply(d, true);
    }, function () {});
  }
  // подсветка своей строки после входа
  document.addEventListener('ml:auth', function () {
    var mine = me();
    document.querySelectorAll('.tp-row').forEach(function (b) { b.classList.toggle('is-me', !!mine && b.getAttribute('data-nick').toLowerCase() === mine); });
  });
  var mine0 = me();
  if (mine0) document.querySelectorAll('.tp-row').forEach(function (b) { b.classList.toggle('is-me', b.getAttribute('data-nick').toLowerCase() === mine0); });
})();
