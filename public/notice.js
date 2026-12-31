// 公告弹窗（访客看到的）和后台的公告编辑

async function showNotice() {
  await window.introDone; // 开机动画放完再弹
  let n;
  try { n = await api(`/notice?lang=${S.lang}`); } catch { return; }
  if (!n.body || /^#\/(admin|edit)/.test(location.hash)) return;
  const el = document.createElement('div');
  el.className = 'notice';
  el.innerHTML = `<div class="notice-box" role="dialog" aria-modal="true"><button type="button" class="notice-x" aria-label="close">✕</button>${n.title ? `<h2>${esc(n.title)}</h2>` : ''}<p>${esc(n.body)}</p></div>`;
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.notice-x')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(el);
}

async function mountNotice() {
  const box = $('#noticeEditor');
  let n;
  try { n = await api('/admin/notice'); } catch (e) { box.textContent = e.message; return; }
  const src = n.i18n[n.lang] || { title: '', body: '' };
  box.innerHTML = `<p class="note">${tr('打开网站时会弹出这个公告框，访客点右上角的 ✕ 关闭。只写一种语言，保存时自动翻译成其他三种。')}</p>
    <form>
      <p><label class="inline"><input type="checkbox" name="on" ${n.on ? 'checked' : ''}>${tr('显示公告')}</label></p>
      <label>${tr('你写的语言')}</label><select name="lang">${LANGS.map(([k, name]) => `<option value="${k}" ${n.lang === k ? 'selected' : ''}>${name}</option>`).join('')}</select>
      <label>${tr('标题（可空）')}</label><input name="title" maxlength="100" value="${esc(src.title)}">
      <label>${tr('公告内容')}</label><textarea name="body" rows="6" maxlength="1500">${esc(src.body)}</textarea>
      <p><button class="primary">${tr('保存公告')}</button></p>
    </form>`;
  const f = box.querySelector('form');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = { on: f.elements.on.checked, lang: f.elements.lang.value, title: f.elements.title.value, body: f.elements.body.value };
    if (data.on && !data.body.trim()) return toast(tr('请先写公告内容'));
    const b = f.querySelector('button');
    b.disabled = true; b.textContent = tr('保存中…');
    try {
      const r = await api('/admin/notice', 'PUT', data);
      toast(r.failed.length ? tr('已保存，但有语言没翻译成功，再点一次保存可重试') : tr('已保存'));
    } catch (err) { toast(err.message); }
    b.disabled = false; b.textContent = tr('保存公告');
  });
}

