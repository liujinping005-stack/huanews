// 只有管理员需要登录；访客不需要账号
import { json, fail, now, sha256, randomHex, sameString } from './util.js';

const DAYS = 30;
export const ipOf = (req) => req.headers.get('cf-connecting-ip') || 'local';
export const ipHash = async (req, env) => (await sha256(`${ipOf(req)}:${env.ADMIN_PASSWORD || 'hw'}`)).slice(0, 24);

export async function limit(env, key, max, windowMs) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO rate(k,n,reset_at) VALUES(?1,1,?2)
     ON CONFLICT(k) DO UPDATE SET n=CASE WHEN reset_at<?3 THEN 1 ELSE n+1 END, reset_at=CASE WHEN reset_at<?3 THEN ?2 ELSE reset_at END
     RETURNING n`).bind(key, t + windowMs, t).first();
  if (row.n > max) fail(429, 'too_many');
}

const token = (req) => (/(?:^|;\s*)admin=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '') || [])[1];
// 哈希里带上密码：改密码后旧的登录立即失效
const keyOf = (env, t) => sha256(`${t}:${env.ADMIN_PASSWORD}`);

export async function isAdmin(req, env) {
  const t = token(req);
  if (!t || !env.ADMIN_PASSWORD) return false;
  return !!(await env.DB.prepare('SELECT 1 FROM admin_sessions WHERE token_hash=? AND expires_at>?').bind(await keyOf(env, t), now()).first());
}
function cookie(req, value, maxAge) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
export async function login(req, env, body) {
  if (!env.ADMIN_PASSWORD) fail(503, 'no_admin_password');
  await limit(env, `login:${ipOf(req)}`, 8, 900e3);
  if (!sameString(await sha256(String(body.password || '')), await sha256(env.ADMIN_PASSWORD))) fail(401, 'bad_login');
  const t = randomHex(32);
  await env.DB.prepare('INSERT INTO admin_sessions(token_hash,expires_at) VALUES(?,?)').bind(await keyOf(env, t), now() + DAYS * 864e5).run();
  return json({ ok: true }, 200, { 'set-cookie': cookie(req, t, DAYS * 86400) });
}
export async function logout(req, env) {
  const t = token(req);
  if (t) await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(await keyOf(env, t)).run();
  return json({ ok: true }, 200, { 'set-cookie': cookie(req, '', 0) });
}
