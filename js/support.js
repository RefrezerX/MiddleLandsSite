/* MiddleLands — страница «Поддержка» игрока: создание обращения, список, переписка.
   Открытый тикет обновляется опросом раз в 2,5 с (только пока вкладка видна). */
(function () {
  'use strict';
  var Auth = window.MLAuth, S = window.MLSupport, U = window.MLSupportUI;
  var root = document.querySelector('[data-sp]');
  if (!root || !Auth || !S || !U) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  // ?t=№ в адресе, остальные параметры (например, ?demo) сохраняем
  function setT(id) {
    var u = new URLSearchParams(location.search);
    u.delete('ticket');
    if (id) u.set('t', id); else u.delete('t');
    var qs = u.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }
  var esc = U.esc, toast = window.MLToast || function () {};

  var app = $('[data-sp-app]'), gate = $('[data-sp-gate]'), listEl = $('[data-sp-list]');
  var form = $('[data-sp-form]'), thread = $('[data-sp-thread]'), hello = $('[data-sp-hello]');
  var meta = null, tickets = [], openId = null, lastMid = 0, stopPoll = null, listPoll = null;

  // Подсказки из вики по словам в теме (ищем по заголовкам гайдов)
  var TIPS = [
    [/молот|кузн|наковальн|горн|ковк/i, 'guides/smithing.html', 'Кузнечное дело'],
    [/рыб|удочк|клёв/i, 'guides/fishing.html', 'Рыбалка'],
    [/королевств|\/k |нексус/i, 'guides/kingdoms.html', 'Королевства'],
    [/готов|еда|кухн|рецепт/i, 'guides/cooking.html', 'Кулинария'],
    [/класс|навык|прокач/i, 'guides/classes.html', 'Классы'],
    [/привилег|донат|оплат|кейс/i, 'shop.html', 'Магазин и привилегии'],
    [/зайти|подключ|адрес|ip|лаунчер/i, 'guides/start.html', 'Первые шаги']
  ];

  var startedFor = null;
  function start() {
    var s = Auth.session();
    gate.hidden = !!s;
    app.hidden = !s;
    if (!s) { stopAll(); startedFor = null; return; }
    if (startedFor === s.nick) return; // ml:auth приходит и при обновлении профиля — не перезапускаемся
    startedFor = s.nick;
    S.meta().then(function (m) {
      meta = m;
      $('[data-sp-demo]').hidden = !S.isDemo();
      renderCats();
      loadList(true);
      if (!listPoll) listPoll = U.poll(function () { return loadList(false); }, 15000);
    }, function (e) {
      if (!e.offline) return fail(e);
      app.hidden = true; startedFor = null;
      gate.hidden = false;
      gate.innerHTML = '<h2>Скоро здесь</h2><p>' + esc(e.message) + '</p>';
    });
  }
  function stopAll() { if (stopPoll) stopPoll(); stopPoll = null; if (listPoll) listPoll(); listPoll = null; }
  function fail(e) {
    if (!Auth.session()) { start(); return; }
    toast(esc(e.message || 'Сервер недоступен'), 'info');
  }

  /* ---------------------------------------------------------- список */
  function loadList(first) {
    return S.my().then(function (d) {
      tickets = d.tickets || [];
      renderList();
      if (first) {
        // ?ticket= — ссылка, которую сервер шлёт в игру и Discord; ?t= — наш собственный адрес
        var qs = new URLSearchParams(location.search);
        var want = +(qs.get('t') || qs.get('ticket') || location.hash.replace('#t', '')) || 0;
        var sess = Auth.session(), isStaff = !!(sess && sess.profile && sess.profile.staff);
        if (want && tickets.some(function (t) { return t.id === want; })) openTicket(want);
        else if (want && isStaff) { location.replace('staff.html?t=' + want); return; } // чужой тикет у стаффа — открываем в панели
        else if (!tickets.length) showForm();
      }
    }, fail);
  }
  function renderList() {
    if (!tickets.length) { listEl.innerHTML = '<li class="sp-empty">Обращений пока нет</li>'; return; }
    listEl.innerHTML = tickets.map(function (t) {
      var lm = t.lastMessage;
      return '<li><button type="button" class="sp-item' + (t.id === openId ? ' is-active' : '') + (t.unread ? ' is-unread' : '') + '" data-id="' + t.id + '">' +
        '<span class="sp-item-top">' + U.status(t.status) + '<time>' + U.ago(t.updatedAt) + '</time></span>' +
        '<b>' + esc(t.title) + '</b>' +
        (lm ? '<small>' + esc(lm.author) + ': ' + esc(lm.text) + '</small>' : '') +
        (t.unread ? '<i class="sp-dot" aria-label="Есть новые ответы"></i>' : '') + '</button></li>';
    }).join('');
  }
  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]');
    if (b) openTicket(+b.getAttribute('data-id'));
  });

  /* ---------------------------------------------------------- новое обращение */
  function renderCats() {
    var box = $('[data-sp-cats]');
    box.innerHTML = '<legend>Тема</legend>' + meta.categories.map(function (c, i) {
      return '<label class="sp-cat"><input type="radio" name="category" value="' + esc(c.id) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>';
    }).join('');
  }
  function showForm() {
    if (stopPoll) stopPoll(); stopPoll = null;
    openId = null; renderList();
    thread.hidden = true; hello.hidden = true; form.hidden = false;
    $('[data-sp-err]', form).textContent = '';
    form.elements.title.focus();
    setT(null);
  }
  // у игрока может быть только одно незакрытое обращение и кулдаун после закрытия прошлого
  function newTicket() {
    var open = tickets.filter(function (t) { return t.status !== 'closed'; })[0];
    if (open) { toast('У тебя уже есть открытое обращение — продолжим в нём', 'info'); openTicket(open.id); return; }
    S.meta(true).then(function (m) {
      meta = Object.assign(meta || {}, m);
      if (m.openTicketId) { toast('У тебя уже есть открытое обращение — продолжим в нём', 'info'); loadList(false).then(function () { openTicket(m.openTicketId); }); return; }
      if (m.cooldownLeftSec > 0) { toast('Новое обращение можно создать через ' + mins(m.cooldownLeftSec), 'info'); return; }
      showForm();
    }, function () { showForm(); });
  }
  function mins(sec) { var m = Math.ceil(sec / 60); return m <= 1 ? 'минуту' : m + ' мин'; }
  $('[data-sp-new]').addEventListener('click', newTicket);
  $('[data-sp-cancel]').addEventListener('click', function () { form.hidden = true; hello.hidden = false; });
  form.elements.title.addEventListener('input', function () {
    var v = form.elements.title.value, hits = TIPS.filter(function (t) { return t[0].test(v); }).slice(0, 2);
    var tips = $('[data-sp-tips]');
    tips.hidden = !hits.length;
    tips.innerHTML = hits.length ? 'Возможно, ответ уже есть: ' + hits.map(function (h) { return '<a href="' + h[1] + '" target="_blank">' + h[2] + '</a>'; }).join(', ') : '';
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements, err = $('[data-sp-err]', form);
    var title = f.title.value.trim(), text = f.text.value.trim(), cat = (form.querySelector('input[name="category"]:checked') || {}).value;
    var tmin = (meta.limits && meta.limits.textMin) || 5;
    if (title.length < 3) { err.textContent = 'Опиши проблему в заголовке — хотя бы 3 символа'; f.title.focus(); return; }
    if (text.length < tmin) { err.textContent = 'Добавь подробностей — хотя бы ' + tmin + ' символов'; f.text.focus(); return; }
    var btn = form.querySelector('[type="submit"]');
    btn.disabled = true; err.textContent = '';
    S.create({ category: cat, title: title, text: text }).then(function (d) {
      btn.disabled = false;
      form.reset(); renderCats();
      toast('Обращение отправлено — хелперы уже видят его', 'ok');
      loadList(false).then(function () { openTicket(d.ticket.id); });
    }, function (e2) {
      btn.disabled = false;
      if (e2.code === 'ticket_open' && e2.data && e2.data.ticketId) {
        toast('У тебя уже есть открытое обращение — продолжим в нём', 'info');
        return loadList(false).then(function () { openTicket(e2.data.ticketId); });
      }
      err.textContent = e2.code === 'cooldown' ? 'Новое обращение можно создать через ' + mins((e2.data && e2.data.retryAfterSec) || 300)
        : e2.code === 'rate' ? 'Слишком часто — подожди немного' : e2.message;
    });
  });

  /* ---------------------------------------------------------- переписка */
  // страница игрока никогда не показывает внутренние заметки стаффа (даже если смотрит стафф — свой тикет)
  function pub(list) { return (list || []).filter(function (m) { return !m.internal; }); }
  function openTicket(id) {
    if (stopPoll) stopPoll();
    openId = id; lastMid = 0;
    renderList();
    form.hidden = true; hello.hidden = true; thread.hidden = false;
    if (matchMedia('(max-width: 860px)').matches) thread.scrollIntoView({ block: 'start' });
    thread.innerHTML = '<p class="sp-empty">Загружаем переписку…</p>';
    setT(id);
    S.ticket(id).then(function (d) {
      if (openId !== id) return;
      renderThread(d.ticket, d.messages || []);
      stopPoll = U.poll(function () { return refresh(id); }, 2500);
    }, function (e) { thread.innerHTML = '<p class="sp-empty">' + esc(e.message) + '</p>'; });
  }
  function head(t) {
    var cat = (meta.categories.filter(function (c) { return c.id === t.category; })[0] || {}).name || '';
    return '<header class="sp-th-head"><div><h2>' + esc(t.title) + '</h2>' +
      '<p>' + U.status(t.status) + ' · №' + t.id + (cat ? ' · ' + esc(cat) : '') +
      (t.status === 'closed' ? '' : t.assignee ? ' · отвечает <b>' + esc(t.assignee) + '</b>' : ' · ждёт хелпера') + '</p></div>' +
      (t.status !== 'closed' ? '<button class="btn btn-ghost btn-sm" type="button" data-sp-close>Закрыть</button>' : '') + '</header>';
  }
  function composer(t) {
    if (t.status === 'closed') {
      return '<div class="sp-closed">' + (t.stars
        ? 'Спасибо за оценку: ' + '★'.repeat(t.stars) + '<span class="sp-dim">' + '★'.repeat(5 - t.stars) + '</span>'
        : '<p>Обращение закрыто. Оцени, как тебе помогли:</p><div class="sp-stars" role="group" aria-label="Оценка">' +
          [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" aria-label="' + n + ' из 5">★</button>'; }).join('') + '</div>') +
        '<p class="cab-note">Нужна ещё помощь — создай новое обращение.</p></div>';
    }
    return '<form class="sp-compose" data-sp-compose><label class="sr" for="sp-msg">Сообщение</label>' +
      '<textarea id="sp-msg" name="text" rows="2" maxlength="1000" placeholder="Напиши ответ… (Ctrl+Enter — отправить)"></textarea>' +
      '<button class="btn btn-gold" type="submit" aria-label="Отправить">' + sendIco + '</button></form>';
  }
  var sendIco = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 12 16-8-6 17-3-7z"/><path d="m11 14 9-10"/></svg>';

  function renderThread(t, msgs) {
    var me = Auth.session().nick;
    msgs = pub(msgs);
    thread.innerHTML = head(t) + '<ol class="sp-feed" data-sp-feed>' + U.messages(msgs, me) + '</ol>' + composer(t);
    thread.dataset.status = t.status;
    lastMid = msgs.length ? msgs[msgs.length - 1].id : 0;
    var feed = $('[data-sp-feed]', thread);
    feed.scrollTop = feed.scrollHeight;
  }
  function refresh(id) {
    return S.ticket(id, lastMid).then(function (d) {
      if (openId !== id) return;
      var t = d.ticket, msgs = d.messages || [];
      if (t.status !== thread.dataset.status) { return S.ticket(id).then(function (f) { renderThread(f.ticket, f.messages || []); loadList(false); }); }
      if (!msgs.length) return;
      var feed = $('[data-sp-feed]', thread), stick = U.nearBottom(feed);
      var fresh = msgs.filter(function (m) { return m.id > lastMid; });
      if (!fresh.length) return;
      feed.insertAdjacentHTML('beforeend', U.messages(pub(fresh), Auth.session().nick).replace(/<li class="sp-day">.*?<\/li>/g, ''));
      lastMid = fresh[fresh.length - 1].id;
      if (stick) feed.scrollTop = feed.scrollHeight;
      $('.sp-th-head', thread).outerHTML = head(t);
    });
  }
  thread.addEventListener('submit', function (e) {
    if (!e.target.matches('[data-sp-compose]')) return;
    e.preventDefault();
    var ta = e.target.elements.text, txt = ta.value.trim();
    if (!txt) return;
    var btn = e.target.querySelector('button');
    btn.disabled = true;
    S.send(openId, txt).then(function () {
      btn.disabled = false; ta.value = '';
      return refresh(openId);
    }, function (err) {
      btn.disabled = false;
      if (err.code === 'ticket_closed') { toast('Обращение уже закрыто', 'info'); openTicket(openId); return; }
      toast(esc(err.code === 'rate' ? 'Слишком часто — подожди немного' : err.message), 'info');
    });
  });
  thread.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea')) {
      e.preventDefault(); e.target.form.requestSubmit();
    }
  });
  thread.addEventListener('click', function (e) {
    if (e.target.closest('[data-sp-close]')) {
      if (!confirm('Закрыть обращение? Если вопрос не решён — лучше дождись ответа хелпера.')) return;
      S.close(openId).then(function () { openTicket(openId); loadList(false); }, function (er) { toast(esc(er.message), 'info'); });
      return;
    }
    var st = e.target.closest('[data-star]');
    if (st) S.rate(openId, +st.getAttribute('data-star')).then(function () { toast('Спасибо! Оценка поможет хелперам', 'ok'); openTicket(openId); },
      function (er) { toast(esc(er.message), 'info'); });
  });

  document.addEventListener('ml:auth', start);
  start();
})();
