'use strict';

/* фон: живой, свой файл, ссылка или чистый цвет */
const Scene = (() => {
  let shown = '', node = null, turn = 0, live = null;

  const TYPE = url => /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) ? 'video' : 'image';

  function swap(el, sig) {
    const box = $('#bg-media'), old = [...box.children];
    node = el; shown = sig;
    el.classList.remove('on');
    box.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => {
      old.forEach(o => { if (o === node) return; if (o.tagName === 'VIDEO') { o.pause(); o.removeAttribute('src'); o.load(); } o.remove(); });
      document.documentElement.style.removeProperty('--poster');
    }, 420);
  }

  function media(type, src) {
    return new Promise((res, rej) => {
      if (type === 'video') {
        const v = h('video', { muted: true, loop: true, autoplay: true, playsInline: true, disableRemotePlayback: true, tabindex: '-1' });
        v.addEventListener('loadeddata', () => res(v), { once: true });
        v.addEventListener('error', () => rej(new Error('video')), { once: true });
        v.src = src; v.play().catch(() => {});
      } else {
        const im = new Image(); im.alt = ''; im.decoding = 'async';
        im.onload = () => res(im); im.onerror = () => rej(new Error('image')); im.src = src;
      }
    });
  }

  async function apply() {
    const b = S.bg, st = $('#bg').style, my = ++turn;
    st.setProperty('--dim', b.dim); st.setProperty('--edge', b.edge);
    const own = b.kind === 'media' || b.kind === 'url';
    $('#bg-media').style.cssText = own
      ? `filter:${b.blur ? `blur(${b.blur}px) ` : ''}${b.sat !== 1 ? `saturate(${b.sat})` : ''}${!b.blur && b.sat === 1 ? 'none' : ''};--px:${b.px * 100}%;--py:${b.py * 100}%;--zoom:${b.zoom * (b.blur ? 1 + b.blur / 260 : 1)}`
      : '';

    if (b.kind === 'live') {
      const cv = live ||= h('canvas'), fresh = node !== cv;
      if (Live.start(cv, b.live, S.theme.base, S.theme.light, b.speed)) { if (fresh) swap(cv, 'live'); } else swap(h('div', { class: 'plain' }), 'color');
      return;
    }
    Live.stop();
    if (b.kind === 'color') { if (shown !== 'color') swap(h('div', { class: 'plain' }), 'color'); return; }

    const sig = b.kind + (b.kind === 'media' ? b.media : b.url);
    if (shown === sig) return;
    shown = sig;
    try {
      let el;
      if (b.kind === 'media') {
        const m = S.media.find(x => x.id === b.media), url = m && await DB.url(m.id);
        if (!url) throw new Error('нет файла');
        el = await media(m.type, url);
      } else {
        const t = TYPE(b.url);
        el = await media(t, b.url).catch(() => media(t === 'video' ? 'image' : 'video', b.url));
      }
      if (my === turn || shown === sig) swap(el, sig);
    } catch {
      if (shown !== sig) return;
      toast(b.kind === 'url' ? 'по этой ссылке нет фото или видео, нужна прямая ссылка на файл' : 'файл фона не нашёлся, вернул живой фон');
      commit(s => { s.bg.kind = 'live'; }, 'bg-fail'); Settings.refresh();
    }
  }

  const shot = (el, w, hh, max, q) => {
    const k = Math.min(1, max / Math.max(w, hh));
    const c = h('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(hh * k)) });
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(el, 0, 0, c.width, c.height);
    return { c, u: c.toDataURL('image/jpeg', q) };
  };

  /* первый кадр: по нему делаем миниатюру, заставку для мгновенного старта и цвета */
  async function probe(file) {
    const type = isVideo(file) ? 'video' : 'image', url = URL.createObjectURL(file);
    try {
      let el, w, hh;
      if (type === 'video') {
        el = h('video', { muted: true, preload: 'auto', playsInline: true });
        await new Promise((res, rej) => {
          const late = setTimeout(() => rej(new Error('долго')), 15000);
          el.onloadeddata = () => { clearTimeout(late); res(); }; el.onerror = () => { clearTimeout(late); rej(new Error('формат')); };
          el.src = url;
        });
        w = el.videoWidth; hh = el.videoHeight;
        if (!w) throw new Error('формат');
      } else {
        el = new Image(); el.src = url; await el.decode();
        w = el.naturalWidth || 1600; hh = el.naturalHeight || 900;
      }
      return { type, w, h: hh, thumb: shot(el, w, hh, 320, .8).u, poster: shot(el, w, hh, 1600, .72).u };
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }

  function poster(id, data) {
    try { localStorage.setItem('start.poster', JSON.stringify({ id, data })); } catch { localStorage.removeItem('start.poster'); }
  }

  async function add(file) {
    const id = uid();
    let p;
    try { p = await probe(file); }
    catch { toast(isVideo(file) ? 'браузер не умеет играть это видео, попробуй mp4 (h.264) или webm' : 'не получилось открыть картинку'); return; }
    try { await DB.put(id, file, file.name); }
    catch { toast('браузер не дал сохранить файл, похоже, кончилось место на диске'); return; }
    navigator.storage?.persist?.().catch(() => {});
    poster(id, p.poster);
    commit(s => {
      s.media.unshift({ id, type: p.type, w: p.w, h: p.h, thumb: p.thumb });
      Object.assign(s.bg, { kind: 'media', media: id, px: .5, py: .5, zoom: 1 });
    });
    Settings.refresh();
    toast('фон поставил', 'подобрать цвета', () => match());
  }

  async function use(id) {
    commit(s => { Object.assign(s.bg, { kind: 'media', media: id }); });
    Settings.refresh();
    const rec = await DB.get(id).catch(() => null);
    if (rec) probe(rec.blob).then(p => poster(id, p.poster), () => {});
  }
  function drop(id) {
    commit(s => {
      s.media = s.media.filter(m => m.id !== id);
      if (s.bg.media === id) { s.bg.media = null; if (s.bg.kind === 'media') s.bg.kind = 'live'; }
    });
    Settings.refresh(); undoToast('фон убрал');
  }

  /* цвета из картинки: самый сочный тон идёт в акцент, средний — в плитки и фон */
  async function match() {
    const m = S.media.find(x => x.id === S.bg.media);
    if (!m || S.bg.kind !== 'media') return toast('сначала поставь своё фото или видео');
    const im = new Image(); im.src = m.thumb; await im.decode();
    const c = h('canvas', { width: 64, height: 64 }), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data, bins = Array.from({ length: 24 }, () => ({ w: 0, s: 0, x: 0, y: 0 }));
    let L = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [hh, s, l] = rgb2hsl([d[i], d[i + 1], d[i + 2]]); L += l;
      const ch = s * (1 - Math.abs(2 * l - 1)), w = ch * ch; if (ch < .045) continue;
      const b = bins[Math.floor(hh / 15) % 24]; b.w += w; b.s += s * w; b.x += Math.cos(hh * Math.PI / 180) * w; b.y += Math.sin(hh * Math.PI / 180) * w;
    }
    L /= 4096;
    const top = bins.reduce((a, b) => b.w > a.w ? b : a), hasHue = top.w > 4;
    const hue = hasHue ? (Math.atan2(top.y, top.x) * 180 / Math.PI + 360) % 360 : 0;
    const sat = hasHue ? clamp(top.s / top.w, .35, .85) : 0, tint = hasHue ? .22 : 0;
    const light = L > .66;
    const t = light
      ? { base: hsl2hex(hue, tint, .78), light: '#ffffff', panel: hsl2hex(hue, tint * 1.4, .96), text: hsl2hex(hue, tint, .09), sky: hsl2hex(hue, tint, .07), accent: hsl2hex(hue, sat, .3) }
      : { base: hsl2hex(hue, tint, .035), light: hsl2hex(hue, tint * 1.6, .66), panel: hsl2hex(hue, tint, .065), text: hsl2hex(hue, tint, .95), sky: hsl2hex(hue, tint, .97), accent: hasHue ? hsl2hex(hue, sat, .7) : '#ffffff' };
    commit(s => { s.theme = { preset: 'own', ...t }; });
    Settings.refresh();
  }
  return { apply, add, use, drop, match };
})();
