// 公告弹窗（访客看到的）和后台的公告编辑

async function showNotice() {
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
