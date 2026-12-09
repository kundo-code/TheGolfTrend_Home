-- 2026-12-08  이용 기록(tgt_site_events) 1년 보관 후 자동 파기 + 지우기 전 "일별 지표" 요약 보관
--
-- 무엇을 하나
--  1) 방문 기록(tgt_site_events)은 1년이 지나면 매일 새벽 04:17(한국 시간) 자동으로 지운다.
--  2) 지우기 직전에, 지워지는 기록을 "날짜 · 이벤트 종류 · 상품 · 권역 · 기기 · 유입 도메인"별 건수로 집계해
--     tgt_site_events_daily에 남긴다(방문자 코드·검색 조건 등 개별 행동은 남기지 않음 → 개인 식별·행동 추적 불가한 통계값).
--  3) 연도별로 보는 뷰: tgt_site_events_yearly(연도 × 이벤트), tgt_site_events_yearly_product(연도 × 상품).
--
-- 되돌리기(롤백)는 파일 맨 아래 참고.

create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.tgt_site_events_daily (
  day           date    not null,                 -- 한국 시간 기준 날짜
  event_type    text    not null,
  product_uid   text    not null default '',
  product_cat   text    not null default '',
  travel_region text    not null default '',
  device        text    not null default '',      -- mobile / desktop (page_view의 criteria.device)
  ref           text    not null default '',      -- 유입 도메인(page_view의 criteria.ref, 80자까지)
  product_title text,
  events        integer not null default 0,       -- 그날 그 조합의 기록 건수
  sessions      integer not null default 0,       -- 그날 그 조합의 서로 다른 방문(익명 코드) 수
  primary key (day, event_type, product_uid, product_cat, travel_region, device, ref)
);
comment on table public.tgt_site_events_daily is '1년이 지나 지워진 방문 기록(tgt_site_events)의 일별 집계(통계값). 개인·세션 식별 정보 없음.';

alter table public.tgt_site_events_daily enable row level security;
drop policy if exists "admins select daily" on public.tgt_site_events_daily;
create policy "admins select daily" on public.tgt_site_events_daily for select to authenticated using (public.tgt_is_admin());
revoke all on public.tgt_site_events_daily from public, anon, authenticated;
grant select on public.tgt_site_events_daily to authenticated;

create or replace view public.tgt_site_events_yearly with (security_invoker = true) as
  select extract(year from day)::int as year, event_type,
         sum(events)::bigint as events, sum(sessions)::bigint as sessions_sum, count(distinct day)::int as days
  from public.tgt_site_events_daily group by 1, 2;

create or replace view public.tgt_site_events_yearly_product with (security_invoker = true) as
  select extract(year from day)::int as year, event_type, product_uid, max(product_title) as product_title,
         product_cat, travel_region, sum(events)::bigint as events
  from public.tgt_site_events_daily where product_uid <> '' group by 1, 2, 3, 5, 6;

revoke all on public.tgt_site_events_yearly, public.tgt_site_events_yearly_product from public, anon, authenticated;
grant select on public.tgt_site_events_yearly, public.tgt_site_events_yearly_product to authenticated;

-- 집계 + 삭제를 한 문장(한 트랜잭션)으로 — 집계는 실제로 지워진 행만 대상으로 하므로 어긋나지 않는다.
-- 기준: 한국 시간 자정 − 1년(= 하루 단위로 통째로 지우므로 일별 집계가 정확하다).
create or replace function public.tgt_site_events_purge(p_keep interval default interval '1 year')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cutoff timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul') - p_keep) at time zone 'Asia/Seoul';
  v_deleted bigint := 0;
  v_archived bigint := 0;
begin
  with del as (
    delete from public.tgt_site_events where created_at < v_cutoff
    returning created_at, session_id, event_type, product_uid, product_title, product_cat, travel_region, criteria
  ), agg as (
    select (created_at at time zone 'Asia/Seoul')::date as day, event_type,
           coalesce(product_uid, '') as product_uid, coalesce(product_cat, '') as product_cat,
           coalesce(travel_region, '') as travel_region,
           coalesce(criteria ->> 'device', '') as device, coalesce(left(criteria ->> 'ref', 80), '') as ref,
           max(product_title) as product_title, count(*)::int as events, count(distinct session_id)::int as sessions
    from del group by 1, 2, 3, 4, 5, 6, 7
  ), ins as (
    insert into public.tgt_site_events_daily as a (day, event_type, product_uid, product_cat, travel_region, device, ref, product_title, events, sessions)
    select day, event_type, product_uid, product_cat, travel_region, device, ref, product_title, events, sessions from agg
    on conflict (day, event_type, product_uid, product_cat, travel_region, device, ref)
    do update set events = a.events + excluded.events, sessions = a.sessions + excluded.sessions,
                  product_title = coalesce(excluded.product_title, a.product_title)
    returning 1
  )
  select (select count(*) from del), (select count(*) from ins) into v_deleted, v_archived;
  return jsonb_build_object('cutoff', v_cutoff, 'deleted', v_deleted, 'summary_rows_written', v_archived);
end;
$$;
revoke all on function public.tgt_site_events_purge(interval) from public, anon, authenticated;

-- 매일 04:17(한국 시간) = 19:17 UTC
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'tgt-site-events-purge';
  perform cron.schedule('tgt-site-events-purge', '17 19 * * *', $cmd$select public.tgt_site_events_purge()$cmd$);
end $$;

-- ───────── 롤백(필요할 때만 실행) ─────────
-- select cron.unschedule(jobid) from cron.job where jobname = 'tgt-site-events-purge';
-- drop function if exists public.tgt_site_events_purge(interval);
-- drop view if exists public.tgt_site_events_yearly_product, public.tgt_site_events_yearly;
-- drop table if exists public.tgt_site_events_daily;   -- 집계값이 사라지므로 주의
-- drop extension if exists pg_cron;
