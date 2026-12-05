/* specs.html — filters, comparison table, scatter, trend, full table */
(function () {
  const $ = (s) => document.querySelector(s);
  const DATA = window.CHIPS.map((c) => ({ ...c, peak: Math.max(c.fp4 || 0, c.fp8 || 0, c.bf16 || 0) || null }));
  const byId = Object.fromEntries(DATA.map((c) => [c.id, c]));
  const slug = (v) => v.toLowerCase().replace(/[^a-z]/g, '');
  const vcol = (v) => `var(--v-${slug(v)})`;
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- theme (shared key with index.html) ---------- */
  const root = document.documentElement;
  try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; } catch (e) {}
  $('#themeBtn').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
  });

  /* ---------- formatting ---------- */
  const num = (x, d = 1) => (x >= 100 ? Math.round(x).toLocaleString() : (+x.toFixed(d)).toString());
  const F = {
    gb: (x) => (x >= 1000 ? num(x / 1000) + ' TB' : num(x) + ' GB'),
    bw: (x) => (x >= 1000 ? num(x / 1000) + ' PB/s' : num(x, 2) + ' TB/s'),
    mb: (x) => (x >= 1024 ? num(x / 1024) + ' GB' : num(x) + ' MB'),
    tf: (x) => (x >= 1000 ? num(x / 1000, 2) + ' PF' : num(x) + ' TF'),
    w: (x) => (x >= 10000 ? num(x / 1000) + ' kW' : num(x) + ' W'),
    b: (x) => (x >= 1000 ? num(x / 1000, 1) + ' T' : num(x) + ' B'),
    tb: (x) => (x >= 1000 ? num(x / 1000, 2) + ' PB' : x < 1 ? num(x * 1000) + ' GB' : num(x) + ' TB'),
    pf: (x) => (x >= 1000 ? num(x / 1000, 2) + ' EF' : num(x) + ' PF'),
    n: (x) => num(x),
    s: (x) => x,
  };

  /* metrics usable on chart axes */
  const METRICS = {
    memBW: { label: '記憶體頻寬', f: F.bw },
    memGB: { label: '記憶體容量', f: F.gb },
    peak: { label: '最高低精度算力 (FP4/FP8/BF16)', f: F.tf },
    fp8: { label: 'FP8 算力', f: F.tf },
    bf16: { label: 'BF16/FP16 算力', f: F.tf },
    fp4: { label: 'FP4 算力', f: F.tf },
    sramMB: { label: '片上 SRAM', f: F.mb },
    tdp: { label: 'TDP 功耗', f: F.w },
    xtors: { label: '電晶體數', f: F.b },
    rackMemTB: { label: '每櫃記憶體', f: F.tb },
  };

  /* ---------- state ---------- */
  const vendors = [...new Set(DATA.map((c) => c.vendor))];
  const types = [...new Set(DATA.map((c) => c.type))];
  const S = {
    v: new Set(vendors), t: new Set(types), y0: 2020, y1: 2027, noCPU: false, noL: false,
    picked: ['trn3sr', 'groq3', 'wse3t'], sortKey: 'year', sortDir: -1, q: '',
  };
  const visible = () => DATA.filter((c) => S.v.has(c.vendor) && S.t.has(c.type) && c.year >= S.y0 && c.year <= S.y1
    && !(S.noCPU && c.type === 'CPU') && !(S.noL && c.conf === 'L'));

  /* ---------- filters ---------- */
  function chipBtns(el, list, set, colorFn) {
    el.innerHTML = '';
    list.forEach((name) => {
      const b = document.createElement('button');
      b.className = 'chip'; b.type = 'button';
      b.setAttribute('aria-pressed', 'true');
      b.innerHTML = (colorFn ? `<i style="background:${colorFn(name)}"></i>` : '') + name;
      b.addEventListener('click', (e) => {
        if (e.altKey || e.metaKey) { set.clear(); set.add(name); }
        else if (set.has(name)) set.delete(name); else set.add(name);
        [...el.children].forEach((x, i) => x.setAttribute('aria-pressed', set.has(list[i])));
        render();
      });
      el.appendChild(b);
    });
  }
  chipBtns($('#fVendor'), vendors, S.v, vcol);
  chipBtns($('#fType'), types, S.t);
  const syncYears = () => {
    let a = +$('#fY0').value, b = +$('#fY1').value;
    if (a > b) [a, b] = [b, a];
    S.y0 = a; S.y1 = b; $('#fYOut').textContent = `${a} – ${b}`; render();
  };
  $('#fY0').addEventListener('input', syncYears);
  $('#fY1').addEventListener('input', syncYears);
  $('#fNoCPU').addEventListener('change', (e) => { S.noCPU = e.target.checked; render(); });
  $('#fNoL').addEventListener('change', (e) => { S.noL = e.target.checked; render(); });

  /* ---------- comparison table ---------- */
  const ROWS = [
    ['sec', '晶片'],
    ['vendor', '廠商', F.s], ['type', '類型', F.s], ['year', '年份', F.s], ['status', '狀態', F.s],
    ['node', '製程', F.s], ['pkg', '封裝', F.s], ['xtors', '電晶體', F.b, 1],
    ['sec', '記憶體與算力'],
    ['memType', '記憶體類型', F.s], ['memGB', '記憶體容量', F.gb, 1], ['memBW', '記憶體頻寬', F.bw, 1],
    ['sramMB', '片上 SRAM', F.mb, 1], ['fp4', 'FP4（dense）', F.tf, 1], ['fp8', 'FP8（dense）', F.tf, 1],
    ['bf16', 'BF16/FP16（dense）', F.tf, 1], ['tdp', 'TDP', F.w, 0],
    ['sec', '機櫃 / 系統'],
    ['rack', '機櫃 / 系統', F.s], ['rackChips', '每櫃晶片數', F.n, 0], ['rackMemTB', '每櫃記憶體', F.tb, 1],
    ['rackFP8', '每櫃 FP8', F.pf, 1], ['rackFP4', '每櫃 FP4', F.pf, 1], ['scaleUp', 'Scale-up 互連', F.s],
    ['cooling', '散熱', F.s], ['notes', '備註', F.s], ['conf', '資料信心度', F.s],
  ];
  function fillPicker() {
    const sel = $('#pickSel');
    sel.innerHTML = '<option value="">＋ 選擇晶片…</option>' + vendors.map((v) =>
      `<optgroup label="${v}">${DATA.filter((c) => c.vendor === v).map((c) => `<option value="${c.id}">${c.name}（${c.year}）</option>`).join('')}</optgroup>`).join('');
  }
  const addPick = (id) => {
    if (!id || S.picked.includes(id)) return;
    S.picked.push(id); if (S.picked.length > 6) S.picked.shift(); render();
  };
  $('#pickAdd').addEventListener('click', () => addPick($('#pickSel').value));
  $('#pickSel').addEventListener('change', (e) => addPick(e.target.value));
  document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    S.picked = b.dataset.preset.split(','); render();
    $('#compare').scrollIntoView({ behavior: 'smooth' });
  }));

  function renderCompare() {
    const cs = S.picked.map((id) => byId[id]).filter(Boolean);
    const t = $('#cmpTable');
    if (!cs.length) { t.innerHTML = '<tbody><tr><td>從上方選單加入晶片，或點散佈圖上的泡泡。</td></tr></tbody>'; return; }
    let h = '<thead><tr><th>規格</th>' + cs.map((c) =>
      `<th style="border-top:4px solid ${vcol(c.vendor)}">${c.name}<span class="vtag">${c.vendor} · ${c.year}</span><button class="rm" data-rm="${c.id}" aria-label="移除 ${c.name}">✕</button></th>`).join('') + '</tr></thead><tbody>';
    ROWS.forEach(([k, label, f, hi]) => {
      if (k === 'sec') { h += `<tr class="sec"><td colspan="${cs.length + 1}">${label}</td></tr>`; return; }
      const vals = cs.map((c) => c[k]);
      const nums = vals.filter((v) => typeof v === 'number');
      const best = hi === 1 && nums.length > 1 ? Math.max(...nums) : null;
      h += `<tr><th>${label}</th>` + vals.map((v, i) => {
        if (v == null || v === '') return '<td class="na">—</td>';
        if (k === 'conf') return `<td class="conf"><i class="dot c-${v}"></i>${v}${cs[i].verified ? ' · ✓ 查證 ' + cs[i].verified : ''}</td>`;
        return `<td${best != null && v === best ? ' class="best"' : ''}>${f(v)}</td>`;
      }).join('') + '</tr>';
    });
    t.innerHTML = h + '</tbody>';
    t.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => {
      S.picked = S.picked.filter((x) => x !== b.dataset.rm); render();
    }));
  }

  /* ---------- svg helpers ---------- */
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const logTicks = (lo, hi) => { const t = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) t.push(10 ** e); return t; };
  function showTip(tip, card, evt, html) {
    tip.innerHTML = html; tip.style.opacity = 1;
    const r = card.getBoundingClientRect();
    let x = evt.clientX - r.left + 12, y = evt.clientY - r.top + 12;
    if (x + 260 > r.width) x = evt.clientX - r.left - 260;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const tipHtml = (c) => `<b>${c.name}</b><br>${c.vendor} · ${c.type} · ${c.year}<br>` +
    `記憶體 ${c.memGB != null ? F.gb(c.memGB) : '—'} @ ${c.memBW != null ? F.bw(c.memBW) : '—'}<br>` +
    `FP8 ${c.fp8 ? F.tf(c.fp8) : '—'} · BF16 ${c.bf16 ? F.tf(c.bf16) : '—'} · FP4 ${c.fp4 ? F.tf(c.fp4) : '—'}<br>` +
    `TDP ${c.tdp ? F.w(c.tdp) : '—'} · 信心度 ${c.conf}`;

  /* ---------- scatter ---------- */
  const axOpts = (sel, def) => { sel.innerHTML = Object.entries(METRICS).map(([k, m]) => `<option value="${k}"${k === def ? ' selected' : ''}>${m.label}</option>`).join(''); };
  axOpts($('#axX'), 'memBW'); axOpts($('#axY'), 'peak');
  ['#axX', '#axY', '#axLabels'].forEach((s) => $(s).addEventListener('change', renderScatter));

  function renderScatter() {
    const kx = $('#axX').value, ky = $('#axY').value, svg = $('#scatterSvg');
    const W = Math.max(svg.parentElement.clientWidth - 16, 320), H = Math.round(Math.min(560, Math.max(360, W * 0.58)));
    const m = { l: 70, r: 20, t: 16, b: 48 };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = '';
    const pts = visible().filter((c) => c[kx] > 0 && c[ky] > 0);
    if (!pts.length) { el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'lbl' }, svg).textContent = '目前篩選下沒有同時具備兩項數據的晶片'; return; }
    const xs = pts.map((c) => c[kx]), ys = pts.map((c) => c[ky]);
    const x0 = Math.min(...xs) / 1.6, x1 = Math.max(...xs) * 1.6, y0 = Math.min(...ys) / 1.6, y1 = Math.max(...ys) * 1.6;
    const sx = (v) => m.l + (Math.log10(v) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0)) * (W - m.l - m.r);
    const sy = (v) => H - m.b - (Math.log10(v) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0)) * (H - m.t - m.b);
    const g = el('g', { class: 'grid' }, svg), ax = el('g', { class: 'axis' }, svg);
    logTicks(x0, x1).filter((t) => t >= x0 && t <= x1).forEach((t) => {
      el('line', { x1: sx(t), x2: sx(t), y1: m.t, y2: H - m.b }, g);
      el('text', { x: sx(t), y: H - m.b + 16, 'text-anchor': 'middle' }, ax).textContent = METRICS[kx].f(t);
    });
    logTicks(y0, y1).filter((t) => t >= y0 && t <= y1).forEach((t) => {
      el('line', { x1: m.l, x2: W - m.r, y1: sy(t), y2: sy(t) }, g);
      el('text', { x: m.l - 6, y: sy(t) + 4, 'text-anchor': 'end' }, ax).textContent = METRICS[ky].f(t);
    });
    el('text', { x: (W + m.l) / 2, y: H - 8, 'text-anchor': 'middle', class: 'axis-title' }, svg).textContent = METRICS[kx].label + '（對數）→';
    const yt = el('text', { x: 14, y: (H - m.b + m.t) / 2, 'text-anchor': 'middle', class: 'axis-title', transform: `rotate(-90 14 ${(H - m.b + m.t) / 2})` }, svg);
    yt.textContent = METRICS[ky].label + '（對數）→';
    const card = svg.parentElement, tip = $('#tip');
    const r = (c) => 4 + Math.sqrt(Math.max(Math.log10((c.memGB || 0.1) * 10), 0.3)) * 3.2;
    /* greedy label placement: picked chips first, then the rest; skip a label that would overlap one already placed */
    const placed = [], labelOK = {};
    const order = [...pts].sort((a, b) => (S.picked.includes(b.id) - S.picked.includes(a.id)) || ((b.memGB || 0) - (a.memGB || 0)));
    order.forEach((c) => {
      const name = c.name.replace(/\s*\(.*\)/, '');
      const w = [...name].reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 10.5 : 6.2), 0), h = 12;
      const cx = sx(c[kx]), cy = sy(c[ky]), rr = r(c);
      for (const left of [cx > W - 120, cx <= W - 120]) {
        const x = left ? cx - rr - 3 - w : cx + rr + 3, box = { x, y: cy - h / 2, w, h };
        if (x < m.l || x + w > W) continue;
        if (!placed.some((p) => box.x < p.x + p.w && p.x < box.x + box.w && box.y < p.y + p.h && p.y < box.y + box.h)) {
          placed.push(box); labelOK[c.id] = { left, name }; break;
        }
      }
    });
    pts.sort((a, b) => (b.memGB || 0) - (a.memGB || 0)).forEach((c) => {
      const cx = sx(c[kx]), cy = sy(c[ky]);
      const p = el('circle', { cx, cy, r: r(c), class: `pt ${c.conf}${S.picked.includes(c.id) ? ' picked' : ''}`, style: `fill:${vcol(c.vendor)}` }, svg);
      p.addEventListener('mousemove', (e) => showTip(tip, card, e, tipHtml(c) + '<br><i>點擊加入對照表</i>'));
      p.addEventListener('mouseleave', () => (tip.style.opacity = 0));
      p.addEventListener('click', () => { S.picked.includes(c.id) ? (S.picked = S.picked.filter((x) => x !== c.id)) : addPick(c.id); render(); });
      const L = labelOK[c.id];
      if ($('#axLabels').checked && L) {
        el('text', { x: cx + (L.left ? -r(c) - 3 : r(c) + 3), y: cy + 3.5, class: 'name', 'text-anchor': L.left ? 'end' : 'start' }, svg).textContent = L.name;
      }
    });
    $('#vLegend').innerHTML = vendors.filter((v) => pts.some((c) => c.vendor === v)).map((v) => `<span><i style="background:${vcol(v)}"></i>${v}</span>`).join('') + '<span>· 虛線外框 = L 級推測</span>';
  }

  /* ---------- trend ---------- */
  const trSel = $('#trMetric');
  trSel.innerHTML = ['peak', 'fp8', 'bf16', 'memBW', 'memGB', 'tdp'].map((k) => `<option value="${k}">${METRICS[k].label}</option>`).join('');
  trSel.addEventListener('change', renderTrend);
  function renderTrend() {
    const k = trSel.value, svg = $('#trendSvg');
    const W = Math.max(svg.parentElement.clientWidth - 16, 320), H = Math.round(Math.min(480, Math.max(320, W * 0.5)));
    const m = { l: 70, r: 110, t: 16, b: 36 };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = '';
    const rows = visible().filter((c) => c[k] > 0);
    const series = {};
    rows.forEach((c) => { const s = (series[c.vendor] ||= {}); if (!s[c.year] || s[c.year][k] < c[k]) s[c.year] = c; });
    const all = rows.map((c) => c[k]);
    if (!all.length) return;
    const y0 = Math.min(...all) / 1.5, y1 = Math.max(...all) * 1.5;
    const sx = (y) => m.l + (y - 2020) / 7 * (W - m.l - m.r);
    const sy = (v) => H - m.b - (Math.log10(v) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0)) * (H - m.t - m.b);
    const g = el('g', { class: 'grid' }, svg), ax = el('g', { class: 'axis' }, svg);
    for (let y = 2020; y <= 2027; y++) { el('line', { x1: sx(y), x2: sx(y), y1: m.t, y2: H - m.b }, g); el('text', { x: sx(y), y: H - m.b + 18, 'text-anchor': 'middle' }, ax).textContent = y; }
    logTicks(y0, y1).filter((t) => t >= y0 && t <= y1).forEach((t) => { el('line', { x1: m.l, x2: W - m.r, y1: sy(t), y2: sy(t) }, g); el('text', { x: m.l - 6, y: sy(t) + 4, 'text-anchor': 'end' }, ax).textContent = METRICS[k].f(t); });
    const card = svg.parentElement, tip = $('#tip2');
    Object.entries(series).forEach(([v, s]) => {
      const pts = Object.values(s).sort((a, b) => a.year - b.year);
      const col = vcol(v);
      if (pts.length > 1) el('polyline', { points: pts.map((c) => `${sx(c.year)},${sy(c[k])}`).join(' '), fill: 'none', style: `stroke:${col}`, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, svg);
      pts.forEach((c) => {
        const p = el('circle', { cx: sx(c.year), cy: sy(c[k]), r: 5, class: `pt ${c.conf}`, style: `fill:${col}` }, svg);
        p.addEventListener('mousemove', (e) => showTip(tip, card, e, tipHtml(c)));
        p.addEventListener('mouseleave', () => (tip.style.opacity = 0));
        p.addEventListener('click', () => addPick(c.id));
      });
      const last = pts[pts.length - 1];
      el('text', { x: sx(last.year) + 8, y: sy(last[k]) + 4, class: 'name', style: `fill:${col};font-weight:700` }, svg).textContent = v;
    });
  }

  /* ---------- full table ---------- */
  const COLS = [
    ['pick', '', null], ['name', '晶片', F.s, 't'], ['vendor', '廠商', F.s, 't'], ['type', '類型', F.s, 't'], ['year', '年份', F.s],
    ['node', '製程', F.s, 't'], ['memType', '記憶體', F.s, 't'], ['memGB', '容量', F.gb], ['memBW', '頻寬', F.bw], ['sramMB', 'SRAM', F.mb],
    ['fp4', 'FP4', F.tf], ['fp8', 'FP8', F.tf], ['bf16', 'BF16', F.tf], ['tdp', 'TDP', F.w], ['rack', '機櫃', F.s, 't'],
    ['rackChips', '晶片/櫃', F.n], ['conf', '信心', F.s], ['notes', '備註', F.s, 'wrap'],
  ];
  $('#q').addEventListener('input', (e) => { S.q = e.target.value.trim().toLowerCase(); renderAll(); });
  function renderAll() {
    let rows = visible();
    if (S.q) rows = rows.filter((c) => Object.values(c).join(' ').toLowerCase().includes(S.q));
    const k = S.sortKey;
    rows.sort((a, b) => {
      const x = a[k], y = b[k];
      if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * S.sortDir;
    });
    $('#countShown').textContent = ` 顯示 ${rows.length} / ${DATA.length}`;
    const t = $('#allTable');
    t.innerHTML = '<thead><tr>' + COLS.map(([c, l, , cls]) => `<th data-k="${c}" class="${cls || ''}${S.sortKey === c ? ' sorted' : ''}">${l}${S.sortKey === c ? (S.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr></thead><tbody>' +
      rows.map((c) => '<tr>' + COLS.map(([k2, , f, cls]) => {
        if (k2 === 'pick') return `<td><input type="checkbox" data-pick="${c.id}"${S.picked.includes(c.id) ? ' checked' : ''} aria-label="加入對照 ${c.name}"></td>`;
        const v = c[k2];
        if (k2 === 'name') return `<td class="t"><span class="vdot" style="background:${vcol(c.vendor)}"></span><b>${v}</b></td>`;
        if (k2 === 'conf') return `<td><i class="dot c-${v}"></i>${v}${c.verified ? ' ✓' : ''}</td>`;
        return `<td class="${cls || ''}">${v == null || v === '' ? '<span style="color:var(--ink3)">—</span>' : f(v)}</td>`;
      }).join('') + '</tr>').join('') + '</tbody>';
    t.querySelectorAll('th[data-k]').forEach((th) => th.addEventListener('click', () => {
      const kk = th.dataset.k; if (kk === 'pick') return;
      if (S.sortKey === kk) S.sortDir *= -1; else { S.sortKey = kk; S.sortDir = typeof DATA[0][kk] === 'number' || kk === 'year' ? -1 : 1; }
      renderAll();
    }));
    t.querySelectorAll('[data-pick]').forEach((cb) => cb.addEventListener('change', () => {
      const id = cb.dataset.pick;
      if (cb.checked) addPick(id); else { S.picked = S.picked.filter((x) => x !== id); render(); }
    }));
  }

  function render() { renderCompare(); renderScatter(); renderTrend(); renderAll(); }
  $('#countAll').textContent = DATA.length;
  fillPicker();
  render();
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { renderScatter(); renderTrend(); }, 150); });
})();
