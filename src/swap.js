// 把一条（重复的）新闻换成另一条：从同栏目的新闻源里找没报过的消息，写好后顶替原来那条。
// 原来那条只是下架，可以撤销。
import { fail, now, getSetting, setSetting } from './util.js';
import { writeArticle } from './ai.js';
import { collectCategory, findDuplicates, insertArticle } from './ingest.js';
import { getCategories } from './categories.js';
import { getPolicy } from './editorial.js';

const TRIES = 3;
const QUOTA = /4006|neurons|daily free allocation/i;
const titleOf = (i18n) => (i18n['zh-Hans'] || i18n.ja || Object.values(i18n)[0]).title;

// 先拿队列里还没写的；没有就去新闻源再抓一条
async function takeItem(env, category) {
  const claim = () => env.DB.prepare(
    `UPDATE queue SET state=?1 WHERE key IN (SELECT key FROM queue WHERE state='new' AND tries<3 AND origin='ai' AND category=?2 ORDER BY created_at DESC LIMIT 1) RETURNING *`)
    .bind(`w${now()}`, category).first();
  let item = await claim();
  if (!item) {
    await collectCategory(env, category, { counts: { [category]: 1 } });
    item = await claim();
  }
  return item;
}

export async function swapNews(env, body) {
  const old = await env.DB.prepare('SELECT id,category,status,pinned,i18n FROM articles WHERE id=?').bind(Number(body.id)).first();
  if (!old) fail(404, 'not_found');
  const categories = (await getCategories(env)).filter((c) => !c.manual);
  if (!categories.some((c) => c.id === old.category)) return { error: '这个栏目没有新闻源（周刊和只收投稿的栏目），没法自动换' };
  const policy = await getPolicy(env);
  const mark = (item, state) => env.DB.prepare("UPDATE queue SET state=?, body='' WHERE key=?").bind(state, item.key).run();

  let item, art;
  for (let i = 0; i < TRIES && !art; i++) {
    item = await takeItem(env, old.category);
    if (!item) break;
    try {
      const out = await writeArticle(env, item, categories, policy);
      if (out.skip) await mark(item, 'skip'); // 不符合编辑方针
      else if ((await findDuplicates(env, [out.i18n.ja.title])).size) await mark(item, 'dup'); // 又是报过的事
      else art = out;
    } catch (e) {
      console.log(e.message);
      await env.DB.prepare("UPDATE queue SET state='new', tries=tries+? WHERE key=?").bind(QUOTA.test(e.message) ? 0 : 1, item.key).run();
      return { error: QUOTA.test(e.message) ? '今天的 AI 免费额度用完了，明天再试' : `AI 没写成，原来的新闻没有动：${e.message.slice(0, 120)}` };
    }
  }
  if (!art) return { error: '这个栏目现在没找到没报过的新消息，原来的新闻没有动。过一会儿再试' };

  const row = await insertArticle(env, { ...art, category: old.category, origin: 'ai', source_name: item.source_name, url: item.url, status: old.status === 'draft' ? 'draft' : 'published', pinned: old.pinned });
  await env.DB.prepare("UPDATE articles SET status='hidden', pinned=0 WHERE id=?").bind(old.id).run();
  await mark(item, 'done');
  const done = await getSetting(env, 'ai_swaps', []);
  await setSetting(env, 'ai_swaps', [{ at: now(), id: old.id, newId: row.id, title: titleOf(JSON.parse(old.i18n)), newTitle: titleOf(art.i18n), status: old.status, pinned: old.pinned }, ...done].slice(0, 20));
  return { id: row.id, title: titleOf(art.i18n) };
}

// 撤销：原来那条放回去，换上来的那条下架
export async function undoSwap(env, body) {
  const done = await getSetting(env, 'ai_swaps', []);
  const s = done.find((x) => x.newId === Number(body.id));
  if (!s) fail(404, 'not_found');
  await env.DB.batch([
    env.DB.prepare('UPDATE articles SET status=?, pinned=? WHERE id=?').bind(s.status, s.pinned, s.id),
    env.DB.prepare("UPDATE articles SET status='hidden', pinned=0 WHERE id=?").bind(s.newId),
  ]);
  await setSetting(env, 'ai_swaps', done.filter((x) => x !== s));
  return { ok: true };
}
