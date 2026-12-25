import { now, clean, safeUrl, getSetting, setSetting } from './util.js';
import { writeArticle } from './ai.js';

export const DEFAULT_SOURCES = [
  { category: 'tech', name: 'ITmedia', url: 'https://rss.itmedia.co.jp/rss/2.0/news_bursts.xml' },
  { category: 'uspol', name: 'NPR Politics', url: 'https://feeds.npr.org/1014/rss.xml' },
  { category: 'jppol', name: 'NHK 政治', url: 'https://news.web.nhk/n-data/conf/na/rss/cat4.xml' },
  { category: 'twcn', name: '中央社 兩岸', url: 'https://feeds.feedburner.com/rsscna/mainland' },
  { category: 'tech', name: 'BBC Technology', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
  { category: 'uspol', name: 'BBC US & Canada', url: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml' },
  { category: 'jppol', name: 'Google News 日本政治', url: 'https://news.google.com/rss/search?q=%E5%9B%BD%E4%BC%9A+OR+%E9%A6%96%E7%9B%B8+when:1d&hl=ja&gl=JP&ceid=JP:ja' },
  { category: 'twcn', name: '中央社 財經', url: 'https://feeds.feedburner.com/rsscna/finance' },
];
export const DEFAULT_OPTIONS = { dailyCap: 40, perRun: 5, autoPublish: true, rssEnabled: true, xEnabled: true };

const decode = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c <= 0x10ffff ? String.fromCodePoint(c) : ''; })
  .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function parseFeed(xml, max = 5) {
  const items = [];
  const re = /<(item|entry)[\s>]([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(xml)) && items.length < max) {
    const b = m[2];
    const tag = (n) => (new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`).exec(b) || [])[1];
    const url = safeUrl(decode(tag('link')) || (/<link[^>]*href="([^"]+)"/.exec(b) || [])[1]);
    const title = clean(decode(tag('title')), 300);
    if (url && title) items.push({ url, title, body: clean(decode(tag('description') || tag('summary') || tag('content')), 1500) });
  }
  return items;
}

export async function fetchFeed(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; HuaWorldPress/1.0)' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed((await res.text()).slice(0, 600000));
}

function enqueue(env, rows) {
  if (!rows.length) return;
  return env.DB.prepare(`INSERT OR IGNORE INTO queue(key,origin,category,title,body,source_name,url,created_at) VALUES ${rows.map(() => '(?,?,?,?,?,?,?,?)').join(',')}`)
    .bind(...rows.flatMap((r) => [r.key, r.origin, r.category, r.title, r.body, r.source_name, r.url, now()])).run();
}

async function xApi(env, path) {
  const res = await fetch(`https://api.x.com/2/${path}`, { headers: { authorization: `Bearer ${env.X_BEARER_TOKEN}` }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`X API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export async function collectReposts(env) {
  let userId = await getSetting(env, 'x_user_id', null);
  if (!userId) {
    userId = (await xApi(env, `users/by/username/${encodeURIComponent(env.X_USERNAME)}`)).data?.id;
    if (!userId) throw new Error('X user not found');
    await setSetting(env, 'x_user_id', userId);
  }
  const since = await getSetting(env, 'x_since_id', null);
  const q = new URLSearchParams({
    max_results: since ? '20' : '5',
    'tweet.fields': 'created_at,referenced_tweets,note_tweet',
    expansions: 'referenced_tweets.id',
  });
  if (since) q.set('since_id', since);
  const data = await xApi(env, `users/${userId}/tweets?${q}`);
  const refs = new Map((data.includes?.tweets || []).map((t) => [t.id, t]));
  const rows = [];
  for (const t of data.data || []) {
    const ref = t.referenced_tweets?.find((r) => r.type === 'retweeted' || r.type === 'quoted');
    if (!ref) continue; // 只处理转发/引用
    const orig = refs.get(ref.id);
    const handle = (/^RT @(\w+):/.exec(t.text) || [])[1];
    const text = orig?.note_tweet?.text || orig?.text || t.text;
    rows.push({
      key: `x:${ref.id}`, origin: 'x', category: '', title: '', body: clean(text, 3000),
      source_name: handle ? `X @${handle}` : 'X',
      url: `https://x.com/${handle || 'i'}/status/${ref.id}`,
    });
  }
  await enqueue(env, rows.slice(0, 12));
  if (data.meta?.newest_id) await setSetting(env, 'x_since_id', data.meta.newest_id);
  return rows.length;
}

export async function collectRss(env) {
  const sources = await getSetting(env, 'sources', DEFAULT_SOURCES);
  const start = await getSetting(env, 'rss_cursor', 0);
  const log = [];
  const n = Math.min(4, sources.length);
  for (let i = 0; i < n; i++) {
    const s = sources[(start + i) % sources.length];
    try {
      const items = await fetchFeed(s.url);
      await enqueue(env, items.slice(0, 3).map((it) => ({ key: it.url, origin: 'ai', category: s.category, title: it.title, body: it.body, source_name: s.name, url: it.url })));
      log.push(`${s.name}: ${items.length}`);
    } catch (e) {
      log.push(`${s.name}: ${e.message}`);
    }
  }
  if (sources.length) await setSetting(env, 'rss_cursor', (start + n) % sources.length);
  return log.join(' / ');
}

export async function insertArticle(env, a) {
  return env.DB.prepare('INSERT INTO articles(category,origin,i18n,source_name,source_url,status,keep,pinned,created_at) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id')
    .bind(a.category, a.origin, JSON.stringify(a.i18n), a.source_name || '', a.url || '', a.status || 'published', a.keep ? 1 : 0, a.pinned ? 1 : 0, now()).first();
}

export async function processQueue(env, max, opts) {
  const dayStart = Math.floor(now() / 864e5) * 864e5;
  const used = (await env.DB.prepare("SELECT COUNT(*) n FROM articles WHERE origin<>'admin' AND created_at>=?").bind(dayStart).first()).n;
  const room = Math.min(max, opts.dailyCap - used);
  if (room <= 0) return { made: 0, errors: ['daily cap reached'] };
  // X 转发优先；RSS 按类别轮流
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY origin, category ORDER BY created_at DESC) rn FROM queue WHERE state='new' AND tries<3)
     ORDER BY (origin='x') DESC, rn, created_at DESC LIMIT ?`).bind(room).all();
  let made = 0;
  const errors = [];
  for (const item of results) {
    try {
      const art = await writeArticle(env, item);
      await insertArticle(env, { ...art, origin: item.origin, source_name: item.source_name, url: item.url, status: opts.autoPublish ? 'published' : 'draft' });
      await env.DB.prepare("UPDATE queue SET state='done', body='' WHERE key=?").bind(item.key).run();
      made++;
    } catch (e) {
      errors.push(e.message.slice(0, 160));
      await env.DB.prepare('UPDATE queue SET tries=tries+1 WHERE key=?').bind(item.key).run();
    }
  }
  return { made, errors };
}

export async function cleanup(env) {
  const t = now();
  const old = t - 183 * 864e5; // 半年
  const stale = 'SELECT id FROM articles WHERE created_at<? AND keep=0';
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM remarks WHERE article_id IN (${stale})`).bind(old),
    env.DB.prepare(`DELETE FROM likes WHERE article_id IN (${stale})`).bind(old),
    env.DB.prepare(`DELETE FROM photos WHERE article_id IN (${stale})`).bind(old),
    env.DB.prepare('DELETE FROM articles WHERE created_at<? AND keep=0').bind(old),
    env.DB.prepare('DELETE FROM photos WHERE article_id IS NULL AND created_at<?').bind(t - 864e5),
    env.DB.prepare('DELETE FROM queue WHERE created_at<?').bind(t - 14 * 864e5),
    env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<?').bind(t),
    env.DB.prepare('DELETE FROM rate WHERE reset_at<?').bind(t),
  ]);
}

export async function runJob(env, maxItems) {
  const opts = { ...DEFAULT_OPTIONS, ...(await getSetting(env, 'options', {})) };
  const report = { at: now() };
  try { await cleanup(env); } catch (e) { report.cleanup = e.message; }
  if (!opts.xEnabled) report.x = 'off';
  else if (!env.X_BEARER_TOKEN) report.x = 'X_BEARER_TOKEN not set';
  else try { report.x = `${await collectReposts(env)} reposts`; } catch (e) { report.x = e.message; }
  if (opts.rssEnabled) try { report.rss = await collectRss(env); } catch (e) { report.rss = e.message; }
  try { report.ai = await processQueue(env, Math.min(maxItems || opts.perRun, 6), opts); } catch (e) { report.ai = { made: 0, errors: [e.message] }; }
  await setSetting(env, 'last_run', report);
  return report;
}
