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

/* ---------- LEVELS: POD → 機櫃 → 托盤 → 封裝 ---------- */
const focusAt = (arr, i) => { arr[i].focus = true; return arr; };

/* NVIDIA */
const nvPod = {
  short: 'AI 工廠 POD', scale: 'GW 級 · 數十萬顆 GPU', title: 'NVIDIA AI 工廠（POD）', gap: 130,
  intro: '最外層：一座 GW 級的 AI 工廠。上層是運算廳：GPU 機櫃負責「想」，旁邊一排純 CPU 機櫃負責 agent 的「做」（工具執行、程式沙盒、RL 環境）。下層把它們串起來：CPO 光學交換器、上下文記憶體儲存、跨資料中心網路，以及未來的量子處理器。點閃爍的機櫃往下拆；POD 裡有哪幾種機櫃、每種機櫃有哪些托盤，請看視圖下方的「POD 組成清單」。',
  layers: [
    { n: '網路 · 上下文儲存 · 量子', tag: 'mix', desc: 'Scale-out 用 Spectrum-X 乙太網路或 Quantum InfiniBand，CPO 光學交換器 2026 起量產；Spectrum-XGS 把多座資料中心串成一座。BlueField-4 驅動的上下文記憶體儲存（CES 2026）讓 agent 的 KV cache 能跨 GPU、跨回合重用。NVQLink 把量子處理器 QPU 接到 GPU 超級電腦做即時糾錯。', specs: ['Spectrum-X / Quantum-X Photonics', 'BlueField-4 上下文儲存', 'Spectrum-XGS', 'NVQLink → QPU'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', 'AI 工廠樓板'),
        ...grid(30, 30, 8, 1, 42, 40, 8, 0, 30, C.opt, 'CPO', 'Spectrum-X / Quantum-X Photonics CPO 交換器'),
        ...grid(30, 300, 5, 1, 54, 130, 8, 0, 28, C.dpu, 'KV', 'BlueField-4 上下文記憶體儲存：KV cache 共享層'),
        B(345, 300, 90, 60, 24, '#be185d', 'XGS', 'Spectrum-XGS：跨資料中心 scale-across'),
        B(345, 375, 90, 55, 30, '#ec4899', 'QPU', 'NVQLink + CUDA-Q：量子處理器（願景）', F)] },
    { n: '運算廳：GPU 機櫃 + CPU 機櫃', tag: 'mix', desc: 'GPU 機櫃（今天是 Vera Rubin NVL144，2027 年起是 Kyber NVL576）負責訓練與推論。旁邊的純 CPU Vera 機櫃負責 agent 的工具執行、程式沙盒、瀏覽器與 RL 環境；GPU 若要等 CPU 就是在燒錢，所以 CPU:GPU 比例正在上升（Meta 已大規模部署只有 Grace 的機櫃）。', specs: ['GPU 機櫃 = 想', 'CPU 機櫃 = 做', 'CPU:GPU 比例上升'],
      items: [...focusAt(grid(30, 90, 8, 3, 42, 52, 8, 18, 44, C.nv, 'NVL', 'GPU 機櫃（Vera Rubin NVL144 → Kyber NVL576）'), 11),
        ...grid(30, 300, 8, 1, 42, 40, 8, 0, 40, C.cpu, 'Vera', '純 CPU Vera 機櫃：agent 工具執行、沙盒、RL 環境')] },
  ] };

const nvRack = {
  short: '機櫃', scale: 'Kyber NVL576 · 576 GPU 晶粒 · ~600 kW', title: 'Kyber 機櫃 · Rubin Ultra NVL576（2027）', gap: 85, packed: true,
  intro: '鑽進一個機櫃。2027 年的 Kyber：運算刀片垂直插入 4 個艙，共 144 個 GPU 封裝（576 顆 GPU 晶粒），中背板 PCB 取代 NVL72 背後約 5,000 條銅纜；單櫃約 600 kW，改用 800V 直流。目前量產的是 Oberon 機櫃（GB300 NVL72、Vera Rubin NVL144）。',
  layers: [
    { n: '機櫃骨架：800V 供電 · 液冷 · 中背板', tag: 'future', z0: 0, desc: '單櫃功率從 NVL72 的約 130 kW 衝到約 600 kW：傳統 54V 銅排太粗太重，所以改成 800V 直流；全液冷，由 CDU 分配冷卻液；PCB 中背板負責 NVLink 走線。', specs: ['~600 kW', '800V HVDC', '100% 液冷'],
      items: [B(50, 120, 360, 230, 6, C.rack, '', 'Kyber 機櫃底座'),
        B(60, 252, 342, 8, 72, C.light, '', 'PCB 中背板：取代銅纜的 NVLink 走線', { z: 6, future: true }),
        B(418, 120, 32, 230, 80, C.pwr, '800V', '800V HVDC 供電側櫃', F), B(10, 120, 32, 230, 60, C.cool, 'CDU', '液冷分配單元 CDU')] },
    { n: '4 個運算艙 · 垂直刀片', tag: 'future', z0: 6, desc: '運算刀片像書一樣垂直插入，4 個艙並排。每片刀片上有 Rubin Ultra GPU 封裝與 Vera CPU。', specs: ['144 GPU 封裝', '垂直刀片'],
      items: focusAt([0, 1, 2, 3].flatMap(cn => grid(62 + cn * 86, 135, 6, 1, 9, 110, 4, 0, 72, C.nv, '', `運算艙 ${cn + 1}：垂直運算刀片`, F)), 15) },
    { n: 'NVLink 交換刀片', tag: 'future', z0: 6, desc: 'NVLink 是 NVIDIA 的 scale-up 網路：機櫃內所有 GPU 都連到 NVLink 交換器，共享記憶體位址，像一顆巨大 GPU。NVLink 5 每 GPU 1.8 TB/s（NVL72 合計 130 TB/s）；NVLink 6 加倍到 3.6 TB/s。NVLink Fusion 讓第三方 CPU / ASIC 也能接上。', specs: ['NVLink 6: 3.6 TB/s / GPU', 'NVLink Fusion'],
      items: grid(62, 268, 4, 1, 78, 70, 8, 0, 50, C.sw, 'NVLink', 'NVLink 交換刀片', F) },
  ] };

