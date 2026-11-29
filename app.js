/* AI 晶片圖鑑 — app.js
 * 1) 運算架構卡片 + 產品  2) 互連拓撲 / 階層  3) 3D 分層拆解引擎  4) 詞彙
 */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

/* ---------------- theme ---------------- */
(function theme() {
  const root = document.documentElement;
  try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; } catch (e) {}
  $('#themeBtn').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
  });
})();

/* =========================================================
 * 1. COMPUTE ARCHITECTURES
 * ========================================================= */
const ARCH = [
  { n: 'CPU', t: 'Central Processing Unit', viz: 'cpu',
    p: '少數幾個「聰明」的大核心。大量面積花在快取、分支預測、亂序執行，任何程式都能跑，延遲最低，但同時能做的乘加運算很少。',
    li: ['AI 裡的角色：主控、資料前處理、排程、管理 KV cache', '趨勢：Arm 化（Grace、Vera、Axion、Graviton）並用高速 C2C 直連 GPU'] },
  { n: 'GPU', t: 'Graphics Processing Unit · SIMT', viz: 'gpu',
    p: '上萬個簡單核心分成許多 SM（串流多處理器），同一指令同時處理大量資料。Tensor Core / Matrix Core 是專門做矩陣乘法的硬體單元（橘色）。',
    li: ['靠 CUDA / ROCm 生態，可程式性高', '訓練與推論的通用主力：NVIDIA、AMD'] },
  { n: 'TPU', t: 'Tensor Processing Unit · 脈動陣列', viz: 'tpu',
    p: 'Google 的 ASIC。核心是 MXU 脈動陣列：資料像波浪一樣從一格流到下一格，每格只做乘加並傳給鄰居，幾乎不用來回讀寫記憶體，因此每瓦效能極高。',
    li: ['Trillium / Ironwood：256×256 MXU', '用 XLA / JAX 編譯，綁定 Google 軟體棧'] },
  { n: 'ASIC（雲端自研）', t: 'Application-Specific IC', viz: 'asic',
    p: '為特定工作負載量身打造：矩陣引擎 + 向量單元 + 大 SRAM + 晶片內網路。雲端巨頭自研是為了降低每個 token 的成本，並減少對 NVIDIA 的依賴。',
    li: ['AWS Trainium、Meta MTIA、Microsoft Maia、OpenAI × Broadcom', '設計夥伴：Broadcom、Marvell、聯發科、世芯、創意'] },
  { n: '資料流 / 可重構', t: 'Dataflow · RDU', viz: 'df',
    p: '把整個神經網路的計算圖「攤平」映射到晶片上，資料在單元之間直接流動，而不是由指令一步步驅動。',
    li: ['SambaNova SN40L（RDU）、Tenstorrent（RISC-V + 網格）'] },
  { n: '晶圓級', t: 'Wafer-Scale Engine', viz: 'wafer',
    p: '不把晶圓切成小晶片，整片 300mm 晶圓就是一顆處理器，晶片間通訊全部留在矽上。',
    li: ['Cerebras WSE-3：4 兆電晶體、90 萬核心、44 GB SRAM'] },
  { n: 'LPU / 全 SRAM', t: 'Deterministic Streaming', viz: 'lpu',
    p: '不用 HBM，權重全放在片上 SRAM，編譯器事先排好每個時脈的資料移動，延遲可預測，單使用者推論速度極快。',
    li: ['Groq LPU（2025 年底 NVIDIA 取得其技術授權並延攬團隊）', 'Etched Sohu：只跑 Transformer 的 ASIC'] },
  { n: '記憶體內運算 PIM', t: 'Processing-in-Memory', viz: 'pim',
    p: 'AI 推論的瓶頸常是「搬資料」不是「算」。PIM 把運算單元放進記憶體陣列旁邊，省下搬運的能耗與頻寬。',
    li: ['d-Matrix Corsair（數位記憶體內運算）', 'Samsung HBM-PIM、SK hynix AiM（GDDR6-AiM）'] },
];

