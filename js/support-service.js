/* MiddleLands — данные поддержки (тикеты, смены, статистика стаффа).
   Единственная точка связи страниц /support и /staff с сервером (MLWebAPI /support/*).
   Роль стаффа определяет сервер по LuckPerms — сайт её только показывает.

   Пока на сервере нет эндпоинтов поддержки (404), работает демо-режим: данные живут в
   localStorage этого браузера и никуда не уходят. Демо-стафф: добавь ?demo=helper|moderator|admin.

   Контракт (время — мс UTC):
     T = {id,title,category,department,source,status:'open'|'work'|'closed',player,assignee,createdAt,updatedAt,
          firstResponseAt,closedAt,stars,unread,lastMessage:{author,text,at}}
     M = {id,author,authorRole:'player'|'helper'|'moderator'|'admin'|'system',text,at,internal} */
(function () {
  'use strict';
  var Auth = window.MLAuth;
  if (!Auth) return;

  var mode = null; // 'api' | 'demo'
  var modePromise = null;
  var params = new URLSearchParams(location.search);
  var DEMO_ROLE = /^(helper|moderator|admin)$/.test(params.get('demo') || '') ? params.get('demo') : null;
  // Демо только по явному ?demo или на локальной сборке — на боевом сайте игрок не должен видеть ненастоящие тикеты
  var DEMO_OK = params.has('demo') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function req(path, opts) { return Auth.request(path, Object.assign({ auth: true }, opts || {})); }

  function detect() {
    if (modePromise) return modePromise;
    modePromise = (Auth.API_URL && !Auth.DEMO_MODE && !DEMO_ROLE
      ? req('/support/meta').then(function (m) { mode = 'api'; return m; }, function (e) {
          if (DEMO_OK && (e.status === 404 || e.status === 0 || e.status >= 500)) { mode = 'demo'; return Demo.meta(); }
          if (e.status === 404) { modePromise = null; var off = new Error('Поддержка на сайте скоро заработает. Пока пиши /help в игре или в наш Discord.'); off.offline = true; throw off; }
          modePromise = null;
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
  function call(apiFn, demoFn) {
    return detect().then(function () { return mode === 'api' ? apiFn() : demoFn(); });
  }

  var S = {
    isDemo: function () { return mode === 'demo'; },
    meta: function () { return detect(); },
    /** {role, department, nick} или null. */
    staff: function () {
      return detect().then(function () {
        if (mode === 'demo') return Demo.staff();
        var s = Auth.session();
        return (s && s.profile && s.profile.staff) || null;
      });
    },
    // игрок
    my: function () { return call(function () { return req('/support/my'); }, Demo.my); },
    create: function (t) { return call(function () { return req('/support/tickets', { method: 'POST', body: t }); }, function () { return Demo.create(t); }); },
    ticket: function (id, since) { return call(function () { return req('/support/tickets/' + id + q({ since: since })); }, function () { return Demo.ticket(id, since); }); },
    send: function (id, text, internal) {
      return call(function () { return req('/support/tickets/' + id + '/messages', { method: 'POST', body: { text: text, internal: !!internal } }); },
        function () { return Demo.send(id, text, internal); });
    },
    close: function (id) { return call(function () { return req('/support/tickets/' + id + '/close', { method: 'POST', body: {} }); }, function () { return Demo.setStatus(id, 'closed'); }); },
    rate: function (id, stars) { return call(function () { return req('/support/tickets/' + id + '/rate', { method: 'POST', body: { stars: stars } }); }, function () { return Demo.rate(id, stars); }); },
    // стафф
    queue: function (f) { return call(function () { return req('/support/queue' + q(f)); }, function () { return Demo.queue(f || {}); }); },
    take: function (id) { return call(function () { return req('/support/tickets/' + id + '/take', { method: 'POST', body: {} }); }, function () { return Demo.take(id); }); },
    reopen: function (id) { return call(function () { return req('/support/tickets/' + id + '/reopen', { method: 'POST', body: {} }); }, function () { return Demo.setStatus(id, 'work'); }); },
    action: function (id, action, text) {
      return call(function () { return req('/support/tickets/' + id + '/action', { method: 'POST', body: { action: action, text: text } }); },
        function () { return Demo.action(id, action, text); });
    },
    player: function (nick) { return call(function () { return req('/support/player' + q({ nick: nick })); }, function () { return Demo.player(nick); }); },
    shifts: function (month) { return call(function () { return req('/support/shifts' + q({ month: month })); }, function () { return Demo.shifts(month); }); },
    openShift: function (shift) { return call(function () { return req('/support/shifts/open', { method: 'POST', body: { shift: shift } }); }, function () { return Demo.openShift(shift); }); },
    stats: function (f) { return call(function () { return req('/support/stats' + q(f)); }, function () { return Demo.stats(f || {}); }); }
  };

  /* ================================================================ демо-режим */
  var Demo = (function () {
    var KEY = 'ml-support-demo-v1';
    var H = 3600e3, D = 24 * H;
    var STAFF = [
      { nick: 'Arlen', role: 'helper', department: 'game' }, { nick: 'Mirra', role: 'helper', department: 'game' },
      { nick: 'Tovik', role: 'helper', department: 'game' }, { nick: 'Selvin', role: 'helper', department: 'moderation' },
      { nick: 'Kasha', role: 'helper', department: 'moderation' }, { nick: 'Dorn', role: 'helper', department: 'moderation' },
      { nick: 'Varg', role: 'moderator', department: 'moderation' }, { nick: 'Refrezer', role: 'admin', department: null }
    ];
    function me() { var s = Auth.session(); return s ? s.nick : 'Steve'; }
    function meStaff() {
      if (!DEMO_ROLE) return null;
      return { nick: me(), role: DEMO_ROLE, department: DEMO_ROLE === 'helper' ? 'game' : null };
    }
    function load() {
      try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.tickets) return d; } catch (e) {}
      return seed();
    }
    function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    function seed() {
      var now = Date.now(), p = me();
      var d = { seq: 100, mseq: 1000, tickets: [], messages: {}, log: [] };
      function add(t, msgs) {
        t.id = ++d.seq; t.department = t.category === 'complaint' || t.category === 'donate' ? 'moderation' : 'game';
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
         { author: 'Система', authorRole: 'system', text: 'Обращение закрыто', at: now - 2 * D }]);
      add({ title: 'Игрок гриферит у спавна', category: 'complaint', source: 'game', status: 'open', player: 'Notch', assignee: null, createdAt: now - 7 * 60e3, updatedAt: now - 7 * 60e3 },
        [{ author: 'Notch', authorRole: 'player', text: '/help Игрок jeb_ ломает мосты у спавна уже полчаса', at: now - 7 * 60e3 }]);
      add({ title: 'Не пришла привилегия после оплаты', category: 'donate', source: 'site', status: 'open', player: 'Dinnerbone', assignee: null, createdAt: now - 42 * 60e3, updatedAt: now - 42 * 60e3 },
        [{ author: 'Dinnerbone', authorRole: 'player', text: 'Оплатил «Рыцаря» 20 минут назад, в игре привилегии нет. Номер заказа 48213.', at: now - 42 * 60e3 }]);
      add({ title: 'Как вступить в королевство?', category: 'question', source: 'game', status: 'work', player: 'Grumm', assignee: 'Tovik', createdAt: now - 2 * H, updatedAt: now - 90 * 60e3 },
        [{ author: 'Grumm', authorRole: 'player', text: '/help как вступить в королевство', at: now - 2 * H },
         { author: 'Tovik', authorRole: 'helper', text: 'Лидер должен прислать приглашение: /k invite ник. Потом ты пишешь /k accept.', at: now - 90 * 60e3 },
         { author: 'Tovik', authorRole: 'helper', text: 'Игрок новенький, предложил гайд по королевствам.', at: now - 89 * 60e3, internal: true }]);
      save(d);
      return d;
    }
    function strip(t, d, staffView) {
      var msgs = (d.messages[t.id] || []).filter(function (m) { return staffView || !m.internal; });
      var last = msgs[msgs.length - 1];
      return Object.assign({}, t, { unread: 0, lastMessage: last ? { author: last.author, text: last.text.slice(0, 120), at: last.at } : null });
    }
    function find(d, id) {
      var t = d.tickets.filter(function (x) { return x.id === +id; })[0];
      if (!t) { var e = new Error('Обращение не найдено'); e.status = 404; throw e; }
      return t;
    }
    function delay(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 160); }); }
    function err(msg, status) { var e = new Error(msg); e.status = status || 400; return Promise.reject(e); }
    function canSee(t) { return !!meStaff() || t.player.toLowerCase() === me().toLowerCase(); }

    return {
      staff: function () { return meStaff(); },
      meta: function () {
        return {
          demo: true,
          categories: [{ id: 'question', name: 'Вопрос по игре', department: 'game' }, { id: 'bug', name: 'Баг', department: 'game' },
            { id: 'complaint', name: 'Жалоба на игрока', department: 'moderation' }, { id: 'donate', name: 'Оплата и донат', department: 'moderation' },
            { id: 'other', name: 'Другое', department: 'game' }],
          departments: [{ id: 'game', name: 'Игровая помощь' }, { id: 'moderation', name: 'Модерация и донат' }],
          templates: meStaff() ? [
            { id: 'hello', title: 'Приветствие', text: 'Привет! Меня зовут {staff}, я помогу. Опиши, пожалуйста, подробнее, что случилось.' },
            { id: 'wiki', title: 'Ссылка на вики', text: 'Ответ есть в нашей вики: https://middlelands.fun/wiki — там поиск по всем механикам.' },
            { id: 'logs', title: 'Проверим логи', text: 'Спасибо, проверяем по логам сервера. Ответим здесь, как только будет результат.' },
            { id: 'done', title: 'Решено', text: 'Готово! Если вопрос решён — закрой обращение и оцени ответ, нам это важно.' }] : [],
          actions: meStaff() ? [
            { id: 'msg', title: 'Написать в игру', needsText: true, confirm: 'Отправить игроку сообщение в чат сервера?' },
            { id: 'spawn', title: 'Вернуть на спавн', needsText: false, confirm: 'Телепортировать игрока на спавн? Действие попадёт в журнал.' }] : [],
          shifts: [{ id: 'day', title: 'Open (09:00-16:00)', from: '09:00', to: '16:00' }, { id: 'evening', title: 'Open (16:00-23:00)', from: '16:00', to: '23:00' }],
          tz: 'Europe/Moscow'
        };
      },
      my: function () {
        var d = load(), p = me().toLowerCase();
        return delay({ tickets: d.tickets.filter(function (t) { return t.player.toLowerCase() === p; })
          .sort(function (a, b) { return b.updatedAt - a.updatedAt; }).map(function (t) { return strip(t, d, false); }) });
      },
      create: function (t) {
        var d = load(), now = Date.now();
        var dep = t.category === 'complaint' || t.category === 'donate' ? 'moderation' : 'game';
        var x = { id: ++d.seq, title: t.title, category: t.category, department: dep, source: 'site', status: 'open', player: me(), assignee: null,
          createdAt: now, updatedAt: now, firstResponseAt: null, closedAt: null, stars: null };
        d.tickets.push(x);
        d.messages[x.id] = [{ id: ++d.mseq, author: me(), authorRole: 'player', text: t.text, at: now, internal: false }];
        save(d);
        return delay({ ticket: strip(x, d, false) });
      },
      ticket: function (id, since) {
        var d = load(), t = find(d, id);
        if (!canSee(t)) return err('Нет доступа', 403);
        var staff = !!meStaff();
        var msgs = d.messages[t.id].filter(function (m) { return (staff || !m.internal) && (!since || m.id > +since); });
        return delay({ ticket: strip(t, d, staff), messages: msgs });
      },
      send: function (id, text, internal) {
        var d = load(), t = find(d, id), st = meStaff(), now = Date.now();
        if (!canSee(t)) return err('Нет доступа', 403);
        if (t.status === 'closed') return err('Обращение закрыто');
        var m = { id: ++d.mseq, author: me(), authorRole: st ? st.role : 'player', text: text, at: now, internal: !!(internal && st) };
        d.messages[t.id].push(m);
        t.updatedAt = now;
        if (st && !m.internal && !t.firstResponseAt) t.firstResponseAt = now;
        if (st && t.status === 'open') { t.status = 'work'; t.assignee = t.assignee || me(); }
        save(d);
        return delay({ message: m });
      },
      setStatus: function (id, status) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!canSee(t)) return err('Нет доступа', 403);
        t.status = status; t.updatedAt = now; t.closedAt = status === 'closed' ? now : null;
        d.messages[t.id].push({ id: ++d.mseq, author: 'Система', authorRole: 'system', text: status === 'closed' ? 'Обращение закрыто' : 'Обращение снова открыто', at: now, internal: false });
        save(d);
        return delay({ ticket: strip(t, d, !!meStaff()) });
      },
      rate: function (id, stars) {
        var d = load(), t = find(d, id);
        if (t.status !== 'closed') return err('Оценить можно после закрытия');
        t.stars = Math.max(1, Math.min(5, +stars));
        save(d);
        return delay({ ticket: strip(t, d, false) });
      },
      queue: function (f) {
        if (!meStaff()) return err('Нет доступа', 403);
        var d = load(), me0 = me().toLowerCase();
        var all = d.tickets.slice();
        var counts = { open: 0, work: 0, closed: 0, unassigned: 0 };
        all.forEach(function (t) { counts[t.status]++; if (!t.assignee && t.status !== 'closed') counts.unassigned++; });
        var list = all.filter(function (t) {
          if (f.status && t.status !== f.status) return false;
          if (f.source && t.source !== f.source) return false;
          if (f.department && t.department !== f.department) return false;
          if (f.mine && (t.assignee || '').toLowerCase() !== me0) return false;
          if (f.unassigned && t.assignee) return false;
          if (f.q && t.player.toLowerCase().indexOf(String(f.q).toLowerCase()) < 0) return false;
          return true;
        }).sort(function (a, b) {
          var w = { open: 0, work: 1, closed: 2 };
          return w[a.status] - w[b.status] || (a.status === 'closed' ? b.updatedAt - a.updatedAt : a.createdAt - b.createdAt);
        });
        return delay({ tickets: list.map(function (t) { return strip(t, d, true); }), total: list.length, counts: counts });
      },
      take: function (id) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!meStaff()) return err('Нет доступа', 403);
        t.assignee = me(); if (t.status === 'open') t.status = 'work'; t.updatedAt = now;
        d.messages[t.id].push({ id: ++d.mseq, author: 'Система', authorRole: 'system', text: me() + ' взял обращение в работу', at: now, internal: false });
        save(d);
        return delay({ ticket: strip(t, d, true) });
      },
      action: function (id, action, text) {
        var d = load(), t = find(d, id), now = Date.now();
        if (!meStaff()) return err('Нет доступа', 403);
        var label = action === 'msg' ? 'Сообщение в игру: «' + text + '»' : 'Игрок возвращён на спавн';
        d.messages[t.id].push({ id: ++d.mseq, author: me(), authorRole: meStaff().role, text: '[Действие] ' + label, at: now, internal: true });
        d.log.push({ at: now, staff: me(), ticket: t.id, action: action });
        save(d);
        return delay({ ok: true, message: 'Демо: на сервер ничего не отправлено. ' + label });
      },
      player: function (nick) {
        var d = load(), mine = d.tickets.filter(function (t) { return t.player.toLowerCase() === nick.toLowerCase(); });
        return delay({ player: { nick: nick, online: nick === 'Notch', hours: 312.4, rank: { name: 'Рыцарь', tier: 'III' },
          kingdom: { name: 'Северные Ветра', tag: 'NW', color: '#38bdf8', leader: false }, firstPlayed: Date.now() - 200 * D,
          ticketsCount: mine.length, lastTickets: mine.slice(-5).reverse().map(function (t) { return { id: t.id, title: t.title, status: t.status, createdAt: t.createdAt }; }) } });
      },
      shifts: function (month) {
        if (!meStaff()) return err('Нет доступа', 403);
        // 4/2 по парам: три пары, в день работают две (дневная и вечерняя смены)
        var pairs = [['Arlen', 'Selvin'], ['Mirra', 'Kasha'], ['Tovik', 'Dorn']];
        var base = new Date((month || new Date().toISOString().slice(0, 7)) + '-01T00:00:00+03:00');
        var days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
        var today = mskDate(Date.now()), schedule = [];
        for (var i = 0; i < days; i++) {
          var date = new Date(base.getTime() + i * D + 12 * H).toISOString().slice(0, 10);
          var n = Math.floor((Date.parse(date) - Date.parse('2026-01-01')) / D);
          var on = pairs.filter(function (_, k) { return ((n + k * 2) % 6) < 4; }).slice(0, 2);
          ['day', 'evening'].forEach(function (sh, k) {
            var pair = on[k] || pairs[k];
            schedule.push({ date: date, shift: sh, staff: pair.map(function (nick, j) {
              var st = date < today ? ((i + j + k) % 9 === 0 ? 'missed' : (i + j) % 7 === 0 ? 'late' : 'opened') : 'planned';
              return { nick: nick, status: st };
            }) });
          });
        }
        var h = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Moscow' }).format(new Date());
        var cur = h >= 9 && h < 16 ? 'day' : h >= 16 && h < 23 ? 'evening' : null;
        var todayCur = schedule.filter(function (s) { return s.date === today && s.shift === cur; })[0];
        var opened = (load().openedShift || {});
        return delay({ schedule: schedule,
          current: cur ? { shift: cur, staff: (todayCur ? todayCur.staff : []).map(function (s) { return { nick: s.nick, openedAt: s.nick === 'Arlen' ? Date.now() - 2 * H : null }; })
            .concat(opened.date === today && opened.shift === cur ? [{ nick: me(), openedAt: opened.at }] : []) } : null,
          canOpen: cur && !(opened.date === today && opened.shift === cur) ? cur : null });
      },
      openShift: function (shift) {
        var d = load();
        d.openedShift = { date: mskDate(Date.now()), shift: shift, at: Date.now() };
        save(d);
        return delay({ ok: true });
      },
      stats: function (f) {
        var st = meStaff();
        if (!st) return err('Нет доступа', 403);
        var rows = STAFF.filter(function (s) { return s.role === 'helper'; }).map(function (s, i) {
          var k = [1, 0.8, 0.65, 0.9, 0.55, 0.72][i];
          return { nick: s.nick, role: s.role, department: s.department, taken: Math.round(64 * k), closed: Math.round(58 * k),
            shiftsWorked: Math.round(18 * k + 4), shiftsMissed: i === 4 ? 3 : i % 3, shiftsLate: i % 2,
            avgFirstResponseMs: (3 + i * 2.5) * 60e3, avgResolveMs: (40 + i * 18) * 60e3, rating: Math.round((4.9 - i * 0.15) * 10) / 10,
            ratingCount: Math.round(30 * k), activityScore: Math.round(100 * k) };
        });
        if (st.role === 'helper') rows = [Object.assign({}, rows[0], { nick: me() })];
        return delay({ staff: rows });
      }
    };
  })();

  function mskDate(ms) { return new Date(ms + 3 * 3600e3).toISOString().slice(0, 10); }

  window.MLSupport = S;
})();
