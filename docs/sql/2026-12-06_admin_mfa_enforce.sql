-- 관리자 2단계 인증(TOTP) 서버 쪽 적용 — 2026-12-06
-- 규칙: 관리자 계정이 인증 앱을 '등록·확인 완료'했다면, 2단계(aal2)로 로그인한 세션만 관리자로 인정한다.
--       인증 앱을 아직 등록하지 않은 관리자는 지금처럼 비밀번호 로그인(aal1)만으로 동작한다(잠기지 않음).
-- 모든 관리자 권한(RLS 정책, 관리자 함수, 저장소 정책, guide-access)이 tgt_is_admin()을 쓰므로 이 함수 하나로 일괄 적용된다.

create or replace function public.tgt_is_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from public.tgt_admins a where a.user_id = auth.uid())
     and (
       coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
       or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
     );
$function$;

-- ── ROLLBACK (2단계 인증 서버 확인을 끄고 이전 동작으로 되돌릴 때) ──────────────────
-- create or replace function public.tgt_is_admin()
-- returns boolean language sql stable security definer set search_path to 'public'
-- as $function$
--   select exists (select 1 from public.tgt_admins a where a.user_id = auth.uid());
-- $function$;

-- ── 비상 복구: 인증 앱을 잃어버려 관리자가 로그인하지 못할 때 ─────────────────────────
-- Supabase 대시보드 SQL 편집기에서 해당 관리자 계정의 인증 앱 등록을 지운다(그러면 비밀번호만으로 로그인되고, 다시 설정하면 된다).
-- delete from auth.mfa_factors where user_id = (select id from auth.users where email = '관리자 이메일');
