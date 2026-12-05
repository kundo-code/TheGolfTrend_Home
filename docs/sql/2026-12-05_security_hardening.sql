-- 보안 점검 후속 조치 (Supabase에 적용됨 · 여러 번 실행해도 안전). 쓰기 권한 좁히기는 2026-12-05_tighten_write_policies.sql 참고
-- 1) 관리자 전용 메모 테이블: 숙소·골프장 등록부의 '고객에게는 보이지 않는' 메모를 공개 읽기인 kundo_site_state에서 분리
create table if not exists public.tgt_place_memos (
  id text primary key,
  kind text not null check (kind in ('lodge','course')),
  memo text not null,
  updated_at timestamptz not null default now()
);
alter table public.tgt_place_memos enable row level security;
drop policy if exists "admin all place memos" on public.tgt_place_memos;
create policy "admin all place memos" on public.tgt_place_memos for all to authenticated using (public.tgt_is_admin()) with check (public.tgt_is_admin());
revoke all on public.tgt_place_memos from anon;
-- (기존 메모 이전 + 공개 JSON에서 memo 제거는 배포 후 한 번 실행: 아래 'POST-DEPLOY' 블록)

-- 2) 외부에 열 필요 없는 함수의 실행 권한 회수(트리거는 실행 권한과 무관하게 동작) + 검색 경로 고정
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.tgt_booking_guard() from public, anon, authenticated;
revoke execute on function public.tgt_booking_history() from public, anon, authenticated;
revoke execute on function public.tgt_consultation_guard() from public, anon, authenticated;
alter function public.tgt_touch_updated_at() set search_path = public;

-- 3) 호텔 주변 정보 가이드: 상담 세션 토큰 확인(Edge Function guide-access 전용 · 서비스 역할만 실행)
create or replace function public.tgt_guide_token_ok(p_token text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.tgt_chat_sessions s where s.token = p_token);
$$;
revoke all on function public.tgt_guide_token_ok(text) from public, anon, authenticated;
grant execute on function public.tgt_guide_token_ok(text) to service_role;

/* POST-DEPLOY (새 index.html이 배포된 뒤에 실행)
-- (a) 메모 최종 동기화 후 공개 JSON에서 제거
insert into public.tgt_place_memos (id, kind, memo)
select p->>'id','lodge',p->>'memo' from public.kundo_site_state s, jsonb_array_elements(coalesce(s.data->'aiPlaces'->'lodges','[]'::jsonb)) p where s.id=1 and btrim(coalesce(p->>'memo',''))<>'' and coalesce(p->>'id','')<>''
union all
select p->>'id','course',p->>'memo' from public.kundo_site_state s, jsonb_array_elements(coalesce(s.data->'aiPlaces'->'courses','[]'::jsonb)) p where s.id=1 and btrim(coalesce(p->>'memo',''))<>'' and coalesce(p->>'id','')<>''
on conflict (id) do update set memo = excluded.memo, updated_at = now();
update public.kundo_site_state set data = jsonb_set(data, '{aiPlaces}',
  jsonb_build_object('lodges', (select coalesce(jsonb_agg(p - 'memo'),'[]'::jsonb) from jsonb_array_elements(coalesce(data->'aiPlaces'->'lodges','[]'::jsonb)) p),
                     'courses', (select coalesce(jsonb_agg(p - 'memo'),'[]'::jsonb) from jsonb_array_elements(coalesce(data->'aiPlaces'->'courses','[]'::jsonb)) p))) where id=1;
-- (b) 가이드 저장소를 비공개로 + 목록 조회 막기
update storage.buckets set public = false where id = 'TGT_guide-html';
drop policy if exists "tgt guide html public read" on storage.objects;
*/
