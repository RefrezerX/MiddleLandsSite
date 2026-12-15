/* MiddleLands — вики: живой поиск по всем разделам гайдов и фильтр по категориям. */
(function () {
  'use strict';
  var data;
  try { data = JSON.parse(document.getElementById('wiki-index').textContent); } catch (e) { return; }
  var input = document.getElementById('wiki-q');
  var grid = document.querySelector('[data-wiki-grid]');
  var results = document.querySelector('[data-wiki-results]');
  var count = document.querySelector('[data-wiki-count]');
  var empty = document.querySelector('[data-wiki-empty]');
  var group = '*';

  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ico(name) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (data.icons[name] || data.icons.book) + '</svg>';
  }
  function plural(n, a, b, c) { n = Math.abs(n) % 100; var m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; if (m === 1) return a; return c; }

  // заранее нормализованный индекс
  data.guides.forEach(function (g) {
    g._t = norm(g.title + ' ' + g.lead);
    g.secs.forEach(function (s) { s._n = norm(s[0] + ' ' + s[1]); });
  });

  function snippet(text, words) {
    var n = norm(text), at = -1;
    words.some(function (w) { at = n.indexOf(w); return at >= 0; });
    var start = Math.max(0, at - 60), end = Math.min(text.length, (at < 0 ? 0 : at) + 160);
    var out = esc((start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : ''));
    words.forEach(function (w) {
      if (w.length < 2) return;
      var re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]') + ')', 'gi');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }

  function run() {
    var q = norm(input.value.trim());
    var words = q.split(/\s+/).filter(Boolean);
    Array.prototype.forEach.call(grid.children, function (li) {
      li.hidden = group !== '*' && li.getAttribute('data-group') !== group;
    });
    if (!words.length) {
      results.hidden = true; grid.hidden = false; empty.hidden = true;
      var shown = Array.prototype.filter.call(grid.children, function (li) { return !li.hidden; }).length;
      count.textContent = shown + ' ' + plural(shown, 'гайд', 'гайда', 'гайдов');
      return;
    }
    var hits = [];
    data.guides.forEach(function (g) {
      if (group !== '*' && g.group !== group) return;
      var titleHit = words.every(function (w) { return g._t.indexOf(w) >= 0; });
      g.secs.forEach(function (s, i) {
        var hay = s._n + ' ' + g._t;
        if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) return;
        var score = words.reduce(function (a, w) { return a + (norm(s[0]).indexOf(w) >= 0 ? 5 : 0) + (s._n.indexOf(w) >= 0 ? 2 : 0); }, titleHit ? 3 : 0);
        hits.push({ g: g, s: s, i: i, score: score });
      });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    var secCount = data.guides.reduce(function (a, g) { return a + g.secs.length; }, 0);
    results.innerHTML = hits.slice(0, 40).map(function (h) {
      var anchor = h.i < h.g.secs.length && h.s[0] !== 'Советы' && h.s[0] !== 'Команды' ? '#s' + (h.i + 1) : '';
      return '<li><a class="wk-hit glow" href="guides/' + h.g.slug + '.html' + anchor + '">' +
        '<span class="wk-ico">' + ico(h.g.icon) + '</span><span class="wk-text">' +
        '<span class="wk-group">' + esc(h.g.title) + ' › ' + esc(h.s[0]) + '</span>' +
        '<span class="wk-lead">' + snippet(h.s[1], words) + '</span></span>' + ico('arrow') + '</a></li>';
    }).join('');
    results.hidden = !hits.length; grid.hidden = true; empty.hidden = !!hits.length;
    count.textContent = hits.length
      ? 'Нашли ' + hits.length + ' ' + plural(hits.length, 'раздел', 'раздела', 'разделов') + ' из ' + secCount
      : '';
  }

  var t;
  input.addEventListener('input', function () {
    clearTimeout(t); t = setTimeout(function () {
      run();
      try { history.replaceState(null, '', input.value.trim() ? '?q=' + encodeURIComponent(input.value.trim()) : location.pathname); } catch (e) {}
    }, 90);
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wiki-group]');
    if (!b) return;
    group = b.getAttribute('data-wiki-group');
    document.querySelectorAll('[data-wiki-group]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    run();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault(); input.focus();
    }
  });
  var q0 = new URLSearchParams(location.search).get('q');
  if (q0) input.value = q0;
  run();
})();
