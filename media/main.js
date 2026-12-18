// @ts-check
(function () {
  const vscode = acquireVsCodeApi();
  const $ = (s) => document.querySelector(s);

  const DEFAULT_TIERS = [
    { id: 'S', label: 'Hazlo ya', color: '#ff4d6d' },
    { id: 'A', label: 'Alto valor', color: '#ff9f1c' },
    { id: 'B', label: 'Vale la pena', color: '#ffd23f' },
    { id: 'C', label: 'Si sobra tiempo', color: '#3ddc97' },
    { id: 'D', label: 'Congelado', color: '#4ea8ff' }
  ];
  // Paleta de rareza para el tema "botín" (solo si el JSON no define colores propios).
  const RARITY = [
    { color: '#ff8a00', name: 'Legendario' },
    { color: '#b14cff', name: 'Épico' },
    { color: '#2d8cff', name: 'Raro' },
    { color: '#4fc22a', name: 'Poco común' },
    { color: '#d4d4d4', name: 'Común' }
  ];
  const STATUS = { todo: 'Pendiente', doing: 'En curso', done: 'Hecho', dropped: 'Descartado' };
  const QUAD = {
    quick: { label: 'Victoria rápida', hint: 'Impacto 4–5 con esfuerzo 1–2' },
    big: { label: 'Apuesta grande', hint: 'Impacto 4–5 con esfuerzo 3–5' },
    fill: { label: 'Relleno', hint: 'Impacto 1–3 con esfuerzo 1–2' },
    sink: { label: 'Pozo de tiempo', hint: 'Impacto 1–3 con esfuerzo 3–5' }
  };
  // El plano usa el rango [PAD, 100-PAD] para que ningún punto se corte en los bordes.
  const PAD = 13;
  // Posición (%) del corte impacto 3|4 y esfuerzo 2|3 dentro del plano.
  const SPLIT = PAD + (1.5 / 4) * (100 - 2 * PAD);

  // edit: null (solo lectura) · { id } editando una mejora · { id: null, tier } creando una nueva
  const ui = { base: null, baseName: '', data: null, tiers: DEFAULT_TIERS, selected: null, edit: null, hideClosed: false, onlyWarn: false, tags: new Set() };

  /** @param {string} tag @param {Record<string,any>} [attrs] @param {any[]} [kids] */
  function h(tag, attrs = {}, kids = []) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const c of kids) if (c !== '' && c != null) el.append(c);
    return el;
  }

  // ---------- Datos derivados ----------
  const clamp = (v) => Math.max(0, Math.min(5, Number(v) || 0));
  const items = () => ui.data?.items || [];
  const find = (id) => items().find((i) => i.id === id);
  const tierOf = (id) => ui.tiers.find((t) => t.id === id);
  const colorOf = (id) => tierOf(id)?.color || '#8a8a8a';
  const closed = (it) => it.status === 'done' || it.status === 'dropped';
  const shortNum = (id) => { const m = /(\d+)\s*$/.exec(id); return m ? m[1].padStart(2, '0') : ''; };

  function quadrant(it) {
    if (!it.impact || !it.effort) return null;
    const high = it.impact >= 4, cheap = it.effort <= 2;
    return high ? (cheap ? 'quick' : 'big') : (cheap ? 'fill' : 'sink');
  }

  /** Detecta tiers que contradicen la matriz impacto/esfuerzo. */
  function warning(it) {
    if (closed(it)) return null;
    const q = quadrant(it), rank = ui.tiers.findIndex((t) => t.id === it.tier);
    if (!q || rank < 0) return null;
    if (q === 'sink' && rank <= 1) return 'Está en un tier alto pero cae en pozo de tiempo';
    if (q === 'quick' && rank >= ui.tiers.length - 2) return 'Es una victoria rápida metida en un tier bajo';
    return null;
  }

  // ---------- Comparación (TL-04) ----------
  const rank = (tierId) => ui.tiers.findIndex((t) => t.id === tierId);
  function diffOf(it) {
    if (!ui.base) return null;
    const prev = (ui.base.items || []).find((x) => x.id === it.id);
    if (!prev) return { kind: 'new' };
    const a = rank(prev.tier), b = rank(it.tier);
    const done = it.status === 'done' && prev.status !== 'done';
    if (a >= 0 && b >= 0 && b < a) return { kind: 'up', from: prev.tier, done };
    if (a >= 0 && b >= 0 && b > a) return { kind: 'down', from: prev.tier, done };
    return done ? { kind: 'done' } : null;
  }
  function diffBadge(it) {
    const d = diffOf(it);
    if (!d) return '';
    const done = d.done ? ' · ✔' : '';
    if (d.kind === 'new') return h('span', { class: 'badge df df-new', title: `No existía en ${ui.baseName}` }, ['★ Nueva']);
    if (d.kind === 'up') return h('span', { class: 'badge df df-up', title: `Antes en ${d.from}` }, [`▲ Antes ${d.from}${done}`]);
    if (d.kind === 'down') return h('span', { class: 'badge df df-down', title: `Antes en ${d.from}` }, [`▼ Antes ${d.from}${done}`]);
    return h('span', { class: 'badge df df-done', title: `Completada desde ${ui.baseName}` }, ['✔ Completada']);
  }
  function renderCompare() {
    const el = $('#compare');
    if (!ui.base) { el.replaceChildren(); el.hidden = true; return; }
    const ds = items().map(diffOf).filter(Boolean);
    const count = (k) => ds.filter((d) => d.kind === k).length;
    const doneN = ds.filter((d) => d.kind === 'done' || d.done).length;
    const ids = new Set(items().map((i) => i.id));
    const removed = (ui.base.items || []).filter((x) => !ids.has(x.id));
    const stat = (n, label, cls) => h('div', { class: `cs ${cls}${n ? '' : ' zero'}` }, [h('b', {}, [String(n)]), h('span', {}, [label])]);
    el.hidden = false;
    el.replaceChildren(
      h('div', { class: 'ch' }, [h('small', {}, ['COMPARANDO CON']), h('strong', {}, [ui.base.title || ui.baseName]), h('code', {}, [ui.baseName])]),
      h('div', { class: 'cstats' }, [
        stat(count('up'), 'subieron', 'up'), stat(count('down'), 'bajaron', 'down'),
        stat(count('new'), 'nuevas', 'new'), stat(doneN, 'completadas', 'done'), stat(removed.length, 'eliminadas', 'gone')
      ]),
      removed.length ? h('div', { class: 'gone-list' }, [h('small', {}, ['ELIMINADAS']),
        ...removed.map((x) => h('span', { class: 'tag' }, [`${x.id} · ${x.title}`]))]) : ''
    );
  }

  const blockers = (it) => (it.dependsOn || []).filter((d) => find(d)?.status !== 'done');
  const unlocks = (it) => items().filter((x) => (x.dependsOn || []).includes(it.id));

  function visible(it) {
    if (ui.hideClosed && closed(it)) return false;
    if (ui.onlyWarn && !warning(it)) return false;
    if (ui.tags.size && !(it.tags || []).some((t) => ui.tags.has(t))) return false;
    return true;
  }

  // ---------- Piezas ----------
  function stat(label, value, cls) {
    if (value == null) return '';
    const v = clamp(value), pips = [];
    for (let i = 1; i <= 5; i++) pips.push(h('i', { class: i <= v ? 'on' : '' }));
    return h('div', { class: `stat ${cls}` }, [h('span', { class: 'sl' }, [label]), h('span', { class: 'bar' }, pips), h('b', {}, [String(v)])]);
  }

  const stats = (it) => h('div', { class: 'stats' }, [
    stat('IMPACTO', it.impact, 'imp'), stat('ESFUERZO', it.effort, 'eff'), stat('RIESGO', it.risk, 'rsk')
  ]);

  function badges(it, withTags) {
    const q = quadrant(it), w = warning(it), bl = closed(it) ? [] : blockers(it);
    return h('div', { class: 'foot' }, [
      diffBadge(it),
      q ? h('span', { class: `badge q-${q}`, title: QUAD[q].hint }, [QUAD[q].label]) : '',
      w ? h('span', { class: 'badge warn', title: w }, ['⚠ Revisar tier']) : '',
      bl.length ? h('span', { class: 'badge block', title: `Bloqueada por ${bl.join(', ')}` }, [`Espera ${bl.join(', ')}`]) : '',
      ...(withTags ? (it.tags || []).map((t) => h('span', { class: 'tag' }, [`#${t}`])) : [])
    ]);
  }

  function card(it) {
    const st = it.status || 'todo';
    const el = h('article', {
      class: `card st-${st}` + (ui.selected === it.id ? ' sel' : ''),
      draggable: 'true', tabindex: '0', title: 'Clic: detalle · Doble clic: ir al JSON',
      style: { '--tier': colorOf(it.tier) },
      ondragstart: (e) => { e.dataTransfer.setData('text/plain', it.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); },
      ondragend: () => el.classList.remove('dragging'),
      onclick: () => select(it.id),
      ondblclick: () => reveal(it.id),
      onkeydown: (e) => { if (e.key === 'Enter') select(it.id); }
    }, [
      h('span', { class: 'wm', 'aria-hidden': 'true' }, [shortNum(it.id)]),
      h('div', { class: 'band' }, [h('code', { class: 'id' }, [it.id]), statusChip(it)]),
      h('h3', {}, [it.title]),
      it.description ? h('p', { class: 'desc' }, [it.description]) : '',
      stats(it),
      badges(it, true)
    ]);
    return el;
  }

  const CYCLE = { todo: 'doing', doing: 'done', done: 'todo', dropped: 'todo' };
  /** Chip de estado clicable: clic rota Pendiente → En curso → Hecho; Alt+clic descarta. */
  function statusChip(it) {
    const st = it.status || 'todo';
    return h('button', {
      class: `status s-${st}`, title: 'Clic: siguiente estado · Alt+clic: descartar',
      onclick: (e) => {
        e.stopPropagation();
        vscode.postMessage({ type: 'status', id: it.id, status: e.altKey ? 'dropped' : CYCLE[st] });
      },
      ondblclick: (e) => e.stopPropagation()
    }, [STATUS[st] || st]);
  }

  function btn(label, on, onclick, extra = '') {
    return h('button', { class: `btn ${extra}${on ? ' on' : ''}`, onclick }, [h('span', {}, [label])]);
  }

  // ---------- Secciones ----------
  function renderHead() {
    const all = items();
    const done = all.filter((i) => i.status === 'done').length;
    const order = { done: 0, doing: 1 };
    const segs = [...all].sort((a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2));

    $('#head').replaceChildren(
      h('div', { class: 'title' }, [
        h('h1', {}, [ui.data.title || 'Tierlist']),
        h('div', { class: 'sub' }, [[ui.data.app, ui.data.date, `${all.length} mejoras`].filter(Boolean).join('  ·  ')])
      ]),
      h('div', { class: 'summary' }, [
        h('div', { class: 'roster' }, ui.tiers.map((t) => {
          const n = all.filter((i) => i.tier === t.id).length;
          return h('div', { class: 'rk' + (n ? '' : ' zero'), style: { '--tier': t.color }, title: `${t.id} · ${t.label || ''}: ${n}` },
            [h('b', {}, [t.id]), h('span', {}, [String(n)])]);
        })),
        h('div', { class: 'done-meter' }, [
          h('small', {}, [`COMPLETADAS ${done}/${all.length}`]),
          h('div', { class: 'segs' }, segs.map((i) => h('i', { class: i.status === 'done' ? 'on' : i.status === 'doing' ? 'doing' : '' })))
        ])
      ])
    );
  }

  function renderFilters() {
    const tags = [...new Set(items().flatMap((i) => i.tags || []))].sort();
    const warns = items().filter(warning).length;
    $('#filters').replaceChildren(
      btn('Ocultar cerradas', ui.hideClosed, () => { ui.hideClosed = !ui.hideClosed; render(); }),
      warns ? btn(`⚠ ${warns} por revisar`, ui.onlyWarn, () => { ui.onlyWarn = !ui.onlyWarn; render(); }, 'warn') : '',
      tags.length ? h('span', { class: 'sep' }) : '',
      ...tags.map((t) => btn(`#${t}`, ui.tags.has(t), () => { ui.tags.has(t) ? ui.tags.delete(t) : ui.tags.add(t); render(); })),
      h('span', { class: 'tools' }, [
        ui.base
          ? btn('✕ Quitar comparación', false, () => vscode.postMessage({ type: 'clearBase' }))
          : btn('⇄ Comparar versión', false, () => vscode.postMessage({ type: 'pickBase' })),
        btn('▣ Exportar PNG', false, exportPng)
      ])
    );
  }

  function dropIndex(zone, x, y) {
    const cards = [...zone.querySelectorAll('.card:not(.dragging)')];
    const i = cards.findIndex((c) => {
      const r = c.getBoundingClientRect();
      return y < r.top || (y <= r.bottom && x < r.left + r.width / 2);
    });
    return i < 0 ? cards.length : i;
  }

  function row(t, list, droppable) {
    const shown = list.filter(visible);
    const zone = h('div', { class: 'zone' }, shown.map(card));
    if (!shown.length) zone.append(h('span', { class: 'empty' }, [list.length ? 'Todo filtrado' : 'Arrastra mejoras aquí']));
    if (droppable) {
      zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
      zone.addEventListener('dragleave', (e) => { if (!zone.contains(/** @type {Node} */ (e.relatedTarget))) zone.classList.remove('over'); });
      zone.addEventListener('drop', (e) => {
        e.preventDefault(); zone.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain');
        if (id) vscode.postMessage({ type: 'move', id, tier: t.id, index: dropIndex(zone, e.clientX, e.clientY) });
      });
    }
    return h('section', { class: 'row', style: { '--tier': t.color } }, [
      h('div', { class: 'label' }, [
        h('em', {}, [String(list.length)]), h('strong', {}, [t.id]), h('small', {}, [t.label || '']),
        droppable ? h('button', { class: 'add', title: `Nueva mejora en ${t.id}`, 'aria-label': `Nueva mejora en ${t.id}`, onclick: () => startNew(t.id) }, ['+']) : ''
      ]),
      zone
    ]);
  }

  function renderBoard() {
    const rows = ui.tiers.map((t) => row(t, items().filter((i) => i.tier === t.id), true));
    const orphans = items().filter((i) => !tierOf(i.tier));
    if (orphans.length) rows.push(row({ id: '?', label: 'Tier desconocido', color: '#8a8a8a' }, orphans, false));
    $('#board').replaceChildren(...rows);
  }

  const pos = (v, invert) => { const t = (clamp(v) - 1) / 4; return PAD + (invert ? 1 - t : t) * (100 - 2 * PAD); };

  function renderMatrix() {
    const pts = items().filter((i) => i.impact && i.effort && visible(i));
    const groups = new Map();
    for (const p of pts) {
      const k = `${p.impact}:${p.effort}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(p);
    }
    const chips = [];
    for (const g of groups.values()) g.forEach((p, i) => {
      const off = (i - (g.length - 1) / 2) * 24;
      chips.push(h('button', {
        class: 'pt' + (closed(p) ? ' closed' : '') + (ui.selected === p.id ? ' sel' : '') + (warning(p) ? ' warn' : ''),
        style: { '--tier': colorOf(p.tier), left: pos(p.effort) + '%', top: `calc(${pos(p.impact, true)}% + ${off}px)` },
        title: `${p.id} · ${p.title} (tier ${p.tier})`,
        onclick: () => select(p.id)
      }, [h('b', {}, [p.tier]), shortNum(p.id) || p.id]));
    });

    const ticks = (inv) => [1, 2, 3, 4, 5].map((n) => h('span', { class: 'tick', style: { [inv ? 'top' : 'left']: pos(n, inv) + '%' } }, [String(n)]));
    const missing = items().filter((i) => !(i.impact && i.effort)).length;

    $('#matrix').replaceChildren(
      h('div', { class: 'mhead' }, [h('h2', {}, ['Impacto × Esfuerzo']), h('p', {}, ['Arriba a la izquierda es lo que más rinde por hora invertida.'])]),
      h('div', { class: 'mwrap' }, [
        h('div', { class: 'yax' }, [h('span', { class: 'axt' }, ['IMPACTO']), ...ticks(true)]),
        h('div', { class: 'plot', style: { '--s': SPLIT + '%' } }, [
          ...Object.entries(QUAD).map(([k, q]) => h('div', { class: `qz qz-${k}`, title: q.hint }, [h('span', {}, [q.label])])),
          ...chips
        ]),
        h('div'),
        h('div', { class: 'xax' }, [...ticks(false), h('span', { class: 'axt' }, ['ESFUERZO'])])
      ]),
      missing ? h('p', { class: 'note' }, [`${missing} mejora(s) sin impacto/esfuerzo no aparecen en el plano.`]) : ''
    );
  }

  function depList(ids) {
    return h('div', { class: 'deps' }, ids.map((id) => {
      const x = find(id);
      if (!x) return h('div', { class: 'dep missing' }, [h('code', {}, [id]), h('span', { class: 'dn' }, ['No existe en la lista'])]);
      const st = x.status || 'todo';
      return h('button', { class: 'dep', style: { '--tier': colorOf(x.tier) }, onclick: () => select(x.id) }, [
        h('b', { class: 'dt' }, [x.tier]), h('code', {}, [x.id]), h('span', { class: 'dn' }, [x.title]),
        h('em', { class: `s-${st}` }, [STATUS[st] || st])
      ]);
    }));
  }

  const section = (title, body) => h('div', { class: 'sec' }, [h('h4', {}, [title]), body]);
  const textOr = (txt, fallback) => txt ? h('p', {}, [txt]) : h('p', { class: 'missing' }, [fallback]);

  function renderDrawer() {
    const creating = ui.edit && ui.edit.id === null;
    const it = creating ? { id: null, tier: ui.edit.tier, title: '' } : ui.selected ? find(ui.selected) : null;
    $('#drawer').classList.toggle('on', !!it);
    $('#scrim').classList.toggle('on', !!it);
    if (!it) return; // se conserva el contenido para la animación de salida

    const t = tierOf(it.tier) || { id: it.tier || '?', label: 'Tier desconocido', color: '#8a8a8a' };
    const d = $('#drawer');
    d.style.setProperty('--tier', t.color);

    const key = ui.edit ? `edit:${ui.edit.id ?? 'new'}` : '';
    // No reconstruir el formulario mientras se escribe (p. ej. si el JSON cambia por fuera).
    if (key && d.dataset.key === key) return;
    d.dataset.key = key;
    if (ui.edit) return renderForm(d, it, t);

    const st = it.status || 'todo', w = warning(it), un = unlocks(it);
    d.replaceChildren(
      h('header', { class: 'dh' }, [
        h('strong', { class: 'big' }, [t.id]),
        h('div', { class: 'dmeta' }, [
          h('small', { class: 'tl' }, [t.rarity ? `${t.rarity} · ${t.label || ''}` : (t.label || '')]),
          h('div', { class: 'band' }, [h('code', { class: 'id' }, [it.id]), statusChip(it)])
        ]),
        h('button', { class: 'close', title: 'Cerrar (Esc)', onclick: () => select(null) }, ['✕'])
      ]),
      h('div', { class: 'db' }, [
        h('h2', {}, [it.title]),
        badges(it, false),
        w ? h('p', { class: 'alert' }, [`⚠ ${w}. Confirma que el tier sea el correcto o ajusta impacto/esfuerzo.`]) : '',
        section('Stats', stats(it)),
        section('Qué es', textOr(it.description, 'Sin descripción.')),
        section(`Por qué está en ${t.id}`, textOr(it.why, 'Sin justificación. Agrega "why" en el JSON.')),
        (it.dependsOn || []).length ? section('Depende de', depList(it.dependsOn)) : '',
        un.length ? section('Desbloquea', depList(un.map((x) => x.id))) : '',
        (it.tags || []).length ? section('Tags', h('div', { class: 'foot' }, it.tags.map((x) => h('span', { class: 'tag' }, [`#${x}`])))) : '',
        h('button', { class: 'cta', onclick: () => { ui.edit = { id: it.id }; render(); } }, [h('span', {}, ['✎ Editar'])]),
        h('button', { class: 'link', onclick: () => reveal(it.id) }, ['Abrir en el JSON'])
      ])
    );
  }

  // ---------- Edición ----------
  function startNew(tier) { ui.selected = null; ui.edit = { id: null, tier }; render(); }
  function cancelEdit() {
    const wasNew = ui.edit && ui.edit.id === null;
    ui.edit = null;
    if (wasNew) ui.selected = null;
    render();
  }

  /** Fila de 5 botones para un valor 1–5; clic en el valor activo lo deja vacío. */
  function scorePicker(name, label, value) {
    const wrap = h('div', { class: 'fscore', 'data-name': name, 'data-value': value ? String(value) : '' });
    const paint = () => wrap.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i < Number(wrap.dataset.value || 0)));
    for (let n = 1; n <= 5; n++) {
      wrap.append(h('button', {
        type: 'button', title: `${label}: ${n}`,
        onclick: () => { wrap.dataset.value = wrap.dataset.value === String(n) ? '' : String(n); paint(); }
      }, [String(n)]));
    }
    paint();
    return h('div', { class: 'frow' }, [h('span', { class: 'sl' }, [label]), wrap]);
  }

  const field = (label, control, hint) =>
    h('label', { class: 'field' }, [h('span', {}, [label]), control, hint ? h('small', {}, [hint]) : '']);

  function renderForm(d, it, t) {
    const isNew = it.id === null;
    const others = items().filter((x) => x.id !== it.id).map((x) => x.id);
    const input = (name, value, attrs = {}) => h('input', { name, value: value || '', ...attrs });
    const area = (name, value, rows) => { const a = h('textarea', { name, rows: String(rows) }); a.value = value || ''; return a; };
    const select = (name, opts, value) => {
      const s = h('select', { name }, opts.map(([v, l]) => h('option', { value: v }, [l])));
      s.value = value;
      return s;
    };

    const form = h('form', {
      class: 'db edit', novalidate: '',
      onsubmit: (e) => { e.preventDefault(); save(form, it.id); },
      onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(form, it.id); } }
    }, [
      field('Título', input('title', it.title, { required: '', placeholder: 'Nombre corto de la mejora' })),
      h('div', { class: 'fpair' }, [
        field('Tier', select('tier', ui.tiers.map((x) => [x.id, `${x.id} · ${x.label || ''}`]), it.tier)),
        field('Estado', select('status', Object.entries(STATUS), it.status || 'todo'))
      ]),
      h('div', { class: 'sec' }, [h('h4', {}, ['Stats']),
        scorePicker('impact', 'IMPACTO', it.impact), scorePicker('effort', 'ESFUERZO', it.effort), scorePicker('risk', 'RIESGO', it.risk)]),
      field('Qué es', area('description', it.description, 3)),
      field(`Por qué está en este tier`, area('why', it.why, 3)),
      field('Tags', input('tags', (it.tags || []).join(', '), { placeholder: 'ui, datos' }), 'Separados por comas'),
      field('Depende de', input('dependsOn', (it.dependsOn || []).join(', '), { list: 'tl-ids', placeholder: others[0] || '' }),
        others.length ? `Ids separados por comas: ${others.slice(0, 6).join(', ')}${others.length > 6 ? '…' : ''}` : 'Separados por comas'),
      h('datalist', { id: 'tl-ids' }, others.map((x) => h('option', { value: x }))),
      h('button', { class: 'cta', type: 'submit' }, [h('span', {}, [isNew ? '＋ Crear mejora' : '✔ Guardar'])]),
      h('div', { class: 'factions' }, [
        h('button', { class: 'link', type: 'button', onclick: cancelEdit }, ['Cancelar']),
        isNew ? '' : h('button', { class: 'link danger', type: 'button', onclick: () => vscode.postMessage({ type: 'deleteItem', id: it.id }) }, ['Eliminar'])
      ])
    ]);

    d.replaceChildren(
      h('header', { class: 'dh' }, [
        h('strong', { class: 'big' }, [t.id]),
        h('div', { class: 'dmeta' }, [
          h('small', { class: 'tl' }, [isNew ? 'Nueva mejora' : 'Editando']),
          isNew ? '' : h('div', { class: 'band' }, [h('code', { class: 'id' }, [it.id])])
        ]),
        h('button', { class: 'close', title: 'Cancelar (Esc)', onclick: cancelEdit }, ['✕'])
      ]),
      form
    );
    // El color de la cabecera sigue al tier elegido.
    form.elements.namedItem('tier').addEventListener('change', (e) => {
      const nt = tierOf(e.target.value);
      d.style.setProperty('--tier', nt?.color || '#8a8a8a');
      d.querySelector('.dh .big').textContent = e.target.value;
    });
    const title = form.elements.namedItem('title');
    requestAnimationFrame(() => { title.focus(); if (isNew) title.select(); });
  }

  function save(form, id) {
    const f = form.elements;
    const title = f.namedItem('title');
    if (!title.value.trim()) { title.classList.add('bad'); title.focus(); return; }
    const score = (n) => form.querySelector(`.fscore[data-name="${n}"]`).dataset.value || null;
    const split = (n) => f.namedItem(n).value.split(',').map((s) => s.trim()).filter(Boolean);
    vscode.postMessage({
      type: 'saveItem', id,
      patch: {
        title: title.value, tier: f.namedItem('tier').value, status: f.namedItem('status').value,
        description: f.namedItem('description').value, why: f.namedItem('why').value,
        impact: score('impact'), effort: score('effort'), risk: score('risk'),
        tags: split('tags'), dependsOn: split('dependsOn')
      }
    });
    ui.edit = null;
    render();
  }

  // ---------- Ciclo ----------
  function render() {
    if (!ui.data) return;
    const loot = document.body.classList.contains('theme-botin');
    const base = (i) => ({ ...(DEFAULT_TIERS[i] || {}), ...(loot && RARITY[i] ? { color: RARITY[i].color, rarity: RARITY[i].name } : {}) });
    ui.tiers = (ui.data.tiers?.length ? ui.data.tiers : DEFAULT_TIERS).map((t, i) => {
      const b = base(i);
      return { ...b, ...t, color: t.color && ui.data.tiers?.length ? t.color : b.color || '#8a8a8a' };
    });
    renderHead(); renderFilters(); renderCompare(); renderBoard(); renderMatrix(); renderDrawer();
  }

  // ---------- Exportar (TL-05) ----------
  let exporting = false;
  async function exportPng() {
    if (exporting) return;
    if (typeof htmlToImage === 'undefined') {
      vscode.postMessage({ type: 'exportFailed', message: 'no cargó la librería de captura' });
      return;
    }
    exporting = true;
    if (ui.edit) { vscode.postMessage({ type: 'exportFailed', message: 'termina o cancela la edición primero' }); return; }
    const prevSel = ui.selected;
    ui.selected = null; render();
    document.body.classList.add('exporting');
    try {
      await document.fonts.ready;
      const node = document.body;
      const dataUrl = await htmlToImage.toPng(node, {
        pixelRatio: 2,
        width: node.scrollWidth,
        height: node.scrollHeight,
        backgroundColor: getComputedStyle(node).backgroundColor,
        filter: (n) => !(n instanceof Element && (n.matches('#scrim, #drawer, #err, .tools, .grain, .add')))
      });
      vscode.postMessage({ type: 'exported', dataUrl });
    } catch (err) {
      vscode.postMessage({ type: 'exportFailed', message: String(err && err.message || err) });
    } finally {
      document.body.classList.remove('exporting');
      ui.selected = prevSel; render();
      exporting = false;
    }
  }

  function select(id) { ui.selected = id; ui.edit = null; render(); }
  function reveal(id) { vscode.postMessage({ type: 'reveal', id }); }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (ui.edit) cancelEdit(); else if (ui.selected) select(null);
  });
  $('#scrim').addEventListener('click', () => (ui.edit ? cancelEdit() : select(null)));

  window.addEventListener('message', ({ data: msg }) => {
    const err = $('#err');
    if (msg.type === 'error') { err.textContent = `JSON inválido: ${msg.message}`; err.hidden = false; return; }
    if (msg.type === 'look') {
      document.body.className = `theme-${msg.theme} tex-${msg.texture}`;
      render();
      return;
    }
    if (msg.type === 'base') {
      ui.base = msg.data; ui.baseName = msg.name || '';
      render();
      return;
    }
    if (msg.type === 'export') { exportPng(); return; }
    if (msg.type === 'select') { if (find(msg.id)) select(msg.id); return; }
    if (msg.type !== 'data') return;
    err.hidden = true;
    ui.data = msg.data;
    if (ui.selected && !find(ui.selected)) ui.selected = null;
    if (ui.edit?.id && !find(ui.edit.id)) ui.edit = null;
    vscode.setState({ data: ui.data });
    render();
  });

  const saved = vscode.getState();
  ui.data = saved?.data ?? null;
  render();
  vscode.postMessage({ type: 'ready' });
})();
