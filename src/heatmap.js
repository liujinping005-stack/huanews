import { now, fail } from './util.js';

// 股市热力图。各市场的主要成分股：代码|名称|行业|市值概算（只用来决定方块大小，单位大致为十亿美元）
// 成分股或市值有较大变化时改这里
const parse = (text) => text.trim().split('\n').map((l) => { const [s, n, sec, w] = l.split('|'); return { s, n, sec, w: Number(w) }; });

export const HEATMAPS = {
  nasdaq: parse(`
NVDA|NVIDIA|tech|4500
AAPL|Apple|tech|4000
MSFT|Microsoft|tech|3600
GOOGL|Alphabet|comm|3700
AMZN|Amazon|cons|2500
AVGO|Broadcom|tech|1700
META|Meta|comm|1650
TSLA|Tesla|cons|1500
WMT|Walmart|staples|900
ASML|ASML|tech|420
NFLX|Netflix|comm|400
PLTR|Palantir|tech|430
MU|Micron|tech|320
COST|Costco|staples|380
AMD|AMD|tech|340
CSCO|Cisco|tech|300
TMUS|T-Mobile|comm|220
LIN|Linde|mat|200
PEP|PepsiCo|staples|200
LRCX|Lam Research|tech|220
AMAT|Applied Materials|tech|210
ISRG|Intuitive Surgical|health|200
APP|AppLovin|tech|230
QCOM|Qualcomm|tech|190
AMGN|Amgen|health|175
INTU|Intuit|tech|185
INTC|Intel|tech|170
KLAC|KLA|tech|160
BKNG|Booking|cons|175
TXN|Texas Instruments|tech|160
GILD|Gilead|health|155
ADBE|Adobe|tech|145
PANW|Palo Alto|tech|130
CRWD|CrowdStrike|tech|125
ADI|Analog Devices|tech|135
MELI|MercadoLibre|cons|100
PDD|PDD|cons|160
SHOP|Shopify|tech|200
ADP|ADP|ind|105
CEG|Constellation|util|110
VRTX|Vertex|health|115
SBUX|Starbucks|cons|95
CDNS|Cadence|tech|90
MRVL|Marvell|tech|75`),
  sp500: parse(`
NVDA|NVIDIA|tech|4500
AAPL|Apple|tech|4000
MSFT|Microsoft|tech|3600
GOOGL|Alphabet|comm|3700
AMZN|Amazon|cons|2500
AVGO|Broadcom|tech|1700
META|Meta|comm|1650
TSLA|Tesla|cons|1500
BRK-B|Berkshire|fin|1080
LLY|Eli Lilly|health|950
WMT|Walmart|staples|900
JPM|JPMorgan|fin|870
V|Visa|fin|670
ORCL|Oracle|tech|560
XOM|Exxon Mobil|energy|500
JNJ|J&J|health|500
MA|Mastercard|fin|510
PLTR|Palantir|tech|430
BAC|Bank of America|fin|400
ABBV|AbbVie|health|400
NFLX|Netflix|comm|400
COST|Costco|staples|380
AMD|AMD|tech|340
HD|Home Depot|cons|345
PG|P&G|staples|335
GE|GE Aerospace|ind|320
MU|Micron|tech|320
CSCO|Cisco|tech|300
UNH|UnitedHealth|health|295
KO|Coca-Cola|staples|300
CVX|Chevron|energy|300
WFC|Wells Fargo|fin|290
MS|Morgan Stanley|fin|280
IBM|IBM|tech|280
CAT|Caterpillar|ind|270
GS|Goldman Sachs|fin|270
MRK|Merck|health|260
PM|Philip Morris|staples|240
RTX|RTX|ind|245
CRM|Salesforce|tech|240
TMO|Thermo Fisher|health|215
MCD|McDonald's|cons|220
DIS|Disney|comm|200
UBER|Uber|ind|170
NEE|NextEra|util|165`),
  nikkei: parse(`
7203.T|トヨタ|cons|290
8306.T|三菱UFJ|fin|180
9984.T|ソフトバンクG|comm|170
6758.T|ソニーG|tech|155
6501.T|日立|ind|145
8316.T|三井住友FG|fin|120
9983.T|ファストリ|cons|115
7974.T|任天堂|comm|90
8035.T|東京エレクトロン|tech|100
6857.T|アドバンテスト|tech|95
8058.T|三菱商事|ind|95
6861.T|キーエンス|tech|90
8411.T|みずほFG|fin|90
9432.T|NTT|comm|90
7011.T|三菱重工|ind|85
6098.T|リクルート|ind|80
9433.T|KDDI|comm|70
8001.T|伊藤忠|ind|85
8766.T|東京海上|fin|70
8031.T|三井物産|ind|75
4063.T|信越化学|mat|60
4519.T|中外製薬|health|85
9434.T|ソフトバンク|comm|65
2914.T|JT|staples|65
7741.T|HOYA|health|52
4502.T|武田薬品|health|48
4568.T|第一三共|health|45
6503.T|三菱電機|ind|60
6981.T|村田製作所|tech|40
5803.T|フジクラ|ind|35
6702.T|富士通|tech|48
7267.T|ホンダ|cons|42
8053.T|住友商事|ind|40
6146.T|ディスコ|tech|32
6902.T|デンソー|cons|38
6367.T|ダイキン|ind|37
4578.T|大塚HD|health|30
7751.T|キヤノン|tech|27
6701.T|NEC|tech|45
4661.T|OLC|cons|32
8801.T|三井不動産|util|32
3382.T|セブン&アイ|staples|33
7012.T|川崎重工|ind|15
5401.T|日本製鉄|mat|22
5020.T|ENEOS|energy|18`),
  sse: parse(`
601288.SS|农业银行|fin|370
601398.SS|工商银行|fin|360
601939.SS|建设银行|fin|320
601857.SS|中国石油|energy|260
600519.SS|贵州茅台|staples|245
601988.SS|中国银行|fin|240
600941.SS|中国移动|comm|310
601138.SS|工业富联|tech|170
600036.SS|招商银行|fin|150
601628.SS|中国人寿|fin|160
601318.SS|中国平安|fin|160
688981.SS|中芯国际|tech|140
601899.SS|紫金矿业|mat|120
600900.SS|长江电力|util|95
601088.SS|中国神华|energy|110
688256.SS|寒武纪|tech|80
688041.SS|海光信息|tech|75
601728.SS|中国电信|comm|85
600028.SS|中国石化|energy|95
600276.SS|恒瑞医药|health|55
600030.SS|中信证券|fin|58
601166.SS|兴业银行|fin|62
603259.SS|药明康德|health|40
600309.SS|万华化学|mat|33
601668.SS|中国建筑|ind|30
600887.SS|伊利股份|staples|25
601012.SS|隆基绿能|energy|20
603501.SS|豪威集团|tech|22
600809.SS|山西汾酒|staples|32
600050.SS|中国联通|comm|23`),
  szse: parse(`
300750.SZ|宁德时代|ind|240
002594.SZ|比亚迪|cons|120
300308.SZ|中际旭创|tech|90
000333.SZ|美的集团|cons|80
000858.SZ|五粮液|staples|62
300059.SZ|东方财富|fin|52
300502.SZ|新易盛|tech|55
002475.SZ|立讯精密|tech|58
300274.SZ|阳光电源|ind|50
002371.SZ|北方华创|tech|48
300476.SZ|胜宏科技|tech|33
002415.SZ|海康威视|tech|40
300760.SZ|迈瑞医疗|health|34
000001.SZ|平安银行|fin|31
000651.SZ|格力电器|cons|32
002714.SZ|牧原股份|staples|37
000725.SZ|京东方A|tech|22
000063.SZ|中兴通讯|tech|26
300124.SZ|汇川技术|ind|28
002352.SZ|顺丰控股|ind|28
002230.SZ|科大讯飞|tech|16
000568.SZ|泸州老窖|staples|25
300498.SZ|温氏股份|staples|16
000002.SZ|万科A|util|8`),
  hsi: parse(`
0700.HK|腾讯|comm|700
9988.HK|阿里巴巴|cons|350
0005.HK|汇丰控股|fin|260
0939.HK|建设银行|fin|260
1398.HK|工商银行|fin|250
0941.HK|中国移动|comm|240
1299.HK|友邦保险|fin|110
1810.HK|小米|tech|130
3988.HK|中国银行|fin|180
0857.HK|中国石油|energy|200
0883.HK|中海油|energy|125
2318.HK|中国平安|fin|140
3690.HK|美团|cons|80
1211.HK|比亚迪股份|cons|110
0981.HK|中芯国际|tech|75
9999.HK|网易|comm|90
9618.HK|京东|cons|45
0388.HK|港交所|fin|68
2628.HK|中国人寿|fin|100
9888.HK|百度|comm|42
1024.HK|快手|comm|38
2899.HK|紫金矿业|mat|115
2388.HK|中银香港|fin|50
0016.HK|新鸿基地产|util|36
0001.HK|长和|ind|26
0002.HK|中电控股|util|22
0003.HK|煤气公司|util|17
0386.HK|中国石化|energy|90
1088.HK|中国神华|energy|100
0992.HK|联想|tech|17
9961.HK|携程|cons|48
2020.HK|安踏|cons|30
0669.HK|创科实业|ind|22
0027.HK|银河娱乐|cons|20`),
  stoxx50: parse(`
ASML.AS|ASML|tech|420
MC.PA|LVMH|cons|350
SAP.DE|SAP|tech|290
RMS.PA|Hermès|cons|260
SIE.DE|Siemens|ind|220
ITX.MC|Inditex|cons|200
OR.PA|L'Oréal|staples|230
SAN.MC|Santander|fin|170
ALV.DE|Allianz|fin|170
DTE.DE|Deutsche Telekom|comm|160
SU.PA|Schneider|ind|155
AIR.PA|Airbus|ind|180
TTE.PA|TotalEnergies|energy|140
IBE.MC|Iberdrola|util|135
BBVA.MC|BBVA|fin|130
SAF.PA|Safran|ind|145
UCG.MI|UniCredit|fin|120
SAN.PA|Sanofi|health|115
AI.PA|Air Liquide|mat|110
EL.PA|EssilorLuxottica|health|150
ABI.BR|AB InBev|staples|125
PRX.AS|Prosus|cons|140
ISP.MI|Intesa Sanpaolo|fin|115
ENR.DE|Siemens Energy|energy|110
BNP.PA|BNP Paribas|fin|100
ENEL.MI|Enel|util|105
CS.PA|AXA|fin|100
MUV2.DE|Munich Re|fin|80
RHM.DE|Rheinmetall|ind|85
INGA.AS|ING|fin|75
DG.PA|Vinci|ind|75
BN.PA|Danone|staples|55
ENI.MI|Eni|energy|55
IFX.DE|Infineon|tech|52
RACE.MI|Ferrari|cons|70
MBG.DE|Mercedes-Benz|cons|65
DBK.DE|Deutsche Bank|fin|68
DB1.DE|Deutsche Börse|fin|48
DHL.DE|DHL|ind|55
BMW.DE|BMW|cons|60
BAS.DE|BASF|mat|45
AD.AS|Ahold Delhaize|staples|36
NDA-FI.HE|Nordea|fin|58
ADYEN.AS|Adyen|fin|48
NOKIA.HE|Nokia|tech|35`),
  ftse: parse(`
AZN.L|AstraZeneca|health|280
HSBA.L|HSBC|fin|260
SHEL.L|Shell|energy|215
ULVR.L|Unilever|staples|145
RR.L|Rolls-Royce|ind|130
BATS.L|BAT|staples|120
RIO.L|Rio Tinto|mat|125
GSK.L|GSK|health|100
BP.L|BP|energy|90
BARC.L|Barclays|fin|85
BA.L|BAE Systems|ind|70
LLOY.L|Lloyds|fin|75
GLEN.L|Glencore|mat|65
NG.L|National Grid|util|75
NWG.L|NatWest|fin|68
REL.L|RELX|ind|75
LSEG.L|LSEG|fin|60
AAL.L|Anglo American|mat|45
CPG.L|Compass|cons|55
RKT.L|Reckitt|staples|52
DGE.L|Diageo|staples|50
STAN.L|Standard Chartered|fin|52
PRU.L|Prudential|fin|38
III.L|3i|fin|45
EXPN.L|Experian|ind|40
HLN.L|Haleon|health|42
TSCO.L|Tesco|staples|38
SSE.L|SSE|util|33
VOD.L|Vodafone|comm|30
IMB.L|Imperial Brands|staples|33
ANTO.L|Antofagasta|mat|38
AV.L|Aviva|fin|27
NXT.L|Next|cons|22
SGE.L|Sage|tech|14
BT-A.L|BT|comm|24
LGEN.L|Legal & General|fin|19
HLMA.L|Halma|tech|18
IAG.L|IAG|ind|26
SN.L|Smith+Nephew|health|15
FRES.L|Fresnillo|mat|30
AAF.L|Airtel Africa|comm|16
ADM.L|Admiral|fin|13
INF.L|Informa|comm|16`),
};

