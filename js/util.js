'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* маленький сборщик dom: h('div', {class, on: {click}}, ...дети) */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

/* контуры иконок — lucide (isc) */
const ICONS = {
  plus: '<path d="M5 12h14M12 5v14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  move: '<path d="M12 2v20M2 12h20M15 19l-3 3-3-3M19 9l3 3-3 3M5 9l-3 3 3 3M9 5l3-3 3 3"/>',
  image: '<rect width="18" height="18" x="3" y="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  copy: '<rect width="14" height="14" x="8" y="8"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  go: '<path d="M7 7h10v10M7 17 17 7"/>',
  right: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  upload: '<path d="M21 15v6H3v-6M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v6H3v-6M7 10l5 5 5-5M12 15V3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  flip: '<path d="M8 3H3v18h5M16 3h5v18h-5M12 20v2M12 14v2M12 8v2M12 2v2"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  left3: '<path d="M4 4v16M8 8h12M8 16h7"/>',
  mid3: '<path d="M12 3v2M12 11v2M12 19v2M5 8h14M8 16h8"/>',
  right3: '<path d="M20 4v16M4 8h12M9 16h7"/>',
  wide: '<path d="M2 7h20v10H2zM6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3"/>'
};
function icon(name, size = 18) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

/* цвет */
const hex2rgb = x => { const n = parseInt(x.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const rgb2hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const lum = x => {
  const [r, g, b] = hex2rgb(x).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const inkOn = x => contrast(x, '#0b0b0c') >= contrast(x, '#ffffff') ? '#0b0b0c' : '#ffffff';
function rgb2hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, s, l];
}
function hsl2hex(hh, s, l) {
  const f = n => { const k = (n + hh / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return rgb2hex([f(0), f(8), f(4)]);
}
const parseHex = s => {
  s = s.trim().replace(/^#?/, '#').toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + [...s.slice(1)].map(c => c + c).join('');
  return /^#[0-9a-f]{6}$/.test(s) ? s : null;
};

/* ссылки */
const BAD_SCHEME = /^(javascript|data|vbscript|blob):/i;
function parseLink(raw) {
  let s = String(raw || '').trim().replace(/^[<"'«]+|[>"'»]+$/g, '');
  if (!s || /\s/.test(s) || BAD_SCHEME.test(s)) return null;
  const hostPort = /^[\w.-]+:\d+(\/|$)/.test(s);
  if (hostPort || !/^[a-z][a-z0-9+.-]*:/i.test(s)) {
    const local = /^(localhost|\d+\.\d+\.\d+\.\d+)([:/]|$)/i.test(s);
    s = (local ? 'http://' : 'https://') + s.replace(/^\/+/, '');
  }
  let u;
  try { u = new URL(s); } catch { return null; }
  if (/^https?:$/.test(u.protocol)) {
    if (!/^(localhost|\[.*\])$/.test(u.hostname) && !/[^.]\.[^.]/.test(u.hostname)) return null;
  }
  return { url: u.href, host: u.hostname.replace(/^www\./, '') };
}
const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
/* как показать адрес человеку: кириллические домены приходят в punycode, их лучше не показывать кашей */
function unpuny(label) {
  if (!label.startsWith('xn--')) return label;
  const s = label.slice(4), cut = s.lastIndexOf('-'), out = cut > 0 ? [...s.slice(0, cut)] : [];
  let n = 128, i = 0, bias = 72, at = cut > 0 ? cut + 1 : 0, first = true;
  while (at < s.length) {
    const from = i;
    for (let w = 1, k = 36; ; k += 36) {
      const c = s.charCodeAt(at++), d = c >= 97 ? c - 97 : c - 22;
      if (!(d >= 0 && d < 36)) return label;
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
    }
    let delta = first ? Math.floor((i - from) / 700) : (i - from) >> 1, k = 0; first = false;
    const len = out.length + 1; delta += Math.floor(delta / len);
    while (delta > 455) { delta = Math.floor(delta / 35); k += 36; }
    bias = k + Math.floor(36 * delta / (delta + 38));
    n += Math.floor(i / len); i %= len;
    out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join('');
}
const niceHost = url => { const x = hostOf(url); return x ? x.split('.').map(unpuny).join('.') : url.split(':')[0]; };

const NAMES = {
  'youtube.com': 'YouTube', 'music.youtube.com': 'YouTube Music', 'studio.youtube.com': 'YouTube Studio', 'youtu.be': 'YouTube',
  'twitch.tv': 'Twitch', 'dashboard.twitch.tv': 'Twitch Studio', 'kick.com': 'Kick', 'discord.com': 'Discord',
  't.me': 'Telegram', 'web.telegram.org': 'Telegram', 'telegram.org': 'Telegram', 'web.whatsapp.com': 'WhatsApp',
  'vk.com': 'VK', 'vkvideo.ru': 'VK Видео', 'x.com': 'X', 'twitter.com': 'X', 'instagram.com': 'Instagram',
  'tiktok.com': 'TikTok', 'reddit.com': 'Reddit', 'pinterest.com': 'Pinterest', 'facebook.com': 'Facebook',
  'store.steampowered.com': 'Steam', 'steamcommunity.com': 'Steam', 'epicgames.com': 'Epic Games', 'roblox.com': 'Roblox',
  'create.roblox.com': 'Roblox Create', 'github.com': 'GitHub', 'gitlab.com': 'GitLab', 'stackoverflow.com': 'Stack Overflow',
  'claude.ai': 'Claude', 'chatgpt.com': 'ChatGPT', 'chat.openai.com': 'ChatGPT', 'gemini.google.com': 'Gemini', 'perplexity.ai': 'Perplexity',
  'google.com': 'Google', 'mail.google.com': 'Gmail', 'drive.google.com': 'Google Drive', 'docs.google.com': 'Google Docs',
  'calendar.google.com': 'Календарь', 'translate.google.com': 'Переводчик', 'maps.google.com': 'Карты', 'photos.google.com': 'Google Фото',
  'yandex.ru': 'Яндекс', 'ya.ru': 'Яндекс', 'music.yandex.ru': 'Яндекс Музыка', 'mail.yandex.ru': 'Яндекс Почта',
  'kinopoisk.ru': 'Кинопоиск', 'netflix.com': 'Netflix', 'open.spotify.com': 'Spotify', 'spotify.com': 'Spotify', 'soundcloud.com': 'SoundCloud',
  'notion.so': 'Notion', 'figma.com': 'Figma', 'canva.com': 'Canva', 'elevenlabs.io': 'ElevenLabs', 'wikipedia.org': 'Wikipedia',
  'ozon.ru': 'Ozon', 'wildberries.ru': 'Wildberries', 'avito.ru': 'Авито', 'aliexpress.com': 'AliExpress', 'amazon.com': 'Amazon'
};
function nameFor(url) {
  const host = hostOf(url);
  if (!host) return url.split(':')[0];
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const tail = parts.slice(i).join('.');
    if (NAMES[tail]) return NAMES[tail];
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || parts.length === 1) return host;
  const twoPart = /^(co|com|org|net|gov|ac)$/.test(parts.at(-2)) && parts.length > 2;
  const label = unpuny(parts.at(twoPart ? -3 : -2));
  return label[0].toUpperCase() + label.slice(1);
}

/* переход верхним окном: работает, даже если браузер вложил страницу в рамку */
function go(url, newTab) {
  const a = h('a', { href: url, target: newTab ? '_blank' : '_top', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
}

function pickFiles(accept, multiple) {
  return new Promise(res => {
    const i = h('input', { type: 'file', accept, multiple: !!multiple, style: { display: 'none' } });
    i.addEventListener('change', () => { res([...i.files]); i.remove(); });
    i.addEventListener('cancel', () => { res([]); i.remove(); });
    document.body.append(i); i.click();
  });
}

const isVideo = f => /^video\//.test(f.type) || /\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(f.name || '');
const isImage = f => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(f.name || '');

function toast(text, action, onAction) {
  const box = $('#toasts');
  while (box.children.length > 1) box.firstChild.remove();
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, text));
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 220); };
  if (action) t.append(h('button', { class: 'toast-act', on: { click: () => { close(); onAction(); } } }, action));
  box.append(t);
  setTimeout(close, action ? 6500 : 3600);
  return t;
}
/* «вернуть» относится только к последнему действию: любое следующее его убирает */
const undoToast = (text, label = 'вернуть') => toast(text, label, () => Board.flip(undo)).classList.add('rev');

/* всплывающее меню: [{label, icon, run, on, danger}] или '-' */
let menuClose = null;
function menu(x, y, items) {
  menuClose?.();
  const el = h('div', { class: 'menu', role: 'menu' });
  items.filter(Boolean).forEach((it, i) => {
    if (it === '-') return el.append(h('i', { class: 'menu-line' }));
    el.append(h('button', {
      class: 'menu-row' + (it.danger ? ' danger' : ''), role: 'menuitem', style: { '--i': i },
      on: { click: () => { menuClose(); it.run(); } }
    }, it.icon ? icon(it.icon, 16) : h('i', { class: 'menu-dot' + (it.on ? ' on' : '') }), h('span', {}, it.label), it.hint && h('kbd', {}, it.hint)));
  });
  document.body.append(el);
  const r = el.getBoundingClientRect();
  el.style.left = clamp(x, 8, innerWidth - r.width - 8) + 'px';
  el.style.top = clamp(y, 8, innerHeight - r.height - 8) + 'px';
  const rows = $$('.menu-row', el);
  const off = e => { if (!el.contains(e.target)) menuClose(); };
  const key = e => {
    const i = rows.indexOf(document.activeElement);
    if (e.key === 'Escape') menuClose();
    else if (e.key === 'ArrowDown') rows[(i + 1) % rows.length].focus();
    else if (e.key === 'ArrowUp') rows[(i - 1 + rows.length) % rows.length].focus();
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  const back = document.activeElement;
  menuClose = () => {
    el.remove(); menuClose = null;
    removeEventListener('pointerdown', off, true); removeEventListener('keydown', key, true); removeEventListener('blur', blur);
    if (back && back !== document.body && back.isConnected) back.focus?.({ preventScroll: true });
  };
  const blur = () => menuClose?.();
  addEventListener('pointerdown', off, true); addEventListener('keydown', key, true); addEventListener('blur', blur);
  rows[0]?.focus({ preventScroll: true });
}
