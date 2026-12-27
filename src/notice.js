import { fail, now, clean, getSetting, setSetting } from './util.js';
import { LANGS, translateOne } from './ai.js';

// 进入网站时弹出的公告。只写一种语言，其他三种保存时自动翻译
const EMPTY = { on: false, lang: 'ja', i18n: {} };

export const getNotice = async (env) => ({ ...EMPTY, ...(await getSetting(env, 'notice', {})) });

export async function publicNotice(env, lang) {
  const n = await getNotice(env);
  const t = n.i18n[lang] || n.i18n[n.lang];
  return n.on && t?.body ? { title: t.title, body: t.body } : {};
}

export async function saveNotice(env, body) {
  const lang = LANGS.includes(body.lang) ? body.lang : 'ja';
  const title = clean(body.title, 100);
  const text = String(body.body || '').replace(/\r/g, '').trim().slice(0, 1500);
  const on = !!body.on;
  if (on && !text) fail(400, 'bad_input');
  const old = await getNotice(env);
  const source = { title, body: text };
  const same = old.lang === lang && old.i18n[lang]?.title === title && old.i18n[lang]?.body === text;
  const i18n = same ? old.i18n : { [lang]: source };
  const failed = [];
  if (text) {
    // 没变化时只补翻之前失败的语言
    await Promise.all(LANGS.filter((l) => !i18n[l]).map(async (l) => {
      try {
        const t = await translateOne(env, lang, l, title || 'お知らせ', text);
        i18n[l] = { title: title ? t.title : '', body: t.body };
      } catch (e) {
        console.log(`notice ${l}: ${e.message}`);
        failed.push(l);
      }
    }));
  }
  await setSetting(env, 'notice', { on, lang, i18n, updated: now() });
  return { ok: true, failed };
}
