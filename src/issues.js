// 周刊的期号和收录范围。从第 0 号开始；一期里的文章全删掉后，号码让给下一次
import { getSetting, setSetting } from './util.js';
import { mondayOf } from './weekly.js';

const JST = 9 * 36e5;

export async function syncIssues(env) {
  const stored = await getSetting(env, 'weekly_issues', []);
  const job = await getSetting(env, 'weekly_job', null);
  const { results } = await env.DB.prepare("SELECT id,status,created_at FROM articles WHERE origin='weekly' ORDER BY created_at").all();
  const exists = new Set(results.map((r) => r.id));
  const issues = stored.filter((x) => x.ids.some((id) => exists.has(id)));
  const known = new Set(issues.flatMap((x) => x.ids));
  const inJob = new Set(job?.done ? job.ids : []);
  // 还没登记的文章：同一次做出来的，时间彼此只差几秒
  const groups = [];
  for (const r of results) {
    if (known.has(r.id) || (!inJob.has(r.id) && !['published', 'scheduled'].includes(r.status))) continue;
    const g = groups.at(-1);
    if (g && r.created_at - g.at <= 60e3) { g.ids.push(r.id); g.at = r.created_at; }
    else groups.push({ ids: [r.id], at: r.created_at });
  }
  for (const g of groups) {
    let meta;
    if (g.ids.some((id) => inJob.has(id))) meta = { from: job.from, to: job.to, made: job.started };
    else if ((g.at + JST) % 36e5 === 0 && new Date(g.at + JST).getUTCDay() === 2) {
      const to = mondayOf(g.at); // 周二整点发表的：收录上一周
      meta = { from: to - 7 * 864e5, to, made: g.at };
    } else meta = { from: g.at - 7 * 864e5, to: g.at, made: g.at }; // 手动生成的：往前 7 天
    issues.push({ no: issues.length ? Math.max(...issues.map((x) => x.no)) + 1 : 0, ...g, ...meta });
  }
  if (JSON.stringify(issues) !== JSON.stringify(stored)) await setSetting(env, 'weekly_issues', issues);
  return issues;
}

export async function setIssueNumber(env, body) {
  const no = Math.min(9999, Math.max(0, Math.round(Number(body.no)) || 0));
  const issues = await syncIssues(env);
  await setSetting(env, 'weekly_issues', issues.map((x) => (x.at === Number(body.at) ? { ...x, no } : x)));
  return { ok: true };
}
