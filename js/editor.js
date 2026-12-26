'use strict';

/* редактор экрана: любой блок двигается, тянется за края и углы, плитка вытаскивается куда угодно */
const Editor = (() => {
  let on = false, sel = null;
  const { rem, narrow, geom, anchor, place, content, flip } = Board;
  const D2R = Math.PI / 180;

  function toggle(v = !on) {
    if (on === v) return;
    on = v; document.body.classList.toggle('editing', on);
    $('#bar').inert = !on; $('#b-edit')?.setAttribute('aria-pressed', String(on));
    if (!on) select(null);
    Board.draw(); Settings.refresh();
    if (on && !localStorage.getItem('start.hint')) { localStorage.setItem('start.hint', '1'); toast('тащи что угодно, тяни за края и углы, плитку можно вытащить в любое место'); }
  }
  function select(id) {
    sel = id;
    for (const b of S.blocks) Board.el(b.id)?.classList.toggle('sel', b.id === id);
    frame(); inspect();
  }
  function sync() {
    if (sel && !(block(sel) && Board.el(sel)?.isConnected)) sel = null;
    if (on) { frame(); inspect(); }
    shove();
  }
  /* открытые настройки не должны прятать сами кнопки */
  function shove() {
    const b = block('ctl'), el = Board.el('ctl'); if (!b || !el) return;
    const g = geom(b, el), edge = innerWidth - 440;
    el.style.setProperty('--shove', Settings.opened && !narrow() && g.l + g.w > edge ? Math.min(0, edge - 28 - g.l - g.w) + 'px' : '0px');
  }

  /* ---------- рамка и направляющие ---------- */
  function frame(busy) {
    const f = $('#frame'), b = on && sel && block(sel), el = b && Board.el(sel);
    f.hidden = !el; if (!el) return;
    const g = geom(b, el);
    Object.assign(f.style, { left: g.l + 'px', top: g.t + 'px', width: g.w + 'px', height: g.h + 'px', transform: b.rot ? `rotate(${b.rot}deg)` : '' });
    f.dataset.type = b.type;
    $('#f-size').textContent = busy === 'rot' ? Math.round(b.rot) + '°' : `${Math.round(g.w)} × ${Math.round(g.h)}`;
    f.classList.toggle('busy', !!busy);
  }
  function guides(xs, ys) {
    $('#guides').replaceChildren(...xs.map(x => h('i', { class: 'gx', style: { left: x + 'px' } })), ...ys.map(y => h('i', { class: 'gy', style: { top: y + 'px' } })));
  }
  function lines(skip) {
    const m = 4 * rem(), xs = [m, innerWidth / 2, innerWidth - m], ys = [m, innerHeight / 2, innerHeight - m];
    for (const b of S.blocks) {
      const el = Board.el(b.id); if (b.id === skip || !el?.isConnected || b.rot) continue;
      const g = geom(b, el); xs.push(g.l, g.l + g.w / 2, g.l + g.w); ys.push(g.t, g.t + g.h / 2, g.t + g.h);
    }
    return { xs, ys };
  }
  const best = (list, pts, tol = 8) => {
    let r = null;
    for (const q of list) for (const p of pts) { const d = q - p; if (Math.abs(d) < tol && (!r || Math.abs(d) < Math.abs(r.d))) r = { d, q }; }
    return r;
  };
  function snapper(skip) {
    const { xs, ys } = lines(skip);
    return g => {
      const x = best(xs, [g.l, g.l + g.w / 2, g.l + g.w]), y = best(ys, [g.t, g.t + g.h / 2, g.t + g.h]);
      if (x) g.l += x.d; if (y) g.t += y.d;
      guides(x ? [x.q] : [], y ? [y.q] : []);
      return g;
    };
  }

  /* ---------- мышь ---------- */
  function drag(e, move, up) {
    const id = e.pointerId;
    const mv = ev => { if (ev.pointerId === id) move(ev); };
    const end = ev => { if (ev.pointerId !== id) return; off(); up(false); };
    const esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); off(); up(true); } };
    const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('keydown', esc, true); };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', esc, true);
  }
  function stopClick() {
    const f = e => { e.preventDefault(); e.stopPropagation(); };
    addEventListener('click', f, true); setTimeout(() => removeEventListener('click', f, true), 60);
  }

  /* правим состояние прямо по ходу, в отмену уходит один снимок */
  function manip(b, e, step, busy) {
    const before = JSON.stringify(S), el = Board.el(b.id), x0 = e.clientX, y0 = e.clientY; let moved = false;
    if (document.activeElement?.blur && document.activeElement !== document.body) document.activeElement.blur();
    e.preventDefault();
    drag(e, ev => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      moved = true; step(ev); place(el, b); frame(busy); inspect(true);
    }, cancel => {
      guides([], []); frame();
      if (!moved) return;
      stopClick();
      if (cancel) { S = JSON.parse(before); Board.draw(); return; }
      pushUndo(before); save(); Board.draw(); Settings.refresh();
    });
  }

  function startMove(e, id) {
    const b = block(id), el = Board.el(id), g0 = geom(b, el), w0 = b.w, snap = snapper(id), x0 = e.clientX, y0 = e.clientY;
    select(id);
    manip(b, e, ev => {
      let g = { ...g0, l: g0.l + ev.clientX - x0, t: g0.t + ev.clientY - y0 };
      if (!ev.altKey && !b.rot) g = snap(g); else guides([], []);
      g.l = clamp(g.l, 40 - g.w, innerWidth - 40); g.t = clamp(g.t, 40 - g.h, innerHeight - 40);
      /* широкая группа у края экрана ужимается и перестраивает плитки, а не уползает за него */
      if (b.type === 'links' && !b.free) {
        g.l = clamp(g.l, 14, innerWidth - 11 * rem());
        const w = Math.min(g0.w, innerWidth - g.l - 14);
        b.w = Math.abs(w - g0.w) < 1 ? w0 : +(w / innerWidth).toFixed(4); el.style.width = b.w * 100 + '%';
        g.w = el.offsetWidth; g.h = el.offsetHeight;
      }
      anchor(b, g);
    });
  }

  function startHandle(e, kind) {
    const b = block(sel), el = Board.el(sel), g0 = geom(b, el), x0 = e.clientX, y0 = e.clientY;
    const cx = g0.l + g0.w / 2, cy = g0.t + g0.h / 2;
    if (kind === 'rot') {
      return manip(b, e, ev => {
        let a = Math.atan2(ev.clientY - cy, ev.clientX - cx) / D2R + 90;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        const q = Math.round(a / 90) * 90; if (Math.abs(a - q) < 3) a = q;
        b.rot = +(((a + 540) % 360 + 360) % 360 - 180).toFixed(1);
      }, 'rot');
    }
    const c0 = structuredClone(b), s0 = S.clock.size, r = rem(), a = (b.rot || 0) * D2R, cos = Math.cos(a), sin = Math.sin(a);
    const ox = kind.includes('e') ? 1 : kind.includes('w') ? -1 : 0, oy = kind.includes('s') ? 1 : kind.includes('n') ? -1 : 0;
    const ln = b.rot ? null : lines(b.id);
    manip(b, e, ev => {
      let dx = ev.clientX - x0, dy = ev.clientY - y0;
      const loose = b.type === 'search' || ev.shiftKey;
      if (ln && !ev.altKey) {
        const ex = ox > 0 ? g0.l + g0.w : g0.l, ey = oy > 0 ? g0.t + g0.h : g0.t, both = ox && oy && !loose;
        const sx = ox && best(ln.xs, [ex + dx], 6), sy = oy && !both && best(ln.ys, [ey + dy], 6);
        if (sx && !both) dx += sx.d; if (sy) dy += sy.d;
        guides(sx && !both ? [sx.q] : [], sy ? [sy.q] : []);
      } else guides([], []);
      const lx = (dx * cos + dy * sin) * ox, ly = (dy * cos - dx * sin) * oy;
      let kw = ox ? Math.max(.04, (g0.w + lx) / g0.w) : 1, kh = oy ? Math.max(.04, (g0.h + ly) / g0.h) : 1;
      const even = ox && oy && !loose;
      if (even) kw = kh = Math.max(.04, ((g0.w + lx) * g0.w + (g0.h + ly) * g0.h) / (g0.w * g0.w + g0.h * g0.h));
      resize(b, c0, g0, s0, kw, kh, even, r);
      place(el, b); content(el, b);
      /* противоположный край стоит на месте, даже если блок повёрнут */
      const nw = el.offsetWidth, nh = el.offsetHeight;
      const mx = (nw - g0.w) / 2 * (ox || (c0.ax === 1 ? -1 : c0.ax === .5 ? 0 : 1)), my = (nh - g0.h) / 2 * (oy || (c0.ay === 1 ? -1 : c0.ay === .5 ? 0 : 1));
      anchor(b, { l: cx + mx * cos - my * sin - nw / 2, t: cy + mx * sin + my * cos - nh / 2, w: nw, h: nh });
    }, 'size');
  }

  const near1 = v => Math.abs(v - 1) < .015 ? 1 : +v.toFixed(3);
  function resize(b, c0, g0, s0, kw, kh, even, r) {
    const mul = (key, k, lo, hi) => { b[key] = near1(clamp((c0[key] || 1) * k, lo, hi)); };
    if (b.type === 'pic') { b.w = +Math.max(1, c0.w * kw).toFixed(3); b.h = +Math.max(1, c0.h * kh).toFixed(3); }
    else if (b.type === 'search') { b.w = +clamp(g0.w * kw / r, 11, 200).toFixed(3); b.h = +clamp(g0.h * kh / r, 2, 14).toFixed(3); }
    else if (b.type === 'links') {
      if (even) { mul('ts', kw, .3, 5); if (!b.free) b.w = +clamp(c0.w * kw, .04, 1).toFixed(4); }
      else { if (b.free) { mul('tx', kw, .25, 8); } else if (kw !== 1) b.w = +clamp(g0.w * kw / innerWidth, .04, 1).toFixed(4); if (kh !== 1) mul('ty', kh, .25, 6); }
    } else if (even) { if (b.type === 'clock') S.clock.size = +clamp(s0 * kw, .15, 5).toFixed(3); else mul('size', kw, .4, 8); }
    else { mul('sx', kw, .2, 6); mul('sy', kh, .2, 6); }
  }

  /* ---------- плитки ---------- */
  function startTile(e, t) {
    const x0 = e.clientX, y0 = e.clientY, id = t.dataset.id, src = findLink(id).g, lone = src.free;
    let ghost = null, r0, home, last = 0, free = null, snap;
    drag(e, ev => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
        r0 = t.getBoundingClientRect(); home = { p: t.parentNode, n: t.nextSibling }; snap = snapper(lone ? src.id : null);
        ghost = t.cloneNode(true); ghost.classList.add('ghost'); ghost.removeAttribute('href');
        ghost.style.setProperty('--fs', getComputedStyle(t).fontSize);
        Object.assign(ghost.style, { left: r0.left + 'px', top: r0.top + 'px', width: r0.width + 'px', height: r0.height + 'px' });
        $('#board').append(ghost); t.classList.add('hole'); document.body.classList.add('dragging');
        $('#frame').hidden = $('#insp').hidden = true;
      }
      const dx = ev.clientX - x0, dy = ev.clientY - y0, cx = r0.left + r0.width / 2 + dx, cy = r0.top + r0.height / 2 + dy;
      const grid = $$('.b-links .grid').find(g => {
        if (lone && g === home.p) return false;
        const q = [...g.children].filter(c => c !== t || g !== home.p).map(c => c.getBoundingClientRect()); if (!q.length) q.push(g.getBoundingClientRect());
        return cx > Math.min(...q.map(v => v.left)) - 24 && cx < Math.max(...q.map(v => v.right)) + 24 && cy > Math.min(...q.map(v => v.top)) - 24 && cy < Math.max(...q.map(v => v.bottom)) + 24;
      });
      if (!grid && on && !narrow()) {
        free = { l: r0.left + dx, t: r0.top + dy, w: r0.width, h: r0.height };
        if (!ev.altKey) snap(free); else guides([], []);
        ghost.style.transform = `translate(${free.l - r0.left}px,${free.t - r0.top}px)`;
        return;
      }
      free = null; guides([], []);
      ghost.style.transform = `translate(${dx}px,${dy}px) rotate(${clamp(ev.movementX * .5, -5, 5)}deg)`;
      if (!grid || performance.now() - last < 90) return;
      const over = $$('.tile', grid).find(o => { if (o === t) return false; const q = o.getBoundingClientRect(); return cx > q.left && cx < q.right && cy > q.top && cy < q.bottom; });
      let before;
      if (over) {
        if (over.classList.contains('plus')) before = over;
        else { const list = [...grid.children], i = list.indexOf(t), j = list.indexOf(over); before = t.parentNode === grid && i < j ? over.nextSibling : over; }
      } else if (t.parentNode !== grid) before = grid.querySelector('.plus');
      else return;
      if (before === t || before === t.nextSibling && t.parentNode === grid) return;
      last = performance.now();
      flip(() => grid.insertBefore(t, before || null));
    }, cancel => {
      if (!ghost) return;
      stopClick(); guides([], []); document.body.classList.remove('dragging');
      if (cancel || free) flip(() => home.p.insertBefore(t, home.n));
      if (free && !cancel) { ghost.remove(); t.classList.remove('hole'); pull(id, free); return; }
      const q = t.getBoundingClientRect(), g = ghost;
      g.animate([{ transform: g.style.transform }, { transform: `translate(${q.left - r0.left}px,${q.top - r0.top}px)` }], { duration: calm() ? 0 : 200, easing: 'cubic-bezier(.16,1,.3,1)' }).finished.finally(() => { g.remove(); t.classList.remove('hole'); });
      if (cancel) return sync();
      const pool = new Map(allLinks().map(l => [l.id, l]));
      const order = $$('.b-links').map(b => [b.dataset.id, $$('.tile[data-id]', b).map(x => x.dataset.id)]);
      if (JSON.stringify(order.map(o => o[1])) === JSON.stringify(order.map(o => block(o[0]).links.map(l => l.id)))) return sync();
      commit(() => { order.forEach(([b, ids]) => { block(b).links = ids.map(i => pool.get(i)); }); Board.fixGroups(); });
    });
  }
  /* плитка живёт отдельно: своё место и свой размер */
  function pull(id, g) {
    let to;
    commit(s => {
      const f = findLink(id);
      if (f.g.free) { to = f.g.id; anchor(f.g, g); return; }
      f.g.links.splice(f.i, 1);
      const [bw, bh] = Board.baseTile(), k = rem() * S.tiles.size * (f.g.ts || 1);
      f.l.span = f.l.rows = 1;
      const b = { id: uid(), type: 'links', free: true, title: '', align: 'left', w: .1, ts: f.g.ts || 1, tx: near1(g.w / (bw * k)), ty: near1(g.h / (bh * k)), links: [f.l] };
      anchor(b, g); s.blocks.push(b); to = b.id;
    });
    select(to);
  }
  /* уголок плитки: растягивает по клеткам сетки */
  function startSpan(e, t) {
    e.preventDefault(); e.stopPropagation();
    const f = findLink(t.dataset.id), r0 = t.getBoundingClientRect(), gap = S.tiles.gap * rem();
    const c0 = f.l.span || 1, w0 = f.l.rows || 1, cw = (r0.width - gap * (c0 - 1)) / c0, ch = (r0.height - gap * (w0 - 1)) / w0;
    const max = Math.max(1, Math.floor((t.parentNode.clientWidth + gap) / (cw + gap))); let c = c0, w = w0;
    document.body.classList.add('spanning');
    drag(e, ev => {
      const nc = clamp(Math.round((r0.width + ev.clientX - e.clientX + gap) / (cw + gap)), 1, max), nw = clamp(Math.round((r0.height + ev.clientY - e.clientY + gap) / (ch + gap)), 1, 4);
      if (nc === c && nw === w) return;
      c = nc; w = nw; flip(() => { t.style.gridColumn = 'span ' + c; t.style.gridRow = 'span ' + w; }); frame();
    }, cancel => {
      stopClick(); document.body.classList.remove('spanning');
      if (cancel || c === c0 && w === w0) { flip(() => { t.style.gridColumn = 'span ' + c0; t.style.gridRow = 'span ' + w0; }); return; }
      commit(() => { const q = findLink(f.l.id).l; q.span = c; q.rows = w; });
    });
  }

  /* ---------- панелька у выбранного блока ---------- */
  let inspFor = '';
  function inspect(movingOnly) {
    const box = $('#insp'), b = on && sel && block(sel), el = b && Board.el(sel);
    box.hidden = !el; if (!el) { inspFor = ''; return; }
    if (!movingOnly) {
      const sig = JSON.stringify([b.id, b.align, b.front, b.flip, b.blend, b.free, groups().length, b.links?.length]);
      if (sig !== inspFor) { inspFor = sig; box.replaceChildren(...tools(b)); }
    }
    const r = $('#frame').getBoundingClientRect(), q = box.getBoundingClientRect(), up = b.type === 'pic' || b.type === 'links' && !b.free ? 52 : 20, low = b.type === 'pic' ? 16 : 22;
    let y = r.top - q.height - up; if (y < 74) y = r.bottom + low; if (y + q.height > innerHeight - 10) y = clamp(r.top + 14, 74, innerHeight - q.height - 10);
    box.style.left = clamp(r.left + r.width / 2 - q.width / 2, 10, innerWidth - q.width - 10) + 'px'; box.style.top = y + 'px';
  }
  const tb = (ic, label, run, act) => h('button', { class: 'tb' + (act ? ' on' : ''), title: label, 'aria-label': label, 'aria-pressed': act === undefined ? null : String(!!act), on: { click: run } }, icon(ic, 17));
  function tools(b) {
    const set = f => () => commit(() => f(block(b.id)));
    const plain = b.type === 'pic' ? null : tb('rotate', 'обычный размер', () => {
      commit(s => { const q = block(b.id); for (const k of ['sx', 'sy', 'size', 'ts', 'tx', 'ty']) delete q[k]; if (b.type === 'clock') s.clock.size = 1; if (b.type === 'search') { q.w = 34; q.h = 3.6; } }); Settings.refresh();
    });
    if (b.type === 'links' && b.free) {
      const l = b.links[0];
      return [tb('pencil', 'изменить ссылку', () => LinkDialog.open({ id: l.id })), plain,
        tb('grid', 'вернуть в группу', () => { const to = groups().find(g => !g.free); if (to) { flip(() => commit(() => { const f = findLink(l.id); f.g.links = []; block(to.id).links.push(f.l); Board.fixGroups(); })); } }),
        tb('trash', 'удалить', () => Board.removeLink(l.id))];
    }
    if (b.type === 'links') {
      const al = [['left', 'left3', 'плитки слева'], ['center', 'mid3', 'плитки по центру'], ['right', 'right3', 'плитки справа'], ['fill', 'wide', 'плитки на всю ширину']];
      return [...al.map(([k, ic, n]) => tb(ic, n, () => flip(set(x => { x.align = k; })), (b.align || 'left') === k)), h('i'),
        tb('plus', 'добавить ссылку', () => LinkDialog.open({ group: b.id })), plain, groups().filter(g => !g.free).length > 1 && tb('trash', 'удалить группу', () => remove(b.id))].filter(Boolean);
    }
    if (b.type === 'ctl') return [plain];
    if (b.type !== 'pic') {
      const hide = { clock: ['часы', s => { s.clock.on = false; }], date: ['дату', s => { s.clock.date = false; }], search: ['поиск', s => { s.search.on = false; }] }[b.type];
      return [tb('sliders', 'настроить', () => Settings.open('screen')), plain, tb('trash', 'скрыть', () => { commit(hide[1]); Settings.refresh(); undoToast(`скрыл ${hide[0]}`); })];
    }
    const range = (label, key, min) => h('label', { class: 'tb-range' }, h('span', {}, label), h('input', { type: 'range', min, max: 1, step: .01, value: String(b[key]), on: { input: e => commit(() => { block(b.id)[key] = +e.target.value; }, key + b.id) } }));
    const blends = [['normal', 'обычно'], ['screen', 'свет'], ['multiply', 'тень'], ['overlay', 'смесь']];
    return [
      range('видимость', 'op', .05), range('скругление', 'round', 0), h('i'),
      h('button', { class: 'tb txt', title: 'как картинка ложится на фон', on: { click: e => { const r = e.currentTarget.getBoundingClientRect(); menu(r.left, r.bottom + 6, blends.map(([k, n]) => ({ label: n, on: (b.blend || 'normal') === k, run: set(x => { x.blend = k; }) }))); } } }, blends.find(x => x[0] === (b.blend || 'normal'))[1]),
      tb('flip', 'отразить', set(x => { x.flip = !x.flip; }), !!b.flip), tb(b.front ? 'down' : 'up', b.front ? 'убрать за плитки' : 'вынести поверх плиток', set(x => { x.front = !x.front; })),
      tb('copy', 'дублировать', () => { const c = { ...structuredClone(block(b.id)), id: uid() }; c.x += 1.5; c.y += 1.5; commit(s => { s.blocks.push(c); }); select(c.id); }),
      tb('trash', 'удалить', () => remove(b.id))
    ];
  }
  function remove(id) {
    const b = block(id); if (!b) return;
    select(null); commit(s => { s.blocks = s.blocks.filter(x => x.id !== id); }); Settings.refresh();
    undoToast(b.type === 'pic' ? 'картинку убрал' : 'группу убрал');
  }

  /* все места и размеры как вначале; ссылки и картинки остаются */
  function resetPlaces() {
    flip(() => commit(s => {
      const base = DEFAULTS().blocks, main = groups().find(g => !g.free) || null;
      for (const d of base) {
        const b = d.type === 'links' ? main : s.blocks.find(x => x.type === d.type); if (!b) continue;
        for (const k of ['sx', 'sy', 'size', 'ts', 'tx', 'ty', 'h']) delete b[k];
        const { ax, ay, x, y, w } = d; Object.assign(b, { ax, ay, x, y }, w ? { w } : {}); if (d.type === 'links') b.align = 'left';
      }
      if (main) for (const g of groups().filter(g => g.free)) { main.links.push(...g.links); g.links = []; }
      Board.fixGroups(); s.clock.size = 1; s.clock.layout = 'line';
    }));
    select(null); Settings.refresh(); undoToast('места и размеры как вначале');
  }

  /* ---------- события ---------- */
  function wire() {
    const board = $('#board');
    board.addEventListener('dragstart', e => e.preventDefault());
    board.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const t = e.target.closest('.tile[data-id]');
      if (t) {
        if (on) select(t.closest('.block').dataset.id);
        if (on && e.target.closest('.t-size')) return startSpan(e, t);
        if (e.pointerType !== 'touch' || on) startTile(e, t);
        return;
      }
      if (!on) return;
      const el = e.target.closest('.block');
      if (!el) return select(null);
      if (e.target.closest('.g-title,.plus') || narrow() && block(el.dataset.id).type !== 'pic') return select(el.dataset.id);
      startMove(e, el.dataset.id);
    });
    board.addEventListener('click', e => {
      const p = e.target.closest('.plus'); if (p) return LinkDialog.open({ group: p.dataset.plus });
      const t = e.target.closest('.tile[data-id]'); if (t && on) { e.preventDefault(); if (e.target.closest('.t-size')) return; LinkDialog.open({ id: t.dataset.id }); }
    });
    addEventListener('contextmenu', e => {
      if (e.target.closest('input,textarea,#panel,#dlg,.menu')) return;
      const t = e.target.closest('.tile[data-id]'); e.preventDefault();
      if (t) return Board.linkMenu(t.dataset.id, e.clientX, e.clientY);
      const at = { x: e.clientX, y: e.clientY };
      menu(e.clientX, e.clientY, [
        { icon: on ? 'check' : 'move', label: on ? 'закончить' : 'редактор экрана', run: () => toggle() }, { icon: 'sliders', label: 'настройки', run: () => Settings.open() }, '-',
        { icon: 'plus', label: 'добавить ссылку', run: () => LinkDialog.open({}) },
        { icon: 'image', label: 'картинку сюда', run: async () => { for (const f of await pickFiles('image/*,video/*')) Board.addPic(f, at); } },
        { icon: 'upload', label: 'сменить фон', run: async () => { const [f] = await pickFiles('image/*,video/*'); if (f) Scene.add(f); } },
        { icon: 'grid', label: 'новая группа ссылок', run: Board.addGroup }
      ]);
    });
    $$('#frame .hnd').forEach(n => n.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button === 0) startHandle(e, n.dataset.h); }));
    $('#bar').addEventListener('click', async e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'link') LinkDialog.open({});
      if (a === 'pic') for (const f of await pickFiles('image/*,video/*', true)) await Board.addPic(f);
      if (a === 'group') Board.addGroup();
      if (a === 'reset') resetPlaces();
      if (a === 'undo') flip(undo);
      if (a === 'done') toggle(false);
    });
    addEventListener('resize', () => { Board.scale(); Board.draw(); });
  }

  function key(e) {
    if (!on || !sel) return false;
    const b = block(sel); if (!b) return false;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { const k = (e.shiftKey ? 10 : 1) / rem(); commit(() => { const q = block(sel); q.x = +(q.x + d[0] * k).toFixed(3); q.y = +(q.y + d[1] * k).toFixed(3); }, 'nudge' + sel); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (b.type === 'pic' || b.type === 'links' && !b.free && groups().filter(g => !g.free).length > 1) { remove(sel); return true; }
      if (b.free) { Board.removeLink(b.links[0].id); return true; }
    }
    return false;
  }

  return { toggle, select, sync, remove, wire, key, get on() { return on; } };
})();
