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

async function viewAbout() {
  const a = await api('/about');
  if (location.hash !== '#/about') return;
  loadFonts(a.blocks);
  main().innerHTML = a.blocks.length ? aboutPage(a) : `<div class="empty">${t('aboutEmpty')}</div>`;
}

// ---------- 编辑器 ----------
let draft = null; // 切换后台分页时保留未保存的内容
let dirty = false;
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

function newBlock(type, extra = {}) {
  return {
    type, text: '', caption: '', rows: '', font: type === 'heading' ? 'mincho' : 'default', size: type === 'heading' ? 28 : 17,
    color: type === 'divider' ? '#10264f' : '#151515', align: type === 'photos' ? 'center' : 'left', bold: type === 'heading', italic: false,
    line: type === 'heading' ? 1.4 : 1.8, photos: [], cols: 1, width: type === 'media' ? 40 : 100, side: 'left', shape: 'round', height: 30, ...extra,
  };
}
const template = () => [
  newBlock('heading', { text: '創立者について', align: 'center', size: 36 }),
  newBlock('media', { text: 'お名前\n肩書き\n\nここに自己紹介を書いてください。' }),
  newBlock('heading', { text: '経歴' }),
  newBlock('list', { rows: '○○○○年 | ここに経歴を書いてください\n○○○○年 | ここに経歴を書いてください' }),
  newBlock('heading', { text: '学歴' }),
  newBlock('list', { rows: '○○○○年 | ここに学歴を書いてください' }),
  newBlock('heading', { text: 'ご挨拶' }),
  newBlock('text', { text: 'ここにメッセージを書いてください。' }),
];

const opts = (list, value) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(value) ? 'selected' : ''}>${n}</option>`).join('');
const select = (k, label, list, value) => `<label>${label}<select data-k="${k}">${opts(list, value)}</select></label>`;
const number = (k, label, value, min, max, step = 1) => `<label>${label}<input type="number" data-k="${k}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
const tick = (k, label, value) => `<label class="tick"><input type="checkbox" data-k="${k}" ${value ? 'checked' : ''}>${label}</label>`;

function controls(b) {
  const textual = ['heading', 'text', 'media', 'list'].includes(b.type);
  const hasPhotos = ['photos', 'media'].includes(b.type);
  let html = '';
  if (['heading', 'text', 'media'].includes(b.type)) html += `<textarea data-k="text" rows="${b.type === 'heading' ? 1 : 5}" placeholder="在这里输入文字">${esc(b.text)}</textarea>`;
  if (b.type === 'list') html += `<textarea data-k="rows" rows="5" placeholder="每行一条，例如：2020年4月 | 创立華洋通信社">${esc(b.rows)}</textarea>`;
  if (hasPhotos) {
    html += `<div class="thumbs">${b.photos.map((p, i) => `<figure>${img(p, '')}<button type="button" data-pmove="${i}" ${i ? '' : 'disabled'}>←</button> <button type="button" data-pdel="${i}">移除</button></figure>`).join('')}</div>
      <label>添加照片（可多选）<input type="file" accept="image/*" multiple data-upload></label><input data-k="caption" maxlength="300" placeholder="照片说明（可空）" value="${esc(b.caption)}">`;
  }
  const row = [];
  if (textual) {
    row.push(select('font', '字体', Object.entries(ABOUT_FONTS).map(([k, v]) => [k, v[0]]), b.font), number('size', '字号', b.size, 10, 96),
      `<label>文字颜色<input type="color" data-k="color" value="${esc(b.color)}"></label>`, select('align', '对齐', [['left', '靠左'], ['center', '居中'], ['right', '靠右']], b.align),
      number('line', '行距', b.line, 1, 3, 0.1), tick('bold', '加粗', b.bold), tick('italic', '斜体', b.italic));
  }
  if (b.type === 'photos') row.push(number('width', '照片区宽度 %', b.width, 15, 100), select('cols', '每行几张', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], b.cols), select('align', '位置', [['left', '靠左'], ['center', '居中'], ['right', '靠右']], b.align));
  if (b.type === 'media') row.push(number('width', '照片宽度 %', b.width, 15, 70), select('side', '照片在', [['left', '左边'], ['right', '右边']], b.side));
  if (hasPhotos) row.push(select('shape', '照片形状', [['round', '圆角'], ['square', '直角'], ['circle', '圆形']], b.shape));
  if (b.type === 'divider') row.push(`<label>线条颜色<input type="color" data-k="color" value="${esc(b.color)}"></label>`);
  if (b.type === 'space') row.push(number('height', '空白高度', b.height, 4, 200));
  return `${html}<div class="ab-controls">${row.join('')}</div>`;
}

