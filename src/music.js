// 背景音乐。歌曲切成小段存在 D1（单行最多 2MB），服务器只搬运文字，拼接在浏览器里做
import { fail, now, clean, getSetting, setSetting } from './util.js';

const CHUNK = 700000; // 每段 base64 字数
const MAX_CHUNKS = 20; // 约 10MB 一首
const MAX_TOTAL = 250 * 1048576; // 音乐最多占用，给新闻留地方
const MIMES = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav'];
export const MODES = ['order', 'shuffle', 'one'];

const getMusicSettings = async (env) => ({ on: true, mode: 'order', ...(await getSetting(env, 'music', {})) });
const COLS = 'id,title,intro,reason,mime,chunks';

export async function publicMusic(env) {
  const s = await getMusicSettings(env);
  if (!s.on) return { mode: s.mode, tracks: [] };
  const { results } = await env.DB.prepare(`SELECT ${COLS} FROM tracks WHERE ready=1 AND hidden=0 ORDER BY pos, id`).all();
  return { mode: s.mode, tracks: results };
}

export async function musicChunk(env, id, n) {
  const row = await env.DB.prepare('SELECT data FROM track_chunks WHERE track_id=? AND n=?').bind(id, n).first();
  if (!row) fail(404, 'not_found');
  return new Response(row.data, { headers: { 'content-type': 'text/plain', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}

async function remove(env, id) {
  await env.DB.batch([env.DB.prepare('DELETE FROM track_chunks WHERE track_id=?').bind(id), env.DB.prepare('DELETE FROM tracks WHERE id=?').bind(id)]);
}

export async function adminMusic(env) {
  // 传到一半放弃的，一天后清掉
  const { results: dead } = await env.DB.prepare('SELECT id FROM tracks WHERE ready=0 AND created_at<?').bind(now() - 864e5).all();
  for (const t of dead.slice(0, 5)) await remove(env, t.id);
  const { results } = await env.DB.prepare(`SELECT ${COLS},size,hidden FROM tracks WHERE ready=1 ORDER BY pos, id`).all();
  return { ...(await getMusicSettings(env)), tracks: results, bytes: results.reduce((a, t) => a + t.size, 0), max: MAX_TOTAL };
}

export async function saveMusicSettings(env, body) {
  await setSetting(env, 'music', { on: !!body.on, mode: MODES.includes(body.mode) ? body.mode : 'order' });
  return { ok: true };
}

const fields = (b) => [clean(b.title, 100), clean(b.intro, 500), clean(b.reason, 500)];

export async function addTrack(env, body) {
  const [title, intro, reason] = fields(body);
  const chunks = Math.round(Number(body.chunks));
  if (!title || !MIMES.includes(body.mime) || !(chunks >= 1 && chunks <= MAX_CHUNKS)) fail(400, 'bad_input');
  const size = chunks * CHUNK;
  const used = (await env.DB.prepare('SELECT COALESCE(SUM(size),0) n FROM tracks').first()).n;
  if (used + size > MAX_TOTAL) fail(413, 'music_full');
  const row = await env.DB.prepare(
    `INSERT INTO tracks(title,intro,reason,mime,chunks,size,pos,created_at)
     VALUES(?,?,?,?,?,?,(SELECT COALESCE(MAX(pos),0)+1 FROM tracks),?) RETURNING id`)
    .bind(title, intro, reason, body.mime, chunks, size, now()).first();
  return { id: row.id };
}

export async function addChunk(env, id, body) {
  const t = await env.DB.prepare('SELECT chunks,ready FROM tracks WHERE id=?').bind(id).first();
  const n = Math.round(Number(body.n));
  const data = String(body.data || '');
  if (!t || t.ready || !(n >= 0 && n < t.chunks) || !data || data.length > CHUNK || !/^[A-Za-z0-9+/]+=*$/.test(data)) fail(400, 'bad_input');
  await env.DB.prepare('INSERT OR REPLACE INTO track_chunks(track_id,n,data) VALUES(?,?,?)').bind(id, n, data).run();
  const have = (await env.DB.prepare('SELECT COUNT(*) n FROM track_chunks WHERE track_id=?').bind(id).first()).n;
  if (have === t.chunks) await env.DB.prepare('UPDATE tracks SET ready=1, size=(SELECT SUM(LENGTH(data)) FROM track_chunks WHERE track_id=?1) WHERE id=?1').bind(id).run();
  return { ok: true };
}

export async function updateTrack(env, id, body) {
  const [title, intro, reason] = fields(body);
  if (!title) fail(400, 'bad_input');
  await env.DB.prepare('UPDATE tracks SET title=?,intro=?,reason=?,hidden=? WHERE id=?').bind(title, intro, reason, body.hidden ? 1 : 0, id).run();
  return { ok: true };
}

export async function orderTracks(env, body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter((n) => n > 0).slice(0, 100);
  if (!ids.length) fail(400, 'bad_input');
  await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE tracks SET pos=? WHERE id=?').bind(i, id)));
  return { ok: true };
}

export async function deleteTrack(env, id) {
  await remove(env, id);
  return { ok: true };
}