const nvTray = {
  short: '運算托盤', scale: '2× Vera CPU + 4× Rubin GPU', title: '運算托盤（以 Vera Rubin 為例）', gap: 75, packed: true,
  intro: '抽出一片運算托盤：CPU 和 GPU 都在這裡。Vera CPU 以 NVLink-C2C（1.8 TB/s、快取一致性）和 Rubin 共享記憶體，GPU 可以直接把 CPU 的 TB 級 LPDDR 當作第二層記憶體來放 KV cache。（Kyber 刀片的細節尚未完全公開，這裡以 Vera Rubin NVL144 托盤示意。）',
  layers: [
    { n: '托盤 PCB + NVLink 連接器', tag: 'now', z0: 0, desc: '托盤主機板；後緣的連接器把每顆 GPU 的 NVLink 接到交換刀片。', specs: ['NVLink 連接器'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', '運算托盤 PCB'), ...grid(50, 88, 4, 1, 80, 16, 12, 0, 12, C.sw, '', 'NVLink 連接器（往交換刀片）', { z: 5 })] },
    { n: '晶片：Vera CPU · Rubin GPU · 網路', tag: 'mix', z0: 5, desc: '2 顆 Vera CPU（88 核自研 Arm Olympus、176 執行緒，搭 SOCAMM LPDDR5X）+ 4 顆 Rubin GPU（HBM4 288 GB）。8 張 ConnectX-9 1.6T SuperNIC 做 scale-out，BlueField-4 DPU 管儲存、安全與 agent 沙盒隔離。可選配 Rubin CPX（GDDR7，專做長上下文 prefill）；HBF 是未來的大容量記憶體層。', specs: ['2× Vera + 4× Rubin', 'NVLink-C2C 1.8 TB/s', 'CX-9 1.6T ×8', 'BlueField-4'],
      items: [...focusAt([50, 140, 250, 340].map(x => B(x, 115, 80, 80, 12, C.nv, 'Rubin', 'Rubin GPU（HBM4 288 GB）')), 1),
        B(80, 225, 70, 60, 9, C.cpu, 'Vera', 'Vera CPU：88 核 Olympus，以 NVLink-C2C 與 GPU 共享記憶體'), B(300, 225, 70, 60, 9, C.cpu, 'Vera', 'Vera CPU'),
        B(160, 225, 30, 60, 5, '#64748b', '', 'SOCAMM LPDDR5X：GPU 可直接存取的第二層記憶體'), B(260, 225, 30, 60, 5, '#64748b', '', 'SOCAMM LPDDR5X'),
        B(200, 225, 50, 60, 9, C.dpu, 'BF-4', 'BlueField-4 DPU'),
        ...grid(45, 340, 8, 1, 34, 26, 12, 0, 8, C.nic, 'CX9', 'ConnectX-9 1.6T SuperNIC'),
        B(385, 225, 40, 40, 8, '#f97316', 'CPX', 'Rubin CPX：GDDR7 的 prefill 加速器（可選）', F), B(385, 275, 40, 40, 8, '#06b6d4', 'HBF', 'HBF 高頻寬快閃（願景）', F)] },
    { n: '液冷冷板', tag: 'now', z0: 17, desc: '整片托盤 100% 液冷：冷板直接壓在 GPU 與 CPU 上，冷卻液經歧管進出機櫃。', specs: ['冷板', '歧管'],
      items: [...[50, 140, 250, 340].map(x => B(x - 2, 113, 84, 84, 4, C.cool, '', '冷板')), B(78, 223, 74, 64, 4, C.cool, '', '冷板'), B(298, 223, 74, 64, 4, C.cool, '', '冷板'),
        B(40, 204, 380, 10, 6, C.cool, '', '液冷歧管')] },
  ] };
Object.assign(nvPackage, { short: 'GPU 封裝', scale: 'Rubin Ultra · 4 晶粒 + 16 HBM4E', intro: '最後拆開一顆 GPU 封裝。' + nvPackage.intro });

/* AMD */
const amdPod = {
  short: 'AI 叢集 POD', scale: 'GW 級 · OpenAI 6 GW 合作', title: 'AMD AI 叢集（POD）', gap: 130,
  intro: '最外層：AMD 的開放式 AI 叢集。上層運算廳：Helios GPU 機櫃 + EPYC CPU 機櫃（AMD 是唯一 CPU 與 GPU 都頂級的公司，agent 推升 CPU 需求是雙重利多）。下層：UEC 乙太網路、CXL 記憶體池與儲存。點閃爍的機櫃往下拆；POD 裡有哪幾種機櫃、每種機櫃有哪些托盤，請看視圖下方的「POD 組成清單」。',
  layers: [
    { n: '網路 · 儲存 · 記憶體池', tag: 'mix', desc: '機櫃之間全部走標準乙太網路 + UEC 1.0 傳輸協定（封包噴灑、多路徑、硬體擁塞控制），效能對標 InfiniBand 但開放、多供應商。CXL 記憶體池放向量資料庫與 agent 上下文；Pensando Salina DPU 負責儲存與前端網路。AMD 也與 IBM 合作量子運算。', specs: ['UEC 1.0', 'CXL 記憶體池', 'Salina DPU', 'IBM 量子合作'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...grid(30, 30, 8, 1, 42, 40, 8, 0, 30, C.opt, 'UEC', 'UEC 乙太網路交換器（Broadcom Tomahawk 6 等）'),
        ...grid(30, 300, 3, 1, 64, 130, 8, 0, 28, C.dpu, '儲存', 'Salina DPU 儲存節點'),
        ...grid(254, 300, 2, 1, 40, 130, 8, 0, 24, C.hbm, 'CXL', 'CXL 記憶體池（願景 / 早期）', F),
        B(350, 300, 90, 60, 30, '#ec4899', 'QPU', 'IBM 量子處理器協作（願景）', F),
        B(350, 370, 90, 60, 40, '#fb7185', 'MI500', 'MI500 機櫃（2027 路線圖）', F)] },
    { n: '運算廳：Helios 機櫃 + EPYC CPU 機櫃', tag: 'mix', desc: 'Helios 雙寬機櫃（72 顆 MI450）負責訓練與推論；EPYC Venice CPU 機櫃（最高 256 核）負責 agent 的沙盒、容器與 RL 環境。OpenAI、Oracle、Meta 是早期大客戶。', specs: ['Helios = 想', 'EPYC = 做'],
      items: [...focusAt(grid(30, 90, 6, 3, 58, 52, 9, 18, 44, C.amd, 'Helios', 'Helios 雙寬機櫃（72× MI450）'), 8),
        ...grid(30, 300, 8, 1, 42, 40, 8, 0, 40, C.cpu, 'EPYC', 'EPYC Venice CPU 機櫃：agent 沙盒 / 工具 / RL')] },
  ] };

const amdRack = {
  short: '機櫃', scale: 'Helios · 72 GPU · 2.9 EF FP4', title: 'Helios 機櫃 · 72× MI450（2026）', gap: 70, packed: true,
  intro: '鑽進一個 Helios 機櫃：OCP Open Rack Wide 雙寬設計（機櫃能力來自收購 ZT Systems），72 顆 MI450、31 TB HBM4、FP4 約 2.9 EF、scale-up 總頻寬 260 TB/s，全液冷。',
  layers: [
    { n: '機櫃底座 · 液冷', tag: 'now', z0: 0, desc: '雙寬機櫃底座與液冷歧管。', specs: ['OCP ORW', '液冷'],
      items: [B(40, 120, 380, 220, 6, C.rack, '', 'Helios 雙寬機櫃底座'), B(55, 318, 350, 16, 14, C.cool, '', '液冷歧管', { z: 6 })] },
    { n: '運算托盤 ×18', tag: 'now', z0: 6, desc: '左右兩疊共 18 個運算托盤，每個托盤 1 顆 EPYC + 4 顆 MI450。', specs: ['18 托盤', '72 GPU'],
      items: focusAt([...Array.from({ length: 9 }, (_, i) => B(55, 140, 150, 170, 6, C.amd, i === 8 ? '運算托盤' : '', '運算托盤（1 CPU + 4 GPU）', { z: i * 9 })),
        ...Array.from({ length: 9 }, (_, i) => B(255, 140, 150, 170, 6, C.amd, i === 8 ? '運算托盤' : '', '運算托盤（1 CPU + 4 GPU）', { z: i * 9 }))], 8) },
    { n: 'UALink scale-up 交換托盤', tag: 'mix', z0: 6, desc: 'Helios 用「UALink over Ethernet」（UALoE）：GPU 端說 UALink 協定，先跑在乙太網路交換晶片上；等原生 UALink 交換器成熟再切換。UALink 1.0：每通道 200 Gb/s、單網域最多 1,024 顆加速器、記憶體語意。', specs: ['UALink 1.0', '200G / lane', '≤1,024 加速器'],
      items: Array.from({ length: 6 }, (_, i) => B(214, 140, 32, 170, 9, C.sw, i === 5 ? 'Sw' : '', 'UALink（over Ethernet）交換托盤', { z: i * 13 })) },
    { n: '電源層', tag: 'now', z0: 92, desc: '電源 shelf，把設施電力轉換後供給整櫃。', specs: ['Power shelf'],
      items: [B(55, 140, 350, 170, 6, C.pwr, '電源 shelf', '電源 shelf')] },
  ] };

const amdTray = {
  short: '運算托盤', scale: '1× EPYC Venice + 4× MI450', title: 'Helios 運算托盤', gap: 75, packed: true,
  intro: '抽出一片運算托盤：1 顆 EPYC Venice CPU + 4 顆 MI450 GPU + Pensando Vulcano 800G AI NIC。CPU 與 GPU 之間走 PCIe 6 / Infinity Fabric。AMD 也有 CPU + GPU 同封裝的 APU（MI300A，共用 128 GB HBM3），是「融合」路線的先行者。',
  layers: [
    { n: '托盤 PCB + UALink 連接器', tag: 'now', z0: 0, desc: '托盤主機板與 scale-up 連接器。', specs: ['UALink 連接器'],
      items: [B(30, 80, 400, 300, 5, '#334155', '', '運算托盤 PCB'), ...grid(50, 88, 4, 1, 80, 16, 15, 0, 12, C.sw, '', 'UALink 連接器', { z: 5 })] },
    { n: '晶片：EPYC CPU · MI450 GPU · 網路', tag: 'now', z0: 5, desc: 'EPYC「Venice」（Zen 6、2nm、最高 256 核）負責主控、資料前處理與 agent 工具執行；4 顆 MI450（432 GB HBM4）；Pensando Vulcano 800G NIC 同時支援 UEC 與 UALink。', specs: ['Venice Zen 6', 'MI450 ×4', 'Vulcano 800G'],
      items: [...focusAt([50, 145, 250, 345].map(x => B(x, 115, 80, 85, 12, C.amd, 'MI450', 'Instinct MI450：432 GB HBM4')), 1),
        B(180, 225, 100, 70, 9, C.cpu, 'Venice', 'EPYC Venice（Zen 6）'), B(60, 225, 90, 70, 6, '#64748b', 'DDR5', 'CPU 記憶體'),
        ...[50, 145, 250, 345].map(x => B(x, 320, 80, 30, 8, C.nic, 'Vulcano', 'Pensando Vulcano 800G AI NIC（UEC）'))] },
    { n: '液冷冷板', tag: 'now', z0: 17, desc: '冷板壓在 GPU 與 CPU 上。', specs: ['液冷'],
      items: [...[50, 145, 250, 345].map(x => B(x - 2, 113, 84, 89, 4, C.cool, '', '冷板')), B(178, 223, 104, 74, 4, C.cool, '', '冷板'), B(40, 205, 380, 10, 6, C.cool, '', '液冷歧管')] },
  ] };
Object.assign(amdPackage, { short: 'GPU 封裝（3.5D）', scale: 'MI450 · 432 GB HBM4', intro: '最後拆開一顆 GPU 封裝。' + amdPackage.intro });

/* GOOGLE */
const ggPod = {
  short: '多 Pod 資料中心', scale: '數十萬顆 TPU', title: 'Google 多 Pod 資料中心', gap: 130,
  intro: '最外層：Google 把整個資料中心當成一台電腦。上層是多個 TPU Superpod + Axion CPU 叢集（agent 沙盒、工具執行、資料前處理）；下層是 Jupiter 網路 + OCS 光路交換與 Colossus 儲存。Pathways / Multislice 讓一個訓練任務跨多個 Pod。點閃爍的 Pod 往下拆；POD 裡有哪幾種機櫃、每種機櫃有哪些托盤，請看視圖下方的「POD 組成清單」。',
  layers: [
    { n: 'Jupiter 網路 · 儲存 · 量子', tag: 'mix', desc: 'Jupiter 資料中心網路以 OCS（MEMS 光路交換）取代傳統 spine，可依工作負載重組拓撲；Colossus 分散式儲存放資料、檢索索引與 agent 長期記憶。Willow 量子晶片是更遠期的另一條運算路線。', specs: ['Jupiter + OCS', 'Colossus', 'Willow（願景）'],
      items: [B(10, 10, 440, 440, 4, C.floor, '', '資料中心樓板'),
        ...grid(30, 30, 8, 1, 42, 40, 8, 0, 30, C.opt, 'OCS', 'Jupiter 網路 + OCS 光路交換'),
        ...grid(30, 300, 4, 1, 60, 130, 8, 0, 28, C.dpu, '儲存', 'Colossus 儲存'),
        B(310, 300, 30, 130, 22, C.hbm, '', '向量檢索 / 上下文快取'),
        B(350, 300, 90, 130, 30, '#ec4899', 'Willow', 'Willow 量子晶片（遠期願景）', F)] },
    { n: 'TPU Superpods + Axion CPU 叢集', tag: 'now', desc: '多個 Ironwood Superpod（每個 9,216 顆 TPU）負責訓練與推論；Axion Arm CPU 叢集負責 agent 的程式碼執行沙盒、瀏覽器、Gemini 工具呼叫與資料前處理。2025 起 TPU 也對外大規模供應（如 Anthropic）。', specs: ['Superpod ×N', 'Axion = 做'],
      items: [...focusAt(at([30, 235], [80, 190], 195, 100, 24, C.gg, 'Superpod', 'Ironwood Superpod（9,216 TPU）'), 0),
        ...grid(30, 300, 8, 1, 42, 40, 8, 0, 40, C.cpu, 'Axion', 'Axion CPU 機櫃：agent 沙盒 / 工具 / 前處理')] },
  ] };

const ggSuperpod = {
  short: 'Superpod', scale: '9,216 TPU · 42.5 EF FP8', title: 'Ironwood Superpod · 9,216 TPU', gap: 70, packed: true,
  intro: '鑽進一個 Superpod：144 個機櫃 × 64 顆 = 9,216 顆 TPU，FP8 42.5 EF、1.77 PB 共享 HBM。機櫃之間的 ICI 透過 OCS 連接，可以動態重組拓撲、繞過故障機櫃，並切成不同大小的 slice 給不同客戶。',
  layers: [
    { n: '144 個 TPU 機櫃', tag: 'now', z0: 0, desc: '12 × 12 個機櫃，每櫃 64 顆 TPU。', specs: ['144 櫃', '9,216 TPU', '1.77 PB HBM'],
      items: [B(30, 30, 400, 400, 4, '#1e293b', '', 'Superpod'), ...focusAt(grid(60, 60, 12, 12, 24, 24, 4, 4, 18, C.gg, '', 'TPU 機櫃（64 顆）', { z: 4 }), 64)] },
    { n: 'OCS 光路交換器', tag: 'now', z0: 0, desc: 'OCS 用 MEMS 微鏡把光束從一根光纖直接轉到另一根，不做光電轉換、與速率無關，幾乎零延遲；切換以毫秒計，適合重組拓撲而非逐封包交換。', specs: ['MEMS', '可重構 3D Torus'],
      items: [...grid(60, 36, 6, 1, 52, 16, 4, 0, 26, C.opt, '', 'OCS 光路交換器', { z: 4 }), ...grid(60, 408, 6, 1, 52, 16, 4, 0, 26, C.opt, '', 'OCS 光路交換器', { z: 4 })] },
  ] };

const cubeDesc = '立方體的一層：16 顆 TPU。每顆 TPU 都用銅線 ICI 和前後左右上下 6 個鄰居直連，所以 TPU 不需要 NVSwitch 這類交換晶片。';
const ggRack = {
  short: '機櫃（4×4×4）', scale: '64 TPU · 銅線 ICI', title: 'TPU 機櫃 · 4×4×4 立方', gap: 42, packed: true,
  intro: '鑽進一個機櫃：64 顆 TPU 排成 4×4×4 立方體。立方體內部用銅線 ICI 直連，立方體的 6 個面再用光纖接到 OCS，組成更大的 3D Torus。',
  layers: [
    { n: '機櫃底座', tag: 'now', z0: 0, desc: '機櫃結構。', specs: [], items: [B(110, 110, 240, 240, 4, C.rack, '', '機櫃底座')] },
    ...[0, 1, 2, 3].map(t => ({ n: `第 ${t + 1} 層 TPU（4×4）`, tag: 'now', z0: 4 + t * 24, desc: cubeDesc, specs: ['16 TPU', '6 鄰居 ICI'],
      items: t === 3 ? focusAt(grid(122, 122, 4, 4, 42, 42, 12, 12, 14, C.gg, 'TPU', `TPU（第 ${t + 1} 層）`), 5) : grid(122, 122, 4, 4, 42, 42, 12, 12, 14, C.gg, 'TPU', `TPU（第 ${t + 1} 層）`) })),
    { n: '往 OCS 的光纖', tag: 'now', z0: 4, desc: '立方體的外表面以光纖連到 OCS，讓 144 個立方體連成一個 Superpod。', specs: ['光纖', 'OCS'],
      items: [B(360, 110, 26, 240, 90, C.opt, '', '往 OCS 的光纖（立方體的面）'), B(110, 360, 240, 26, 90, C.opt, '', '往 OCS 的光纖（立方體的面）')] },
  ] };

const ggTray = {
  short: 'TPU 托盤', scale: '4 TPU + Axion 主機', title: 'TPU 托盤', gap: 75, packed: true,
  intro: '抽出一片托盤：4 顆 TPU、液冷冷板、ICI 連接埠。主機 CPU（逐步換成自研 Axion）透過 PCIe 管理 TPU、餵資料、跑 tokenizer，並可把 KV cache 卸載到主機記憶體；TPU 之間的資料不經過 CPU，直接走 ICI。',
  layers: [
    { n: '托盤 PCB + ICI 連接埠', tag: 'now', z0: 0, desc: '托盤主機板；前緣是 ICI 連接埠（銅線接鄰居、光纖接 OCS）。', specs: ['ICI 埠'],
      items: [B(40, 80, 380, 300, 5, '#334155', '', '托盤 PCB'), ...grid(60, 344, 6, 1, 48, 22, 10, 0, 10, C.opt, 'ICI', 'ICI 連接埠（銅 / 光）', { z: 5 })] },
    { n: '晶片：TPU ×4 · Axion 主機', tag: 'now', z0: 5, desc: '4 顆 Ironwood TPU；右側是到 Axion 主機 CPU 的 PCIe 連結。Google 把 CPU、TPU、網路一起協同設計。', specs: ['Ironwood ×4', 'Axion 主機', 'PCIe'],
      items: [...focusAt(at([80, 250], [110, 230], 110, 100, 12, C.gg, 'Ironwood', 'Ironwood TPU'), 0),
        B(380, 120, 30, 200, 8, C.cpu, 'Axion', 'PCIe → Axion 主機 CPU')] },
    { n: '液冷冷板', tag: 'now', z0: 17, desc: 'TPU 從 v3 起就是液冷，Google 是大規模液冷的先行者。', specs: ['液冷'],
      items: [...at([78, 248], [108, 228], 114, 104, 4, C.cool, '', '冷板'), B(60, 90, 340, 10, 6, C.cool, '', '液冷管路')] },
  ] };
Object.assign(ggPackage, { short: 'TPU 封裝', scale: 'Ironwood · 192 GB HBM3E', intro: '最後拆開一顆 TPU。' + ggPackage.intro });

const VENDORS = [
  { id: 'nv', n: 'NVIDIA', k: '#76b900', levels: [nvPod, nvRack, nvTray, nvPackage],
    road: [
      ['2024', 'Blackwell GB200 NVL72', '2 晶粒、HBM3E 192 GB、NVLink 5 1.8 TB/s，72 GPU 一櫃'],
      ['2025', 'Blackwell Ultra GB300 NVL72', 'HBM3E 288 GB、ConnectX-8 800G、Spectrum-XGS'],
      ['2026', 'Vera Rubin NVL144 + Rubin CPX', 'HBM4、NVLink 6 3.6 TB/s、CX-9 1.6T、BlueField-4、CPO 交換器量產'],
      ['2027', 'Rubin Ultra NVL576（Kyber）', '4 晶粒、HBM4E ~1 TB、垂直刀片、800V HVDC', 1],
      ['2028', 'Feynman', '下一代 HBM、更多 3D 堆疊與光學（細節未公布）', 1]],
    strat: ['<b>全棧垂直整合</b>：CPU + GPU + DPU + NIC + 交換器 + 機櫃 + CUDA，一家全包。', '<b>NVLink 是護城河</b>，但用 NVLink Fusion 開放給第三方 CPU / ASIC，把對手拉進自己的生態。', '<b>機櫃即產品</b>：從 NVL72 到 Kyber NVL576，單櫃功率從 ~130 kW 走向 ~600 kW，推動 800V 直流與全液冷。', '<b>光進機櫃</b>：先在交換器上 CPO，再讓 NVLink 走光。', '<b>CPU 重新變重要</b>：Vera 可單獨成櫃（Meta 大規模 Grace-only 部署），CPU 與 GPU 用 NVLink-C2C 共享記憶體，BlueField-4 上下文記憶體儲存讓 agent 的 KV cache 跨回合重用。', '<b>延伸到量子</b>：NVQLink / CUDA-Q 讓 GPU 成為 QPU 的控制與糾錯核心。'] },
  { id: 'amd', n: 'AMD', k: '#e3342f', levels: [amdPod, amdRack, amdTray, amdPackage],
    road: [
      ['2023', 'MI300X', 'CDNA 3、3.5D chiplet、192 GB HBM3'],
      ['2024', 'MI325X', '256 GB HBM3E'],
      ['2025', 'MI350X / MI355X', 'CDNA 4、N3P、288 GB HBM3E、FP4/FP6；Pollara 400 UEC NIC'],
      ['2026', 'MI450 + Helios 機櫃', '432 GB HBM4、UALink、Venice、Vulcano 800G、72 GPU 整櫃'],
      ['2027', 'MI500 + Verano', '下一代機櫃方案（細節未公布）', 1]],
    strat: ['<b>開放對抗封閉</b>：UALink（scale-up）、UEC（scale-out）、OCP 機櫃、ROCm 開源，聯合整個產業對抗 NVLink / CUDA。', '<b>封裝領先</b>：最早量產 3.5D（2.5D 中介層 + 3D 混合鍵合），chiplet 讓良率與產品組合更靈活。', '<b>記憶體容量優勢</b>：每代 HBM 容量都比同期 NVIDIA 大，主打大模型推論的 TCO。', '<b>補齊整櫃能力</b>：收購 ZT Systems 取得機櫃設計，Helios 首次與 NVL 機櫃正面對決。', '<b>CPU + GPU 雙引擎</b>：agent 推升 EPYC 需求；MI300A 已示範 CPU 與 GPU 同封裝共用 HBM，是「融合」路線的先行者。', '<b>每年一代</b>的節奏，並與 OpenAI、Oracle、Meta 綁定大規模部署。'] },
  { id: 'gg', n: 'Google', k: '#4285f4', levels: [ggPod, ggSuperpod, ggRack, ggTray, ggPackage],
    road: [
      ['2021', 'TPU v4', '首次以 OCS 光路交換組 4,096 顆 Pod'],
      ['2023', 'TPU v5e / v5p', 'v5p：8,960 顆 Pod'],
      ['2024', 'TPU v6e Trillium', '256×256 MXU、能效大幅提升'],
      ['2025', 'TPU v7 Ironwood', '雙晶粒、192 GB HBM3E、9,216 顆 Superpod、42.5 EF'],
      ['2026–27', 'TPU v8（傳）', '與 Broadcom、聯發科分工；HBM4、更大 Pod', 1]],
    strat: ['<b>系統級協同設計</b>：TPU、Axion CPU、Jupiter 網路、OCS、液冷、XLA 編譯器、Gemini 模型一起設計。', '<b>不用交換晶片的 scale-up</b>：ICI 直連 3D Torus + OCS 光路交換，便宜、省電、可重構。', '<b>規模優先於單晶片</b>：單顆 TPU 不一定最強，但一個 Pod 9,216 顆、可共享 1.77 PB HBM。', '<b>從自用到外賣</b>：Google Cloud 對外供應 TPU，Anthropic 等大客戶大量採用。', '<b>Agent 全棧</b>：Axion CPU + Titanium + TPU + 儲存 + Gemini + agent 平台，從晶片到 agent 執行環境都是自己的。', '<b>多元設計夥伴</b>：Broadcom 之外加入聯發科，降低成本並分散供應。'] },
];

/* ---------- engine ---------- */
const stage = $('#stage'), wrap = $('#sceneWrap'), viewer = $('#viewer'), tooltip = $('#tooltip'), info = $('#info'), list = $('#layerList'), explodeIn = $('#explode');
const badgeEl = $('#lvlBadge');
let vendor = VENDORS[0], levelIdx = 0, scene = null;
let rx = 58, rz = -38, spin = false, isolate = -1, selBox = null, busy = false, playTok = 0, targetExplode = 0.7;
const layerEls = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function shade(h, f) { const [r, g, b] = hexRgb(h); const m = v => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${m(r)},${m(g)},${m(b)})`; }
function lum(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

function makeBox(it, li, bi) {
  const b = el('div', 'box' + (it.future ? ' future' : '') + (it.focus ? ' focus' : ''));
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
  side(it.w, h, 0, it.d, 'top', 'rotateX(90deg)', .62);
  side(it.w, h, 0, 0, 'top', 'rotateX(90deg)', .8);
  side(h, it.d, 0, 0, 'left', 'rotateY(-90deg)', .7);
  side(h, it.d, it.w, 0, 'left', 'rotateY(-90deg)', .52);
  return b;
}
function layerHeight(L) { return Math.max(...L.items.map(i => (i.z || 0) + i.h)); }
function badge(tag) { return tag === 'future' ? '<span class="badge f">願景</span>' : tag === 'mix' ? '<span class="badge f">現況→願景</span>' : '<span class="badge">已公布</span>'; }

function drawStepper() {
  const mt = $('#modeTabs'); mt.innerHTML = '';
  vendor.levels.forEach((L, i) => {
    if (i) mt.appendChild(el('span', 'sep', '›'));
    const b = el('button', i === levelIdx ? 'on' : (i < levelIdx ? 'done' : ''), `<i>${i + 1}</i>${L.short}`);
    b.style.setProperty('--k', vendor.k);
    b.onclick = () => { playTok++; setPlay(false); go(i); };
    mt.appendChild(b);
  });
  $('#upBtn').disabled = levelIdx === 0;
  $('#downBtn').disabled = levelIdx === vendor.levels.length - 1;
}

function buildScene() {
  scene = vendor.levels[levelIdx];
  stage.innerHTML = ''; layerEls.length = 0; isolate = -1; selBox = null;
  let cum = 0;
  scene.layers.forEach((L, li) => {
    if (!scene.packed) { L._z0 = cum; cum += layerHeight(L) + 4; } else L._z0 = L.z0;
    const le = el('div', 'layer'); le.dataset.l = li;
    L.items.forEach((it, bi) => le.appendChild(makeBox(it, li, bi)));
    stage.appendChild(le); layerEls.push(le);
  });
  list.innerHTML = '';
  list.style.setProperty('--k', vendor.k);
  const sm = document.querySelector('.layers summary'); if (sm) sm.textContent = `這一層的組成（${scene.layers.length} 層）`;
  scene.layers.forEach((L, li) => {
    const sw = L.items.find(i => i.label && i.c !== C.floor && i.c !== '#334155' && i.c !== C.rack) || L.items[0];
    const item = el('li', '', `<span class="sw" style="background:${sw.c}"></span><span class="t">${li + 1}. ${L.n}</span>${badge(L.tag)}`);
    item.onclick = () => { isolate = isolate === li ? -1 : li; showLayer(li); applyIsolate(); };
    list.appendChild(item);
  });
  const n = vendor.levels.length;
  badgeEl.style.setProperty('--k', vendor.k);
  badgeEl.innerHTML = `<span class="lv">LEVEL ${levelIdx + 1} / ${n}</span><b>${scene.short}</b><span class="sc">${scene.scale}</span>`;
  drawStepper(); showIntro(); applyExplode();
}
function applyIsolate() {
  layerEls.forEach((le, i) => { le.classList.toggle('dim', isolate >= 0 && i !== isolate); le.classList.toggle('hl', i === isolate); });
  [...list.children].forEach((li, i) => li.classList.toggle('on', i === isolate));
}
function layerZ(i, e = +explodeIn.value) { return scene.layers[i]._z0 + i * scene.gap * e; }
function applyExplode(force) {
  layerEls.forEach((le, i) => { le.style.transform = `translateZ(${layerZ(i)}px)`; });
  stage.dataset.h = Math.max(...scene.layers.map((L, i) => layerZ(i) + layerHeight(L)));
  applyView(force);
}
function T(zoom = 1, f = null) {
  const vw = viewer.clientWidth, vh = viewer.clientHeight;
  const H = +stage.dataset.h || 0;
  const rad = rx * Math.PI / 180;
  const s = Math.min(1.05, vw / 660, vh / (600 * Math.cos(rad) + H * Math.sin(rad) + 140));
  const t = f ? `translate3d(${230 - f.x}px,${230 - f.y}px,${-f.z}px)` : `translateZ(${-H / 2}px)`;
  return `scale(${s * zoom}) rotateX(${rx}deg) rotateZ(${rz}deg) ${t}`;
}
function applyView(force) { if (busy && !force) return; stage.style.transform = T(); }
function focusPoint() {
  for (let li = 0; li < scene.layers.length; li++) {
    const it = scene.layers[li].items.find(i => i.focus);
    if (it) return { x: it.x + it.w / 2, y: it.y + it.d / 2, z: layerZ(li) + (it.z || 0) + it.h / 2 };
  }
  return null;
}
function animateExplode(from, to, dur) {
  return new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
      explodeIn.value = from + (to - from) * ease; applyExplode(true);
      k < 1 ? requestAnimationFrame(step) : res();
    };
    requestAnimationFrame(step);
  });
}
const EASE_IN = 'cubic-bezier(.55,0,.3,1)', EASE_OUT = 'cubic-bezier(.15,.7,.25,1)';
async function go(to) {
  const n = vendor.levels.length;
  if (busy || to < 0 || to >= n || to === levelIdx) return;
  busy = true; tooltip.style.opacity = 0; viewer.classList.add('busy');
  const deeper = to > levelIdx, adjacent = Math.abs(to - levelIdx) === 1;
  // 1) zoom out of current level (into its focus item when going one level deeper)
  const f = deeper && adjacent ? focusPoint() : null;
  if (f) { stage.querySelector('.box.focus')?.classList.add('zooming'); await sleep(350); }
  stage.style.transition = `transform 1s ${EASE_IN}`; wrap.style.transition = 'opacity .8s ease-in .2s';
  stage.style.transform = f ? T(4.5, f) : T(deeper ? 2.6 : 0.3);
  wrap.style.opacity = 0;
  await sleep(1000);
  // 2) build next level and fly in
  levelIdx = to;
  explodeIn.value = deeper ? 0 : targetExplode;
  stage.style.transition = 'none'; wrap.style.transition = 'none';
  buildScene();
  const g = !deeper && adjacent ? focusPoint() : null;
  stage.style.transform = g ? T(4.5, g) : T(deeper ? 0.3 : 2.6);
  void stage.offsetWidth;
  stage.style.transition = `transform 1s ${EASE_OUT}`; wrap.style.transition = 'opacity .7s ease-out';
  stage.style.transform = T(); wrap.style.opacity = 1;
  await sleep(1000);
  stage.style.transition = 'none';
  // 3) peel the layers apart
  if (deeper) await animateExplode(0, targetExplode, 1200);
  busy = false; viewer.classList.remove('busy'); applyView();
}
function showIntro() {
  const nxt = vendor.levels[levelIdx + 1];
  info.innerHTML = `<h4>${scene.title}</h4><p>${scene.intro}</p>${nxt ? `<button class="deeper">↓ 往下拆：${nxt.short}</button>` : '<p style="color:var(--ink3);font-size:12.5px">已經拆到最底層。按 ↑ 或上方步驟可以回到 POD。</p>'}`;
  bindDeeper();
}
function showLayer(li, it) {
  const L = scene.layers[li], nxt = vendor.levels[levelIdx + 1];
  info.innerHTML = `${it ? `<h4>${it.label || it.tip.split('：')[0]}${it.future ? ' <span class="badge f">願景</span>' : ''}</h4><p>${it.tip}</p>${it.focus && nxt ? `<button class="deeper">↓ 鑽進去：${nxt.short}</button>` : ''}<hr style="border:0;border-top:1px solid var(--line)">` : ''}
    <h4 style="font-size:${it ? 14 : 16}px">${L.n} ${badge(L.tag)}</h4><p>${L.desc}</p>${L.specs && L.specs.length ? `<div class="specs">${L.specs.map(s => `<span>${s}</span>`).join('')}</div>` : ''}`;
  bindDeeper();
}
function bindDeeper() { const b = info.querySelector('.deeper'); if (b) b.onclick = () => { playTok++; setPlay(false); go(levelIdx + 1); }; }

/* interactions */
let down = null;
viewer.addEventListener('pointerdown', e => { if (busy || e.target.closest('.vctl')) return; down = { x: e.clientX, y: e.clientY, rx, rz, t: e.target, moved: false }; });
window.addEventListener('pointermove', e => {
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) > 5) { down.moved = true; viewer.classList.add('drag'); tooltip.style.opacity = 0; }
    if (down.moved) { rz = down.rz + dx * 0.4; rx = Math.max(0, Math.min(88, down.rx - dy * 0.3)); applyView(); }
    return;
  }
  if (busy || !viewer.contains(e.target)) { tooltip.style.opacity = 0; return; }
  const b = e.target.closest && e.target.closest('.box');
  if (!b) { tooltip.style.opacity = 0; return; }
  const it = scene.layers[b.dataset.l].items[b.dataset.b];
  const r = viewer.getBoundingClientRect();
  tooltip.innerHTML = `<b>${it.label || scene.layers[b.dataset.l].n}</b><br>${it.tip}${it.focus && levelIdx < vendor.levels.length - 1 ? '<br><i>點兩下鑽進去 ↓</i>' : ''}`;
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
viewer.addEventListener('dblclick', e => {
  const b = e.target.closest && e.target.closest('.box.focus');
  if (b) { playTok++; setPlay(false); go(levelIdx + 1); }
});
explodeIn.addEventListener('input', () => { targetExplode = +explodeIn.value; applyExplode(); });
document.querySelectorAll('.btns [data-view]').forEach(btn => btn.addEventListener('click', () => {
  const v = btn.dataset.view;
  if (v === 'iso') { rx = 58; rz = -38; } else if (v === 'top') { rx = 0; rz = 0; } else { rx = 82; rz = -20; }
  applyView();
}));
const spinBtn = $('#spinBtn');
spinBtn.onclick = () => { spin = !spin; spinBtn.classList.toggle('on', spin); if (spin) loop(); };
function loop() { if (!spin) return; if (!down && !busy) { rz += 0.25; applyView(); } requestAnimationFrame(loop); }
window.addEventListener('resize', () => applyView());
$('#upBtn').onclick = () => { playTok++; setPlay(false); go(levelIdx - 1); };
$('#downBtn').onclick = () => { playTok++; setPlay(false); go(levelIdx + 1); };

/* auto play: POD → … → package */
const playBtn = $('#playBtn');
function setPlay(on) { playBtn.classList.toggle('on', on); playBtn.textContent = on ? '■ 停止' : '▶ 從 POD 自動拆解'; }
async function autoplay() {
  const tok = ++playTok; setPlay(true);
  if (levelIdx !== 0) { await go(0); await sleep(300); }
  else { explodeIn.value = 0; applyExplode(); await sleep(400); await animateExplode(0, targetExplode, 1200); }
  for (let i = 1; i < vendor.levels.length; i++) {
    await sleep(2600); if (tok !== playTok) return;
    await go(i); if (tok !== playTok) return;
  }
  setPlay(false);
}
playBtn.onclick = () => { if (playBtn.classList.contains('on')) { playTok++; setPlay(false); } else autoplay(); };

/* vendor tabs */
const vt = $('#vendorTabs');
/* ---------- POD bill of materials: rack types → tray types ---------- */
const TRAY_C = { cmp: null, nvs: '#a855f7', ual: '#a855f7', pwr: '#eab308', mgmt: '#64748b', tor: '#64748b', cpu: '#3b82f6', host: '#14b8a6', sw: '#f59e0b', ocs: '#f59e0b', patch: '#94a3b8', sto: '#84cc16', srv: '#0ea5e9', cdu: '#38bdf8', bbu: '#ef4444', tpu: null };
const POD_BOM = {
  nv: { note: '以 GB300 NVL72 / Vera Rubin NVL144（Oberon 機櫃）為例。DGX SuperPOD 以 8 個 GPU 櫃（576 顆 GPU）為一個擴充單元，大型 AI 工廠可達上千櫃。',
    racks: [
      { n: 'GPU 運算櫃', sub: 'NVL72 / Vera Rubin NVL144', role: '主角：72 個 GPU 封裝用 NVLink 連成「一顆大 GPU」，負責訓練與推論。', qty: 'POD 裡最多',
        slots: [['mgmt', 1], ['pwr', 4], ['cmp', 10], ['nvs', 9], ['cmp', 8], ['pwr', 4]],
        trays: [['cmp', '×18', '運算托盤', '每片 2 顆 CPU（Grace / Vera）+ 4 顆 GPU，加 SuperNIC 與 DPU'], ['nvs', '×9', 'NVLink 交換托盤', '每片 2 顆 NVLink Switch 晶片，把 72 顆 GPU 全部互連'], ['pwr', '約 6–8', '電源 shelf', '把設施電力轉成機櫃用電（Kyber 世代改 800V 直流）'], ['mgmt', '×1–2', '管理交換器', '帶外管理網路（監控、開關機）']],
        extra: '不是托盤但很重要：背後的 NVLink 銅纜背板（約 5,000 條線）、液冷歧管。' },
      { n: 'CPU 機櫃', sub: 'Vera / Grace / x86', role: 'Agent 的「手」：工具執行、程式沙盒、RL 環境、資料前處理。', qty: '依 agent / RL 負載而定，比例上升中',
        slots: [['tor', 2], ['cpu', 16], ['pwr', 2]],
        trays: [['cpu', '數十台', 'CPU 伺服器（1U / 2U）', '每台 1–2 顆 CPU + 大量記憶體'], ['tor', '×1–2', '機櫃頂交換器（ToR）', '連到資料中心網路'], ['pwr', '×2', '電源', '']] },
      { n: 'Scale-out 網路櫃', sub: 'Leaf / Spine', role: '把幾百到上千個 GPU 櫃連在一起的交換器。', qty: '每一群 GPU 櫃一組',
        slots: [['sw', 10], ['patch', 6], ['pwr', 2]],
        trays: [['sw', '多台', '交換器', 'Quantum-X800 InfiniBand 或 Spectrum-X 乙太網路（2026 起有 CPO 光學版）'], ['patch', '多個', '光纖配線架', '整理成千上萬條光纖'], ['pwr', '×2', '電源', '']] },
      { n: '儲存櫃', sub: '含上下文記憶體儲存', role: '放訓練資料、模型檢查點，以及 agent 的 KV cache（上下文）。', qty: '數櫃到數十櫃',
        slots: [['tor', 2], ['sto', 14], ['pwr', 2]],
        trays: [['sto', '多台', '儲存節點', 'NVMe 快閃；BlueField-4 驅動上下文記憶體儲存'], ['tor', '×1–2', 'ToR 交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: '管理 / 控制櫃', sub: 'Control plane', role: '整座 POD 的「大腦中樞」：排程、監控、網路管理。', qty: '少數幾櫃',
        slots: [['tor', 2], ['srv', 8], ['pwr', 2]],
        trays: [['srv', '數台', '管理伺服器', '跑 Mission Control / Base Command、UFM 網路管理'], ['tor', '×2', '管理 / 帶外交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: '基礎設施櫃', sub: '冷卻 · 電力', role: '讓 GPU 櫃活下去：冷卻液分配、電力備援。', qty: '每排機櫃都需要',
        slots: [['cdu', 6], ['bbu', 4], ['pwr', 4]],
        trays: [['cdu', '×1 套', 'CDU 冷卻分配單元', '把冷卻液送進每個 GPU 櫃'], ['bbu', '多組', '電池備援 BBU', '應付瞬間斷電與功率尖峰'], ['pwr', '—', '電源側櫃', 'Kyber 世代的 800V 直流電源']] },
    ] },
  amd: { note: '以 2026 年 Helios（MI450）為例。Helios 部分托盤數量官方未完整公布，以下以公開資訊與一般 AI 叢集架構示意。',
    racks: [
      { n: 'GPU 運算櫃', sub: 'Helios（OCP 雙寬）', role: '72 顆 MI450 用 UALink 連成一個 scale-up 網域。', qty: 'POD 裡最多',
        slots: [['mgmt', 1], ['pwr', 2], ['cmp', 9], ['ual', 4], ['cmp', 9], ['pwr', 2]],
        trays: [['cmp', '×18', '運算托盤', '每片 1 顆 EPYC Venice + 4 顆 MI450 + Pensando Vulcano NIC'], ['ual', '數片（未公布）', 'UALink 交換托盤', '先以 UALink over Ethernet 方式運作'], ['pwr', '多片', '電源 shelf', ''], ['mgmt', '×1–2', '管理交換器', '']],
        extra: '雙寬機櫃：運算托盤分左右兩疊；全液冷。' },
      { n: 'CPU 機櫃', sub: 'EPYC Venice', role: 'Agent 沙盒、工具執行、RL 環境。', qty: '依負載而定',
        slots: [['tor', 2], ['cpu', 16], ['pwr', 2]],
        trays: [['cpu', '數十台', 'EPYC 伺服器', '最高 256 核 / 顆'], ['tor', '×1–2', 'ToR 交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: 'UEC 網路櫃', sub: 'Leaf / Spine', role: '標準乙太網路 + UEC 協定，把 Helios 櫃連起來。', qty: '每一群 GPU 櫃一組',
        slots: [['sw', 10], ['patch', 6], ['pwr', 2]],
        trays: [['sw', '多台', '乙太網路交換器', 'Broadcom Tomahawk 6 等多家供應'], ['patch', '多個', '光纖配線架', ''], ['pwr', '×2', '電源', '']] },
      { n: '儲存櫃', sub: 'Salina DPU', role: '資料、檢查點、向量資料庫；CXL 記憶體池是下一步。', qty: '數櫃到數十櫃',
        slots: [['tor', 2], ['sto', 14], ['pwr', 2]],
        trays: [['sto', '多台', '儲存節點', 'Pensando Salina DPU 卸載儲存與前端網路'], ['tor', '×1–2', 'ToR 交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: '管理 / 控制櫃', sub: 'Control plane', role: '排程、監控、叢集管理（ROCm 生態工具）。', qty: '少數幾櫃',
        slots: [['tor', 2], ['srv', 8], ['pwr', 2]],
        trays: [['srv', '數台', '管理伺服器', ''], ['tor', '×2', '管理交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: '基礎設施櫃', sub: '冷卻 · 電力', role: '冷卻液分配與電力備援。', qty: '每排機櫃都需要',
        slots: [['cdu', 6], ['bbu', 4], ['pwr', 4]],
        trays: [['cdu', '×1 套', 'CDU 冷卻分配單元', ''], ['bbu', '多組', '電池備援 BBU', ''], ['pwr', '—', '配電', '']] },
    ] },
  gg: { note: '以 Ironwood Superpod（144 個 TPU 櫃、9,216 顆 TPU）為例；TPU 托盤與主機的配置參考 TPU v4 / v5p 公開架構。',
    racks: [
      { n: 'TPU 機櫃', sub: '4×4×4 立方', role: '64 顆 TPU 用銅線 ICI 直接連成立方體，不需要交換晶片。', qty: '144 櫃 / Superpod',
        slots: [['tor', 1], ['host', 4], ['tpu', 8], ['host', 4], ['tpu', 8], ['pwr', 2]],
        trays: [['tpu', '×16', 'TPU 托盤', '每片 4 顆 TPU，液冷'], ['host', '×16', '主機伺服器', 'Axion / x86 CPU，每台管理 4 顆 TPU、餵資料'], ['tor', '×1', 'ToR 交換器', '主機連到 Jupiter 資料中心網路'], ['pwr', '多片', '電源', '']],
        extra: '立方體外表面的 ICI 光纖接到 OCS 機櫃。' },
      { n: 'OCS 光路交換櫃', sub: 'Palomar', role: '用微鏡把 144 個立方體連成一個 Superpod，可隨時重組。', qty: '數十台 OCS',
        slots: [['ocs', 8], ['patch', 8], ['pwr', 2]],
        trays: [['ocs', '多台', 'OCS 光路交換器', 'MEMS 微鏡，不做光電轉換'], ['patch', '多個', '光纖配線架', ''], ['pwr', '×2', '電源', '']] },
      { n: 'Axion CPU 機櫃', sub: 'Agent / 一般運算', role: 'Gemini 工具呼叫、程式沙盒、資料前處理。', qty: '依負載而定',
        slots: [['tor', 2], ['cpu', 16], ['pwr', 2]],
        trays: [['cpu', '數十台', 'Axion 伺服器', '搭 Titanium 卸載卡'], ['tor', '×1–2', 'ToR 交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: 'Jupiter 網路櫃', sub: '資料中心網路', role: '連接主機、儲存與其他 Pod（Multislice）。', qty: '每個區塊一組',
        slots: [['sw', 10], ['ocs', 4], ['pwr', 2]],
        trays: [['sw', '多台', 'Jupiter 交換器', 'Google 自研'], ['ocs', '多台', 'OCS（取代傳統 spine）', ''], ['pwr', '×2', '電源', '']] },
      { n: '儲存櫃', sub: 'Colossus', role: '資料、檢查點、檢索索引、agent 長期記憶。', qty: '數十櫃',
        slots: [['tor', 2], ['sto', 14], ['pwr', 2]],
        trays: [['sto', '多台', '儲存節點', ''], ['tor', '×1–2', 'ToR 交換器', ''], ['pwr', '×2', '電源', '']] },
      { n: '基礎設施櫃', sub: '冷卻 · 電力', role: 'Google 自研液冷 CDU（已開源給 OCP），以及電力備援。', qty: '每排機櫃都需要',
        slots: [['cdu', 6], ['bbu', 4], ['pwr', 4]],
        trays: [['cdu', '×1 套', 'CDU 冷卻分配單元', ''], ['bbu', '多組', '電池備援', ''], ['pwr', '—', '配電', '']] },
    ] },
};
let bomIdx = 0;
function drawBom() {
  const bom = POD_BOM[vendor.id], box = $('#podBom');
  const col = t => TRAY_C[t] || vendor.k;
  const nTray = new Set(bom.racks.flatMap(r => r.trays.map(t => t[2]))).size;
  if (bomIdx >= bom.racks.length) bomIdx = 0;
  const r = bom.racks[bomIdx];
  const total = r.slots.reduce((a, s) => a + s[1], 0);
  box.style.setProperty('--k', vendor.k);
  box.innerHTML = `<p class="bom-sum">一個 ${vendor.n} POD 裡有 <b>${bom.racks.length} 種機櫃</b>、<b>${nTray} 種托盤 / 設備</b>。點下面的機櫃看裡面裝了什麼。</p>
    <div class="rk-pick">${bom.racks.map((x, i) => `<button class="${i === bomIdx ? 'on' : ''}" data-i="${i}">${x.n}</button>`).join('')}</div>
    <div class="rk">
      <div class="elev-wrap"><div class="elev" aria-label="${r.n} 機櫃正面示意">${r.slots.map(s => Array.from({ length: s[1] }, () => `<span style="background:${col(s[0])};height:${Math.max(5, Math.min(13, 260 / total)) - 2}px"></span>`).join('')).join('')}</div><small>機櫃正面示意</small></div>
      <div class="rk-body">
        <h5>${r.n} <small>${r.sub}</small></h5>
        <p>${r.role}</p>
        <div class="rk-qty">在 POD 裡的數量：${r.qty}</div>
        <ul class="trays">${r.trays.map(t => `<li><i style="background:${col(t[0])}"></i><span class="q">${t[1]}</span><span><b>${t[2]}</b>${t[3] ? `<small>${t[3]}</small>` : ''}</span></li>`).join('')}</ul>
        ${r.extra ? `<div class="rk-x">${r.extra}</div>` : ''}
      </div>
    </div>
    <p class="note small">${bom.note}</p>`;
  box.querySelectorAll('.rk-pick button').forEach(b => b.onclick = () => { bomIdx = +b.dataset.i; drawBom(); });
}
function drawVendorInfo() {
  drawBom();
  $('#roadmap').innerHTML = `<h4>${vendor.n} 路線圖</h4><ul class="tl" style="--k:${vendor.k}">${vendor.road.map(r => `<li class="${r[3] ? 'f' : ''}"><span class="y">${r[0]}</span><span><b>${r[1]}</b>${r[2]}</span></li>`).join('')}</ul>`;
  $('#strategy').innerHTML = `<h4>${vendor.n} 的終極願景</h4><ul>${vendor.strat.map(s => `<li>${s}</li>`).join('')}</ul>`;
}
VENDORS.forEach(v => {
  const b = el('button', v === vendor ? 'on' : '', v.n); b.style.setProperty('--k', v.k);
  b.onclick = () => {
    if (busy) return;
    playTok++; setPlay(false);
    vendor = v; levelIdx = 0; bomIdx = 0; [...vt.children].forEach(x => x.classList.toggle('on', x === b));
    drawVendorInfo(); explodeIn.value = targetExplode; buildScene();
  };
  vt.appendChild(b);
});
drawVendorInfo(); buildScene();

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
/* =========================================================
 * 6. PACKAGING DIAGRAMS
 * ========================================================= */
(function pkg() {
  const sub = '#6b7280', intp = '#c0c7d0', chip = '#3d7be8', hbm = '#8b5cf6', pcb = '#15803d', bump = '#f59e0b';
  const hbmStack = (x, y, n) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y - (i + 1) * 9}" width="44" height="8" rx="1.5" fill="${hbm}" opacity="${1 - i * 0.07}"/>`).join('') + Array.from({ length: n }, (_, i) => `<line x1="${x + 14}" y1="${y - i * 9}" x2="${x + 14}" y2="${y - i * 9 - 9}" stroke="#fde68a" stroke-width="1.3"/><line x1="${x + 30}" y1="${y - i * 9}" x2="${x + 30}" y2="${y - i * 9 - 9}" stroke="#fde68a" stroke-width="1.3"/>`).join('');
  const bumps = (x, y, w) => Array.from({ length: Math.floor(w / 9) }, (_, i) => `<circle cx="${x + 4 + i * 9}" cy="${y}" r="2.2" fill="${bump}"/>`).join('');
  const T = (x, y, t, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}" font-size="10.5" fill="currentColor">${t}</text>`;
  const D = {
    '2D': `<rect x="10" y="132" width="260" height="14" rx="2" fill="${pcb}"/>${T(140, 160, '主機板 PCB')}
      <rect x="25" y="108" width="80" height="22" rx="3" fill="${sub}"/><rect x="40" y="88" width="50" height="20" rx="2" fill="${chip}"/>${T(65, 82, '處理器')}
      <rect x="175" y="108" width="80" height="22" rx="3" fill="${sub}"/><rect x="190" y="88" width="50" height="20" rx="2" fill="${hbm}"/>${T(215, 82, '記憶體')}
      <path d="M105 120 H175" stroke="#ef4444" stroke-width="2.5" stroke-dasharray="5 4"/>${T(140, 113, '幾公分的長路')}`,
    '2.5D': `<rect x="10" y="132" width="260" height="14" rx="2" fill="${sub}"/>${T(140, 160, '封裝基板')}
      <rect x="25" y="114" width="230" height="14" rx="2" fill="${intp}"/>${T(140, 124, '中介層 / 矽橋（超細走線）')}
      ${bumps(30, 112, 220)}
      <rect x="40" y="80" width="44" height="30" rx="2" fill="${hbm}"/>${T(62, 74, 'HBM')}
      <rect x="95" y="76" width="90" height="34" rx="2" fill="${chip}"/>${T(140, 70, '運算晶粒')}
      <rect x="196" y="80" width="44" height="30" rx="2" fill="${hbm}"/>${T(218, 74, 'HBM')}
      <path d="M84 104 H95 M185 104 H196" stroke="#22c55e" stroke-width="3"/>`,
    '3D': `<rect x="10" y="132" width="260" height="14" rx="2" fill="${sub}"/>${T(140, 160, '封裝基板')}
      ${bumps(80, 129, 120)}
      <rect x="80" y="104" width="120" height="22" rx="2" fill="${chip}"/>${T(140, 119, '下層晶粒（邏輯 / I/O）', 'middle').replace('currentColor', '#fff')}
      <rect x="80" y="80" width="120" height="22" rx="2" fill="#0ea5e9"/>${T(140, 95, '上層晶粒（運算 / SRAM）').replace('currentColor', '#fff')}
      ${[100, 120, 140, 160, 180].map(x => `<line x1="${x}" y1="80" x2="${x}" y2="126" stroke="#fde68a" stroke-width="1.5"/>`).join('')}
      ${T(140, 72, '垂直疊起來，TSV / 混合鍵合直通')}`,
    '3.5D': `<rect x="10" y="132" width="260" height="14" rx="2" fill="${sub}"/>${T(140, 160, '封裝基板')}
      <rect x="25" y="114" width="230" height="14" rx="2" fill="${intp}"/>${bumps(30, 112, 220)}
      ${hbmStack(35, 110, 7)}${T(57, 40, 'HBM')}
      <rect x="95" y="88" width="90" height="22" rx="2" fill="${sub}"/><text x="140" y="103" text-anchor="middle" font-size="10" fill="#fff">I/O 基底晶粒</text>
      <rect x="99" y="64" width="40" height="22" rx="2" fill="${chip}"/><rect x="141" y="64" width="40" height="22" rx="2" fill="${chip}"/>${T(140, 57, '運算晶粒疊上去')}
      ${hbmStack(200, 110, 7)}${T(222, 40, 'HBM')}`,
  };
  const CARDS = [
    ['2D', '傳統封裝', '每顆晶片各自封裝，再透過主機板連線。', '便宜、成熟', '距離長、頻寬低、耗電', '一般電腦的 CPU 與記憶體條'],
    ['2.5D', '並排在中介層上', '晶粒與 HBM 並排放在一塊有超細線路的「中介層」上，距離只有幾毫米。', '頻寬大增，各晶粒可用不同製程', '中介層貴、面積受限，產能吃緊', 'NVIDIA Blackwell、Google TPU（CoWoS）、Intel（EMIB）'],
    ['3D', '垂直堆疊', '晶粒直接疊在晶粒上，用 TSV 或混合鍵合上下相連。', '距離最短、密度最高、最省電', '散熱困難、良率與測試更難', 'HBM 記憶體、AMD 3D V-Cache、Intel Foveros'],
    ['3.5D', '2.5D + 3D 一起用', '先把運算晶粒疊在基底晶粒上（3D），再和 HBM 並排放在中介層上（2.5D）。', '兼顧垂直的短距離與水平的大面積', '最複雜、最貴', 'AMD MI300 / MI355X、Broadcom 3.5D XDSiP'],
  ];
  const g = document.getElementById('pkgGrid');
  CARDS.forEach(c => {
    const d = document.createElement('article'); d.className = 'pk';
    d.innerHTML = `<div class="pk-h"><span class="pk-d">${c[0]}</span><b>${c[1]}</b></div><svg viewBox="0 0 280 168" role="img" aria-label="${c[0]} 封裝剖面示意">${D[c[0]]}</svg><p>${c[2]}</p>
      <div class="pc"><span class="pro">＋ ${c[3]}</span><span class="con">－ ${c[4]}</span></div><div class="ex">例：${c[5]}</div>`;
    g.appendChild(d);
  });
})();

