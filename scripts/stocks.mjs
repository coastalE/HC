// 쉼터 > 정보 탭의 주가 데이터를 모으는 스크립트 (GitHub Actions에서 실행)
// 브라우저에서는 시세 사이트를 직접 부를 수 없어서(CORS), 여기서 받아 JSON으로 저장한다.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const OUT = process.argv[2] || "out/stocks.json";
const LIST = [
  ["^KS11", "KOSPI", "kr"],
  ["^KQ11", "KOSDAQ", "kr"],
  ["^GSPC", "S&P 500", "us"],
  ["^IXIC", "NASDAQ", "us"],
  ["^DJI", "다우존스", "us"],
  ["KRW=X", "원/달러", "fx"]
];

async function one([sym, name, grp]) {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=1mo&interval=1d";
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(sym + " HTTP " + r.status);
  const res = (await r.json()).chart.result[0];
  const m = res.meta, q = res.indicators.quote[0].close;
  const pts = res.timestamp.map((t, i) => [t, q[i]]).filter(p => p[1] != null);
  const price = m.regularMarketPrice;
  // 마지막 봉이 오늘 장이면 그 앞 봉이 전일 종가
  const day = t => new Date((t + m.gmtoffset) * 1000).toISOString().slice(0, 10);
  const last = pts[pts.length - 1];
  const prevPts = last && day(last[0]) === day(m.regularMarketTime) ? pts.slice(0, -1) : pts;
  const prev = prevPts.length ? prevPts[prevPts.length - 1][1] : m.chartPreviousClose;
  const closes = prevPts.map(p => +p[1].toFixed(2)).concat(+price.toFixed(2));
  return { sym, name, grp, price, prev, time: m.regularMarketTime, closes: closes.slice(-22) };
}

const items = [];
for (const s of LIST) {
  try { items.push(await one(s)); }
  catch (e) { console.error(e.message); items.push({ sym: s[0], name: s[1], grp: s[2], error: true }); }
}
if (items.every(i => i.error)) { console.error("모든 종목 실패: 기존 데이터 유지"); process.exit(1); }
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ updated: Math.floor(Date.now() / 1000), items }));
console.log("saved", OUT, items.map(i => i.name + "=" + (i.price ?? "x")).join(" "));
