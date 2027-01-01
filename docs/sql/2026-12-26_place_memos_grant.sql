-- 숙소·골프장 관리자 메모(tgt_place_memos)의 빠진 권한 추가
-- 2026-12-05에 이 표를 만들 때 정책만 두고 표 권한을 주지 않아, 관리자가 메모를 읽거나 저장할 수 없었다(403).
-- 누가 볼 수 있는지는 그대로다: 정책 "admin all place memos"가 tgt_is_admin()(2단계 인증 포함)을 확인한다. 비로그인(anon)에는 주지 않는다.
grant select, insert, update, delete on public.tgt_place_memos to authenticated;