function vizHTML(type) {
  if (type === 'cpu') return '<div class="viz-cpu">' + '<span></span>'.repeat(8) + '<div class="cache"></div></div>';
  if (type === 'gpu') {
    let s = '<div class="viz-gpu">';
    for (let k = 0; k < 16; k++) { s += '<div class="sm">'; for (let i = 0; i < 12; i++) s += `<i class="${i >= 10 ? 't' : ''}" style="animation-delay:${((k * 7 + i) % 10) * .12}s"></i>`; s += '</div>'; }
    return s + '</div>';
  }
  if (type === 'tpu') {
    let s = '<div class="viz-tpu">';
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) s += `<i style="animation-delay:${(r + c) * .1}s"></i>`;
    return s + '</div>';
  }
  if (type === 'asic') {
    return `<svg viewBox="0 0 220 110" width="88%"><g font-size="10" text-anchor="middle" fill="#fff" font-weight="700">
      <rect x="4" y="4" width="120" height="62" rx="5" fill="#0ea5e9"/><text x="64" y="40">矩陣引擎</text>
      <rect x="130" y="4" width="86" height="30" rx="5" fill="#8b5cf6"/><text x="173" y="23">向量單元</text>
      <rect x="130" y="38" width="86" height="28" rx="5" fill="#f59e0b"/><text x="173" y="56">DMA/控制</text>
      <rect x="4" y="72" width="212" height="34" rx="5" fill="#14b8a6"/><text x="110" y="93">大容量 SRAM + NoC</text></g></svg>`;
  }
  if (type === 'df') {
    const N = [[20, 30], [20, 80], [75, 20], [75, 60], [75, 95], [130, 40], [130, 85], [185, 60]];
    const E = [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7]];
    let s = '<svg class="viz-df" viewBox="0 0 205 115">';
    E.forEach(([a, b]) => { s += `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3"><animate attributeName="stroke-dashoffset" from="14" to="0" dur="0.8s" repeatCount="indefinite"/></line>`; });
    N.forEach(([x, y]) => { s += `<circle cx="${x}" cy="${y}" r="9" fill="#ec4899"/>`; });
    return s + '</svg>';
  }
  if (type === 'wafer') return '<div class="viz-wafer"></div>';
  if (type === 'lpu') {
    return `<svg viewBox="0 0 220 110" width="90%"><g>
      ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${6 + i * 36}" y="6" width="30" height="98" rx="4" fill="${i % 2 ? '#22c55e' : '#a78bfa'}"/>`).join('')}
      <rect x="0" y="48" width="40" height="12" rx="3" fill="#fff" opacity=".85"><animate attributeName="x" from="-40" to="220" dur="1.6s" repeatCount="indefinite"/></rect></g>
      <g font-size="9" fill="#fff" font-weight="700" text-anchor="middle"><text x="21" y="100">SRAM</text><text x="57" y="100">MXM</text><text x="93" y="100">SRAM</text><text x="129" y="100">VXM</text><text x="165" y="100">SRAM</text><text x="201" y="100">SXM</text></g></svg>`;
  }
  if (type === 'pim') {
    let s = '<svg viewBox="0 0 220 110" width="88%">';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 10; c++) {
      const x = 6 + c * 21, y = 6 + r * 20;
      s += `<rect x="${x}" y="${y}" width="18" height="17" rx="2" fill="#64748b"/>`;
      if ((r + c) % 3 === 0) s += `<circle cx="${x + 9}" cy="${y + 8.5}" r="4" fill="#facc15"><animate attributeName="opacity" values="1;.2;1" dur="${1 + (c % 3) * .4}s" repeatCount="indefinite"/></circle>`;
    }
    return s + '</svg>';
  }
  return '';
}

const archGrid = $('#archGrid');
ARCH.forEach(a => {
  const c = el('article', 'arch');
  c.innerHTML = `<h4>${a.n}</h4><div class="tag">${a.t}</div><div class="viz">${vizHTML(a.viz)}</div><p>${a.p}</p><ul>${a.li.map(x => `<li>${x}</li>`).join('')}</ul>`;
  archGrid.appendChild(c);
});

/* products */
const K = { nv: '#76b900', amd: '#e3342f', gg: '#4285f4', intel: '#0071c5', aws: '#ff9900', ms: '#00a4ef', meta: '#0866ff', other: '#8b5cf6', arm: '#0091bd', hw: '#c7000b' };
const PRODUCTS = [
  ['CPU', 'Intel', 'Xeon 6（Granite Rapids）/ Clearwater Forest', 'x86 伺服器主流，P-core / E-core 雙路線；18A 製程的 Clearwater Forest 2026 推出', K.intel],
  ['CPU', 'AMD', 'EPYC Turin → Venice', 'Zen 5 → Zen 6（2nm、最高 256 核，2026），也是 Helios 機櫃的主控 CPU', K.amd],
  ['CPU', 'NVIDIA', 'Grace → Vera', 'Grace 72 核 Neoverse V2；Vera 88 核自研 Arm「Olympus」，以 NVLink-C2C 1.8 TB/s 直連 GPU', K.nv],
  ['CPU', 'Google', 'Axion', '自研 Arm Neoverse V2 CPU，取代 TPU 主機與一般雲端工作負載的 x86', K.gg],
  ['CPU', 'AWS', 'Graviton4 / Graviton5', 'AWS 自研 Arm CPU，雲端 Arm 化先行者', K.aws],
  ['CPU', 'Microsoft', 'Cobalt 100 / 200', 'Azure 自研 Arm CPU', K.ms],
  ['GPU', 'NVIDIA', 'Blackwell B200 / GB200', '2 顆光罩晶粒 NV-HBI 互連、192 GB HBM3E、NVLink 5 1.8 TB/s；NVL72 整櫃', K.nv],
  ['GPU', 'NVIDIA', 'Blackwell Ultra B300 / GB300', '288 GB HBM3E、FP4 強化，ConnectX-8 800G（2025）', K.nv],
  ['GPU', 'NVIDIA', 'Rubin / Rubin CPX', 'Rubin：HBM4 288 GB、NVLink 6 3.6 TB/s（2026）；CPX：GDDR7，專做長上下文 prefill', K.nv],
  ['GPU', 'NVIDIA', 'Rubin Ultra → Feynman', '4 晶粒 + HBM4E ~1 TB（2027，Kyber NVL576）；Feynman（2028）', K.nv],
  ['GPU', 'AMD', 'Instinct MI300X / MI325X', 'CDNA 3、3.5D chiplet 封裝；192 / 256 GB HBM', K.amd],
  ['GPU', 'AMD', 'Instinct MI350X / MI355X', 'CDNA 4、N3P、288 GB HBM3E、支援 FP4/FP6（2025）', K.amd],
  ['GPU', 'AMD', 'Instinct MI450X / MI455X', '432 GB HBM4、19.6 TB/s、UALink，Helios 72 GPU 整櫃（2026）；MI500 2027', K.amd],
  ['GPU', 'Intel', 'Gaudi 3 → Crescent Island', 'Gaudi 3 加速器；Crescent Island 推論 GPU 搭 160 GB LPDDR5X（2026 送樣）', K.intel],
  ['ASIC', 'Google', 'TPU v5p / v6e Trillium', 'v5p：8,960 顆 Pod；Trillium：256×256 MXU、每瓦效能大升', K.gg],
  ['ASIC', 'Google', 'TPU v7 Ironwood', '首顆雙晶粒 TPU、4.6 PF FP8、192 GB HBM3E，Superpod 9,216 顆（2025）', K.gg],
  ['ASIC', 'Google', 'TPU v8（路線圖）', '傳與 Broadcom（訓練）、聯發科（推論）分工設計，2026–27', K.gg],
  ['ASIC', 'AWS', 'Trainium2 / Trainium3', 'Trainium3 3nm（2025 底），UltraServer 整櫃；Anthropic 大量採用', K.aws],
  ['ASIC', 'Meta', 'MTIA v2 / 次世代', '推薦系統與生成式 AI 推論自研加速器', K.meta],
  ['ASIC', 'Microsoft', 'Maia 100 / Maia 200', 'Azure 自研 AI 加速器', K.ms],
  ['ASIC', 'OpenAI', 'OpenAI × Broadcom', '自研推論加速器，規劃 10 GW 部署（2026 起）', K.other],
  ['ASIC', 'Huawei', 'Ascend 910C / 950', '中國主力；CloudMatrix 384 超節點以大量光模組互連', K.hw],
  ['其他', 'Cerebras', 'WSE-3', '晶圓級引擎，44 GB SRAM，主打極速推論', K.other],
  ['其他', 'Groq', 'LPU', '全 SRAM、確定性排程；NVIDIA 2025 年底取得授權', K.other],
  ['其他', 'SambaNova', 'SN40L RDU', '可重構資料流 + 三層記憶體（SRAM / HBM / DDR）', K.other],
  ['其他', 'Tenstorrent', 'Blackhole', 'RISC-V + Tensix 網格，晶片可直接以乙太網路互連', K.other],
  ['其他', 'Etched', 'Sohu', '只跑 Transformer 的極端專用 ASIC', K.other],
  ['其他', 'd-Matrix', 'Corsair', '數位記憶體內運算（DIMC），低延遲推論', K.other],
  ['其他', 'Qualcomm', 'AI200 / AI250', '推論整櫃方案，大容量 LPDDR；AI250 採近記憶體運算（2026–27）', K.other],
];
const cats = ['全部', 'CPU', 'GPU', 'ASIC', '其他'];
let curCat = '全部';
const pf = $('#prodFilters'), pg = $('#prodGrid');
function drawProducts() {
  pg.innerHTML = '';
  PRODUCTS.filter(p => curCat === '全部' || p[0] === curCat).forEach(p => {
    const d = el('div', 'prod'); d.style.setProperty('--k', p[4]);
    d.innerHTML = `<span class="cat">${p[0]}</span><div class="v">${p[1]}</div><h5>${p[2]}</h5><p>${p[3]}</p>`;
    pg.appendChild(d);
  });
}
cats.forEach(c => {
  const b = el('button', c === curCat ? 'on' : '', c);
  b.onclick = () => { curCat = c; [...pf.children].forEach(x => x.classList.toggle('on', x === b)); drawProducts(); };
  pf.appendChild(b);
});
drawProducts();

/* =========================================================
 * 2. INTERCONNECT
 * ========================================================= */
(function topology() {
  const svg = $('#topoSvg');
  const NS = 'http://www.w3.org/2000/svg';
  const g = (tag, attrs, txt) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (txt != null) n.textContent = txt; svg.appendChild(n); return n; };
  const box = (x, y, w, h, label, color, fs = 13) => {
    g('rect', { x, y, width: w, height: h, rx: 7, class: 'node', style: color ? `stroke:${color};stroke-width:2` : '' });
    g('text', { x: x + w / 2, y: y + h / 2 + fs / 2.8, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700 }, label);
  };
  const line = (d, color) => g('path', { d, class: 'flow', style: `stroke:${color}` });
  const C = { d2d: 'var(--c-d2d)', up: 'var(--c-up)', out: 'var(--c-out)', across: 'var(--c-across)', fe: 'var(--c-fe)' };

  // lines first (under nodes)
  const racks = [0, 510];
  const leafX = [160, 410, 670, 920], spineX = [370, 770];
  racks.forEach((ox, ri) => {
    [40 + ox, 290 + ox].forEach((gx, gi) => {
      line(`M${gx + 80} 122 V136 H${gx + 40} V150`, C.d2d);
      line(`M${gx + 80} 122 V136 H${gx + 120} V150`, C.d2d);
      if (gi === 0) { line(`M${gx + 150} 170 H${ox + 210}`, C.up); line(`M${gx + 40} 190 V212 H${ox + 210}`, C.up); }
      else { line(`M${gx + 10} 170 H${ox + 280}`, C.up); line(`M${gx + 120} 190 V212 H${ox + 280}`, C.up); }
      line(`M${gx + 120} 268 V380`, C.out);
      if (gi === 0) line(ri === 0 ? `M${gx + 40} 268 V455` : `M${gx + 40} 268 V505 H250`, C.fe);
    });
  });
  leafX.forEach(lx => spineX.forEach(sx => line(`M${lx} 416 L${sx} 460`, C.out)));
  line('M840 478 H880', C.across);

  racks.forEach((ox, ri) => {
    g('rect', { x: 20 + ox, y: 30, width: 450, height: 300, rx: 14, fill: 'none', stroke: 'var(--line)', 'stroke-width': 2, 'stroke-dasharray': '6 5' });
    g('text', { x: 36 + ox, y: 56, 'font-size': 14, 'font-weight': 900 }, `機櫃 ${ri ? 'B' : 'A'}（Scale-up 網域）`);
    [40 + ox, 290 + ox].forEach((gx, gi) => {
      box(gx + 50, 90, 60, 32, 'CPU', '#3b82f6');
      box(gx + 10, 150, 60, 40, 'GPU', '#76b900');
      box(gx + 90, 150, 60, 40, 'GPU', '#76b900');
      box(gx + 90, 240, 60, 28, 'NIC', '#0891b2', 12);
      if (gi === 0) box(gx + 10, 240, 60, 28, 'DPU', '#65a30d', 12);
      else box(gx + 10, 240, 60, 28, 'HBM', '#7c3aed', 12);
    });
    g('rect', { x: 210 + ox, y: 90, width: 70, height: 200, rx: 8, class: 'node', style: 'stroke:var(--c-up);stroke-width:2' });
    ['Scale-up', '交換器', '', 'NVSwitch', 'UALink Sw', '(TPU 無:', '直連 Torus)'].forEach((t, i) =>
      g('text', { x: 245 + ox, y: 128 + i * 20, 'text-anchor': 'middle', 'font-size': i < 2 ? 13 : 10.5, 'font-weight': i < 2 ? 700 : 400, class: i < 2 ? '' : 'muted' }, t));
  });
  leafX.forEach(x => box(x - 50, 380, 100, 36, 'Leaf 交換器', '#0891b2', 12));
  spineX.forEach(x => box(x - 70, 460, 140, 36, 'Spine 交換器', '#0891b2', 12));
  box(20, 455, 230, 50, 'DPU → 儲存 / 前端網路', '#65a30d', 13);
  box(880, 455, 110, 46, '其他資料中心', '#be185d', 12);
  const lab = (x, y, t, c) => g('text', { x, y, 'font-size': 11.5, 'font-weight': 700, style: `fill:${c}` }, t);
  lab(48, 80, 'C2C：NVLink-C2C / Infinity Fabric / PCIe', C.d2d);
  lab(560, 80, '同一機櫃內 GPU 共享記憶體（load/store）', C.up);
  lab(230, 360, 'Scale-out：InfiniBand / 乙太網路（RoCE、UEC）', C.out);
  lab(700, 448, 'Scale-across', C.across);
})();

const LADDER = [
  { lv: 'L0', k: 'var(--c-d2d)', nm: '晶粒之間 Die-to-Die', sub: '同一個封裝裡，晶粒與晶粒、晶粒與 HBM', reach: '< 2 cm', bw: '數 TB/s', lat: '~ns',
    p: [
      ['UCIe', '開放標準（Intel 發起）', 'Chiplet 的「USB」：讓不同廠商的晶粒拼在一起。UCIe 3.0（2025）每通道 48/64 GT/s，支援 3D 堆疊。', '64 GT/s/lane'],
      ['NV-HBI', 'NVIDIA', 'Blackwell 兩顆光罩極限晶粒之間的介面，讓兩顆 die 對軟體而言就是一顆 GPU。', '10 TB/s'],
      ['Infinity Fabric AP + SoIC', 'AMD', 'XCD 運算晶粒以混合鍵合直接疊在 IOD 上（3D），IOD 之間再橫向互連（2.5D）。', '~17 TB/s'],
      ['HBM 介面', 'JEDEC', 'HBM4 把介面加寬到 2048 bit，單堆疊頻寬 2 TB/s 以上；中介層提供這些超密走線。', '2+ TB/s/stack'],
      ['BoW / 混合鍵合', 'OCP / TSMC SoIC', 'Bunch-of-Wires 是更簡單的平行介面；混合鍵合（Cu-Cu 直接鍵合）間距 <10µm，是 3D IC 的關鍵。', '<10 µm pitch'],
    ] },
  { lv: 'L1', k: '#ea580c', nm: '晶片對晶片 Chip-to-Chip', sub: '同一塊板子：CPU ↔ GPU、GPU ↔ 擴充記憶體', reach: '< 0.5 m', bw: '0.1–1.8 TB/s', lat: '~100 ns',
    p: [
      ['NVLink-C2C', 'NVIDIA', 'Grace/Vera CPU 與 GPU 之間的快取一致性連結，GPU 可以直接把 CPU 的 LPDDR 當成延伸記憶體。', '900 GB/s → 1.8 TB/s'],
      ['PCIe 6 / 7', 'PCI-SIG', '通用標準。PCIe 6 64 GT/s（PAM4），PCIe 7 規格 2025 發布 128 GT/s。', 'x16: 256–512 GB/s'],
      ['CXL 3.x / 4.0', 'CXL 聯盟', '跑在 PCIe 實體層上的記憶體一致性協定，可做記憶體擴充與記憶體池化（memory pooling）。', '記憶體池化'],
      ['Infinity Fabric', 'AMD', 'EPYC 與 Instinct 之間、以及早期 MI300 8 卡之間的互連。', ''],
    ] },
  { lv: 'L2', k: 'var(--c-up)', nm: 'Scale-up 機櫃內', sub: '幾十到上千顆 GPU 變成「一顆超大 GPU」，共享記憶體位址', reach: '< 5 m（銅）', bw: '1–3.6 TB/s / GPU', lat: '< 1 µs',
    p: [
      ['NVLink + NVSwitch', 'NVIDIA', '每顆 GPU 都接到 NVSwitch，任兩顆 GPU 都是一跳。NVL72：72 GPU、130 TB/s；NVLink 6（Rubin）翻倍。', '1.8 → 3.6 TB/s'],
      ['NVLink Fusion', 'NVIDIA', '2025 起開放授權：第三方 CPU（如 Qualcomm、Fujitsu）或客製 ASIC 也能接進 NVLink 機櫃。', '開放給夥伴'],
      ['UALink', 'UALink 聯盟（AMD、Intel、Google、Meta、微軟…）', 'NVLink 的開放替代方案。1.0 規格（2025/4）：每通道 200 Gb/s，單網域最多 1,024 顆加速器，記憶體語意。', '200G/lane'],
      ['ICI', 'Google', 'TPU 晶片間互連，不用交換晶片，TPU 直接接成 3D Torus；機櫃之外用 OCS 光路交換。', '1.2 TB/s / chip'],
      ['SUE / ESUN', 'Broadcom / OCP', '「用乙太網路做 scale-up」路線：Broadcom Scale-Up Ethernet、OCP 的 ESUN 工作組（2025）。Tomahawk Ultra 低延遲交換器。', '乙太網路 scale-up'],
    ] },
  { lv: 'L3', k: 'var(--c-out)', nm: 'Scale-out 機櫃之間', sub: '成千上萬個機櫃組成訓練叢集，靠 NIC + 交換器', reach: '數百 m – 2 km（光）', bw: '400G–1.6T / NIC', lat: '~2–10 µs',
    p: [
      ['InfiniBand', 'NVIDIA（Mellanox）', 'HPC 傳統王者：原生 RDMA、無損、超低延遲。Quantum-X800 交換器 800 Gb/s，並有 CPO 版本。', 'XDR 800G'],
      ['Spectrum-X 乙太網路', 'NVIDIA', '把 InfiniBand 的擁塞控制、自適應路由搬到乙太網路，搭配 SuperNIC（ConnectX-8/9）。', '800G → 1.6T'],
      ['UEC 超乙太網路', 'UEC 聯盟（AMD、Broadcom、Meta、微軟…）', 'UEC 1.0（2025/6）：重新設計傳輸層（封包噴灑、多路徑、選擇性重傳），讓標準乙太網路跑 AI 也不輸 InfiniBand。', 'UEC 1.0'],
      ['Pensando Pollara / Vulcano', 'AMD', '全球首批 UEC-ready AI NIC：Pollara 400G（2025）、Vulcano 800G（2026，同時支援 UALink）。', '400G → 800G'],
      ['Jupiter + OCS', 'Google', 'Google 自家資料中心網路，用 MEMS 光路交換器取代傳統 spine，可依工作負載動態重組拓撲。', '可重構'],
    ] },
  { lv: 'L4', k: 'var(--c-across)', nm: 'Scale-across 跨資料中心', sub: '單一園區電力不夠，把多座資料中心當成一台電腦', reach: '10 – 1000+ km', bw: 'Pb/s 級總量', lat: 'ms',
    p: [
      ['Spectrum-XGS', 'NVIDIA', '2025 推出：距離感知的擁塞控制，讓分散在不同城市的資料中心能一起訓練。', '跨園區'],
      ['相干光 DCI', '產業標準', '800ZR / 1.6T ZR 相干光模組，透過光纖在城市間傳輸。', '800ZR'],
      ['Multislice / Pathways', 'Google', '軟體層讓一個訓練任務跨多個 TPU Pod 甚至多個資料中心。', ''],
    ] },
];
const ladder = $('#ladder');
LADDER.forEach((r, i) => {
  const d = el('details', 'rung'); if (i === 2) d.open = true;
  d.style.setProperty('--k', r.k);
  d.innerHTML = `<summary><span class="lv">${r.lv}</span><span class="nm">${r.nm}<small>${r.sub}</small></span>
    <span class="meta"><span>距離<b>${r.reach}</b></span><span>頻寬<b>${r.bw}</b></span><span>延遲<b>${r.lat}</b></span></span></summary>
    <div class="body">${r.p.map(p => `<div class="proto"><h6>${p[0]}</h6><div class="who">${p[1]}</div><p>${p[2]}</p>${p[3] ? `<div class="bw">${p[3]}</div>` : ''}</div>`).join('')}</div>`;
  ladder.appendChild(d);
});

const MEDIA = [
  ['銅 DAC', '現在', '被動銅纜，最便宜、零功耗；224G 時代只剩 1–2 公尺，所以 NVL72 要把 GPU 擠在同一櫃。', 0],
  ['AEC 主動銅纜', '現在', '線材內加 retimer 晶片延長距離到 ~7 m，機櫃之間短連接常用。', 0],
  ['可插拔光模組', '現在', '800G / 1.6T DSP 光模組，scale-out 主力；但功耗與成本隨速度暴增。', 1],
  ['LPO / LRO', '2025–', '拿掉（或減半）模組內的 DSP，由交換器 SerDes 直接驅動，省約 30–50% 功耗。', 1],
  ['CPO 共同封裝光學', '2026–', '光引擎直接放進交換器 / GPU 封裝，電訊號只走幾毫米。NVIDIA Quantum-X / Spectrum-X Photonics、Broadcom Bailly / Davisson。', 1],
  ['OCS 光路交換', 'Google 已大規模部署', '用 MEMS 微鏡直接轉向光束，不做光電轉換，近乎零延遲、與速率無關。', 1],
  ['光學 I/O 晶粒', '願景', '光直接從晶粒出來（Ayar Labs、Lightmatter Passage、Celestial AI），連 scale-up 都走光。', 1],
];
const mr = $('#mediaRow');
MEDIA.forEach(m => { const d = el('div', 'media' + (m[3] ? ' optic' : '')); d.innerHTML = `<div class="yr">${m[1]}</div><h6>${m[0]}</h6><p>${m[2]}</p><div class="bar"></div>`; mr.appendChild(d); });

/* =========================================================
 * 3. 3D EXPLODED VIEWER
 * ========================================================= */
const C = { sub: '#2b3240', int: '#a3acb7', base: '#b98a4e', hbm: '#7c5cd6', nv: '#6ea800', amd: '#d6312c', gg: '#3d7be8',
  opt: '#f59e0b', sram: '#14b8a6', cpu: '#3b82f6', nic: '#0ea5e9', dpu: '#84cc16', sw: '#a855f7', rack: '#475569', pwr: '#eab308', cool: '#38bdf8', floor: '#1f2937', light: '#e5e7eb' };
const B = (x, y, w, d, h, c, label, tip, o) => Object.assign({ x, y, w, d, h, c, label, tip }, o || {});
const F = { future: true };
function grid(x0, y0, cols, rows, w, d, gx, gy, h, c, label, tip, o) {
  const a = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) a.push(B(x0 + q * (w + gx), y0 + r * (d + gy), w, d, h, c, label, tip, o));
  return a;
}
function at(xs, ys, w, d, h, c, label, tip, o) { const a = []; ys.forEach(y => xs.forEach(x => a.push(B(x, y, w, d, h, c, label, tip, o)))); return a; }

/* ---------- NVIDIA ---------- */
const NV_HX = [40, 88, 330, 378], NV_HY = [60, 150, 240, 330];
const NV_DIES = [[140, 60], [234, 60], [140, 235], [234, 235]];
const nvPackage = {
  title: 'Rubin Ultra / Feynman 級 GPU 封裝', gap: 62, packed: true,
  intro: 'NVIDIA 的封裝願景：在 CoWoS-L 上放越來越多光罩極限的 GPU 晶粒與 HBM，HBM 底層改成客製邏輯（cHBM），上方開始 3D 堆疊，邊緣用 CPO 直接出光。',
  layers: [
    { n: '載板 Substrate', tag: 'mix', z0: 0, desc: '封裝最底層，把晶片上數萬個微凸塊扇出到主機板，並承載上千瓦的電流。目前用 ABF 有機載板；封裝越做越大（CoWoS 往 9 倍光罩以上），下一步是更平整、可做更大尺寸的「玻璃基板」與面板級封裝（CoPoS）。', specs: ['ABF 有機載板', '→ 玻璃基板', '背面供電 BSPDN'],
      items: [B(10, 10, 440, 440, 10, C.sub, '有機載板 → 玻璃基板', '封裝基板：今天是 ABF 有機載板，願景是玻璃核心基板')] },
    { n: 'CoWoS-L 中介層 + LSI 矽橋', tag: 'now', z0: 10, desc: '台積電 CoWoS-L：用 RDL 重佈線層 + 局部矽橋（LSI）取代整片矽中介層，才能做到超過光罩尺寸數倍的面積。Blackwell 2 顆 GPU 晶粒 + 8 顆 HBM；Rubin Ultra 擴大到 4 顆 GPU 晶粒 + 16 顆 HBM。', specs: ['CoWoS-L', 'LSI 局部矽橋', '>5× 光罩'],
      items: [B(30, 40, 400, 380, 6, C.int, 'CoWoS-L 中介層', '中介層：晶粒與 HBM 之間的超高密度佈線'),
        ...at([124, 314], [95, 185, 275, 365], 22, 14, 3, C.light, '', 'LSI 局部矽橋：只在需要超密佈線的地方嵌入一小塊矽', { z: 6 })] },
    { n: 'cHBM 客製化 Base Die', tag: 'future', z0: 16, desc: 'HBM4 起，HBM 最底層的 base die 改用台積電邏輯製程（12nm / 3nm 級）製造，客戶可以放入自己的邏輯：記憶體控制器、協定轉換、甚至近記憶體運算。報導指出 NVIDIA 規劃在 Rubin Ultra 之後採用自研的 HBM base die。', specs: ['HBM4: 2048-bit', '邏輯製程 base die', '可放 PIM 運算'],
      items: at(NV_HX, NV_HY, 42, 70, 5, C.base, '', 'cHBM base die：用邏輯製程做的 HBM 底層，可放客製邏輯', F) },
    { n: 'GPU 運算晶粒 ×4', tag: 'mix', z0: 16, desc: 'Rubin Ultra（2027）：單封裝 4 顆光罩尺寸 GPU 晶粒，以 NV-HBI 介面縫合，對軟體而言就是一顆 GPU，FP4 約 100 PFLOPS。Blackwell 是 2 顆晶粒、NV-HBI 10 TB/s。', specs: ['TSMC 3nm 級', 'NV-HBI ≥10 TB/s', '~100 PF FP4 / 封裝'],
      items: [...NV_DIES.map(([x, y]) => B(x, y, 88, 165, 12, C.nv, 'GPU 晶粒', 'Rubin Ultra GPU 晶粒（光罩極限尺寸）')),
        B(226, 60, 10, 340, 13, C.light, '', 'NV-HBI 晶粒間高頻寬介面'), B(140, 226, 182, 8, 13, C.light, '', 'NV-HBI 晶粒間高頻寬介面')] },
    { n: 'HBM4 / HBM4E 堆疊 ×16', tag: 'mix', z0: 21, desc: 'HBM 是用 TSV 把 12–16 層 DRAM 垂直疊起來的高頻寬記憶體。Rubin（2026）每 GPU 288 GB HBM4、約 20 TB/s 級；Rubin Ultra（2027）每封裝 16 顆 HBM4E、約 1 TB。', specs: ['Rubin: 288 GB HBM4', 'Rubin Ultra: ~1 TB HBM4E', '12–16 Hi'],
      items: at(NV_HX, NV_HY, 42, 70, 26, C.hbm, 'HBM4E', 'HBM4E 堆疊：12–16 層 DRAM + TSV') },
    { n: '3D 堆疊 SRAM / 邏輯', tag: 'future', z0: 28, desc: '把快取 SRAM 或 I/O 邏輯用 SoIC 混合鍵合直接疊在運算晶粒上方（類似 AMD 3D V-Cache），讓寶貴的 N2/A16 面積全部留給 Tensor Core。業界普遍預期 Feynman（2028）世代會導入更多 3D 堆疊。', specs: ['SoIC 混合鍵合', 'Feynman 世代'],
      items: NV_DIES.map(([x, y]) => B(x + 10, y + 20, 68, 125, 6, C.sram, '3D SRAM', '3D 堆疊 SRAM / 邏輯晶粒（願景）', F)) },
    { n: 'CPO 共同封裝光學', tag: 'future', z0: 10, desc: '把矽光子光引擎（台積電 COUPE）直接放進封裝，電訊號只走幾毫米就轉成光，省掉長距離 SerDes 與可插拔光模組，能效約 3.5 倍。NVIDIA 先在 Quantum-X / Spectrum-X Photonics 交換器導入，GPU 端 NVLink 走光是更後面的願景。', specs: ['TSMC COUPE', '1.6T / 埠', '~3.5× 能效'],
      items: [...at([60, 200, 340], [14], 60, 22, 8, C.opt, 'CPO', '光引擎（願景）：NVLink / 網路直接出光', F), ...at([60, 200, 340], [424], 60, 22, 8, C.opt, 'CPO', '光引擎（願景）', F)] },
  ] };

const nvSystem = {
  title: 'NVIDIA：從托盤到 AI 工廠', gap: 120,
  intro: 'NVIDIA 的願景是「AI 工廠」：自己做 CPU、GPU、DPU、NIC、交換器、機櫃參考設計與 CUDA 軟體，一路賣到 GW 級資料中心。由下往上：工廠 → 機櫃 → NVLink 交換 → 運算托盤。',
  layers: [
    { n: 'AI 工廠 / SuperPOD', tag: 'mix', desc: '數百到數萬個機櫃組成 AI 工廠。機櫃之間用 Spectrum-X 乙太網路或 Quantum InfiniBand 做 scale-out（CPO 光學交換器 2026 起量產）；Spectrum-XGS 把多座資料中心串成一座；BlueField-4 管儲存與 KV cache；NVQLink 把量子處理器 QPU 接到 GPU 超級電腦做即時量子糾錯。', specs: ['GW 級', 'Spectrum-X / Quantum-X Photonics', 'Spectrum-XGS', 'NVQLink → QPU'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', 'AI 工廠樓板'), ...grid(30, 40, 7, 4, 40, 48, 12, 22, 34, C.nv, 'NVL', 'Vera Rubin / Kyber 機櫃'),
        B(400, 40, 36, 120, 30, C.opt, 'CPO', 'Spectrum-X / Quantum-X Photonics CPO 交換器'), B(400, 180, 36, 120, 30, C.opt, 'CPO', 'Spectrum-X / Quantum-X Photonics CPO 交換器'),
        B(30, 330, 120, 90, 24, C.dpu, 'BlueField-4 儲存', 'BlueField-4 DPU 驅動的儲存 / KV-cache 層'),
        B(170, 330, 110, 90, 24, '#be185d', 'Spectrum-XGS', 'Spectrum-XGS：跨資料中心 scale-across'),
        B(300, 330, 130, 90, 30, '#ec4899', 'QPU', 'NVQLink + CUDA-Q：把量子處理器接上 GPU（願景）', F)] },
    { n: 'Kyber 機櫃 · Rubin Ultra NVL576', tag: 'future', desc: '2027 年的 Kyber 機櫃：運算刀片改成垂直插入，4 個「艙」共 144 個 GPU 封裝（576 顆 GPU 晶粒），以 PCB 中背板取代 NVL72 背後約 5,000 條銅纜；單櫃約 600 kW，改用 800V 直流供電。目前量產的是 Oberon 機櫃（GB200/GB300 NVL72、Vera Rubin NVL144）。', specs: ['576 GPU 晶粒', '~600 kW', '800V HVDC', '~15 EF FP4'],
      items: [B(50, 120, 360, 230, 6, C.rack, '', 'Kyber 機櫃底座'),
        ...[0, 1, 2, 3].flatMap(cn => grid(62 + cn * 86, 135, 9, 1, 5, 110, 3.5, 0, 72, C.nv, '', `運算艙 ${cn + 1}：垂直插入的運算刀片`, F)),
        B(60, 252, 342, 8, 72, C.light, '', 'PCB 中背板：取代銅纜的 NVLink 走線', F),
        ...grid(62, 268, 4, 1, 78, 70, 8, 0, 50, C.sw, 'NVLink Sw', 'NVLink 交換刀片', F),
        B(418, 120, 32, 230, 80, C.pwr, '800V', '800V HVDC 供電側櫃', F), B(10, 120, 32, 230, 60, C.cool, 'CDU', '液冷分配單元 CDU')] },
    { n: 'NVLink Switch 托盤', tag: 'mix', desc: 'NVLink 是 NVIDIA 的 scale-up 網路：機櫃內每顆 GPU 以 NVLink 連到 NVSwitch，所有 GPU 共享記憶體位址，像一顆巨大 GPU。NVLink 5 每 GPU 1.8 TB/s（NVL72 合計 130 TB/s）；NVLink 6 加倍到 3.6 TB/s（NVL144 合計 260 TB/s）。NVLink Fusion 讓第三方 CPU / ASIC 也能接上。', specs: ['NVLink 6: 3.6 TB/s / GPU', 'NVL144: 260 TB/s', 'NVLink Fusion'],
      items: [B(40, 120, 380, 220, 5, '#334155', '', 'NVLink Switch 托盤'), B(110, 170, 90, 90, 12, C.sw, 'NVSwitch', 'NVLink Switch ASIC'), B(260, 170, 90, 90, 12, C.sw, 'NVSwitch', 'NVLink Switch ASIC'),
        ...grid(56, 300, 12, 1, 22, 28, 7, 0, 16, C.light, '', 'NVLink 纜線匣連接器（往機櫃背板）')] },
    { n: 'Vera Rubin 運算托盤', tag: 'now', desc: 'Vera Rubin NVL144（2026 下半年）每個運算托盤：2 顆 Vera CPU（88 核自研 Arm）+ 4 顆 Rubin GPU，CPU↔GPU 走 NVLink-C2C；8 張 ConnectX-9 1.6T SuperNIC 做 scale-out，BlueField-4 DPU 管儲存與安全。延伸方向：搭配 Rubin CPX（GDDR7，專做長上下文 prefill），以及 HBF 這類大容量記憶體層。', specs: ['2× Vera + 4× Rubin', 'ConnectX-9 1.6T ×8', 'BlueField-4', '全液冷'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', '運算托盤 PCB'),
        ...at([60, 160, 260, 340], [120], 80, 80, 12, C.nv, 'Rubin', 'Rubin GPU（HBM4 288 GB）').slice(0, 4).map((b, i) => Object.assign(b, { x: [50, 140, 250, 340][i] })),
        B(80, 225, 70, 60, 9, C.cpu, 'Vera', 'Vera CPU：88 核 Olympus，NVLink-C2C 連 GPU'), B(300, 225, 70, 60, 9, C.cpu, 'Vera', 'Vera CPU'),
        B(160, 225, 30, 60, 5, '#64748b', '', 'SOCAMM LPDDR5X 記憶體模組'), B(260, 225, 30, 60, 5, '#64748b', '', 'SOCAMM LPDDR5X 記憶體模組'),
        ...grid(45, 340, 8, 1, 34, 26, 12, 0, 8, C.nic, 'CX9', 'ConnectX-9 1.6T SuperNIC'),
        B(200, 225, 50, 60, 9, C.dpu, 'BF-4', 'BlueField-4 DPU'),
        ...grid(50, 88, 4, 1, 80, 16, 12, 0, 14, C.sw, '', 'NVLink 連接器（往 NVSwitch 托盤）'),
        B(385, 225, 40, 40, 8, '#f97316', 'CPX', 'Rubin CPX：GDDR7 的 prefill 加速器（可選）', F), B(385, 275, 40, 40, 8, '#06b6d4', 'HBF', 'HBF 高頻寬快閃：容量型記憶體層（願景）', F)] },
  ] };

/* ---------- AMD ---------- */
const A_HX = [40, 84, 336, 380], A_HY = [55, 175, 295];
const A_IOD = [[130, 50], [130, 232]];
const A_XCD = [[138, 58], [230, 58], [138, 140], [230, 140], [138, 240], [230, 240], [138, 322], [230, 322]];
const amdPackage = {
  title: 'MI400 / MI500 級 3.5D 封裝', gap: 56, packed: true,
  intro: 'AMD 是 chiplet 與 3.5D 封裝的先行者：底層「主動式」IOD 晶粒，上方用混合鍵合疊運算晶粒（XCD），周圍放 HBM——2.5D + 3D = 3.5D。願景是再疊 SRAM、讓 HBM 底層客製化，並以 CPO 出光。',
  layers: [
    { n: '有機載板', tag: 'now', z0: 0, desc: '封裝基板，負責扇出訊號與供電。', specs: ['ABF', '→ 玻璃基板（願景）'], items: [B(10, 10, 440, 440, 10, C.sub, '有機載板', '封裝基板')] },
    { n: '中介層（2.5D）', tag: 'now', z0: 10, desc: 'MI300 / MI355X 使用台積電 CoWoS-S 矽中介層，負責 IOD 與 HBM 之間的超密佈線，這是「2.5D」的部分。', specs: ['CoWoS-S', '2.5D'], items: [B(30, 40, 400, 380, 6, C.int, '矽中介層', '2.5D 矽中介層')] },
    { n: '主動式 IOD 基底晶粒', tag: 'now', z0: 16, desc: '底層的 I/O Die 是「主動」的：內含 Infinity Fabric、Infinity Cache（256 MB 級）、HBM 控制器與 PHY。兩顆 IOD 之間以超高頻寬 Infinity Fabric AP 互連，對軟體呈現單一 GPU。', specs: ['Infinity Cache', 'Infinity Fabric AP', 'HBM PHY'],
      items: A_IOD.map(([x, y]) => B(x, y, 200, 178, 8, C.base, 'IOD', '主動式 I/O 基底晶粒（Infinity Fabric + Infinity Cache）')) },
    { n: 'XCD 運算晶粒 ×8（3D 混合鍵合）', tag: 'now', z0: 24, desc: 'CDNA 運算晶粒用台積電 SoIC 混合鍵合直接疊在 IOD 上——這就是「3D」部分。MI355X：8 顆 XCD、N3P、支援 FP4/FP6；MI450 系列：更先進製程（報導為 2nm），每 GPU FP4 約 40 PFLOPS。', specs: ['SoIC 混合鍵合', 'MI355X: N3P', 'MI450: ~40 PF FP4'],
      items: A_XCD.map(([x, y]) => B(x, y, 92, 80, 8, C.amd, 'XCD', 'CDNA 運算晶粒（Accelerator Complex Die）')) },
    { n: 'cHBM / HBM-PIM 底層', tag: 'future', z0: 16, desc: 'AMD 曾與三星用 MI100 + HBM-PIM 做實驗，在記憶體內完成部分運算。HBM4 的邏輯 base die 讓客製化 HBM（cHBM）與 PIM 更可行——這是研究與願景。', specs: ['HBM4 邏輯 base die', 'PIM 研究'],
      items: at(A_HX, A_HY, 40, 110, 5, C.base, '', 'cHBM / PIM base die（願景）', F) },
    { n: 'HBM4 堆疊 ×12', tag: 'now', z0: 21, desc: 'MI450 系列 432 GB HBM4、19.6 TB/s。AMD 長期策略是「記憶體容量比對手大」，讓單顆 GPU 放得下更大的模型或更多 KV cache。MI355X 是 288 GB HBM3E。', specs: ['432 GB', '19.6 TB/s', 'HBM4'],
      items: at(A_HX, A_HY, 40, 110, 30, C.hbm, 'HBM4', 'HBM4 12-Hi 堆疊') },
    { n: '堆疊 SRAM（3D V-Cache 式）', tag: 'future', z0: 32, desc: 'AMD 在 EPYC / Ryzen 已量產 3D V-Cache；把同樣技術用到 Instinct 上擴大片上快取是自然延伸（願景）。', specs: ['3D V-Cache 技術', '願景'],
      items: A_XCD.map(([x, y]) => B(x + 10, y + 10, 72, 60, 5, C.sram, 'SRAM', '3D 堆疊 SRAM（願景）', F)) },
    { n: 'CPO 光學（Enosemi）', tag: 'future', z0: 10, desc: 'AMD 2025 年收購矽光子新創 Enosemi，布局共同封裝光學；未來 UALink / UEC 鏈路可以直接從封裝出光。', specs: ['收購 Enosemi', 'UALink / UEC 出光'],
      items: [...at([80, 200, 320], [14], 60, 22, 8, C.opt, 'CPO', '光引擎（願景）', F), ...at([80, 200, 320], [424], 60, 22, 8, C.opt, 'CPO', '光引擎（願景）', F)] },
  ] };

const amdSystem = {
  title: 'AMD：Helios 與開放生態', gap: 120,
  intro: 'AMD 的願景是「開放」：GPU（Instinct）+ CPU（EPYC）+ NIC/DPU（Pensando）+ 機櫃（ZT Systems）全套供應，但每一層都用開放標準——UALink、UEC 乙太網路、OCP 機櫃、ROCm 開源軟體。',
  layers: [
    { n: 'AI 叢集（UEC 乙太網路）', tag: 'mix', desc: '機櫃之間全部走標準乙太網路 + UEC 1.0 傳輸協定：封包噴灑、多路徑、硬體擁塞控制，目標是效能對標 InfiniBand 但保持開放、多供應商。OpenAI（6 GW 合作）、Oracle、Meta 等是 MI450 / Helios 早期客戶。AMD 也與 IBM 合作「以量子為中心的超級運算」。', specs: ['UEC 1.0', 'Vulcano 800G', 'OpenAI 6 GW', 'IBM 量子合作'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'), ...grid(30, 40, 6, 4, 50, 46, 10, 22, 34, C.amd, 'Helios', 'Helios 機櫃'),
        B(400, 40, 36, 260, 30, C.opt, 'UEC', 'UEC 乙太網路 scale-out 交換器（Broadcom Tomahawk 6 等）'),
        B(30, 330, 120, 90, 24, C.dpu, 'Salina DPU', 'Pensando Salina DPU：前端網路與儲存'),
        B(170, 330, 120, 90, 40, '#fb7185', 'MI500 櫃', 'MI500 機櫃（2027 路線圖）', F), B(310, 330, 120, 90, 30, '#ec4899', 'QPU', 'IBM 量子處理器協作（願景）', F)] },
    { n: 'Helios 機櫃 · 72× MI450', tag: 'mix', desc: '2026 年 AMD 第一個整櫃方案 Helios（OCP Open Rack Wide 雙寬機櫃；機櫃設計能力來自收購 ZT Systems）：72 顆 MI450 GPU、31 TB HBM4、FP4 約 2.9 EF、scale-up 總頻寬 260 TB/s，全液冷。', specs: ['72 GPU', '31 TB HBM4', '~2.9 EF FP4', '260 TB/s scale-up'],
      items: [B(40, 120, 380, 220, 6, C.rack, '', 'Helios 雙寬機櫃底座'),
        ...Array.from({ length: 9 }, (_, i) => B(55, 140, 150, 170, 6, C.amd, i === 8 ? '運算托盤' : '', '運算托盤（1 CPU + 4 GPU）', { z: 6 + i * 9 })),
        ...Array.from({ length: 6 }, (_, i) => B(214, 140, 32, 170, 9, C.sw, i === 5 ? 'Sw' : '', 'UALink（over Ethernet）scale-up 交換托盤', { z: 6 + i * 13 })),
        ...Array.from({ length: 9 }, (_, i) => B(255, 140, 150, 170, 6, C.amd, i === 8 ? '運算托盤' : '', '運算托盤（1 CPU + 4 GPU）', { z: 6 + i * 9 })),
        B(55, 318, 350, 16, 14, C.cool, '', '液冷歧管'), B(55, 140, 350, 170, 6, C.pwr, '電源層', '電源 shelf', { z: 92 })] },
    { n: 'UALink Scale-up 交換', tag: 'mix', desc: 'Helios 用「UALink over Ethernet」（UALoE）：GPU 端說 UALink 協定，先跑在乙太網路交換晶片上；等原生 UALink 交換器（Astera Labs、Marvell 等）成熟再切換。UALink 1.0 支援記憶體語意、單網域最多 1,024 顆加速器、每通道 200 Gb/s。', specs: ['UALink 1.0', '200G / lane', '≤1,024 加速器', 'UALoE'],
      items: [B(40, 120, 380, 220, 5, '#334155', '', '交換托盤'), B(110, 170, 90, 90, 12, C.sw, 'UALink', 'UALink / 乙太網路交換晶片'), B(260, 170, 90, 90, 12, C.sw, 'UALink', 'UALink / 乙太網路交換晶片'),
        ...grid(56, 300, 12, 1, 22, 28, 7, 0, 16, C.light, '', '前面板 / 背板連接器')] },
    { n: 'Helios 運算托盤', tag: 'now', desc: '每個托盤：1 顆 EPYC「Venice」（Zen 6、2nm、最高 256 核）+ 4 顆 MI450 GPU + Pensando「Vulcano」800G AI NIC（同時支援 UEC 與 UALink）。CPU 與 GPU 之間走 PCIe 6 / Infinity Fabric。', specs: ['1× Venice + 4× MI450', 'Vulcano 800G', 'PCIe 6'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', '運算托盤 PCB'),
        ...[50, 145, 250, 345].map(x => B(x, 115, 80, 85, 12, C.amd, 'MI450', 'Instinct MI450：432 GB HBM4')),
        B(180, 225, 100, 70, 9, C.cpu, 'Venice', 'EPYC Venice（Zen 6）主控 CPU'),
        ...[50, 145, 250, 345].map(x => B(x, 320, 80, 30, 8, C.nic, 'Vulcano', 'Pensando Vulcano 800G AI NIC（UEC）')),
        ...grid(50, 88, 4, 1, 80, 16, 15, 0, 14, C.sw, '', 'UALink 連接器'), B(60, 225, 90, 70, 6, '#64748b', 'DDR5', 'CPU 記憶體')] },
  ] };

/* ---------- GOOGLE ---------- */
const G_HX = [55, 100, 320, 365], G_HY = [75, 235];
const G_DIES = [[150, 70], [150, 235]];
const ggPackage = {
  title: 'Ironwood（TPU v7）→ 次世代 TPU 封裝', gap: 60, packed: true,
  intro: 'Google TPU 的封裝相對「樸素」：兩顆 TensorCore 晶粒 + 8 顆 HBM。它的強項不在單顆晶片，而在脈動陣列的能效、晶片直連的 ICI，以及光路交換組成的超大 Pod。',
  layers: [
    { n: '載板', tag: 'now', z0: 0, desc: '封裝基板。', specs: ['ABF'], items: [B(10, 10, 440, 440, 10, C.sub, '載板', '封裝基板')] },
    { n: 'CoWoS 中介層', tag: 'now', z0: 10, desc: 'TPU 同樣使用台積電 CoWoS 2.5D 封裝，把 TensorCore 晶粒與 HBM 放在一起。', specs: ['CoWoS'], items: [B(40, 60, 380, 340, 6, C.int, 'CoWoS 中介層', '2.5D 中介層')] },
    { n: 'cHBM 客製 base die', tag: 'future', z0: 16, desc: '次世代 TPU（傳由 Broadcom、聯發科分別協助設計）預期導入 HBM4 與客製 base die，把部分控制邏輯下放到記憶體底層。（推測 / 願景）', specs: ['HBM4', '推測'],
      items: at(G_HX, G_HY, 40, 150, 5, C.base, '', 'cHBM base die（願景）', F) },
    { n: 'TensorCore 晶粒 ×2', tag: 'now', z0: 16, desc: 'Ironwood（TPU v7，2025 GA）是 Google 第一顆雙晶粒 TPU：兩顆 TensorCore 晶粒以 D2D 相連。每顆晶片 FP8 約 4,614 TFLOPS，是第一顆主打「推論時代」的 TPU。', specs: ['4.6 PF FP8', '雙晶粒', '推論優先'],
      items: [...G_DIES.map(([x, y]) => B(x, y, 160, 155, 10, C.gg, '', 'TensorCore 晶粒')), B(150, 226, 160, 8, 11, C.light, '', 'D2D 晶粒間互連')] },
    { n: 'MXU 脈動陣列 + SparseCore', tag: 'now', z0: 26, desc: 'TPU 的心臟：MXU 是 256×256 的脈動陣列，權重先載入陣列，資料像波浪一格一格流過，每格只做乘加並傳給鄰居，幾乎不用讀寫暫存器。SparseCore 專門加速推薦系統與 MoE 的稀疏 embedding 查表。', specs: ['MXU 256×256', 'SparseCore', 'bf16 / FP8'],
      items: G_DIES.flatMap(([x, y]) => [
        ...at([x + 8, x + 86], [y + 10, y + 70], 66, 54, 4, '#1d4ed8', 'MXU', 'MXU：256×256 脈動陣列'),
        B(x + 8, y + 132, 144, 16, 4, '#06b6d4', 'SparseCore', 'SparseCore：稀疏 embedding 加速')]) },
    { n: 'HBM3E ×8', tag: 'now', z0: 21, desc: 'Ironwood 每顆 192 GB HBM3E、7.37 TB/s，是 Trillium 的 6 倍容量；整個 Superpod 共 1.77 PB 可共享的 HBM。', specs: ['192 GB', '7.37 TB/s'],
      items: at(G_HX, G_HY, 40, 150, 26, C.hbm, 'HBM3E', 'HBM3E 堆疊') },
    { n: 'ICI 介面 → 光學', tag: 'mix', z0: 10, desc: 'ICI（Inter-Chip Interconnect）是 TPU 專屬 scale-up 網路，每顆約 1.2 TB/s 雙向。TPU 之間直接接成 3D Torus，不需要交換晶片；機櫃之外交給 OCS 光路交換。光引擎再往晶片靠近（CPO）是自然方向。', specs: ['ICI ~1.2 TB/s', '3D Torus', 'CPO（願景）'],
      items: [...at([70, 330], [22], 60, 26, 8, '#94a3b8', 'ICI', 'ICI SerDes（電）'), ...at([200], [22], 60, 26, 8, C.opt, 'CPO', '光學 ICI（願景）', F),
        ...at([70, 330], [412], 60, 26, 8, '#94a3b8', 'ICI', 'ICI SerDes（電）'), ...at([200], [412], 60, 26, 8, C.opt, 'CPO', '光學 ICI（願景）', F)] },
  ] };

const ggSystem = {
  title: 'Google：從 TPU 托盤到多 Pod', gap: 125,
  intro: 'Google 的願景是「整個資料中心是一台電腦」：TPU、主機 CPU（Axion）、網路（Jupiter + OCS）、液冷、編譯器（XLA）與模型（Gemini）一起協同設計。2025 起 TPU 也開始對外大規模供應（如 Anthropic 最高 100 萬顆 TPU 的合作）。',
  layers: [
    { n: 'Jupiter 網路 / 多 Pod', tag: 'mix', desc: 'Google 用 Jupiter 資料中心網路 + OCS 光路交換連接多個 Pod，Pathways / Multislice 讓單一訓練任務擴展到數十萬顆 TPU。主機 CPU 逐步換成自研 Arm「Axion」。Google Quantum AI 的 Willow 量子晶片則是更遠期的另一條運算路線。', specs: ['Jupiter DCN', 'OCS', 'Multislice', 'Axion'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...at([30, 240], [30, 200], 190, 150, 18, C.gg, 'TPU Pod', 'Ironwood Superpod（9,216 TPU）'),
        B(30, 364, 300, 24, 26, C.opt, 'Jupiter + OCS', 'Jupiter 資料中心網路 + 光路交換'),
        B(30, 396, 300, 40, 20, C.cpu, 'Axion 主機', 'Axion Arm CPU 主機'),
        B(345, 364, 90, 72, 30, '#ec4899', 'Willow QPU', 'Google Quantum AI：Willow 量子晶片（遠期願景）', F)] },
    { n: 'Ironwood Superpod · 9,216 TPU', tag: 'now', desc: '144 個機櫃 × 64 顆 = 9,216 顆 TPU 組成一個 Superpod：FP8 42.5 EF、1.77 PB 共享 HBM。機櫃之間的 ICI 透過 OCS（MEMS 微鏡光路交換器）連接——可動態重組拓撲、繞過故障機櫃，並可切成不同大小的 slice 給不同客戶。', specs: ['9,216 TPU', '42.5 EF FP8', '1.77 PB HBM', 'OCS'],
      items: [B(30, 30, 400, 400, 4, '#1e293b', '', 'Superpod'),
        ...grid(60, 60, 12, 12, 24, 24, 4, 4, 18, C.gg, '', 'TPU 機櫃（64 顆）'),
        ...grid(60, 36, 6, 1, 52, 16, 4, 0, 26, C.opt, '', 'OCS 光路交換器'), ...grid(60, 408, 6, 1, 52, 16, 4, 0, 26, C.opt, '', 'OCS 光路交換器')] },
    { n: 'TPU 機櫃 · 4×4×4 立方', tag: 'now', desc: '一個機櫃 64 顆 TPU，排成 4×4×4 立方體：立方體內部用銅線 ICI 直連（每顆與 6 個鄰居相連），立方體的 6 個面再用光纖接到 OCS，組成更大的 3D Torus。這就是 TPU 不需要 NVSwitch 的原因。', specs: ['64 TPU', '銅線 ICI', '6 個鄰居', '3D Torus'],
      items: [B(110, 110, 240, 240, 4, C.rack, '', '機櫃底座'),
        ...[0, 1, 2, 3].flatMap(t => grid(122, 122, 4, 4, 42, 42, 12, 12, 14, C.gg, t === 3 ? 'TPU' : '', `TPU（第 ${t + 1} 層）`, { z: 4 + t * 24 })),
        B(360, 110, 26, 240, 90, C.opt, '', '往 OCS 的光纖（立方體的面）'), B(110, 360, 240, 26, 90, C.opt, '', '往 OCS 的光纖（立方體的面）')] },
    { n: 'TPU 托盤', tag: 'now', desc: '一個托盤 4 顆 TPU，液冷冷板；主機 CPU（Axion 或 x86）透過 PCIe 管理，TPU 之間的資料不經過 CPU，直接走 ICI。', specs: ['4 TPU / 托盤', '液冷', 'PCIe → 主機'],
      items: [B(40, 80, 380, 300, 5, '#334155', '', '托盤 PCB'), ...at([80, 250], [110, 230], 110, 100, 12, C.gg, 'Ironwood', 'Ironwood TPU'),
        ...grid(60, 344, 6, 1, 48, 22, 10, 0, 10, C.opt, 'ICI', 'ICI 連接埠（銅 / 光）'), B(380, 120, 30, 200, 8, C.cpu, 'Host', 'PCIe 往主機 CPU'),
        B(60, 90, 340, 10, 18, C.cool, '', '液冷管路')] },
  ] };

/* ---------- AGENT LAYER (CPU + memory) ---------- */
const tallRack = (x, y, w, d, n, c, label, tip, step = 9, th = 6) =>
  Array.from({ length: n }, (_, i) => B(x, y, w, d, th, c, i === n - 1 ? label : '', tip, { z: 4 + i * step }));

const nvAgent = {
  title: 'NVIDIA：Agent 時代的 CPU 與上下文記憶體', gap: 115,
  intro: 'Agent 不是只有 GPU 在「想」：每一步都要 CPU 去執行工具、跑程式沙盒、查資料庫，還要把越來越長的上下文（KV cache）存起來重複使用。NVIDIA 的答案：Vera CPU 可以單獨成櫃、CPU 與 GPU 用 NVLink-C2C 共享記憶體、BlueField-4 驅動的上下文記憶體儲存層。',
  layers: [
    { n: '上下文記憶體儲存層', tag: 'mix', desc: 'CES 2026 發表的 Inference Context Memory Storage：由 BlueField-4 驅動的儲存節點，把 KV cache 從 GPU HBM 卸載到整個 Pod 共享的快閃層。Agent 多輪對話、多次工具呼叫累積下來的上下文可以跨 GPU、跨回合重複使用，不必每次重算 prefill。HBF（高頻寬快閃）未來可能讓這一層更快。', specs: ['BlueField-4', 'Pod 共享 KV cache', 'Spectrum-X', 'HBF（願景）'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...grid(30, 40, 6, 3, 52, 60, 10, 24, 30, C.dpu, 'KV', 'BlueField-4 上下文記憶體儲存節點（NVMe 快閃）'),
        B(400, 40, 36, 230, 30, C.opt, 'Sw', 'Spectrum-X 乙太網路：GPU ↔ 儲存'),
        ...grid(30, 300, 4, 1, 80, 60, 14, 0, 24, '#06b6d4', 'HBF', 'HBF 高頻寬快閃層（願景）', F),
        B(30, 380, 400, 50, 16, '#64748b', '物件儲存 / 資料湖', '訓練資料、日誌、agent 長期記憶')] },
    { n: 'Vera CPU 機櫃（沙盒 / 工具 / RL 環境）', tag: 'mix', desc: 'Agent 與強化學習（RL）需要大量 CPU：執行模型寫出來的程式、開瀏覽器、呼叫 API、跑 RL 環境與評分器。GPU 如果等 CPU，就是在燒錢——所以 CPU:GPU 比例正在上升。NVIDIA 開始把 CPU 單獨成櫃供應：2026 年與 Meta 的合作包含首次大規模「只有 Grace」的部署，並規劃導入 Vera。', specs: ['CPU-only 機櫃', '程式沙盒 / 瀏覽器', 'RL 環境 rollout'],
      items: [B(30, 110, 400, 240, 5, C.rack, '', 'CPU 機櫃區'),
        ...tallRack(45, 130, 110, 200, 10, C.cpu, 'Vera 櫃', 'Vera CPU 運算托盤（純 CPU）'),
        ...tallRack(175, 130, 110, 200, 10, C.cpu, 'Vera 櫃', 'Vera CPU 運算托盤（純 CPU）'),
        ...tallRack(305, 130, 110, 200, 10, C.cpu, 'Vera 櫃', 'Vera CPU 運算托盤（純 CPU）')] },
    { n: 'Vera CPU 節點', tag: 'now', desc: 'Vera：88 個 NVIDIA 自研 Arm「Olympus」核心、176 執行緒，搭配 SOCAMM LPDDR5X（可更換的低功耗記憶體模組），記憶體可達 TB 級；網路走 ConnectX-9 SuperNIC，BlueField-4 負責隔離與安全，讓每個 agent 的沙盒彼此隔開。', specs: ['88 核 / 176 執行緒', 'SOCAMM LPDDR5X', 'TB 級記憶體', 'BlueField-4 隔離'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', 'CPU 節點 PCB'),
        B(70, 150, 110, 110, 12, C.cpu, 'Vera', 'Vera CPU（88 核 Olympus）'), B(280, 150, 110, 110, 12, C.cpu, 'Vera', 'Vera CPU'),
        ...grid(60, 100, 8, 1, 36, 30, 10, 0, 6, '#64748b', '', 'SOCAMM LPDDR5X 記憶體模組'),
        ...grid(60, 290, 8, 1, 36, 30, 10, 0, 6, '#64748b', '', 'SOCAMM LPDDR5X 記憶體模組'),
        B(195, 160, 70, 40, 8, C.nic, 'CX-9', 'ConnectX-9 SuperNIC'), B(195, 215, 70, 40, 8, C.dpu, 'BF-4', 'BlueField-4 DPU：零信任隔離、儲存卸載')] },
    { n: 'Superchip：CPU ↔ GPU 共享記憶體', tag: 'now', desc: 'Vera 與 Rubin 之間是 NVLink-C2C（1.8 TB/s，約 PCIe 6 的 7 倍），而且具快取一致性：GPU 可以直接把 CPU 那 TB 級的 LPDDR 當作第二層記憶體來放 KV cache，CPU 也能直接讀 GPU 的結果，工具呼叫的資料不用來回複製。', specs: ['NVLink-C2C 1.8 TB/s', '快取一致性', '統一位址空間'],
      items: [B(40, 100, 380, 260, 5, '#334155', '', 'Superchip 板'),
        B(180, 180, 100, 100, 12, C.cpu, 'Vera', 'Vera CPU'),
        B(60, 150, 100, 160, 14, C.nv, 'Rubin', 'Rubin GPU（HBM4 288 GB）'), B(300, 150, 100, 160, 14, C.nv, 'Rubin', 'Rubin GPU'),
        B(160, 222, 20, 16, 10, '#f97316', '', 'NVLink-C2C 1.8 TB/s（一致性）'), B(280, 222, 20, 16, 10, '#f97316', '', 'NVLink-C2C 1.8 TB/s（一致性）'),
        ...grid(180, 115, 4, 1, 22, 50, 4, 0, 6, '#64748b', '', 'LPDDR5X：GPU 可直接存取的第二層記憶體'),
        ...grid(180, 295, 4, 1, 22, 50, 4, 0, 6, '#64748b', '', 'LPDDR5X')] },
  ] };

const amdAgent = {
  title: 'AMD：EPYC + Instinct，CPU 與 GPU 都賣', gap: 115,
  intro: 'AMD 是唯一同時擁有頂級 x86 伺服器 CPU 和資料中心 GPU 的公司。Agent 推升 CPU 需求，對 AMD 是雙重利多；而 MI300A 已經證明 CPU 與 GPU 可以放進同一顆封裝、共用同一塊 HBM。',
  layers: [
    { n: '記憶體擴充與儲存層', tag: 'mix', desc: 'CXL 記憶體擴充 / 池化（EPYC 支援 CXL）讓 CPU 節點掛上更大的記憶體，放向量資料庫、上下文與 agent 長期記憶；Pensando Salina DPU 負責儲存與前端網路卸載。整櫃 CXL 記憶體池是下一步。', specs: ['CXL 記憶體池', 'Salina DPU', '向量資料庫'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...grid(30, 40, 4, 2, 80, 70, 14, 24, 28, C.hbm, 'CXL', 'CXL 記憶體池設備（願景 / 早期部署）', F),
        ...grid(30, 230, 4, 1, 80, 70, 14, 0, 26, C.dpu, '儲存', 'Salina DPU 驅動的儲存節點'),
        B(400, 40, 36, 260, 30, C.opt, 'UEC', 'UEC 乙太網路'),
        B(30, 330, 400, 90, 14, '#64748b', '物件儲存 / 資料湖', '資料、日誌、agent 長期記憶')] },
    { n: 'EPYC CPU 機櫃（沙盒 / 工具 / RL）', tag: 'mix', desc: 'AMD 指出 agentic AI 正推升伺服器 CPU 需求：每個 agent 都可能開出多個沙盒、容器與工具程序，RL 訓練更需要成千上萬個並行環境。高核心密度的 EPYC（Venice 最高 256 核）適合大量平行的小任務。', specs: ['高核心密度', '沙盒 / 容器', 'RL 環境'],
      items: [B(30, 110, 400, 240, 5, C.rack, '', 'CPU 機櫃區'),
        ...tallRack(45, 130, 110, 200, 10, C.cpu, 'EPYC 櫃', 'EPYC Venice CPU 伺服器'),
        ...tallRack(175, 130, 110, 200, 10, C.cpu, 'EPYC 櫃', 'EPYC Venice CPU 伺服器'),
        ...tallRack(305, 130, 110, 200, 10, C.cpu, 'EPYC 櫃', 'EPYC Venice CPU 伺服器')] },
    { n: 'EPYC Venice 節點', tag: 'now', desc: '2 顆 Venice（Zen 6、2nm，最高 256 核）：大量 DDR5 / MRDIMM 記憶體通道、CXL 記憶體擴充，以 Pollara / Vulcano NIC 連網；SEV-SNP 機密運算讓不同租戶的 agent 在硬體層級彼此隔離。', specs: ['Zen 6 / 2nm', '最高 256 核', 'DDR5 / MRDIMM', 'SEV-SNP'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', 'CPU 節點 PCB'),
        B(70, 160, 110, 110, 12, C.cpu, 'Venice', 'EPYC Venice'), B(280, 160, 110, 110, 12, C.cpu, 'Venice', 'EPYC Venice'),
        ...grid(50, 95, 16, 1, 18, 50, 4.5, 0, 14, '#64748b', '', 'DDR5 / MRDIMM'),
        ...grid(50, 300, 4, 1, 50, 40, 10, 0, 10, C.hbm, 'CXL', 'CXL 記憶體擴充模組'),
        B(300, 300, 100, 40, 8, C.nic, 'Vulcano', 'Pensando NIC'), B(195, 190, 70, 50, 8, C.dpu, 'DPU', 'Salina DPU')] },
    { n: 'CPU + GPU 同封裝：MI300A APU', tag: 'mix', desc: 'AMD 最獨特的牌：MI300A 已把 Zen 4 CPU 晶粒（3 顆 CCD、24 核）和 CDNA 3 GPU 晶粒（6 顆 XCD）放在同一顆 3.5D 封裝，共用 128 GB HBM3（El Capitan 超級電腦）。CPU 和 GPU 看同一塊記憶體，零複製——這是「CPU + GPU 融合」的終極形態，未來是否擴大到 AI 資料中心是重要看點。', specs: ['3 CCD + 6 XCD', '128 GB 統一 HBM3', 'El Capitan'],
      items: [B(30, 40, 400, 380, 6, C.int, '', '中介層'),
        ...at([130, 232], [60, 232], 98, 168, 6, C.base, '', '主動式 IOD', { z: 6 }),
        ...[[138, 70], [240, 70], [138, 145], [240, 145], [138, 242], [240, 242]].map(([x, y]) => B(x, y, 82, 66, 8, C.amd, 'XCD', 'CDNA 3 GPU 晶粒', { z: 12 })),
        ...[[138, 318], [204, 318], [270, 318]].map(([x, y]) => B(x, y, 58, 66, 8, C.cpu, 'CCD', 'Zen 4 CPU 晶粒（8 核）', { z: 12 })),
        ...at([45, 88, 330, 373], [60, 240], 40, 160, 26, C.hbm, 'HBM3', 'HBM3：CPU 與 GPU 共用', { z: 6 })] },
  ] };

const ggAgent = {
  title: 'Google：Axion + TPU，agent 跑在自家整套堆疊上', gap: 115,
  intro: 'Google 同時是硬體商、雲端商、模型商（Gemini）與 agent 平台商。它的 agent 基礎設施把 Axion Arm CPU、Titanium 卸載、TPU 與全球儲存系統綁在一起協同設計。',
  layers: [
    { n: '儲存與資料層', tag: 'now', desc: 'Colossus 分散式檔案系統、各種資料庫與向量檢索；Titanium 卸載系統把網路與儲存 I/O 從主機 CPU 拿走。Agent 的長期記憶、RAG 檢索資料、上下文快取都在這一層。', specs: ['Colossus', 'Titanium 卸載', '向量檢索'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...grid(30, 40, 6, 3, 52, 60, 10, 24, 28, C.dpu, '儲存', 'Colossus 儲存節點'),
        B(400, 40, 36, 230, 30, C.opt, 'Jupiter', 'Jupiter 網路'),
        B(30, 300, 190, 60, 22, C.hbm, '向量檢索', '向量資料庫 / RAG'), B(240, 300, 190, 60, 22, '#06b6d4', '上下文快取', '上下文 / KV 快取層'),
        B(30, 380, 400, 50, 14, '#64748b', '資料湖', '資料、日誌、agent 長期記憶')] },
    { n: 'Axion CPU 叢集', tag: 'now', desc: 'Google 自研 Arm CPU Axion（C4A、N4A 等機型）承接一般雲端與 agent 工作負載：程式碼執行沙盒、瀏覽器、Gemini 工具呼叫、資料前處理。Google 也提供 Agent Engine 這類受管 agent 執行環境。', specs: ['Axion（Arm）', 'C4A / N4A', '受管 agent 執行環境'],
      items: [B(30, 110, 400, 240, 5, C.rack, '', 'CPU 機櫃區'),
        ...tallRack(45, 130, 110, 200, 10, C.cpu, 'Axion 櫃', 'Axion CPU 伺服器'),
        ...tallRack(175, 130, 110, 200, 10, C.cpu, 'Axion 櫃', 'Axion CPU 伺服器'),
        ...tallRack(305, 130, 110, 200, 10, C.cpu, 'Axion 櫃', 'Axion CPU 伺服器')] },
    { n: 'Axion 節點', tag: 'now', desc: 'Arm Neoverse 核心的 Axion CPU + DDR5，搭配 Titanium 卸載卡處理網路、儲存與安全，CPU 核心幾乎全部留給工作負載；Confidential VM 提供機密運算隔離。', specs: ['Arm Neoverse', 'Titanium', 'Confidential VM'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', 'CPU 節點 PCB'),
        B(80, 160, 120, 120, 12, C.cpu, 'Axion', 'Axion CPU'),
        ...grid(60, 95, 8, 1, 36, 45, 10, 0, 12, '#64748b', '', 'DDR5'),
        B(250, 160, 140, 60, 10, C.dpu, 'Titanium', 'Titanium 卸載卡：網路 / 儲存 / 安全'), B(250, 235, 140, 45, 8, C.nic, 'NIC', '網路介面')] },
    { n: 'TPU 主機：Axion + TPU', tag: 'mix', desc: 'TPU 托盤的主機 CPU 正逐步換成 Axion：CPU 負責餵資料、跑 tokenizer、排程多顆 TPU，以及把 KV cache 卸載到主機記憶體。CPU 與 TPU 一起設計，是 Google「整個資料中心是一台電腦」的一部分。', specs: ['Axion 主機', 'PCIe', 'KV 卸載到主機'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', '主機 + TPU 托盤'),
        B(60, 180, 90, 90, 12, C.cpu, 'Axion', 'Axion 主機 CPU'),
        ...grid(60, 100, 4, 1, 20, 60, 4, 0, 8, '#64748b', '', '主機 DDR5（可放 KV cache）'),
        ...at([190, 310], [110, 240], 100, 100, 12, C.gg, 'TPU', 'Ironwood TPU'),
        B(150, 215, 40, 16, 8, '#f97316', '', 'PCIe：主機 ↔ TPU')] },
  ] };

const VENDORS = [
  { id: 'nv', n: 'NVIDIA', k: '#76b900', scenes: [['封裝拆解', nvPackage], ['系統拆解（托盤→AI 工廠）', nvSystem], ['Agent 層（CPU + 記憶體）', nvAgent]],
    road: [
      ['2024', 'Blackwell GB200 NVL72', '2 晶粒、HBM3E 192 GB、NVLink 5 1.8 TB/s，72 GPU 一櫃'],
      ['2025', 'Blackwell Ultra GB300 NVL72', 'HBM3E 288 GB、ConnectX-8 800G、Spectrum-XGS'],
      ['2026', 'Vera Rubin NVL144 + Rubin CPX', 'HBM4、NVLink 6 3.6 TB/s、CX-9 1.6T、BlueField-4、CPO 交換器量產'],
      ['2027', 'Rubin Ultra NVL576（Kyber）', '4 晶粒、HBM4E ~1 TB、垂直刀片、800V HVDC', 1],
      ['2028', 'Feynman', '下一代 HBM、更多 3D 堆疊與光學（細節未公布）', 1]],
    strat: ['<b>全棧垂直整合</b>：CPU + GPU + DPU + NIC + 交換器 + 機櫃 + CUDA，一家全包。', '<b>NVLink 是護城河</b>，但用 NVLink Fusion 開放給第三方 CPU / ASIC，把對手拉進自己的生態。', '<b>機櫃即產品</b>：從 NVL72 到 Kyber NVL576，單櫃功率從 ~130 kW 走向 ~600 kW，推動 800V 直流與全液冷。', '<b>光進機櫃</b>：先在交換器上 CPO，再讓 NVLink 走光。', '<b>CPU 重新變重要</b>：Vera 可單獨成櫃（Meta 大規模 Grace-only 部署），CPU 與 GPU 用 NVLink-C2C 共享記憶體，BlueField-4 上下文記憶體儲存讓 agent 的 KV cache 跨回合重用。', '<b>延伸到量子</b>：NVQLink / CUDA-Q 讓 GPU 成為 QPU 的控制與糾錯核心。'] },
  { id: 'amd', n: 'AMD', k: '#e3342f', scenes: [['封裝拆解（3.5D）', amdPackage], ['系統拆解（托盤→叢集）', amdSystem], ['Agent 層（CPU + APU）', amdAgent]],
    road: [
      ['2023', 'MI300X', 'CDNA 3、3.5D chiplet、192 GB HBM3'],
      ['2024', 'MI325X', '256 GB HBM3E'],
      ['2025', 'MI350X / MI355X', 'CDNA 4、N3P、288 GB HBM3E、FP4/FP6；Pollara 400 UEC NIC'],
      ['2026', 'MI450 + Helios 機櫃', '432 GB HBM4、UALink、Venice、Vulcano 800G、72 GPU 整櫃'],
      ['2027', 'MI500 + Verano', '下一代機櫃方案（細節未公布）', 1]],
    strat: ['<b>開放對抗封閉</b>：UALink（scale-up）、UEC（scale-out）、OCP 機櫃、ROCm 開源，聯合整個產業對抗 NVLink / CUDA。', '<b>封裝領先</b>：最早量產 3.5D（2.5D 中介層 + 3D 混合鍵合），chiplet 讓良率與產品組合更靈活。', '<b>記憶體容量優勢</b>：每代 HBM 容量都比同期 NVIDIA 大，主打大模型推論的 TCO。', '<b>補齊整櫃能力</b>：收購 ZT Systems 取得機櫃設計，Helios 首次與 NVL 機櫃正面對決。', '<b>CPU + GPU 雙引擎</b>：agent 推升 EPYC 需求；MI300A 已示範 CPU 與 GPU 同封裝共用 HBM，是「融合」路線的先行者。', '<b>每年一代</b>的節奏，並與 OpenAI、Oracle、Meta 綁定大規模部署。'] },
  { id: 'gg', n: 'Google', k: '#4285f4', scenes: [['封裝拆解', ggPackage], ['系統拆解（托盤→多 Pod）', ggSystem], ['Agent 層（Axion + 儲存）', ggAgent]],
    road: [
      ['2021', 'TPU v4', '首次以 OCS 光路交換組 4,096 顆 Pod'],
      ['2023', 'TPU v5e / v5p', 'v5p：8,960 顆 Pod'],
      ['2024', 'TPU v6e Trillium', '256×256 MXU、能效大幅提升'],
      ['2025', 'TPU v7 Ironwood', '雙晶粒、192 GB HBM3E、9,216 顆 Superpod、42.5 EF'],
      ['2026–27', 'TPU v8（傳）', '與 Broadcom、聯發科分工；HBM4、更大 Pod', 1]],
    strat: ['<b>系統級協同設計</b>：TPU、Axion CPU、Jupiter 網路、OCS、液冷、XLA 編譯器、Gemini 模型一起設計。', '<b>不用交換晶片的 scale-up</b>：ICI 直連 3D Torus + OCS 光路交換，便宜、省電、可重構。', '<b>規模優先於單晶片</b>：單顆 TPU 不一定最強，但一個 Pod 9,216 顆、可共享 1.77 PB HBM。', '<b>從自用到外賣</b>：Google Cloud 對外供應 TPU，Anthropic 等大客戶大量採用。', '<b>Agent 全棧</b>：Axion CPU + Titanium + TPU + 儲存 + Gemini + agent 平台，從晶片到 agent 執行環境都是自己的。', '<b>多元設計夥伴</b>：Broadcom 之外加入聯發科，降低成本並分散供應。'] },
];

/* ---------- engine ---------- */
const stage = $('#stage'), viewer = $('#viewer'), tooltip = $('#tooltip'), info = $('#info'), list = $('#layerList'), explodeIn = $('#explode');
let vendor = VENDORS[0], sceneIdx = 0, scene = null;
let rx = 58, rz = -38, spin = false, isolate = -1, selBox = null;
const layerEls = [];

function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function shade(h, f) { const [r, g, b] = hexRgb(h); const m = v => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${m(r)},${m(g)},${m(b)})`; }
function lum(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

function makeBox(it, li, bi) {
  const b = el('div', 'box' + (it.future ? ' future' : ''));
  b.dataset.l = li; b.dataset.b = bi;
  Object.assign(b.style, { left: it.x + 'px', top: it.y + 'px', width: it.w + 'px', height: it.d + 'px', transform: `translateZ(${it.z || 0}px)` });
  const c = it.c, h = it.h;
  const top = el('div', 'face top' + (lum(c) > 0.62 ? ' light' : ''));
  Object.assign(top.style, { width: it.w + 'px', height: it.d + 'px', transform: `translateZ(${h}px)` });
  top.style.background = it.future ? `repeating-linear-gradient(45deg, ${c} 0 6px, ${shade(c, .78)} 6px 12px)` : c;
  if (it.label && it.w >= 26 && it.d >= 14) {
    const fs = Math.max(7, Math.min(13, Math.min(it.w / (it.label.length * 0.75 + 1), it.d / 2.2)));
    top.style.fontSize = fs + 'px'; top.textContent = it.label;
  }
  b.appendChild(top);
  const side = (w, hh, left, topPx, origin, rot, f) => {
    const s = el('div', 'face');
    Object.assign(s.style, { width: w + 'px', height: hh + 'px', left: left + 'px', top: topPx + 'px', transformOrigin: origin, transform: rot, background: shade(c, f) });
    b.appendChild(s);
  };
  side(it.w, h, 0, it.d, 'top', 'rotateX(90deg)', .62);   // front (y = d)
  side(it.w, h, 0, 0, 'top', 'rotateX(90deg)', .8);       // back (y = 0)
  side(h, it.d, 0, 0, 'left', 'rotateY(-90deg)', .7);     // left (x = 0)
  side(h, it.d, it.w, 0, 'left', 'rotateY(-90deg)', .52); // right (x = w)
  return b;
}

function layerHeight(L) { return Math.max(...L.items.map(i => (i.z || 0) + i.h)); }

function buildScene() {
  scene = vendor.scenes[sceneIdx][1];
  stage.innerHTML = ''; layerEls.length = 0; isolate = -1; selBox = null;
  let cum = 0;
  scene.layers.forEach((L, li) => {
    if (!scene.packed) { L._z0 = cum; cum += layerHeight(L) + 4; } else L._z0 = L.z0;
    const le = el('div', 'layer'); le.dataset.l = li;
    L.items.forEach((it, bi) => le.appendChild(makeBox(it, li, bi)));
    stage.appendChild(le); layerEls.push(le);
  });
  // list
  list.innerHTML = '';
  list.style.setProperty('--k', vendor.k);
  scene.layers.forEach((L, li) => {
    const sw = L.items.find(i => i.label && i.c !== C.floor && i.c !== '#334155' && i.c !== C.rack) || L.items[0];
    const item = el('li', '', `<span class="sw" style="background:${sw.c}"></span><span class="t">${li + 1}. ${L.n}</span>${badge(L.tag)}`);
    item.onclick = () => { isolate = isolate === li ? -1 : li; showLayer(li); applyIsolate(); };
    list.appendChild(item);
  });
  showIntro();
  applyExplode(); applyView();
}
function badge(tag) { return tag === 'future' ? '<span class="badge f">願景</span>' : tag === 'mix' ? '<span class="badge f">現況→願景</span>' : '<span class="badge">已公布</span>'; }
function applyIsolate() {
  layerEls.forEach((le, i) => { le.classList.toggle('dim', isolate >= 0 && i !== isolate); le.classList.toggle('hl', i === isolate); });
  [...list.children].forEach((li, i) => li.classList.toggle('on', i === isolate));
}
function applyExplode() {
  const e = +explodeIn.value;
  const n = scene.layers.length;
  const gap = scene.gap;
  layerEls.forEach((le, i) => { le.style.transform = `translateZ(${scene.layers[i]._z0 + i * gap * e}px)`; });
  stage.dataset.h = Math.max(...scene.layers.map((L, i) => L._z0 + i * gap * e + layerHeight(L)));
  applyView();
}
function applyView() {
  const vw = viewer.clientWidth, vh = viewer.clientHeight;
  const H = +stage.dataset.h || 0;
  const rad = rx * Math.PI / 180;
  const projH = 600 * Math.cos(rad) + H * Math.sin(rad) + 140; // floor diagonal + stack height + margin
  const s = Math.min(1.05, vw / 660, vh / projH);
  stage.style.transform = `scale(${s}) rotateX(${rx}deg) rotateZ(${rz}deg) translateZ(${-H / 2}px)`;
}
function showIntro() {
  info.innerHTML = `<h4>${scene.title}</h4><p>${scene.intro}</p><p style="color:var(--ink3);font-size:12.5px">提示：點右側圖層清單可單獨顯示該層；斜紋 = 願景。</p>`;
}
function showLayer(li, it) {
  const L = scene.layers[li];
  info.innerHTML = `${it ? `<h4>${it.label || it.tip.split('：')[0]}${it.future ? ' <span class="badge f">願景</span>' : ''}</h4><p>${it.tip}</p><hr style="border:0;border-top:1px solid var(--line)">` : ''}
    <h4 style="font-size:${it ? 14 : 16}px">${L.n} ${badge(L.tag)}</h4><p>${L.desc}</p>${L.specs ? `<div class="specs">${L.specs.map(s => `<span>${s}</span>`).join('')}</div>` : ''}`;
}

/* interactions */
let down = null;
viewer.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, rx, rz, t: e.target, moved: false }; });
window.addEventListener('pointermove', e => {
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) > 5) { down.moved = true; viewer.classList.add('drag'); tooltip.style.opacity = 0; }
    if (down.moved) { rz = down.rz + dx * 0.4; rx = Math.max(0, Math.min(88, down.rx - dy * 0.3)); applyView(); }
    return;
  }
  if (!viewer.contains(e.target)) { tooltip.style.opacity = 0; return; }
  const b = e.target.closest && e.target.closest('.box');
  if (!b) { tooltip.style.opacity = 0; return; }
  const it = scene.layers[b.dataset.l].items[b.dataset.b];
  const r = viewer.getBoundingClientRect();
  tooltip.innerHTML = `<b>${it.label || scene.layers[b.dataset.l].n}</b><br>${it.tip}`;
  tooltip.style.opacity = 1;
  const x = Math.min(e.clientX - r.left + 14, r.width - 270);
  tooltip.style.left = x + 'px'; tooltip.style.top = (e.clientY - r.top + 14) + 'px';
});
window.addEventListener('pointerup', () => {
  if (!down) return;
  const d = down; down = null; viewer.classList.remove('drag');
  if (d.moved) return;
  const b = d.t.closest && d.t.closest('.box');
  if (selBox) selBox.classList.remove('sel');
  if (!b) { isolate = -1; applyIsolate(); showIntro(); return; }
  selBox = b; b.classList.add('sel');
  const li = +b.dataset.l;
  showLayer(li, scene.layers[li].items[b.dataset.b]);
  [...list.children].forEach((x, i) => x.classList.toggle('on', i === li));
});
explodeIn.addEventListener('input', applyExplode);
document.querySelectorAll('.btns [data-view]').forEach(btn => btn.addEventListener('click', () => {
  const v = btn.dataset.view;
  if (v === 'iso') { rx = 58; rz = -38; } else if (v === 'top') { rx = 0; rz = 0; } else { rx = 82; rz = -20; }
  applyView();
}));
const spinBtn = $('#spinBtn');
spinBtn.onclick = () => { spin = !spin; spinBtn.classList.toggle('on', spin); if (spin) loop(); };
function loop() { if (!spin) return; if (!down) { rz += 0.25; applyView(); } requestAnimationFrame(loop); }
window.addEventListener('resize', applyView);