async function mountWeekly() {
  const box = $('#weeklyAdmin');
  let w;
  try { w = await api('/admin/weekly'); } catch (e) { box.textContent = e.message; return; }
  const j = w.job;
  const state = !j ? tr('还没有生成过') : !j.done ? tr('正在制作：{i}/{total}（每 2 分钟做一步，约需 25 分钟）', { i: j.i, total: j.total }) : tr('上次生成了 {n} 篇', { n: j.made });
  box.innerHTML = `<p class="note">${tr('每周二从上一周（周一到周日）AI 抓取的新闻里选 10 条，以政治、经济、AI 科技为主，扩写后发表。发表前 3 小时开始制作。')}</p>
    <form>
      <p><label class="inline"><input type="checkbox" name="on" ${w.on ? 'checked' : ''}>${tr('每周自动制作')}</label><label class="inline"><input type="checkbox" name="auto" ${w.auto ? 'checked' : ''}>${tr('到时间自动发表（取消则存为草稿，你看过再发）')}</label></p>
      <p><label class="inline"><input type="checkbox" name="images" ${w.images ? 'checked' : ''}>${tr('自动给周刊配 AI 插图')}</label> <button type="button" id="wimg">${tr('现在补插图')}</button> <button type="button" id="wredo">${tr('全部重新画')}</button></p>
      <label>${tr('周二几点发表（东京时间）')}</label><select name="hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${w.hour === h ? 'selected' : ''}>${h}:00</option>`).join('')}</select>
      <p><button class="primary">${tr('保存')}</button> <button type="button" id="wrun">${tr(j && !j.done ? '继续制作' : '立即生成一期')}</button></p>
    </form>
    <div class="note">${tr('下次发表 {d}', { d: date(w.next) })}<br>${state}${j?.error ? `<br>${esc(j.error)}` : ''}</div>
    ${w.groups.length ? `<h3>${tr('换掉周刊里的新闻')}</h3><p class="meta">${tr('点“换一条”，从已经发布的新闻里挑一条顶替。原来那条只是隐藏。')}</p>${w.groups.map((g, i) => `<details class="wk-swap" ${i ? '' : 'open'}><summary>${g.no === null ? tr('还没发表的') : `週刊 ${tr('第 {n} 号', { n: g.no })}`}</summary>${g.items.map((a) => `<div class="wk-row"><a href="#/a/${a.id}">${esc(a.titles[S.lang] || a.titles.ja || a.titles['zh-Hans'] || a.titles['zh-Hant'] || a.titles.en || `#${a.id}`)}</a><button type="button" data-swap="${a.id}">${tr('换一条')}</button></div>`).join('')}</details>`).join('')}` : ''}
    ${w.issues.length ? `<h3>${tr('期号（改完自动保存）')}</h3>${w.issues.map((x) => `<p class="issue-row"><input type="number" min="0" max="9999" value="${x.no}" data-issue="${x.at}"> <span class="meta">${date(x.made)} · ${tr('{n} 篇', { n: x.count })}</span></p>`).join('')}` : ''}
    <p class="note">${tr('生成的文章在“新闻管理”里，可以修改、加图或删除。AI 扩写可能出错，重要内容请核对来源。')}</p>`;
  const f = box.querySelector('form');
  f.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    await api('/admin/weekly', 'PUT', { on: f.elements.on.checked, auto: f.elements.auto.checked, images: f.elements.images.checked, hour: Number(f.elements.hour.value) });
    toast(tr('已保存'));
    await mountWeekly();
  }));
  const drawAll = async (b) => {
    const label = b.textContent;
    $('#wimg').disabled = $('#wredo').disabled = true;
    let made = 0, fails = 0, warn = '';
    try {
      for (;;) {
        b.textContent = tr('画图中…已完成 {n} 张', { n: made });
        const r = await api('/admin/weekly/illustrate', 'POST');
        made += r.made;
        warn = r.warn || warn;
        if (r.error && ++fails >= 3) { toast(r.error); break; }
        if (!r.left) { toast(warn || (made ? tr('画好了 {n} 张', { n: made }) : tr('没有需要配图的周刊文章'))); break; }
      }
    } finally { $('#wimg').disabled = $('#wredo').disabled = false; b.textContent = label; }
  };
  $('#wimg').addEventListener('click', guard((e) => drawAll(e.target.closest('button'))));
  $('#wredo').addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button');
    if (!confirm(tr('把现有的 AI 插图换成新画的？你自己上传的照片不会动。'))) return;
    await api('/admin/weekly/redo', 'POST');
    await drawAll(b);
  }));
  box.querySelectorAll('[data-swap]').forEach((btn) => btn.addEventListener('click', guard(async () => {
    const row = btn.closest('.wk-row');
    const open = row.nextElementSibling?.classList.contains('wk-pick');
    box.querySelectorAll('.wk-pick').forEach((x) => x.remove());
    if (open) return;
    const pick = document.createElement('div');
    pick.className = 'wk-pick';
    pick.innerHTML = `<p><input type="search" maxlength="50" placeholder="${tr('输入关键词搜已发布的新闻')}"> <button type="button">${tr('搜索')}</button></p><div></div>`;
    row.after(pick);
    const input = pick.querySelector('input');
    const list = pick.querySelector('div');
    const find = guard(async () => {
      const found = (await api(`/articles?lang=${S.lang}&q=${encodeURIComponent(input.value.trim())}`)).filter((a) => a.category !== 'weekly');
      list.innerHTML = found.length ? found.map((a) => `<button type="button" class="wk-cand" data-from="${a.id}"><span class="meta">${date(a.created_at)}</span> ${esc(a.title)}</button>`).join('') : `<p class="meta">${tr('没有找到')}</p>`;
    });
    pick.querySelector('p button').addEventListener('click', find);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
    list.addEventListener('click', guard(async (e) => {
      const b = e.target.closest('[data-from]');
      if (!b || !confirm(tr('用这条新闻顶替周刊里的那一条？'))) return;
      b.disabled = true;
      await api('/admin/weekly/replace', 'POST', { id: Number(btn.dataset.swap), from: Number(b.dataset.from) });
      toast(tr('已换好'));
      await mountWeekly();
    }));
    await find();
  })));
  box.querySelectorAll('[data-issue]').forEach((input) => input.addEventListener('change', guard(async () => {
    await api('/admin/weekly/issues', 'PUT', { at: Number(input.dataset.issue), no: Number(input.value) });
    toast(tr('已保存'));
  })));
  $('#wrun').addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button');
    if (!j || j.done) {
      if (!confirm(tr('用最近 7 天的新闻马上做一期？做好后按上面的设置发表。'))) return;
      await api('/admin/weekly/run', 'POST');
    }
    b.disabled = true;
    b.textContent = tr('制作中…已完成 {i}/{total}（请不要关闭本页）', { i: j && !j.done ? j.i : 0, total: j && !j.done ? j.total : 10 });
    let errors = 0;
    try {
      for (;;) {
        const r = await api('/admin/weekly/step', 'POST');
        b.textContent = tr('制作中…已完成 {i}/{total}（请不要关闭本页）', { i: r.i, total: r.total });
        if (r.done) { toast(r.error || tr('做好了，共 {n} 篇', { n: r.made })); break; }
        if (r.quota && !r.busy) { toast(tr('Cloudflare 回答“额度用完”（看板有余额时也可能这样）。程序每半小时自动再试，也可以过一会儿点“继续制作”')); break; }
        if (r.busy) await new Promise((ok) => setTimeout(ok, 10000));
        else if (r.error) {
          if (++errors >= 8) { toast(r.error); break; }
          await new Promise((ok) => setTimeout(ok, 15000)); // 备用接口太忙时等一会儿再试
        } else errors = 0;
      }
    } finally { b.disabled = false; }
    await mountWeekly();
  }));
}

// 后台：网页最下面的按钮
async function mountFooter() {
  const box = $('#footAdmin');
  if (!box) return;
  const f = await api('/admin/footer');
  const builtin = [['ai', '✦ ミレナSI'], ['submit', '俺も投稿したい！'], ['about', t('about')]];
  const row = (b = {}) => `<div class="fb-row"><input data-k="label" maxlength="30" placeholder="${tr('按钮上的字')}" value="${esc(b.label || '')}"><input data-k="url" maxlength="300" placeholder="${tr('点了打开的网址')}" value="${esc(b.url || '')}"><button type="button" class="fb-del">${tr('删除')}</button></div>`;
  box.innerHTML = `<p class="meta">${tr('原有的按钮取消打勾就会从网页上消失。')}</p>
    ${builtin.map(([k, n]) => `<p><label><input type="checkbox" data-show="${k}" ${f.hide.includes(k) ? '' : 'checked'}> ${esc(n)}</label></p>`).join('')}
    <h3>${tr('自己添加的按钮')}</h3><div class="fb-list">${f.buttons.map(row).join('')}</div>
    <p><button type="button" class="fb-add">${tr('添加一个按钮')}</button> <button type="button" class="primary fb-save">${tr('保存')}</button></p>`;
  const list = box.querySelector('.fb-list');
  box.querySelector('.fb-add').addEventListener('click', () => list.insertAdjacentHTML('beforeend', row()));
  list.addEventListener('click', (e) => e.target.closest('.fb-del')?.closest('.fb-row').remove());
  box.querySelector('.fb-save').addEventListener('click', guard(async () => {
    const buttons = [...list.children].map((r) => ({ label: r.querySelector('[data-k=label]').value.trim(), url: r.querySelector('[data-k=url]').value.trim() })).filter((b) => b.label || b.url);
    if (buttons.some((b) => !b.label || !b.url)) return toast(tr('每个按钮都要填文字和网址'));
    S.foot = await api('/admin/footer', 'PUT', { hide: [...box.querySelectorAll('[data-show]')].filter((c) => !c.checked).map((c) => c.dataset.show), buttons });
    drawFoot();
    toast(tr('已保存'));
    await mountFooter();
  }));
}
