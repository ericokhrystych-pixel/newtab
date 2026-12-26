/* до первой отрисовки: цвет и первый кадр фона, чтобы вкладка не мигала */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('start.v1')), r = document.documentElement.style;
    if (!s) return;
    r.setProperty('--base', s.theme.base);
    if (s.bg.kind !== 'media') return;
    var p = JSON.parse(localStorage.getItem('start.poster'));
    if (p && p.id === s.bg.media) r.setProperty('--poster', 'url(' + p.data + ')');
  } catch (e) { /* первый запуск */ }
})();