/* tabs */
const vt = $('#vendorTabs'), mt = $('#modeTabs');
function drawModes() {
  mt.innerHTML = '';
  vendor.scenes.forEach(([name], i) => {
    const b = el('button', i === sceneIdx ? 'on' : '', name);
    b.onclick = () => { sceneIdx = i; drawModes(); buildScene(); };
    mt.appendChild(b);
  });
}
function drawVendorInfo() {
  $('#roadmap').innerHTML = `<h4>${vendor.n} 路線圖</h4><ul class="tl" style="--k:${vendor.k}">${vendor.road.map(r => `<li class="${r[3] ? 'f' : ''}"><span class="y">${r[0]}</span><span><b>${r[1]}</b>${r[2]}</span></li>`).join('')}</ul>`;
  $('#strategy').innerHTML = `<h4>${vendor.n} 的終極願景</h4><ul>${vendor.strat.map(s => `<li>${s}</li>`).join('')}</ul>`;
}
VENDORS.forEach(v => {
  const b = el('button', v === vendor ? 'on' : '', v.n); b.style.setProperty('--k', v.k);
  b.onclick = () => { vendor = v; sceneIdx = 0; [...vt.children].forEach(x => x.classList.toggle('on', x === b)); drawModes(); drawVendorInfo(); buildScene(); };
  vt.appendChild(b);
});
drawModes(); drawVendorInfo(); buildScene();

