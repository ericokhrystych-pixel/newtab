'use strict';

/* экран: блоки, плитки, часы, поиск, картинки поверх */
const Board = (() => {
  const els = new Map(), tiles = new Map();
  let first = true;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const narrow = () => innerWidth < 760;

  function scale() {
    const k = clamp(Math.min(innerWidth / 1920, innerHeight / 930) ** .85, .74, 2.2);
    document.documentElement.style.fontSize = (narrow() ? 14 : 16 * k) + 'px';
  }

  /* ---------- плитки ---------- */
  function tile(l, n) {
    const t = S.tiles, inkIt = l.color ? inkOn(l.color) : null;
    const a = h('a', {
      class: 'tile' + (l.icon.cover ? ' cover' : ''), href: l.url, target: t.newTab ? '_blank' : '_top', rel: 'noopener', draggable: 'false',
      data: { id: l.id }, title: t.labels ? null : l.name, 'aria-label': l.name,
      style: { '--n': n, 'grid-column': 'span ' + (l.span || 1), 'grid-row': 'span ' + (l.rows || 1), ...(l.color ? { '--plate': l.color, '--ink': inkIt } : {}) }
    });
    if (l.color) a.dataset.own = inkIt === '#ffffff' ? 'dark' : 'light';
    const ico = h('span', { class: 't-ico' });
    Icons.mount(ico, l);
    a.append(h('span', { class: 't-body' }, h('span', { class: 't-fill' }), ico,
      t.keys && n < 10 && h('span', { class: 't-key' }, String((n + 1) % 10)), h('span', { class: 't-go' }, icon('go', 18))),
      h('span', { class: 't-text' }, h('span', { class: 't-name' }, l.name), h('span', { class: 't-host' }, niceHost(l.url))), h('i', { class: 't-size', title: 'потяни, чтобы растянуть' }));
    return a;
  }
  const plusTile = g => h('button', { class: 'tile plus', data: { plus: g.id }, 'aria-label': 'добавить ссылку' },
    h('span', { class: 't-body' }, h('span', { class: 't-fill' }), h('span', { class: 't-ico' }, icon('plus', 26))),
      h('span', { class: 't-text' }, h('span', { class: 't-name' }, 'добавить'), h('span', { class: 't-host' }, 'или ctrl+v')));

  const sigs = new Map();
  function drawLinks(el, g) {
    const grid = el._grid;
    const title = el._title;
    if (document.activeElement !== title) title.value = g.title;
    el.classList.toggle('titled', !!g.title); el.classList.toggle('free', !!g.free);
    grid.dataset.align = g.align || 'left';
    const base = allLinks(), common = JSON.stringify([S.tiles.keys, S.tiles.newTab, S.tiles.labels]);
    const had = new Map($$('.tile[data-id]', grid).map(t => [t.dataset.id, t]));
    const kids = g.links.map(l => {
      const n = base.indexOf(l), sig = JSON.stringify(l) + n + common + (l.icon.k === 'auto' ? 1 : 0);
      let t = had.get(l.id) || tiles.get(l.id);
      if (!t || sigs.get(l.id) !== sig) { t = tile(l, n); sigs.set(l.id, sig); }
      tiles.set(l.id, t);
      return t;
    });
    const plus = grid.querySelector('.plus') || plusTile(g);
    if (!g.free && (!g.links.length || S.tiles.plus && g.plus !== false)) kids.push(plus);
    grid.classList.toggle('fill', g.align === 'fill');
    if (kids.length !== grid.children.length || kids.some((k, i) => grid.children[i] !== k)) grid.replaceChildren(...kids);
  }

  /* плавно переставить плитки: замер до и после */
  function flip(fn) {
    const all = () => $$('.tile', $('#board'));
    const was = new Map(all().map(t => [t, t.getBoundingClientRect()]));
    fn();
    if (calm()) return;
    all().forEach(t => {
      const a = was.get(t), b = t.getBoundingClientRect();
      if (!a) { t.animate([{ opacity: 0, transform: 'translateY(1.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' }); return; }
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) t.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.16,1,.3,1)' });
    });
  }

  /* ---------- часы ---------- */
  function drawClock(el) {
    const c = S.clock;
    el.classList.toggle('stack', c.layout === 'stack');
    el.style.setProperty('--cs', c.size); el.style.setProperty('--cw', c.weight);
    tick(true);
  }
  /* блоки с текстом: внутри натуральный размер, снаружи растянутый */
  function fit(el, b) {
    const f = el._fit, sx = b.sx || 1, sy = b.sy || 1, r = rem();
    f.style.transform = sx === 1 && sy === 1 ? '' : `scale(${sx}, ${sy})`;
    if (narrow()) { el.style.width = el.style.height = ''; return; }
    el.style.width = f.offsetWidth * sx / r + 'rem'; el.style.height = f.offsetHeight * sy / r + 'rem';
  }
  let shownTime = '';
  function tick(force) {
    const el = els.get('clock'), de = els.get('date')?._fit;
    const d = new Date(), p = n => String(n).padStart(2, '0');
    let hh = d.getHours(); if (S.clock.h12) hh = hh % 12 || 12;
    const parts = [S.clock.h12 ? String(hh) : p(hh), p(d.getMinutes())]; if (S.clock.sec) parts.push(p(d.getSeconds()));
    const str = parts.join(':');
    if (el && (str !== shownTime || force)) {
      const rows = parts.length + '|' + parts[0].length;
      if (el._time.dataset.rows !== rows) {
        el._time.dataset.rows = rows;
        el._time.replaceChildren(...parts.flatMap((x, i) => [i ? h('span', { class: 'c-sep' }, ':') : null,
          h('span', { class: 'c-part' + (i === 2 ? ' sec' : '') }, ...[...x].map(ch => h('span', { class: 'c-dig' }, h('b', {}, ch))))]).filter(Boolean));
      } else {
        const digs = $$('.c-dig', el._time);
        [...parts.join('')].forEach((ch, i) => {
          const s = digs[i], b = s.lastElementChild; if (b.textContent === ch) return;
          const nb = h('b', {}, ch);
          if (calm() || document.hidden) { s.replaceChildren(nb); return; }
          b.className = 'old'; s.append(nb);
          const o = { duration: 420, easing: 'cubic-bezier(.7,0,.2,1)' };
          b.animate([{ transform: 'none' }, { transform: 'translateY(-100%)' }], o).finished.then(() => b.remove(), () => b.remove());
          nb.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], o);
        });
      }
      el._time.setAttribute('aria-label', str); shownTime = str;
    }
    const day = d.toLocaleDateString('ru-RU', { weekday: 'long' }), date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    if (de && de.textContent !== day + date) de.replaceChildren(h('span', {}, day), h('span', { class: 'dim' }, date));
  }
  (function beat() { setTimeout(() => { tick(); beat(); }, 1000 - Date.now() % 1000 + 8); })();
  document.addEventListener('visibilitychange', () => document.hidden || tick());

  /* ---------- поиск ---------- */
  const ENGINES = {
    google: ['google', 'https://www.google.com/search?q='], yandex: ['яндекс', 'https://yandex.ru/search/?text='],
    duck: ['duckduckgo', 'https://duckduckgo.com/?q='], bing: ['bing', 'https://www.bing.com/search?q='],
    youtube: ['youtube', 'https://www.youtube.com/results?search_query='], twitch: ['twitch', 'https://www.twitch.tv/search?term=']
  };
  function makeSearch() {
    const input = h('input', { class: 's-in', type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'поиск или адрес', placeholder: 'поиск или адрес' });
    const eng = h('button', { type: 'button', class: 's-eng', title: 'сменить поисковик' });
    const send = h('button', { type: 'submit', class: 's-go', 'aria-label': 'искать' }, icon('right', 20));
    const form = h('form', { class: 'search' }, eng, input, h('kbd', { class: 's-key' }, '/'), send);
    eng.addEventListener('click', () => {
      const r = eng.getBoundingClientRect();
      menu(r.left, r.bottom + 6, Object.entries(ENGINES).map(([k, [n]]) => ({ label: n, on: S.search.engine === k, run: () => { commit(s => { s.search.engine = k; }); Settings.refresh(); input.focus(); } })));
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = input.value.trim(); if (!q) return;
      const l = parseLink(q);
      go(l && !/^[^/]+\.$/.test(q) ? l.url : ENGINES[S.search.engine][1] + encodeURIComponent(q), S.tiles.newTab);
    });
    input.addEventListener('input', () => form.classList.toggle('typed', !!input.value));
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; form.classList.remove('typed'); input.blur(); } });
    form._eng = eng; form._in = input;
    return form;
  }

  /* ---------- сборка блоков ---------- */
  function make(b) {
    const el = h('section', { class: 'block b-' + b.type, data: { id: b.id } });
    if (b.type === 'clock') el.append(el._fit = el._time = h('div', { class: 'c-time', role: 'img' }));
    if (b.type === 'date') el.append(el._fit = h('div', { class: 'c-date' }));
    if (b.type === 'ctl') el.append(el._fit = h('div', { class: 'ctl' },
      h('button', { id: 'b-edit', 'aria-pressed': 'false', on: { click: () => Editor.toggle() } }, icon('move', 18), h('span', {}, 'редактор')),
      h('button', { id: 'b-set', 'aria-expanded': 'false', 'aria-controls': 'panel', on: { click: () => Settings.opened ? Settings.close() : Settings.open() } }, icon('sliders', 18), h('span', {}, 'настройки'))));
    if (b.type === 'search') el.append(el._form = makeSearch());
    if (b.type === 'links') {
      el._title = h('input', { class: 'g-title', placeholder: 'название группы', 'aria-label': 'название группы', maxlength: '40' });
      el._title.addEventListener('input', () => commit(() => { block(b.id).title = el._title.value; }, 'title' + b.id));
      el._title.addEventListener('keydown', e => { if (e.key === 'Enter') el._title.blur(); });
      el.append(h('div', { class: 'grip', 'aria-hidden': 'true' }, icon('move', 14), 'двигать'), el._title, el._grid = h('div', { class: 'grid' }));
    }
    if (b.type === 'pic') {
      el._box = h('div', { class: 'pic' }); el.append(el._box);
      DB.url(b.file).then(u => {
        if (!u) { el._box.classList.add('lost'); return; }
        el._box.append(b.video ? h('video', { src: u, muted: true, loop: true, autoplay: true, playsInline: true }) : h('img', { src: u, alt: '', draggable: 'false' }));
      }).catch(() => el._box.classList.add('lost'));
    }
    return el;
  }

  function place(el, b) {
    const s = el.style;
    s.left = `calc(${b.ax * 100}% + ${b.x}rem)`; s.top = `calc(${b.ay * 100}% + ${b.y}rem)`;
    s.transform = `translate(${-b.ax * 100}%, ${-b.ay * 100}%)` + (b.rot ? ` rotate(${b.rot}deg)` : '');
    if (b.type === 'links') {
      s.width = b.free ? 'max-content' : b.w * 100 + '%';
      s.setProperty('--gs', b.ts || 1); s.setProperty('--tx', b.tx || 1); s.setProperty('--ty', b.ty || 1);
    }
    if (b.type === 'search') { s.width = b.w + 'rem'; s.setProperty('--sh', b.h || 3.6); }
    if (b.type === 'pic') { s.width = b.w + 'rem'; s.height = b.h + 'rem'; }
  }
  function content(el, b) {
    if (b.type === 'clock') { drawClock(el); fit(el, b); }
    if (b.type === 'date') { el.style.setProperty('--cs', b.size || 1); tick(); fit(el, b); }
    if (b.type === 'ctl') { el.style.setProperty('--cs', b.size || 1); fit(el, b); }
  }

  /* родной размер плитки в rem для выбранного вида */
  const baseTile = () => ({ door: [11, 12.6], row: [15, 3.9], icon: [6, S.tiles.labels ? 8 : 6] })[S.tiles.style] || [11, 12.6];

  function geom(b, el = els.get(b.id)) {
    const r = rem(), w = el.offsetWidth, hh = el.offsetHeight;
    return { l: b.ax * innerWidth + b.x * r - b.ax * w, t: b.ay * innerHeight + b.y * r - b.ay * hh, w, h: hh };
  }
  /* якорь — ближайший край или центр: блок не уезжает, когда меняется размер окна */
  function anchor(b, g) {
    const r = rem(), near = (s, size, full) => { const c = Math.abs(s + size / 2 - full / 2) * 1.15, z = full - s - size; return Math.min(s, c, z) === s ? 0 : c <= z ? .5 : 1; };
    b.ax = near(g.l, g.w, innerWidth); b.ay = near(g.t, g.h, innerHeight);
    if (b.type === 'links' && g.w > innerWidth * .7) b.ax = 0;
    b.x = +((g.l + b.ax * g.w - b.ax * innerWidth) / r).toFixed(3); b.y = +((g.t + b.ay * g.h - b.ay * innerHeight) / r).toFixed(3);
  }

  /* часы выросли — то, что стоит прямо под ними, отодвигается само */
  function keepBelow(fn) {
    const c = block('clock'), el = els.get('clock');
    if (!c || !el?.isConnected || narrow()) return fn();
    const a = geom(c, el), under = S.blocks.filter(b => {
      const q = els.get(b.id); if (b === c || b.type === 'pic' || b.ay !== c.ay || !q?.isConnected) return false;
      const g = geom(b, q); return g.t >= a.t + a.h - 6 && g.t < a.t + a.h + 14 * rem() && g.l < a.l + a.w && g.l + g.w > a.l;
    }).map(b => b.id);
    fn(); content(el, block('clock'));
    const n = geom(block('clock'), el), d = +((n.t + n.h - a.t - a.h) / rem()).toFixed(3);
    if (Math.abs(d) > .01) { under.forEach(id => { block(id).y += d; }); save(); draw(); }
  }

  /* одиночная плитка, к которой добавили вторую, становится обычной группой; пустые одиночки исчезают */
  function fixGroups() {
    S.blocks = S.blocks.filter(b => !(b.free && !b.links.length));
    for (const b of S.blocks) {
      if (!b.free || b.links.length < 2) continue;
      const g = geom(b), gap = S.tiles.gap * rem(), n = b.links.length;
      b.free = false; b.plus = false; b.w = +((g.w * n + gap * (n - 1) + 2) / innerWidth).toFixed(4);
      anchor(b, { l: g.l, t: g.t, w: b.w * innerWidth, h: g.h });
    }
  }

  function draw() {
    const board = $('#board'), live = new Set();
    let back = 0, front = 0;
    for (const b of S.blocks) {
      if (b.type === 'clock' && !S.clock.on || b.type === 'date' && !S.clock.date || b.type === 'search' && !S.search.on) continue;
      live.add(b.id);
      let el = els.get(b.id);
      if (!el) { el = make(b); els.set(b.id, el); }
      if (!el.isConnected) board.append(el);
      place(el, b);
      content(el, b);
      if (b.type === 'search') el._form._eng.textContent = ENGINES[S.search.engine]?.[0] || 'google';
      if (b.type === 'links') drawLinks(el, b);
      if (b.type === 'pic') {
        const p = el._box.style;
        el.style.zIndex = b.front ? 40 + front++ : 1 + back++;
        el.style.opacity = b.op; el.style.mixBlendMode = b.blend || 'normal';
        p.borderRadius = b.round * 50 + '%'; p.transform = b.flip ? 'scaleX(-1)' : '';
      }
    }
    for (const [id, el] of els) if (!live.has(id)) { el.remove(); els.delete(id); }
    for (const id of tiles.keys()) if (!findLink(id)) { tiles.delete(id); sigs.delete(id); }
    if (first) { first = false; if (S.look.intro && !calm()) document.body.classList.add('intro'); setTimeout(() => document.body.classList.remove('intro'), 1100); }
    Editor.sync();
  }

  /* ---------- картинки поверх ---------- */
  async function addPic(file, at) {
    const url = URL.createObjectURL(file), video = isVideo(file); let w, hh;
    try {
      if (video) { const v = h('video', { muted: true, preload: 'metadata' }); await new Promise((a, z) => { v.onloadedmetadata = a; v.onerror = z; v.src = url; }); w = v.videoWidth; hh = v.videoHeight; }
      else { const im = new Image(); im.src = url; await im.decode(); w = im.naturalWidth || 400; hh = im.naturalHeight || 400; }
      if (!w) throw 0;
    } catch { return toast('этот файл браузер не открывает'); } finally { URL.revokeObjectURL(url); }
    const id = uid(), file_ = uid(), r = rem();
    try { await DB.put(file_, file, file.name); } catch { return toast('браузер не дал сохранить файл, похоже, кончилось место на диске'); }
    const k = Math.min(1, innerWidth * .32 / w, innerHeight * .5 / hh), W = w * k, H = hh * k;
    const b = { id, type: 'pic', file: file_, video, w: +(W / r).toFixed(3), h: +(H / r).toFixed(3), rot: 0, op: 1, round: 0, flip: false, front: true, blend: 'normal', ax: 0, ay: 0, x: 0, y: 0 };
    const p = at || { x: innerWidth * .66, y: innerHeight * .42 };
    anchor(b, { l: p.x - W / 2, t: p.y - H / 2, w: W, h: H });
    commit(s => { s.blocks.push(b); });
    Editor.toggle(true); Editor.select(id); Settings.refresh();
  }
  function addGroup() {
    const id = uid();
    commit(s => { s.blocks.push({ id, type: 'links', title: 'новая группа', align: 'left', ax: .5, ay: .5, x: 0, y: -2, w: .32, links: [] }); });
    Editor.toggle(true); Editor.select(id);
    const t = els.get(id)._title; t.focus(); t.select();
  }

  function linkMenu(id, x, y) {
    const { l, g } = findLink(id), others = groups().filter(o => o !== g && !o.free);
    menu(x, y, [
      { icon: 'go', label: 'открыть в новой вкладке', run: () => go(l.url, true) }, { icon: 'pencil', label: 'изменить', run: () => LinkDialog.open({ id }) },
      !g.free && { icon: 'wide', label: l.span > 1 || l.rows > 1 ? 'обычный размер' : 'сделать широкой', run: () => flip(() => commit(() => { const q = findLink(id).l, big = q.span > 1 || q.rows > 1; q.span = big ? 1 : 2; q.rows = 1; })) },
      { icon: 'copy', label: 'скопировать адрес', run: () => navigator.clipboard?.writeText(l.url).then(() => toast('адрес скопировал'), () => toast('браузер не дал доступ к буферу')) },
      ...others.map(o => ({ icon: 'right', label: 'в группу «' + (o.title || 'основная') + '»', run: () => flip(() => commit(() => { const f = findLink(id); f.g.links.splice(f.i, 1); block(o.id).links.push(f.l); fixGroups(); })) })),
      '-', { icon: 'trash', label: 'удалить', danger: true, run: () => removeLink(id) }
    ]);
  }
  function removeLink(id) {
    const name = findLink(id).l.name;
    flip(() => commit(() => { const f = findLink(id); f.g.links.splice(f.i, 1); fixGroups(); }));
    undoToast(`убрал «${name}»`);
  }

  return {
    draw, scale, flip, tile, removeLink, linkMenu, addPic, addGroup, place, content, geom, anchor, rem, narrow, baseTile, keepBelow, fixGroups, ENGINES,
    el: id => els.get(id)
  };
})();