/* =========================================================
 * 7. PLAIN-LANGUAGE TERM TOOLTIPS
 * ========================================================= */
(function terms() {
  const TERMS = {
    'HBM': '高頻寬記憶體：把 8–16 層 DRAM 疊起來，緊貼在 AI 晶片旁邊。像在工廠旁直接蓋倉庫。',
    'SRAM': '晶片內部最快、但容量很小的記憶體。',
    'TSV': '矽穿孔：在晶片上打垂直小洞灌入銅，讓疊起來的晶片上下相通。',
    '中介層': '放在晶片和基板之間的「轉接板」，上面有極細的線路，讓晶片和記憶體能密集連線。',
    '晶粒': '從晶圓切下來的一小塊晶片本體（die）。',
    'chiplet': '把一顆大晶片拆成幾個小晶粒再拼起來，像樂高，良率更高、更有彈性。',
    '光罩': '曝光機一次能印出的最大面積（約 26×33 mm），單一晶粒不能超過它。',
    'CoWoS': '台積電的 2.5D 先進封裝技術，大部分 AI 晶片都用它。',
    'NVLink': 'NVIDIA 專用的 GPU 對 GPU 高速連線，讓很多 GPU 像一顆大 GPU。',
    'UALink': '由 AMD、Intel、Google 等推動的開放版「NVLink」。',
    'InfiniBand': '超級電腦常用的高速、低延遲網路，現由 NVIDIA 主導。',
    'UEC': '超乙太網路聯盟：把一般乙太網路改良到適合 AI 訓練的開放標準。',
    'CPO': '共同封裝光學：把光學元件直接放進晶片封裝，訊號在晶片旁就轉成光傳出去，更省電。',
    'OCS': '光路交換：用微小鏡子直接轉向光訊號的交換機，Google 大量使用。',
    'KV cache': 'AI 模型「記住」前文的暫存資料。對話越長、agent 跑越久，它就越大。',
    'prefill': 'AI 先把你給的整段內容讀一遍的階段，很吃算力。',
    'decode': 'AI 一個字一個字產生回答的階段，很吃記憶體頻寬。',
    'DPU': '資料處理器：專門處理網路、儲存與安全的晶片，替 CPU 分擔雜事。',
    'NIC': '網路卡：讓伺服器連上網路的晶片。',
    'ASIC': '特定用途晶片：為單一任務量身打造的晶片，效率高但不靈活。',
    'NPU': '神經網路處理器：手機、筆電裡專門跑 AI 的小型加速器。',
    'CUDA': 'NVIDIA 的 GPU 程式開發平台，累積近 20 年，是它最大的護城河之一。',
    '脈動陣列': '一格一格排好的乘加單元，資料像心跳脈動一樣流過去，非常適合矩陣乘法。',
    'Tensor Core': 'GPU 裡專門做矩陣乘法的硬體單元。',
    'MXU': 'TPU 裡的矩陣乘法單元（脈動陣列）。',
    'Scale-up': '把同一個機櫃內的 GPU 綁成「一台超大電腦」，共享記憶體。',
    'Scale-out': '把很多機櫃透過網路連起來，一起做同一件工作。',
    'CXL': '一種讓 CPU 能共享、擴充記憶體的標準連線。',
    'PCIe': '電腦裡最通用的高速連接標準（顯示卡插槽就是它）。',
    'RDMA': '遠端直接記憶體存取：電腦之間直接讀寫對方記憶體，不必經過 CPU，所以很快。',
    'SerDes': '把平行資料轉成高速序列訊號傳送的電路，所有高速連線都靠它。',
    'FP4': '4 位元精度的數字格式：精度較低，但算得更快、更省記憶體。',
    'FP8': '8 位元精度的數字格式，AI 訓練與推論常用。',
    '混合鍵合': '不用焊球，讓上下兩片晶片的銅墊直接接合，間距可小於 10 微米。',
    '液冷': '用冷卻液取代風扇散熱。AI 機櫃發熱太大，風扇已經不夠用。',
    'PFLOPS': '每秒一千兆次浮點運算（10¹⁵）。',
    'EF': 'ExaFLOPS：每秒百億億次運算（10¹⁸）。',
    'Agent': '會自己規劃、使用工具、一步步完成任務的 AI。',
  };
  const keys = Object.keys(TERMS).sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(keys.map(k => /^[A-Za-z ]+$/.test(k) ? `(?<![A-Za-z])${esc(k)}(?![A-Za-z])` : esc(k)).join('|'));
  const SKIP = 'h1,h2,h3,h4,h5,h6,button,svg,nav,code,.viewer,.side,#prodGrid,.term,.badge,.specs,summary,.lvl-badge,.stepper,.vendor-tabs,.filters,.term-pop,.foot,.hero-stack,.q b,.vc,.pk-h';
  document.querySelectorAll('main > section.block, main > section.quick').forEach(sec => {
    const used = new Set();
    const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest(SKIP) || !n.nodeValue.trim()) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      let text = node.nodeValue, frag = null, m, offset = 0;
      const r = new RegExp(re.source, 'g');
      while ((m = r.exec(text))) {
        const k = keys.find(k => k === m[0]);
        if (!k || used.has(k)) continue;
        used.add(k); frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(offset, m.index)));
        const s = document.createElement('span'); s.className = 'term'; s.tabIndex = 0; s.dataset.t = k; s.textContent = m[0];
        frag.appendChild(s); offset = m.index + m[0].length;
      }
      if (frag) { frag.appendChild(document.createTextNode(text.slice(offset))); node.replaceWith(frag); }
    });
  });
  const pop = document.getElementById('termPop');
  let cur = null;
  const show = t => {
    cur = t; const k = t.dataset.t;
    pop.innerHTML = `<b>${k}</b>${TERMS[k]}`; pop.classList.add('on');
    const r = t.getBoundingClientRect(), pw = Math.min(300, innerWidth - 24);
    pop.style.width = pw + 'px';
    pop.style.left = Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2)) + 'px';
    const below = r.bottom + 10, h = pop.offsetHeight;
    pop.style.top = (below + h > innerHeight - 8 ? r.top - h - 10 : below) + 'px';
  };
  const hide = () => { cur = null; pop.classList.remove('on'); };
  document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('.term[data-t]'); if (t) show(t); else if (cur && !e.target.closest('.term-pop')) hide(); });
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.term[data-t]'); if (t) show(t); else if (!e.target.closest('.term-pop')) hide(); });
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('.term[data-t]')) show(e.target); });
  addEventListener('scroll', hide, { passive: true });
  addEventListener('resize', hide);
})();

