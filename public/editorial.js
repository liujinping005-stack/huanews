// 后台「AI 编辑部」：和 AI 对话，整理编辑方针；让 AI 提出新闻修改，确认后应用
Object.assign(AT, {
  '也可以让它改新闻（标题、正文、栏目、下架、置顶）。它先给出建议，你点“应用”才生效，之后还能撤销。': ['記事の修正（見出し・本文・カテゴリ・非公開・固定）も頼めます。提案を確認して「適用」を押すまで反映されず、後で元に戻せます。', 'It can also edit news (headline, text, category, hiding, pinning). It proposes first; nothing changes until you press Apply, and you can undo.'],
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
});

async function mountEditorial() {
  const box = $('#editorialAdmin');
  let d, arts;
  try { [d, arts] = await Promise.all([api('/admin/editorial'), api('/admin/articles')]); } catch (e) { box.textContent = e.message; return; }
  const bubble = (m) => `<div class="aichat-msg ${m.me ? 'me' : ''}">${esc(m.text)}</div>`;
  const name = (a) => (a.i18n[S.lang] || a.i18n.ja || Object.values(a.i18n)[0]).title;
  const status = (s) => tr(STATUS[s] || s);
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
  box.innerHTML = `<p class="note">${tr('在这里告诉 AI 你最近关注什么、不想看什么、你的立场。它会整理成下面的「编辑方针」，之后抓新闻和做周刊都照着选。AI 只调整选题和侧重，不会改动事实。')}</p>
    <p class="meta">${tr('也可以让它改新闻（标题、正文、栏目、下架、置顶）。它先给出建议，你点“应用”才生效，之后还能撤销。')}</p>
    <label>${tr('选择模型')}</label><select id="aimodel">${d.models.map(([m, n]) => `<option value="${m}" ${m === d.model ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="aichat">${d.chat.map(bubble).join('') || `<p class="meta">${tr('例如：最近主要关注半导体和 AI；不要娱乐八卦。')}</p>`}</div>
    <div id="aipending">${d.pending.length ? `<h3>${tr('等你确认的修改')}</h3>${d.pending.map(card).join('')}` : ''}</div>
    <form id="aiform"><label>${tr('针对哪条新闻（可不选）')}</label><select name="article"><option value="">${tr('不指定')}</option>${arts.map((a) => `<option value="${a.id}">#${a.id} ${esc(name(a).slice(0, 40))}</option>`).join('')}</select>
      <textarea name="message" rows="3" maxlength="1500" placeholder="${tr('例如：把 #12 的标题改得更客观；最近那条关于关税的新闻先下架。')}"></textarea>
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
      if (r.proposals) return await mountEditorial(); // 有修改建议：重画页面显示出来
      list.querySelector('p.meta')?.remove();
      list.insertAdjacentHTML('beforeend', bubble({ me: true, text: message }) + bubble({ text: r.reply }));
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
