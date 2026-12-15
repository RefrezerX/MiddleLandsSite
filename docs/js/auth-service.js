/* =============================================================================
   MiddleLands — сервис авторизации личного кабинета
   -----------------------------------------------------------------------------
   Сайт живёт на GitHub Pages, то есть он полностью статический: у него нет своего
   сервера и доступа к базе AuthMe. Поэтому вся работа с аккаунтом собрана здесь,
   за одним интерфейсом window.MLAuth, а интерфейс кабинета (js/cabinet.js) ничего
   не знает о том, откуда берутся данные.

   СЕЙЧАС: DEMO_MODE = true
     • пускает с любым корректным ником и любым непустым паролем;
     • хранит сессию в localStorage этого браузера;
     • скин и голова берутся по нику с mc-heads.net — они настоящие;
     • ранг, время в игре и смена пароля — демонстрационные.

   КАК ПОДКЛЮЧИТЬ НАСТОЯЩУЮ БАЗУ (≈ 5 минут, бесплатно):
     1. Разверните Cloudflare Worker, который умеет читать таблицу AuthMe
        (обычно `authme`: колонки username / realname / password / lastlogin / regdate).
        Worker подключается к MySQL через Cloudflare Hyperdrive или через
        HTTP-прокси базы. Пароль AuthMe по умолчанию хранится как
        $SHA$<соль>$<sha256(sha256(пароль) + соль)> — проверку делает Worker,
        пароль никогда не проверяется в браузере.
     2. Worker должен отвечать на три запроса (JSON, CORS для вашего домена):
          POST {AUTH_API_URL}/login            body: { nick, password }
               → 200 { token, profile }        | 401 { error: "Неверный ник или пароль" }
          GET  {AUTH_API_URL}/profile          header: Authorization: Bearer <token>
               → 200 { profile }               | 401
          POST {AUTH_API_URL}/change-password  header: Authorization: Bearer <token>
               body: { oldPassword, newPassword }
               → 200 { ok: true }              | 400/401 { error: "…" }
        где profile = {
          nick:        "Steve",                // ник с правильным регистром (realname)
          rank:        "Самурай",              // привилегия (группа LuckPerms) или null
          rankTier:    "S",                    // C / B / B+ / A / S / S+ или null
          status:      "active",               // active | banned | unverified
          playtimeMin: 5230,                   // минут в игре (из Plan / статистики) или null
          registered:  "2026-03-01T12:00:00Z", // дата регистрации или null
          lastLogin:   "2026-12-14T18:30:00Z"  // последний вход или null
        }
     3. Впишите адрес Worker в AUTH_API_URL и поставьте DEMO_MODE = false.
        Пересоберите сайт: python build.py.
   ========================================================================== */
(function () {
  'use strict';

  // ---- настройки -----------------------------------------------------------
  var DEMO_MODE = true;
  var AUTH_API_URL = 'https://middlelands-auth.<ваш-аккаунт>.workers.dev'; // ← адрес вашего Cloudflare Worker
  var SESSION_KEY = 'ml-auth-session';
  var REQUEST_TIMEOUT = 10000;

  // Ник Minecraft Java: 3–16 символов, латиница, цифры и подчёркивание.
  var NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

  // ---- скины ---------------------------------------------------------------
  function skin(nick) {
    var n = encodeURIComponent(nick);
    return {
      head: 'https://mc-heads.net/avatar/' + n + '/64',
      body: 'https://mc-heads.net/body/' + n + '/right'
    };
  }

  // ---- сессия в браузере ---------------------------------------------------
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeSession(s) {
    try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  // ---- запрос к Worker -----------------------------------------------------
  function api(path, opts) {
    opts = opts || {};
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, REQUEST_TIMEOUT);
    var headers = { 'Content-Type': 'application/json' };
    var s = readSession();
    if (opts.auth && s && s.token) headers.Authorization = 'Bearer ' + s.token;
    return fetch(AUTH_API_URL.replace(/\/$/, '') + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error(data.error || (r.status === 401 ? 'Неверный ник или пароль' : 'Сервер кабинета ответил ошибкой ' + r.status));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    }, function () {
      throw new Error('Не удалось связаться с сервером кабинета. Попробуй позже.');
    }).then(function (d) { clearTimeout(timer); return d; }, function (e) { clearTimeout(timer); throw e; });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ---- публичный интерфейс -------------------------------------------------
  var MLAuth = {
    DEMO_MODE: DEMO_MODE,
    skin: skin,

    validateNick: function (nick) {
      if (!nick) return 'Впиши игровой ник';
      if (!NICK_RE.test(nick)) return 'Ник — от 3 до 16 символов: латиница, цифры и _';
      return '';
    },

    /** Текущая сессия или null. */
    session: function () { return readSession(); },

    /** Вход по нику и паролю с сервера. Возвращает { nick, token, profile }. */
    login: function (nick, password) {
      nick = (nick || '').trim();
      var bad = MLAuth.validateNick(nick);
      if (bad) return Promise.reject(new Error(bad));
      if (!password) return Promise.reject(new Error('Впиши пароль, которым входишь на сервер'));

      if (DEMO_MODE) {
        return wait(650).then(function () {
          var s = {
            nick: nick, token: 'demo', demo: true, at: Date.now(),
            profile: { nick: nick, rank: null, rankTier: null, status: 'demo', playtimeMin: null, registered: null, lastLogin: null }
          };
          writeSession(s);
          return s;
        });
      }

      // Настоящий вход через Cloudflare Worker → база AuthMe
      return api('/login', { method: 'POST', body: { nick: nick, password: password } }).then(function (data) {
        var s = { nick: (data.profile && data.profile.nick) || nick, token: data.token, demo: false, at: Date.now(), profile: data.profile || {} };
        writeSession(s);
        return s;
      });
    },

    /** Обновить профиль с сервера (ранг, время в игре). */
    refresh: function () {
      var s = readSession();
      if (!s) return Promise.reject(new Error('Нет сессии'));
      if (DEMO_MODE || s.demo) return Promise.resolve(s);
      return api('/profile', { auth: true }).then(function (data) {
        s.profile = data.profile || s.profile;
        writeSession(s);
        return s;
      }, function (e) {
        if (e.status === 401) writeSession(null); // токен истёк — просим войти заново
        throw e;
      });
    },

    /** Смена пароля (то же, что /changepassword в игре). */
    changePassword: function (oldPassword, newPassword) {
      if (!oldPassword || !newPassword) return Promise.reject(new Error('Заполни все поля'));
      if (newPassword.length < 6) return Promise.reject(new Error('Новый пароль — минимум 6 символов'));
      if (oldPassword === newPassword) return Promise.reject(new Error('Новый пароль совпадает со старым'));
      if (DEMO_MODE) return wait(600).then(function () { return { ok: true, demo: true }; });
      return api('/change-password', { method: 'POST', auth: true, body: { oldPassword: oldPassword, newPassword: newPassword } });
    },

    logout: function () {
      writeSession(null);
      return Promise.resolve();
    }
  };

  window.MLAuth = MLAuth;
})();