const TTL = 10 * 60e3;
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
const LIMIT = 48; // Workers 免费版每次请求最多 50 个外部请求

// 一次取 1 个月日线，算出 1天(c)、1周(cw，5个交易日)、1个月(cm) 的涨跌幅
const quoteOf = (r) => {
  const meta = r?.meta;
  const p = meta?.regularMarketPrice;
  if (!Number.isFinite(p)) return null;
  const offset = meta.gmtoffset || 0;
  const day = (sec) => Math.floor((sec + offset) / 86400);
  const closes = r.indicators?.quote?.[0]?.close || [];
  // 最新价所在那天之前的收盘价
  const past = (r.timestamp || []).map((t, i) => [day(t), closes[i]]).filter(([d, v]) => v > 0 && d < day(meta.regularMarketTime)).map(([, v]) => v);
  if (!past.length) return null;
  const pct = (base) => +(((p - base) / base) * 100).toFixed(2);
  return { p, c: pct(past.at(-1)), cw: pct(past.at(-5) ?? past[0]), cm: pct(meta.chartPreviousClose > 0 ? meta.chartPreviousClose : past[0]), t: (meta.regularMarketTime || 0) * 1000, cur: meta.currency };
};
async function get(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// 先按 20 只一批取；批量接口不行时再一只一只取
async function fetchAll(symbols) {
  const out = {};
  let used = 0;
  for (let i = 0; i < symbols.length; i += 20) {
    used++;
    try {
      const part = symbols.slice(i, i + 20).map(encodeURIComponent).join(',');
      const data = await get(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${part}&range=1mo&interval=1d`);
      for (const r of data.spark.result) { const q = quoteOf(r.response?.[0]); if (q) out[r.symbol] = q; }
    } catch (e) { console.log('spark', e.message); }
  }
  const rest = symbols.filter((s) => !out[s]).slice(0, LIMIT - used);
  for (let i = 0; i < rest.length; i += 6) {
    await Promise.all(rest.slice(i, i + 6).map(async (s) => {
      try {
        const data = await get(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1mo&interval=1d`);
        const q = quoteOf(data.chart.result[0]);
        if (q) out[s] = q;
      } catch (e) { console.log(s, e.message); }
    }));
  }
  return out;
}

