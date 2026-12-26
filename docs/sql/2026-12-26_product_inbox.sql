-- TGT_MANAGEMENT → 홈페이지 상품 수신함
-- TGT_MANAGEMENT가 상품을 이 테이블에 넣으면(upsert), 홈페이지 관리자 패널 › 상품 탭의 "📥 상품 수신함"에 보이고,
-- 관리자가 확인 후 [가져오기]를 눌러야 kundo_site_state(공개 데이터)로 들어간다. 이 테이블 자체는 관리자만 읽고 쓴다(고객·비로그인 접근 불가).
--  · 같은 상품을 다시 보내면(source + external_id가 같으면) 같은 행이 갱신되고, 내용이 실제로 바뀐 경우에만 다시 '대기(pending)'로 돌아온다
--  · 홈페이지 상품·기존 테이블은 건드리지 않는다. 여러 번 실행해도 안전하다. 되돌리기: 2026-12-26_product_inbox_rollback.sql
create table if not exists public.tgt_product_inbox (
  id                uuid primary key default gen_random_uuid(),
  source            text not null default 'TGT_MANAGEMENT' check (char_length(source) between 1 and 40),
  external_id       text not null check (char_length(external_id) between 1 and 120),
  category_id       text not null check (category_id ~ '^[a-z][a-z0-9_]{1,30}$'),
  payload           jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1000000),
  status            text not null default 'pending' check (status in ('pending','imported','dismissed')),
  revision          integer not null default 1,
  imported_revision integer,
  imported_payload  jsonb,
  imported_uid      text,
  imported_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (source, external_id)
);
comment on table public.tgt_product_inbox is 'TGT_MANAGEMENT에서 보낸 상품 수신함(관리자 전용). 홈페이지 관리자 패널에서 승인하면 kundo_site_state.productOverrides로 들어간다.';
create index if not exists tgt_product_inbox_status_idx on public.tgt_product_inbox (status, updated_at desc);

-- 보내는 쪽은 상태·버전을 정할 수 없다: 새 행은 항상 '대기', 내용(payload·권역)이 바뀐 갱신만 버전을 올리고 '대기'로 되돌린다
create or replace function public.tgt_product_inbox_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.revision := 1;
    new.imported_revision := null; new.imported_payload := null; new.imported_uid := null; new.imported_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  new.id := old.id; new.source := old.source; new.external_id := old.external_id; new.created_at := old.created_at;
  if new.payload is distinct from old.payload or new.category_id is distinct from old.category_id then
    new.revision := old.revision + 1; new.status := 'pending'; new.updated_at := now();
  else
    new.revision := old.revision; new.updated_at := old.updated_at;
  end if;
  return new;
end $$;
revoke all on function public.tgt_product_inbox_touch() from public, anon, authenticated;

drop trigger if exists tgt_product_inbox_touch on public.tgt_product_inbox;
create trigger tgt_product_inbox_touch before insert or update on public.tgt_product_inbox
  for each row execute function public.tgt_product_inbox_touch();

alter table public.tgt_product_inbox enable row level security;
revoke all on public.tgt_product_inbox from anon, authenticated;
grant select, insert, update, delete on public.tgt_product_inbox to authenticated;
grant all on public.tgt_product_inbox to service_role;

drop policy if exists "tgt product inbox admin select" on public.tgt_product_inbox;
create policy "tgt product inbox admin select" on public.tgt_product_inbox for select to authenticated using ((select public.tgt_is_admin()));
drop policy if exists "tgt product inbox admin insert" on public.tgt_product_inbox;
create policy "tgt product inbox admin insert" on public.tgt_product_inbox for insert to authenticated with check ((select public.tgt_is_admin()));
drop policy if exists "tgt product inbox admin update" on public.tgt_product_inbox;
create policy "tgt product inbox admin update" on public.tgt_product_inbox for update to authenticated using ((select public.tgt_is_admin())) with check ((select public.tgt_is_admin()));
drop policy if exists "tgt product inbox admin delete" on public.tgt_product_inbox;
create policy "tgt product inbox admin delete" on public.tgt_product_inbox for delete to authenticated using ((select public.tgt_is_admin()));
