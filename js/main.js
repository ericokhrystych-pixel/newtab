'use strict';

let fontOn = null;
async function applyFont() {
  const l = S.look, root = document.documentElement.style;
  const f = FONTS[l.font] || FONTS.din;
  if (l.font === 'own' && l.fontId) {
    if (fontOn !== l.fontId) {
      fontOn = l.fontId;
      try {
        const rec = await DB.get(l.fontId); if (!rec) throw 0;
        const ff = await new FontFace('StartOwn', await rec.blob.arrayBuffer()).load();
        [...document.fonts].filter(x => x.family === 'StartOwn').forEach(x => document.fonts.delete(x));
        document.fonts.add(ff);
      } catch { fontOn = null; }
    }
    root.setProperty('--font', `'StartOwn',${FONTS.din[1]}`); root.setProperty('--wdth', '100%');
    return;
  }
  root.setProperty('--font', f[1]); root.setProperty('--wdth', f[2]);
}

function applyTheme() {
  const t = S.theme, l = S.look, r = document.documentElement, st = r.style;
  for (const k of COLORS) st.setProperty('--' + k, t[k]);
  st.setProperty('--on-accent', inkOn(t.accent));
  /* окна настроек остаются читаемыми при любых цветах */
  const uiText = contrast(t.panel, t.text) >= 4.5 ? t.text : inkOn(t.panel);
  st.setProperty('--ui-text', uiText);
  const uiAcc = contrast(t.panel, t.accent) >= 1.9 ? t.accent : uiText;
  st.setProperty('--ui-accent', uiAcc); st.setProperty('--ui-on', inkOn(uiAcc));
  st.setProperty('--alpha', l.alpha * 100 + '%'); st.setProperty('--glass', l.blur + 'px'); st.setProperty('--edge-line', l.line * 100 + '%');
  st.setProperty('--r', l.radius + 'px'); st.setProperty('--gap', S.tiles.gap + 'rem'); st.setProperty('--ts', S.tiles.size);
  const [bw, bh] = Board.baseTile(); st.setProperty('--bw', bw + 'rem'); st.setProperty('--bh', bh + 'rem');
  st.colorScheme = lum(t.panel) > .35 ? 'light' : 'dark';
  Object.assign(r.dataset, {
    shape: l.shape, tiles: S.tiles.style, labels: S.tiles.labels ? 'on' : 'off', mono: S.tiles.mono ? 'on' : 'off',
    plate: lum(t.panel) > .35 ? 'light' : 'dark', acc: lum(t.accent) > .35 ? 'light' : 'dark', glass: l.blur ? 'on' : 'off'
  });
  applyFont();
}

function apply() { applyTheme(); Scene.apply(); Board.draw(); }

/* бросить файл или ссылку на экран */
function wireDrop() {
  const box = $('#drop'); let depth = 0;
  const kind = e => { const t = [...(e.dataTransfer?.types || [])]; return t.includes('Files') ? 'files' : t.includes('text/uri-list') || t.includes('text/plain') ? 'link' : null; };
  const hide = () => { depth = 0; box.classList.remove('on'); $$('.dz', box).forEach(z => z.classList.remove('over')); };
  addEventListener('dragenter', e => { const k = kind(e); if (!k || $('#dlg').open) return; e.preventDefault(); depth++; box.dataset.kind = k; box.classList.add('on'); });
  addEventListener('dragover', e => { if (!kind(e)) return; e.preventDefault(); const z = e.target.closest?.('.dz'); $$('.dz', box).forEach(x => x.classList.toggle('over', x === z)); });
  addEventListener('dragleave', () => { if (--depth <= 0) hide(); });
  addEventListener('drop', async e => {
    const k = kind(e); if (!k) return; e.preventDefault();
    const zone = e.target.closest?.('.dz')?.dataset.zone, at = { x: e.clientX, y: e.clientY };
    const files = [...e.dataTransfer.files].filter(f => isImage(f) || isVideo(f)), other = e.dataTransfer.files.length;
    const text = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')).split('\n').find(x => x && x[0] !== '#');
    hide();
    if (files.length) { for (const f of files) zone === 'pic' ? await Board.addPic(f, at) : await Scene.add(f); return; }
    if (other) return toast('подходят только фото и видео');
    quickAdd(text);
  });
}
function quickAdd(text) {
  const p = parseLink(text); if (!p) return toast('тут не ссылка, добавлять нечего');
  Board.flip(() => commit(() => groups().find(g => !g.free).links.push({ id: uid(), url: p.url, name: nameFor(p.url), icon: { k: 'auto' }, span: 1 })));
  undoToast(`добавил «${nameFor(p.url)}»`, 'отменить');
}

