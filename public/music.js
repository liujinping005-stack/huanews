// 背景音乐：左下角的小浮窗（访客），和后台的音乐管理
const MU_T = {
  ja: { music: '音楽', why: '選んだ理由', order: '順番に再生', shuffle: 'シャッフル', one: '1曲リピート', play: '再生', pause: '一時停止', prev: '前の曲', next: '次の曲', loading: '読み込み中…', fail: '再生できませんでした' },
  'zh-Hant': { music: '音樂', why: '推薦理由', order: '順序播放', shuffle: '隨機播放', one: '單曲循環', play: '播放', pause: '暫停', prev: '上一首', next: '下一首', loading: '載入中…', fail: '無法播放' },
  'zh-Hans': { music: '音乐', why: '推荐理由', order: '顺序播放', shuffle: '随机播放', one: '单曲循环', play: '播放', pause: '暂停', prev: '上一首', next: '下一首', loading: '加载中…', fail: '无法播放' },
  en: { music: 'Music', why: 'Why this pick', order: 'Play in order', shuffle: 'Shuffle', one: 'Repeat one', play: 'Play', pause: 'Pause', prev: 'Previous', next: 'Next', loading: 'Loading…', fail: 'Could not play' },
};
const MU_ICON = {
  play: 'M8 5.5 18.5 12 8 18.5z', pause: 'M9 6v12M15 6v12', prev: 'M7 6v12M18 6l-8 6 8 6z', next: 'M17 6v12M6 6l8 6-8 6z',
  order: 'M17 4l3 3-3 3M4 12V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 12v3a2 2 0 0 1-2 2H4',
  shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.700 0 2.800-1.200 3.700-2.700M13.300 9.700C14.200 8.200 15.300 7 17 7h3M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500',
  one: 'M17 4l3 3-3 3M4 12V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 12v3a2 2 0 0 1-2 2H4M11 10.500l1.500-1v5',
};
const muIcon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MU_ICON[k]}"/></svg>`;

