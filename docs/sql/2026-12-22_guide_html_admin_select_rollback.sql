-- 2026-12-22_guide_html_admin_select.sql 되돌리기 — 가이드 파일 '교체'와 '저장소 정리' 기능이 권한 오류로 멈춘다(새로 올리기·열람은 그대로).
drop policy if exists "tgt guide html admin select" on storage.objects;