function wireKeys() {
  addEventListener('keydown', e => {
    const typing = e.target.closest?.('input:not([type=range]):not([type=checkbox]):not([type=color]),textarea');
    if (e.key === 'Escape') {
      if ($('#dlg').open || typing) return;
      if (Settings.opened) return Settings.close();
      if (Editor.on) return Editor.toggle(false);
      return;
    }
    if (typing || $('#dlg').open) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); return Board.flip(undo); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches?.('input[type=range]')) return;
    if (Editor.key(e)) return e.preventDefault();
    if (e.key === '+' || e.key === '=' && e.shiftKey) { e.preventDefault(); return LinkDialog.open({}); }
    if (Editor.on || Settings.opened) return;
    const d = e.code.match(/^(?:Digit|Numpad)(\d)$/);
    if (d && S.tiles.keys && !e.shiftKey && !e.repeat) {
      const i = (+d[1] + 9) % 10, l = allLinks()[i]; if (!l) return;
      e.preventDefault(); document.querySelector(`.tile[data-id="${l.id}"]`)?.classList.add('hit');
      return go(l.url, S.tiles.newTab);
    }
    const s = Board.el('search')?._form?._in; if (!s) return;
    if (e.key === '/' || e.code === 'Slash') { e.preventDefault(); return s.focus(); }
    /* просто начал печатать — буквы сразу летят в поиск */
    if (e.key.length === 1 && /[\p{L}]/u.test(e.key) && !e.target.closest?.('button,a')) s.focus();
  });
  addEventListener('paste', async e => {
    if (e.target.closest?.('input,textarea') || $('#dlg').open) return;
    const f = [...(e.clipboardData?.files || [])].filter(x => isImage(x) || isVideo(x));
    if (f.length) { e.preventDefault(); for (const x of f) await Board.addPic(x); return; }
    const t = e.clipboardData?.getData('text'); if (t) { e.preventDefault(); quickAdd(t); }
  });
}

/* открыто несколько вкладок: держим одно и то же везде */
function wireSync() {
  const pull = () => {
    try { const r = JSON.parse(localStorage.getItem(KEY)); if (r && r.rev > S.rev) { loadState(); undoStack.length = 0; apply(); Settings.refresh(); } } catch { /* ждём следующего раза */ }
  };
  addEventListener('storage', e => { if (e.key === KEY) pull(); });
  document.addEventListener('visibilitychange', () => document.hidden || pull());
  addEventListener('pageshow', e => { $$('.tile.hit').forEach(t => t.classList.remove('hit')); if (e.persisted) pull(); });
}

$('#p-x').append(icon('x', 20));
for (const [a, i] of [['link', 'plus'], ['pic', 'image'], ['group', 'grid'], ['reset', 'rotate'], ['undo', 'undo'], ['done', 'check']]) $(`#bar [data-a=${a}]`).prepend(icon(i, 16));

Board.scale();
Settings.wire(); LinkDialog.wire(); Editor.wire(); wireDrop(); wireKeys(); wireSync();
apply();
(window.requestIdleCallback || setTimeout)(() => setTimeout(() => sweep().catch(() => {}), 4000));
/* по https вкладка открывается из памяти браузера, с диска это не нужно */
if (location.protocol !== 'file:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