const player = (() => {
  const audio = new Audio();
  const urls = new Map(); // 歌曲编号 → 下载中/下载好的地址
  let list = [], at = 0, mode = store.get('musicMode') || '', open = false, busy = false, error = false, seq = 0;
  let want = store.get('music') !== 'off'; // 访客自己按过暂停，下次就不自动放
  const box = document.createElement('div');
  box.className = 'mu';
  box.hidden = true;
  const mt = () => MU_T[S.lang] || MU_T.ja;

  function url(tk) {
    if (!urls.has(tk.id)) {
      const parts = Array.from({ length: tk.chunks }, (_, n) => fetch(`/api/music/${tk.id}/${n}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }));
      const p = Promise.all(parts).then((x) => fetch(`data:${tk.mime};base64,${x.join('')}`)).then((r) => r.blob()).then((b) => URL.createObjectURL(b));
      p.catch(() => urls.delete(tk.id));
      urls.set(tk.id, p);
      // 内存里最多留 3 首
      for (const [id, old] of urls) {
        if (urls.size <= 3) break;
        if (id !== list[at]?.id && id !== tk.id) { urls.delete(id); old.then((u) => URL.revokeObjectURL(u), () => {}); }
      }
    }
    return urls.get(tk.id);
  }

  // 浏览器不许网页自己出声时，等访客第一次点页面任何地方就开始
  const kick = (e) => { if (!document.querySelector('.intro') && !box.contains(e.target) && want && audio.paused && audio.src) tryPlay(); };
  const EVENTS = ['click', 'touchend', 'keydown'];
  const arm = () => EVENTS.forEach((n) => document.addEventListener(n, kick, true));
  const disarm = () => EVENTS.forEach((n) => document.removeEventListener(n, kick, true));
  // 开机动画放完才开始
  const tryPlay = () => Promise.resolve(window.introDone).then(() => (want ? audio.play().then(disarm, arm) : null));

  let upcoming = null;
  function pickNext(step = 1) {
    const n = list.length;
    if (mode === 'shuffle' && n > 1) return (at + 1 + Math.floor(Math.random() * (n - 1))) % n;
    return (at + step + n) % n;
  }
  async function load(i, play) {
    const mine = ++seq;
    at = i; busy = true; error = false; audio.pause(); draw();
    try {
      const u = await url(list[at]);
      if (mine !== seq) return;
      audio.src = u;
      busy = false; draw();
      if (play) await tryPlay();
      upcoming = pickNext();
      if (play && upcoming !== at) url(list[upcoming]).catch(() => {});
    } catch { if (mine === seq) { busy = false; error = true; draw(); } }
  }
  const skip = (step) => load(step === 1 && upcoming != null && upcoming < list.length ? upcoming : pickNext(step), true);
  function toggle() {
    if (audio.paused || busy) {
      want = true; store.set('music', 'on');
      if (audio.src && !busy) tryPlay(); else if (!busy) load(at, true);
    } else { want = false; store.set('music', 'off'); disarm(); audio.pause(); }
    draw();
  }

  const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
  function progress() {
    const bar = box.querySelector('.mu-seek');
    if (!bar) return;
    const p = audio.duration ? audio.currentTime / audio.duration : 0;
    bar.value = Math.round(p * 1000);
    bar.style.setProperty('--p', `${p * 100}%`);
    box.querySelector('.mu-time').textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  }
  function draw() {
    if (!list.length) return (box.hidden = true);
    box.hidden = false;
    const m = mt(), tk = list[at], on = !audio.paused;
    audio.loop = mode === 'one';
    box.classList.toggle('playing', on);
    box.classList.toggle('open', open);
    box.innerHTML = `${open ? `<div class="mu-card" role="dialog" aria-label="${m.music}">
        <div class="mu-title">${esc(tk.title)}</div>
        ${error ? `<p class="mu-text">${m.fail}</p>` : busy ? `<p class="mu-text">${m.loading}</p>` : ''}
        ${tk.intro ? `<p class="mu-text">${esc(tk.intro)}</p>` : ''}
        ${tk.reason ? `<p class="mu-why"><b>${m.why}</b>${esc(tk.reason)}</p>` : ''}
        <input class="mu-seek" type="range" min="0" max="1000" value="0" aria-label="${m.music}"><div class="mu-time"></div>
        <div class="mu-ctl">
          <button type="button" data-mu="mode" title="${m[mode]}" aria-label="${m[mode]}">${muIcon(mode)}</button>
          <button type="button" data-mu="prev" aria-label="${m.prev}">${muIcon('prev')}</button>
          <button type="button" data-mu="play" class="mu-play" aria-label="${on ? m.pause : m.play}">${muIcon(on ? 'pause' : 'play')}</button>
          <button type="button" data-mu="next" aria-label="${m.next}">${muIcon('next')}</button>
          <span class="mu-mode">${m[mode]}</span>
        </div>
        ${list.length > 1 ? `<ol class="mu-list">${list.map((x, i) => `<li><button type="button" data-song="${i}" class="${i === at ? 'on' : ''}">${esc(x.title)}</button></li>`).join('')}</ol>` : ''}
      </div>` : ''}<button type="button" class="mu-disc" data-mu="open" aria-expanded="${open}" aria-label="${m.music}: ${esc(tk.title)}"><i></i><i></i><i></i></button>`;
    progress();
  }

  box.addEventListener('click', (e) => {
    e.stopPropagation(); // 重画后按钮会换掉，别让“点外面关闭”误判
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.song) { want = true; store.set('music', 'on'); return load(Number(b.dataset.song), true); }
    const k = b.dataset.mu;
    if (k === 'open') open = !open;
    if (k === 'play') return toggle();
    if (k === 'prev' || k === 'next') { want = true; store.set('music', 'on'); return skip(k === 'next' ? 1 : -1); }
    if (k === 'mode') { mode = ['order', 'shuffle', 'one'][(['order', 'shuffle', 'one'].indexOf(mode) + 1) % 3]; store.set('musicMode', mode); upcoming = null; }
    draw();
  });
  box.addEventListener('input', (e) => { if (e.target.matches('.mu-seek') && audio.duration) { audio.currentTime = (e.target.value / 1000) * audio.duration; progress(); } });
  document.addEventListener('click', () => { if (open) { open = false; draw(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; draw(); } });
  audio.addEventListener('play', draw);
  audio.addEventListener('pause', draw);
  audio.addEventListener('timeupdate', progress);
  audio.addEventListener('loadedmetadata', progress);
  audio.addEventListener('ended', () => skip(1));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  async function reload() {
    let data;
    try { data = await api('/music'); } catch { return; }
    const current = list[at]?.id;
    list = data.tracks;
    mode = store.get('musicMode') || data.mode;
    upcoming = null;
    const i = list.findIndex((x) => x.id === current);
    if (i >= 0) { at = i; return draw(); }
    seq++; audio.pause(); audio.removeAttribute('src'); disarm(); busy = false; at = 0;
    if (!list.length) return draw();
    if (mode === 'shuffle') at = Math.floor(Math.random() * list.length);
    if (want) await load(at, true); else draw();
  }
  document.body.append(box);
  reload();
  return { reload };
})();

const MU_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };

async function mountMusic() {
  const box = $('#musicAdmin');
  let d;
  try { d = await api('/admin/music'); } catch (e) { box.textContent = e.message; return; }
  const modes = { order: '顺序播放（放完从头再来）', shuffle: '随机播放', one: '单曲循环' };
  box.innerHTML = `<p class="note">${tr('访客打开网站后，左下角出现音乐小浮窗并开始播放。多数浏览器和手机不允许网页自己出声，这时会在访客第一次点页面时开始。访客按过暂停的话，下次不会自动播放。')}<br>${tr('网站是公开的，请只上传你有权使用的音乐（市售歌曲需要授权）。')}</p>
    <form id="muset"><p><label class="inline"><input type="checkbox" name="on" ${d.on ? 'checked' : ''}>${tr('打开音乐功能')}</label></p>
      <label>${tr('默认播放方式（访客可以自己切换）')}</label><select name="mode">${Object.entries(modes).map(([k, n]) => `<option value="${k}" ${d.mode === k ? 'selected' : ''}>${tr(n)}</option>`).join('')}</select></form>
    <h3>${tr('添加音乐')}</h3>
    <form id="muadd"><label>${tr('音乐文件（mp3、m4a 等，每首 10MB 以内）')}</label><input type="file" name="file" accept="audio/*,.mp3,.m4a" required>
      <label>${tr('歌名')}</label><input name="title" maxlength="100" required>
      <label>${tr('简介（可空）')}</label><textarea name="intro" rows="2" maxlength="500"></textarea>
      <label>${tr('添加理由（可空）')}</label><textarea name="reason" rows="2" maxlength="500"></textarea>
      <p><button class="primary">${tr('上传')}</button></p></form>
    <h3>${tr('已添加的音乐')}</h3><p class="meta">${tr('已用 {a} / {b}', { a: mb(d.bytes), b: mb(d.max) })}</p>
    <div id="mulist">${d.tracks.map((x, i) => `<div class="ab-card" data-id="${x.id}"><div class="ab-head"><b>${esc(x.title)}</b><span>
        <button type="button" data-move="-1" ${i ? '' : 'disabled'}>${tr('↑ 上移')}</button><button type="button" data-move="1" ${i < d.tracks.length - 1 ? '' : 'disabled'}>${tr('↓ 下移')}</button><button type="button" class="danger" data-drop>${tr('删除')}</button></span></div>
      <label>${tr('歌名')}</label><input data-f="title" maxlength="100" value="${esc(x.title)}">
      <label>${tr('简介（可空）')}</label><textarea data-f="intro" rows="2" maxlength="500">${esc(x.intro)}</textarea>
      <label>${tr('添加理由（可空）')}</label><textarea data-f="reason" rows="2" maxlength="500">${esc(x.reason)}</textarea>
      <p><label class="inline"><input type="checkbox" data-f="hidden" ${x.hidden ? 'checked' : ''}>${tr('暂时不播放')}</label><button type="button" data-keep>${tr('保存')}</button></p></div>`).join('') || `<p class="empty">${tr('还没有音乐')}</p>`}</div>`;
  const refresh = async (msg) => { await mountMusic(); await player.reload(); toast(tr(msg)); };
  const set = $('#muset');
  set.addEventListener('change', guard(async () => { await api('/admin/music', 'PUT', { on: set.elements.on.checked, mode: set.elements.mode.value }); await player.reload(); toast(tr('已保存')); }));
  const add = $('#muadd');
  add.elements.file.addEventListener('change', () => { const f = add.elements.file.files[0]; if (f && !add.elements.title.value) add.elements.title.value = f.name.replace(/\.[^.]+$/, ''); });
  add.addEventListener('submit', (e) => {
    e.preventDefault();
    guard(async () => {
      const f = add.elements.file.files[0];
      const mime = MU_TYPES[f.name.split('.').pop().toLowerCase()];
      if (!mime) return toast(tr('只支持 mp3、m4a、aac、ogg、wav'));
      if (f.size > 10485760) return toast(tr('文件超过 10MB，请先压缩（128kbps 的 mp3 大约每分钟 1MB）'));
      const b = add.querySelector('button');
      b.disabled = true; b.textContent = tr('上传中…');
      let id;
      try {
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(f); });
        const chunks = Math.ceil(data.length / 700000);
        id = (await api('/admin/music', 'POST', { title: add.elements.title.value, intro: add.elements.intro.value, reason: add.elements.reason.value, mime, chunks })).id;
        for (let n = 0; n < chunks; n++) {
          b.textContent = `${tr('上传中…')} ${n + 1}/${chunks}`;
          await api(`/admin/music/${id}/chunk`, 'POST', { n, data: data.slice(n * 700000, (n + 1) * 700000) });
        }
        await refresh('已添加');
      } catch (err) {
        if (id) await api(`/admin/music/${id}`, 'DELETE').catch(() => {});
        b.disabled = false; b.textContent = tr('上传');
        throw err;
      }
    })();
  });
  $('#mulist').addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const card = b.closest('[data-id]');
    const id = card.dataset.id;
    if ('keep' in b.dataset) {
      const q = (k) => card.querySelector(`[data-f="${k}"]`);
      await api(`/admin/music/${id}`, 'PUT', { title: q('title').value, intro: q('intro').value, reason: q('reason').value, hidden: q('hidden').checked });
      await refresh('已保存');
    } else if ('drop' in b.dataset) {
      if (!confirm(tr('删除这首音乐？'))) return;
      await api(`/admin/music/${id}`, 'DELETE');
      await refresh('已删除');
    } else if (b.dataset.move) {
      const ids = d.tracks.map((x) => x.id);
      const i = ids.indexOf(Number(id)), j = i + Number(b.dataset.move);
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await api('/admin/music/order', 'PUT', { ids });
      await refresh('已保存');
    }
  }));
}
