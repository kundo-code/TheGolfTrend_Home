-- 2026-12-26_product_inbox.sql 되돌리기 — 수신함 테이블만 지운다(수신함에 남은 대기 상품도 함께 삭제됨).
-- 이미 홈페이지로 가져온 상품(kundo_site_state)에는 영향이 없다.
drop table if exists public.tgt_product_inbox;
drop function if exists public.tgt_product_inbox_touch();
