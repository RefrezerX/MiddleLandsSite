/* MiddleLands — страница «Идеи и баги»: форма, лента с фильтрами, голосование. */
(function () {
  'use strict';
  var Ideas = window.MLIdeas, Auth = window.MLAuth;
  var form = document.querySelector('[data-idea-form]');
  var feed = document.querySelector('[data-idea-feed]');
  if (!Ideas || !form || !feed) return;
  var esc = window.MLEscape || function (s) { return String(s); };
  var toast = function (t, k) { if (window.MLToast) window.MLToast(t, k); };
  var all = [], filter = 'top';

  var STATUS = { 'new': ['Новое', 'st-new'], review: ['На рассмотрении', 'st-review'], progress: ['В работе', 'st-progress'], done: ['Решено', 'st-done'], rejected: ['Отклонено', 'st-rejected'] };
  var ICO = {
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    bug: '<rect x="7" y="7" width="10" height="13" rx="5"/><path d="M9 7a3 3 0 0 1 6 0M3 13h4M17 13h4M4 8l3 2M20 8l-3 2M4 19l3-2M20 19l-3-2M12 11v9"/>'
  };
  function ico(n) { return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[n] + '</svg>'; }
  function when(ms) {
    var d = (Date.now() - ms) / 1000;
    if (d < 60) return 'только что';
    if (d < 3600) return Math.floor(d / 60) + ' мин назад';
    if (d < 86400) return Math.floor(d / 3600) + ' ч назад';
    return new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  }

  /* ---------- форма ---------- */
  function renderAuthor() {
    var s = Auth && Auth.session();
    var el = form.querySelector('[data-idea-author]');
    var note = form.querySelector('[data-idea-mode]');
    if (s) el.innerHTML = '<img src="' + Auth.skin(s.nick).head + '" alt="" width="24" height="24">Отправишь от имени <b>' + esc(s.nick) + '</b>';
    else el.innerHTML = 'Чтобы предложение было от твоего ника и ты мог голосовать, <button type="button" class="link-btn" data-cab-open>войди в кабинет</button>.';
    note.textContent = Ideas.mode === 'local'
      ? 'Сервер сейчас недоступен: предложение сохранится только в этом браузере.'
      : 'Предложения видят все игроки. Статус ставит администрация.';
  }
  renderAuthor();
  document.addEventListener('ml:auth', function () { renderAuthor(); load(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements, err = form.querySelector('[data-cab-err]');
    err.textContent = '';
    var data = { type: f.type.value, title: f.title.value.trim(), text: f.text.value.trim() };
    if (data.title.length < 5) { err.textContent = 'Заголовок — хотя бы 5 символов'; f.title.focus(); return; }
    if (data.text.length < 10) { err.textContent = 'Опиши подробнее — хотя бы 10 символов'; f.text.focus(); return; }
    var s = Auth && Auth.session();
    if (Ideas.mode === 'server' && (!s || s.demo)) { if (window.MLOpenCabinet) window.MLOpenCabinet(); err.textContent = 'Сначала войди в личный кабинет'; return; }
    var btn = form.querySelector('[type="submit"]');
    btn.classList.add('is-loading'); btn.disabled = true;
    Ideas.add(data).then(function (it) {
      btn.classList.remove('is-loading'); btn.disabled = false;
      form.reset();
      all.unshift(it);
      setFilter('new');
      toast(data.type === 'bug' ? 'Спасибо! Баг записан' : 'Спасибо! Идея опубликована', 'ok');
    }, function (e2) {
      btn.classList.remove('is-loading'); btn.disabled = false;
      err.textContent = e2.message;
      if (e2.status === 401 && window.MLOpenCabinet) window.MLOpenCabinet();
    });
  });

  /* ---------- лента ---------- */
  function sorted() {
    var l = all.slice();
    if (filter === 'idea' || filter === 'bug') l = l.filter(function (x) { return x.type === filter && x.status !== 'done'; });
    if (filter === 'done') l = l.filter(function (x) { return x.status === 'done'; });
    if (filter === 'new') l.sort(function (a, b) { return b.created - a.created; });
    else l.sort(function (a, b) { return b.votes - a.votes || b.created - a.created; });
    return l;
  }
  function card(x) {
    var st = STATUS[x.status] || STATUS['new'];
    return '<li class="id-card glow' + (x.status === 'done' ? ' is-done' : '') + '" data-id="' + esc(x.id) + '">' +
      '<button type="button" class="id-vote" data-vote="' + esc(x.id) + '" aria-pressed="' + !!x.voted + '" aria-label="Поддержать: ' + esc(x.title) + '">' +
      ico('up') + '<b>' + x.votes + '</b></button>' +
      '<div class="id-main"><p class="id-meta"><span class="id-kind id-' + x.type + '">' + ico(x.type === 'bug' ? 'bug' : 'bulb') + (x.type === 'bug' ? 'Баг' : 'Идея') + '</span>' +
      '<span class="id-status ' + st[1] + '">' + st[0] + '</span>' + (x.local ? '<span class="id-status st-local">Только у тебя</span>' : '') +
      (Ideas.canResolve && !x.local ? '<button type="button" class="id-done" role="checkbox" data-done="' + esc(x.id) + '" aria-checked="' + (x.status === 'done') + '" aria-label="Решено: ' + esc(x.title) + '"><i>' + ico('check') + '</i>Решено</button>' : '') + '</p>' +
      '<h3>' + esc(x.title) + '</h3><p class="id-text">' + esc(x.text).replace(/\n/g, '<br>') + '</p>' +
      (x.answer ? '<p class="id-answer"><b>Ответ администрации:</b> ' + esc(x.answer) + '</p>' : '') +
      '<p class="id-by"><img src="https://mc-heads.net/avatar/' + encodeURIComponent(x.author) + '/24" alt="" width="20" height="20" loading="lazy">' + esc(x.author) + ' · ' + when(x.created) + '</p></div></li>';
  }
  function render() {
    var l = sorted();
    feed.innerHTML = l.length ? l.map(card).join('')
      : '<li class="id-empty">' + (all.length ? 'В этом разделе пока пусто.' : 'Пока ни одного предложения — стань первым!') + '</li>';
  }
  function setFilter(f) {
    filter = f;
    document.querySelectorAll('[data-idea-filter]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-idea-filter') === f)); });
    render();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-idea-filter]');
    if (b) { setFilter(b.getAttribute('data-idea-filter')); return; }
    var dn = e.target.closest('[data-done]');
    if (dn) {
      var it = all.filter(function (i) { return String(i.id) === dn.getAttribute('data-done'); })[0];
      if (!it || dn.disabled) return;
      dn.disabled = true;
      Ideas.done(+it.id, it.status !== 'done').then(function (n) {
        it.status = n.status;
        render();
        var again = feed.querySelector('[data-done="' + it.id + '"]');
        if (again) again.focus({ preventScroll: true });
        toast(it.status === 'done' ? 'Отмечено как решённое' : 'Отметка «Решено» снята', 'ok');
      }, function (e3) { dn.disabled = false; toast(esc(e3.message), 'err'); });
      return;
    }
    var v = e.target.closest('[data-vote]');
    if (!v) return;
    var s = Auth && Auth.session();
    if (Ideas.mode === 'server' && (!s || s.demo)) { toast('Войди в личный кабинет, чтобы голосовать', 'info'); if (window.MLOpenCabinet) window.MLOpenCabinet(); return; }
    var id = v.getAttribute('data-vote');
    var x = all.filter(function (i) { return String(i.id) === id; })[0];
    if (!x) return;
    // мгновенный отклик, потом сверяемся с сервером
    x.voted = !x.voted; x.votes += x.voted ? 1 : -1;
    v.setAttribute('aria-pressed', String(x.voted)); v.querySelector('b').textContent = x.votes;
    v.classList.remove('is-pop'); void v.offsetWidth; v.classList.add('is-pop');
    Ideas.vote(x.local ? x.id : +x.id).then(function (it) {
      if (it) { x.votes = it.votes; x.voted = it.voted; v.querySelector('b').textContent = x.votes; v.setAttribute('aria-pressed', String(x.voted)); }
    }, function (e2) {
      x.voted = !x.voted; x.votes += x.voted ? 1 : -1;
      v.setAttribute('aria-pressed', String(x.voted)); v.querySelector('b').textContent = x.votes;
      toast(esc(e2.message), 'err');
    });
  });

  function load() {
    Ideas.list().then(function (l) { all = l; renderAuthor(); render(); }, function (e) {
      feed.innerHTML = '<li class="id-empty">Не удалось загрузить предложения: ' + esc(e.message) + '</li>';
    });
  }
  load();
})();
