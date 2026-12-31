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
    el.innerHTML = `<canvas aria-hidden="true"></canvas><img class="intro-logo" src="/logo.png" alt=""><div class="intro-shine"></div><div class="intro-btns"><button type="button" class="intro-sound" hidden>${words()[1]}</button><button type="button" class="intro-skip">${words()[0]}</button></div>`;
    document.body.append(el);
    document.documentElement.classList.add('intro-on');
    return el;
  }

  function play(el, cfg) {
    return new Promise((done) => {
      const cv = el.querySelector('canvas');
      const ctx = cv.getContext('2d');
      const soundBtn = el.querySelector('.intro-sound');
      // 拼合、完整停留、飞回页眉三段。完整的 logo 至少停 1.2 秒
      const LEAVE_MS = 750;
      const total = Math.max(2600, cfg.seconds * 1000);
      const holdMs = Math.min(2500, Math.max(1200, total * 0.32));
      const HIT = (total - holdMs - LEAVE_MS) / total, LEAVE = (total - LEAVE_MS) / total;
      const giveUp = () => { clearTimeout(timer); timer = setTimeout(finish, total * 2 + 4000); };
      // 按画出来的帧累计时间：卡顿时动画变慢，而不是直接跳过一段
      let home = null; // 页眉上的 logo，飞回去时先藏起来
      let elapsed = 0, last = 0, slow = 16, stride = 1, raf = 0, timer = 0, over = false, audio = null;
      const finish = () => {
        if (over) return;
        over = true;
        cancelAnimationFrame(raf); clearTimeout(timer);
        removeEventListener('keydown', onKey, true);
        if (home) home.style.visibility = '';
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
          elapsed = 0;
          giveUp();
        });
      }

      const img = el.querySelector('.intro-logo');
      const logo = new Image();
      logo.onerror = finish;
      logo.onload = async () => {
        // 等首页加载完再开始，免得两边抢性能
        if (document.readyState !== 'complete') await new Promise((ok) => { addEventListener('load', ok, { once: true }); setTimeout(ok, 2500); });
        await new Promise((ok) => setTimeout(ok, 120));
        if (over) return;
        const W = el.clientWidth, H = el.clientHeight;
        cv.width = W; cv.height = H; // 粒子按 1 倍分辨率画（清晰的 logo 是单独的图片），省一大半运算
        const lw = Math.round(Math.min(W * 0.88, 820));
        const lh = Math.round((lw * logo.naturalHeight) / logo.naturalWidth);
        const lx = (W - lw) / 2, ly = (H - lh) / 2;
        const shine = el.querySelector('.intro-shine');
        const btns = el.querySelector('.intro-btns');
        [img, shine].forEach((n) => Object.assign(n.style, { left: `${lx}px`, top: `${ly}px`, width: `${lw}px`, height: `${lh}px` }));
        // 结尾时 logo 飞到页眉的位置；页眉不在画面里（或正滚到别处）就原地放大淡出
        let dest = null;
        const findDest = () => {
          const n = document.querySelector('.brand img');
          const r = n?.getBoundingClientRect();
          if (r && r.width && r.top >= 0 && r.bottom <= H) { home = n; return r; }
          return null;
        };

        // 从 logo 上取点
        const off = document.createElement('canvas');
        off.width = lw; off.height = lh;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(logo, 0, 0, lw, lh);
        const px = octx.getImageData(0, 0, lw, lh).data;
        const solid = (x, y) => { const i = (y * lw + x) * 4; return px[i + 3] > 120 && px[i] + px[i + 1] + px[i + 2] < 690; };
        let area = 0;
        for (let y = 0; y < lh; y += 2) for (let x = 0; x < lw; x += 2) if (solid(x, y)) area += 4;
        const step = Math.max(2, Math.sqrt(area / (W < 700 ? 1300 : 2600)));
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
              delay: ((x / lw) * 0.35 + Math.random() * 0.2) * HIT, // 从左到右一波波到位
              spin: (2.2 + Math.random() * 1.6) * (Math.random() < 0.85 ? 1 : -1),
              boom: 0.5 + Math.random(),
              size: step * (0.8 + Math.random() * 0.45),
            });
          }
        }

        const clamp = (v) => Math.min(1, Math.max(0, v));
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
          const dt = last ? now - last : 16;
          last = now;
          elapsed += Math.min(dt, 80);
          slow = slow * 0.85 + Math.min(dt, 200) * 0.15;
          if (slow > 28) stride = 2; // 设备吃力就少画一半粒子
          const t = clamp(elapsed / total);
          const solidness = clamp((t - HIT) / (320 / total)); // 粒子化成清晰的 logo
          const out = clamp((t - LEAVE) / (1 - LEAVE));
          const fly = out < 0.5 ? 4 * out ** 3 : 1 - (-2 * out + 2) ** 3 / 2;
          if (out > 0 && dest === null) { dest = findDest() || false; if (dest) home.style.visibility = 'hidden'; }
          ctx.clearRect(0, 0, W, H);
          // 拼好那一瞬间的冲击波
          const wave = (t - HIT) / (800 / total);
          if (wave > 0 && wave < 1) {
            const grow = 1 - (1 - wave) ** 3;
            ctx.lineWidth = 10 * (1 - wave) + 0.5;
            [['#f26522', 1], ['#1f1f5c', 0.72]].forEach(([c, k]) => {
              ctx.strokeStyle = c; ctx.globalAlpha = (1 - wave) * 0.8;
              ctx.beginPath(); ctx.ellipse(W / 2, H / 2, far * k * grow, far * k * 0.55 * grow, -0.12, 0, Math.PI * 2); ctx.stroke();
            });
          }
          if (solidness < 1 || (out > 0 && out < 1)) {
            ctx.lineCap = 'butt';
            ctx.globalAlpha = out > 0 ? (1 - out) ** 2 * 0.7 : (1 - solidness) * clamp(t / 0.05); // 飞走时甩出一圈粒子
            const tail = 28 / total;
            for (const [color, list] of groups) {
              ctx.strokeStyle = color; ctx.lineWidth = list[0].size * (stride > 1 ? 1.4 : 1);
              ctx.beginPath();
              for (let i = 0; i < list.length; i += stride) {
                const p = list[i];
                const [x, y] = at(p, t), [ox, oy] = at(p, t - tail); // 拖尾
                const d = Math.hypot(x - ox, y - oy);
                const k = d < p.size ? p.size / (d || 1) : 1; // 停下来时保持一个小方点
                ctx.moveTo(d ? x - (x - ox) * k : x - p.size, y - (y - oy) * k); ctx.lineTo(x, y);
              }
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
          // 停留时：轻轻推近，一道光扫过
          const hold = clamp((t - HIT) / (LEAVE - HIT));
          const zoom = 1 + 0.035 * hold + (t > HIT ? 0.06 * Math.exp(-((t - HIT) * total) / 110) : 0);
          const sweep = clamp((hold - 0.3) / 0.5);
          shine.style.opacity = sweep > 0 && sweep < 1 && !out ? 1 : 0;
          shine.style.backgroundPosition = `${100 - sweep * 100}% 0`;
          shine.style.transform = `scale(${zoom})`;
          img.style.opacity = solidness;
          if (dest) {
            const x = lx - (lw * (zoom - 1)) / 2, y = ly - (lh * (zoom - 1)) / 2; // 当前看到的左上角
            const s = (lw * zoom + (dest.width - lw * zoom) * fly) / lw;
            img.style.transformOrigin = '0 0';
            img.style.transform = `translate(${x + (dest.left - x) * fly - lx}px, ${y + (dest.top - y) * fly - ly}px) scale(${s})`;
          } else {
            img.style.transform = `scale(${zoom + fly * 0.25})`;
            if (out) img.style.opacity = 1 - fly;
          }
          el.style.background = out ? `rgba(255,255,255,${1 - fly})` : '';
          btns.style.opacity = 1 - clamp(out * 3);
          if (t >= 1) return finish();
          raf = requestAnimationFrame(frame);
        };
        giveUp();
        raf = requestAnimationFrame(frame);
      };
      logo.src = '/logo.png';
      timer = setTimeout(finish, 8000); // logo 一直下载不下来就放弃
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