/* =========================================================
 * 4. AGENT ERA
 * ========================================================= */
const HW = { gpu: ['GPU', '#5f9a00'], cpu: ['CPU', '#2563eb'], mem: ['記憶體', '#7c3aed'], net: ['網路/DPU', '#0891b2'], sto: ['儲存', '#64748b'] };
const STEPS = [
  ['目標進來', '使用者給任務；系統載入先前的上下文與記憶（同一位使用者上次聊到哪）。', ['net', 'mem', 'sto'], '#0891b2'],
  ['規劃 / 推理', 'LLM 讀完整個上下文（prefill），再一個 token 一個 token 想下一步（decode）。', ['gpu', 'mem'], '#5f9a00'],
  ['呼叫工具', '執行模型寫的程式、開瀏覽器、呼叫 API、操作檔案——都在 CPU 沙盒裡跑。', ['cpu', 'net'], '#2563eb'],
  ['檢索 / 記憶', '查向量資料庫、搜尋、讀文件；把舊的 KV cache 從 CPU 記憶體或快閃拿回來。', ['cpu', 'mem', 'sto'], '#7c3aed'],
  ['觀察結果', '工具輸出接回上下文，只需「增量 prefill」——前面的 KV cache 能重用就不用重算。', ['gpu', 'mem'], '#5f9a00'],
  ['子 agent / 驗證', '分派子 agent 平行處理、跑測試或評分器；RL 訓練時這一步要成千上萬個 CPU 環境。', ['cpu', 'gpu', 'net'], '#2563eb'],
];
const loopEl = $('#agentLoop');
STEPS.forEach((s, i) => {
  const d = el('div', 'step'); d.style.setProperty('--k', s[3]);
  d.innerHTML = `<div class="no">STEP ${i + 1}</div><h6>${s[0]}</h6><p>${s[1]}</p><div class="hw">${s[2].map(h => `<span style="--k:${HW[h][1]}">${HW[h][0]}</span>`).join('')}</div>`;
  loopEl.appendChild(d);
});
loopEl.appendChild(el('div', 'loop-back', '↺ 回到 STEP 2，直到任務完成——一個任務可能重複上百輪'));
let stepI = 0, stepAuto = true;
const steps = [...loopEl.querySelectorAll('.step')];
const lightStep = i => steps.forEach((s, j) => s.classList.toggle('on', j === i));
steps.forEach((s, i) => s.addEventListener('click', () => { stepAuto = false; stepI = i; lightStep(i); }));
lightStep(0);
setInterval(() => { if (!stepAuto) return; stepI = stepI >= 5 ? 1 : stepI + 1; lightStep(stepI); }, 1800);

