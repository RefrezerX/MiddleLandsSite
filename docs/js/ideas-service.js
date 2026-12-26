/* MiddleLands — хранилище идей и багов.
   Основной режим: плагин MLWebAPI на игровом сервере (GET /ideas, POST /ideas, POST /ideas/vote, POST /ideas/done).
   Предложения видят все, голос — один на игровой аккаунт (нужен вход в личный кабинет).
   Если сервер недоступен — локальный режим: черновики сохраняются в этом браузере
   и не теряются, но другие игроки их не видят.
   Статус меняет администрация командой /mlweb idea <id> <new|review|progress|done|rejected> [ответ]. */
(function () {
  'use strict';
  var LOCAL_KEY = 'ml-ideas-local';
  var Auth = window.MLAuth;

  function readLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch (e) { return []; } }
  function writeLocal(l) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(l)); } catch (e) {} }

  var Ideas = {
    mode: Auth && Auth.API_URL ? 'server' : 'local',
    canResolve: false, // сервер разрешил этому игроку ставить «Решено»

    list: function () {
      if (Ideas.mode === 'local') return Promise.resolve(readLocal());
      var s = Auth.session();
      return Auth.request('/ideas', { auth: !!(s && !s.demo) }).then(function (d) { Ideas.canResolve = !!d.canResolve; return d.ideas || []; }, function (e) {
        if (e.status === 0 || e.status === 404 || e.status >= 500) { Ideas.mode = 'local'; return readLocal(); }
        throw e;
      });
    },

    add: function (idea) {
      if (Ideas.mode === 'local') {
        var s = Auth && Auth.session();
        var l = readLocal();
        var item = { id: 'l' + Date.now(), type: idea.type, title: idea.title, text: idea.text, author: s ? s.nick : 'Гость',
          created: Date.now(), status: 'new', votes: 1, voted: true, local: true };
        l.push(item); writeLocal(l);
        return Promise.resolve(item);
      }
      return Auth.request('/ideas', { method: 'POST', auth: true, body: idea }).then(function (d) { return d.idea; });
    },

    done: function (id, done) {
      return Auth.request('/ideas/done', { method: 'POST', auth: true, body: { id: id, done: done } }).then(function (d) { return d.idea; });
    },

    vote: function (id) {
      if (Ideas.mode === 'local' || String(id).charAt(0) === 'l') {
        var l = readLocal();
        var it = l.filter(function (x) { return x.id === id; })[0];
        if (it) { it.voted = !it.voted; it.votes += it.voted ? 1 : -1; writeLocal(l); }
        return Promise.resolve(it);
      }
      return Auth.request('/ideas/vote', { method: 'POST', auth: true, body: { id: id } }).then(function (d) { return d.idea; });
    }
  };
  window.MLIdeas = Ideas;
})();
