import { json, fail, now, randomHex, clean, safeUrl, getSetting, setSetting } from './util.js';
import { LANGS, CATEGORIES, translate, writeArticle } from './ai.js';
import { DEFAULT_SOURCES, DEFAULT_OPTIONS, runJob, insertArticle, fetchFeed } from './ingest.js';
import { DEFAULT_SYMBOLS } from './market.js';

function articleInput(b) {
  const i18n = {};
  for (const l of LANGS) {
    const title = clean(b.i18n?.[l]?.title, 200);
    const body = clean(b.i18n?.[l]?.body, 20000);
    if (title) i18n[l] = { title, body };
  }
  if (!Object.keys(i18n).length) fail(400, 'bad_input');
  return {
    i18n,
    category: CATEGORIES.includes(b.category) ? b.category : 'other',
    status: ['draft', 'hidden'].includes(b.status) ? b.status : 'published',
    source_name: clean(b.source_name, 100),
    url: safeUrl(clean(b.source_url, 500)),
    keep: !!b.keep,
    pinned: !!b.pinned,
  };
}

// 只有管理员手动上传的照片；AI 抓取不会添加
async function savePhotos(env, articleId, photos) {
  if (!Array.isArray(photos)) return;
  const ids = photos.filter((p) => /^[a-f0-9]{32}$/.test(p)).slice(0, 6);
  await env.DB.batch([
    env.DB.prepare('UPDATE photos SET article_id=NULL WHERE article_id=?').bind(articleId),
    ...ids.map((p, i) => env.DB.prepare('UPDATE photos SET article_id=?, pos=? WHERE id=?').bind(articleId, i, p)),
    env.DB.prepare('DELETE FROM photos WHERE article_id IS NULL AND created_at<?').bind(now() - 864e5),
  ]);
}

