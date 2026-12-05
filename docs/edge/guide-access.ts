// Supabase Edge Function `guide-access` (배포됨, verify_jwt=false) — 호텔 주변 정보 가이드(HTML) 열람용 임시 주소 발급
// 비공개 저장소(TGT_guide-html)의 파일을 '고객 정보를 등록한 상담 세션 토큰' 또는 '관리자 로그인'이 있을 때만 5분짜리 임시 주소로 열어 준다.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const BUCKET = "TGT_guide-html";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body: { path?: string; token?: string } = {};
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const path = String(body.path || "");
  if (!/^[A-Za-z0-9_\-\/.]{1,200}$/.test(path) || path.includes("..") || path.startsWith("/")) return json({ error: "bad_path" }, 400);
  const url = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const admin = createClient(url, service, { auth: { persistSession: false } });
  let ok = false, who = "";
  const auth = req.headers.get("authorization") || "";
  if (/^Bearer\s+eyJ/.test(auth)) {   // 관리자 로그인
    const u = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data } = await u.rpc("tgt_is_admin");
    if (data === true) { ok = true; who = "admin"; }
  }
  if (!ok && body.token) {            // 고객 정보를 등록한 상담 세션 토큰
    const t = String(body.token);
    if (/^[A-Za-z0-9_\-]{8,200}$/.test(t)) { const { data } = await admin.rpc("tgt_guide_token_ok", { p_token: t }); if (data === true) { ok = true; who = "visitor"; } }
  }
  if (!ok) return json({ error: "forbidden" }, 403);
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) return json({ error: "not_found" }, 404);
  return json({ url: data.signedUrl, who });
});
