// 股市热力图页面
const HEAT = [
  ['us', [['nasdaq', 'NASDAQ'], ['sp500', 'S&P 500']]],
  ['jp', [['nikkei', '日経225']]],
  ['cn', [['sse', 'sse'], ['szse', 'szse'], ['hsi', 'hsi']]],
  ['eu', [['stoxx50', 'Euro Stoxx 50']]],
  ['uk', [['ftse', 'FTSE 100']]],
];
const HEAT_TEXT = {
  ja: { nav: 'ヒートマップ', d1: '1日', w1: '1週間', m1: '1か月', us: 'アメリカ', jp: '日本', cn: '中国', eu: 'EU', uk: 'イギリス', sse: '上海', szse: '深圳', hsi: '香港 ハンセン', nodata: 'データを取得できません。しばらくして再読み込みしてください。', loading: '読み込み中…', time: '株価時刻', note: '主要銘柄のみ表示。面積は時価総額の概算、色は選んだ期間の騰落率（1週間は5営業日）。株価は Yahoo Finance より、遅れがあります。投資判断の参考用ではありません。',
    sec: { tech: 'テクノロジー', comm: '通信・メディア', cons: '消費財・自動車', staples: '生活必需品', fin: '金融', health: 'ヘルスケア', ind: '資本財・商社', energy: 'エネルギー', mat: '素材', util: '公益・不動産' } },
  'zh-Hant': { nav: '熱力圖', d1: '1天', w1: '1週', m1: '1個月', us: '美國', jp: '日本', cn: '中國', eu: '歐盟', uk: '英國', sse: '上海', szse: '深圳', hsi: '香港恒生', nodata: '暫時取不到資料，請稍後重新整理。', loading: '讀取中…', time: '股價時間', note: '僅顯示主要個股。面積為市值概估，顏色為所選期間的漲跌幅（1週＝5個交易日）。股價來自 Yahoo Finance，有延遲，僅供參考。',
    sec: { tech: '科技', comm: '通訊媒體', cons: '消費與汽車', staples: '民生必需', fin: '金融', health: '醫療', ind: '工業與商社', energy: '能源', mat: '原物料', util: '公用與地產' } },
  'zh-Hans': { nav: '热力图', d1: '1天', w1: '1周', m1: '1个月', us: '美国', jp: '日本', cn: '中国', eu: '欧盟', uk: '英国', sse: '上海', szse: '深圳', hsi: '香港恒生', nodata: '暂时取不到数据，请稍后刷新。', loading: '读取中…', time: '股价时间', note: '仅显示主要个股。面积为市值概估，颜色为所选期间的涨跌幅（1周＝5个交易日）。股价来自 Yahoo Finance，有延迟，仅供参考。',
    sec: { tech: '科技', comm: '通信传媒', cons: '消费与汽车', staples: '日常消费', fin: '金融', health: '医药', ind: '工业与商社', energy: '能源', mat: '材料', util: '公用与地产' } },
  en: { nav: 'Heatmap', d1: '1D', w1: '1W', m1: '1M', us: 'USA', jp: 'Japan', cn: 'China', eu: 'EU', uk: 'UK', sse: 'Shanghai', szse: 'Shenzhen', hsi: 'Hong Kong HSI', nodata: 'No data right now. Please reload later.', loading: 'Loading…', time: 'Prices as of', note: 'Major stocks only. Tile size is approximate market cap, colour is the change over the chosen period (1W = 5 trading days). Delayed data from Yahoo Finance, for reference only.',
    sec: { tech: 'Technology', comm: 'Communications', cons: 'Consumer & Auto', staples: 'Staples', fin: 'Financials', health: 'Health Care', ind: 'Industrials', energy: 'Energy', mat: 'Materials', util: 'Utilities & Real Estate' } },
};
// 周期：[字段, 按钮文字的键, 颜色最深时的涨跌幅%]
const PERIODS = [['c', 'd1', 3], ['cw', 'w1', 6], ['cm', 'm1', 12]];
const period = () => PERIODS.find(([k]) => k === store.get('heatp')) || PERIODS[0];
const ht = () => HEAT_TEXT[S.lang] || HEAT_TEXT.ja;
const isHeatCat = (c) => Object.values(c.names).some((n) => /ヒート\s*マップ|熱力圖|热力图|heat\s*map/i.test(n));

// 矩形树图（squarified）：items 按 w 从大到小，返回每项的 {x,y,dx,dy}
function treemap(items, x, y, dx, dy) {
  const out = [];
  const total = items.reduce((a, b) => a + b.w, 0);
  if (!total || dx <= 0 || dy <= 0) return out;
  const list = items.map((it) => ({ it, area: (it.w / total) * dx * dy })).sort((a, b) => b.area - a.area);
  const worst = (row, side) => {
    const sum = row.reduce((a, b) => a + b.area, 0);
    return Math.max(...row.map((r) => Math.max((side * side * r.area) / (sum * sum), (sum * sum) / (side * side * r.area))));
  };
  let i = 0;
  while (i < list.length) {
    const side = Math.min(dx, dy);
    const row = [list[i++]];
    while (i < list.length && worst([...row, list[i]], side) <= worst(row, side)) row.push(list[i++]);
    const sum = row.reduce((a, b) => a + b.area, 0);
    const thick = sum / side;
    let at = 0;
    for (const r of row) {
      const len = r.area / thick;
      out.push(dx >= dy ? { item: r.it, x, y: y + at, dx: thick, dy: len } : { item: r.it, x: x + at, y, dx: len, dy: thick });
      at += len;
    }
    if (dx >= dy) { x += thick; dx -= thick; } else { y += thick; dy -= thick; }
  }
  return out;
}

