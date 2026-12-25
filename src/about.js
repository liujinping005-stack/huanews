import { fail, now, clean, getSetting, setSetting } from './util.js';

// 「創立者について」页面。照片和新闻照片共用 photos 表，article_id=-1 表示本页使用
const EMPTY = { width: 'narrow', bg: '#ffffff', blocks: [] };
const TYPES = ['heading', 'text', 'photos', 'media', 'list', 'divider', 'space'];

export const getAbout = (env) => getSetting(env, 'about', EMPTY);

const num = (v, min, max, fallback) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fallback));
const color = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
const oneOf = (v, list) => (list.includes(v) ? v : list[0]);

function block(b) {
  return {
    type: b.type,
    text: clean(b.text, 8000),
    caption: clean(b.caption, 300),
    rows: clean(b.rows, 8000),
    font: /^[a-zA-Z]{1,20}$/.test(b.font) ? b.font : 'default',
    size: num(b.size, 10, 96, 17),
    color: color(b.color, '#151515'),
    align: oneOf(b.align, ['left', 'center', 'right']),
    bold: !!b.bold,
    italic: !!b.italic,
    line: num(b.line, 1, 3, 1.8),
    photos: (Array.isArray(b.photos) ? b.photos : []).filter((p) => /^[a-f0-9]{32}$/.test(p)).slice(0, 12),
    cols: num(b.cols, 1, 4, 1),
    width: num(b.width, 15, 100, 100),
    side: oneOf(b.side, ['left', 'right']),
    shape: oneOf(b.shape, ['round', 'square', 'circle']),
    height: num(b.height, 4, 200, 30),
  };
}

export async function saveAbout(env, body) {
  if (!Array.isArray(body.blocks) || body.blocks.length > 60) fail(400, 'bad_input');
  const about = {
    width: oneOf(body.width, ['narrow', 'wide', 'full']),
    bg: color(body.bg, '#ffffff'),
    blocks: body.blocks.filter((b) => TYPES.includes(b?.type)).map(block),
  };
  const ids = [...new Set(about.blocks.flatMap((b) => b.photos))];
  await env.DB.batch([
    env.DB.prepare('UPDATE photos SET article_id=NULL WHERE article_id=-1'),
    ...ids.map((id) => env.DB.prepare('UPDATE photos SET article_id=-1 WHERE id=?').bind(id)),
    env.DB.prepare('DELETE FROM photos WHERE article_id IS NULL AND created_at<?').bind(now() - 864e5),
  ]);
  await setSetting(env, 'about', about);
  return { ok: true, about };
}
