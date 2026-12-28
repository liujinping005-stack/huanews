// 后台「AI 编辑部」：和 AI 对话，整理编辑方针；让 AI 提出新闻修改，确认后应用
Object.assign(AT, {
  '也可以让它改新闻（标题、正文、栏目、下架、置顶）。默认改完直接生效，可以撤销；想先看一眼就取消下面的勾。': ['記事の修正（見出し・本文・カテゴリ・非公開・固定）も頼めます。通常はすぐ反映され、元に戻せます。先に確認したい場合は下のチェックを外してください。', 'It can also edit news (headline, text, category, hiding, pinning). Changes apply right away and can be undone; untick the box below to review first.'],
  '选择模型': ['モデル', 'Model'],
  '针对哪条新闻（可不选）': ['対象の記事（任意）', 'Article (optional)'],
  '不指定': ['指定なし', 'None'],
  '例如：把 #12 的标题改得更客观；最近那条关于关税的新闻先下架。': ['例：#12 の見出しをもっと中立に。関税の記事は一旦非公開に。', 'e.g. Make the headline of #12 more neutral; hide the tariff story.'],
  '旧新闻不在列表里时，在话里写 #编号（打开新闻后网址最后的数字）。对话和抓新闻共用 Cloudflare 每天的免费额度。': ['一覧にない古い記事は「#番号」（記事の URL 末尾の数字）で指定してください。会話とニュース取得は Cloudflare の 1 日の無料枠を共有します。', 'For older articles, write #number (the last part of the article URL). Chat and news fetching share Cloudflare’s daily free allowance.'],
  '等你确认的修改': ['確認待ちの変更', 'Changes waiting for you'],
  '原标题': ['現在の見出し', 'Current title'],
  '看原文': ['現在の本文', 'Current text'],
  '新标题': ['新しい見出し', 'New title'],
  '新正文': ['新しい本文', 'New text'],
  '栏目': ['カテゴリ', 'Category'],
  '状态': ['状態', 'Status'],
  '置顶': ['固定表示', 'Pinned'],
  '是': ['する', 'yes'],
  '否': ['しない', 'no'],
  '同步另外三种语言': ['他の 3 言語も更新する', 'Update the other three languages'],
  '应用': ['適用', 'Apply'],
  '放弃': ['破棄', 'Discard'],
  '应用中…': ['適用中…', 'Applying…'],
  '已修改': ['変更しました', 'Updated'],
  '最近应用的修改': ['最近適用した変更', 'Recently applied'],
  '撤销': ['元に戻す', 'Undo'],
  '已撤销': ['元に戻しました', 'Undone'],
  '换成另一条新闻': ['別のニュースに差し替える', 'Swap for another story'],
  '重复的新闻': ['重複している記事', 'Repeated stories'],
  '点一下就从新闻源里找一条没报过的写好换上，原来那条下架（可撤销）。这里没列出来的，打开那条新闻也有同样的按钮。': ['ボタンを押すと、ニュースソースから未掲載の話題を選んで書き、差し替えます（元の記事は非公開、取り消し可）。ここにない記事は、記事ページの同じボタンを使ってください。', 'One press picks an unreported story from your sources, writes it and puts it in place; the old one is hidden (you can undo). For others, the same button is on the article page.'],
  '没有发现重复的新闻': ['重複している記事はありません', 'No repeated stories found'],
  '和这条重复：': ['重複先：', 'Repeats: '],
  '正在找新消息并改写，约半分钟…': ['別の話題を探して執筆中（30 秒ほど）…', 'Finding and writing another story (about half a minute)…'],
  '换好了，原来那条已下架': ['差し替えました。元の記事は非公開です', 'Swapped; the old story is hidden'],
  '最近换掉的新闻': ['最近差し替えた記事', 'Recently swapped'],
  '改成了：': ['差し替え後：', 'Now: '],
  '改完直接生效（可撤销）': ['確認せずにすぐ反映する（元に戻せます）', 'Apply changes right away (can be undone)'],
  '（这次没有改动任何新闻）': ['（記事は何も変更していません）', '(No article was changed.)'],
  '直接说标题里的词就行，例如：把半导体那条的标题改得客观一点': ['見出しの言葉で指定できます。例：半導体の記事の見出しをもっと中立に', 'Just use words from the headline, e.g. make the chip story headline more neutral'],
});

