-- 고객·실시간 상담 › 고객 정보 › 엑셀 가져오기 — 관리자 전용 가져오기 함수 (Supabase에 이미 적용됨 · 여러 번 실행해도 안전)
-- 이름+연락처(숫자만 비교)가 같은 기존 고객은 건너뛰고, 새 고객만 '가져온 고객'(상태 종료, 방문 페이지 /#import)으로 추가한다.
-- (2026-12-05) 관리자 패널의 '고객 추가'(직접 등록)도 같은 함수를 쓴다: 행에 "source":"manual"이 있으면 방문 페이지 /#manual 로 저장(수집 경로 '관리자 직접 등록').
-- 되돌리기: drop function public.tgt_chat_import(jsonb);
create or replace function public.tgt_chat_import(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; v_name text; v_phone text; v_digits text; v_gender text; v_sido text; v_sgg text; v_memo text; v_page text; v_ins int := 0; v_skip int := 0; v_bad int := 0;
begin
  if not public.tgt_is_admin() then raise exception 'not_admin'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'invalid_rows'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'too_many_rows'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_name := left(btrim(coalesce(r->>'name','')), 40); v_phone := left(btrim(coalesce(r->>'phone','')), 30);
    v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
    if char_length(v_name) < 1 or char_length(v_digits) < 8 or char_length(v_digits) > 15 then v_bad := v_bad + 1; continue; end if;
    if exists (select 1 from public.tgt_chat_sessions s where btrim(s.name) = v_name and regexp_replace(s.phone, '[^0-9]', '', 'g') = v_digits) then v_skip := v_skip + 1; continue; end if;
    v_gender := nullif(btrim(coalesce(r->>'gender','')), ''); if v_gender is not null and v_gender not in ('남','여') then v_gender := null; end if;
    v_sido := nullif(left(btrim(coalesce(r->>'region_sido','')), 20), ''); v_sgg := nullif(left(btrim(coalesce(r->>'region_sigungu','')), 20), '');
    v_memo := nullif(left(btrim(coalesce(r->>'memo','')), 2000), '');
    v_page := case when r->>'source' = 'manual' then '/#manual' else '/#import' end;
    insert into public.tgt_chat_sessions (name, phone, page, consent_version, marketing_opt_in, unread_admin, gender, region_sido, region_sigungu, memo, status, closed_at, consent_at)
      values (v_name, v_phone, v_page, case when v_page = '/#manual' then 'manual' else 'import' end, coalesce((r->>'marketing') in ('true','t','1','동의'), false), 0, v_gender, v_sido, v_sgg, v_memo, '종료', now(), now());
    v_ins := v_ins + 1;
  end loop;
  return jsonb_build_object('inserted', v_ins, 'skipped', v_skip, 'invalid', v_bad);
end $$;
revoke all on function public.tgt_chat_import(jsonb) from public, anon;
grant execute on function public.tgt_chat_import(jsonb) to authenticated;
