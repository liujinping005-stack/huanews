// 「創立者について」：公开页面的显示 + 后台排版编辑器
const ABOUT_FONTS = {
  default: ['网站默认', 'inherit'],
  mincho: ['衬线（明朝/宋体）', 'var(--serif)'],
  gothic: ['无衬线（黑体）', 'var(--sans)'],
  notoSerif: ['Noto 明朝/宋体', "'Noto Serif JP','Noto Serif SC',serif", ['Noto+Serif+JP:wght@400;700', 'Noto+Serif+SC:wght@400;700']],
  notoSans: ['Noto 黑体', "'Noto Sans JP','Noto Sans SC',sans-serif", ['Noto+Sans+JP:wght@400;700', 'Noto+Sans+SC:wght@400;700']],
  oldMincho: ['古典明朝', "'Zen Old Mincho','Noto Serif SC',serif", ['Zen+Old+Mincho:wght@400;700']],
  rounded: ['圆体', "'M PLUS Rounded 1c',sans-serif", ['M+PLUS+Rounded+1c:wght@400;700']],
  brush: ['毛笔（日文）', "'Yuji Syuku',serif", ['Yuji+Syuku']],
  brushCn: ['毛笔（简体中文）', "'Ma Shan Zheng',serif", ['Ma+Shan+Zheng']],
  kaiti: ['楷体', "'Kaiti SC',STKaiti,KaiTi,'Klee One',serif", ['Klee+One:wght@400;600']],
  playfair: ['Playfair（英文）', "'Playfair Display',var(--serif)", ['Playfair+Display:wght@400;700']],
};
const ABOUT_TYPES = { heading: '标题', text: '正文', photos: '照片', media: '图文并排', list: '经历表', divider: '分隔线', space: '空白' };
const ABOUT_WIDTH = { narrow: 740, wide: 960, full: 1140 };

function loadFonts(blocks) {
  for (const b of blocks) {
    for (const family of ABOUT_FONTS[b.font]?.[2] || []) {
      const href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
      if (document.querySelector(`link[href="${href}"]`)) continue;
      document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${href}">`);
    }
  }
}

function textStyle(b) {
  const size = Number(b.size) || 17;
  const hex = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#151515';
  // 大字在手机上自动缩小
  return `font-family:${(ABOUT_FONTS[b.font] || ABOUT_FONTS.default)[1]};font-size:clamp(${Math.min(size, 22)}px,8vw,${size}px);color:${hex};text-align:${['left', 'center', 'right'].includes(b.align) ? b.align : 'left'};font-weight:${b.bold ? 700 : 400};font-style:${b.italic ? 'italic' : 'normal'};line-height:${Number(b.line) || 1.8}`;
}
const shapeClass = (b) => (['square', 'circle'].includes(b.shape) ? b.shape : 'round');

function aboutBlock(b) {
  const style = textStyle(b);
  const imgs = (cls) => b.photos.map((p) => `<img class="${cls}" src="/api/photos/${esc(p)}" alt="" loading="lazy">`).join('');
  const caption = b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : '';
  if (b.type === 'heading') return `<h2 class="ab-text" style="${style}">${esc(b.text)}</h2>`;
  if (b.type === 'text') return `<p class="ab-text" style="${style}">${esc(b.text)}</p>`;
  if (b.type === 'photos') {
    const margin = b.align === 'left' ? '0 auto 0 0' : b.align === 'right' ? '0 0 0 auto' : '0 auto';
    return b.photos.length ? `<figure class="ab-photos cols${Number(b.cols) || 1}" style="--w:${Number(b.width) || 100}%;margin:${margin}"><div>${imgs(shapeClass(b))}</div>${caption}</figure>` : '';
  }
  if (b.type === 'media') {
    return `<div class="ab-media ${b.side === 'right' ? 'right' : ''}"><figure style="--w:${Math.min(70, Number(b.width) || 40)}%">${imgs(shapeClass(b))}${caption}</figure><div class="ab-text" style="${style}">${esc(b.text)}</div></div>`;
  }
  if (b.type === 'list') {
    return `<dl class="ab-list" style="${style}">${b.rows.split('\n').filter((l) => l.trim()).map((l) => {
      const [k, ...v] = l.split(/[|｜]/);
      return v.length ? `<div><dt>${esc(k.trim())}</dt><dd>${esc(v.join('|').trim())}</dd></div>` : `<div><dd>${esc(l)}</dd></div>`;
    }).join('')}</dl>`;
  }
  if (b.type === 'divider') return `<hr style="border-color:${/^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#10264f'}">`;
  return `<div style="height:${Number(b.height) || 30}px"></div>`;
}
const aboutPage = (a) => `<div class="about" style="max-width:${ABOUT_WIDTH[a.width] || 740}px;background:${/^#[0-9a-f]{6}$/i.test(a.bg) ? a.bg : '#ffffff'}">${a.blocks.map(aboutBlock).join('')}</div>`;

