// AI 编辑部：管理员和 AI 对话，整理出「编辑方针」；抓新闻和做周刊时照着方针选稿
import { fail, now, getSetting, setSetting } from './util.js';
import { chatEditor, translateOne, CHAT_MODELS, LANGS } from './ai.js';
import { getCategories } from './categories.js';

export const getPolicy = async (env) => (await getSetting(env, 'policy', '')) || '';

export async function editorialState(env) {
  const saved = await getSetting(env, 'ai_model', '');
  return {
    policy: await getPolicy(env), chat: await getSetting(env, 'ai_chat', []), filtered: await getSetting(env, 'filtered', []),
    models: CHAT_MODELS, model: CHAT_MODELS.some(([m]) => m === saved) ? saved : CHAT_MODELS[0][0],
    pending: await getSetting(env, 'ai_pending', []),
    swaps: (await getSetting(env, 'ai_swaps', [])).map(({ newId, id, title, newTitle, at }) => ({ newId, id, title, newTitle, at })),
    undo: (await getSetting(env, 'ai_undo', [])).map(({ at, id, title }) => ({ at, id, title })),
  };
}

const STATUSES = ['published', 'draft', 'hidden'];
const MAX_BODY = 5000; // 再长的正文不让 AI 整篇重写，免得被截断
const textOf = (i18n, lang) => i18n[lang] || i18n.ja || Object.values(i18n)[0];

async function readArticles(env, ids) {
  if (!ids.length) return [];
  const { results } = await env.DB.prepare(`SELECT id,category,status,pinned,i18n FROM articles WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  return results.map((r) => ({ ...r, i18n: JSON.parse(r.i18n) }));
}

export async function editorialChat(env, body) {
  const message = String(body.message || '').trim().slice(0, 1500);
  if (!message) fail(400, 'bad_input');
  const model = CHAT_MODELS.some(([m]) => m === body.model) ? body.model : CHAT_MODELS[0][0];
  const lang = LANGS.includes(body.lang) ? body.lang : 'ja';
  await setSetting(env, 'ai_model', model);
  const history = await getSetting(env, 'ai_chat', []);
  const old = await getPolicy(env);
  const categories = [...(await getCategories(env)).map((c) => c.id), 'weekly'];

  const { results } = await env.DB.prepare("SELECT id,category,status,pinned,created_at,json_extract(i18n,'$.ja.title') ja,json_extract(i18n,'$.\"zh-Hans\".title') zh FROM articles ORDER BY created_at DESC LIMIT 50").all();
  const list = results.map((r) => `${r.id} | ${new Date(r.created_at + 9 * 36e5).toISOString().slice(5, 10)} | ${r.category} | ${r.status}${r.pinned ? ' pinned' : ''} | ${String((lang.startsWith('zh') && r.zh) || r.ja || r.zh || '').slice(0, 70)}`).join('\n');
  // 下拉框里选中的，以及话里用 #编号 提到的新闻，直接把全文给它
  const wanted = new Set([Number(body.article), ...[...message.matchAll(/[#＃](\d+)/g)].map((m) => Number(m[1]))].filter((n) => n > 0));

  const read = new Map();
  const load = async (ids) => { for (const a of await readArticles(env, ids.filter((n) => !read.has(n)).slice(0, 4))) read.set(a.id, a); };
  const ask = () => chatEditor(env, {
    policy: old, history: history.slice(-8), message, list, categories, model,
    full: [...read.values()].map((a) => { const t = textOf(a.i18n, lang); return `#${a.id}\ntitle: ${t.title}\nbody:\n${t.body.slice(0, MAX_BODY)}`; }).join('\n\n'),
  });

  let r;
  try {
    await load([...wanted]);
    r = await ask();
    const more = (Array.isArray(r.read) ? r.read : []).map(Number).filter((n) => n > 0 && !read.has(n));
    if (more.length && !(r.edits || []).length) { await load(more); r = await ask(); }
  } catch (e) {
    console.log(e.message);
    return { error: String(e.message).slice(0, 200) };
  }

  const edits = (Array.isArray(r.edits) ? r.edits : []).slice(0, 6);
  await load(edits.map((e) => Number(e.id)).filter((n) => n > 0));
  const proposals = [];
  let skipped = 0;
  for (const e of edits) {
    const a = read.get(Number(e.id));
    if (!a) { skipped++; continue; }
    const cur = textOf(a.i18n, lang);
    const next = {};
    const title = typeof e.title === 'string' ? e.title.trim().slice(0, 200) : '';
    const text = typeof e.body === 'string' ? e.body.trim().slice(0, 6000) : '';
    if (title && title !== cur.title) next.title = title;
    if (text && text !== cur.body && cur.body.length <= MAX_BODY) next.body = text;
    if (categories.includes(e.category) && e.category !== a.category) next.category = e.category;
    if (STATUSES.includes(e.status) && e.status !== a.status) next.status = e.status;
    if (typeof e.pinned === 'boolean' && e.pinned !== !!a.pinned) next.pinned = e.pinned;
    if (!Object.keys(next).length) { skipped++; continue; }
    proposals.push({ key: `${now()}-${a.id}`, id: a.id, lang, old: { title: cur.title, body: cur.body, category: a.category, status: a.status, pinned: !!a.pinned }, next });
  }
  if (proposals.length) {
    const rest = (await getSetting(env, 'ai_pending', [])).filter((p) => !proposals.some((n) => n.id === p.id));
    await setSetting(env, 'ai_pending', [...proposals, ...rest].slice(0, 12));
  }

  const reply = String(r.reply || (proposals.length ? '修改建议列在下面，请确认。' : '这次没有生成修改。请指定新闻编号或换一种说法。')).slice(0, 2000);
  const policy = typeof r.policy === 'string' && r.policy.trim() ? r.policy.trim().slice(0, 1500) : old;
  const note = proposals.length ? `\n（提出了对 ${proposals.map((p) => `#${p.id}`).join('、')} 的修改）` : '';
  await setSetting(env, 'ai_chat', [...history, { me: true, text: message, at: now() }, { me: false, text: reply + note, at: now() }].slice(-40));
  if (policy !== old) await setSetting(env, 'policy', policy);
  return { reply: reply + note, policy, changed: policy !== old, proposals: proposals.length, skipped };
}