function mountAbout(saved) {
  const box = $('#aboutEditor');
  if (!draft || !dirty) draft = JSON.parse(JSON.stringify(saved));
  box.innerHTML = `<p class="note">由一个个“区块”从上到下排成页面。改完要点“保存页面”才会公开。这是公开页面，住址、电话等不想公开的内容不要写。</p>
    <div class="ab-controls"><label>页面宽度<select id="abWidth">${opts([['narrow', '窄（适合阅读）'], ['wide', '中'], ['full', '宽']], draft.width)}</select></label><label>背景颜色<input type="color" id="abBg" value="${esc(draft.bg)}"></label></div>
    <div id="abList"></div>
    <div class="actions" id="abAdd">${Object.entries(ABOUT_TYPES).map(([k, n]) => `<button type="button" data-add="${k}">＋${n}</button>`).join('')}<button type="button" data-template>插入简历模板</button></div>
    <div class="actions ab-save"><button type="button" class="primary" id="abSave">保存页面</button><button type="button" id="abPreview">预览整页</button></div>
    <div id="abFull"></div>`;
  const preview = (i) => {
    const el = box.querySelector(`[data-i="${i}"] .ab-live`);
    el.style.background = draft.bg;
    el.innerHTML = `<div class="about">${aboutBlock(draft.blocks[i])}</div>`;
    loadFonts([draft.blocks[i]]);
  };
  const full = () => { if ($('#abFull').innerHTML) $('#abFull').innerHTML = aboutPage(draft); };
  const card = (b, i) => `<div class="ab-card" data-i="${i}"><div class="ab-head"><b>${i + 1}. ${ABOUT_TYPES[b.type]}</b><span><button type="button" data-move="-1" ${i ? '' : 'disabled'}>↑</button><button type="button" data-move="1" ${i < draft.blocks.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-copy>复制</button><button type="button" class="danger" data-remove>删除</button></span></div>${controls(b)}<div class="ab-live"></div></div>`;
  const draw = () => {
    $('#abList').innerHTML = draft.blocks.map(card).join('') || '<div class="empty">还没有内容。点下面的按钮添加，或先“插入简历模板”。</div>';
    draft.blocks.forEach((_, i) => preview(i));
    full();
  };
  const changed = () => { dirty = true; };
  const index = (el) => Number(el.closest('.ab-card').dataset.i);
  draw();

  $('#abWidth').addEventListener('change', (e) => { draft.width = e.target.value; changed(); full(); });
  $('#abBg').addEventListener('input', (e) => { draft.bg = e.target.value; changed(); draft.blocks.forEach((_, i) => preview(i)); full(); });
  $('#abList').addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    const i = index(e.target);
    draft.blocks[i][k] = e.target.type === 'checkbox' ? e.target.checked : ['size', 'line', 'cols', 'width', 'height'].includes(k) ? Number(e.target.value) : e.target.value;
    changed(); preview(i); full();
  });
  $('#abList').addEventListener('change', guard(async (e) => {
    if (!('upload' in e.target.dataset) || !e.target.files.length) return;
    const b = draft.blocks[index(e.target)]; // 上传期间区块可能移动，记住对象本身
    const files = [...e.target.files].slice(0, 12 - b.photos.length);
    $('#abSave').disabled = true; $('#abSave').textContent = '照片上传中…';
    try {
      for (const file of files) { b.photos.push((await api('/admin/photos', 'POST', { data: await shrinkPhoto(file, 1600, 600000) })).id); changed(); }
    } finally { $('#abSave').disabled = false; $('#abSave').textContent = '保存页面'; draw(); }
  }));
  $('#abList').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const i = index(btn);
    const blocks = draft.blocks;
    if (btn.dataset.move) { const j = i + Number(btn.dataset.move); [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; }
    else if ('copy' in btn.dataset) blocks.splice(i + 1, 0, JSON.parse(JSON.stringify(blocks[i])));
    else if ('remove' in btn.dataset) { if (!confirm('删除这个区块吗？')) return; blocks.splice(i, 1); }
    else if (btn.dataset.pdel) blocks[i].photos.splice(Number(btn.dataset.pdel), 1);
    else if (btn.dataset.pmove) { const p = blocks[i].photos, j = Number(btn.dataset.pmove); [p[j - 1], p[j]] = [p[j], p[j - 1]]; }
    else return;
    changed(); draw();
  });
  $('#abAdd').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    draft.blocks.push(...('template' in btn.dataset ? template() : [newBlock(btn.dataset.add)]));
    changed(); draw();
    $('#abList').lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('#abPreview').addEventListener('click', () => {
    const el = $('#abFull');
    el.innerHTML = el.innerHTML ? '' : aboutPage(draft);
    $('#abPreview').textContent = el.innerHTML ? '收起预览' : '预览整页';
    loadFonts(draft.blocks);
  });
  $('#abSave').addEventListener('click', guard(async () => {
    const r = await api('/admin/about', 'PUT', draft);
    draft = r.about; dirty = false; draw();
    toast(t('saved'));
  }));
}
