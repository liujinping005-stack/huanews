// 给周刊配 AI 插图（Workers AI 画图）。一律用绘画风格，人物只画虚构的无名者，避免被当成现场照片
import { now, randomHex, getSetting, setSetting } from './util.js';
import { illustrationPrompt } from './ai.js';

export const AI_PHOTO = 'a1a1a1a1'; // AI 插图的编号前缀，页面据此标注“AI 生成插图”
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const BACKUP = '@cf/black-forest-labs/flux-1-schnell'; // 新模型出错时顶上
const QUOTA = /4006|neurons|daily free allocation/i;
// 轮着用，同一期的 10 张各不相同
const STYLES = [
  'Expressive oil painting with visible brushstrokes, dramatic chiaroscuro light, rich colors',
  'Japanese ukiyo-e woodblock print, flat color areas, fine outlines, washi paper texture',
  'Loose watercolor and ink illustration, luminous washes, airy white space',
  'Isometric 3D clay miniature, soft studio light, pastel colors, tiny detailed scene',
  'Retro 1950s screen-print poster, bold limited palette, strong geometric composition, grain texture',
  'Chinese ink wash painting, monochrome brushwork with a single vermilion accent',
  'Layered paper-cut collage, tactile paper edges, deep shadows, vivid colors',
  'Graphic novel panel, confident black inking, cel shading, dynamic camera angle',
  'Gouache editorial magazine illustration, warm sunlight, textured matte paint',
  'Art deco travel poster, elegant gradients, symmetry, gold and teal',
];

async function toBase64(out) {
  if (typeof out?.image === 'string') return out.image.replace(/^data:[^,]*,/, '');
  const bytes = new Uint8Array(await new Response(out).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

async function klein(env, prompt, width, height) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ prompt, width, height })) form.append(k, String(v));
  const body = new Response(form);
  return toBase64(await env.AI.run(MODEL, { multipart: { body: body.body, contentType: body.headers.get('content-type') } }));
}

async function paint(env, prompt) {
  try {
    let data = await klein(env, prompt, 1024, 768);
    if (data.length > 900000) data = await klein(env, prompt, 768, 576); // 太大就画小一点
    if (data.length < 100 || data.length > 1800000) throw new Error('bad image size');
    return { data };
  } catch (e) {
    if (QUOTA.test(e.message)) throw e;
    console.log(`illustrate klein: ${e.message}`);
    const data = await toBase64(await env.AI.run(BACKUP, { prompt: prompt.slice(0, 2000), steps: 8 }));
    if (data.length < 100 || data.length > 1800000) throw new Error('no image from AI');
    return { data, warn: `新画图模型出错，这张用了备用模型：${e.message.slice(0, 150)}` };
  }
}

const mime = (d) => (d.startsWith('iVBOR') ? 'image/png' : d.startsWith('UklGR') ? 'image/webp' : 'image/jpeg');

// log：做过的记下来，即使后来在编辑器里删了图也不会又自动画；redo：后台要求重画的
async function pending(env) {
  const log = await getSetting(env, 'illust', {});
  const redo = await getSetting(env, 'illust_redo', { ids: [], turn: 0 });
  const { results } = await env.DB.prepare(
    `SELECT id,i18n,EXISTS(SELECT 1 FROM photos p WHERE p.article_id=a.id) pic FROM articles a
     WHERE origin='weekly' AND status<>'hidden' AND created_at>? ORDER BY created_at DESC LIMIT 40`)
    .bind(now() - 21 * 864e5).all();
  const list = [
    ...results.filter((r) => redo.ids.includes(r.id)),
    ...results.filter((r) => !redo.ids.includes(r.id) && !r.pic && (log[r.id] || 0) < 3),
  ];
  return { log, redo, list };
}

// 把现有的 AI 插图都排进重画队列（自己上传的照片不动）。新图画好才替换旧图
export async function redoIllustrations(env) {
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT a.id FROM articles a JOIN photos p ON p.article_id=a.id
     WHERE a.origin='weekly' AND a.status<>'hidden' AND p.id LIKE ? AND a.created_at>? ORDER BY a.created_at DESC LIMIT 20`)
    .bind(`${AI_PHOTO}%`, now() - 21 * 864e5).all();
  const old = await getSetting(env, 'illust_redo', { turn: 0 });
  await setSetting(env, 'illust_redo', { ids: results.map((r) => r.id), turn: (old.turn || 0) + 1, fails: {} });
  return { count: results.length };
}

// 每次只画一张。返回 { made, left, error, warn }
export async function illustrateOne(env) {
  const { log, redo, list } = await pending(env);
  if (!list.length || !env.AI) return { made: 0, left: 0 };
  const a = list[0];
  const again = redo.ids.includes(a.id);
  const done = async () => {
    if (again) await setSetting(env, 'illust_redo', { ...redo, ids: redo.ids.filter((x) => x !== a.id) });
    log[a.id] = 3;
    await setSetting(env, 'illust', Object.fromEntries(Object.entries(log).slice(-200)));
  };
  try {
    const t = JSON.parse(a.i18n);
    const x = t.en || t.ja || Object.values(t)[0];
    const scene = await illustrationPrompt(env, x.title, x.body.slice(0, 900));
    const style = STYLES[(a.id + (redo.turn || 0) * 3) % STYLES.length];
    const { data, warn } = await paint(env, `${style}. ${scene} Any people are fictional and anonymous. No text, no letters, no logos.`);
    const id = AI_PHOTO + randomHex(12);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM photos WHERE article_id=? AND id LIKE ?').bind(a.id, `${AI_PHOTO}%`),
      env.DB.prepare('INSERT INTO photos(id,article_id,pos,mime,data,created_at) VALUES(?,?,0,?,?,?)').bind(id, a.id, mime(data), data, now()),
    ]);
    await done();
    return { made: 1, left: list.length - 1, warn };
  } catch (e) {
    console.log(`illustrate: ${e.message}`);
    const error = e.message.slice(0, 200);
    // 额度用完不算失败次数，明天接着画
    if (QUOTA.test(e.message)) return { made: 0, left: list.length, error };
    if (again) {
      redo.fails = { ...redo.fails, [a.id]: (redo.fails?.[a.id] || 0) + 1 };
      if (redo.fails[a.id] >= 3) redo.ids = redo.ids.filter((x) => x !== a.id);
      await setSetting(env, 'illust_redo', redo);
    } else {
      log[a.id] = (log[a.id] || 0) + 1;
      await setSetting(env, 'illust', log);
    }
    return { made: 0, left: list.length, error };
  }
}
