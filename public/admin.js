// 管理后台（界面为中文，仅管理员可见；接口权限在服务器端校验）
const ALLCATS = ['tech', 'uspol', 'jppol', 'twcn', 'other'];
const catOptions = (sel) => ALLCATS.map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${t(c)}</option>`).join('');
const STATUS = { published: '已发布', draft: '草稿', hidden: '隐藏' };
const ORIGIN = { ai: 'AI抓取', x: 'X', admin: '手动' };

const ADMIN_TABS = [['overview', '📊 概览'], ['news', '📰 新闻管理'], ['comments', '💬 评论管理'], ['import', '🔗 贴链接'], ['settings', '⚙️ 设置']];

function viewLogin() {
  main().innerHTML = `<div class="panel"><h2>管理员登录</h2><form id="login">${field('password', '管理员密码', 'password', 'required autocomplete="current-password"')}<button class="primary full">进入管理界面</button></form></div>`;
  onSubmit('#login', async (d) => { await api('/login', 'POST', d); S.admin = true; chrome(); await viewAdmin(); });
}

async function viewAdmin(tab = location.hash.split('/')[2] || 'overview') {
  if (!S.admin) return viewLogin();
  const [st, arts, comments] = await Promise.all([api('/admin/status'), api('/admin/articles'), api('/admin/comments')]);
  const c = st.config, o = st.options;
  const ok = (v) => (v ? `✅ ${v === true ? '已设置' : esc(v)}` : '❌ 未设置');
  const symbolText = Object.entries(st.symbols).map(([k, list]) => `[${k}]\n${list.map((x) => x.join(', ')).join('\n')}`).join('\n\n');
  const sourceText = st.sources.map((s) => `${s.category} | ${s.name} | ${s.url}`).join('\n');
  const check = (k, label) => `<label class="inline"><input type="checkbox" name="${k}" ${o[k] ? 'checked' : ''}>${label}</label>`;
  main().innerHTML = `<div class="admin"><aside>${ADMIN_TABS.map(([k, n]) => `<a href="#/admin/${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}<a href="#/edit/0">✏️ 写新闻</a><button id="logout">退出登录</button></aside><div>
  <div class="panel wide" data-pane="overview"><h2>概览</h2>
    <div class="stats"><span><b>${st.counts.published}</b>已发布</span><span><b>${st.counts.drafts}</b>草稿</span><span><b>${st.counts.comments}</b>评论</span></div>
    <p>X接口：${ok(c.x)}　AI：${ok(c.ai)}</p>
    <div class="note">${st.lastRun ? `上次运行 ${date(st.lastRun.at)}<br>X：${esc(st.lastRun.x || '-')}<br>RSS：${esc(st.lastRun.rss || '-')}<br>生成：${st.lastRun.ai?.made ?? 0} 篇 ${esc((st.lastRun.ai?.errors || []).join('; '))}` : '还没有运行过。每小时整点起自动抓取。'}</div>
    <div class="actions"><button id="run" class="primary">立即抓取一次</button></div>
    ${storageBlock(st.storage)}</div>
  <div class="panel wide" data-pane="import"><h2>贴链接生成新闻</h2><p class="meta">把 X 帖子链接贴进来（或直接贴文字），AI 写成四种语言的草稿。不需要付费的 X 接口。</p>
    <form id="import">${field('url', '链接')}<label>文字（链接抓不到时填写）</label><textarea name="text" rows="3"></textarea><label>栏目</label><select name="category"><option value="">让 AI 判断</option>${catOptions('')}</select><p><button class="primary">生成草稿</button></p></form></div>
  <div class="panel wide" data-pane="news"><h2>新闻管理</h2><div class="scroll"><table>${arts.map((a) => `<tr><td>${date(a.created_at)}</td><td>${ORIGIN[a.origin] || ''}</td><td><a href="#/a/${a.id}">${esc((a.i18n['zh-Hans'] || a.i18n.ja || Object.values(a.i18n)[0]).title)}</a></td><td>${STATUS[a.status]}${a.pinned ? ' 📌' : ''}</td><td><a href="#/edit/${a.id}"><button>编辑</button></a></td></tr>`).join('') || '<tr><td>暂无</td></tr>'}</table></div></div>
  <div class="panel wide" data-pane="settings"><h2>设置</h2><form id="settings">
    ${check('xEnabled', '抓取我的 X 转发')}${check('rssEnabled', 'AI 自动抓新闻')}${check('autoPublish', '自动上架（取消则先存草稿）')}
    ${field('perCategory', '每小时每个栏目抓几篇（1-8）', 'number', `value="${o.perCategory}" min="1" max="8"`)}${field('dailyCap', '每天最多生成篇数（控制 AI 费用）', 'number', `value="${o.dailyCap}" min="0" max="1500"`)}
    <label>新闻源（每行：栏目代码 | 名称 | RSS网址；代码 tech uspol jppol twcn other）</label><textarea name="sources" rows="9" wrap="off">${esc(sourceText)}</textarea>
    <p class="row"><input id="testurl" placeholder="测试一个 RSS 网址"><button type="button" id="test">测试</button></p>
    <label>行情列表（代码用 Yahoo Finance 写法，每组最多12个）</label><textarea name="symbols" rows="12">${esc(symbolText)}</textarea>
    <p><button class="primary">保存设置</button></p></form></div>
  <div class="panel wide" data-pane="comments"><h2>评论管理</h2><div class="scroll"><table>${comments.map((m) => `<tr><td>${date(m.created_at)}</td><td>${esc(m.name)}${m.is_admin ? ' ★' : ''}</td><td>${esc(m.body)}<br><a class="meta" href="#/a/${m.article_id}">↳ ${esc(m.title)}</a></td><td><button class="danger" data-rm="${m.id}">删除</button></td></tr>`).join('') || '<tr><td>暂无评论</td></tr>'}</table></div></div></div></div>`;

  $('#main').querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
  $('#logout').addEventListener('click', guard(async () => { await api('/logout', 'POST'); S.admin = false; location.hash = '#/'; }));
  $('#run').addEventListener('click', guard(async (e) => {
    const b = e.target;
    b.disabled = true;
    const steps = ['x', ...ALLCATS, 'write'];
    try {
      for (let i = 0; i < steps.length; i++) {
        b.textContent = `抓取中… ${i + 1}/${steps.length}`;
        await api('/admin/run', 'POST', { step: steps[i] });
      }
      toast('抓取完成，剩下的稿件会在后台陆续写好');
    } finally { await viewAdmin(); }
  }));
  $('#main').querySelectorAll('[data-purge]').forEach((btn) => btn.addEventListener('click', guard(async () => {
    const plan = await api(`/admin/purge?range=${btn.dataset.purge}`);
    if (!plan.count) return toast('没有可删除的新闻');
    if (!confirm(`将删除最旧的 ${plan.count} 条新闻（${date(plan.from)} ～ ${date(plan.to)}），评论和照片一起删除，无法恢复。确定吗？`)) return;
    const r = await api('/admin/purge', 'POST', { before: plan.before });
    await viewAdmin('overview');
    toast(`已删除 ${r.deleted} 条`);
  })));
  $('#test').addEventListener('click', guard(async () => { const r = await api('/admin/test-source', 'POST', { url: $('#testurl').value }); toast(`读到 ${r.count} 条：${r.first}`); }));
  onSubmit('#import', async (d, f) => {
    const b = $('button', f); b.disabled = true;
    try { location.hash = `#/edit/${(await api('/admin/import', 'POST', d)).id}`; } finally { b.disabled = false; }
  });
  onSubmit('#settings', async (d) => {
    const sources = d.sources.split('\n').map((l) => l.split(' | ')).filter((p) => p.length >= 3).map(([category, name, ...u]) => ({ category: category.trim(), name: name.trim(), url: u.join(' | ').trim() }));
    const symbols = {}; let key = null;
    for (const line of d.symbols.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const h = /^\[(\w+)\]$/.exec(line);
      if (h) symbols[(key = h[1])] = [];
      else if (key) { const [s, ...n] = line.split(','); symbols[key].push([s.trim(), n.join(',').trim() || s.trim()]); }
    }
    await api('/admin/settings', 'PUT', { sources, symbols, options: { ...d, xEnabled: !!d.xEnabled, rssEnabled: !!d.rssEnabled, autoPublish: !!d.autoPublish } });
    toast(t('saved'));
  });
  $('#main').querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', guard(async () => { if (!confirm(t('confirm'))) return; await api(`/comments/${b.dataset.rm}`, 'DELETE'); await viewAdmin('comments'); })));
}

const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 2 : 1)} MB`;
function storageBlock(s) {
  const limit = 500 * 1048576; // D1 免费版单库上限；付费版 10GB
  const pct = Math.min(100, (s.bytes / limit) * 100);
  return `<h3>存储空间</h3>
    <p><b>${mb(s.bytes)}</b> / 500 MB（已用 ${pct.toFixed(1)}%）</p>
    <div class="meter"><i style="width:${Math.max(pct, 0.5)}%"></i></div>
    <p class="meta">新闻 ${s.articles} 条（永久保存 ${s.kept} 条）· 照片 ${mb(s.photoBytes)}${s.oldest ? `<br>最旧 ${date(s.oldest)} · 最新 ${date(s.newest)}` : ''}<br>500 MB 是 Cloudflare 免费版的上限，付费版为 10 GB。</p>
    <h3>删除旧新闻</h3>
    <p class="meta">从最旧的一条开始算。勾了「永久保存」的不会删。</p>
    <div class="actions"><button class="danger" data-purge="day">删除最旧 1 天</button><button class="danger" data-purge="week">删除最旧 1 周</button><button class="danger" data-purge="month">删除最旧 1 个月</button></div>`;
}

// 上传前在浏览器里缩小照片
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      let size = 1280, quality = 0.82, out;
      do {
        const k = Math.min(1, size / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(im, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', quality);
        size *= 0.85; quality -= 0.04;
      } while (out.length > 400000 && size > 400);
      URL.revokeObjectURL(url);
      resolve(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('这张照片读不出来，请换 JPG 或 PNG')); };
    im.src = url;
  });
}

async function viewEditor(id) {
  if (!S.admin) return viewLogin();
  const a = id ? await api(`/admin/articles/${id}`) : { category: 'tech', status: 'published', i18n: {}, photos: [] };
  let photos = [...a.photos];
  main().innerHTML = `<div class="panel wide"><h2>${id ? '编辑新闻' : '写新闻'}</h2><form id="edit">
    <label>栏目</label><select name="category">${catOptions(a.category)}</select>
    <p class="note">只写一种语言也可以，然后点对应语言下的“翻译到其他语言”。翻译后请看一眼再保存。</p>
    <label>照片（可不加，最多 6 张，第一张作封面；选好后要点“保存”）</label><input type="file" id="photo" accept="image/*" multiple><div id="thumbs" class="thumbs"></div>
    ${LANGS.map(([k, n]) => `<h3>${n}</h3><input name="title_${k}" placeholder="标题" maxlength="200" value="${esc(a.i18n[k]?.title)}"><textarea name="body_${k}" rows="6" placeholder="正文">${esc(a.i18n[k]?.body)}</textarea><button type="button" data-tr="${k}">从${n}翻译到其他语言</button>`).join('')}
    ${field('source_name', '来源名称（可空）', 'text', `value="${esc(a.source_name)}"`)}${field('source_url', '来源链接（可空）', 'url', `value="${esc(a.source_url)}"`)}
    <label>状态</label><select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <p><label class="inline"><input type="checkbox" name="pinned" ${a.pinned ? 'checked' : ''}>置顶</label><label class="inline"><input type="checkbox" name="keep" ${a.keep ? 'checked' : ''}>永久保存（批量删除时保留）</label></p>
    <div class="actions"><button class="primary">保存</button>${id ? '<button type="button" id="del" class="danger">删除这条新闻</button>' : ''}</div></form></div>`;
  const f = $('#edit');
  const show = () => { $('#thumbs').innerHTML = photos.map((p, i) => `<figure>${img(p, '')}<button type="button" data-drop="${i}">移除</button></figure>`).join(''); };
  show();
  $('#thumbs').addEventListener('click', (e) => { const i = e.target.dataset.drop; if (i !== undefined) { photos.splice(Number(i), 1); show(); } });
  $('#photo').addEventListener('change', guard(async (e) => {
    const files = [...e.target.files].slice(0, 6 - photos.length);
    const save = $('.actions .primary', f);
    save.disabled = true;
    try {
      for (const file of files) { photos.push((await api('/admin/photos', 'POST', { data: await shrinkPhoto(file) })).id); show(); }
    } finally { save.disabled = false; e.target.value = ''; }
  }));
  f.querySelectorAll('[data-tr]').forEach((b) => b.addEventListener('click', guard(async () => {
    const from = b.dataset.tr, old = b.textContent;
    b.disabled = true; b.textContent = '翻译中…';
    try {
      const { i18n } = await api('/admin/translate', 'POST', { from, title: f[`title_${from}`].value, body: f[`body_${from}`].value });
      for (const [k] of LANGS) if (k !== from) { f[`title_${k}`].value = i18n[k].title; f[`body_${k}`].value = i18n[k].body; }
    } finally { b.disabled = false; b.textContent = old; }
  })));
  onSubmit('#edit', async (d) => {
    const i18n = Object.fromEntries(LANGS.map(([k]) => [k, { title: d[`title_${k}`], body: d[`body_${k}`] }]));
    const r = await api(id ? `/admin/articles/${id}` : '/admin/articles', id ? 'PUT' : 'POST', { ...d, i18n, photos, pinned: !!d.pinned, keep: !!d.keep });
    toast(t('saved'));
    location.hash = `#/a/${r.id}`;
  });
  $('#del')?.addEventListener('click', guard(async () => { if (!confirm(t('confirm'))) return; await api(`/admin/articles/${id}`, 'DELETE'); location.hash = '#/admin'; }));
}