/* =========================================================
 * 8. NAV: progress bar, active section, back-to-top
 * ========================================================= */
(function nav() {
  const bar = document.getElementById('progress'), top = document.getElementById('toTop');
  const links = [...document.querySelectorAll('#mainNav a')];
  const secs = links.map(a => document.querySelector(a.getAttribute('href')));
  let lastIdx = -2;
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
    top.classList.toggle('on', scrollY > 800);
    let idx = -1; secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.35) idx = i; });
    if (idx === lastIdx) return; lastIdx = idx;
    links.forEach((a, i) => a.classList.toggle('on', i === idx));
    const nv = document.getElementById('mainNav'); if (idx >= 0) nv.scrollTo({ left: links[idx].offsetLeft - 40, behavior: 'smooth' });
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
})();

/* =========================================================
 * 9. TABS
 * ========================================================= */
document.querySelectorAll('.tabs').forEach(tb => {
  const panels = [...tb.querySelectorAll(':scope > .tab-panel')];
  const bar = document.createElement('div'); bar.className = 'tab-bar'; bar.setAttribute('role', 'tablist');
  const pick = i => { panels.forEach((p, j) => { p.hidden = j !== i; }); [...bar.children].forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); }); };
  panels.forEach((p, i) => { const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.textContent = p.dataset.tab; b.onclick = () => pick(i); bar.appendChild(b); });
  tb.prepend(bar); pick(0);
});
})();
