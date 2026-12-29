// 周刊：每周二从上一周 AI 抓取的新闻里选 10 条重大新闻，扩写后定时发表。
// 免费版每次定时任务能做的事有限，所以一次只做一步（选稿一步，之后每步扩写一条）
import { fail, now, clean, randomHex, getSetting, setSetting } from './util.js';
import { pickWeekly, expandArticle, translateOne, LANGS } from './ai.js';
import { illustrateOne, AI_PHOTO } from './illustrate.js';
import { syncIssues } from './issues.js';
import { getPolicy } from './editorial.js';
import { insertArticle, fetchFeedText, fingerprint, similar } from './ingest.js';

export const WEEKLY_COUNT = 10;
const DAY = 864e5;
const JST = 9 * 36e5;
const EMPTY = { on: true, auto: true, hour: 12, images: true };
const QUOTA = /4006|neurons|daily free allocation/i;
const RETRY = 30 * 60e3;
const BUSY = /(Google|OpenRouter) API (429|5\d\d)/; // 备用接口暂时太忙或限流，很快再试

export const getWeeklySettings = async (env) => ({ ...EMPTY, ...(await getSetting(env, 'weekly', {})) });

// 某时刻所在那一周的周一 0 点（东京时间）
export function mondayOf(ms) {
  const day = Math.floor((ms + JST) / DAY);
  return (day - ((new Date(day * DAY).getUTCDay() + 6) % 7)) * DAY - JST;
}
const publishTime = (ms, hour) => mondayOf(ms) + DAY + hour * 36e5; // 那一周的周二

export function nextPublish(t, hour) {
  const p = publishTime(t, hour);
  return t < p ? p : publishTime(t + 7 * DAY, hour);
}

const newJob = (p) => ({ ...p, started: now(), picks: null, i: 0, ids: [], tries: 0, fails: 0, error: '', done: false, busy: 0 });

// 到时间发布「定时发布」的新闻（自己写的和周刊都走这里）
export const publishDue = (env) => env.DB.prepare("UPDATE articles SET status='published' WHERE status='scheduled' AND created_at<=?").bind(now()).run();

async function candidates(env, job) {
  const { results } = await env.DB.prepare(
    `SELECT id,category,t FROM (SELECT id,category,json_extract(i18n,'$.ja.title') t,
       ROW_NUMBER() OVER (PARTITION BY category,(created_at+${JST})/${DAY} ORDER BY views DESC, created_at DESC) n
       FROM articles WHERE origin='ai' AND status='published' AND created_at>=? AND created_at<?) WHERE n<=8 LIMIT 300`)
    .bind(job.from, job.to).all();
  return results.filter((r) => r.t);
}

async function select(env, job) {
  const list = await candidates(env, job);
  if (!list.length) { job.done = true; job.error = '这段时间没有 AI 抓取的新闻'; return; }
  const chosen = await pickWeekly(env, list, WEEKLY_COUNT + 4, await getPolicy(env));
  const byId = new Map(list.map((r) => [r.id, r]));
  const picks = [];
  const prints = [];
  const add = (r) => {
    const fp = fingerprint(r.t);
    if (picks.length >= WEEKLY_COUNT || picks.includes(r.id) || prints.some((p) => similar(p, fp, 0.45))) return;
    picks.push(r.id);
    prints.push(fp);
  };
  for (const id of chosen) if (byId.has(id)) add(byId.get(id));
  for (const r of list) add(r); // AI 给得不够时按热度补齐
  job.picks = picks;
}

async function expand(env, job) {
  const a = await env.DB.prepare('SELECT * FROM articles WHERE id=?').bind(job.picks[job.i]).first();
  if (!a) return; // 期间被删掉了
  const main = JSON.parse(a.i18n).ja;
  // 素材：这条新闻、同一周的相关报道、原网页正文
  const fp = fingerprint(main.title);
  const related = (await candidates(env, job)).filter((r) => r.id !== a.id && similar(fingerprint(r.t), fp, 0.25)).slice(0, 3);
  let material = `${main.title}\n${main.body}`;
  if (related.length) {
    const { results } = await env.DB.prepare(`SELECT i18n FROM articles WHERE id IN (${related.map(() => '?').join(',')})`).bind(...related.map((r) => r.id)).all();
    for (const r of results) { const x = JSON.parse(r.i18n).ja; material += `\n\n【関連報道】${x.title}\n${x.body}`; }
  }
  const page = await fetchFeedText(a.source_url);
  if (page) material += `\n\n【出典ページの本文】\n${page}`;
  const ja = await expandArticle(env, material, await getPolicy(env));
  const i18n = { ja };
  await Promise.all(LANGS.filter((l) => l !== 'ja').map(async (l) => { i18n[l] = await translateOne(env, 'ja', l, ja.title, ja.body); }));
  const row = await insertArticle(env, { category: 'weekly', origin: 'weekly', i18n, source_name: a.source_name, url: a.source_url, status: 'draft', created_at: job.publishAt - job.i * 1000 });
  job.ids.push(row.id);
}