// ---------- 画布（宽度固定 1000，按屏幕缩放） ----------
const CW = 1000;
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
const box = (i) => `left:${Number(i.x)}px;top:${Number(i.y)}px;width:${Number(i.w)}px;height:${Number(i.h)}px`;
const textCss = (i) => `font-family:${(ABOUT_FONTS[i.font] || ABOUT_FONTS.default)[1]};font-size:${Number(i.size)}px;color:${hex(i.color, '#151515')};text-align:${['left', 'center', 'right'].includes(i.align) ? i.align : 'left'};font-weight:${i.bold ? 700 : 400};font-style:${i.italic ? 'italic' : 'normal'};line-height:${Number(i.line) || 1.6};background:${i.fill ? hex(i.fill, 'transparent') : 'transparent'}`;
function itemInner(i) {
  if (i.type === 'image') return `<img class="cv-img ${['circle', 'round'].includes(i.shape) ? i.shape : ''}" src="/api/photos/${esc(i.photo)}" alt="" draggable="false" style="object-fit:${i.fit === 'contain' ? 'contain' : 'cover'}">`;
  if (i.type === 'line') return `<div class="cv-line" style="background:${hex(i.color, '#10264f')}"></div>`;
  return `<div class="cv-text" style="${textCss(i)}">${esc(i.text)}</div>`;
}
const canvasHtml = (a) => `<div class="cv" style="width:${CW}px;height:${Number(a.height)}px;background:${hex(a.bg, '#ffffff')}">${a.items.map((i) => `<div class="cv-item" style="${box(i)}">${itemInner(i)}</div>`).join('')}</div>`;
// 手机上按从上到下的顺序排列，字不会缩得看不清
const stackHtml = (a) => `<div class="cv-stack" style="background:${hex(a.bg, '#ffffff')}">${[...a.items].sort((p, q) => p.y - q.y || p.x - q.x).map((i) => {
  if (i.type === 'image') return `<div style="width:${Math.min(100, Math.max(55, i.w / 10))}%;aspect-ratio:${Number(i.w)}/${Number(i.h)}">${itemInner(i)}</div>`;
  if (i.type === 'line') return `<hr style="border:0;height:2px;width:100%;background:${hex(i.color, '#10264f')}">`;
  return `<div class="cv-text" style="${textCss(i)};font-size:${Math.min(Number(i.size), Math.max(16, 16 + (i.size - 20) * 0.5))}px;width:100%">${esc(i.text)}</div>`;
}).join('')}</div>`;

function fitCanvas(wrap) {
  const cv = wrap.firstElementChild;
  if (!cv || !wrap.clientWidth) return;
  const k = Math.min(1, wrap.clientWidth / CW);
  cv.style.transform = `scale(${k})`;
  cv.style.marginLeft = `${Math.max(0, (wrap.clientWidth - CW * k) / 2)}px`;
  wrap.style.height = `${cv.offsetHeight * k}px`;
  wrap.dataset.scale = k;
}
let viewObserver = null;
async function viewAbout() {
  const a = await api('/about');
  if (location.hash !== '#/about') return;
  viewObserver?.disconnect();
  const none = () => (main().innerHTML = `<div class="empty">${t('aboutEmpty')}</div>`);
  if (a.mode !== 'canvas') { // 旧版区块页面，在新编辑器里保存一次后换成画布
    loadFonts(a.blocks);
    return a.blocks.length ? (main().innerHTML = aboutPage(a)) : none();
  }
  if (!a.items.length) return none();
  loadFonts(a.items);
  if (a.mobile !== 'scale' && matchMedia('(max-width:700px)').matches) return (main().innerHTML = stackHtml(a));
  main().innerHTML = `<div class="cv-wrap">${canvasHtml(a)}</div>`;
  const wrap = main().firstElementChild;
  viewObserver = new ResizeObserver(() => fitCanvas(wrap));
  viewObserver.observe(wrap);
  fitCanvas(wrap);
}