const dropPending = async (env, key) => setSetting(env, 'ai_pending', (await getSetting(env, 'ai_pending', [])).filter((p) => p.key !== key));
export async function discardEdit(env, body) {
  await dropPending(env, String(body.key || ''));
  return { ok: true };
}

// 管理员点了「应用」才真正改新闻。标题、正文改了的话，其他三种语言一起重翻
export async function applyEdit(env, body) {
  const p = (await getSetting(env, 'ai_pending', [])).find((x) => x.key === body.key);
  if (!p) fail(404, 'not_found');
  const [a] = await readArticles(env, [p.id]);
  if (!a) { await dropPending(env, p.key); fail(404, 'not_found'); }
  const cur = textOf(a.i18n, p.lang);
  if (cur.title !== p.old.title || cur.body !== p.old.body) { await dropPending(env, p.key); return { error: '这条新闻在建议生成后又被改过了，请让 AI 重新看一次' }; }
  const i18n = { ...a.i18n };
  if (p.next.title || p.next.body) {
    // 应用前可以在框里再改一下 AI 的文字
    const title = String(body.title ?? p.next.title ?? cur.title).trim().slice(0, 200);
    const text = String(body.body ?? p.next.body ?? cur.body).trim();
    if (!title) fail(400, 'bad_input');
    i18n[p.lang] = { title, body: text };
    // 正文没动时只翻标题，其他语言原来的正文保持不变
    const bodyChanged = text.replace(/\r/g, '') !== cur.body.replace(/\r/g, '').trim();
    if (body.sync !== false) {
      if (bodyChanged && text.length > 6000) return { error: '正文太长，无法自动翻译。请取消勾选“同步另外三种语言”' };
      try {
        await Promise.all(LANGS.filter((l) => l !== p.lang).map(async (l) => {
          const out = await translateOne(env, p.lang, l, title, (bodyChanged && text) || title);
          i18n[l] = { title: out.title, body: bodyChanged ? out.body : a.i18n[l]?.body ?? out.body };
        }));
      } catch (e) { console.log(e.message); return { error: `翻译失败，新闻没有改动：${e.message.slice(0, 120)}` }; }
    }
  }
  const before = await env.DB.prepare('SELECT i18n,category,status,pinned,created_at FROM articles WHERE id=?').bind(p.id).first();
  const status = p.next.status || a.status;
  const time = before.status === 'scheduled' && status === 'published' ? now() : before.created_at;
  await env.DB.prepare('UPDATE articles SET i18n=?,category=?,status=?,pinned=?,created_at=? WHERE id=?')
    .bind(JSON.stringify(i18n), p.next.category || a.category, status, (p.next.pinned ?? !!a.pinned) ? 1 : 0, time, p.id).run();
  const undo = await getSetting(env, 'ai_undo', []);
  await setSetting(env, 'ai_undo', [{ at: now(), id: p.id, title: cur.title, before }, ...undo].slice(0, 10));
  await dropPending(env, p.key);
  return { ok: true };
}

