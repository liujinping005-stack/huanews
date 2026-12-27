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

// 记下最近被拦掉的新闻，管理员可以检查有没有误拦
export async function logFiltered(env, rows) {
  if (!rows.length) return;
  const old = await getSetting(env, 'filtered', []);
  await setSetting(env, 'filtered', [...rows.map((r) => ({ ...r, at: now() })), ...old].slice(0, 40));
}