export async function heatmap(env, ctx, id) {
  if (!Object.hasOwn(HEATMAPS, id)) fail(400, 'bad_input');
  const list = HEATMAPS[id];
  const key = `heat2:${id}`;
  const row = await env.DB.prepare('SELECT data,updated_at FROM quotes WHERE symbol=?').bind(key).first();
  const save = (data, at) => env.DB.prepare('INSERT OR REPLACE INTO quotes(symbol,data,updated_at) VALUES(?,?,?)').bind(key, data, at).run();
  let quotes = row ? JSON.parse(row.data) : {};
  const refresh = async () => {
    const fresh = await fetchAll(list.map((s) => s.s));
    // 大部分取不到时保留旧数据
    if (Object.keys(fresh).length * 2 >= list.length || !Object.keys(quotes).length) quotes = fresh;
    // 一只都没取到时 1 分钟后再试
    await save(JSON.stringify(quotes), Object.keys(fresh).length ? now() : now() - TTL + 60e3);
  };
  if (!row || (!Object.keys(quotes).length && now() - row.updated_at > TTL)) await refresh();
  else if (now() - row.updated_at > TTL) {
    await save(row.data, now()); // 先占住，避免同时刷新
    ctx.waitUntil(refresh());
  }
  const time = Math.max(0, ...Object.values(quotes).map((q) => q.t));
  return { time, stocks: list.map((s) => ({ ...s, ...quotes[s.s], t: undefined })) };
}
