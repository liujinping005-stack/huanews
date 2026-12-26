// 正文里插入的图片版式（四种语言共用）。图片本身仍在 photos 表，pos 从 100 起
export const INLINE_POS = 100;
const MAX = 20;
const num = (v, min, max, fallback) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : fallback));

export function cleanFigures(list) {
  const seen = new Set();
  const out = [];
  for (const f of Array.isArray(list) ? list : []) {
    if (!/^[a-f0-9]{32}$/.test(f?.photo) || seen.has(f.photo) || out.length >= MAX) continue;
    seen.add(f.photo);
    const x = num(f.crop?.x, 0, 0.95, 0), y = num(f.crop?.y, 0, 0.95, 0);
    out.push({
      photo: f.photo,
      r: num(f.r, 0.05, 20, 1.5),
      at: Math.round(num(f.at, 0, 10000, 0)),
      w: Math.round(num(f.w, 15, 100, 100)),
      align: ['left', 'center', 'right', 'wrapL', 'wrapR'].includes(f.align) ? f.align : 'center',
      crop: { x, y, w: num(f.crop?.w, 0.05, 1 - x, 1 - x), h: num(f.crop?.h, 0.05, 1 - y, 1 - y) },
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

export async function getFigures(env, articleId) {
  const row = await env.DB.prepare('SELECT data FROM layouts WHERE article_id=?').bind(articleId).first();
  return row ? JSON.parse(row.data) : [];
}