const TIERS = [
  ['片上 SRAM', 'GPU / LPU 晶粒內', 'MB 級', '數十 TB/s', '當下正在算的資料', '#0f766e', 52],
  ['HBM', '跟 GPU 同封裝', '192–432 GB / GPU', '~8–20 TB/s', '模型權重 + 正在用的 KV cache', '#7c3aed', 61],
  ['CPU 記憶體（LPDDR / DDR）', '經 NVLink-C2C 或 PCIe', 'TB 級 / 節點', '~0.1–1.8 TB/s', '溢出的 KV cache、工具與沙盒的工作資料', '#2563eb', 70],
  ['CXL 記憶體池', '整櫃共享', '數十 TB / 櫃', '數百 GB/s', '多個 agent 共用的上下文、向量索引', '#0891b2', 79],
  ['快閃層（HBF / 上下文記憶體儲存）', '經 DPU 與網路', 'PB 級 / Pod', '數十 GB/s+', '跨回合、跨使用者重用的 KV cache', '#65a30d', 89],
  ['物件儲存 / 資料湖', '整個資料中心', 'EB 級', '—', 'Agent 長期記憶、日誌、文件、訓練資料', '#475569', 100],
];
const pyr = $('#memPyramid');
TIERS.forEach(t => {
  const d = el('div', 'tier'); d.style.background = t[5]; d.style.width = t[6] + '%';
  d.innerHTML = `<span><b>${t[0]}</b><small>${t[1]} · 放：${t[4]}</small></span><span class="m">${t[2]}<br>${t[3]}</span>`;
  pyr.appendChild(d);
});

