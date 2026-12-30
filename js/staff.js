/* MiddleLands — панель поддержки для стаффа: очередь обращений, тикет с картой игрока,
   шаблоны и действия на сервере (белый список с сервера), смены 4/2, статистика.
   Доступ решает сервер (роль по LuckPerms); сайт лишь прячет интерфейс. */
(function () {
  'use strict';
  var Auth = window.MLAuth, S = window.MLSupport, U = window.MLSupportUI;
  var root = document.querySelector('[data-st]');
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

  var meta = null, staff = null, startedFor = null, staffList = [], rev = null;
  var filters = { status: 'open' }, tickets = [], openId = null, lastMid = 0, stopTicket = null, stopQueue = null;
  var ROLE = { helper: 'Хелпер', moderator: 'Модератор', admin: 'Администратор' };

  /* ---------------------------------------------------------- доступ */
  function start() {
    var s = Auth.session();
    if (!s) { gate('Войди в личный кабинет', 'Панель доступна хелперам, модераторам и администраторам.', true); startedFor = null; return; }
    if (startedFor === s.nick) return;
    startedFor = s.nick;
    S.meta().then(function (m) {
      meta = m;
      $('[data-sp-demo]').hidden = !S.isDemo();
      return S.staff();
    }).then(function (st) {
      staff = st;
      if (!st) { gate('Нет доступа', 'Эта панель только для хелперов, модераторов и администраторов. Если ты в стаффе — перезайди в кабинет.', false); return; }
      $('[data-st-gate]').hidden = true;
      $('[data-st-app]').hidden = false;
      $('[data-st-me]').innerHTML = '<img src="' + Auth.skin(st.nick).head + '" alt="" width="34" height="34"><span><b>' + esc(st.nick) + '</b><small class="sp-role is-' + esc(st.role) + '">' +
        (ROLE[st.role] || esc(st.role)) + (st.team ? ' · ' + esc(st.team.name || st.team.id) : '') + '</small></span>';
      // хелпер видит только 1-ю линию (сервер всё равно режет), moderator/admin — по умолчанию 2-ю
      var line = $('[data-st-f="line"]');
      line.hidden = st.role === 'helper';
      if (st.role !== 'helper') filters.line = '2'; else delete filters.line;
      // список стаффа — для выбора адресата при передаче во 2-ю линию (доступен и хелперу)
      S.staffList().then(function (d) { staffList = d.staff || []; }, function () {});
      loadQueue(true);
      if (!stopQueue) stopQueue = U.poll(function () { return loadQueue(false, true); }, 10000);
    }, function (e) { gate('Сервер недоступен', esc(e.message || ''), false); });
  }
  function gate(h, p, login) {
    $('[data-st-app]').hidden = true;
    $('[data-st-gate]').hidden = false;
    $('[data-st-gate-h]').textContent = h;
    $('[data-st-gate-p]').innerHTML = p;
    $('[data-st-login]').hidden = !login;
    if (stopQueue) stopQueue(); stopQueue = null;
    if (stopTicket) stopTicket(); stopTicket = null;
  }
  function teamName(id) { return ((meta && (meta.teams || []).filter(function (d) { return d.id === id; })[0]) || {}).name || id || '—'; }
  function isMod() { return staff && staff.role !== 'helper'; }
  function me(n) { return !!n && n.toLowerCase() === staff.nick.toLowerCase(); }
  function catName(id) { return ((meta && meta.categories.filter(function (d) { return d.id === id; })[0]) || {}).name || id; }

  /* ---------------------------------------------------------- вкладки */
  var tabs = $$('[data-st-tab]');
  function selectTab(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) t.focus();
    var k = t.getAttribute('data-st-tab');
    if (k === 'shifts') loadShifts();
    if (k === 'stats') loadStats('30d');
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      selectTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });

  /* ---------------------------------------------------------- очередь */
  var qTimer = null;
  $('[data-st-filters]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-st-status] button');
    if (!b) return;
    $$('[data-st-status] button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    filters.status = b.getAttribute('data-v');
    loadQueue(false);
  });
  $('[data-st-filters]').addEventListener('change', function (e) {
    var k = e.target.getAttribute('data-st-f');
    if (!k || k === 'q') return;
    filters[k] = e.target.type === 'checkbox' ? (e.target.checked ? 1 : '') : e.target.value;
    loadQueue(false);
  });
  $('[data-st-f="q"]').addEventListener('input', function (e) {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { filters.q = e.target.value.trim(); loadQueue(false); }, 300);
  });

  var revKey = '';
  function loadQueue(first, poll) {
    var f = Object.assign({}, filters), key = JSON.stringify(filters);
    if (key !== revKey) { rev = null; revKey = key; }
    if (poll && rev != null) f.rev = rev;
    return S.queue(f).then(function (d) {
      rev = d.rev != null ? d.rev : null;
      if (d.unchanged) return;
      tickets = d.tickets || [];
      var c = d.counts || {};
      $$('[data-c]').forEach(function (i) { var v = c[i.getAttribute('data-c')]; i.textContent = v ? v : ''; });
      var badge = $('[data-st-count]'), waiting = c.unassigned || 0;
      badge.hidden = !waiting; badge.textContent = waiting;
      document.title = (waiting ? '(' + waiting + ') ' : '') + 'Панель поддержки — MiddleLands';
      renderQueue();
      if (first) {
        var qs = new URLSearchParams(location.search);
        var want = +(qs.get('t') || qs.get('ticket')) || 0;
        if (want) openTicket(want);
      }
    }, function (e) { if (e.status === 403) { startedFor = null; gate('Нет доступа', 'Сервер не подтвердил роль стаффа.', false); } });
  }
  function renderQueue() {
    var list = $('[data-st-list]');
    if (!tickets.length) { list.innerHTML = '<li class="sp-empty">Пусто — все обращения разобраны</li>'; return; }
    list.innerHTML = tickets.map(function (t) {
      var wait = t.status === 'open' && !t.firstResponseAt ? Date.now() - t.createdAt : 0;
      var hot = wait > 15 * 60e3;
      return '<li><button type="button" class="sp-item st-item' + (t.id === openId ? ' is-active' : '') + (t.unread ? ' is-unread' : '') + (hot ? ' is-hot' : '') + '" data-id="' + t.id + '">' +
        '<span class="sp-item-top">' + U.status(t.status) + (t.playerOnline ? '<i class="st-on" title="Игрок в сети"></i>' : '') + '<span class="st-src">' + (t.source === 'game' ? 'Игра' : 'Сайт') + '</span>' +
        '<time>' + (wait ? 'ждёт ' + U.ago(t.createdAt) : U.ago(t.updatedAt)) + '</time></span>' +
        '<span class="st-who"><img src="' + Auth.skin(t.player).head + '" alt="" width="20" height="20" loading="lazy"><b>' + esc(t.player) + '</b>' +
        '<small>' + esc(catName(t.category)) + '</small></span>' +
        '<b class="st-title">' + esc(t.title) + '</b>' +
        '<small class="st-ass">' + (t.line === 2 ? '<span class="st-line">2-я линия</span>' : '') + (t.assignee ? 'Взял: ' + esc(t.assignee) : 'Никто не взял') + '</small>' +
        (t.unread ? '<i class="sp-dot" aria-label="Новые сообщения"></i>' : '') + '</button></li>';
    }).join('');
  }
  $('[data-st-list]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]');
    if (b) openTicket(+b.getAttribute('data-id'));
  });

  /* ---------------------------------------------------------- тикет */
  var thread = $('[data-st-thread]'), card = $('[data-st-card]'), current = null;
  function openTicket(id) {
    if (stopTicket) stopTicket();
    openId = id; lastMid = 0;
    renderQueue();
    $('[data-st-hello]').hidden = true;
    $('[data-st-ticket]').hidden = false;
    if (matchMedia('(max-width: 860px)').matches) $('[data-st-ticket]').scrollIntoView({ block: 'start' });
    thread.innerHTML = '<p class="sp-empty">Загружаем…</p>';
    card.innerHTML = '';
    setT(id);
    S.ticket(id).then(function (d) {
      if (openId !== id) return;
      current = d.ticket;
      renderThread(d.ticket, d.messages || []);
      loadCard(d.ticket.player);
      stopTicket = U.poll(function () { return refresh(id); }, 2500);
    }, function (e) { thread.innerHTML = '<p class="sp-empty">' + esc(e.message) + '</p>'; });
  }
  function headHtml(t) {
    var mine = me(t.assignee), open = t.status !== 'closed', btns = [];
    // helper берёт только 1-ю линию и не перехватывает чужие; moderator/admin — любые (force)
    if (open && !mine && (isMod() || (t.line !== 2 && !t.assignee)))
      btns.push('<button class="btn btn-gold btn-sm" type="button" data-st-take>' + (t.assignee ? 'Забрать себе' : 'Взять в работу') + '</button>');
    if (open && t.line !== 2) btns.push('<button class="btn btn-ghost btn-sm" type="button" data-st-up>Во 2-ю линию</button>');
    if (open && t.line === 2 && isMod()) btns.push('<button class="btn btn-ghost btn-sm" type="button" data-st-down>В 1-ю линию</button>');
    if (open && (mine || isMod())) btns.push('<button class="btn btn-ghost btn-sm" type="button" data-st-close>Закрыть</button>');
    if (!open && isMod()) btns.push('<button class="btn btn-ghost btn-sm" type="button" data-st-reopen>Открыть снова</button>');
    return '<header class="sp-th-head"><div><h2>' + esc(t.title) + '</h2><p>' + U.status(t.status) + ' · №' + t.id + ' · ' + esc(catName(t.category)) +
      ' · ' + (t.line === 2 ? '<b class="st-line">2-я линия</b>' : '1-я линия') + ' · ' + (t.source === 'game' ? 'из игры' : 'с сайта') +
      (t.playerOnline ? ' · <span class="is-on">игрок в сети</span>' : '') +
      (t.assignee ? ' · взял <b>' + esc(t.assignee) + '</b>' : '') +
      (t.firstResponseAt ? ' · первый ответ через ' + U.dur(t.firstResponseAt - t.createdAt) : '') +
      (t.stars ? ' · оценка ' + '★'.repeat(t.stars) : '') + '</p>' +
      (t.line === 2 && t.escalatedBy ? '<p class="st-esc">Передал <b>' + esc(t.escalatedBy) + '</b>' + (t.escalatedAt ? ' ' + U.ago(t.escalatedAt) : '') + ': ' + esc(t.escalateReason || '') + '</p>' : '') + '</div><div class="st-head-act">' + btns.join('') + '</div></header>';
  }
  function composer(t) {
    if (t.status === 'closed') return '<p class="sp-closed">Обращение закрыто' + (t.closedAt ? ' ' + U.day(t.closedAt).toLowerCase() + ' в ' + U.time(t.closedAt) : '') + '.</p>';
    var tpl = meta.templates || [];
    // хелпер в чужом тикете и во 2-й линии пишет только заметки
    var noteOnly = !isMod() && (t.line === 2 || (t.assignee && !me(t.assignee)));
    return '<form class="sp-compose st-compose" data-st-compose>' +
      (tpl.length ? '<div class="st-tpl" aria-label="Шаблоны ответов">' + tpl.map(function (x) {
        return '<button type="button" class="chip-btn" data-tpl="' + esc(x.id) + '">' + esc(x.title) + '</button>'; }).join('') + '</div>' : '') +
      '<textarea name="text" rows="3" maxlength="' + ((meta.limits || {}).textMax || 1000) + '" placeholder="' + (noteOnly ? 'Заметка для стаффа — игрок её не увидит' : 'Ответ игроку… (Ctrl+Enter — отправить)') + '"></textarea>' +
      '<div class="st-compose-bar"><label class="st-check"><input type="checkbox" name="internal"' + (noteOnly ? ' checked disabled' : '') + '>Внутренняя заметка (игрок не увидит)</label>' +
      '<button class="btn btn-gold btn-sm" type="submit">Отправить</button></div></form>';
  }
  function renderThread(t, msgs) {
    thread.innerHTML = headHtml(t) + '<ol class="sp-feed" data-st-feed>' + U.messages(msgs, staff.nick) + '</ol>' + composer(t);
    thread.dataset.status = t.status + '|' + (t.assignee || '');
    lastMid = msgs.length ? msgs[msgs.length - 1].id : 0;
    var feed = $('[data-st-feed]', thread);
    feed.scrollTop = feed.scrollHeight;
  }
  function refresh(id) {
    return S.ticket(id, lastMid).then(function (d) {
      if (openId !== id) return;
      var t = d.ticket, fresh = (d.messages || []).filter(function (m) { return m.id > lastMid; });
      current = t;
      if (t.status + '|' + (t.assignee || '') !== thread.dataset.status) {
        var draft = ($('textarea', thread) || {}).value || '';
        return S.ticket(id).then(function (f) {
          renderThread(f.ticket, f.messages || []);
          var ta = $('textarea', thread); if (ta) ta.value = draft;
          loadQueue(false);
        });
      }
      $('.sp-th-head', thread).outerHTML = headHtml(t);
      if (!fresh.length) return;
      var feed = $('[data-st-feed]', thread), stick = U.nearBottom(feed);
      feed.insertAdjacentHTML('beforeend', U.messages(fresh, staff.nick).replace(/<li class="sp-day">.*?<\/li>/g, ''));
      lastMid = fresh[fresh.length - 1].id;
      if (stick) feed.scrollTop = feed.scrollHeight;
    });
  }
  thread.addEventListener('click', function (e) {
    var tp = e.target.closest('[data-tpl]');
    if (tp) {
      var x = meta.templates.filter(function (y) { return y.id === tp.getAttribute('data-tpl'); })[0];
      var ta = $('textarea', thread);
      ta.value = (ta.value ? ta.value + '\n' : '') + x.text.replace(/\{staff\}/g, staff.nick).replace(/\{player\}/g, current.player);
      ta.focus();
      return;
    }
    if (e.target.closest('[data-st-take]')) return run(S.take(openId, !!(current && current.assignee)), 'Обращение твоё');
    if (e.target.closest('[data-st-up]')) return escalate();
    if (e.target.closest('[data-st-down]')) { if (confirm('Вернуть обращение хелперам 1-й линии?')) run(S.deescalate(openId), 'Возвращено в 1-ю линию'); return; }
    if (e.target.closest('[data-st-close]')) { if (confirm('Закрыть обращение?')) run(S.close(openId), 'Обращение закрыто'); return; }
    if (e.target.closest('[data-st-reopen]')) run(S.reopen(openId), 'Обращение снова открыто');
  });
  function escalate() {
    var mods = staffList.filter(function (s) { return s.role !== 'helper'; });
    ask({ title: 'Передать во 2-ю линию', text: 'Обращение уйдёт модераторам и администраторам. Укажи причину — её увидят они и игрок в системном сообщении.',
      needsText: true, label: 'Причина (3–200 символов)', min: 3, max: 200,
      to: mods.length ? mods : null }).then(function (r) {
      if (!r) return;
      run(S.escalate(openId, r.text, r.to || null), 'Передано во 2-ю линию');
    });
  }
  function run(p, ok) {
    return p.then(function () { toast(ok, 'ok'); openTicket(openId); loadQueue(false); }, function (er) { toast(esc(errText(er)), 'info'); });
  }
  function errText(er) {
    if (er.code === 'taken_by_other' && er.data && er.data.assignee) return 'Обращение уже взял ' + er.data.assignee;
    if (er.code === 'player_offline') return 'Игрок не в сети';
    if (er.code === 'rate' || er.code === 'cooldown') return 'Слишком часто — подожди ' + ((er.data && er.data.retryAfterSec) || 10) + ' с';
    return er.message || 'Ошибка';
  }
  thread.addEventListener('submit', function (e) {
    if (!e.target.matches('[data-st-compose]')) return;
    e.preventDefault();
    var f = e.target, txt = f.elements.text.value.trim();
    if (!txt) return;
    var btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    var note = f.elements.internal.checked;
    S.send(openId, txt, note).then(function () {
      btn.disabled = false; f.elements.text.value = ''; if (!f.elements.internal.disabled) f.elements.internal.checked = false;
      return refresh(openId);
    }, function (er) { btn.disabled = false; toast(esc(errText(er)), 'info'); });
  });
  thread.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea')) { e.preventDefault(); e.target.form.requestSubmit(); }
  });

  /* ---------------------------------------------------------- карточка игрока и действия */
  function loadCard(nick) {
    card.innerHTML = '<p class="sp-empty">…</p>';
    S.player(nick).then(function (d) {
      var p = d.player || {}, k = p.kingdom;
      var acts = meta.actions || [];
      card.innerHTML =
        '<div class="st-card-head"><img src="' + Auth.skin(nick).head + '" alt="" width="44" height="44"><div><b>' + esc(p.nick || nick) + '</b>' +
        '<small class="' + (p.online ? 'is-on' : '') + '">' + (p.online ? '● в игре' : 'не в игре') + '</small></div></div>' +
        '<dl class="st-facts">' +
          (p.rank ? '<div><dt>Привилегия</dt><dd>' + (p.rank.tier ? esc(p.rank.tier) + ' · ' : '') + esc(p.rank.name) + '</dd></div>' : '') +
          (k ? '<div><dt>Королевство</dt><dd>' + (k.leader ? '👑 ' : '') + esc(k.name) + '</dd></div>' : '') +
          (p.hours != null ? '<div><dt>В игре</dt><dd>' + Math.round(p.hours) + ' ч</dd></div>' : '') +
          (p.firstPlayed ? '<div><dt>С нами с</dt><dd>' + new Date(p.firstPlayed).toLocaleDateString('ru-RU') + '</dd></div>' : '') +
          '<div><dt>Обращений</dt><dd>' + (p.ticketsCount || 0) + '</dd></div>' +
        '</dl>' +
        ((p.lastTickets || []).filter(function (x) { return x.id !== openId; }).length ? '<p class="st-card-h">Прошлые обращения</p><ul class="st-past">' +
          p.lastTickets.filter(function (x) { return x.id !== openId; }).map(function (x) {
            return '<li><button type="button" data-open="' + x.id + '">' + U.status(x.status) + esc(x.title) + '</button></li>'; }).join('') + '</ul>' : '') +
        (acts.length ? '<p class="st-card-h">Действия на сервере</p><div class="st-acts">' + acts.map(function (a) {
          return '<button type="button" class="btn btn-ghost btn-sm btn-block" data-act="' + esc(a.id) + '">' + esc(a.title) + '</button>'; }).join('') +
          '</div><p class="cab-note">Каждое действие записывается в журнал сервера.</p>' : '') +
        '<a class="st-card-link" href="player.html?nick=' + encodeURIComponent(nick) + '" target="_blank">Публичный профиль →</a>';
    }, function () { card.innerHTML = '<p class="sp-empty">Нет данных об игроке</p>'; });
  }
  card.addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]');
    if (o) { openTicket(+o.getAttribute('data-open')); return; }
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var a = meta.actions.filter(function (x) { return x.id === b.getAttribute('data-act'); })[0];
    ask({ title: a.title + ' — ' + (current ? current.player : ''), text: a.confirm || 'Выполнить действие?', needsText: a.needsText, max: 1000 }).then(function (r) {
      if (!r) return;
      S.action(openId, a.id, r.text).then(function () { toast('Готово — записано в журнал', 'ok'); refresh(openId); },
        function (er) { toast(esc(errText(er)), 'info'); });
    });
  });
  var dlg = $('[data-st-confirm]');
  /** Окно подтверждения: {title, text, needsText, label, min, max, to:[staff]|null} → Promise<{text, to}|null> */
  function ask(a) {
    return new Promise(function (resolve) {
      $('[data-stc-title]', dlg).textContent = a.title;
      $('[data-stc-text]', dlg).textContent = a.text;
      var field = $('[data-stc-field]', dlg), input = $('[data-stc-input]', dlg), lab = $('[data-stc-label]', dlg);
      var toWrap = $('[data-stc-to]', dlg), toSel = $('select', toWrap);
      field.hidden = !a.needsText; input.value = ''; input.required = !!a.needsText;
      input.minLength = a.min || 0; input.maxLength = a.max || 1000;
      if (lab) lab.textContent = a.label || 'Сообщение игроку';
      toWrap.hidden = !a.to;
      if (a.to) toSel.innerHTML = '<option value="">Всей модерации</option>' + a.to.map(function (s) {
        return '<option value="' + esc(s.nick) + '">' + esc(s.nick) + ' — ' + (ROLE[s.role] || esc(s.role)) + (s.online ? ' · в сети' : '') + '</option>'; }).join('');
      dlg.returnValue = '';
      dlg.addEventListener('close', function h() {
        dlg.removeEventListener('close', h);
        if (dlg.returnValue !== 'ok') return resolve(null);
        resolve({ text: a.needsText ? input.value.trim() : '', to: a.to ? toSel.value : '' });
      });
      dlg.showModal();
      (a.needsText ? input : $('[data-stc-ok]', dlg)).focus();
    });
  }

  /* ---------------------------------------------------------- смены */
  var month = null;
  function loadShifts() {
    var box = $('[data-st-shifts]');
    month = month || new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 7);
    box.innerHTML = '<p class="sp-empty">Загружаем график…</p>';
    // .catch и для ошибок отрисовки: иначе «Загружаем график…» висит вечно
    S.shifts(month).then(function (d) { renderShifts(box, d || {}); })
      .catch(function (e) { box.innerHTML = '<p class="sp-empty">Не удалось показать график: ' + esc((e && e.message) || 'ошибка') + '</p>'; });
  }
  function renderShifts(box, d) {
    var sh = meta.shifts || [];
    // вне смены сервер отдаёт current: {shift: null, staff: []} — это «смены нет», а не пустой объект смены
    var cur = d.current && d.current.shift ? d.current : null;
    if (cur && !Array.isArray(cur.staff)) cur.staff = [];
    var slot = cur ? sh.filter(function (x) { return x.id === cur.shift; })[0] : null;
    var curTitle = cur ? String((slot && slot.title) || cur.shift).replace(/^Open\s*/, 'Смена ') : null;
    // часы берём с сервера; запасная строка — если он не прислал смены
    var offHours = sh.length && sh[0].from && sh[sh.length - 1].to ? sh[sh.length - 1].to + '–' + sh[0].from : '23:00–10:00';
    var today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    var schedule = Array.isArray(d.schedule) ? d.schedule : [];
    var dates = []; schedule.forEach(function (r) { if (dates.indexOf(r.date) < 0) dates.push(r.date); });
    var meLow = staff.nick.toLowerCase();
    var onShift = !!d.myOpen || !!(cur && cur.staff.some(function (s) { return s.openedAt && s.nick.toLowerCase() === meLow; }));
    var label = { planned: 'план', opened: 'вышел', late: 'опоздал', missed: 'пропуск' };
    box.innerHTML =
      '<div class="st-now">' +
        '<div><p class="st-card-h">Сейчас по МСК</p><h2>' + (curTitle ? esc(curTitle) : 'Вне смен (' + esc(offHours) + ')') + '</h2>' +
        (cur ? '<ul class="st-onduty">' + (cur.staff.length ? cur.staff.map(function (s) {
          return '<li class="' + (s.openedAt ? 'is-on' : '') + '"><img src="' + Auth.skin(s.nick).head + '" alt="" width="24" height="24">' + esc(s.nick) +
            '<small>' + (s.openedAt ? 'с ' + U.time(s.openedAt) : 'ещё не открыл') + '</small></li>'; }).join('') : '<li>Никого по графику</li>') + '</ul>' : '') + '</div>' +
        '<div class="st-open">' + sh.map(function (x) {
          var can = d.canOpen === x.id;
          return '<button class="btn ' + (can ? 'btn-gold' : 'btn-ghost') + '" type="button" data-shift="' + esc(x.id) + '"' + (can ? '' : ' disabled') + '>' + esc(x.title) + '</button>';
        }).join('') + (onShift ? '<button class="btn btn-ghost btn-sm" type="button" data-shift-close>Закрыть смену</button>' : '') +
        '<p class="cab-note">Открыть можно за 15 минут до начала и до конца смены; позже 10 минут — опоздание. Время сверяет сервер.</p></div>' +
      '</div>' +
      '<div class="st-month"><button type="button" class="chip-btn" data-month="-1" aria-label="Предыдущий месяц">←</button><b>' +
        new Date(month + '-15').toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/^./, function (c) { return c.toUpperCase(); }) +
        '</b><button type="button" class="chip-btn" data-month="1" aria-label="Следующий месяц">→</button>' +
        '<span class="st-legend"><i class="is-opened"></i>вышел<i class="is-late"></i>опоздал<i class="is-missed"></i>пропуск<i class="is-planned"></i>план</span></div>' +
      '<div class="st-cal-wrap"><table class="st-cal"><thead><tr><th>Дата</th>' + sh.map(function (x) { return '<th>' + esc(x.from) + '–' + esc(x.to) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        dates.map(function (dt) {
          var wd = new Date(dt + 'T12:00:00').toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric' });
          return '<tr class="' + (dt === today ? 'is-today' : '') + '"><th>' + wd + '</th>' + sh.map(function (x) {
            var r = schedule.filter(function (y) { return y.date === dt && y.shift === x.id; })[0];
            return '<td>' + (r && r.team ? '<span class="st-team" title="' + esc(teamName(r.team)) + '">' + esc(r.team) + '</span>' : '') + (r ? (r.staff || []).map(function (s) {
              return '<span class="st-sh is-' + esc(s.status) + (s.nick.toLowerCase() === meLow ? ' is-me' : '') + '" title="' + esc(label[s.status] || s.status) + '">' + esc(s.nick) + '</span>';
            }).join('') : '') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>' +
      (schedule.some(function (r) { return r.staff && r.staff.length; }) ? '' :
        '<p class="cab-note">В графике пока никого: хелперов нужно распределить по командам — в игре <code class="cmd">/shift team &lt;ник&gt; &lt;A|B&gt;</code>.</p>');
  }
  $('[data-st-shifts]').addEventListener('click', function (e) {
    var m = e.target.closest('[data-month]');
    if (m) {
      var dt = new Date(month + '-15'); dt.setMonth(dt.getMonth() + +m.getAttribute('data-month'));
      month = dt.toISOString().slice(0, 7); loadShifts(); return;
    }
    if (e.target.closest('[data-shift-close]')) {
      if (confirm('Закрыть свою смену?')) S.closeShift().then(function () { toast('Смена закрыта', 'ok'); loadShifts(); }, function (er) { toast(esc(errText(er)), 'info'); });
      return;
    }
    var b = e.target.closest('[data-shift]');
    if (b && !b.disabled) S.openShift(b.getAttribute('data-shift')).then(function () { toast('Смена открыта — хорошей работы!', 'ok'); loadShifts(); },
      function (er) {
        var m = { shift_window: 'Сейчас не время этой смены', shift_open: 'Смена уже открыта', not_planned: 'Тебя нет в графике на эту смену' }[er.code];
        toast(esc(m || errText(er)), 'info');
      });
  });

  /* ---------------------------------------------------------- статистика */
  function loadStats(period) {
    var box = $('[data-st-stats]');
    box.innerHTML = '<p class="sp-empty">Считаем…</p>';
    S.stats({ period: period }).then(function (d) { renderStats(box, d.staff || [], period); }, function (e) { box.innerHTML = '<p class="sp-empty">' + esc(e.message) + '</p>'; });
  }
  function renderStats(box, rows, period) {
    rows = rows.slice().sort(function (a, b) { return b.activityScore - a.activityScore; });
    var mine = rows.filter(function (r) { return r.nick.toLowerCase() === staff.nick.toLowerCase(); })[0];
    var periods = [['7d', '7 дней'], ['30d', '30 дней'], ['all', 'Всё время']];
    function cardHtml(r) {
      return '<div class="st-kpis">' + [
        ['Взял', r.taken], ['Закрыл', r.closed], ['Передал во 2-ю', r.escalated || 0], ['Смен отработано', r.shiftsWorked],
        ['Пропуски / опоздания', r.shiftsMissed + ' / ' + r.shiftsLate], ['Первый ответ', U.dur(r.avgFirstResponseMs)],
        ['До закрытия', U.dur(r.avgResolveMs)], ['Оценка игроков', r.rating ? r.rating.toFixed(1).replace('.', ',') + ' ★ <small>(' + r.ratingCount + ')</small>' : '—'],
        ['Рейтинг активности', r.activityScore]
      ].map(function (k) { return '<div><dt>' + k[0] + '</dt><dd>' + k[1] + '</dd></div>'; }).join('') + '</div>';
    }
    box.innerHTML =
      '<div class="st-periods">' + periods.map(function (p) {
        return '<button type="button" class="chip-btn" aria-pressed="' + (p[0] === period) + '" data-period="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
      (mine ? '<h2 class="st-h2">Моя карточка</h2><dl>' + cardHtml(mine) + '</dl>' : '') +
      (rows.length > 1 ? '<h2 class="st-h2">Хелперы</h2><div class="st-cal-wrap"><table class="st-table"><thead><tr><th>#</th><th>Хелпер</th><th>Команда</th><th>Взял</th><th>Закрыл</th><th>Во 2-ю</th><th>Смены</th><th>Пропуски</th><th>1-й ответ</th><th>Оценка</th><th>Активность</th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          var max = rows[0].activityScore || 1;
          return '<tr><td>' + (i + 1) + '</td><td class="st-nick"><img src="' + Auth.skin(r.nick).head + '" alt="" width="22" height="22">' + esc(r.nick) + '</td>' +
            '<td>' + esc(teamName(r.team)) + '</td><td>' + r.taken + '</td><td>' + r.closed + '</td><td>' + (r.escalated || 0) + '</td><td>' + r.shiftsWorked + '</td>' +
            '<td class="' + (r.shiftsMissed > 2 ? 'is-bad' : '') + '">' + r.shiftsMissed + '</td><td>' + U.dur(r.avgFirstResponseMs) + '</td>' +
            '<td>' + (r.rating ? r.rating.toFixed(1).replace('.', ',') + ' ★' : '—') + '</td>' +
            '<td><span class="st-bar"><i style="width:' + Math.round(r.activityScore / max * 100) + '%"></i></span>' + r.activityScore + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '');
  }
  $('[data-st-stats]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-period]');
    if (b) loadStats(b.getAttribute('data-period'));
  });

  document.addEventListener('ml:auth', start);
  start();
})();
