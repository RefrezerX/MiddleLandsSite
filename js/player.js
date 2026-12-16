/* MiddleLands — страница игрока (player.html?nick=Ник или /u/Ник).
   Данные: GET /player?nick=… из MLWebAPI (публичное, без приватного). Владелец страницы (вошёл в
   кабинет под этим ником) может оформить её: баннер, цвет, поза 3D-модели, «о себе», соцсети.
   Изменения применяются к карточке сразу (живой предпросмотр), на сервер уходят по «Сохранить». */
(function () {
  'use strict';
  var Auth = window.MLAuth;
  var root = document.querySelector('[data-pl]');
  if (!root || !Auth) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = window.MLEscape || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var toast = window.MLToast || function () {};
  var cfg = JSON.parse($('#pl-cfg').textContent);
  var ICON = cfg.icons;

  var card = $('[data-pl-card]'), banner = $('[data-pl-banner]'), msg = $('[data-pl-msg]');
  var editBtn = $('[data-pl-edit]'), editor = $('[data-pe]');

  /* ---------------------------------------------------------- чей профиль */
  function nickFromUrl() {
    var q = new URLSearchParams(location.search).get('nick');
    if (q) return q.trim();
    var m = location.pathname.match(/\/u\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  var session = Auth.session();
  var nick = nickFromUrl() || (session ? session.nick : '');
  function own() {
    var s = Auth.session();
    return !!(s && !s.demo && nick && s.nick.toLowerCase() === nick.toLowerCase());
  }

  var DEFAULT = { banner: 'spawn', accent: 'amber', pose: 'hero', bio: '', socials: {}, showBalance: false };
  var player = null, saved = null, model = null;


  function load() {
    card.classList.add('is-loading');
    Auth.request('/player?nick=' + encodeURIComponent(nick)).then(function (d) {
      player = d.player || {};
      render();
    }, function (e) {
      card.classList.remove('is-loading');
      if (e.status === 404 && /адреса/.test(e.message)) {
        // на сервере ещё старая версия MLWebAPI без страниц игроков
        var s0 = Auth.session();
        if (own() && s0.profile) { player = Object.assign({}, s0.profile); render(); editBtn.hidden = true; }
        showMsg('Страницы игроков скоро заработают — сервер ещё не обновили. Пока виден только скин.');
        return;
      }
      if (e.status === 404) {
        showMsg('Игрока <b>' + esc(nick) + '</b> нет на сервере. Проверь ник — регистр букв не важен.');
        $('[data-pl-head]').removeAttribute('src');
        return;
      }
      // Сервер перезагружается — покажем хотя бы свой профиль из кабинета
      var s = Auth.session();
      if (own() && s.profile) { player = s.profile; render(); }
      showMsg(esc(e.message || 'Сервер сейчас недоступен') + ' Статистика обновится, когда он вернётся.');
    });
  }

  /* ---------------------------------------------------------- отрисовка */
  function render() {
    card.classList.remove('is-loading');
    var p = player;
    if (p.nick && p.nick !== nick) {
      nick = p.nick;
      $('[data-pl-nick]').textContent = nick;
      document.title = nick + ' — профиль MiddleLands';
      if (model) model.setNick(nick);
    }
    saved = norm(p.custom);
    apply(saved);
    renderOnline(p);
    renderBadges(p);
    renderStats(p);
    editBtn.hidden = !own();
  }
  function norm(c) {
    c = c || {};
    return {
      banner: c.banner || DEFAULT.banner, accent: c.accent || DEFAULT.accent, pose: c.pose || DEFAULT.pose,
      bio: c.bio || '', socials: Object.assign({}, c.socials || {}), showBalance: !!c.showBalance
    };
  }

  function apply(c) {
    banner.className = banner.className.replace(/\bpl-bn-\S+/g, '').trim() + ' pl-bn-' + c.banner;
    var img = cfg.banners[c.banner];
    banner.style.backgroundImage = img ? 'url(' + img + ')' : '';
    card.className = card.className.replace(/\bpl-acc-\S+/g, '').trim() + ' pl-acc-' + c.accent;
    if (model) model.setPose(c.pose);
    var bio = $('[data-pl-bio]');
    bio.textContent = c.bio || '';
    bio.hidden = !c.bio;
    renderSocials(c.socials || {});
    if (player) renderStats(player, c);
  }

  var SOCIAL = {
    tg: { name: 'Telegram', url: function (v) { return 'https://t.me/' + v; } },
    discord: { name: 'Discord', url: null },
    youtube: { name: 'YouTube', url: function (v) { return 'https://www.youtube.com/@' + v; } },
    twitch: { name: 'Twitch', url: function (v) { return 'https://www.twitch.tv/' + v; } },
    tiktok: { name: 'TikTok', url: function (v) { return 'https://www.tiktok.com/@' + v; } },
    vk: { name: 'ВКонтакте', url: function (v) { return 'https://vk.com/' + v; } }
  };
  function renderSocials(s) {
    var ul = $('[data-pl-socials]');
    ul.innerHTML = Object.keys(SOCIAL).filter(function (k) { return s[k]; }).map(function (k) {
      var v = esc(s[k]), d = SOCIAL[k];
      if (!d.url) return '<li><button type="button" class="pl-soc" data-copy="' + v + '" title="' + d.name + ' — нажми, чтобы скопировать">' + ICON[k] + '<span>' + v + '</span></button></li>';
      return '<li><a class="pl-soc" href="' + esc(d.url(s[k])) + '" target="_blank" rel="noopener nofollow ugc" title="' + d.name + '">' + ICON[k] + '<span>@' + v + '</span></a></li>';
    }).join('');
    ul.hidden = !ul.children.length;
  }

  function renderOnline(p) {
    var el = $('[data-pl-online]');
    var on = p.online === true;
    var d = window.MLStatus;
    if (d && d.online && d.players && d.players.list && d.players.list.length) {
      on = d.players.list.some(function (n) { return String(n.name || n).toLowerCase() === nick.toLowerCase(); });
    }
    el.hidden = false;
    el.classList.toggle('is-on', on);
    el.innerHTML = '<i class="pl-dot"></i>' + (on ? 'На сервере' : p.lastLogin ? 'Был в игре ' + ago(p.lastLogin) : 'Не в игре');
  }
  document.addEventListener('ml:status', function () { if (player) renderOnline(player); });

  function badge(ico, text, cls, title) {
    return '<span class="pl-badge' + (cls ? ' ' + cls : '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + ICON[ico] + '<span>' + text + '</span></span>';
  }
  function renderBadges(p) {
    var out = [];
    var k = p.kingdom;
    if (k && k.name) {
      var kc = /^#[0-9a-f]{6}$/i.test(k.color || '') ? k.color : '';
      var kn = (k.tag ? '<i>' + esc(k.tag) + '</i> ' : '') + esc(k.name);
      out.push('<a class="pl-badge pl-kingdom' + (k.leader ? ' is-leader' : '') + '" href="kingdoms.html"' + (kc ? ' style="--kc:' + kc + '"' : '') +
        ' title="' + (k.rank ? 'Ранг: ' + esc(k.rank) : 'Королевство') + '">' + ICON[k.leader ? 'crown' : 'flag'] +
        '<span>' + (k.leader ? 'Лидер королевства ' : 'Королевство ') + kn + '</span></a>');
    }
    if (p.rank) out.push(badge('crown', (p.rank.tier ? '<i>' + esc(p.rank.tier) + '</i> ' : '') + esc(p.rank.name), 'is-rank', 'Привилегия'));
    if (p.role) out.push(badge('shield', esc(p.role), 'is-role', 'Роль на сервере'));
    if (p.placePlaytime && p.placePlaytime <= 10) out.push(badge('trophy', '#' + p.placePlaytime + ' по онлайну', p.placePlaytime <= 3 ? 'is-top' : ''));
    if (p.placeBalance && p.placeBalance <= 10) out.push(badge('coins', '#' + p.placeBalance + ' богачей', p.placeBalance <= 3 ? 'is-top' : ''));
    var h = p.hours || 0;
    if (h >= 500) out.push(badge('flame', 'Легенда · 500+ ч', 'is-top'));
    else if (h >= 100) out.push(badge('flame', 'Ветеран · 100+ ч'));
    else if (h >= 24) out.push(badge('star', 'Бывалый · сутки в игре'));
    var since = p.firstPlayed || p.registered;
    if (since && Date.now() - since > 365 * 864e5) out.push(badge('clock', 'Старожил · больше года'));
    if (!out.length) out.push(badge('star', 'Странник'));
    $('[data-pl-badges]').innerHTML = out.join('');
  }

  function renderStats(p, c) {
    c = c || saved || DEFAULT;
    var rows = [];
    if (p.hours != null) rows.push(['clock', 'Время в игре', hours(p.hours) + (p.placePlaytime ? ' <small>#' + p.placePlaytime + '</small>' : '')]);
    var since = p.firstPlayed || p.registered;
    if (since) rows.push(['server', 'На сервере с', date(since)]);
    if (p.lastLogin) rows.push(['star', 'Последний вход', date(p.lastLogin)]);
    if (p.kingdom && p.kingdom.joinedAt) rows.push(['flag', 'В королевстве с', date(p.kingdom.joinedAt)]);
    var bal = p.balance;
    if (bal == null && own() && c.showBalance) { var s = Auth.session(); bal = s && s.profile ? s.profile.balance : null; }
    if (bal != null && c.showBalance) rows.push(['coins', 'Баланс', bal.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ⛃' + (p.placeBalance ? ' <small>#' + p.placeBalance + '</small>' : '')]);
    $('[data-pl-stats]').innerHTML = rows.map(function (r) {
      return '<div><dt>' + ICON[r[0]] + r[1] + '</dt><dd>' + r[2] + '</dd></div>';
    }).join('');
  }

  function hours(h) {
    if (h < 1) return Math.round(h * 60) + ' мин';
    return (h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h).toLocaleString('ru-RU')) + ' ч';
  }
  function date(ms) { return new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function ago(ms) {
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 60) return m <= 1 ? 'только что' : m + ' мин назад';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' ч назад';
    var d = Math.round(h / 24);
    return d === 1 ? 'вчера' : d < 30 ? d + ' дн. назад' : date(ms);
  }
  function showMsg(html) { msg.innerHTML = html; msg.hidden = false; }

  /* ---------------------------------------------------------- 3D-модель */
  function mountModel(pose) {
    if (!window.MLSkin3D) return;
    window.MLSkin3D.mount($('[data-pl-skin]'), { nick: nick, pose: pose, zoom: 0.82, angle: 0.35 }).then(function (m) {
      model = m;
      m.setPose((draft || saved || DEFAULT).pose);
    });
  }

  /* ---------------------------------------------------------- поделиться */
  $('[data-pl-share]').addEventListener('click', function () {
    var base = document.baseURI.replace(/[^/]*$/, '');
    copy(base + 'u/' + encodeURIComponent(nick), 'Ссылка на профиль скопирована');
  });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (b) copy(b.getAttribute('data-copy'), 'Discord-ник скопирован');
  });
  function copy(text, ok) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast(ok, 'ok'); },
      function () { window.prompt('Скопируй:', text); });
  }

  /* ---------------------------------------------------------- редактор */
  var draft = null;
  var form = {
    bio: $('textarea[name="bio"]', editor),
    balance: $('input[name="showBalance"]', editor),
    socials: $$('.pe-socials input', editor)
  };
  editBtn.addEventListener('click', function () { editor.hidden ? openEditor() : closeEditor(true); });

  function openEditor() {
    if (!own()) return;
    draft = norm(saved);
    syncForm();
    editor.hidden = false;
    editBtn.setAttribute('aria-expanded', 'true');
    card.classList.add('is-editing');
    editor.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function closeEditor(revert) {
    if (revert && saved) apply(saved);
    draft = null;
    editor.hidden = true;
    editBtn.setAttribute('aria-expanded', 'false');
    card.classList.remove('is-editing');
    $('[data-pe-err]').textContent = '';
  }
  function syncForm() {
    press('[data-pe-banner]', 'data-pe-banner', draft.banner);
    press('[data-pe-accent]', 'data-pe-accent', draft.accent);
    press('[data-pe-pose]', 'data-pe-pose', draft.pose);
    form.bio.value = draft.bio;
    $('[data-pe-count]').textContent = [...draft.bio].length;
    form.balance.checked = draft.showBalance;
    form.socials.forEach(function (i) { i.value = draft.socials[i.name] || ''; });
  }
  function press(sel, attr, val) {
    $$(sel, editor).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val)); });
  }
  editor.addEventListener('click', function (e) {
    var b = e.target.closest('[data-pe-banner],[data-pe-accent],[data-pe-pose]');
    if (!b || !draft) return;
    if (b.hasAttribute('data-pe-banner')) draft.banner = b.getAttribute('data-pe-banner');
    if (b.hasAttribute('data-pe-accent')) draft.accent = b.getAttribute('data-pe-accent');
    if (b.hasAttribute('data-pe-pose')) draft.pose = b.getAttribute('data-pe-pose');
    syncForm();
    apply(draft);
  });
  editor.addEventListener('input', function () {
    if (!draft) return;
    draft.bio = form.bio.value.replace(/\n{3,}/g, '\n\n');
    draft.showBalance = form.balance.checked;
    var s = {};
    form.socials.forEach(function (i) { var v = i.value.trim().replace(/^@/, ''); if (v) s[i.name] = v; });
    draft.socials = s;
    $('[data-pe-count]').textContent = [...draft.bio].length;
    apply(draft);
  });
  $('[data-pe-cancel]').addEventListener('click', function () { closeEditor(true); });
  $('[data-pe-save]').addEventListener('click', function () {
    if (!draft) return;
    var btn = this, err = $('[data-pe-err]');
    err.textContent = '';
    btn.disabled = true;
    var body = { banner: draft.banner, accent: draft.accent, pose: draft.pose, bio: draft.bio.trim(), socials: draft.socials, showBalance: draft.showBalance };
    Auth.request('/profile/custom', { method: 'POST', auth: true, body: body }).then(function (d) {
      btn.disabled = false;
      saved = norm(d.custom);
      player.custom = d.custom;
      closeEditor(false);
      apply(saved);
      toast('Профиль оформлен — так его видят все', 'ok');
      if (saved.showBalance) load();
    }, function (e) {
      btn.disabled = false;
      if (!Auth.session()) { closeEditor(true); editBtn.hidden = true; toast('Сессия истекла — войди в кабинет снова', 'info'); return; }
      err.textContent = e.message;
    });
  });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && draft && !document.querySelector('dialog[open]')) closeEditor(true); });
  // вошёл или вышел на этой же странице
  addEventListener('storage', function () { editBtn.hidden = !own() || !player; });
  document.addEventListener('ml:auth', function () { editBtn.hidden = !own() || !player; });

  /* ---------------------------------------------------------- старт */
  (function start() {
    if (!nick || Auth.validateNick(nick)) {
      $('[data-pl-nick]').textContent = 'Игрок не выбран';
      showMsg('Открой профиль из топов или впиши ник в адрес: <code>/u/Ник</code>. Свою страницу видно после входа в личный кабинет.');
      apply(DEFAULT);
      return;
    }
    document.title = nick + ' — профиль MiddleLands';
    $('[data-pl-nick]').textContent = nick;
    $('[data-pl-head]').src = Auth.skin(nick).head;
    apply(DEFAULT);
    mountModel(DEFAULT.pose);
    load();
  })();
})();