// 返回 true 表示这次定时任务已经用来做周刊了
export async function weeklyStep(env, byHand = false) {
  const s = await getWeeklySettings(env);
  let job = await getSetting(env, 'weekly_job', null);
  const t = now();
  if (!job || job.done) {
    if (!s.on) return false;
    const publishAt = publishTime(t, s.hour);
    const to = mondayOf(publishAt);
    // 发表时间前 3 小时开始制作；部署晚了的话，一天内补做
    if (t < publishAt - 3 * 36e5 || t >= publishAt + DAY || job?.key === to) return false;
    // 这段时间里已经手动做出一期了，就不再自动做第二期
    if (job?.manual && job.ids.length && job.started >= publishAt - 3 * 36e5) return false;
    job = newJob({ key: to, from: to - 7 * DAY, to, publishAt });
  } else if (!s.on && !job.manual && !byHand) return false;
  if (!byHand && job.waitUntil > t && job.waitUntil <= t + RETRY) return false; // 刚报过额度用完，过半小时再试
  if (job.busy > t - 5 * 60e3) return false;
  job.busy = t;
  await setSetting(env, 'weekly_job', job);
  let worked = true;
  try {
    if (!job.picks) await select(env, job);
    else if (job.i < job.picks.length) { await expand(env, job); job.i++; job.tries = 0; }
    if (job.picks && job.i >= job.picks.length) {
      if (s.auto && job.ids.length) await env.DB.prepare(`UPDATE articles SET status='scheduled' WHERE status='draft' AND id IN (${job.ids.map(() => '?').join(',')})`).bind(...job.ids).run();
      job.done = true;
    }
    if (!job.done) job.error = '';
  } catch (e) {
    console.log(`weekly: ${e.message}`);
    worked = false;
    job.error = e.message.slice(0, 200);
    // AI 额度用完不算失败。Cloudflare 有时看板还有余额也报用完，所以每半小时再试一次，不干等到第二天
    if (QUOTA.test(e.message)) job.waitUntil = BUSY.test(e.message) ? 0 : now() + RETRY;
    else {
      job.fails++;
      // 同一条失败 3 次则跳过
      if (job.picks && ++job.tries >= 3) { job.i++; job.tries = 0; }
    }
    if (job.fails >= 50 || now() > job.started + 2 * DAY) job.done = true;
  }
  job.busy = 0;
  await setSetting(env, 'weekly_job', job);
  if (job.done && job.ids.length) await syncIssues(env); // 记下这一期的号码和收录范围
  return worked;
}

// 后台开着页面时连续做：浏览器一次要求做一步，不用等定时任务
export async function weeklyNext(env) {
  let job = await getSetting(env, 'weekly_job', null);
  const busy = !!job && !job.done && job.busy > now() - 5 * 60e3;
  if (job && !job.done && !busy) await weeklyStep(env, true);
  await publishDue(env);
  job = await getSetting(env, 'weekly_job', null);
  if (!job) return { done: true, i: 0, total: 0, made: 0, error: '' };
  return { done: job.done, busy, i: job.i, total: job.picks?.length ?? WEEKLY_COUNT, made: job.ids.length, error: clean(job.error, 200), quota: QUOTA.test(job.error) && !BUSY.test(job.error) };
}

// 周刊文章做完后，每次定时任务补一张插图。返回 true 表示这次用掉了
export async function weeklyImageStep(env) {
  if (!(await getWeeklySettings(env)).images) return false;
  const r = await illustrateOne(env);
  return r.made > 0 || (!!r.error && !QUOTA.test(r.error));
}

