import { now, clean, randomHex, fail, getSetting, setSetting } from './util.js';
import { LANGS, translate } from './ai.js';

// 栏目可以在后台添加、改名、排序、隐藏、删除；“其他”是兜底栏目，不能删除
export const DEFAULT_CATEGORIES = [
  { id: 'tech', names: {"ja": "テクノロジー", "zh-Hant": "科技", "zh-Hans": "科技", "en": "Technology"}, keyword: '', region: 'ja', hidden: false, manual: false },
  { id: 'uspol', names: {"ja": "米国政治", "zh-Hant": "美股政治", "zh-Hans": "美股政治", "en": "US Politics"}, keyword: '', region: 'ja', hidden: false, manual: false },
  { id: 'jppol', names: {"ja": "日本政治", "zh-Hant": "日本政治", "zh-Hans": "日本政治", "en": "Japan Politics"}, keyword: '', region: 'ja', hidden: false, manual: false },
  { id: 'twcn', names: {"ja": "台湾・中国 政経", "zh-Hant": "台灣中國政經", "zh-Hans": "台湾中国政经", "en": "Taiwan & China"}, keyword: '', region: 'ja', hidden: false, manual: false },
  { id: 'other', names: {"ja": "その他", "zh-Hant": "其他", "zh-Hans": "其他", "en": "Other"}, keyword: '', region: 'ja', hidden: false, manual: false },
];
export const MAX_CATEGORIES = 20; // 每小时每个栏目抓一次，定时任务排得下
export const REGIONS = {
  ja: 'hl=ja&gl=JP&ceid=JP:ja',
  'zh-TW': 'hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
  'zh-CN': 'hl=zh-CN&gl=CN&ceid=CN:zh-Hans',
  en: 'hl=en-US&gl=US&ceid=US:en',
};

export const getCategories = (env) => getSetting(env, 'categories', DEFAULT_CATEGORIES);
export const activeCategories = async (env) => (await getCategories(env)).filter((c) => !c.hidden && !c.manual); // AI 会抓取的栏目

// 填了关键词的栏目，自动多一个 Google 新闻源
export const keywordSource = (c) => (c.keyword
  ? { category: c.id, name: `Google News ${c.keyword}`, url: `https://news.google.com/rss/search?q=${encodeURIComponent(c.keyword)}+when:1d&${REGIONS[c.region] || REGIONS.ja}` }
  : null);

export async function saveCategories(env, body) {
  if (!Array.isArray(body.list) || body.list.length > MAX_CATEGORIES) fail(400, 'bad_input');
  const before = await getCategories(env);
  const list = [];
  for (const raw of body.list) {
    const old = before.find((c) => c.id === raw.id);
    const id = old ? old.id : `c${randomHex(4)}`;
    if (list.some((c) => c.id === id)) continue;
    const names = Object.fromEntries(LANGS.map((l) => [l, clean(raw.names?.[l], 30)]));
    const first = LANGS.find((l) => names[l]);
    if (!first) fail(400, 'bad_input');
    const source = names.ja ? 'ja' : first;
    if (LANGS.some((l) => !names[l])) { // 没填的语言让 AI 翻译，失败就先用原名
      let tr = null;
      try { tr = await translate(env, source, names[source], names[source]); } catch (e) { console.log(e.message); }
      for (const l of LANGS) if (!names[l]) names[l] = clean(tr?.[l]?.title, 30) || names[source];
    }
    list.push({ id, names, keyword: clean(raw.keyword, 100), region: Object.hasOwn(REGIONS, raw.region) ? raw.region : 'ja', hidden: id !== 'other' && !!raw.hidden, manual: !!raw.manual });
  }
  if (!list.some((c) => c.id === 'other')) list.push(before.find((c) => c.id === 'other') || DEFAULT_CATEGORIES.at(-1));
  await setSetting(env, 'categories', list);
  // 改成“只有我投稿”的栏目，排队中还没写的稿件作废
  for (const c of list.filter((x) => x.manual)) await env.DB.prepare("UPDATE queue SET state='old', body='' WHERE category=? AND state='new'").bind(c.id).run();
  // 删掉的栏目：新闻移到“其他”，还没写的稿件作废
  for (const c of before.filter((b) => !list.some((x) => x.id === b.id))) {
    await env.DB.batch([
      env.DB.prepare("UPDATE articles SET category='other' WHERE category=?").bind(c.id),
      env.DB.prepare("UPDATE queue SET state='old', body='' WHERE category=? AND state<>'done' AND state<>'dup' AND created_at<=?").bind(c.id, now()),
    ]);
  }
  return list;
}