const heatBox = (r) => `left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${r.dx.toFixed(1)}px;height:${r.dy.toFixed(1)}px`;
function heatTile(r) {
  const s = r.item;
  const [key, , max] = period();
  const v = s[key];
  const known = Number.isFinite(v);
  const strength = known ? Math.round(Math.min(1, Math.abs(v) / max) * 100) : 0;
  const color = known && v !== 0 ? `color-mix(in srgb,var(--${v > 0 ? 'up' : 'down'}) ${Math.max(22, strength)}%,#414654)` : '#414654';
  const pct = known ? `${v > 0 ? '+' : ''}${v.toFixed(2)}%` : '—';
  const label = /^[\x20-\x7e]+$/.test(s.n) && s.n.length > 8 && r.dx < 100 ? s.s.split('.')[0] : s.n; // 小方块里长名字换成代码
  const width = [...label].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : 0.72), 0);
  const size = Math.min(30, (r.dx - 6) / width, r.dy / 3);
  const pctSize = Math.min(Math.max(9, size * 0.75), (r.dx - 4) / (pct.length * 0.62)); // 涨跌幅也不能超出方块
  const tip = `${s.n} (${s.s})  ${pct}${s.p != null ? `  ${s.p.toLocaleString('en-US')} ${s.cur || ''}` : ''}`;
  return `<a class="ht" href="https://finance.yahoo.com/quote/${encodeURIComponent(s.s)}" target="_blank" rel="noopener" title="${esc(tip)}" style="${heatBox(r)};background:${color}">${size >= 8 ? `<b style="font-size:${size.toFixed(1)}px">${esc(label)}</b>${r.dy > size * 2.3 && pctSize >= 7 ? `<span style="font-size:${pctSize.toFixed(1)}px">${pct}</span>` : ''}` : ''}</a>`;
}

function drawHeat(data) {
  const el = $('#heat');
  const W = el.clientWidth;
  const H = W < 700 ? Math.round(W * 1.6) : Math.round(Math.min(680, W * 0.58));
  el.style.height = `${H}px`;
  const groups = {};
  for (const s of data.stocks) (groups[s.sec] ||= []).push(s);
  const sectors = Object.entries(groups).map(([k, stocks]) => ({ k, stocks, w: stocks.reduce((a, b) => a + b.w, 0) }));
  el.innerHTML = treemap(sectors, 0, 0, W, H).map((g) => {
    const head = g.dy > 45 && g.dx > 45 ? 16 : 0;
    return `<div class="hs" style="${heatBox(g)}">${head ? `<h4>${esc(ht().sec[g.item.k] || g.item.k)}</h4>` : ''}${treemap(g.item.stocks, 1, head || 1, g.dx - 2, g.dy - (head || 1) - 1).map(heatTile).join('')}</div>`;
  }).join('');
}

let heatData = null;
let heatSeq = 0;
async function viewHeatmap() {
  const tx = ht();
  let id = store.get('heat') || 'nasdaq';
  const country = HEAT.find(([, m]) => m.some(([k]) => k === id)) || HEAT[0];
  if (!country[1].some(([k]) => k === id)) id = country[1][0][0];
  const colorLabel = () => t(S.colors === 'red' ? 'colorRed' : 'colorGreen');
  main().innerHTML = `<section class="heatpage"><h2>${tx.nav}</h2>
    <div class="htabs">${HEAT.map(([c, m]) => `<button data-heat="${m[0][0]}" class="${c === country[0] ? 'on' : ''}">${tx[c]}</button>`).join('')}<button class="hcolor" data-colors>${colorLabel()}</button></div>
    <div class="htabs sub">${country[1].map(([k, n]) => `<button data-heat="${k}" class="${k === id ? 'on' : ''}">${tx[n] || n}</button>`).join('')}<span class="hperiod">${PERIODS.map(([k, name]) => `<button data-period="${k}" class="${k === period()[0] ? 'on' : ''}">${tx[name]}</button>`).join('')}</span></div>
    <div class="meta" id="htime"></div>
    <div id="heat"><div class="empty">${tx.loading}</div></div>
    <p class="meta">${tx.note}</p></section>`;
  $('.heatpage').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.heat) { store.set('heat', b.dataset.heat); viewHeatmap(); }
    if (b.dataset.period) { // 数据已经在手里，直接重画
      store.set('heatp', b.dataset.period);
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      if (heatData) drawHeat(heatData);
    }
    if ('colors' in b.dataset) setTimeout(() => { b.textContent = colorLabel(); }); // 颜色本身由 CSS 变量切换
  });
  await loadHeat(id);
}
async function loadHeat(id) {
  const seq = ++heatSeq;
  let data;
  try { data = await api(`/heatmap?m=${id}`); } catch (e) { data = { error: e.message }; }
  const el = $('#heat');
  if (seq !== heatSeq || !el) return;
  if (!data.stocks?.some((s) => Number.isFinite(s.c))) {
    heatData = null;
    el.style.height = '';
    el.innerHTML = `<div class="empty">${esc(data.error || ht().nodata)}</div>`;
    return;
  }
  heatData = { ...data, id };
  drawHeat(data);
  $('#htime').textContent = data.time ? `${ht().time} ${date(data.time)}` : '';
}
let heatWidth = 0;
addEventListener('resize', () => {
  const el = $('#heat');
  if (el && heatData && el.clientWidth !== heatWidth) { heatWidth = el.clientWidth; drawHeat(heatData); }
});
setInterval(() => { if (!document.hidden && $('#heat') && heatData) loadHeat(heatData.id); }, 5 * 60000);
