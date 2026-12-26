-- 2026-12-26_place_memos_grant.sql 되돌리기. 되돌리면 관리자도 메모를 읽거나 저장할 수 없다.
revoke select, insert, update, delete on public.tgt_place_memos from authenticated;