export async function adminRoutes(req, env, path, body, url) {
  const m = req.method;
  const id = Number(path.split('/')[4]) || 0;

  if (path === '/api/admin/status') {
    return json({
      config: {
        x: !!env.X_BEARER_TOKEN, ai: env.ANTHROPIC_API_KEY ? 'Claude API' : env.AI ? 'Workers AI' : null,
      },
      lastRun: await getSetting(env, 'last_run', null),
      sources: await getSetting(env, 'sources', DEFAULT_SOURCES),
      symbols: await getSetting(env, 'symbols', DEFAULT_SYMBOLS),
      counts: await env.DB.prepare("SELECT (SELECT COUNT(*) FROM articles WHERE status='published') published, (SELECT COUNT(*) FROM articles WHERE status='draft') drafts, (SELECT COUNT(*) FROM remarks) comments").first(),
      options: { ...DEFAULT_OPTIONS, ...(await getSetting(env, 'options', {})) },
    });
  }
  if (path === '/api/admin/settings' && m === 'PUT') {
    if (Array.isArray(body.sources)) {
      await setSetting(env, 'sources', body.sources.slice(0, 30)
        .map((s) => ({ category: CATEGORIES.includes(s.category) ? s.category : 'other', name: clean(s.name, 60), url: safeUrl(clean(s.url, 500)) }))
        .filter((s) => s.url));
    }
    if (body.symbols) {
      const out = {};
      for (const k of ['us', 'jp', 'tw', 'cn']) out[k] = (body.symbols[k] || []).slice(0, 12).map(([s, n]) => [clean(s, 20), clean(n, 30)]).filter(([s]) => s);
      await setSetting(env, 'symbols', out);
    }
    if (body.options) {
      const o = body.options;
      await setSetting(env, 'options', {
        dailyCap: Math.min(300, Math.max(0, Number(o.dailyCap) || 0)),
        perRun: Math.min(6, Math.max(1, Number(o.perRun) || 1)),
        autoPublish: !!o.autoPublish, rssEnabled: !!o.rssEnabled, xEnabled: !!o.xEnabled,
      });
    }
    return json({ ok: true });
  }
  if (path === '/api/admin/test-source' && m === 'POST') {
    try {
      const items = await fetchFeed(safeUrl(body.url) || fail(400, 'bad_input'));
      return json({ count: items.length, first: items[0]?.title || '' });
    } catch (e) { return json({ count: 0, first: e.message }); }
  }
  if (path === '/api/admin/photos' && m === 'POST') {
    const p = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ''));
    if (!p || p[2].length > 700000) fail(400, 'bad_input');
    const pid = randomHex(16);
    await env.DB.prepare('INSERT INTO photos(id,mime,data,created_at) VALUES(?,?,?,?)').bind(pid, p[1], p[2], now()).run();
    return json({ id: pid });
  }
  if (path === '/api/admin/run' && m === 'POST') return json(await runJob(env, 2));

  if (path === '/api/admin/translate' && m === 'POST') {
    const from = LANGS.includes(body.from) ? body.from : 'ja';
    const title = clean(body.title, 200);
    if (!title) fail(400, 'bad_input');
    try { return json({ i18n: await translate(env, from, title, clean(body.body, 8000) || title) }); }
    catch (e) { console.log(e.message); fail(502, 'ai_failed'); }
  }
  // 手动导入：粘贴 X 帖子链接或任意文字
  if (path === '/api/admin/import' && m === 'POST') {
    let text = clean(body.text, 4000);
    let link = safeUrl(clean(body.url, 500));
    let source = clean(body.source_name, 100);
    if (link && /^https:\/\/(x|twitter)\.com\/\w+\/status\/\d+/.test(link)) {
      const res = await fetch(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(link)}`);
      if (res.ok) {
        const o = await res.json();
        const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(o.html || '');
        if (!text && p) text = p[1].replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
        source = source || `X ${o.author_name || ''}`.trim();
      }
    }
    if (!text) fail(400, 'no_text');
    let art;
    try { art = await writeArticle(env, { title: '', body: text, source_name: source || link, category: CATEGORIES.includes(body.category) ? body.category : '' }); }
    catch (e) { console.log(e.message); fail(502, 'ai_failed'); }
    const row = await insertArticle(env, { ...art, origin: 'x', source_name: source, url: link, status: 'draft' });
    return json({ id: row.id });
  }

  if (path === '/api/admin/articles' && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id,category,origin,i18n,status,keep,pinned,created_at FROM articles ORDER BY created_at DESC LIMIT 60 OFFSET ?')
      .bind(Math.max(0, Number(url.searchParams.get('offset')) || 0)).all();
    return json(results.map((r) => ({ ...r, i18n: JSON.parse(r.i18n) })));
  }
  if (path === '/api/admin/articles' && m === 'POST') {
    const a = articleInput(body);
    const row = await insertArticle(env, { ...a, origin: 'admin' });
    await savePhotos(env, row.id, body.photos);
    return json({ id: row.id });
  }
  if (path.startsWith('/api/admin/articles/') && id) {
    if (m === 'GET') {
      const r = await env.DB.prepare('SELECT * FROM articles WHERE id=?').bind(id).first();
      if (!r) fail(404, 'not_found');
      const { results } = await env.DB.prepare('SELECT id FROM photos WHERE article_id=? ORDER BY pos').bind(id).all();
      return json({ ...r, i18n: JSON.parse(r.i18n), photos: results.map((p) => p.id) });
    }
    if (m === 'PUT') {
      const a = articleInput(body);
      await env.DB.prepare('UPDATE articles SET category=?,i18n=?,source_name=?,source_url=?,status=?,keep=?,pinned=? WHERE id=?')
        .bind(a.category, JSON.stringify(a.i18n), a.source_name, a.url, a.status, a.keep ? 1 : 0, a.pinned ? 1 : 0, id).run();
      await savePhotos(env, id, body.photos);
      return json({ id });
    }
    if (m === 'DELETE') {
      await env.DB.batch(['DELETE FROM remarks WHERE article_id=?', 'DELETE FROM likes WHERE article_id=?', 'DELETE FROM photos WHERE article_id=?', 'DELETE FROM articles WHERE id=?'].map((s) => env.DB.prepare(s).bind(id)));
      return json({ ok: true });
    }
  }
  if (path === '/api/admin/comments' && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT r.id,r.article_id,r.name,r.body,r.is_admin,r.created_at,a.i18n FROM remarks r JOIN articles a ON a.id=r.article_id ORDER BY r.created_at DESC LIMIT 200').all();
    return json(results.map(({ i18n, ...r }) => { const t = JSON.parse(i18n); return { ...r, title: (t['zh-Hans'] || t.ja || Object.values(t)[0]).title }; }));
  }
  fail(404, 'not_found');
}
