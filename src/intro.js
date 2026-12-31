// 开机动画的设置。背景音乐直接用音乐库里的歌（上传的开机音乐在音乐库里是“隐藏”状态）
import { getSetting, setSetting } from './util.js';

const EVERY = ['always', 'session', 'day'];
const DEFAULTS = { on: true, seconds: 5, every: 'session', track: 0 };

export async function getIntro(env) {
  const s = { ...DEFAULTS, ...(await getSetting(env, 'intro', {})) };
  const tk = s.track ? await env.DB.prepare('SELECT id,mime,chunks FROM tracks WHERE id=? AND ready=1').bind(s.track).first() : null;
  return { on: s.on, seconds: s.seconds, every: s.every, track: tk || null };
}

export async function saveIntro(env, body) {
  const seconds = Number(body.seconds);
  await setSetting(env, 'intro', {
    on: !!body.on,
    seconds: Number.isFinite(seconds) ? Math.min(15, Math.max(2, seconds)) : DEFAULTS.seconds,
    every: EVERY.includes(body.every) ? body.every : DEFAULTS.every,
    track: Math.max(0, Math.round(Number(body.track)) || 0),
  });
  return getIntro(env);
}
