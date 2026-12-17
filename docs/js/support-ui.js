/* MiddleLands — общие куски интерфейса поддержки: переписка, статусы, время, опрос.
   Весь текст из тикетов вставляется только через esc() — HTML из сообщений не выполняется. */
(function () {
  'use strict';
  var esc = window.MLEscape || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var Auth = window.MLAuth;

  var STATUS = { open: 'Открыто', work: 'В работе', closed: 'Закрыто' };
  var ROLE = { helper: 'Хелпер', moderator: 'Модератор', admin: 'Админ', player: 'Игрок', system: '' };

  function status(s) { return '<span class="sp-status is-' + esc(s) + '">' + (STATUS[s] || esc(s)) + '</span>'; }
  function time(ms) { return new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); }
  function day(ms) {
    var d = new Date(ms), t = new Date();
    if (d.toDateString() === t.toDateString()) return 'Сегодня';
    if (d.toDateString() === new Date(t.getTime() - 864e5).toDateString()) return 'Вчера';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  }
  function ago(ms) {
    var m = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (m < 1) return 'только что';
    if (m < 60) return m + ' мин';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' ч ' + (m % 60 ? m % 60 + ' мин' : '');
    return Math.floor(h / 24) + ' дн';
  }
  function dur(ms) {
    if (ms == null) return '—';
    var m = Math.round(ms / 60000);
    return m < 60 ? m + ' мин' : Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин';
  }
  /** Текст сообщения: экранирование, переносы, кликабельные https-ссылки. */
  function text(s) {
    return esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)»"']/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="nofollow noopener ugc">' + u + '</a>';
    }).replace(/\n/g, '<br>');
  }

  /** Лента сообщений. me — ник текущего пользователя, staffView — показывать внутренние заметки. */
  function messages(list, me) {
    var out = [], lastDay = '';
    list.forEach(function (m) {
      var dd = day(m.at);
      if (dd !== lastDay) { out.push('<li class="sp-day"><span>' + dd + '</span></li>'); lastDay = dd; }
      if (m.authorRole === 'system') { out.push('<li class="sp-sys" data-mid="' + m.id + '">' + esc(m.text) + ' · ' + time(m.at) + '</li>'); return; }
      var mine = me && m.author && m.author.toLowerCase() === me.toLowerCase();
      var staff = m.authorRole !== 'player';
      out.push('<li class="sp-msg' + (mine ? ' is-mine' : '') + (staff ? ' is-staff' : '') + (m.internal ? ' is-internal' : '') + '" data-mid="' + m.id + '">' +
        '<img class="sp-ava" src="' + Auth.skin(m.author).head + '" alt="" width="30" height="30" loading="lazy">' +
        '<div class="sp-bubble"><p class="sp-who"><b>' + esc(m.author) + '</b>' +
        (staff && ROLE[m.authorRole] ? '<span class="sp-role is-' + esc(m.authorRole) + '">' + ROLE[m.authorRole] + '</span>' : '') +
        (m.internal ? '<span class="sp-role is-note">Заметка · игрок не видит</span>' : '') +
        '<time>' + time(m.at) + '</time></p><div class="sp-text">' + text(m.text) + '</div></div></li>');
    });
    return out.join('');
  }

  /** Опрос раз в interval мс, только пока вкладка видна. Возвращает stop(). */
  function poll(fn, interval) {
    var timer = null, stopped = false, busy = false;
    function tick() {
      if (stopped) return;
      if (document.hidden || busy) { schedule(); return; }
      busy = true;
      Promise.resolve().then(fn).then(done, done);
    }
    function done() { busy = false; schedule(); }
    function schedule() { clearTimeout(timer); if (!stopped) timer = setTimeout(tick, interval); }
    function vis() { if (!document.hidden) { clearTimeout(timer); tick(); } }
    document.addEventListener('visibilitychange', vis);
    schedule();
    return function () { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
  }

  function nearBottom(el) { return el.scrollHeight - el.scrollTop - el.clientHeight < 80; }

  window.MLSupportUI = { esc: esc, status: status, time: time, day: day, ago: ago, dur: dur, messages: messages, poll: poll,
    nearBottom: nearBottom, STATUS: STATUS, ROLE: ROLE };
})();
