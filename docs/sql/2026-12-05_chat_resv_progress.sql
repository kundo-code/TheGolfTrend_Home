-- 고객·실시간 상담 › 고객 정보: 예약 진행 상태 + 마지막 발송 메시지 기록 (Supabase에 이미 적용됨 · 여러 번 실행해도 안전)
-- resv_ver   : 예약 진행 구분 dom(국내) / ovs(해외)
-- resv_stage : 단계 키 intake(예약접수·견적의뢰) → guided([예약안내]) → deposit(예약금 입금 확인) → confirmed(예약확정·[예약확정안내]) → (해외) arrange(수배서 전달) → team(조편성 전달) → invoice(확정서·인보이스)
-- last_msgs  : 종류별 마지막으로 보낸 메시지 전문 {resv|confirm|free|notice: {text, html, form, at, noticeId}} (메시지 작성 때 불러와 이어서 씀)
-- last_sent  : 종류별 마지막 발송 시각 요약 {resv|confirm|free|notice: ISO 시각} (고객 목록 표시용)
-- 되돌리기: alter table public.tgt_chat_sessions drop column resv_ver, drop column resv_stage, drop column last_msgs, drop column last_sent;
alter table public.tgt_chat_sessions add column if not exists resv_ver text, add column if not exists resv_stage text, add column if not exists last_msgs jsonb, add column if not exists last_sent jsonb;
