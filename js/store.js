'use strict';

const KEY = 'start.v1';

const PRESETS = [
  { id: 'coal', name: 'уголь', base: '#060607', light: '#c6c9ce', panel: '#0f0f11', text: '#f3f3f1', sky: '#f7f7f5', accent: '#ffffff' },
  { id: 'paper', name: 'бумага', base: '#c9c9c5', light: '#ffffff', panel: '#f5f5f2', text: '#121213', sky: '#0e0e10', accent: '#111113' },
  { id: 'blood', name: 'кровь', base: '#070405', light: '#a81028', panel: '#120709', text: '#f6eeee', sky: '#fbf3f3', accent: '#d3152f' },
  { id: 'acid', name: 'кислота', base: '#060705', light: '#93a562', panel: '#0e100b', text: '#f1f4e8', sky: '#f6f9ec', accent: '#c8ff2e' },
  { id: 'ice', name: 'лёд', base: '#04090d', light: '#93bed3', panel: '#0a1217', text: '#ebf4f8', sky: '#f1f9fc', accent: '#a9e2fb' },
  { id: 'pine', name: 'хвоя', base: '#050a08', light: '#6d9884', panel: '#0a130f', text: '#e9f2ed', sky: '#f0f8f3', accent: '#7fe0b0' },
  { id: 'plum', name: 'слива', base: '#0a060c', light: '#9d7cb2', panel: '#140d17', text: '#f3ecf6', sky: '#f9f2fc', accent: '#e3b4ff' },
  { id: 'rose', name: 'роза', base: '#cdb8b6', light: '#fff4f1', panel: '#f8eeec', text: '#2a1719', sky: '#2a1417', accent: '#8c2f3f' }
];
const COLORS = ['base', 'light', 'panel', 'text', 'sky', 'accent'];

const seedLink = url => ({ id: uid(), url, name: nameFor(url), icon: { k: 'auto' }, span: 1 });
const DEFAULTS = () => ({
  v: 1, rev: 0,
  theme: { preset: 'coal', ...Object.fromEntries(COLORS.map(k => [k, PRESETS[0][k]])) },
  look: { font: 'din', fontId: null, fontName: '', shape: 'cut', radius: 14, alpha: .66, blur: 14, line: .14, intro: true },
  bg: { kind: 'live', live: 'glass', speed: 1, media: null, url: '', dim: 0, edge: .35, blur: 0, sat: 1, zoom: 1, px: .5, py: .5 },
  media: [],
  tiles: { style: 'door', size: 1, gap: .6, labels: true, keys: true, mono: false, newTab: false, plus: true },
  clock: { on: true, h12: false, sec: false, layout: 'line', weight: 300, size: 1, date: true },
  search: { on: true, engine: 'google' },
  blocks: [
    { id: 'clock', type: 'clock', ax: 0, ay: 0, x: 4, y: 3.2 },
    { id: 'date', type: 'date', ax: 0, ay: 0, x: 4, y: 16.1 },
    { id: 'search', type: 'search', ax: 0, ay: 0, x: 4, y: 19.4, w: 34, h: 3.6 },
    { id: 'ctl', type: 'ctl', ax: 1, ay: 0, x: -4, y: 3.2 },
    {
      id: 'g1', type: 'links', title: '', align: 'left', ax: 0, ay: 1, x: 4, y: -4, w: .93,
      links: ['https://www.youtube.com/', 'https://www.twitch.tv/', 'https://discord.com/app', 'https://web.telegram.org/', 'https://store.steampowered.com/', 'https://github.com/'].map(seedLink)
    }
  ]
});

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function fill(dst, src) {
  for (const k in src) {
    if (!(k in dst)) dst[k] = src[k];
    else if (isObj(src[k]) && isObj(dst[k])) fill(dst[k], src[k]);
  }
  return dst;
}

let S;
function loadState() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* битое состояние: ниже встанут заводские настройки */ }
  S = raw && raw.v === 1 && Array.isArray(raw.blocks) ? whole(raw) : DEFAULTS();
}
/* недостающие настройки и обязательные блоки добираем из заводских */
function whole(s) {
  const d = DEFAULTS(); fill(s, d);
  for (const b of d.blocks) if (b.type !== 'links' && !s.blocks.some(x => x.type === b.type)) s.blocks.push(b);
  if (!s.blocks.some(b => b.type === 'links' && !b.free)) s.blocks.push({ ...d.blocks.find(b => b.type === 'links'), id: uid(), links: [] });
  return s;
}
loadState();

function put(key, val) {
  try { localStorage.setItem(key, val); return true; }
  catch { toast('браузер не дал сохранить: место кончилось, удали лишние картинки с плиток'); return false; }
}
function save() { S.rev = Date.now(); put(KEY, JSON.stringify(S)); }

