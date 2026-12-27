// 后台「AI 编辑部」：和 AI 对话，整理编辑方针
async function mountEditorial() {
  const box = $('#editorialAdmin');
  let d;
  try { d = await api('/admin/editorial'); } catch (e) { box.textContent = e.message; return; }
  const bubble = (m) => `<div class="aichat-msg ${m.me ? 'me' : ''}">${esc(m.text)}</div>`;
  box.innerHTML = `<p class="note">${tr('在这里告诉 AI 你最近关注什么、不想看什么、你的立场。它会整理成下面的「编辑方针」，之后抓新闻和做周刊都照着选。AI 只调整选题和侧重，不会改动事实。')}</p>
    <div class="aichat">${d.chat.map(bubble).join('') || `<p class="meta">${tr('例如：最近主要关注半导体和 AI；不要娱乐八卦。')}</p>`}</div>
    <form id="aiform"><textarea name="message" rows="3" maxlength="1500" placeholder="${tr('输入你想对 AI 说的话')}"></textarea>
      <p><button class="primary">${tr('发送')}</button> <button type="button" id="aiclear">${tr('清空对话')}</button></p></form>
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
    if (!message) return;
    const b = form.querySelector('button');
    b.disabled = true; b.textContent = tr('AI 思考中…');
    try {
      const r = await api('/admin/editorial/chat', 'POST', { message });
      list.querySelector('p.meta')?.remove();
      list.insertAdjacentHTML('beforeend', bubble({ me: true, text: message }) + bubble({ text: r.reply }));
      list.scrollTop = list.scrollHeight;
      input.value = '';
      if (r.changed) { $('#policy').value = r.policy; toast(tr('编辑方针已更新')); }
    } finally { b.disabled = false; b.textContent = tr('发送'); }
  }));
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