export async function undoEdit(env, body) {
  const undo = await getSetting(env, 'ai_undo', []);
  const u = undo.find((x) => x.at === Number(body.at) && x.id === Number(body.id));
  if (!u) fail(404, 'not_found');
  const b = u.before;
  await env.DB.prepare('UPDATE articles SET i18n=?,category=?,status=?,pinned=?,created_at=? WHERE id=?')
    .bind(b.i18n, b.category, b.status, b.pinned, b.created_at, u.id).run();
  await setSetting(env, 'ai_undo', undo.filter((x) => x !== u));
  return { ok: true };
}

export async function savePolicy(env, body) {
  await setSetting(env, 'policy', String(body.policy || '').trim().slice(0, 1500));
  return { ok: true };
}

export async function clearChat(env) {
  await setSetting(env, 'ai_chat', []);
  return { ok: true };
}

// 清理旧的重复新闻。只针对 AI 抓取的；置顶和永久保存的不动
export async function duplicateCandidates(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, created_at, views, status, json_extract(i18n,'$.ja.title') title, json_extract(i18n,'$."zh-Hans".title') zh,
       (SELECT COUNT(*) FROM remarks r WHERE r.article_id=a.id) comments, (keep=1 OR pinned=1) locked
     FROM articles a WHERE origin='ai' ORDER BY created_at DESC LIMIT 5000`).all();
  return results;
}

export async function deleteDuplicates(env, body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter((n) => n > 0);
  if (!ids.length || ids.length > 90) fail(400, 'bad_input');
  const safe = `SELECT id FROM articles WHERE origin='ai' AND keep=0 AND pinned=0 AND id IN (${ids.map(() => '?').join(',')})`;
  const res = await env.DB.batch([
    ...['remarks', 'likes', 'photos', 'layouts'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE article_id IN (${safe})`).bind(...ids)),
    env.DB.prepare(`DELETE FROM articles WHERE id IN (${safe})`).bind(...ids),
  ]);
  return { deleted: res.at(-1).meta.changes };
}

// 记下最近被拦掉的新闻，管理员可以检查有没有误拦
export async function logFiltered(env, rows) {
  if (!rows.length) return;
  const old = await getSetting(env, 'filtered', []);
  await setSetting(env, 'filtered', [...rows.map((r) => ({ ...r, at: now() })), ...old].slice(0, 40));
}