/* отмена: снимок перед каждым изменением, движение ползунка — один снимок */
const undoStack = [];
let lastTag = '', lastAt = 0;
function pushUndo(json) {
  undoStack.push(json); lastTag = '';
  if (undoStack.length > 60) undoStack.shift();
  $$('.toast.rev').forEach(t => t.remove());
}
function commit(fn, tag = '') {
  const now = Date.now();
  if (!tag || tag !== lastTag || now - lastAt > 1200) pushUndo(JSON.stringify(S));
  lastTag = tag; lastAt = now;
  fn(S);
  save(); apply();
}
function undo() {
  const s = undoStack.pop();
  if (!s) return toast('отменять больше нечего');
  S = JSON.parse(s); lastTag = '';
  $$('.toast.rev').forEach(t => t.remove());
  save(); apply(); Settings.refresh();
}

const block = id => S.blocks.find(b => b.id === id);
const groups = () => S.blocks.filter(b => b.type === 'links');
const allLinks = () => groups().flatMap(g => g.links);
const findLink = id => { for (const g of groups()) { const i = g.links.findIndex(l => l.id === id); if (i >= 0) return { g, i, l: g.links[i] }; } return null; };

/* большие файлы — в indexeddb */
const DB = (() => {
  let p;
  const open = () => p ||= new Promise((res, rej) => {
    const r = indexedDB.open('start-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => { p = null; rej(r.error); };
  });
  const run = async (mode, f) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', mode), q = f(tx.objectStore('files'));
      tx.oncomplete = () => res(q.result);
      tx.onerror = tx.onabort = () => rej(tx.error || q.error);
    });
  };
  const urls = new Map();
  return {
    put: (id, blob, name = '') => run('readwrite', s => s.put({ id, blob, name, ts: Date.now() })),
    get: id => run('readonly', s => s.get(id)),
    del: id => { urls.delete(id); return run('readwrite', s => s.delete(id)); },
    keys: () => run('readonly', s => s.getAllKeys()),
    clear: () => { urls.clear(); return run('readwrite', s => s.clear()); },
    async url(id) {
      if (!urls.has(id)) {
        const rec = await this.get(id);
        if (!rec) return null;
        urls.set(id, URL.createObjectURL(rec.blob));
      }
      return urls.get(id);
    }
  };
})();

const usedFiles = () => new Set([
  ...S.media.map(m => m.id), ...S.blocks.filter(b => b.type === 'pic').map(b => b.file), S.look.fontId
].filter(Boolean));

/* убираем файлы, на которые никто не ссылается; сутки держим, чтобы работала отмена */
async function sweep() {
  const used = usedFiles();
  for (const id of await DB.keys()) {
    if (used.has(id)) continue;
    const rec = await DB.get(id);
    if (rec && Date.now() - rec.ts > 864e5) await DB.del(id);
  }
  const icons = new Set(allLinks().flatMap(l => [l.icon.k === 'own' ? 'own:' + l.icon.id : 'web:' + hostOf(l.url)]));
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('start.icon.') && !icons.has(k.slice(11))) {
      const v = JSON.parse(localStorage.getItem(k) || '{}');
      if (Date.now() - (v.ts || 0) > 864e5) localStorage.removeItem(k);
    }
  }
}

/* копия: json-шапка и следом сырые файлы, поэтому видео на сотни мегабайт не раздувают память */
async function exportAll() {
  const files = [], parts = [];
  for (const id of usedFiles()) {
    const r = await DB.get(id);
    if (r) { files.push({ id, name: r.name, type: r.blob.type, size: r.blob.size }); parts.push(r.blob); }
  }
  const icons = {};
  for (const k of Object.keys(localStorage)) if (k.startsWith('start.icon.')) icons[k] = localStorage.getItem(k);
  const head = new TextEncoder().encode(JSON.stringify({ state: S, icons, files, poster: localStorage.getItem('start.poster') }));
  const blob = new Blob(['START01\n', new Uint32Array([head.length]), head, ...parts]);
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const a = h('a', { href: URL.createObjectURL(blob), download: `новая вкладка ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.start` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
async function importAll(file) {
  if (await file.slice(0, 8).text() !== 'START01\n') throw new Error('это не копия стартовой страницы');
  const len = new Uint32Array(await file.slice(8, 12).arrayBuffer())[0];
  const head = JSON.parse(await file.slice(12, 12 + len).text());
  if (head.state?.v !== 1) throw new Error('копия от другой версии');
  let at = 12 + len;
  for (const f of head.files) {
    await DB.put(f.id, file.slice(at, at + f.size, f.type), f.name);
    at += f.size;
  }
  for (const [k, v] of Object.entries(head.icons || {})) if (k.startsWith('start.icon.')) put(k, v);
  if (head.poster) put('start.poster', head.poster); else localStorage.removeItem('start.poster');
  commit(() => { S = whole(head.state); });
}
