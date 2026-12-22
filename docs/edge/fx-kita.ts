// Supabase Edge Function `fx-kita` (verify_jwt=false) — 한국무역협회 환율종합(실시간 환율) 중계
// 방문자 브라우저는 m.kita.net을 직접 읽을 수 없어(CORS) 서버에서 대신 읽어 JSON으로 돌려준다. 5분 동안 메모리에 보관해 원본 사이트 요청을 줄인다.
// 원본 표: 통화별 매매기준율·현찰 살 때·현찰 팔 때·송금 보낼 때·송금 받을 때(한국무역협회 페이지에 KB국민은행 고시값이 회차별로 올라온다).
// 값은 원본 표 숫자를 그대로 옮기고 계산·보정하지 않는다. 엔(JPY)·루피아(IDR)는 원본이 100단위 기준이라 per=100으로 알려 준다(화면에서 1단위로 나눠 쓴다).
const KITA_URL = "https://m.kita.net/cmmrcInfo/ehgtGnrlzInfo/rltmEhgt.do";
const PER: Record<string, number> = { JPY: 100, IDR: 100 };
const TTL_MS = 5 * 60 * 1000, STALE_MS = 6 * 60 * 60 * 1000;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const json = (obj: unknown, status = 200, cache = "public, max-age=120") => new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });
let cache: { at: number; data: Record<string, unknown> } | null = null;
const num = (s: string) => { const v = Number(String(s).replace(/[,\s]/g, "")); return isFinite(v) && v > 0 ? v : null; };
const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
function parse(html: string) {
  const rates: Record<string, { base: number; buy: number; sell: number; remitSend: number | null; remitRecv: number | null; per: number }> = {};
  for (const m of html.matchAll(/<tr>\s*<th class="bg-label">([\s\S]*?)<\/tr>/g)) {
    const code = /monyCd=([A-Z]{3})"/.exec(m[1])?.[1];
    if (!code) continue;
    const tds = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => strip(x[1]));
    if (tds.length < 7) continue;
    const base = num(tds[0]), buy = num(tds[3]), sell = num(tds[4]);
    if (!base || !buy || !sell || !(sell <= base && base <= buy)) continue;   // 형식이 바뀌었거나 이상한 행은 버린다
    rates[code] = { base, buy, sell, remitSend: num(tds[5]), remitRecv: num(tds[6]), per: PER[code] || 1 };
  }
  const d = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(html);
  const date = d ? `${d[1]}-${String(d[2]).padStart(2, "0")}-${String(d[3]).padStart(2, "0")}` : null;
  const round = Number(/<strong class="fw-bolder">(\d+)<\/strong>\s*회차/.exec(html)?.[1]) || null;
  return { date, round, rates };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405, "no-store");
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return json(cache.data);
  try {
    const res = await fetch(KITA_URL, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TheGolfTrendFx/1.0)", "Accept-Language": "ko-KR,ko;q=0.9" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("kita_http_" + res.status);
    const p = parse(await res.text());
    if (!p.rates.USD || p.rates.USD.base < 300 || p.rates.USD.base > 5000) throw new Error("kita_format");   // USD 한 줄이 없거나 이상하면 형식 변경으로 보고 실패 처리
    const data = { source: "한국무역협회 환율종합", bank: "KB국민은행", date: p.date, round: p.round, fetchedAt: new Date(now).toISOString(), stale: false, rates: p.rates };
    cache = { at: now, data };
    return json(data);
  } catch (e) {
    if (cache && now - cache.at < STALE_MS) return json({ ...cache.data, stale: true });
    return json({ error: String((e as Error).message || e) }, 502, "no-store");
  }
});
