import { fail, now, clean, safeUrl, getSetting, setSetting } from './util.js';

// 首页顶部轮播。照片和新闻照片共用 photos 表，article_id=0 表示轮播用（不会被清理）
export const MAX_SLIDES = 20;
const EMPTY = { count: 5, seconds: 5, slides: [] };

export const getBanner = async (env) => ({ ...EMPTY, ...(await getSetting(env, 'banner', {})) });

export async function publicBanner(env) {
  const b = await getBanner(env);
  return { seconds: b.seconds, slides: b.slides.slice(0, b.count).filter((s) => s.photo) };
}

const link = (u) => {
  const s = clean(u, 500);
  return /^#\/[\w\-/%]*$/.test(s) ? s : safeUrl(s);
};
const between = (v, min, max, fallback) => Math.min(max, Math.max(min, Math.round(Number(v)) || fallback));

export async function saveBanner(env, body) {
  if (!Array.isArray(body.slides)) fail(400, 'bad_input');
  const slides = body.slides.slice(0, MAX_SLIDES).map((s) => ({
    photo: /^[a-f0-9]{32}$/.test(s?.photo) ? s.photo : '', title: clean(s?.title, 120), link: link(s?.link),
  }));
  await env.DB.batch([
    env.DB.prepare('UPDATE photos SET article_id=NULL WHERE article_id=0'),
    ...slides.filter((s) => s.photo).map((s) => env.DB.prepare('UPDATE photos SET article_id=0 WHERE id=?').bind(s.photo)),
    env.DB.prepare('DELETE FROM photos WHERE article_id IS NULL AND created_at<?').bind(now() - 864e5),
  ]);
  await setSetting(env, 'banner', { count: between(body.count, 1, MAX_SLIDES, 5), seconds: between(body.seconds, 2, 60, 5), slides });
  return { ok: true };
}