// 一键把重复的新闻换成另一条
async function swapNews(id, button, then) {
  if (button.disabled) return;
  const old = button.textContent;
  button.disabled = true; button.textContent = tr('正在找新消息并改写，约半分钟…');
  try {
    const r = await api('/admin/editorial/swap', 'POST', { id });
    if (r.error) return toast(r.error);
    toast(tr('换好了，原来那条已下架'));
    await then(r);
  } finally { button.disabled = false; button.textContent = old; }
}

async function mountEditorial() {
  const box = $('#editorialAdmin');
  let d, arts;
  try { [d, arts] = await Promise.all([api('/admin/editorial'), api('/admin/articles')]); } catch (e) { box.textContent = e.message; return; }
  const bubble = (m) => `<div class="aichat-msg ${m.me ? 'me' : ''}">${esc(m.text)}</div>`;
  const name = (a) => (a.i18n[S.lang] || a.i18n.ja || Object.values(a.i18n)[0]).title;
  const status = (s) => tr(STATUS[s] || s);
  const autoApply = store.get('aiauto') !== '0';
  const card = (p) => `<div class="aiedit" data-key="${esc(p.key)}">
    <p class="meta"><a href="#/a/${p.id}">#${p.id}</a> ${tr('原标题')}：${esc(p.old.title)}</p>
    ${p.next.title || p.next.body ? `<details><summary>${tr('看原文')}</summary><div class="aiedit-old">${esc(p.old.body)}</div></details>
      <label>${tr('新标题')}</label><input data-f="title" maxlength="200" value="${esc(p.next.title ?? p.old.title)}">
      <label>${tr('新正文')}</label><textarea data-f="body" rows="${p.next.body ? 8 : 4}">${esc(p.next.body ?? p.old.body)}</textarea>` : ''}
    ${p.next.category ? `<p>${tr('栏目')}：${esc(t(p.old.category))} → <b>${esc(t(p.next.category))}</b></p>` : ''}
    ${p.next.status ? `<p>${tr('状态')}：${status(p.old.status)} → <b>${status(p.next.status)}</b></p>` : ''}
    ${'pinned' in p.next ? `<p>${tr('置顶')}：<b>${tr(p.next.pinned ? '是' : '否')}</b></p>` : ''}
    ${p.next.title || p.next.body ? `<label class="inline"><input type="checkbox" data-f="sync" checked>${tr('同步另外三种语言')}</label>` : ''}
    <div class="actions"><button type="button" class="primary" data-apply>${tr('应用')}</button><button type="button" data-discard>${tr('放弃')}</button></div></div>`;
  box.innerHTML = `<h3>${tr('重复的新闻')}</h3><p class="meta">${tr('点一下就从新闻源里找一条没报过的写好换上，原来那条下架（可撤销）。这里没列出来的，打开那条新闻也有同样的按钮。')}</p><div id="aidups"></div>
    ${d.swaps.length ? `<details><summary>${tr('最近换掉的新闻')}</summary><ul class="aifiltered">${d.swaps.map((s) => `<li><s>${esc(s.title)}</s><br>${tr('改成了：')}<a href="#/a/${s.newId}">${esc(s.newTitle)}</a> <button type="button" data-unswap="${s.newId}">${tr('撤销')}</button></li>`).join('')}</ul></details>` : ''}
    <p class="note">${tr('在这里告诉 AI 你最近关注什么、不想看什么、你的立场。它会整理成下面的「编辑方针」，之后抓新闻和做周刊都照着选。AI 只调整选题和侧重，不会改动事实。')}</p>
    <p class="meta">${tr('也可以让它改新闻（标题、正文、栏目、下架、置顶）。默认改完直接生效，可以撤销；想先看一眼就取消下面的勾。')}</p>
    <label>${tr('选择模型')}</label><select id="aimodel">${d.models.map(([m, n]) => `<option value="${m}" ${m === d.model ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="aichat">${d.chat.map(bubble).join('') || `<p class="meta">${tr('例如：最近主要关注半导体和 AI；不要娱乐八卦。')}</p>`}</div>
    <label class="inline"><input type="checkbox" id="aiauto" ${autoApply ? 'checked' : ''}>${tr('改完直接生效（可撤销）')}</label>
    <div id="aipending">${d.pending.length ? `<h3>${tr('等你确认的修改')}</h3>${d.pending.map(card).join('')}` : ''}</div>
    <form id="aiform"><label>${tr('针对哪条新闻（可不选）')}</label><select name="article"><option value="">${tr('不指定')}</option>${arts.map((a) => `<option value="${a.id}">#${a.id} ${esc(name(a).slice(0, 40))}</option>`).join('')}</select>
      <textarea name="message" rows="3" maxlength="1500" placeholder="${tr('直接说标题里的词就行，例如：把半导体那条的标题改得客观一点')}"></textarea>
      <p class="meta">${tr('旧新闻不在列表里时，在话里写 #编号（打开新闻后网址最后的数字）。对话和抓新闻共用 Cloudflare 每天的免费额度。')}</p>
      <p><button class="primary">${tr('发送')}</button> <button type="button" id="aiclear">${tr('清空对话')}</button></p></form>
    ${d.undo.length ? `<h3>${tr('最近应用的修改')}</h3><ul class="aifiltered">${d.undo.map((u) => `<li><a href="#/a/${u.id}">#${u.id}</a> ${esc(u.title)} <span class="meta">${date(u.at)}</span> <button type="button" data-undo="${u.at}" data-id="${u.id}">${tr('撤销')}</button></li>`).join('')}</ul>` : ''}
    <h3>${tr('编辑方针（AI 实际照着做的内容，可以直接修改）')}</h3>
    <textarea id="policy" rows="8" maxlength="1500">${esc(d.policy)}</textarea>
    <p><button type="button" class="primary" id="psave">${tr('保存方针')}</button></p>
    <h3>${tr('最近被拦下的新闻')}</h3>
    ${d.filtered.length ? `<ul class="aifiltered">${d.filtered.map((f) => `<li>${esc(f.title)} <span class="meta">${date(f.at)} · ${f.reason === 'dup' ? tr('重复') : esc(f.reason)}</span></li>`).join('')}</ul>` : `<p class="meta">${tr('还没有')}</p>`}`;
  const list = box.querySelector('.aichat');
  list.scrollTop = list.scrollHeight;
  const form = $('#aiform');
  $('#aiauto').addEventListener('change', (e) => store.set('aiauto', e.target.checked ? '1' : '0'));
  // 刚提出的修改排在最前面，逐条应用
  async function applyAll(n) {
    const { pending } = await api('/admin/editorial');
    let done = 0;
    for (const p of pending.slice(0, n)) {
      const r = await api('/admin/editorial/apply', 'POST', { key: p.key, sync: true });
      if (r.error) toast(r.error); else done++;
    }
    if (done === n) toast(tr('已修改'));
  }
  box.querySelectorAll('[data-unswap]').forEach((b) => b.addEventListener('click', guard(async () => {
    await api('/admin/editorial/unswap', 'POST', { id: b.dataset.unswap });
    toast(tr('已撤销'));
    await mountEditorial();
  })));
  listDups();
  form.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const input = form.elements.message;
    const message = input.value.trim();
    const b = form.querySelector('button');
    if (!message || b.disabled) return;
    b.disabled = true; b.textContent = tr('AI 思考中…');
    try {
      const r = await api('/admin/editorial/chat', 'POST', { message, model: $('#aimodel').value, article: form.elements.article.value, lang: S.lang });
      if (r.error) return toast(r.error);
      if (r.proposals) {
        if ($('#aiauto').checked) await applyAll(r.proposals);
        return await mountEditorial(); // 重画页面显示结果
      }
      list.querySelector('p.meta')?.remove();
      list.insertAdjacentHTML('beforeend', bubble({ me: true, text: message }) + bubble({ text: `${r.reply}\n${tr('（这次没有改动任何新闻）')}` }));
      list.scrollTop = list.scrollHeight;
      input.value = '';
      if (r.changed) { $('#policy').value = r.policy; toast(tr('编辑方针已更新')); }
    } finally { b.disabled = false; b.textContent = tr('发送'); }
  }));
  box.querySelectorAll('.aiedit').forEach((el) => {
    const key = el.dataset.key;
    el.querySelector('[data-apply]').addEventListener('click', guard(async (e) => {
      const b = e.target;
      const field = (f) => el.querySelector(`[data-f="${f}"]`);
      b.disabled = true; b.textContent = tr('应用中…');
      try {
        const r = await api('/admin/editorial/apply', 'POST', { key, title: field('title')?.value, body: field('body')?.value, sync: field('sync')?.checked ?? true });
        if (r.error) return toast(r.error);
        toast(tr('已修改'));
        await mountEditorial();
      } finally { b.disabled = false; b.textContent = tr('应用'); }
    }));
    el.querySelector('[data-discard]').addEventListener('click', guard(async () => {
      await api('/admin/editorial/discard', 'POST', { key });
      await mountEditorial();
    }));
  });
  box.querySelectorAll('[data-undo]').forEach((b) => b.addEventListener('click', guard(async () => {
    await api('/admin/editorial/undo', 'POST', { at: b.dataset.undo, id: b.dataset.id });
    toast(tr('已撤销'));
    await mountEditorial();
  })));
  $('#aiclear').addEventListener('click', guard(async () => {
    if (!confirm(tr('清空对话记录？编辑方针会保留。'))) return;
    await api('/admin/editorial', 'DELETE');
    await mountEditorial();
  }));
  $('#psave').addEventListener('click', guard(async () => {
    await api('/admin/editorial', 'PUT', { policy: $('#policy').value });
    toast(tr('已保存'));
  }));
}

// AI 编辑部顶部：自动列出重复的新闻，一键换掉
const listDups = guard(async () => {
  const box = $('#aidups');
  if (!box) return;
  const found = findOldDuplicates((await api('/admin/duplicates')).filter((r) => r.status === 'published'))
    .sort((a, b) => b.created_at - a.created_at).slice(0, 10);
  if (!box.isConnected) return;
  const name = (r) => (S.lang.startsWith('zh') && r.zh) || r.title;
  box.innerHTML = found.map((f) => `<div class="aidup"><div><a href="#/a/${f.id}">${esc(name(f))}</a><span class="meta">${tr('和这条重复：')}${esc(f.like)}</span></div><button type="button" data-swap="${f.id}">${tr('换成另一条新闻')}</button></div>`).join('') || `<p class="meta">${tr('没有发现重复的新闻')}</p>`;
  box.querySelectorAll('[data-swap]').forEach((b) => b.addEventListener('click', guard(() => swapNews(Number(b.dataset.swap), b, () => mountEditorial()))));
});

// ---------- 清理旧的重复新闻 ----------
function titlePairs(title) {
  const s = String(title || '').replace(/\s[-|｜–—]\s[^-|｜–—]{1,40}$/, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}
// 3 天内标题相近的算一组，每组留一条：优先留置顶/永久保存的、有评论的、看的人多的、最早的
function findOldDuplicates(rows) {
  const best = [...rows].sort((a, b) => b.locked - a.locked || b.comments - a.comments || b.views - a.views || a.created_at - b.created_at);
  const kept = new Map(); // 按天分桶
  const out = [];
  for (const r of best) {
    const fp = titlePairs(r.title);
    const day = Math.floor(r.created_at / 864e5);
    let same = null;
    for (let d = day - 3; d <= day + 3 && !same; d++) {
      same = (kept.get(d) || []).find((k) => {
        let n = 0;
        for (const x of fp) if (k.fp.has(x)) n++;
        const score = n / (fp.size + k.fp.size - n || 1);
        return Math.min(fp.size, k.fp.size) < 6 ? score === 1 : score >= 0.45;
      });
    }
    if (same && !r.locked && !r.comments) out.push({ ...r, like: same.title });
    else kept.set(day, [...(kept.get(day) || []), { title: r.title, fp }]);
  }
  return out;
}

function mountCleanup() {
  const box = $('#dupAdmin');
  box.innerHTML = `<p><button type="button" id="dupscan">${tr('查找重复新闻')}</button></p><div id="duplist"></div>`;
  $('#dupscan').addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button');
    b.disabled = true; b.textContent = tr('查找中…');
    try {
      const found = findOldDuplicates(await api('/admin/duplicates'));
      const list = $('#duplist');
      if (!found.length) return (list.innerHTML = `<p class="meta">${tr('没有找到重复新闻')}</p>`);
      list.innerHTML = `<p class="note">${tr('找到 {n} 条可能重复的新闻。不想删的请取消勾选；删除后无法恢复。', { n: found.length })}</p>
        <p><button type="button" class="danger" id="dupdel">${tr('删除勾选的新闻')}</button></p>
        <ul class="duplist">${found.map((f) => `<li><label><input type="checkbox" value="${f.id}" checked><span><s>${esc(f.title)}</s><br><span class="meta">${date(f.created_at)} · ${tr('保留：')}${esc(f.like)}</span></span></label></li>`).join('')}</ul>`;
      $('#dupdel').addEventListener('click', guard(async (ev) => {
        const ids = [...list.querySelectorAll('input:checked')].map((x) => Number(x.value));
        if (!ids.length || !confirm(tr('确定删除 {n} 条新闻吗？无法恢复。', { n: ids.length }))) return;
        ev.target.disabled = true;
        let n = 0;
        for (let i = 0; i < ids.length; i += 90) n += (await api('/admin/duplicates', 'POST', { ids: ids.slice(i, i + 90) })).deleted;
        toast(tr('已删除 {n} 条', { n }));
        await viewAdmin('news');
      }));
    } finally { b.disabled = false; b.textContent = tr('查找重复新闻'); }
  }));
}
