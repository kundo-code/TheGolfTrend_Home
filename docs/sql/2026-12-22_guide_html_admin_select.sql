-- 호텔 주변 정보 가이드(HTML) 보관함 — 관리자가 저장소(TGT_guide-html) 파일을 '교체(덮어쓰기)'하고 '사용하지 않는 파일 정리'를 할 수 있게
-- 관리자 전용 읽기(SELECT) 정책을 추가한다. 같은 경로에 덮어쓰는 업로드(upsert)는 INSERT·UPDATE에 더해 SELECT 권한도 필요하고,
-- 파일 목록 조회(list)도 SELECT 권한이 필요하다. 고객(anon)에게는 열지 않는다(고객은 guide-access 함수가 발급하는 5분짜리 임시 주소로만 열람).
-- 여러 번 실행해도 안전하다. 되돌리기: 2026-12-22_guide_html_admin_select_rollback.sql
drop policy if exists "tgt guide html admin select" on storage.objects;
create policy "tgt guide html admin select" on storage.objects for select to authenticated
  using (bucket_id = 'TGT_guide-html' and public.tgt_is_admin());
