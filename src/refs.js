// 正文里引用已发表的新闻：单独一行写 [[#编号]]，读者看到的是一张引用卡片
const LINE = /^[ \t]*\[\[#(\d+)\]\][ \t]*$/;
const MAX_REFS = 10;

export const stripRefs = (body) => String(body || '').split('\n').filter((l) => !LINE.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();

export const refIds = (body) => [...new Set(String(body || '').split('\n').map((l) => Number(LINE.exec(l)?.[1])).filter((n) => n > 0))].slice(0, MAX_REFS);

// 翻译时 AI 不碰引用标记；译完按“第几个段落后面”放回原处
export function keepRefs(source, translated) {
  const marks = [];
  let seen = 0;
  for (const l of String(source || '').split('\n')) {
    if (LINE.test(l)) marks.push({ at: seen, line: l.trim() });
    else if (l.trim()) seen++;
  }
  if (!marks.length) return translated;
  const out = [];
  let n = 0;
  const flush = () => { while (marks.length && marks[0].at <= n) out.push(marks.shift().line); };
  flush();
  for (const l of stripRefs(translated).split('\n')) {
    out.push(l);
    if (l.trim()) { n++; flush(); }
  }
  return [...out, ...marks.map((m) => m.line)].join('\n');
}
