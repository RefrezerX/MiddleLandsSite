/* MiddleLands — сравнение привилегий в магазине: фильтр по стилю игры. */
(function () {
  'use strict';
  var box = document.querySelector('.cmp');
  if (!box) return;

  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cmp]');
    if (!b) return;
    var t = b.getAttribute('data-cmp');
    box.querySelectorAll('[data-cmp]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    box.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.hidden = t !== '*' && (' ' + tr.getAttribute('data-tags') + ' ').indexOf(' ' + t + ' ') < 0;
    });
  });

})();
