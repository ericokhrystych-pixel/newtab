'use strict';

/* иконки сайтов: один раз спрашиваем у сервиса, разбираем по пикселям и держим у себя */
const Icons = (() => {
  const mem = new Map(), waiting = new Map();
  const key = l => l.icon.k === 'own' ? 'own:' + l.icon.id : 'web:' + hostOf(l.url);

  function cached(k) {
    if (mem.has(k)) return mem.get(k);
    let v = null;
    try { v = JSON.parse(localStorage.getItem('start.icon.' + k)); } catch { /* битая запись: скачаем заново */ }
    if (v) mem.set(k, v);
    return v;
  }
  function keep(k, v) {
    v.ts = Date.now(); mem.set(k, v);
    return put('start.icon.' + k, JSON.stringify(v));
  }

  /* тон: тёмный одноцветный знак на тёмной плитке не виден, его надо вывернуть */
  function read(cv) {
    const n = 48, c = h('canvas', { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(cv, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let a = 0, l = 0, s = 0, corner = 0;
    for (let i = 0; i < d.length; i += 4) {
      const al = d[i + 3] / 255; if (al < .1) continue;
      const [, sat, li] = rgb2hsl([d[i], d[i + 1], d[i + 2]]);
      a += al; l += li * al; s += sat * (1 - Math.abs(2 * li - 1)) * al;
    }
    for (const [x, y] of [[1, 1], [n - 2, 1], [1, n - 2], [n - 2, n - 2]]) corner += d[(y * n + x) * 4 + 3] / 255;
    l /= a || 1; s /= a || 1;
    const plate = corner > 3 || a / (n * n) > .97;
    return { full: plate, tone: plate || s > .12 ? 'color' : l < .34 ? 'dark' : l > .8 ? 'light' : 'color' };
  }

  async function pack(blob, max, type = 'image/png') {
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const w = im.naturalWidth || max, hh = im.naturalHeight || max, k = Math.min(1, max / Math.max(w, hh));
      const c = h('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(hh * k)) });
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
      return { u: c.toDataURL(type, .86), ...read(c) };
    } finally { URL.revokeObjectURL(url); }
  }

  const lonely = host => !host || !host.includes('.') || /^\d+(\.\d+){3}$/.test(host) || /\.(local|lan|test|internal)$/.test(host);

  async function fetchWeb(host) {
    const r = await fetch('https://icon.horse/icon/' + host, { referrerPolicy: 'no-referrer', credentials: 'omit' });
    if (!r.ok) throw new Error('иконка ' + r.status);
    if (r.headers.get('X-Icon-Fallback') === 'true') return { none: true };
    return pack(await r.blob(), 144);
  }
  /* запасной путь без разбора: просто картинка от google, у себя не храним */
  const plain = host => new Promise(res => {
    const u = `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${host}&size=128`;
    const im = new Image(); im.referrerPolicy = 'no-referrer';
    im.onload = () => res({ u, tone: 'color' }); im.onerror = () => res({ none: true }); im.src = u;
  });

  function get(l) {
    const k = key(l), c = cached(k);
    if (c) return c;
    if (l.icon.k !== 'auto') return { none: true };
    const host = hostOf(l.url);
    if (lonely(host)) return { none: true };
    if (!waiting.has(k)) waiting.set(k, fetchWeb(host).then(v => { keep(k, v); return v; }, () => plain(host).then(v => { mem.set(k, v); return v; })).finally(() => waiting.delete(k)));
    return waiting.get(k);
  }

  function letter(l) { return ([...(l.name || niceHost(l.url) || '?').trim()][0] || '?').toUpperCase(); }

  /* наполняет узел иконкой: сразу из кеша или когда приедет */
  function mount(box, l) {
    const show = v => {
      box.replaceChildren(); box.dataset.tone = v.tone || 'color';
      box.classList.toggle('full', !!v.full); box.classList.toggle('abc', !!v.none);
      if (v.none) box.append(letter(l));
      else box.append(h('img', { src: v.u, alt: '', draggable: 'false', referrerpolicy: 'no-referrer', on: { error: () => show({ none: true }) } }));
    };
    if (l.icon.k === 'letter') return show({ none: true });
    const v = get(l);
    if (v instanceof Promise) { box.classList.add('wait'); v.then(x => { box.classList.remove('wait'); show(x); }); }
    else show(v);
  }

  async function own(file, cover) {
    const id = uid(), v = await pack(file, cover ? 560 : 160, cover ? 'image/webp' : 'image/png');
    return keep('own:' + id, v) ? id : null;
  }
  return { mount, own, cached, key, letter };
})();