// ---------- 编辑器（像 PPT 一样） ----------
let draft = null; // 切换后台分页时保留未保存的内容
let dirty = false;
let sel = -1;
let undoStack = [];
let redoStack = [];
let editorKeys = null;
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
addEventListener('keydown', (e) => editorKeys?.(e));
addEventListener('paste', (e) => editorKeys?.(e));

const textItem = (extra = {}) => ({ type: 'text', x: 300, y: 80, w: 400, h: 60, text: '双击输入文字', font: 'default', size: 22, color: '#151515', fill: '', align: 'left', bold: false, italic: false, line: 1.6, ...extra });
const template = () => ({ height: 900, items: [
  textItem({ x: 100, y: 40, w: 800, h: 70, text: '創立者について', size: 40, font: 'mincho', bold: true, align: 'center' }),
  { type: 'line', x: 100, y: 130, w: 800, h: 3, color: '#10264f' },
  textItem({ x: 380, y: 170, w: 520, h: 200, text: 'お名前\n肩書き\n\nここに自己紹介を書いてください。', size: 20 }),
  textItem({ x: 100, y: 430, w: 800, h: 50, text: '経歴', size: 28, font: 'mincho', bold: true }),
  textItem({ x: 100, y: 500, w: 800, h: 120, text: '○○○○年　ここに経歴を書いてください\n○○○○年　ここに経歴を書いてください', size: 19 }),
] });

// 把旧版区块内容搬到画布上：先按 1000 宽排一次，再量出每部分的位置
async function fromBlocks(old) {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-3000px;top:0;width:${CW}px`;
  host.innerHTML = aboutPage({ ...old, width: 'full' });
  document.body.append(host);
  const page = host.firstElementChild;
  page.style.maxWidth = `${CW}px`;
  await Promise.all([...page.querySelectorAll('img')].map((im) => { im.loading = 'eager'; return im.decode().catch(() => {}); }));
  const origin = page.getBoundingClientRect();
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left - origin.left), y: Math.round(r.top - origin.top), w: Math.round(r.width), h: Math.max(4, Math.round(r.height)) }; };
  const items = [];
  // 空白区块也会生成元素，旧区块和页面子元素按顺序对应（没有照片的照片区块不生成元素）
  const blocks = old.blocks.filter((b) => !(b.type === 'photos' && !b.photos.length));
  [...page.children].forEach((el, n) => {
    const b = blocks[n];
    if (!b) return;
    const style = { font: b.font, size: b.size, color: b.color, align: b.align, bold: b.bold, italic: b.italic, line: b.line };
    if (b.type === 'heading' || b.type === 'text') items.push(textItem({ ...rect(el), ...style, text: b.text }));
    else if (b.type === 'list') items.push(textItem({ ...rect(el), ...style, text: b.rows.split('\n').map((l) => l.replace(/\s*[|｜]\s*/, '　')).join('\n') }));
    else if (b.type === 'divider') items.push({ type: 'line', ...rect(el), h: 2, color: b.color });
    else if (b.type === 'photos' || b.type === 'media') {
      el.querySelectorAll('img').forEach((im, j) => items.push({ type: 'image', ...rect(im), photo: b.photos[j], shape: b.shape, fit: 'cover' }));
      if (b.type === 'media') items.push(textItem({ ...rect(el.querySelector('.ab-text')), ...style, text: b.text }));
    }
  });
  const height = Math.max(500, Math.round(page.offsetHeight) + 40);
  host.remove();
  return { height, items };
}

const option = (list, value) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(value) ? 'selected' : ''}>${n}</option>`).join('');

