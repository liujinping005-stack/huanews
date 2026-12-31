// 开机动画：logo 由粒子拼成。放在页面最前面加载，所以不依赖其他脚本
(() => {
  const get = (s, k) => { try { return window[s].getItem(k); } catch { return null; } };
  const put = (s, k, v) => { try { window[s].setItem(k, v); } catch { /* 忽略 */ } };
  const T = { ja: ['スキップ', '音を出す'], 'zh-Hant': ['跳過', '開啟聲音'], 'zh-Hans': ['跳过', '开启声音'], en: ['Skip', 'Sound on'] };
  const words = () => {
    const n = navigator.language || '';
    return T[get('localStorage', 'lang')] || (n.startsWith('ja') ? T.ja : /zh-(TW|HK|Hant)/i.test(n) ? T['zh-Hant'] : n.startsWith('zh') ? T['zh-Hans'] : T.en);
  };
  const today = () => new Date().toDateString();
  const seen = (every) => (every === 'session' ? get('sessionStorage', 'intro') === '1' : every === 'day' ? get('localStorage', 'intro') === today() : false);

  const audioUrl = async (tk) => {
    const parts = await Promise.all(Array.from({ length: tk.chunks }, (_, n) => fetch(`/api/music/${tk.id}/${n}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })));
    return URL.createObjectURL(await (await fetch(`data:${tk.mime};base64,${parts.join('')}`)).blob());
  };

  function cover() {
    const el = document.createElement('div');
    el.className = 'intro';
    el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="intro-btns"><button type="button" class="intro-sound" hidden>${words()[1]}</button><button type="button" class="intro-skip">${words()[0]}</button></div>`;
    document.body.append(el);
    document.documentElement.classList.add('intro-on');
    return el;
  }

  function play(el, cfg) {
    return new Promise((done) => {
      const cv = el.querySelector('canvas');
      const ctx = cv.getContext('2d');
      const soundBtn = el.querySelector('.intro-sound');
      const total = cfg.seconds * 1000;
      let t0 = 0, raf = 0, timer = 0, over = false, audio = null;
      const finish = () => {
        if (over) return;
        over = true;
        cancelAnimationFrame(raf); clearTimeout(timer);
        removeEventListener('keydown', onKey, true);
        document.documentElement.classList.remove('intro-on');
        el.classList.add('out');
        if (audio) {
          const fade = setInterval(() => { audio.volume = Math.max(0, audio.volume - 0.1); if (!audio.volume) { clearInterval(fade); audio.pause(); } }, 50);
        }
        setTimeout(() => { el.remove(); done(); }, 450);
      };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(); } };
      addEventListener('keydown', onKey, true);
      el.querySelector('.intro-skip').addEventListener('click', finish);
      el.finish = finish;

      // 浏览器不许网页自己出声：放不出来时给一个按钮，按了从头带声音再放一遍
      if (cfg.track) {
        audioUrl(cfg.track).then((u) => {
          if (over) return;
          audio = new Audio(u);
          audio.play().catch(() => { soundBtn.hidden = false; });
        }).catch(() => {});
        soundBtn.addEventListener('click', () => {
          soundBtn.hidden = true;
          audio.currentTime = 0; audio.play().catch(() => {});
          t0 = performance.now();
          clearTimeout(timer); timer = setTimeout(finish, total + 1500);
        });
      }

      const logo = new Image();
      logo.onerror = finish;
      logo.onload = () => {
        if (over) return;
        const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
        cv.width = W * dpr; cv.height = H * dpr;
        const lw = Math.round(Math.min(W * 0.88, 820));
        const lh = Math.round((lw * logo.naturalHeight) / logo.naturalWidth);
        const lx = (W - lw) / 2, ly = (H - lh) / 2;

        // 从 logo 上取点
        const off = document.createElement('canvas');
        off.width = lw; off.height = lh;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(logo, 0, 0, lw, lh);
        const px = octx.getImageData(0, 0, lw, lh).data;
        const solid = (x, y) => { const i = (y * lw + x) * 4; return px[i + 3] > 120 && px[i] + px[i + 1] + px[i + 2] < 690; };
        let area = 0;
        for (let y = 0; y < lh; y += 2) for (let x = 0; x < lw; x += 2) if (solid(x, y)) area += 4;
        const step = Math.max(2, Math.sqrt(area / (W < 700 ? 2600 : 5500)));
        const groups = new Map(); // 按颜色分组，一次画完一组
        const far = Math.hypot(W, H) / 2;
        for (let gy = 0; gy < lh; gy += step) {
          for (let gx = 0; gx < lw; gx += step) {
            const x = Math.min(lw - 1, Math.round(gx)), y = Math.min(lh - 1, Math.round(gy));
            if (!solid(x, y)) continue;
            const i = (y * lw + x) * 4;
            const color = `rgb(${px[i] & 224},${px[i + 1] & 224},${px[i + 2] & 224})`;
            if (!groups.has(color)) groups.set(color, []);
            const a = Math.random() * Math.PI * 2;
            const r = far * (0.55 + Math.random() * 0.75);
            const tx = lx + x, ty = ly + y;
            groups.get(color).push({
              tx, ty,
              dx: W / 2 + Math.cos(a) * r - tx, dy: H / 2 + Math.sin(a) * r - ty,
              delay: (x / lw) * 0.2 + Math.random() * 0.14, // 从左到右一波波到位
              spin: (2.2 + Math.random() * 1.6) * (Math.random() < 0.85 ? 1 : -1),
              boom: 0.5 + Math.random(),
              size: step * (0.75 + Math.random() * 0.45),
            });
          }
        }

        const clamp = (v) => Math.min(1, Math.max(0, v));
        const HIT = 0.66, LEAVE = 0.87; // 拼好的时刻、炸开的时刻
        // 任意时刻 t（0~1）粒子在哪里
        const at = (p, t) => {
          if (t > LEAVE) {
            const k = ((t - LEAVE) / (1 - LEAVE)) ** 2 * p.boom;
            return [p.tx + (p.tx - W / 2) * k * 3 - (p.ty - H / 2) * k, p.ty + (p.ty - H / 2) * k * 5 + (p.tx - W / 2) * k * 0.4];
          }
          const u = clamp((t - p.delay) / (HIT - p.delay));
          const left = (1 - u) ** 3; // 还剩多少路
          const a = p.spin * left, c = Math.cos(a), s = Math.sin(a);
          return [p.tx + (p.dx * c - p.dy * s) * left, p.ty + (p.dx * s + p.dy * c) * left];
        };
        const frame = (now) => {
          const t = clamp((now - t0) / total);
          const punch = t > HIT ? 1 + 0.06 * Math.exp(-(t - HIT) * 45) : 1;
          const solidness = t < LEAVE ? clamp((t - HIT) / 0.07) : clamp(1 - (t - LEAVE) / 0.05);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);
          ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
          // 拼好那一瞬间的冲击波
          const wave = (t - HIT) / 0.2;
          if (wave > 0 && wave < 1) {
            ctx.lineWidth = 10 * (1 - wave) + 0.5;
            [['#f26522', 1], ['#1f1f5c', 0.72]].forEach(([c, k]) => {
              ctx.strokeStyle = c; ctx.globalAlpha = (1 - wave) * 0.8;
              ctx.beginPath(); ctx.ellipse(W / 2, H / 2, far * k * (1 - (1 - wave) ** 3), far * k * 0.55 * (1 - (1 - wave) ** 3), -0.12, 0, Math.PI * 2); ctx.stroke();
            });
          }
          if (solidness < 1) {
            ctx.lineCap = 'round';
            ctx.globalAlpha = (1 - solidness * 0.92) * clamp(t / 0.06) * (t > LEAVE ? clamp((1 - t) / 0.08) : 1);
            for (const [color, list] of groups) {
              ctx.strokeStyle = color; ctx.lineWidth = list[0].size;
              ctx.beginPath();
              for (const p of list) {
                const [x, y] = at(p, t), [ox, oy] = at(p, t - 0.012); // 拖尾
                ctx.moveTo(ox, oy); ctx.lineTo(x + 0.1, y);
              }
              ctx.stroke();
            }
          }
          if (solidness > 0) { ctx.globalAlpha = solidness; ctx.drawImage(logo, lx, ly, lw, lh); }
          ctx.globalAlpha = 1;
          if (t >= 1) return finish();
          raf = requestAnimationFrame(frame);
        };
        t0 = performance.now();
        timer = setTimeout(finish, total + 1500); // 页面在后台时不会画帧，也要能结束
        raf = requestAnimationFrame(frame);
      };
      logo.src = '/logo.png';
      timer = setTimeout(finish, 6000); // logo 一直下载不下来就放弃
      logo.addEventListener('load', () => { if (!over) { clearTimeout(timer); timer = setTimeout(finish, total + 1500); } });
    });
  }

  async function start() {
    if (/^#\/(admin|edit)/.test(location.hash) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cached = null;
    try { cached = JSON.parse(get('localStorage', 'introCfg')); } catch { /* 忽略 */ }
    if (cached && (!cached.on || seen(cached.every))) { refresh(); return; }
    const el = cover(); // 先盖住页面，免得先闪出首页
    let skipped = false;
    el.querySelector('.intro-skip').addEventListener('click', () => { skipped = true; el.remove(); document.documentElement.classList.remove('intro-on'); });
    const cfg = await Promise.race([refresh(), new Promise((ok) => setTimeout(() => ok(cached), 2500))]);
    if (skipped) return;
    if (!cfg?.on || seen(cfg.every)) { el.remove(); document.documentElement.classList.remove('intro-on'); return; }
    put('sessionStorage', 'intro', '1');
    put('localStorage', 'intro', today());
    await play(el, cfg);
  }
  async function refresh() {
    try {
      const r = await fetch('/api/intro');
      if (!r.ok) return null;
      const cfg = await r.json();
      put('localStorage', 'introCfg', JSON.stringify(cfg));
      return cfg;
    } catch { return null; }
  }

  // 背景音乐播放器等开机动画结束后再响
  window.introDone = start().catch(() => { document.querySelector('.intro')?.remove(); document.documentElement.classList.remove('intro-on'); });
  window.introPreview = (cfg) => { const p = play(cover(), cfg); window.introDone = p; return p; };
})();

// ---------- 后台设置 ----------
async function mountIntro() {
  const box = $('#introAdmin');
  if (!box) return;
  let cfg, music;
  try { [cfg, music] = await Promise.all([api('/intro'), api('/admin/music')]); } catch (e) { box.textContent = e.message; return; }
  const opt = (v, label, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  box.innerHTML = `<p class="note">${tr('访客打开网站时，logo 由粒子拼接出来。访客可以按“跳过”。')}</p>
    <form>
      <p><label class="inline"><input type="checkbox" name="on" ${cfg.on ? 'checked' : ''}>${tr('开启开机动画')}</label></p>
      <label>${tr('时长（秒，2 到 15）')}</label><input type="number" name="seconds" min="2" max="15" step="0.5" value="${cfg.seconds}" required>
      <label>${tr('多久播放一次')}</label><select name="every">${opt('always', tr('每次打开或刷新都播'), cfg.every)}${opt('session', tr('每个标签页第一次打开时播'), cfg.every)}${opt('day', tr('每位访客每天一次'), cfg.every)}</select>
      <label>${tr('背景音乐')}</label><select name="track">${opt(0, tr('不要音乐'), cfg.track?.id || 0)}${music.tracks.map((x) => opt(x.id, esc(x.title), cfg.track?.id || 0)).join('')}</select>
      <label>${tr('或上传一段新的（MP3 等，4MB 以内，建议和动画一样短）')}</label><input type="file" name="file" accept="audio/*">
      <p class="meta">${tr('浏览器一般不允许网页自己出声。放不出声音时，画面上会有“开启声音”按钮，访客按了从头带声音播放。')}</p>
      <p><button class="primary">${tr('保存')}</button> <button type="button" data-preview>${tr('预览')}</button></p>
    </form>`;
  const f = box.querySelector('form');
  const values = () => ({ on: f.elements.on.checked, seconds: Number(f.elements.seconds.value), every: f.elements.every.value, track: Number(f.elements.track.value) });
  f.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const data = values();
    const b = f.querySelector('button');
    const file = f.elements.file.files[0];
    b.disabled = true;
    try {
      if (file) {
        const mime = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' }[file.name.split('.').pop().toLowerCase()];
        if (!mime || file.size > 4 * 1048576) return toast(tr('请选 4MB 以内的 MP3、M4A、AAC、OGG 或 WAV'));
        b.textContent = tr('上传中…');
        const text = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(file); });
        const title = `${tr('开机音乐')} ${file.name.replace(/\.[^.]+$/, '')}`.slice(0, 100);
        const chunks = Math.ceil(text.length / 700000);
        const { id } = await api('/admin/music', 'POST', { title, mime, chunks });
        for (let n = 0; n < chunks; n++) await api(`/admin/music/${id}/chunk`, 'POST', { n, data: text.slice(n * 700000, (n + 1) * 700000) });
        await api(`/admin/music/${id}`, 'PUT', { title, hidden: true }); // 不出现在访客的音乐播放器里
        data.track = id;
      }
      await api('/admin/intro', 'PUT', data);
      try { localStorage.removeItem('introCfg'); } catch { /* 忽略 */ }
      toast(tr('已保存'));
      await mountIntro();
    } finally { b.disabled = false; b.textContent = tr('保存'); }
  }));
  box.querySelector('[data-preview]').addEventListener('click', guard(async () => {
    const v = values();
    const track = v.track === cfg.track?.id ? cfg.track : music.tracks.find((x) => x.id === v.track);
    await window.introPreview({ ...v, seconds: Math.min(15, Math.max(2, v.seconds || 5)), track: track || null });
  }));
}
