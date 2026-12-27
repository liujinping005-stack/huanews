// AI 编辑部：管理员和 AI 对话，整理出「编辑方针」；抓新闻和做周刊时照着方针选稿
import { fail, now, getSetting, setSetting } from './util.js';
import { chatEditor } from './ai.js';

export const getPolicy = async (env) => (await getSetting(env, 'policy', '')) || '';

export async function editorialState(env) {
  return { policy: await getPolicy(env), chat: await getSetting(env, 'ai_chat', []), filtered: await getSetting(env, 'filtered', []) };
}

export async function editorialChat(env, body) {
  const message = String(body.message || '').trim().slice(0, 1500);
  if (!message) fail(400, 'bad_input');
  const history = await getSetting(env, 'ai_chat', []);
  const old = await getPolicy(env);
  let r;
  try { r = await chatEditor(env, old, history.slice(-8), message); }
  catch (e) { console.log(e.message); fail(502, 'ai_failed'); }
  const policy = r.policy ?? old;
  await setSetting(env, 'ai_chat', [...history, { me: true, text: message, at: now() }, { me: false, text: r.reply, at: now() }].slice(-40));
  if (policy !== old) await setSetting(env, 'policy', policy);
  return { reply: r.reply, policy, changed: policy !== old };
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
    `SELECT id, created_at, views, json_extract(i18n,'$.ja.title') title,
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
