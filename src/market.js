import { now, getSetting } from './util.js';

export const DEFAULT_SYMBOLS = {
  us: [['^IXIC', 'NASDAQ'], ['^GSPC', 'S&P 500'], ['NVDA', 'NVIDIA'], ['AAPL', 'Apple'], ['GOOGL', 'Google'], ['ANT', 'Anthropic']],
  jp: [['^N225', '日経平均'], ['285A.T', 'キオクシア'], ['9984.T', 'ソフトバンクG'], ['8035.T', '東京エレクトロン'], ['6758.T', 'ソニーG'], ['6857.T', 'アドバンテスト']],
  tw: [['^TWII', '加權指數'], ['2330.TW', '台積電 TSMC'], ['TSM', 'TSMC ADR'], ['2317.TW', '鴻海'], ['2454.TW', '聯發科'], ['2308.TW', '台達電']],
  cn: [['3033.HK', '恒生科技ETF'], ['0700.HK', '腾讯'], ['9988.HK', '阿里巴巴'], ['0981.HK', '中芯国际'], ['1810.HK', '小米'], ['000001.SS', '上证指数']],
};
const TTL = 5 * 60e3;

async function fetchQuote(symbol) {
  for (const host of ['query1', 'query2']) {
    try {
      const res = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=15m`, {
        headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const r = (await res.json()).chart.result[0];
      const price = r.meta.regularMarketPrice;
      const prev = r.meta.chartPreviousClose ?? r.meta.previousClose;
      const line = (r.indicators.quote[0].close || []).filter((v) => v != null).map((v) => +v.toFixed(3));
      return { price, prev, line, time: r.meta.regularMarketTime * 1000, currency: r.meta.currency };
    } catch { /* 换另一个主机 */ }
  }
  return null;
}

export async function market(env, ctx, tab) {
  const all = await getSetting(env, 'symbols', DEFAULT_SYMBOLS);
  const list = (all[tab] || all.us || []).slice(0, 12);
  const marks = list.map(() => '?').join(',');
  const { results } = list.length ? await env.DB.prepare(`SELECT * FROM quotes WHERE symbol IN (${marks})`).bind(...list.map((s) => s[0])).all() : { results: [] };
  const cache = new Map(results.map((r) => [r.symbol, r]));
  const refresh = async (symbols) => {
    await Promise.all(symbols.map(async (s) => {
      const q = await fetchQuote(s);
      // 失败时保留旧数据，仅更新时间以免频繁重试
      const row = { symbol: s, data: q ? JSON.stringify(q) : cache.get(s)?.data || 'null', updated_at: now() };
      cache.set(s, row);
      await env.DB.prepare('INSERT OR REPLACE INTO quotes(symbol,data,updated_at) VALUES(?,?,?)').bind(row.symbol, row.data, row.updated_at).run();
    }));
  };
  const missing = list.map((s) => s[0]).filter((s) => !cache.has(s));
  const stale = list.map((s) => s[0]).filter((s) => cache.has(s) && now() - cache.get(s).updated_at > TTL);
  if (missing.length) await refresh(missing);
  if (stale.length) ctx.waitUntil(refresh(stale));
  return list.map(([symbol, name]) => ({ symbol, name, quote: JSON.parse(cache.get(symbol)?.data || 'null') }));
}
