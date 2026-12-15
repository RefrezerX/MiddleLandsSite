/* MiddleLands — сравнение привилегий в магазине: фильтр по стилю игры и калькулятор апгрейда. */
(function () {
  'use strict';
  var box = document.querySelector('.cmp');
  if (!box) return;
  var from = box.querySelector('[data-cmp-from]'), to = box.querySelector('[data-cmp-to]'), out = box.querySelector('[data-cmp-out]');
  var RUB_PER_BYN = parseFloat(box.getAttribute('data-byn')) || 27;

  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cmp]');
    if (!b) return;
    var t = b.getAttribute('data-cmp');
    box.querySelectorAll('[data-cmp]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    box.querySelectorAll('tbody tr').forEach(function (tr) {
      tr.hidden = t !== '*' && (' ' + tr.getAttribute('data-tags') + ' ').indexOf(' ' + t + ' ') < 0;
    });
  });

  function opt(sel) { return sel.options[sel.selectedIndex]; }
  function calc() {
    var a = opt(from), b = opt(to);
    var rub = +b.getAttribute('data-rub') - +a.getAttribute('data-rub');
    var uah = +b.getAttribute('data-uah') - +a.getAttribute('data-uah');
    if (rub <= 0) {
      out.innerHTML = '<b>Апгрейд не нужен</b><small>Выбранная привилегия не старше той, что уже есть.</small>';
      return;
    }
    out.innerHTML = '<small>Доплата за апгрейд навсегда</small><b>' + rub + ' ₽</b>' +
      '<small>≈ ' + (rub / RUB_PER_BYN).toFixed(1).replace('.', ',') + ' Br · ' + uah + ' ₴</small>' +
      '<a class="btn btn-gold" href="#' + b.value + '">К привилегии</a>';
  }
  to.selectedIndex = to.options.length - 1;
  from.addEventListener('change', calc);
  to.addEventListener('change', calc);
  calc();
})();
