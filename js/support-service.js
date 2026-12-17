/* MiddleLands — данные поддержки (тикеты, смены, статистика стаффа).
   Единственная точка связи страниц /support и /staff с сервером: MLWebAPI 1.4.0 + MLSupport,
   контракт — TestServer/docs_claude/MLSupport/API_CONTRACT.md (v3).
   Роль стаффа определяет сервер по LuckPerms — сайт её только показывает.

   Первая линия — хелперы-сменщики (команды A/B, график 4/2). Вторая линия — moderator/admin,
   туда тикет передают только вручную (escalate). Категории — просто метки.

   Пока MLSupport не стоит, сервер отвечает 503 support_off (или 404 у старого MLWebAPI) —
   страницы показывают «скоро». Демо-режим (данные в localStorage этого браузера) — только
   на локальной сборке или с ?demo; демо-стафф: ?demo=helper|moderator|admin. */
(function () {
  'use strict';
  var Auth = window.MLAuth;
  if (!Auth) return;

  var mode = null; // 'api' | 'demo'
  var modePromise = null;
  var params = new URLSearchParams(location.search);
  var DEMO_ROLE = /^(helper|moderator|admin)$/.test(params.get('demo') || '') ? params.get('demo') : null;
  var DEMO_OK = params.has('demo') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function req(path, opts) { return Auth.request(path, Object.assign({ auth: true }, opts || {})); }
  function post(path, body) { return req(path, { method: 'POST', body: body || {} }); }

  function detect() {
    if (modePromise) return modePromise;
    modePromise = (Auth.API_URL && !Auth.DEMO_MODE && !DEMO_ROLE
      ? req('/support/meta').then(function (m) { mode = 'api'; return m; }, function (e) {
          var off = e.status === 404 || e.status === 503 || e.code === 'support_off';
          if (DEMO_OK && (off || e.status === 0 || e.status >= 500)) { mode = 'demo'; return Demo.meta(); }
          modePromise = null;
          if (off) { var x = new Error('Поддержка на сайте скоро заработает. Пока пиши /help в игре или в наш Discord.'); x.offline = true; throw x; }
          throw e;
        })
      : Promise.resolve().then(function () { mode = 'demo'; return Demo.meta(); }));
    return modePromise;
  }
  function q(o) {
    var s = Object.keys(o || {}).filter(function (k) { return o[k] !== undefined && o[k] !== null && o[k] !== ''; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&');
    return s ? '?' + s : '';
  }
  function call(apiFn, demoFn) { return detect().then(function () { return mode === 'api' ? apiFn() : demoFn(); }); }
  function T(id) { return '/support/tickets/' + encodeURIComponent(id); }

  var S = {
    isDemo: function () { return mode === 'demo'; },
    /** Справочники и состояние игрока (openTicketId, cooldownLeftSec). refresh — перечитать с сервера. */
    meta: function (refresh) {
      if (refresh && mode === 'api') return req('/support/meta');
      return detect();
    },
    /** {role, team:{id,name}|null, nick} или null. */
    staff: function () {
      return detect().then(function () {
        if (mode === 'demo') return Demo.staff();
        var s = Auth.session();
        return (s && s.profile && s.profile.staff) || null;
      });
    },
    // игрок
    my: function () { return call(function () { return req('/support/my'); }, Demo.my); },
    create: function (t) { return call(function () { return post('/support/tickets', t); }, function () { return Demo.create(t); }); },
    ticket: function (id, since) { return call(function () { return req(T(id) + q({ since: since })); }, function () { return Demo.ticket(id, since); }); },
    send: function (id, text, internal) {
      return call(function () { return post(T(id) + '/messages', { text: text, internal: !!internal }); }, function () { return Demo.send(id, text, internal); });
    },
    close: function (id) { return call(function () { return post(T(id) + '/close'); }, function () { return Demo.setStatus(id, 'closed'); }); },
    rate: function (id, stars) { return call(function () { return post(T(id) + '/rate', { stars: stars }); }, function () { return Demo.rate(id, stars); }); },
    // стафф
    queue: function (f) { return call(function () { return req('/support/queue' + q(f)); }, function () { return Demo.queue(f || {}); }); },
    take: function (id, force) { return call(function () { return post(T(id) + '/take', force ? { force: true } : {}); }, function () { return Demo.take(id); }); },
    escalate: function (id, reason, to) {
      return call(function () { return post(T(id) + '/escalate', to ? { reason: reason, to: to } : { reason: reason }); }, function () { return Demo.escalate(id, reason, to); });
    },
    deescalate: function (id) { return call(function () { return post(T(id) + '/deescalate'); }, function () { return Demo.deescalate(id); }); },
    reopen: function (id) { return call(function () { return post(T(id) + '/reopen'); }, function () { return Demo.setStatus(id, 'work'); }); },
    action: function (id, action, text) {
      return call(function () { return post(T(id) + '/action', text ? { action: action, text: text } : { action: action }); }, function () { return Demo.action(id, action, text); });
    },
    player: function (nick) { return call(function () { return req('/support/player' + q({ nick: nick })); }, function () { return Demo.player(nick); }); },
    staffList: function () { return call(function () { return req('/support/staff'); }, Demo.staffList); },
    shifts: function (month) { return call(function () { return req('/support/shifts' + q({ month: month })); }, function () { return Demo.shifts(month); }); },
    openShift: function (shift) { return call(function () { return post('/support/shifts/open', { shift: shift }); }, function () { return Demo.openShift(shift); }); },
    closeShift: function () { return call(function () { return post('/support/shifts/close'); }, Demo.closeShift); },
    stats: function (f) { return call(function () { return req('/support/stats' + q(f)); }, function () { return Demo.stats(f || {}); }); }
  };

  /* ================================================================ демо-режим */
  var Demo = (function () {
    var KEY = 'ml-support-demo-v3';
    var H = 3600e3, D = 24 * H, rev = 1;
    var TEAMS = [{ id: 'A', name: 'Команда A' }, { id: 'B', name: 'Команда B' }];
    var STAFF = [
      { nick: 'Arlen', role: 'helper', team: 'A' }, { nick: 'Mirra', role: 'helper', team: 'A' }, { nick: 'Tovik', role: 'helper', team: 'A' },
      { nick: 'Selvin', role: 'helper', team: 'B' }, { nick: 'Kasha', role: 'helper', team: 'B' }, { nick: 'Dorn', role: 'helper', team: 'B' },
      { nick: 'Varg', role: 'moderator', team: null }, { nick: 'Refrezer', role: 'admin', team: null }
    ];
    function me() { var s = Auth.session(); return s ? s.nick : 'Steve'; }
    function meStaff() {
      if (!DEMO_ROLE) return null;
      return { nick: me(), role: DEMO_ROLE, team: DEMO_ROLE === 'helper' ? TEAMS[0] : null };
    }
    function isMod() { var s = meStaff(); return !!s && s.role !== 'helper'; }
    function load() {
      try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.tickets) return d; } catch (e) {}
      return seed();
    }
    function save(d) { rev++; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    function sys(d, t, text) { d.messages[t.id].push({ id: ++d.mseq, author: 'Поддержка', authorRole: 'system', text: text, at: Date.now(), internal: false }); }
    function seed() {
      var now = Date.now(), p = me();
      var d = { seq: 100, mseq: 1000, tickets: [], messages: {} };
      function add(t, msgs) {
        t.id = ++d.seq;
        t.line = t.line || 1; t.escalatedBy = t.escalatedBy || null; t.escalatedAt = t.escalatedAt || null; t.escalateReason = t.escalateReason || null;
        t.stars = t.stars || null; t.firstResponseAt = null; t.closedAt = t.status === 'closed' ? t.updatedAt : null;
        d.messages[t.id] = msgs.map(function (m) { return Object.assign({ id: ++d.mseq, internal: false }, m); });
        var fr = d.messages[t.id].filter(function (m) { return m.authorRole !== 'player' && m.authorRole !== 'system' && !m.internal; })[0];
        if (fr) t.firstResponseAt = fr.at;
        d.tickets.push(t);
      }
      add({ title: 'Не могу заправить огненный молот', category: 'question', source: 'site', status: 'work', player: p, assignee: 'Mirra', createdAt: now - 3 * H, updatedAt: now - 20 * 60e3 },
        [{ author: p, authorRole: 'player', text: 'Кладу стержни на курсор и кликаю по молоту — ничего не происходит.', at: now - 3 * H },
         { author: 'Mirra', authorRole: 'helper', text: 'Привет! Возьми молот в одну руку, стержни в другую и нажми ПКМ без Shift. Получилось?', at: now - 20 * 60e3 }]);
      add({ title: 'Пропали вещи после рестарта', category: 'bug', source: 'site', status: 'closed', player: p, assignee: 'Arlen', createdAt: now - 3 * D, updatedAt: now - 2 * D, stars: 5 },
        [{ author: p, authorRole: 'player', text: 'После рестарта из сундука в доме пропали алмазы.', at: now - 3 * D },
         { author: 'Arlen', authorRole: 'helper', text: 'Проверили по логам — вещи вернули в сундук. Если что-то ещё не так, пиши!', at: now - 2 * D - 2 * H },
         { author: 'Поддержка', authorRole: 'system', text: 'Обращение закрыто', at: now - 2 * D }]);
      add({ title: 'Игрок гриферит у спавна', category: 'question', source: 'game', status: 'open', player: 'Notch', assignee: null, createdAt: now - 7 * 60e3, updatedAt: now - 7 * 60e3 },
        [{ author: 'Notch', authorRole: 'player', text: 'Игрок jeb_ ломает мосты у спавна уже полчаса', at: now - 7 * 60e3 }]);
      add({ title: 'Не пришла привилегия после оплаты', category: 'donate', source: 'site', status: 'open', player: 'Dinnerbone', assignee: null, createdAt: now - 42 * 60e3, updatedAt: now - 30 * 60e3,
        line: 2, escalatedBy: 'Arlen', escalatedAt: now - 30 * 60e3, escalateReason: 'Нужна проверка платежа — у хелперов нет доступа' },
        [{ author: 'Dinnerbone', authorRole: 'player', text: 'Оплатил «Рыцаря» 20 минут назад, в игре привилегии нет. Номер заказа 48213.', at: now - 42 * 60e3 },
         { author: 'Поддержка', authorRole: 'system', text: 'Arlen передал обращение во 2-ю линию: Нужна проверка платежа — у хелперов нет доступа', at: now - 30 * 60e3 }]);
      add({ title: 'Как вступить в королевство?', category: 'question', source: 'game', status: 'work', player: 'Grumm', assignee: 'Tovik', createdAt: now - 2 * H, updatedAt: now - 90 * 60e3 },
        [{ author: 'Grumm', authorRole: 'player', text: 'как вступить в королевство', at: now - 2 * H },
         { author: 'Tovik', authorRole: 'helper', text: 'Лидер должен прислать приглашение: /k invite ник. Потом ты пишешь /k accept.', at: now - 90 * 60e3 },
         { author: 'Tovik', authorRole: 'helper', text: 'Игрок новенький, предложил гайд по королевствам.', at: now - 89 * 60e3, internal: true }]);
      save(d);
      return d;
    }
    function view(t, d, staffView) {
      var msgs = (d.messages[t.id] || []).filter(function (m) { return staffView || !m.internal; });
      var last = msgs[msgs.length - 1];
      var o = Object.assign({}, t, { unread: 0, lastMessage: last ? { author: last.author, text: last.text.slice(0, 120), at: last.at } : null });
      if (staffView) o.playerOnline = t.player === 'Notch'; else delete o.playerOnline;
      return o;
    }
    function find(d, id) {
      var t = d.tickets.filter(function (x) { return x.id === +id; })[0];
      if (!t) throw fail('Обращение не найдено', 404, 'not_found');
      return t;
    }
    function fail(msg, status, code, extra) { var e = new Error(msg); e.status = status || 400; e.code = code; e.data = Object.assign({ error: msg, code: code }, extra || {}); return e; }
    function delay(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 140); }); }
    function rej(e) { return new Promise(function (_, j) { setTimeout(function () { j(e); }, 140); }); }
    function canSee(t) { return !!meStaff() || t.player.toLowerCase() === me().toLowerCase(); }
    function wrap(fn) { return function () { try { return fn.apply(null, arguments); } catch (e) { return rej(e); } }; }

    return {
      staff: function () { return meStaff(); },
      meta: function () {
        var d = load(), mine = d.tickets.filter(function (t) { return t.player.toLowerCase() === me().toLowerCase() && t.status !== 'closed'; })[0];
        return {
          demo: true,
          categories: [{ id: 'question', name: 'Вопрос' }, { id: 'bug', name: 'Баг' }, { id: 'complaint', name: 'Жалоба' },
            { id: 'donate', name: 'Донат и оплата' }, { id: 'other', name: 'Другое' }],
          teams: TEAMS,
          templates: meStaff() ? [
            { id: 'hello', title: 'Приветствие', text: 'Привет! Меня зовут {staff}, я помогу. Опиши, пожалуйста, подробнее, что случилось.' },
            { id: 'wiki', title: 'Ссылка на вики', text: 'Ответ есть в нашей вики: https://middlelands.fun/wiki — там поиск по всем механикам.' },
            { id: 'logs', title: 'Проверим логи', text: 'Спасибо, проверяем по логам сервера. Ответим здесь, как только будет результат.' },
            { id: 'done', title: 'Решено', text: 'Готово! Если вопрос решён — закрой обращение и оцени ответ, нам это важно.' }] : [],
          actions: meStaff() ? [
            { id: 'msg', title: 'Сообщение в игру', needsText: true, confirm: 'Отправить игроку сообщение?' },
            { id: 'spawn', title: 'Вернуть на спавн', needsText: false, confirm: 'Телепортировать игрока на спавн?' }] : [],
          shifts: [{ id: 'day', title: 'Open (09:00-16:00)', from: '09:00', to: '16:00' }, { id: 'evening', title: 'Open (16:00-23:00)', from: '16:00', to: '23:00' }],
          tz: 'Europe/Moscow',
          limits: { titleMax: 80, textMax: 1000, cooldownSec: 300 },
          openTicketId: mine ? mine.id : null,
          cooldownLeftSec: 0
        };
      },
      my: function () {
        var d = load(), p = me().toLowerCase();
        return delay({ tickets: d.tickets.filter(function (t) { return t.player.toLowerCase() === p; })
          .sort(function (a, b) { return b.updatedAt - a.updatedAt; }).map(function (t) { return view(t, d, false); }) });
      },
      create: wrap(function (t) {
        var d = load(), now = Date.now();
        var open = d.tickets.filter(function (x) { return x.player.toLowerCase() === me().toLowerCase() && x.status !== 'closed'; })[0];
        if (open) throw fail('У тебя уже есть открытое обращение — продолжи его', 409, 'ticket_open', { ticketId: open.id });
        var x = { id: ++d.seq, title: t.title, category: t.category, line: 1, escalatedBy: null, escalatedAt: null, escalateReason: null,
          source: 'site', status: 'open', player: me(), assignee: null, createdAt: now, updatedAt: now, firstResponseAt: null, closedAt: null, stars: null };
        d.tickets.push(x);
        d.messages[x.id] = [{ id: ++d.mseq, author: me(), authorRole: 'player', text: t.text, at: now, internal: false }];
        save(d);
        return delay({ ticket: view(x, d, false) });
      }),
      ticket: wrap(function (id, since) {
        var d = load(), t = find(d, id);
        if (!canSee(t)) throw fail('Обращение не найдено', 404, 'not_found');
        var staff = !!meStaff();
        var msgs = d.messages[t.id].filter(function (m) { return (staff || !m.internal) && (!since || m.id > +since); });
        return delay({ ticket: view(t, d, staff), messages: msgs });
      }),
      send: wrap(function (id, text, internal) {
        var d = load(), t = find(d, id), st = meStaff(), now = Date.now();
        if (!canSee(t)) throw fail('Обращение не найдено', 404, 'not_found');
        if (t.status === 'closed') throw fail('Обращение закрыто', 409, 'ticket_closed');
        if (st && st.role === 'helper' && !internal && (t.line === 2 || (t.assignee && t.assignee !== me())))
          throw fail('Отвечать игроку может только тот, кто взял обращение. Оставь заметку.', 409, 'taken_by_other', { assignee: t.assignee });
        var m = { id: ++d.mseq, author: me(), authorRole: st ? st.role : 'player', text: text, at: now, internal: !!(internal && st) };
        d.messages[t.id].push(m);
        t.updatedAt = now;
        if (st && !m.internal) {
          if (!t.firstResponseAt) t.firstResponseAt = now;
          if (t.status === 'open') { t.status = 'work'; t.assignee = me(); }
        }
        save(d);
        return delay({ message: m });
      }),
      setStatus: wrap(function (id, status) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!canSee(t)) throw fail('Обращение не найдено', 404, 'not_found');
        if (status !== 'closed' && !isMod()) throw fail('Открыть снова может модератор или админ', 403, 'forbidden');
        t.status = status; t.updatedAt = now; t.closedAt = status === 'closed' ? now : null;
        sys(d, t, status === 'closed' ? 'Обращение закрыто' : 'Обращение снова открыто');
        save(d);
        return delay({ ticket: view(t, d, !!meStaff()) });
      }),
      rate: wrap(function (id, stars) {
        var d = load(), t = find(d, id);
        if (t.status !== 'closed') throw fail('Оценить можно после закрытия', 409, 'ticket_open');
        if (t.stars) throw fail('Оценка уже поставлена', 409, 'already_rated');
        t.stars = Math.max(1, Math.min(5, +stars));
        save(d);
        return delay({ ticket: view(t, d, false) });
      }),
      queue: wrap(function (f) {
        var st = meStaff();
        if (!st) throw fail('Нет доступа', 403, 'forbidden');
        if (f.rev && +f.rev === rev) return delay({ unchanged: true, rev: rev });
        var d = load(), me0 = me().toLowerCase();
        var line = st.role === 'helper' ? '1' : String(f.line || '2');
        var visible = d.tickets.filter(function (t) {
          if (st.role === 'helper') return t.line === 1 || (t.escalatedBy || '').toLowerCase() === me0;
          return line === 'all' || String(t.line) === line;
        });
        var counts = { open: 0, work: 0, closed: 0, unassigned: 0, line2: 0 };
        visible.forEach(function (t) { counts[t.status]++; if (!t.assignee && t.status !== 'closed') counts.unassigned++; });
        d.tickets.forEach(function (t) { if (t.line === 2 && t.status !== 'closed') counts.line2++; });
        var list = visible.filter(function (t) {
          if (f.status && t.status !== f.status) return false;
          if (f.source && t.source !== f.source) return false;
          if (f.mine && (t.assignee || '').toLowerCase() !== me0) return false;
          if (f.unassigned && t.assignee) return false;
          if (f.q && t.player.toLowerCase().indexOf(String(f.q).toLowerCase()) < 0) return false;
          return true;
        }).sort(function (a, b) {
          var w = { open: 0, work: 1, closed: 2 };
          return w[a.status] - w[b.status] || (a.status === 'closed' ? b.updatedAt - a.updatedAt : a.createdAt - b.createdAt);
        });
        return delay({ tickets: list.slice(0, 30).map(function (t) { return view(t, d, true); }), total: list.length, counts: counts, rev: rev });
      }),
      take: wrap(function (id) {
        var d = load(), t = find(d, id), st = meStaff(), now = Date.now();
        if (!st) throw fail('Нет доступа', 403, 'forbidden');
        if (st.role === 'helper' && t.line === 2) throw fail('Тикет во 2-й линии — его берут модераторы', 403, 'forbidden');
        t.assignee = me(); if (t.status === 'open') t.status = 'work'; t.updatedAt = now;
        sys(d, t, me() + ' взял обращение в работу');
        save(d);
        return delay({ ticket: view(t, d, true) });
      }),
      escalate: wrap(function (id, reason, to) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!meStaff()) throw fail('Нет доступа', 403, 'forbidden');
        if (t.line === 2) throw fail('Обращение уже во 2-й линии', 409, 'bad_request');
        t.line = 2; t.escalatedBy = me(); t.escalatedAt = now; t.escalateReason = reason; t.assignee = to || null;
        t.status = to ? 'work' : 'open'; t.updatedAt = now;
        sys(d, t, me() + ' передал обращение во 2-ю линию' + (to ? ' (' + to + ')' : '') + ': ' + reason);
        save(d);
        return delay({ ticket: view(t, d, true) });
      }),
      deescalate: wrap(function (id) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!isMod()) throw fail('Только модератор или админ', 403, 'forbidden');
        t.line = 1; t.assignee = null; t.status = t.status === 'closed' ? 'closed' : 'open'; t.updatedAt = now;
        sys(d, t, me() + ' вернул обращение в 1-ю линию');
        save(d);
        return delay({ ticket: view(t, d, true) });
      }),
      action: wrap(function (id, action, text) {
        var d = load(), t = find(d, id);
        if (!meStaff()) throw fail('Нет доступа', 403, 'forbidden');
        if (action === 'spawn' && t.player !== 'Notch') throw fail('Игрок не в сети', 409, 'player_offline');
        sys(d, t, me() + (action === 'msg' ? ' отправил сообщение в игру: «' + text + '»' : ' вернул игрока на спавн') + ' (демо — на сервер ничего не ушло)');
        save(d);
        return delay({ ok: true, message: d.messages[t.id][d.messages[t.id].length - 1] });
      }),
      player: function (nick) {
        var d = load(), mine = d.tickets.filter(function (t) { return t.player.toLowerCase() === nick.toLowerCase(); });
        return delay({ player: { nick: nick, online: nick === 'Notch', hours: 312.4, rank: { name: 'Рыцарь', tier: 'III' },
          kingdom: { name: 'Северные Ветра', tag: 'NW', color: '#38bdf8', leader: false }, firstPlayed: Date.now() - 200 * D,
          ticketsCount: mine.length, lastTickets: mine.slice(-5).reverse().map(function (t) { return { id: t.id, title: t.title, status: t.status, createdAt: t.createdAt }; }) } });
      },
      staffList: wrap(function () {
        if (!meStaff()) throw fail('Нет доступа', 403, 'forbidden');
        return delay({ staff: STAFF.map(function (s, i) { return { nick: s.nick, role: s.role, team: s.team, online: i % 3 === 0 }; }) });
      }),
      shifts: wrap(function (month) {
        if (!meStaff()) throw fail('Нет доступа', 403, 'forbidden');
        // 4/2: команда работает 4 дня, 2 отдыхает; в каждом слоте по 2 человека
        var base = new Date((month || new Date().toISOString().slice(0, 7)) + '-01T00:00:00+03:00');
        var days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
        var today = mskDate(Date.now()), schedule = [];
        var teamStaff = { A: ['Arlen', 'Mirra', 'Tovik'], B: ['Selvin', 'Kasha', 'Dorn'] };
        for (var i = 0; i < days; i++) {
          var date = new Date(base.getTime() + i * D + 12 * H).toISOString().slice(0, 10);
          var n = Math.floor((Date.parse(date) - Date.parse('2026-01-01')) / D);
          ['day', 'evening'].forEach(function (sh, k) {
            var team = ((n + k * 3) % 6) < 4 ? (k ? 'B' : 'A') : (k ? 'A' : 'B');
            var people = teamStaff[team], off = (n + k) % 3;
            var pair = [people[off], people[(off + 1) % 3]];
            schedule.push({ date: date, shift: sh, team: team, staff: pair.map(function (nick, j) {
              var stt = date < today ? ((i + j + k) % 9 === 0 ? 'missed' : (i + j) % 7 === 0 ? 'late' : 'opened') : 'planned';
              return { nick: nick, status: stt };
            }) });
          });
        }
        var h = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Moscow' }).format(new Date());
        var cur = h >= 9 && h < 16 ? 'day' : h >= 16 && h < 23 ? 'evening' : null;
        var row = schedule.filter(function (s) { return s.date === today && s.shift === cur; })[0];
        var opened = load().openedShift || {};
        var mineOpen = opened.date === today && opened.shift === cur;
        return delay({ schedule: schedule,
          current: { shift: cur, staff: (row ? row.staff : []).map(function (s) { return { nick: s.nick, openedAt: s.nick === row.staff[0].nick ? Date.now() - 2 * H : null }; })
            .concat(mineOpen ? [{ nick: me(), openedAt: opened.at }] : []) },
          canOpen: cur && !mineOpen ? cur : null, myOpen: mineOpen ? cur : null });
      }),
      openShift: function (shift) { var d = load(); d.openedShift = { date: mskDate(Date.now()), shift: shift, at: Date.now() }; save(d); return delay({ ok: true }); },
      closeShift: function () { var d = load(); delete d.openedShift; save(d); return delay({ ok: true }); },
      stats: wrap(function () {
        var st = meStaff();
        if (!st) throw fail('Нет доступа', 403, 'forbidden');
        var rows = STAFF.filter(function (s) { return s.role === 'helper'; }).map(function (s, i) {
          var k = [1, 0.8, 0.65, 0.9, 0.55, 0.72][i];
          return { nick: s.nick, role: s.role, team: s.team, taken: Math.round(64 * k), closed: Math.round(58 * k), escalated: Math.round(6 * k),
            shiftsWorked: Math.round(18 * k + 4), shiftsMissed: i === 4 ? 3 : i % 3, shiftsLate: i % 2,
            avgFirstResponseMs: (3 + i * 2.5) * 60e3, avgResolveMs: (40 + i * 18) * 60e3, rating: Math.round((4.9 - i * 0.15) * 10) / 10,
            ratingCount: Math.round(30 * k), activityScore: Math.round(100 * k) };
        });
        if (st.role === 'helper') rows = [Object.assign({}, rows[0], { nick: me() })];
        return delay({ staff: rows });
      })
    };
  })();

  function mskDate(ms) { return new Date(ms + 3 * 3600e3).toISOString().slice(0, 10); }

  window.MLSupport = S;
})();
