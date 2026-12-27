/* MiddleLands — живые новости с игрового сервера (MLWebAPI GET /news, бот читает Discord раз в 3 мин).
   Страница уже собрана из data/news.json (это же видят поисковики); если сервер ответил —
   подменяем ленту свежими постами. Ошибка, 503 news_off, пустой ответ — остаётся собранная версия.
   image — постоянная копия на сервере (…/news/img/…) или внешняя https-картинка; в репозиторий не сохраняем.
   Весь текст постов экранируется: HTML из Discord не выполняется. */
(function () {
  'use strict';
  var cfg = window.MLNewsCfg;
  var Auth = window.MLAuth;
  if (!cfg || !Auth || !Auth.API_URL || Auth.DEMO_MODE) return;
  var feed = document.querySelector('[data-news-feed]'), home = document.querySelector('[data-news-home]');
  if (!feed && !home) return;

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var CH = {}; cfg.channels.forEach(function (c) { CH[c[0]] = c[1]; });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(n) { return cfg.icons[n] || cfg.icons.news; }
  function ruDate(iso) { var p = String(iso).slice(0, 10).split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function inline(s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code class="cmd">$1</code>')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  }
  // Остатки разметки Discord: черты «---», цитаты «> », пустой заголовок, вырезанные ссылки и каналы.
  // «-# » (мелкий текст) остаётся маркером для body(). Исходный пост не меняем.
  var RULE = /^[-—_*~\s]{3,}$/;
  function tidy(p) {
    var n = {}; Object.keys(p).forEach(function (k) { n[k] = p[k]; });
    var href = p.link && (typeof p.link === 'string' ? p.link : p.link.href);
    if (href) {
      href = href.replace(/[`*]+$/, '');
      if (typeof p.link === 'string') n.link = href;
      else { n.link = {}; Object.keys(p.link).forEach(function (k) { n.link[k] = p.link[k]; }); n.link.href = href; }
    }
    var lines = String(p.body || '').split('\n').map(function (l) {
      l = l.trim().replace(/^>\s*/, '').replace(/\s*\*{4}(?:\s*(?:или|и|,)\s*\*{4})*/g, ''); // «**@ник** или **@ник**» — ники вырезаны
      // адрес вырезан вместе с закрывающими знаками: «и **`» → «и **`middlelands.fun`**»
      if (href && /\*\*`$/.test(l) && (l.match(/`/g) || []).length % 2) l += href.replace(/^https?:\/\//, '').replace(/\/$/, '') + '`**';
      return l.replace(/(^|\s)([Вв])\s{2,}💬/g, '$1$2 нашем Discord 💬'); // «в #канал 💬» — упоминание канала вырезано
    }).filter(function (l) { return !RULE.test(l); });
    if (RULE.test(p.title)) {
      while (lines.length && !lines[0]) lines.shift();
      var t = (lines[0] || '').replace(/^(-#|•)\s*/, '').replace(/[*`]/g, '').trim();
      if (t.length > 90) t = t.slice(0, 87).replace(/\s+\S*$/, '') + '…'; else lines.shift();
      n.title = t || 'Новости MiddleLands';
    }
    n.body = lines.join('\n');
    if (n.body.trim() === String(n.title).trim()) n.body = ''; // пост в одну строку: текст уже в заголовке
    return n;
  }
  // та же мини-разметка, что news_body() в build.py: **заголовок** строкой, • пункты, абзацы
  function body(text) {
    var out = [], items = [];
    function flush() { if (items.length) { out.push('<ul>' + items.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ul>'); items = []; } }
    String(text || '').split('\n').forEach(function (ln) {
      ln = ln.trim();
      if (!ln) return flush();
      if (ln.indexOf('• ') === 0) { items.push(ln.slice(2)); return; }
      flush();
      if (/^-#\s/.test(ln)) { out.push('<p><small>' + inline(ln.slice(2).trim()) + '</small></p>'); return; }
      var m = /^\*\*([^*]+)\*\*$/.exec(ln);
      out.push(m ? '<h3>' + esc(m[1]) + '</h3>' : '<p>' + inline(ln) + '</p>');
    });
    flush();
    return out.join('');
  }
  function safeUrl(u, hosts) {
    try { var x = new URL(u); return x.protocol === 'https:' && (!hosts || hosts.test(x.hostname)) ? x.href : null; } catch (e) { return null; }
  }
  // link от сервера — строка; в news.json — {href,label,youtube}
  function link(l) {
    if (!l) return null;
    var href = safeUrl(typeof l === 'string' ? l : l.href);
    if (!href) return null;
    var yt = /(?:youtu\.be\/|youtube\.com\/watch\?v=)([\w-]{11})/.exec(href);
    return { href: href, youtube: (l.youtube || (yt && yt[1])) || null, label: l.label || (yt ? 'Смотреть видео' : 'Открыть ссылку') };
  }

  function card(n, full) {
    var tag = n.tag || 'Новости', ch = n.channel || 'news', lk = link(n.link), id = String(n.id).replace(/\D/g, '');
    var discord = safeUrl(n.url, /(^|\.)discord\.com$/);
    var img = full && safeUrl(n.image); // сервер отдаёт свою постоянную копию (…/news/img/…) или внешнюю https-картинку
    var media = '';
    if (full && lk && lk.youtube) {
      media = '<a class="nw-media" href="https://www.youtube.com/watch?v=' + esc(lk.youtube) + '" target="_blank" rel="noopener">' +
        '<img src="https://i.ytimg.com/vi/' + esc(lk.youtube) + '/hqdefault.jpg" alt="Превью видео: ' + esc(n.title) + '" loading="lazy" width="480" height="360">' +
        '<span class="nw-play">' + icon('play') + '</span></a>';
    } else if (img) {
      media = '<figure class="nw-image"><img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></figure>';
    }
    var html;
    if (full) html = body(n.body);
    else {
      var plain = String(n.body || '').split('\n').map(function (l) { return l.trim(); })
        .filter(function (l) { return l && l.indexOf('**') !== 0 && l.indexOf('-#') !== 0; }).map(function (l) { return l.replace(/^•\s*/, '').replace(/\*\*|`/g, ''); }).join(' ');
      html = '<p>' + esc(plain.length > 160 ? plain.slice(0, 160).replace(/\s+\S*$/, '') + '…' : plain) + '</p>';
    }
    var acts = full ? '<div class="nw-act">' +
      (lk ? '<a class="btn btn-gold" href="' + esc(lk.href) + '" target="_blank" rel="noopener nofollow">' + icon(lk.youtube ? 'play' : 'link') + esc(lk.label) + '</a>' : '') +
      (discord ? '<a class="btn btn-ghost" href="' + esc(discord) + '" target="_blank" rel="noopener">' + icon('discord') + 'Открыть в Discord</a>' : '') + '</div>' : '';
    return '<article class="nw-card glow' + (full ? '' : ' nw-short') + '" id="n' + id + '" data-tag="' + esc(tag) + '" data-channel="' + esc(ch) + '">' +
      (full ? '' : '<a class="nw-cover-link" href="' + cfg.prefix + 'news.html#n' + id + '" aria-label="' + esc(n.title) + '"></a>') +
      '<header class="nw-head"><img class="nw-ava" src="' + cfg.prefix + 'img/logo-small.png" alt="" width="40" height="40" onerror="this.style.visibility=\'hidden\'">' +
      '<div><p class="nw-author">MiddleLands <span class="nw-bot">' + esc(CH[ch] || n.label || 'Новости') + '</span></p>' +
      '<time datetime="' + esc(n.date) + '">' + ruDate(n.date) + (n.edited ? ' · изменено' : '') + '</time></div>' +
      '<span class="nw-tag">' + icon(cfg.tags[tag] || 'news') + esc(tag) + '</span></header>' +
      '<h2 class="nw-title">' + esc(n.title) + '</h2><div class="nw-body">' + html + '</div>' + media + acts + '</article>';
  }

  function renderPage(posts) {
    feed.innerHTML = posts.map(function (n) { return card(n, true); }).join('');
    // счётчики вкладок и темы — по свежим постам
    var tabs = document.querySelectorAll('[data-news-ch]');
    Array.prototype.forEach.call(tabs, function (b) {
      var k = b.getAttribute('data-news-ch'), s = b.querySelector('small');
      if (s) s.textContent = posts.filter(function (p) { return k === '*' || (p.channel || 'news') === k; }).length;
    });
    var chips = document.querySelector('.nw-tabs + .chips');
    if (chips) {
      var cur = (chips.querySelector('[aria-pressed="true"]') || {}).getAttribute ? chips.querySelector('[aria-pressed="true"]').getAttribute('data-news-tag') : '*';
      var tags = []; posts.forEach(function (p) { var t = p.tag || 'Новости'; if (tags.indexOf(t) < 0) tags.push(t); });
      tags.sort(function (a, b) { return a.localeCompare(b, 'ru'); });
      if (cur !== '*' && tags.indexOf(cur) < 0) cur = '*';
      chips.innerHTML = '<button type="button" class="chip-btn" aria-pressed="' + (cur === '*') + '" data-news-tag="*">Все темы<small>' + posts.length + '</small></button>' +
        tags.map(function (t) {
          return '<button type="button" class="chip-btn" aria-pressed="' + (cur === t) + '" data-news-tag="' + esc(t) + '">' + icon(cfg.tags[t] || 'news') + esc(t) +
            '<small>' + posts.filter(function (p) { return (p.tag || 'Новости') === t; }).length + '</small></button>';
        }).join('');
      if (window.MLNewsFilter) window.MLNewsFilter(cur);
    }
    if (/^#n\d+$/.test(location.hash)) { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
  }
  function renderHome(posts) {
    home.innerHTML = posts.slice(0, 3).map(function (n) { return card(n, false); }).join('');
  }

  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
  fetch(Auth.API_URL.replace(/\/$/, '') + '/news?limit=' + (feed ? 30 : 3), { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      clearTimeout(timer);
      var posts = (d && d.posts || []).filter(function (p) { return p && p.id && p.title && p.date; }).map(tidy);
      if (!posts.length) return; // сервер ещё не прочитал Discord — оставляем собранную версию
      posts.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (feed) renderPage(posts);
      if (home) renderHome(posts);
      document.documentElement.setAttribute('data-news-live', '1');
    })
    .catch(function () { clearTimeout(timer); /* запасной вариант уже на странице */ });
})();
