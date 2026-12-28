// 界面增强层：滚动浮现、导航与分组滑块、时钟表盘、轮播指示点等。
// 只观察页面上已经画好的内容并加效果，不请求接口、不改数据、不改原有函数。
(function () {
  const root = document.documentElement;
  const one = (s, el = document) => el.querySelector(s);
  const all = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const watch = (el, fn, opts = { childList: true }) => { new MutationObserver(fn).observe(el, opts); };
  const make = (tag, cls, attrs = {}) => {
    const el = document.createElement(tag);
    el.className = cls;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  const main = one('#main');
  const nav = one('nav');
  const menu = one('#nav');
  const masthead = one('.masthead');
  const hero = one('#hero');
  const market = one('#market');
  const tabs = one('#tabs');
  const clocksEl = one('#clocks');

  /* ---------- 线条图标，替换界面里的表情符号 ---------- */
  const PATHS = {
    '🔖': 'M6.5 3.5h11v17L12 16.6l-5.5 3.9z',
    '💬': 'M4 5h16v11.5H10L5 20v-3.5H4z',
    '👍': 'M4 10.5h3.5V20H4zM7.5 10.5 11.2 4c1.5 0 2.4 1 2.2 2.5L13 9.5h5.2a2 2 0 0 1 2 2.4l-1.3 6.4a2 2 0 0 1-2 1.7H7.5',
    '✏': 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM14 7l3 3',
    '⏸': 'M9 6v12M15 6v12',
    '▶': 'M8 5.5 18.5 12 8 18.5z',
    '📌': 'M9 4h6l-.8 6 3.3 3.5h-11L9.800 10zM12 13.500V20',
    up: 'M12 19V5.500M6 11l6-6 6 6',
  };
  const icon = (k) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'ui-ico');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `<path d="${PATHS[k]}"/>`;
    return s;
  };
  // 把 el 直接包含的文字里的指定符号换成图标（没有对应图标的就去掉）
  function swap(el, pattern, keep = Object.keys(PATHS)) {
    for (const node of [...el.childNodes]) {
      if (node.nodeType !== 3) continue;
      const m = pattern.exec(node.nodeValue);
      if (!m) continue;
      const rest = node.splitText(m.index);
      rest.nodeValue = rest.nodeValue.slice(m[0].length);
      const key = m[0].replace(/[\uFE0F\s]/g, '');
      if (keep.includes(key)) el.insertBefore(icon(key), rest);
      swap(el, pattern, keep);
      return;
    }
  }
  const UI_MARKS = /(?:🔖|👍|✏|⏸|▶)\uFE0F?\s?/u;
  const ADMIN_MARKS = /(?:🎵|🤖|📊|📮|🗂|🖼|📢|📅|👤|📰|💬|🔗|⚙|✏|✂|✉|⏳|✅|❌|📌)\uFE0F?\s?/u;
  function cleanMarks() {
    one('#account a[href="#/saved"] button')?.setAttribute('aria-label', t('bookmarks'));
    all('#account button, #tabs [data-auto], .actions [data-like], .actions [data-save], a[href^="#/edit/"] > button').forEach((el) => swap(el, UI_MARKS));
    all('#main .meta').forEach((el) => swap(el, /💬\uFE0F?\s?/u));
    all('.admin aside a, .admin h2, .admin button, .admin .cv-file, .admin .panel > p, .admin .ab-head .meta, .admin td, .ed-bar button, .cv-file').forEach((el) => swap(el, ADMIN_MARKS, ['📌'])); // 后台只留“置顶”图标，其余直接去掉
    const done = one('.submit.done h1');
    if (done && /✅/.test(done.textContent)) {
      swap(done, /✅\uFE0F?\s?/u);
      done.insertAdjacentHTML('beforebegin', '<svg class="ui-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="m15 27 8 8 15-17"/></svg>');
    }
  }

  /* ---------- 世界时钟表盘 ---------- */
  function faces() {
    all('span', clocksEl).forEach((s) => {
      if (one('.ui-face', s)) return;
      const m = /(\d\d):(\d\d)/.exec(one('b', s)?.textContent || '');
      if (!m) return;
      const h = Number(m[1]), min = Number(m[2]);
      s.insertAdjacentHTML('afterbegin', `<svg class="ui-face" viewBox="0 0 32 32" aria-hidden="true"><circle class="dial" cx="16" cy="16" r="15"/>
        <line class="hand" x1="16" y1="16" x2="16" y2="9" stroke-width="2.2" transform="rotate(${(h % 12) * 30 + min / 2} 16 16)"/>
        <line class="hand" x1="16" y1="16" x2="16" y2="5" stroke-width="1.4" transform="rotate(${min * 6} 16 16)"/>
        <circle class="pin" cx="16" cy="16" r="1.8"/></svg>`);
    });
  }
  watch(clocksEl, faces);

  /* ---------- 导航下划线与吸顶小标志 ---------- */
  const mini = make('a', 'ui-mini', { href: '#/', 'aria-label': '華洋通信社 HUA WORLD PRESS' });
  nav.append(mini);
  let inkAt = { x: 0, w: 0 };
  function drawInk() {
    const on = one('a.on', menu);
    let ink = one('.ui-ink', menu);
    if (!ink) {
      ink = make('i', 'ui-ink', { 'aria-hidden': 'true' });
      ink.style.cssText = `transform:translateX(${inkAt.x}px);width:${inkAt.w}px`;
      menu.append(ink);
      ink.getBoundingClientRect(); // 先按旧位置排一次，才能滑过去
    }
    if (!on) { ink.style.opacity = '0'; return; }
    inkAt = { x: on.offsetLeft, w: on.offsetWidth };
    ink.style.cssText = `transform:translateX(${inkAt.x}px);width:${inkAt.w}px`;
  }
  function centerNav() {
    const on = one('a.on', menu);
    if (on && menu.scrollWidth > menu.clientWidth) menu.scrollTo({ left: on.offsetLeft - (menu.clientWidth - on.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
  }
  let navScroll = 0;
  menu.addEventListener('scroll', () => { navScroll = menu.scrollLeft; }, { passive: true });
  watch(menu, (list) => {
    if (list.every((r) => [...r.addedNodes].every((n) => n.classList?.contains('ui-ink')))) return;
    menu.scrollLeft = navScroll;
    drawInk();
    centerNav();
  });
  menu.addEventListener('transitionend', (e) => { if (e.propertyName === 'padding-left') drawInk(); });

  /* ---------- 行情分组的滑块 ---------- */
  const tabsBox = tabs.parentElement;
  const thumb = make('i', 'ui-thumb', { 'aria-hidden': 'true' });
  tabsBox.style.position = 'relative';
  tabsBox.prepend(thumb);
  function drawThumb() {
    const on = one('button[data-tab].on', tabs);
    if (!on || !on.offsetWidth) return;
    const a = on.getBoundingClientRect(), b = tabsBox.getBoundingClientRect();
    thumb.style.cssText = `width:${a.width}px;height:${a.height}px;transform:translate(${a.left - b.left}px,${a.top - b.top}px)`;
    tabsBox.classList.add('ui-has-thumb');
  }
  watch(tabs, () => { cleanMarks(); drawThumb(); });
  watch(market, drawThumb, { attributes: true, attributeFilter: ['hidden'] });
  watch(one('#account'), cleanMarks);

  /* ---------- 轮播指示点 ---------- */
  const dots = make('div', 'ui-dots');
  dots.hidden = true;
  hero.after(dots);
  let shown = -1;
  function syncDots() {
    const slides = all('.slide', hero);
    const n = slides.length;
    dots.hidden = hero.hidden || n < 2;
    if (!n) return;
    if (dots.children.length !== n) {
      dots.innerHTML = slides.map((_, i) => `<button type="button" aria-label="${i + 1} / ${n}"></button>`).join('');
      shown = -1;
    }
    dots.style.setProperty('--sec', `${slider.data.seconds}s`);
    if (shown === slider.at) return;
    shown = slider.at;
    slides.forEach((s, i) => s.classList.toggle('ui-active', i === shown));
    [...dots.children].forEach((d, i) => d.setAttribute('aria-current', String(i === shown)));
  }
  watch(hero, syncDots, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden'] });
  dots.addEventListener('click', (e) => {
    const i = [...dots.children].indexOf(e.target.closest('button'));
    if (i >= 0) { showSlide(i); playSlides(); }
  });
  hero.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') dots.classList.add('paused'); });
  hero.addEventListener('pointerleave', () => dots.classList.remove('paused'));

  /* ---------- 滚动浮现 ---------- */
  const TARGETS = [
    '.lead > a > *', '.lead .side article', '.weekly-home > h2', '.weekly-home li',
    '.cols > .sec > .item', '.cols > .sec > .empty', '.article > .sec > h2', '.article .item',
    'article.article > *', '.weekly > h1', '.weekly > .note', '.weekly > .sec > h2',
    '.submit > *', '.heatpage > *', '.about > *', '.cv-wrap', 'main > .empty', 'main > .panel',
  ].join(',');
  const canReveal = !still && 'IntersectionObserver' in window;
  const reveal = (el) => {
    el.classList.add('ui-in');
    const delay = parseFloat(el.style.getPropertyValue('--d')) || 0;
    // 动画结束后撤掉类名，避免影响悬停效果
    setTimeout(() => { el.classList.remove('ui-rv', 'ui-rv-img', 'ui-in'); el.style.removeProperty('--d'); }, 1500 + delay);
  };
  const seen = canReveal && new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting || e.boundingClientRect.bottom < 0)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
      .forEach((e, i) => {
        seen.unobserve(e.target);
        e.target.style.setProperty('--d', `${Math.min(i, 7) * 80}ms`);
        reveal(e.target);
      });
  }, { rootMargin: '0px 0px -5% 0px' });

  const marked = new WeakSet();
  let lastKey = null;
  const viewKey = () => `${location.hash || '#/'}|${root.lang}`;
  const isAdminRoute = () => /^#\/(admin|edit)/.test(location.hash);
  watch(main, (list) => {
    cleanMarks();
    const redraw = list.some((r) => r.target === main);
    if (redraw) root.classList.remove('ui-loading');
    const key = viewKey();
    // 同一页面内的重画（点赞、发评论、后台保存等）不重新播放动画
    const play = seen && !isAdminRoute() && !(redraw && key === lastKey);
    if (redraw && main.firstElementChild) lastKey = key;
    for (const el of all(TARGETS, main)) {
      if (marked.has(el)) continue;
      marked.add(el);
      if (!play) continue;
      el.classList.add(el.matches('img.hero, img.photo') ? 'ui-rv-img' : 'ui-rv');
      seen.observe(el);
    }
    if (likedNow) {
      const b = one('[data-like]', main);
      if (b && redraw) { b.classList.add('ui-pop'); likedNow = false; }
    }
    onScroll();
  }, { childList: true, subtree: true });

  let likedNow = false;
  main.addEventListener('click', (e) => { if (e.target.closest('[data-like]')) likedNow = true; }, true);

  /* ---------- 跟随滚动位置的效果 ---------- */
  const bar = make('div', 'ui-bar', { 'aria-hidden': 'true' });
  const topBtn = make('button', 'ui-top', { type: 'button' });
  topBtn.append(icon('up'));
  document.body.append(bar, topBtn);
  topBtn.addEventListener('click', () => scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }));
  const TOP_LABEL = { ja: 'ページの先頭へ', 'zh-Hant': '回到頂端', 'zh-Hans': '回到顶部', en: 'Back to top' };

  let frame = 0;
  function update() {
    frame = 0;
    const y = scrollY;
    const navTop = masthead.offsetTop + masthead.offsetHeight;
    const stuck = y >= navTop - 1;
    if (root.classList.contains('ui-stuck') !== stuck) { root.classList.toggle('ui-stuck', stuck); setTimeout(drawInk, 520); }
    topBtn.classList.toggle('show', y > innerHeight);
    topBtn.setAttribute('aria-label', TOP_LABEL[root.lang] || TOP_LABEL.ja);
    if (!still) {
      // 轮播往上离开时略微缩小退后
      if (!hero.hidden && hero.offsetHeight) hero.style.setProperty('--p', clamp((y + 48 - hero.offsetTop) / hero.offsetHeight).toFixed(3));
      // 行情区块从圆角卡片展开到通栏
      if (!market.hidden) {
        const p = clamp(y / Math.max(160, market.offsetTop - 48));
        const edge = innerWidth <= 760 ? 8 : 16;
        market.style.setProperty('--inx', `${((1 - p) * edge).toFixed(1)}px`);
        market.style.setProperty('--rad', `${((1 - p) * 26).toFixed(1)}px`);
      }
    }
    if (!root.classList.contains('ui-loading')) {
      const art = one('article.article .body', main);
      const p = art ? clamp((y - navTop) / Math.max(1, art.getBoundingClientRect().bottom + y - innerHeight * 0.7 - navTop)) : 0;
      bar.style.transform = `scaleX(${p.toFixed(4)})`;
    }
  }
  function onScroll() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { onScroll(); drawInk(); drawThumb(); });
  new ResizeObserver(onScroll).observe(document.body);

  /* ---------- 翻页 ---------- */
  let loadTimer = 0;
  function route() {
    root.classList.toggle('ui-admin', isAdminRoute());
  }
  addEventListener('hashchange', () => {
    route();
    bar.style.transform = '';
    root.classList.add('ui-loading');
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => root.classList.remove('ui-loading'), 8000);
  });
  route();

  /* ---------- 快捷键：按 / 直接搜索 ---------- */
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    one('#search input').focus({ preventScroll: true });
  });
  one('#search input').setAttribute('enterkeyhint', 'search');
  document.fonts?.ready.then(() => { drawInk(); drawThumb(); });
  onScroll();
})();
