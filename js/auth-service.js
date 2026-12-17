/* =============================================================================
   MiddleLands — сервис авторизации личного кабинета
   -----------------------------------------------------------------------------
   Сайт статический (GitHub Pages), поэтому вход идёт через плагин MLWebAPI на
   игровом сервере. Плагин сам спрашивает у AuthMe, верен ли пароль, — ни пароли,
   ни их хеши на сайт и в этот репозиторий не попадают.

   API плагина (JSON, CORS только для разрешённых сайтов):
     POST {AUTH_API_URL}/login            { nick, password }  → { token, profile }
     GET  {AUTH_API_URL}/profile          Bearer <token>      → { profile }
     POST {AUTH_API_URL}/change-password  { old, new } + Bearer → { token, profile }
     GET  {AUTH_API_URL}/tops                                   → { playtime[], balance[], donate[] }
   profile = { nick, uuid, online, hours, balance, rank:{name,tier,slug}|нет,
               role, placePlaytime, placeBalance, registered, lastLogin, firstPlayed }

   AUTH_API_URL — HTTPS-адрес плагина (rProxy в панели хостинга → порт MLWebAPI).
   Пока он пустой, кабинет работает в демо-режиме (LOCAL_FALLBACK).
   Для локальной проверки адрес можно подменить: localStorage['ml-auth-api'] = 'http://127.0.0.1:25570'
   ========================================================================== */
(function () {
  'use strict';

  // ---- настройки -----------------------------------------------------------
  var AUTH_API_URL = 'https://middlelands-api.dynmap.xyz'; // MLWebAPI (rProxy → порт 25842)
  var LOCAL_FALLBACK = true;        // без адреса — демо-вход, чтобы кабинет не ломался
  var SESSION_KEY = 'ml-auth-session';
  var REQUEST_TIMEOUT = 12000;
  var MIN_PASS = 5, MAX_PASS = 30;  // как в AuthMe (settings.security.minPasswordLength)

  try { AUTH_API_URL = localStorage.getItem('ml-auth-api') || AUTH_API_URL; } catch (e) {}
  var DEMO_MODE = !AUTH_API_URL && LOCAL_FALLBACK;

  // Ник Minecraft Java: 3–16 символов, латиница, цифры и подчёркивание.
  var NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

  // ---- скины ---------------------------------------------------------------
  function skin(nick) {
    var n = encodeURIComponent(nick);
    return {
      head: 'https://mc-heads.net/avatar/' + n + '/64',
      body: 'https://mc-heads.net/body/' + n + '/right',
      skin: 'https://mc-heads.net/skin/' + n
    };
  }

  // ---- сессия в браузере ---------------------------------------------------
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeSession(s) {
    try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('ml:auth', { detail: s })); } catch (e) {}
  }
  function store(data, fallbackNick, token) {
    var p = data.profile || {};
    var s = { nick: p.nick || fallbackNick, token: data.token || token, demo: false, at: Date.now(), profile: p };
    writeSession(s);
    return s;
  }

  // ---- запрос к MLWebAPI ---------------------------------------------------
  function api(path, opts) {
    opts = opts || {};
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT);
    var headers = {};
    if (opts.body) headers['Content-Type'] = 'application/json';
    var s = readSession();
    if (opts.auth && s && s.token) headers.Authorization = 'Bearer ' + s.token;
    return fetch(AUTH_API_URL.replace(/\/+$/, '') + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit',
      cache: 'no-store'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var down = r.status >= 502 && r.status <= 504;
          var err = new Error(data.error || (down ? 'Сервер сейчас перезагружается — вход заработает через пару минут.'
            : r.status === 401 ? 'Неверный ник или пароль' : 'Сервер ответил ошибкой ' + r.status));
          err.status = r.status;
          err.code = data.code; // машинный код ошибки (support: ticket_open, cooldown, taken_by_other…)
          err.data = data;
          throw err;
        }
        return data;
      });
    }, function () {
      var err = new Error('Сервер сейчас недоступен (возможно, перезагружается). Попробуй через минуту.');
      err.status = 0;
      throw err;
    }).then(function (d) { clearTimeout(timer); return d; }, function (e) { clearTimeout(timer); throw e; });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---- публичный интерфейс -------------------------------------------------
  var MLAuth = {
    DEMO_MODE: DEMO_MODE,
    API_URL: AUTH_API_URL,
    MIN_PASS: MIN_PASS,
    MAX_PASS: MAX_PASS,
    skin: skin,
    api: function (path) { return AUTH_API_URL ? api(path) : Promise.reject(new Error('API не подключено')); },
    /** Запрос к MLWebAPI: opts = { method, body, auth } (auth — подставить токен входа). */
    request: function (path, opts) {
      if (!AUTH_API_URL) return Promise.reject(new Error('API не подключено'));
      return api(path, opts).then(null, function (e) { if (e.status === 401 && opts && opts.auth) writeSession(null); throw e; });
    },

    validateNick: function (nick) {
      if (!nick) return 'Впиши игровой ник';
      if (!NICK_RE.test(nick)) return 'Ник — от 3 до 16 символов: латиница, цифры и _';
      return '';
    },

    /** Текущая сессия или null. Демо-сессия при подключённом API считается недействительной. */
    session: function () {
      var s = readSession();
      if (s && s.demo && !DEMO_MODE) { writeSession(null); return null; }
      return s;
    },

    /** Вход по нику и паролю с сервера (как /login). */
    login: function (nick, password) {
      nick = (nick || '').trim();
      var bad = MLAuth.validateNick(nick);
      if (bad) return Promise.reject(new Error(bad));
      if (!password) return Promise.reject(new Error('Впиши пароль, которым входишь на сервер'));

      if (DEMO_MODE) {
        return wait(650).then(function () {
          var s = { nick: nick, token: 'demo', demo: true, at: Date.now(), profile: { nick: nick } };
          writeSession(s);
          return s;
        });
      }
      return api('/login', { method: 'POST', body: { nick: nick, password: password } })
        .then(function (data) { return store(data, nick); });
    },

    /** Свежий профиль с сервера. При истёкшем входе сессия сбрасывается. */
    refresh: function () {
      var s = MLAuth.session();
      if (!s) return Promise.reject(new Error('Нет сессии'));
      if (s.demo) return Promise.resolve(s);
      return api('/profile', { auth: true }).then(function (data) {
        return store(data, s.nick, s.token);
      }, function (e) {
        if (e.status === 401) writeSession(null);
        throw e;
      });
    },

    /** Смена пароля (то же, что /changepassword в игре). Другие входы игрока сбрасываются. */
    changePassword: function (oldPassword, newPassword) {
      if (!oldPassword || !newPassword) return Promise.reject(new Error('Заполни все поля'));
      if (newPassword.length < MIN_PASS || newPassword.length > MAX_PASS)
        return Promise.reject(new Error('Новый пароль — от ' + MIN_PASS + ' до ' + MAX_PASS + ' символов'));
      if (oldPassword === newPassword) return Promise.reject(new Error('Новый пароль совпадает со старым'));
      var s = MLAuth.session();
      if (!s) return Promise.reject(new Error('Сначала войди в кабинет'));
      if (s.demo) return wait(600).then(function () { return { demo: true }; });
      return api('/change-password', { method: 'POST', auth: true, body: { old: oldPassword, 'new': newPassword } })
        .then(function (data) { return store(data, s.nick); }, function (e) {
          if (e.status === 401) writeSession(null);
          throw e;
        });
    },

    logout: function () {
      writeSession(null);
      return Promise.resolve();
    }
  };

  window.MLAuth = MLAuth;
})();