async function mountAbout(saved) {
  const root = $('#aboutEditor');
  if (!draft || !dirty) {
    let base = saved;
    if (saved.mode !== 'canvas') base = saved.blocks?.length ? await fromBlocks(saved) : { height: 700, items: [] };
    draft = JSON.parse(JSON.stringify({ mode: 'canvas', height: base.height, bg: saved.bg || '#ffffff', mobile: saved.mobile || 'stack', items: base.items }));
    sel = -1; undoStack = []; redoStack = [];
  }
  root.innerHTML = `<p class="note">像 PPT 一样：拖动来移动，拖四周的小方块改大小，<b>双击文字</b>直接打字。图片也可以直接拖进画布或粘贴。改完点“保存页面”才会公开。这是公开页面，不想公开的内容不要写。</p>
    <div class="cv-bar">
      <button type="button" data-act="text">＋文字</button><label class="cv-file">＋图片<input type="file" accept="image/*" multiple data-cvfile></label><button type="button" data-act="line">＋线条</button>
      <button type="button" data-act="undo">↶ 撤销</button><button type="button" data-act="redo">↷ 重做</button>
      <label>背景 <input type="color" data-page="bg"></label><label>手机上 <select data-page="mobile">${option([['stack', '从上到下排列（字清楚）'], ['scale', '整页缩小（版式一样）']], draft.mobile)}</select></label>
      <button type="button" data-act="template">套用模板</button><button type="button" class="primary" data-act="save">保存页面</button>
    </div>
    <div class="cv-bar cv-props"></div>
    <div class="cv-wrap cv-edit"><div class="cv"></div></div>
    <button type="button" class="cv-grow" title="上下拖动改变页面高度">⇕ 拖这里改变页面高度</button>`;
  const wrap = $('.cv-wrap', root), cv = $('.cv', root), props = $('.cv-props', root);
  const it = () => draft.items[sel];
  const scale = () => Number(wrap.dataset.scale) || 1;
  const snapshot = () => JSON.stringify({ height: draft.height, bg: draft.bg, items: draft.items });
  const remember = (s = snapshot()) => { undoStack.push(s); if (undoStack.length > 60) undoStack.shift(); redoStack = []; dirty = true; };
  const place = (el, i) => { el.style.cssText = box(i); };

  function drawProps() {
    const i = it();
    if (!i) { props.innerHTML = '<span class="meta">点一下画布上的文字或图片，这里会出现大小、颜色等设置。</span>'; return; }
    const pos = [['x', '左'], ['y', '上'], ['w', '宽'], ['h', '高']].map(([k, n]) => `<label>${n} <input type="number" data-k="${k}" value="${Math.round(i[k])}"></label>`).join('');
    let own = '';
    if (i.type === 'text') own = `<label>字体 <select data-k="font">${option(Object.entries(ABOUT_FONTS).map(([k, v]) => [k, v[0]]), i.font)}</select></label>
      <button type="button" data-act="smaller">A−</button><label>字号 <input type="number" data-k="size" value="${i.size}" min="8" max="200"></label><button type="button" data-act="bigger">A＋</button>
      <button type="button" data-toggle="bold" class="${i.bold ? 'on' : ''}"><b>B</b></button><button type="button" data-toggle="italic" class="${i.italic ? 'on' : ''}"><i>I</i></button>
      <label>对齐 <select data-k="align">${option([['left', '靠左'], ['center', '居中'], ['right', '靠右']], i.align)}</select></label>
      <label>行距 <input type="number" data-k="line" value="${i.line}" min="1" max="3" step="0.1"></label>
      <label>文字色 <input type="color" data-k="color" value="${esc(i.color)}"></label><label>底色 <input type="color" data-k="fill" value="${esc(i.fill || '#ffffff')}"></label><button type="button" data-act="nofill">无底色</button>`;
    if (i.type === 'image') own = `<label>形状 <select data-k="shape">${option([['square', '直角'], ['round', '圆角'], ['circle', '圆形']], i.shape)}</select></label><label>显示 <select data-k="fit">${option([['cover', '填满（会裁边）'], ['contain', '完整显示']], i.fit)}</select></label>`;
    if (i.type === 'line') own = `<label>颜色 <input type="color" data-k="color" value="${esc(i.color)}"></label>`;
    props.innerHTML = `${own}${pos}<button type="button" data-act="center">水平居中</button><button type="button" data-act="front">移到最前</button><button type="button" data-act="back">移到最后</button><button type="button" data-act="copy">复制</button><button type="button" class="danger" data-act="delete">删除</button>`;
  }
  function select(n) {
    sel = n;
    [...cv.children].forEach((el) => el.classList.toggle('sel', Number(el.dataset.i) === sel));
    drawProps();
  }
  function draw() {
    cv.style.cssText = `width:${CW}px;height:${draft.height}px;background:${draft.bg}`;
    cv.innerHTML = draft.items.map((i, n) => `<div class="cv-item" data-i="${n}" style="${box(i)}">${itemInner(i)}${(i.type === 'line' ? ['w', 'e'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']).map((h) => `<span class="cv-h ${h}" data-h="${h}"></span>`).join('')}</div>`).join('');
    $('[data-page="bg"]', root).value = draft.bg;
    loadFonts(draft.items);
    fitCanvas(wrap);
    select(sel < draft.items.length ? sel : -1);
  }
  const add = (...list) => { remember(); draft.items.push(...list); sel = draft.items.length - 1; draw(); };
  // 新元素放在当前看得到的位置
  const visibleY = () => Math.round(Math.min(draft.height - 120, Math.max(40, (innerHeight / 2 - wrap.getBoundingClientRect().top) / scale() - 60)));

  async function addImages(files, at) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const save = $('[data-act="save"]', root);
    save.disabled = true; save.textContent = '照片上传中…';
    try {
      let n = 0;
      for (const file of list) {
        const data = await shrinkPhoto(file, 1600, 600000);
        const im = new Image(); im.src = data; await im.decode();
        const { id } = await api('/admin/photos', 'POST', { data });
        const w = Math.min(360, im.width), h = Math.round((w * im.height) / im.width);
        const x = Math.round(at ? at.x - w / 2 : (CW - w) / 2) + n * 24, y = Math.round(at ? at.y - h / 2 : visibleY()) + n * 24;
        draft.height = Math.min(8000, Math.max(draft.height, y + h + 20));
        add({ type: 'image', x, y, w, h, photo: id, shape: 'square', fit: 'cover' });
        n++;
      }
    } finally { save.disabled = false; save.textContent = '保存页面'; }
  }

  function startEdit(el) {
    const node = $('.cv-text', el);
    if (!node || node.isContentEditable) return;
    const i = draft.items[Number(el.dataset.i)];
    const before = snapshot();
    el.classList.add('editing');
    try { node.contentEditable = 'plaintext-only'; } catch { node.contentEditable = 'true'; }
    node.focus();
    getSelection().selectAllChildren(node);
    node.addEventListener('input', () => { i.text = node.innerText.replace(/\n$/, ''); dirty = true; });
    node.addEventListener('blur', () => {
      node.contentEditable = 'false';
      el.classList.remove('editing');
      i.text = node.innerText.replace(/\n$/, '');
      if (node.scrollHeight > i.h) i.h = node.scrollHeight; // 文字多了自动加高
      place(el, i);
      if (before !== snapshot()) remember(before);
    }, { once: true });
  }

  // 拖动和缩放
  let drag = null, lastTap = { n: -1, at: 0 };
  cv.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.cv-item');
    if (el?.classList.contains('editing') && !e.target.dataset.h) return;
    if (document.activeElement?.isContentEditable) document.activeElement.blur();
    if (!el) return select(-1);
    e.preventDefault();
    const n = Number(el.dataset.i);
    select(n);
    if (!e.target.dataset.h && lastTap.n === n && Date.now() - lastTap.at < 400) { lastTap.at = 0; return startEdit(el); }
    lastTap = { n, at: Date.now() };
    drag = { el, h: e.target.dataset.h || '', px: e.clientX, py: e.clientY, from: { ...draft.items[n] }, before: snapshot(), moved: false };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    let dx = (e.clientX - drag.px) / scale(), dy = (e.clientY - drag.py) / scale();
    if (!drag.moved && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 4) return;
    drag.moved = true;
    const i = draft.items[sel], f = drag.from, h = drag.h;
    let { x, y, w, h: height } = f;
    if (!h) {
      x = f.x + dx; y = f.y + dy;
      if (Math.abs(x + w / 2 - CW / 2) < 8) x = (CW - w) / 2; // 靠近中线自动吸附
      cv.classList.toggle('guide', Math.abs(x + w / 2 - CW / 2) < 0.5);
    } else {
      if (h.includes('e')) w = Math.max(20, f.w + dx);
      if (h.includes('s')) height = Math.max(4, f.h + dy);
      if (h.includes('w')) { w = Math.max(20, f.w - dx); x = f.x + f.w - w; }
      if (h.includes('n')) { height = Math.max(4, f.h - dy); y = f.y + f.h - height; }
      // 图片拖角时保持比例（按住 Shift 可自由拉伸）
      if (i.type === 'image' && h.length === 2 && !e.shiftKey) { height = (w * f.h) / f.w; if (h.includes('n')) y = f.y + f.h - height; }
    }
    Object.assign(i, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(height) });
    place(drag.el, i);
  });
  const endDrag = () => {
    if (drag?.moved) {
      remember(drag.before);
      const i = draft.items[sel];
      if (i.y + i.h > draft.height) { draft.height = Math.min(8000, i.y + i.h + 20); draw(); } else drawProps();
    }
    drag = null; cv.classList.remove('guide');
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  wrap.addEventListener('dragover', (e) => e.preventDefault());
  wrap.addEventListener('drop', guard(async (e) => {
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    await addImages(e.dataTransfer.files, { x: (e.clientX - r.left) / scale(), y: (e.clientY - r.top) / scale() });
  }));

  const grow = $('.cv-grow', root);
  grow.addEventListener('pointerdown', (e) => {
    const start = e.clientY, from = draft.height, k = scale();
    remember();
    grow.setPointerCapture(e.pointerId);
    const move = (ev) => { draft.height = Math.round(Math.min(8000, Math.max(200, from + (ev.clientY - start) / k))); cv.style.height = `${draft.height}px`; fitCanvas(wrap); };
    grow.addEventListener('pointermove', move);
    grow.addEventListener('lostpointercapture', () => grow.removeEventListener('pointermove', move), { once: true });
  });

  function history(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    Object.assign(draft, JSON.parse(from.pop()));
    dirty = true; sel = -1; draw();
  }
  const actions = {
    text: () => add(textItem({ y: visibleY() })),
    line: () => add({ type: 'line', x: 200, y: visibleY(), w: 600, h: 3, color: '#10264f' }),
    undo: () => history(undoStack, redoStack),
    redo: () => history(redoStack, undoStack),
    template: () => { if (draft.items.length && !confirm('用模板替换现在的内容吗？（可以撤销）')) return; remember(); Object.assign(draft, template()); sel = -1; draw(); },
    delete: () => { if (!it()) return; remember(); draft.items.splice(sel, 1); sel = -1; draw(); },
    copy: () => { if (it()) add({ ...it(), x: it().x + 24, y: it().y + 24 }); },
    front: () => { if (!it()) return; remember(); draft.items.push(...draft.items.splice(sel, 1)); sel = draft.items.length - 1; draw(); },
    back: () => { if (!it()) return; remember(); draft.items.unshift(...draft.items.splice(sel, 1)); sel = 0; draw(); },
    center: () => { remember(); it().x = Math.round((CW - it().w) / 2); draw(); },
    bigger: () => { remember(); it().size = Math.min(200, it().size + 2); draw(); },
    smaller: () => { remember(); it().size = Math.max(8, it().size - 2); draw(); },
    nofill: () => { remember(); it().fill = ''; draw(); },
  };
  actions.save = guard(async () => {
    document.activeElement?.blur();
    const r = await api('/admin/about', 'PUT', draft);
    draft = r.about; dirty = false; sel = -1; draw();
    toast(t('saved'));
  });
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.toggle) { remember(); it()[b.dataset.toggle] = !it()[b.dataset.toggle]; draw(); }
    else actions[b.dataset.act]?.();
  };
  root.onchange = guard(async (e) => {
    const el = e.target;
    if ('cvfile' in el.dataset) { await addImages(el.files); el.value = ''; return; }
    if (el.dataset.page) { remember(); draft[el.dataset.page] = el.value; draw(); return; }
    const k = el.dataset.k;
    if (!k || !it()) return;
    remember();
    const limits = { size: [8, 200], line: [1, 3], w: [20, 1500], h: [4, 4000], x: [-500, 1000], y: [-200, 8000] };
    it()[k] = limits[k] ? Math.min(limits[k][1], Math.max(limits[k][0], Number(el.value) || 0)) : el.value;
    draw();
  });

  editorKeys = (e) => {
    if (!document.body.contains(cv) || !cv.offsetParent) return;
    if (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.type === 'paste') { const files = e.clipboardData?.files; if (files?.length) { e.preventDefault(); guard(addImages)(files); } return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? actions.redo() : actions.undo(); }
    if (!it()) return;
    const step = e.shiftKey ? 10 : 1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); remember(); it().x += moves[e.key][0]; it().y += moves[e.key][1]; draw(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.delete(); }
    else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); actions.copy(); }
  };

  new ResizeObserver(() => fitCanvas(wrap)).observe(wrap);
  draw();
}
