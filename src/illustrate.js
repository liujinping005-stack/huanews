// 给周刊配 AI 插图（Workers AI 画图）。只画示意插画，不画真实人物，避免被当成现场照片
import { now, randomHex, getSetting, setSetting } from './util.js';
import { illustrationPrompt } from './ai.js';

export const AI_PHOTO = 'a1a1a1a1'; // AI 插图的编号前缀，页面据此标注“AI 生成插图”
const STYLE = 'Modern editorial illustration, deep navy blue and warm orange palette, cinematic composition, clean shapes, soft light. No people, no faces, no text, no letters, no logos, no flags.';
const MODEL = '@cf/black-forest-labs/flux-1-schnell';

// 做过的记下来：即使后来在编辑器里把图删了，也不会又自动画一张
async function pending(env) {
  const log = await getSetting(env, 'illust', {});
  const { results } = await env.DB.prepare(
    `SELECT id,i18n FROM articles a WHERE origin='weekly' AND status<>'hidden' AND created_at>?
       AND NOT EXISTS(SELECT 1 FROM photos p WHERE p.article_id=a.id) ORDER BY created_at DESC LIMIT 40`)
    .bind(now() - 21 * 864e5).all();
  return { log, list: results.filter((r) => (log[r.id] || 0) < 3) };
}

// 每次只画一张。返回 { made, left, error }
export async function illustrateOne(env) {
  const { log, list } = await pending(env);
  if (!list.length || !env.AI) return { made: 0, left: 0 };
  const a = list[0];
  try {
    const t = JSON.parse(a.i18n);
    const x = t.en || t.ja || Object.values(t)[0];
    const scene = await illustrationPrompt(env, x.title, x.body.slice(0, 600));
    const out = await env.AI.run(env.IMAGE_MODEL || MODEL, { prompt: `${scene}. ${STYLE}`, steps: 4 });
    const data = String(out?.image || '');
    if (!data || data.length > 1800000) throw new Error('no image from AI');
    await env.DB.prepare('INSERT INTO photos(id,article_id,pos,mime,data,created_at) VALUES(?,?,0,?,?,?)')
      .bind(AI_PHOTO + randomHex(12), a.id, data.startsWith('iVBOR') ? 'image/png' : 'image/jpeg', data, now()).run();
    log[a.id] = 3;
  } catch (e) {
    console.log(`illustrate: ${e.message}`);
    // 额度用完不算失败次数，明天接着画
    if (/4006|neurons|daily free allocation/i.test(e.message)) return { made: 0, left: list.length, error: e.message.slice(0, 200) };
    log[a.id] = (log[a.id] || 0) + 1;
    await setSetting(env, 'illust', log);
    return { made: 0, left: list.length, error: e.message.slice(0, 200) };
  }
  await setSetting(env, 'illust', Object.fromEntries(Object.entries(log).slice(-200)));
  return { made: 1, left: list.length - 1 };
}
