'use strict';

/* окно ссылки: вставил адрес — справа сразу живая плитка */
const LinkDialog = (() => {
  const QUICK = ['youtube.com', 'twitch.tv', 'discord.com/app', 'web.telegram.org', 'vk.com', 'tiktok.com', 'instagram.com', 'x.com', 'reddit.com', 'chatgpt.com', 'claude.ai', 'mail.google.com', 'drive.google.com', 'open.spotify.com', 'store.steampowered.com', 'create.roblox.com', 'github.com', 'pinterest.com'];
  const PLATES = [null, '#f5f5f2', '#1b1b1e', '#8f1021', '#5b2a86', '#1f3a8a', '#0f4d3a', '#c8ff2e'];
  let dlg, d, id, group, named, timer;

  function preview() {
    const box = $('.d-prev', dlg);
    const p = d.url ? parseLink(d.url) : null;
    const l = { ...d, url: p?.url || 'https://site.ru/', name: d.name || (p ? nameFor(p.url) : 'название') };
    if (!p && d.icon.k === 'auto') l.icon = { k: 'letter' };
    const t = Board.tile(l, 10); t.removeAttribute('href'); t.classList.toggle('empty', !p); t.tabIndex = -1;
    t.style.removeProperty('grid-column'); t.style.removeProperty('grid-row');
    if (!p) $('.t-host', t).textContent = 'адрес появится тут';
    box.replaceChildren(t);
  }
  function err(text) { const e = $('.d-err', dlg); e.textContent = text || ''; $('.d-url', dlg).setAttribute('aria-invalid', text ? 'true' : 'false'); }

  function submit(e) {
    e?.preventDefault();
    const p = parseLink(d.url);
    if (!p) { err(d.url.trim() ? 'это не похоже на ссылку, нужен адрес вроде twitch.tv' : 'вставь ссылку, например youtube.com'); $('.d-url', dlg).focus(); return; }
    const l = { id: id || uid(), url: p.url, name: d.name.trim() || nameFor(p.url), icon: d.icon, span: d.span, rows: d.rows, ...(d.color ? { color: d.color } : {}) };
    dlg.close();
    Board.flip(() => commit(() => {
      if (id) { const f = findLink(id); f.g.links[f.i] = l; }
      else { (block(group) || groups()[0]).links.push(l); Board.fixGroups(); }
    }));
  }

  const seg = (items, cur, pick) => h('div', { class: 'seg', role: 'group' }, items.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), on: { click: () => pick(k) } }, n)));

  function build() {
    const alone = id && findLink(id).g.free;
    const iconRow = h('div', { class: 'd-row' });
    const drawIcon = () => {
      const own = d.icon.k === 'own';
      iconRow.replaceChildren(h('span', { class: 'lab' }, 'значок'),
        seg([['auto', 'с сайта'], ['letter', 'буква'], ['own', 'своя картинка']], d.icon.k, async k => {
          if (k === 'own') {
            const [f] = await pickFiles('image/*'); if (!f) return;
            try { const x = await Icons.own(f, true); if (x) d.icon = { k: 'own', id: x, cover: true }; } catch { err('картинка не открылась, попробуй png или jpg'); }
          } else d.icon = { k };
          drawIcon(); preview();
        }),
        own && h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!d.icon.cover, on: { change: e => { d.icon = { ...d.icon, cover: e.target.checked }; preview(); } } }), h('span', {}, 'на всю плитку')) || '');
    };
    const colorRow = h('div', { class: 'd-row' });
    const drawColor = () => colorRow.replaceChildren(h('span', { class: 'lab' }, 'цвет плитки'), h('div', { class: 'dots' },
      PLATES.map(c => h('button', { type: 'button', class: 'dot' + (c ? '' : ' none'), 'aria-label': c || 'как у всех', title: c || 'как у всех', 'aria-pressed': String((d.color || null) === c), style: c ? { background: c } : {}, on: { click: () => { d.color = c; drawColor(); preview(); } } })),
      h('label', { class: 'dot pick', title: 'свой цвет', 'aria-label': 'свой цвет', style: d.color && !PLATES.includes(d.color) ? { background: d.color } : {} }, h('input', { type: 'color', value: d.color || '#3a3a40', on: { input: e => { d.color = e.target.value; e.target.parentNode.style.background = d.color; preview(); } } }), icon('pencil', 13))));
    const sizeRow = h('div', { class: 'd-row' });
    const drawSize = () => sizeRow.replaceChildren(h('span', { class: 'lab' }, 'размер'), seg([['1x1', 'обычный'], ['2x1', 'широкий'], ['2x2', 'большой']], d.span + 'x' + d.rows, k => { [d.span, d.rows] = k.split('x').map(Number); drawSize(); }));

    const name = h('input', { class: 'fld', type: 'text', value: d.name, maxlength: '60', placeholder: 'само подставится', autocomplete: 'off', on: { input: e => { d.name = e.target.value; named = !!d.name; preview(); } } });
    const url = h('input', {
      class: 'fld big d-url', type: 'text', inputmode: 'url', value: d.url, placeholder: 'вставь ссылку', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'd-err',
      on: { input: e => {
        d.url = e.target.value; err('');
        const p = parseLink(d.url);
        if (!named) name.placeholder = p ? nameFor(p.url) : 'само подставится';
        clearTimeout(timer); timer = setTimeout(preview, 180);
      } }
    });
    const quick = !id && h('div', { class: 'quick' }, h('span', { class: 'lab' }, 'в один клик'), h('div', { class: 'chips' }, QUICK.map(q => {
      const p = parseLink(q), has = allLinks().some(l => hostOf(l.url) === p.host);
      return h('button', { type: 'button', class: 'chip', disabled: has, on: { click: e => {
        e.currentTarget.disabled = true;
        Board.flip(() => commit(() => { (block(group) || groups()[0]).links.push({ id: uid(), url: p.url, name: nameFor(p.url), icon: { k: 'auto' }, span: 1 }); }));
      } } }, nameFor(p.url));
    })));

    drawIcon(); drawColor(); drawSize();
    dlg.replaceChildren(h('form', { class: 'd-form', on: { submit } },
      h('div', { class: 'd-main' },
        h('header', { class: 'd-head' }, h('h2', {}, id ? 'изменить ссылку' : 'новая ссылка')),
        url, h('p', { class: 'd-err', id: 'd-err', role: 'alert' }),
        h('label', { class: 'd-row' }, h('span', { class: 'lab' }, 'название'), name),
        iconRow, colorRow, alone ? '' : sizeRow, quick || ''),
      h('div', { class: 'd-side' }, h('div', { class: 'd-prev', 'aria-hidden': 'true' }),
        h('div', { class: 'd-acts' },
          h('button', { class: 'btn main', type: 'submit' }, id ? 'сохранить' : 'добавить'),
          id ? h('button', { class: 'btn danger', type: 'button', on: { click: () => { dlg.close(); Board.removeLink(id); } } }, 'удалить') : h('button', { class: 'btn', type: 'button', on: { click: () => dlg.close() } }, 'закрыть'))),
      h('button', { class: 'd-x', type: 'button', 'aria-label': 'закрыть', on: { click: () => dlg.close() } }, icon('x', 20))));
    preview();
  }

  function open(o = {}) {
    dlg ||= $('#dlg');
    if (dlg.open) return;
    id = o.id || null; group = o.group || groups().find(g => !g.free)?.id;
    const l = id && findLink(id)?.l;
    d = l ? { url: l.url, name: l.name, icon: { ...l.icon }, color: l.color || null, span: l.span || 1, rows: l.rows || 1 } : { url: o.url || '', name: '', icon: { k: 'auto' }, color: null, span: 1, rows: 1 };
    named = !!l;
    build(); dlg.showModal();
    const f = $('.d-url', dlg); f.focus(); if (l) f.setSelectionRange(f.value.length, f.value.length);
  }
  function wire() {
    dlg = $('#dlg');
    let down = false;
    dlg.addEventListener('pointerdown', e => { down = e.target === dlg; });
    dlg.addEventListener('click', e => { if (e.target === dlg && down) dlg.close(); });
  }
  return { open, wire };
})();