const NEEDS = [
  ['① CPU 與沙盒', '工具執行、程式沙盒、瀏覽器、RL 環境全靠 CPU。CPU 不夠，昂貴的 GPU 就只能空等。', 'Vera / Grace、EPYC Venice、Axion、Graviton、Xeon'],
  ['② 上下文記憶體階層', 'KV cache 要能從 HBM 往 CPU 記憶體、CXL、快閃逐層下放，並且跨回合、跨 GPU 重用。', 'NVLink-C2C、CXL、BlueField-4 上下文儲存、HBF'],
  ['③ 分離式推論', 'Prefill（讀上下文，吃算力）和 decode（逐字輸出，吃頻寬）拆到不同硬體上做，各自最佳化。', 'NVIDIA Dynamo + Rubin CPX、llm-d、Google 推論堆疊'],
  ['④ 超低延遲 decode', 'Agent 一個任務要跑上百輪，每一輪的延遲都會累加，所以 tokens/秒/使用者很重要。', 'Groq LPU（NVIDIA 授權）、Cerebras、SRAM 為主的架構'],
  ['⑤ 安全與隔離', 'Agent 會「動手」改檔案、花錢、呼叫 API。需要硬體級機密運算（CPU + GPU TEE）與 DPU 零信任網路。', 'NVIDIA 機密運算、AMD SEV-SNP、Intel TDX、Google Confidential VM'],
  ['⑥ 前端 / 東西向網路', '除了 GPU 之間的 scale-up / scale-out，GPU ↔ CPU ↔ 儲存 ↔ 外部服務的流量會暴增。', 'BlueField / Salina / Titanium DPU、800G 前端網路'],
  ['⑦ 調度軟體', '把成千上萬個 agent 的請求、KV cache、工具呼叫排到對的硬體上，決定了整體利用率。', 'Dynamo、vLLM / SGLang、Kubernetes、Pathways'],
  ['⑧ 邊緣 / 裝置端', '部分 agent 會在手機、筆電上就近執行（隱私、延遲），雲端與裝置分工。', 'Apple / Qualcomm / Intel / AMD NPU、NVIDIA DGX Spark'],
  ['⑨ 電力與散熱', '全部加起來，瓶頸最後落在電力：GW 級園區、800V 直流、液冷、跨資料中心調度。', '800V HVDC、液冷 CDU、Spectrum-XGS'],
];
const needs = $('#needsGrid');
NEEDS.forEach(n => { const d = el('div', 'need'); d.innerHTML = `<h6>${n[0]}</h6><p>${n[1]}</p><div class="who">代表：${n[2]}</div>`; needs.appendChild(d); });

