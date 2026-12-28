// 周刊页顶部的轮播展示
const AI_PHOTO = 'a1a1a1a1'; // 和服务器一致：这个开头的照片是 AI 画的
const WK_T = {
  ja: { head: '今週の重大ニュース', more: '続きを読む', ai: 'AI生成イメージ' },
  'zh-Hant': { head: '本週重大新聞', more: '閱讀全文', ai: 'AI 生成插圖' },
  'zh-Hans': { head: '本周重大新闻', more: '阅读全文', ai: 'AI 生成插图' },
  en: { head: 'Top stories of the week', more: 'Read more', ai: 'AI illustration' },
};
const wkText = () => WK_T[S.lang] || WK_T.ja;
const isAiPhoto = (id) => String(id || '').startsWith(AI_PHOTO);
const figure = (id) => (isAiPhoto(id) ? `<figure class="ai-fig">${img(id, 'photo')}<figcaption>${wkText().ai}</figcaption></figure>` : img(id, 'photo'));

// 期号、生成时间、收录范围。时间一律按东京时间
const WK_ISSUE = {
  ja: { no: '第{n}号', range: '対象期間', made: '作成日時', jst: '東京時間' },
  'zh-Hant': { no: '第{n}號', range: '收錄範圍', made: '生成時間', jst: '東京時間' },
  'zh-Hans': { no: '第{n}号', range: '收录范围', made: '生成时间', jst: '东京时间' },
  en: { no: 'No. {n}', range: 'Covers', made: 'Generated', jst: 'Tokyo time' },
};
const issueNo = (g) => (g.meta ? (WK_ISSUE[S.lang] || WK_ISSUE.ja).no.replace('{n}', g.meta.no) : '');
function issueInfo(g) {
  if (!g.meta) return '';
  const w = WK_ISSUE[S.lang] || WK_ISSUE.ja;
  const fmt = (ms, time) => new Intl.DateTimeFormat(S.lang, { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}) }).format(ms);
  const { from, to, made } = g.meta;
  const midnight = (ms) => (ms + 9 * 36e5) % 864e5 === 0;
  const range = midnight(from) && midnight(to) ? `${fmt(from)} ～ ${fmt(to - 1)}` : `${fmt(from, true)} ～ ${fmt(to, true)}`;
  return `<span>${w.range}: ${range}</span><span>${w.made}: ${fmt(made, true)}</span><span>(${w.jst})</span>`;
}
// 按期分组，新的在前
function groupIssues(list, meta) {
  const groups = new Map();
  for (const a of list) {
    const m = meta.find((x) => x.ids.includes(a.id));
    const key = m ? m.at : day(a.created_at);
    if (!groups.has(key)) groups.set(key, { meta: m, items: [] });
    groups.get(key).items.push(a);
  }
  return [...groups.values()];
}

let wkTimer = 0;
function showcase(group) {
  const w = wkText();
  const items = group.items;
  const el = document.createElement('section');
  el.className = 'wk-show';
  const n = items.length;
  el.innerHTML = `<div class="wk-head"><span class="wk-seal">週刊 ${issueNo(group)}</span><p class="wk-en">WEEKLY DIGEST</p><h2>${w.head}</h2><small>${issueInfo(group) || day(items[0].created_at)}</small></div>
    <div class="wk-stage"><div class="wk-track">${items.map((a, i) => `<a class="wk-card tone${i % 3}" href="#/a/${a.id}" data-i="${i}">
        ${a.photo ? `<img src="/api/photos/${esc(a.photo)}" alt="" loading="${i < 2 || i === n - 1 ? 'eager' : 'lazy'}" draggable="false">` : ''}
        ${isAiPhoto(a.photo) ? `<span class="wk-ai">${w.ai}</span>` : ''}
        <span class="wk-txt"><b>${String(i + 1).padStart(2, '0')}</b><span>${esc(a.title)}</span></span></a>`).join('')}</div>
      <svg class="wk-arc top" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 -1H100V0Q50 36 0 0Z"/><path class="rim" d="M0 0Q50 36 100 0"/></svg>
      <svg class="wk-arc bottom" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 21H100V20Q50 -16 0 20Z"/><path class="rim" d="M0 20Q50 -16 100 20"/></svg>
      ${n > 1 ? '<button type="button" class="wk-arrow prev" data-step="-1" aria-label="previous">‹</button><button type="button" class="wk-arrow next" data-step="1" aria-label="next">›</button>' : ''}
    </div>
    <div class="wk-cap" aria-live="off"></div>
    <div class="wk-dots">${n > 1 ? items.map((_, i) => `<button type="button" data-go="${i}" aria-label="${i + 1} / ${n}"></button>`).join('') : ''}</div>`;
  const cards = [...el.querySelectorAll('.wk-card')];
  const rels = [];
  let at = 0, hover = false, x = null, swiped = false;
  const half = Math.floor(n / 2);
  function go(i) {
    at = (i + n) % n;
    cards.forEach((c, k) => {
      const rel = ((k - at + n + half) % n) - half; // 当前这张在中间
      const wrap = rels[k] !== undefined && Math.abs(rel - rels[k]) > 1; // 从一头绕到另一头时不做动画
      if (wrap) c.style.transition = 'none';
      c.style.setProperty('--rel', rel);
      if (wrap) { c.getBoundingClientRect(); c.style.transition = ''; }
      c.classList.toggle('on', rel === 0);
      rels[k] = rel;
    });
    const a = items[at];
    el.querySelector('.wk-cap').innerHTML = `<div><p>${esc(a.excerpt)}${a.excerpt.length >= 160 ? '…' : ''}</p><a href="#/a/${a.id}">${w.more} ›</a></div>`;
    el.querySelectorAll('.wk-dots button').forEach((d, k) => d.setAttribute('aria-current', String(k === at)));
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function play() {
    clearInterval(wkTimer);
    if (n < 2 || still) return;
    wkTimer = setInterval(() => {
      if (!el.isConnected) return clearInterval(wkTimer);
      if (!hover && !document.hidden) go(at + 1);
    }, 5000);
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) { go(b.dataset.go !== undefined ? Number(b.dataset.go) : at + Number(b.dataset.step)); return play(); }
    const c = e.target.closest('.wk-card');
    if (!c) return;
    if (swiped) return e.preventDefault(); // 滑动不算点击
    if (!c.classList.contains('on')) { e.preventDefault(); go(Number(c.dataset.i)); play(); }
  });
  const stage = el.querySelector('.wk-stage');
  stage.addEventListener('pointerenter', (e) => { hover = e.pointerType === 'mouse'; });
  stage.addEventListener('pointerleave', () => { hover = false; });
  stage.addEventListener('dragstart', (e) => e.preventDefault());
  stage.addEventListener('pointerdown', (e) => { x = e.clientX; swiped = false; });
  stage.addEventListener('pointerup', (e) => {
    if (x !== null && n > 1 && Math.abs(e.clientX - x) > 40) { swiped = true; go(at + (e.clientX < x ? 1 : -1)); play(); }
    x = null;
  });
  go(0);
  play();
  return el;
}
