'use strict';

/* настройки: выезжают справа, всё видно сразу на экране */
const FONTS = {
  din: ['din', "'Bahnschrift','DIN Alternate','Roboto Condensed',sans-serif", '100%'],
  slim: ['узкий', "'Bahnschrift','DIN Condensed','Roboto Condensed',sans-serif", '75%'],
  soft: ['мягкий', "'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif", '100%'],
  serif: ['книжный', "'Sitka Display','Sitka','Georgia',serif", '100%'],
  mono: ['машинный', "'Cascadia Mono','Consolas',monospace", '100%']
};

const Settings = (() => {
  const TABS = [['bg', 'фон'], ['colors', 'цвета'], ['tiles', 'плитки'], ['screen', 'экран'], ['pics', 'картинки'], ['copy', 'копия']];
  let tab = 'bg', opened = false;
  const pct = v => Math.round(v * 100) + '%';

  /* детали */
  const sec = (title, ...kids) => h('section', { class: 'sec' }, title && h('h3', {}, title), ...kids);
  const row = (label, ...kids) => h('div', { class: 'row' }, h('span', { class: 'lab' }, label), ...kids);
  function range(label, get, set, min, max, step, fmt = pct, wrap = f => f()) {
    const v = get(), out = h('output', {}, fmt(v));
    const i = h('input', { type: 'range', min, max, step, value: String(v), 'aria-label': label });
    const paint = () => i.style.setProperty('--f', (i.value - min) / (max - min) * 100 + '%');
    i.addEventListener('input', () => { const x = +i.value; out.textContent = fmt(x); paint(); wrap(() => commit(() => set(x), 'r:' + label)); });
    paint();
    return h('label', { class: 'row rng' }, h('span', { class: 'lab' }, label), out, i);
  }
  const toggle = (label, get, set) => h('label', { class: 'row tgl' }, h('span', { class: 'lab' }, label), h('input', { type: 'checkbox', role: 'switch', checked: !!get(), on: { change: e => { commit(() => set(e.target.checked)); refresh(); } } }), h('i', { class: 'sw' }));
  const seg = (label, items, get, set, wrap = f => f()) => h('div', { class: 'row col' }, label && h('span', { class: 'lab' }, label), h('div', { class: 'seg', role: 'group', 'aria-label': label || null }, items.map(([k, n]) => h('button', { 'aria-pressed': String(k === get()), on: { click: () => { wrap(() => commit(() => set(k))); refresh(); } } }, n))));
  const btn = (label, ic, run, cls = '') => h('button', { class: 'btn ' + cls, on: { click: run } }, ic && icon(ic, 17), label);
  function color(label, k) {
    const c = S.theme[k];
    const hex = h('input', { class: 'hex', type: 'text', value: c, maxlength: '7', spellcheck: 'false', 'aria-label': label + ', код цвета' });
    const sw = h('input', { type: 'color', value: c, 'aria-label': label });
    const set = v => { hex.value = sw.value = v; sw.parentNode.style.setProperty('--c', v); commit(s => { s.theme[k] = v; s.theme.preset = 'own'; }, 'c:' + k); };
    sw.addEventListener('input', () => set(sw.value));
    hex.addEventListener('input', () => { const v = parseHex(hex.value); if (v && hex.value.trim().replace('#', '').length === 6) { sw.value = v; sw.parentNode.style.setProperty('--c', v); commit(s => { s.theme[k] = v; s.theme.preset = 'own'; }, 'c:' + k); } });
    hex.addEventListener('blur', () => { hex.value = S.theme[k]; });
    return h('div', { class: 'row clr' }, h('span', { class: 'lab' }, label), hex, h('span', { class: 'well', style: { '--c': c } }, sw));
  }

  const VIEWS = {
    bg() {
      const b = S.bg;
      const own = b.kind === 'media' || b.kind === 'url';
      const pick = async () => { const fs = await pickFiles('image/*,video/*', true); for (const f of fs) await Scene.add(f); };
      const link = h('input', { class: 'fld', type: 'text', placeholder: 'ссылка на фото или видео', value: b.kind === 'url' ? b.url : '', spellcheck: 'false', 'aria-label': 'ссылка на фото или видео' });
      const useLink = e => { e.preventDefault(); const p = parseLink(link.value); if (!p) return toast('это не похоже на ссылку'); commit(s => { Object.assign(s.bg, { kind: 'url', url: p.url }); }); refresh(); };
      return [
        sec('своё фото или видео',
          h('div', { class: 'thumbs' },
            h('button', { class: 'th add', on: { click: pick } }, icon('plus', 22), h('span', {}, 'выбрать файл')),
            S.media.map(m => h('div', { class: 'th-wrap' },
              h('button', { class: 'th', 'aria-pressed': String(b.kind === 'media' && b.media === m.id), 'aria-label': m.type === 'video' ? 'видео' : 'фото', style: { 'background-image': `url(${m.thumb})` }, on: { click: () => Scene.use(m.id) } }, m.type === 'video' && icon('play', 14)),
              h('button', { class: 'th-x', 'aria-label': 'удалить фон', on: { click: () => Scene.drop(m.id) } }, icon('x', 14))))),
          h('form', { class: 'inline', on: { submit: useLink } }, link, h('button', { class: 'btn', type: 'submit' }, 'поставить')),
          h('p', { class: 'note' }, 'файл можно просто бросить мышкой на экран, а ссылка нужна прямая: на .jpg, .png, .mp4 или .webm')),
        sec('живой фон', h('div', { class: 'thumbs' },
          Object.entries(Live.KINDS).map(([k, v]) => h('button', { class: 'th named', 'aria-pressed': String(b.kind === 'live' && b.live === k), style: { 'background-image': `url(${Live.thumb(k, S.theme.base, S.theme.light)})` }, on: { click: () => { commit(s => { s.bg.kind = 'live'; s.bg.live = k; }); refresh(); } } }, h('span', {}, v.name))),
          h('button', { class: 'th named', 'aria-pressed': String(b.kind === 'color'), style: { background: S.theme.base }, on: { click: () => { commit(s => { s.bg.kind = 'color'; }); refresh(); } } }, h('span', {}, 'чистый цвет')))),
        sec('вид',
          b.kind === 'live' && range('скорость движения', () => b.speed, v => { S.bg.speed = v; }, 0, 3, .05, v => v ? v.toFixed(1).replace('.', ',') + '×' : 'стоит'),
          range('затемнить', () => b.dim, v => { S.bg.dim = v; }, 0, .9, .01),
          range('приглушить под часами и плитками', () => b.edge, v => { S.bg.edge = v; }, 0, 1, .01),
          own && range('размыть', () => b.blur, v => { S.bg.blur = v; }, 0, 60, 1, v => v ? v + ' px' : 'нет'),
          own && range('насыщенность', () => b.sat, v => { S.bg.sat = v; }, 0, 2, .01),
          own && range('приблизить', () => b.zoom, v => { S.bg.zoom = v; }, 1, 3, .01),
          own && range('сдвиг по ширине', () => b.px, v => { S.bg.px = v; }, 0, 1, .01),
          own && range('сдвиг по высоте', () => b.py, v => { S.bg.py = v; }, 0, 1, .01))
      ];
    },
    colors() {
      return [
        sec('готовые темы', h('div', { class: 'themes' }, PRESETS.map(p => h('button', {
          class: 'theme', 'aria-pressed': String(S.theme.preset === p.id), style: { '--b': p.base, '--l': p.light, '--p': p.panel, '--t': p.text, '--a': p.accent },
          on: { click: () => { commit(s => { s.theme = { preset: p.id, ...Object.fromEntries(COLORS.map(k => [k, p[k]])) }; }); refresh(); } }
        }, h('i', { class: 'tp' }, h('b', {}), h('b', {})), h('span', {}, p.name))))),
        S.bg.kind === 'media' && sec(null, btn('подобрать цвета из моего фона', 'image', () => Scene.match(), 'wide')),
        sec('свои цвета', color('акцент', 'accent'), color('плитки и окна', 'panel'), color('текст на плитках', 'text'), color('часы и подписи', 'sky'), color('фон', 'base'), color('свет живого фона', 'light')),
        contrast(S.theme.panel, S.theme.text) < 4 && h('p', { class: 'note warn' }, 'текст почти сливается с плитками, возьми цвета подальше друг от друга')
      ];
    },
    tiles() {
      const t = S.tiles, l = S.look;
      return [
        sec('вид', seg('', [['door', 'карточки'], ['row', 'строки'], ['icon', 'значки']], () => t.style, v => { S.tiles.style = v; }),
          range('размер', () => t.size, v => { S.tiles.size = v; }, .6, 1.8, .01), range('расстояние', () => t.gap, v => { S.tiles.gap = v; }, 0, 2.5, .05, v => Math.round(v * 16) + ' px')),
        sec('форма', seg('', [['cut', 'срез'], ['square', 'прямые'], ['round', 'круглые']], () => l.shape, v => { S.look.shape = v; }),
          l.shape !== 'square' && range(l.shape === 'cut' ? 'глубина среза' : 'скругление', () => l.radius, v => { S.look.radius = v; }, 4, 40, 1, v => v + ' px')),
        sec('материал', range('плотность', () => l.alpha, v => { S.look.alpha = v; }, 0, 1, .01), range('матовое стекло', () => l.blur, v => { S.look.blur = v; }, 0, 50, 1, v => v ? v + ' px' : 'нет'), range('рамка', () => l.line, v => { S.look.line = v; }, 0, .7, .01)),
        sec('что показывать', toggle('названия', () => t.labels, v => { S.tiles.labels = v; }), toggle('цифры: клавиши 1–9 открывают ссылки', () => t.keys, v => { S.tiles.keys = v; }), toggle('чёрно-белые значки', () => t.mono, v => { S.tiles.mono = v; }), toggle('плитка с плюсиком', () => t.plus, v => { S.tiles.plus = v; }), toggle('открывать в новой вкладке', () => t.newTab, v => { S.tiles.newTab = v; }))
      ];
    },
    screen() {
      const c = S.clock;
      return [
        sec('часы', toggle('показывать часы', () => c.on, v => { S.clock.on = v; }), toggle('показывать дату', () => c.date, v => { S.clock.date = v; }),
          c.on && seg('', [['line', 'в строку'], ['stack', 'в два этажа']], () => c.layout, v => { S.clock.layout = v; }, Board.keepBelow),
          c.on && range('размер', () => c.size, v => { S.clock.size = v; }, .3, 2.6, .01, pct, Board.keepBelow), c.on && range('толщина', () => c.weight, v => { S.clock.weight = v; }, 300, 700, 10, v => String(v)),
          c.on && toggle('секунды', () => c.sec, v => { S.clock.sec = v; }), c.on && toggle('12 часов вместо 24', () => c.h12, v => { S.clock.h12 = v; })),
        sec('поиск', toggle('показывать поиск', () => S.search.on, v => { S.search.on = v; }),
          S.search.on && h('div', { class: 'chips' }, Object.entries(Board.ENGINES).map(([k, [n]]) => h('button', { class: 'chip', 'aria-pressed': String(S.search.engine === k), on: { click: () => { commit(s => { s.search.engine = k; }); refresh(); } } }, n)))),
        sec('шрифт', h('div', { class: 'fonts' }, Object.entries(FONTS).map(([k, [n, f, w]]) => h('button', { class: 'font', 'aria-pressed': String(S.look.font === k), style: { 'font-family': f, 'font-stretch': w }, on: { click: () => { commit(s => { s.look.font = k; }); refresh(); } } }, h('b', {}, '21:47'), h('span', {}, n))),
          h('button', { class: 'font', 'aria-pressed': String(S.look.font === 'own'), style: S.look.fontId ? { 'font-family': 'StartOwn' } : {}, on: { click: ownFont } }, S.look.fontId ? h('b', {}, '21:47') : icon('plus', 22), h('span', {}, S.look.fontName || 'свой файл')))),
        sec('прочее', toggle('появление при открытии', () => S.look.intro, v => { S.look.intro = v; }))
      ];
    },
    pics() {
      const pics = S.blocks.filter(b => b.type === 'pic');
      return [
        sec('картинки поверх',
          h('div', { class: 'thumbs' }, h('button', { class: 'th add', on: { click: async () => { for (const f of await pickFiles('image/*,video/*', true)) await Board.addPic(f); } } }, icon('plus', 22), h('span', {}, 'добавить')),
            pics.map(p => { const b = h('button', { class: 'th', 'aria-label': 'выбрать картинку', on: { click: () => { Editor.toggle(true); Editor.select(p.id); } } }); DB.url(p.file).then(u => { if (!u) return; b.append(p.video ? h('video', { src: u + '#t=0.1', muted: true }) : h('img', { src: u, alt: '' })); });
              return h('div', { class: 'th-wrap' }, b, h('button', { class: 'th-x', 'aria-label': 'удалить картинку', on: { click: () => Editor.remove(p.id) } }, icon('x', 14))); })),
          h('p', { class: 'note' }, 'png с прозрачностью, gif, фото или видео. двигай мышкой, тяни за края и углы, крути за кружок сверху')),
        sec(null, btn(Editor.on ? 'закончить' : 'открыть редактор экрана', Editor.on ? 'check' : 'move', () => Editor.toggle(), 'wide'))
      ];
    },
    copy() {
      const size = h('p', { class: 'note' }, 'всё хранится в этом браузере на твоём компе');
      navigator.storage?.estimate?.().then(e => { size.textContent = `всё хранится в этом браузере на твоём компе, занято ${(e.usage / 1048576).toFixed(e.usage > 1e7 ? 0 : 1).replace('.', ',')} мб`; }).catch(() => {});
      return [
        sec('копия', size, btn('скачать копию', 'download', () => exportAll().catch(() => toast('копия не собралась')), 'wide'),
          btn('загрузить копию', 'upload', async () => { const [f] = await pickFiles('.start'); if (!f) return; try { await importAll(f); refresh(); undoToast('копию загрузил', 'вернуть как было'); } catch (e) { toast(e.message || 'файл не читается'); } }, 'wide'),
          h('p', { class: 'note' }, 'в копии ссылки, цвета, фоны и картинки целиком: пригодится, если сменишь браузер или почистишь его данные')),
        sec('сброс', btn('вернуть всё как было вначале', 'undo', () => { commit(() => { S = DEFAULTS(); }); refresh(); undoToast('всё сбросил'); }, 'wide danger')),
        sec('клавиши', h('dl', { class: 'keys' }, ...[['1–9', 'открыть ссылку'], ['+', 'добавить ссылку'], ['/', 'поиск'], ['ctrl v', 'вставить ссылку или картинку'], ['ctrl z', 'отменить'], ['esc', 'закрыть'], ['alt', 'в редакторе: двигать без прилипания'], ['shift', 'в редакторе: тянуть без пропорций']].flatMap(([k, t]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, t)])))
      ];
    }
  };

  async function ownFont() {
    if (S.look.fontId && S.look.font !== 'own') { commit(s => { s.look.font = 'own'; }); return refresh(); }
    const [f] = await pickFiles('.ttf,.otf,.woff,.woff2'); if (!f) return;
    try { await new FontFace('Probe', await f.arrayBuffer()).load(); } catch { return toast('этот файл не похож на шрифт'); }
    const id = uid(); await DB.put(id, f, f.name);
    commit(s => { Object.assign(s.look, { font: 'own', fontId: id, fontName: f.name.replace(/\.\w+$/, '').slice(0, 22) }); });
    refresh();
  }

  function fillTab(anim) {
    const body = $('#p-body'), foc = $$('button,input', body).indexOf(document.activeElement), y = body.scrollTop;
    const kids = VIEWS[tab]().filter(Boolean);
    body.replaceChildren(...kids);
    body.classList.toggle('in', !!anim);
    if (anim) { $$('.sec', body).forEach((s, i) => s.style.setProperty('--i', i)); body.scrollTop = 0; }
    else { body.scrollTop = y; if (foc >= 0) $$('button,input', body)[foc]?.focus({ preventScroll: true }); }
    $$('#p-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  }
  function refresh() { if (opened) fillTab(false); }
  function open(t) {
    if (t) tab = t;
    const was = opened; opened = true;
    $('#panel').inert = false; document.body.classList.add('paneled'); $('#b-set')?.setAttribute('aria-expanded', 'true'); Editor.sync();
    fillTab(true);
    if (!was) $(`#p-tabs [data-tab=${tab}]`).focus({ preventScroll: true });
  }
  function close() {
    if (!opened) return;
    opened = false; $('#panel').inert = true; document.body.classList.remove('paneled'); $('#b-set')?.setAttribute('aria-expanded', 'false'); Editor.sync();
  }
  function wire() {
    $('#p-tabs').append(...TABS.map(([k, n]) => h('button', { role: 'tab', data: { tab: k }, on: { click: () => { tab = k; fillTab(true); } } }, n)));
    $('#p-tabs').addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
      const i = (TABS.findIndex(t => t[0] === tab) + d + TABS.length) % TABS.length; tab = TABS[i][0]; fillTab(true); $(`#p-tabs [data-tab=${tab}]`).focus();
    });
    $('#p-x').addEventListener('click', () => { close(); $('#b-set')?.focus({ preventScroll: true }); });
  }
  return { open, close, refresh, wire, get opened() { return opened; } };
})();