/* =========================================================
 * 5. GLOSSARY
 * ========================================================= */
const GLOSS = [
  ['3.5D IC', '2.5D + 3D 混合封裝', '先把晶粒垂直鍵合（3D，例如運算晶粒疊在 I/O 晶粒上），再把這些 3D 堆疊與 HBM 並排放在中介層上（2.5D）。兼顧垂直的超短連線與水平的大面積。', 'AMD MI300 / MI355X / MI450、Broadcom 3.5D XDSiP', '已量產'],
  ['CPO', 'Co-Packaged Optics 共同封裝光學', '光引擎和交換器 / GPU 放在同一個封裝裡，電訊號只走幾毫米就變成光。省掉可插拔光模組與長距離 SerDes，每位元功耗大降，也更可靠（少了雷射熱插拔件）。', 'NVIDIA Quantum-X / Spectrum-X Photonics、Broadcom、TSMC COUPE、AMD（Enosemi）', '交換器 2025–26；GPU 端 2027+'],
  ['QPU', 'Quantum Processing Unit 量子處理器', '量子位元做運算的處理器。短期內不會取代 GPU，而是和 GPU 超級電腦緊密耦合：GPU 負責即時量子糾錯解碼與混合演算法。', 'NVIDIA NVQLink / CUDA-Q、Google Willow、IBM（與 AMD 合作）', '研究 → 早期混合系統'],
  ['cHBM', 'Custom HBM 客製化 HBM', 'HBM4 起 base die 改用邏輯製程（台積電 12nm / 3nm 級），GPU / ASIC 廠可以把自己的邏輯放進 HBM 底層：記憶體控制器、協定、壓縮、甚至部分運算，節省 GPU 晶粒面積與介面功耗。', 'SK hynix、Samsung、Micron × NVIDIA / AMD / Google / 雲端 ASIC', 'HBM4E 世代（2027 起）'],
  ['PIM', 'Processing-in-Memory 記憶體內運算', '把簡單運算單元放進 DRAM 陣列旁，資料不用搬到 GPU 就能先算。對推論時「搬權重 / KV cache」的頻寬瓶頸特別有效。', 'Samsung HBM-PIM / LPDDR-PIM、SK hynix AiM、d-Matrix', '利基量產 / 研究'],
  ['3D HBM（記憶體疊在邏輯上）', 'Logic-on-Memory / HBM-on-Logic', '更遠期的願景：不再把 HBM 放在 GPU 旁邊，而是直接用混合鍵合疊在 GPU 晶粒正上方或正下方，走線從毫米縮到微米，頻寬再上一個數量級；最大挑戰是散熱。', 'SK hynix、Samsung、TSMC SoIC、imec 研究', '2028+ 願景'],
  ['HBF', 'High Bandwidth Flash 高頻寬快閃', '用類似 HBM 的方式把 NAND 快閃堆疊起來，容量是 HBM 的 8–16 倍、頻寬接近 HBM、但寫入壽命有限。適合放「讀多寫少」的模型權重與長上下文 KV cache。', 'SanDisk × SK hynix（標準化合作）', '2026 樣品、2027 起'],
  ['SoW', 'System-on-Wafer 晶圓級系統', '把整片晶圓當成封裝或中介層，在上面放幾十顆晶粒與 HBM，比 CoWoS 再大一個量級。', 'Cerebras WSE、TSMC SoW-X、Tesla Dojo（已停止）', 'TSMC SoW-X 約 2027'],
  ['CoWoS 家族', 'Chip-on-Wafer-on-Substrate', '台積電 2.5D 封裝：-S 用整片矽中介層、-R 用有機 RDL、-L 用 RDL + 局部矽橋（Blackwell / Rubin）。AI 晶片產能的最大瓶頸之一。', 'TSMC（NVIDIA、AMD、Google、AWS 都用）', '已量產，持續擴產'],
  ['玻璃基板', 'Glass Core Substrate', '用玻璃取代有機材料做基板核心：更平、熱膨脹與矽接近、可做更細線路與更大面積，適合超大 AI 封裝。', 'Intel、Samsung 電機、SKC Absolics、TSMC（面板級 CoPoS）', '2027–2030'],
  ['背面供電 BSPDN', 'Backside Power Delivery', '把供電線路移到晶圓背面，正面只留訊號線。降低壓降、提升密度——對數千瓦的 AI 晶片特別重要。', 'TSMC A16 Super Power Rail、Intel 18A PowerVia', '2026 起'],
  ['800V HVDC', '高壓直流供電', '單櫃功率衝到數百 kW 後，傳統 54V 機櫃供電的銅排太粗太重。改用 800V 直流從變電站一路送到機櫃，減少轉換損失與銅用量。', 'NVIDIA Kyber、OCP Mt. Diablo 機櫃規範', '2027 起'],
  ['OCS', 'Optical Circuit Switch 光路交換', '用 MEMS 微鏡直接把光從一根光纖轉到另一根，不做光電轉換、與速率無關、幾乎零延遲。缺點是切換慢（毫秒），適合「重組拓撲」而不是逐封包交換。', 'Google（Apollo / Palomar，TPU v4 起全面使用）', 'Google 已大規模部署'],
  ['混合鍵合', 'Hybrid Bonding / SoIC', '銅對銅、介電層對介電層直接鍵合，不用凸塊，間距可到 10µm 以下，是 3D 堆疊（V-Cache、MI300、HBM 未來世代）的基礎。', 'TSMC SoIC、Intel Foveros Direct、Samsung X-Cube', '已量產，HBM 未來導入'],
];
const gg = $('#glossGrid');
GLOSS.forEach(g => {
  const d = el('article', 'gl');
  d.innerHTML = `<h4>${g[0]}</h4><div class="full">${g[1]}</div><p>${g[2]}</p><div class="row"><b>誰在做：</b>${g[3]}</div><div class="row"><b>時程：</b>${g[4]}</div>`;
  gg.appendChild(d);
});
})();