// 后台列出周刊里的文章（按期分组；不在任何一期的是还没发表的草稿）
async function weeklyItems(env, issues) {
  const { results } = await env.DB.prepare(`SELECT id,status,json_extract(i18n,'$.ja.title') ja,json_extract(i18n,'$."zh-Hans".title') zhs,
    json_extract(i18n,'$."zh-Hant".title') zht,json_extract(i18n,'$.en.title') en FROM articles WHERE origin='weekly' AND status<>'hidden' ORDER BY created_at DESC LIMIT 80`).all();
  const items = results.map((r) => ({ id: r.id, status: r.status, titles: { ja: r.ja, 'zh-Hans': r.zhs, 'zh-Hant': r.zht, en: r.en } }));
  const groups = [...issues].reverse().map((x) => ({ no: x.no, items: items.filter((a) => x.ids.includes(a.id)) }));
  const known = new Set(issues.flatMap((x) => x.ids));
  groups.unshift({ no: null, items: items.filter((a) => !known.has(a.id)) });
  return groups.filter((g) => g.items.length).slice(0, 4);
}

// 把周刊里的一条换成已经发布过的新闻（原样使用，不用 AI）。原来那条只是隐藏，可在新闻管理里找回
export async function replaceWeekly(env, body) {
  const old = await env.DB.prepare("SELECT * FROM articles WHERE id=? AND origin='weekly' AND status<>'hidden'").bind(Number(body.id) || 0).first();
  const src = await env.DB.prepare("SELECT * FROM articles WHERE id=? AND origin<>'weekly' AND status='published'").bind(Number(body.from) || 0).first();
  if (!old || !src) fail(404, 'not_found');
  const row = await insertArticle(env, { category: 'weekly', origin: 'weekly', i18n: {}, source_name: src.source_name, url: src.source_url, status: old.status, created_at: old.created_at });
  // 照片复制一份给周刊这条，正文和排版里引用的编号一起换掉
  const layout = await env.DB.prepare('SELECT data FROM layouts WHERE article_id=?').bind(src.id).first();
  let i18n = src.i18n;
  let figures = layout?.data || '';
  const { results: photos } = await env.DB.prepare('SELECT id FROM photos WHERE article_id=?').bind(src.id).all();
  for (const p of photos.slice(0, 20)) {
    const id = p.id.startsWith(AI_PHOTO) ? AI_PHOTO + randomHex(12) : randomHex(16);
    await env.DB.prepare('INSERT INTO photos(id,article_id,pos,mime,data,created_at) SELECT ?,?,pos,mime,data,? FROM photos WHERE id=?').bind(id, row.id, now(), p.id).run();
    i18n = i18n.replaceAll(p.id, id);
    figures = figures.replaceAll(p.id, id);
  }
  if (figures) await env.DB.prepare('INSERT INTO layouts(article_id,data) VALUES(?,?)').bind(row.id, figures).run();
  await env.DB.batch([
    env.DB.prepare('UPDATE articles SET i18n=? WHERE id=?').bind(i18n, row.id),
    env.DB.prepare("UPDATE articles SET status='hidden' WHERE id=?").bind(old.id),
  ]);
  // 期号和正在制作的任务里，用新编号顶替旧编号
  const swap = (ids) => ids.map((x) => (x === old.id ? row.id : x));
  const issues = await getSetting(env, 'weekly_issues', []);
  await setSetting(env, 'weekly_issues', issues.map((x) => ({ ...x, ids: swap(x.ids) })));
  const job = await getSetting(env, 'weekly_job', null);
  if (job?.ids.includes(old.id)) await setSetting(env, 'weekly_job', { ...job, ids: swap(job.ids) });
  return { ok: true, id: row.id };
}

export async function weeklyStatus(env) {
  const s = await getWeeklySettings(env);
  const job = await getSetting(env, 'weekly_job', null);
  const all = await syncIssues(env);
  return { ...s, groups: await weeklyItems(env, all), issues: all.map(({ ids, ...x }) => ({ ...x, count: ids.length })).reverse().slice(0, 8), next: nextPublish(now(), s.hour), job: job && { done: job.done, i: job.i, total: job.picks?.length ?? WEEKLY_COUNT, made: job.ids.length, error: clean(job.error, 200), started: job.started } };
}

export async function saveWeekly(env, body) {
  const hour = Math.min(23, Math.max(0, Math.round(Number(body.hour))));
  await setSetting(env, 'weekly', { on: !!body.on, auto: !!body.auto, images: body.images !== false, hour: Number.isFinite(hour) ? hour : EMPTY.hour });
  return { ok: true };
}

// 后台「立即生成一期」：用最近 7 天的新闻，做好马上发表
export async function runWeeklyNow(env) {
  const job = await getSetting(env, 'weekly_job', null);
  if (job && !job.done) fail(409, 'weekly_busy');
  const t = now();
  await setSetting(env, 'weekly_job', newJob({ key: null, from: t - 7 * DAY, to: t, publishAt: t, manual: true }));
  return { ok: true };
}
