import { fail, now, clean, getSetting, setSetting } from './util.js';

// 「創立者について」页面（自由排版画布）。照片和新闻照片共用 photos 表，article_id=-1 表示本页使用
const EMPTY = { width: 'narrow', bg: '#ffffff', blocks: [] };
export const getAbout = (env) => getSetting(env, 'about', EMPTY);

const num = (v, min, max, fallback) => Math.min(max, Math.max(min, Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : fallback));
const color = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
const oneOf = (v, list) => (list.includes(v) ? v : list[0]);

function item(i) {
  const base = { type: i.type, x: num(i.x, -500, 1000, 0), y: num(i.y, -200, 8000, 0), w: num(i.w, 20, 1500, 300), h: num(i.h, 4, 4000, 100) };
  if (i.type === 'image') {
    return { ...base, photo: /^[a-f0-9]{32}$/.test(i.photo) ? i.photo : '', shape: oneOf(i.shape, ['square', 'round', 'circle']), fit: oneOf(i.fit, ['cover', 'contain']) };
  }
  if (i.type === 'line') return { ...base, color: color(i.color, '#10264f') };
  return {
    ...base,
    text: clean(i.text, 8000),
    font: /^[a-zA-Z]{1,20}$/.test(i.font) ? i.font : 'default',
    size: num(i.size, 8, 200, 20),
    color: color(i.color, '#151515'),
    fill: i.fill ? color(i.fill, '') : '',
    align: oneOf(i.align, ['left', 'center', 'right']),
    bold: !!i.bold,
    italic: !!i.italic,
    line: num(i.line, 1, 3, 1.6),
  };
}

export async function saveAbout(env, body) {
  if (!Array.isArray(body.items) || body.items.length > 150) fail(400, 'bad_input');
  const about = {
    mode: 'canvas',
    height: num(body.height, 200, 8000, 700),
    bg: color(body.bg, '#ffffff'),
    mobile: oneOf(body.mobile, ['stack', 'scale']),
    items: body.items.filter((i) => ['text', 'image', 'line'].includes(i?.type)).map(item).filter((i) => i.type !== 'image' || i.photo),
  };
  const ids = [...new Set(about.items.map((i) => i.photo).filter(Boolean))].slice(0, 40);
  await env.DB.batch([
    env.DB.prepare('UPDATE photos SET article_id=NULL WHERE article_id=-1'),
    ...ids.map((id) => env.DB.prepare('UPDATE photos SET article_id=-1 WHERE id=?').bind(id)),
    env.DB.prepare('DELETE FROM photos WHERE article_id IS NULL AND created_at<?').bind(now() - 864e5),
  ]);
  await setSetting(env, 'about', about);
  return { ok: true, about };
}
