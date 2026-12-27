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
