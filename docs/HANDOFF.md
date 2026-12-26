# 인수인계 문서 — THE GOLF TREND (2026-12-10 기준)

3차 개발("AI 추천 & 영업 플랫폼")을 마무리하고 새 채팅에서 이어가기 위한 문서입니다. 작업 규칙은 저장소 루트 `CLAUDE.md`, 기능별 상세 설명은 `docs/` 아래 개별 문서를 보세요.
공개 저장소이므로 비밀키·고객 정보는 적지 않았습니다.

> 이 문서의 Supabase 상태(테이블 목록, 예약 작업 등)는 저장소의 SQL 파일과 이번 세션까지의 확인 결과를 기준으로 합니다. 새 작업 시작 시 읽기 전용 조회로 현재 상태를 한 번 확인하세요.

## 1. 시스템 구성

| 구성 요소 | 내용 |
|---|---|
| 홈페이지·관리자 패널 | `index.html` 단일 앱(복사본 `"THE GOLF TREND.html"`), GitHub Pages, 도메인 `thegolftrend.co.kr` (가비아 구매, `www`·`http`·옛 주소 `the-golftrend.com`은 자동 이동. 상세 `docs/deploy-custom-domain.md`) |
| 분리된 기능 코드 | `assets/live-chat.js`(방문자 실시간 상담), `admin-chat.js`(상담원), `admin-crm.js`(상담·예약·방문 지표), `admin-cust-tools.js`(고객 도구·메시지 보내기), `admin-pin.js`(관리자 PIN) |
| 데이터베이스 | Supabase `zjanojlayndtgmzohpyb` (서울 `ap-northeast-2`, Pro). 운영 DB 1개뿐이며 **테스트(스테이징) DB는 아직 없음** |
| 정적 SEO 페이지 | `golf/**`, `sitemap.xml`, `llms.txt` — 매일 04:00 KST GitHub Action(`.github/workflows/build-seo-pages.yml`, 사본 `docs/workflows/`)이 `scripts/build-seo-pages.js`로 생성해 `main`에 커밋. 설명 `docs/seo-static-pages.md` |
| 운영 화면 | `ops/**` → `thegolftrend.co.kr/ops/`. TGT_Management 저장소의 `scripts/build-live.sh`가 만든 파일(직접 고치지 않음). 홈페이지 관리자 로그인과 2단계 인증을 함께 쓰고, 검색에는 나오지 않게 `noindex`. 화면 코드는 공개되지만 데이터는 DB의 관리자 확인(`tgt_is_admin()`)을 거쳐야 열립니다 |
| 블로그·유튜브 수집 | 저장소 밖 Cloudflare Worker(코드 사본 `docs/worker/collector-worker.js`) → Supabase `channel_posts`. 설정 `docs/channel-collection-setup.md` |
| 엣지 함수 | 코드가 호출하는 것은 `guide-access`(호텔 가이드 HTML 임시 주소 발급, `docs/edge/guide-access.ts`) 하나입니다. 배포된 전체 목록은 이번에 조회하지 못했으니 Supabase에서 확인하세요 |
| 옛 주소 이동 사이트 | `docs/redirect-site/`(옛 주소 `the-golftrend.com`을 새 주소로 보내는 별도 배포용 파일) |
| 외부 문서 | 개인정보처리방침·이용약관은 Gamma 문서(사용자가 직접 편집). 저장소에는 붙여 넣을 문구만 있음 |

## 2. 데이터 구조

- **사이트 상태**: `kundo_site_state`(id=1) 한 행의 `data`에 상품·카테고리·설정·여행 이야기 연결 설정(`channelPostOverrides`) 등이 JSON으로 저장됩니다. 누구나 읽을 수 있으므로 **비공개 메모는 여기에 두지 않습니다**(`index.html`의 관련 주석 참고).
- **사이트 상태 저장 방식(2026-12-22 개선)**: 예전에는 저장할 때마다 탭의 '전체 설정'을 통째로 덮어써서, 오래 열어 둔 탭·다른 기기가 그 사이 등록한 숙소·골프장·상품 수정을 지울 수 있었습니다(아크로CC 등록 유실 사례). 이제 `pushSiteState()`는 ① 서버의 `updated_at`이 이 탭이 마지막으로 본 것과 다르면 서버 내용을 받아 ② 이 탭에서 바꾼 부분(상품 uid·숙소/골프장 id 단위, 나머지는 항목 단위)만 얹어 합치고 ③ `updated_at`이 그대로일 때만 조건부 저장합니다. 저장 오류·로그인 풀림·서버 상태 미수신은 화면 알림으로 알립니다(방문자 화면에는 알림 없음). 서버 상태를 받지 못한 탭은 저장하지 않습니다. 상세는 `index.html`의 `_ssMerge`·`pushSiteState`.
- **주요 테이블**(SQL 파일 기준): `channel_posts`, `kundo_leads`, `tgt_admins`, `tgt_admin_access_logs`, `tgt_admin_pin`(+log), `tgt_consultations`(+revisions), `tgt_consult_categories`, `tgt_bookings`(+status_history, imports), `tgt_departure_groups`, `tgt_partners`, `tgt_partner_contacts`, `tgt_place_memos`, `tgt_product_operating_rules`, `tgt_product_strategy`, `tgt_link_suggestions`, `tgt_chat_sessions`/`messages`/`agents`/`presence`, `tgt_site_events`, `tgt_site_events_daily`(+yearly 뷰 2개).
- **보안**: 모든 테이블 RLS. 관리자 판별은 `tgt_is_admin()`이며 2단계 인증(aal2) 필수(`docs/admin-2fa.md`, `docs/sql/2026-12-06_admin_mfa_enforce.sql`). 쓰기 정책 강화·보안 점검은 `2026-12-05_*.sql`.
- **저장소(Storage) 버킷**: 상품 미디어(`TGT_product-media`, 공개), 호텔 가이드 HTML(`TGT_guide-html`, 비공개), 예약 가져오기(`tgt-booking-imports`).
- **호텔 주변 정보 가이드(HTML) 보관함(2026-12-22)**: 올린 파일은 `kundo_site_state.data.guideLibrary`(`[{id,path,url,name,size,hash,at,updatedAt}]`)에 한 번만 등록하고, 상품(`p.locGuides[].lib`)은 보관함 항목을 가리킵니다. 같은 내용(SHA-256)의 파일은 다시 올리지 않고 불러와 연결하며, 내용이 바뀌면 '파일 교체'로 같은 저장 경로에 덮어써 연결된 모든 상품에 반영합니다. 관리자 패널의 보관함 영역에서 예전 파일 가져오기(중복 합치기)·사용하지 않는 파일 정리를 합니다·'📂 저장소 파일 전체 보기'(파일별 사용 중/보관함에만/연결 안 됨·크기 같은 파일 표시, 미리보기·삭제·보관함 등록·현재 상품에 연결)로 눈으로 확인합니다. 새 파일을 올릴 때 내용은 다르지만 이름·크기가 비슷한 파일이 있으면 확인 창(미리보기·이 파일 사용·새 내용으로 교체·그래도 새로 올리기)이 먼저 뜹니다. 덮어쓰기·목록 조회를 위해 관리자 읽기 정책 `docs/sql/2026-12-22_guide_html_admin_select.sql`(되돌리기 `_rollback`)을 적용했습니다.
- **예약 작업(pg_cron)**: `tgt-site-events-purge` — 매일 04:17 KST에 방문 기록 중 1년이 지난 원본을 일 단위 집계(`tgt_site_events_daily`)로 옮기고 지움. 관리자 상담·예약 탭의 "🗂 연도별 방문 지표"가 이 집계를 보여줌. SQL `docs/sql/2026-12-08_site_events_archive_purge.sql`(롤백 포함, 운영 적용 완료).
- **DB 변경 이력**은 `docs/sql/`의 날짜순 파일이 전부입니다(운영에 적용된 순서와 일치시키는 것이 원칙).

## 3. 개인정보·보관 정책 (요약, 상세 `docs/privacy-retention.md`)
- 상담 고객 3년 / 예약 진행 고객 5년 / 가져온 고객 5년(관리자 "보관 기간 점검"에서 사람이 확인 후 삭제, 자동 삭제 없음).
- 이용(방문) 기록 1년 자동 파기 + 집계 보관(위 pg_cron).
- 여권 정보는 정산 후 파기. 여권 동의 받기: 관리자 > 메시지 보내기 > "🛂 여권 동의 안내"(4개 동의 항목, 모두 확인된 경우에만 확인 답장 가능). 상세 `docs/passport-consent.md`. 해외 상품 상세에는 "여권 정보 및 개인정보 보호 안내"가 표시됨(국내 상품은 없음).
- 처리방침 v1.2 반영용 문구 `docs/privacy-policy-v1.2-edits.md`(3·6·13·18번). **Gamma 문서에 아직 붙여 넣지 않았다면 사용자가 해야 할 일입니다.**

## 4. 3차 개발에서 완료된 것 (큰 줄기)
- AI 골프 여행 추천(규칙 기반, 기준 `docs/ai-recommend-criteria.md`), 추천 → 상담 연결, AI 리드(`kundo_leads`).
- 상담·예약 통합 CRM(전화·카톡 빠른 기록, 예약 명단, 상품별 성과), 실시간 상담(웹 → 상담원), 고객 가져오기, 방문 지표.
- 여행 이야기(블로그·유튜브 전체 수집 + 상품 연결, 같은 종류는 카드당 하나만 표시).
- 상품 상세: 정보 박스, 호텔 가이드 HTML 다중 등록·드래그 순서, 위치·가이드/전화 문의 버튼, 한 번 터치(클릭)로 상세 이동, EDITOR'S PICK 팝업 정비.
- 공지 서식 도구(하위 서식 들여쓰기 포함), 고급 편집 화면 기본값 정리, 연결 링크(URL) 위치 이동.
- 관리자 2단계 인증, PIN, 접속 기록.
- SEO/AI 검색 대응(정적 상품 페이지, 사이트맵, `llms.txt`, 검색엔진 등록 `docs/search-engine-registration.md`, 월간 점검표 `docs/ai-visibility-monthly-checklist.md`).
- 개인정보 정책 정비(보관 기간, 이용 기록 파기, 여권 동의 안내).

## 5. 남은 일 / 확인이 필요한 것

**사용자가 해야 하는 일**
1. Gamma 개인정보처리방침에 `docs/privacy-policy-v1.2-edits.md` 반영 → 시행일·공고 다시 설정(30일 사전 공지).
2. 방침 6번(위탁 업체) 완성을 위한 확인: 발권 대행사, 현지 수배 업체(랜드사), 세무 대행, 문자 서비스, 시스템 밖 보관처, 메일 수신 — 각각 어떤 곳을 쓰는지.
3. 여권 동의 안내를 실제 상담에서 쓰기 시작(관리자 > 메시지 보내기).
4. Search Console: 사이트맵 제출 상태 확인, `/golf/`·`/golf/overseas/` "색인 생성 요청". 리포트의 `/?p=…` 항목은 구글이 다시 방문하면 정리됨(2026-12-10 조치 완료).
5. Supabase Storage 이미지 변환 사용량 재점검(오래 미뤄짐).
6. (선택) 약관 부칙 자리표시자, 시행일 문구 일관성.

**개발 쪽 후보**
- **스테이징(Staging) 환경 구축** — 다음 항목 참고.
- 테스트 자동화: 현재 저장소에 테스트가 없음. 핵심 흐름(상품 목록·상세, 상담 신청, 관리자 로그인 모의, 여행 이야기 카드) 스모크 테스트를 CI로.
- `main` 브랜치 보호(현재 보호 없음).
- `/<br>` 404(구글이 외부에서 발견한 잘못된 주소)는 사이트 쪽 원인을 찾지 못해 조치하지 않음.
- **라오스·미얀마(해외 국가, 2026-12-17 추가, 기본 숨김)**: `CATEGORIES.overseas`에 `defaultHidden:true`로 들어 있고 상품은 아직 없음. 관리자 패널 → 이미지 → 해외 국가에서 '다시 노출'하면 홈·상담 탑승권 여행지에 보임(한 번 정한 값은 `imageHiddenOverrides`에 저장). 2027 캘린더(`HCAL_DATA`)는 라오스(확인된 날짜만)·미얀마(국가 관보 공고 보도 기준)이며, 노출 전에 현지 공식 고시와 맞춰 볼 것. 환율 위젯·계산기에 킵(LAK)·짯(MMK) 추가. 날씨 위젯 지역(비엔티안·루앙프라방·양곤·만달레이)은 숨김인 동안 선택 목록에서 빠지고 '다시 노출'하면 나타남.

## 6. 스테이징 환경 계획 (논의 결과, 아직 시작 전)

목표: 운영(GitHub Pages `main`)은 그대로 두고, 운영 반영 직전 같은 조건에서 최종 검증하는 독립 환경.

핵심 판단
- 화면만 따로 배포하면 운영 DB에 쓰게 되어 위험하므로 **테스트용 Supabase 프로젝트를 함께** 만든다. 테스트 DB에는 **실제 고객·여권·상담 정보를 복사하지 않고 가짜 데이터만** 넣는다.
- **같은 파일을 두 환경에 배포**하고, 접속한 도메인에 따라 Supabase 주소/키·Worker 주소가 바뀌게 한다(현재 `index.html`에 운영 값이 하드코딩 → 환경별 설정 블록 필요, 구조 변경이므로 승인 후 진행).
- 스테이징은 `noindex` + `Disallow: /`(+가능하면 접근 제한). 매일 SEO 자동 생성은 운영 전용으로 유지.
- 외부 연동(카카오·문자 발송, 애널리틱스, 수집 Worker)은 스테이징에서 실제 고객에게 나가지 않게 끄거나 테스트용으로 분리.
- DB 변경은 스테이징에 먼저 적용 → 확인 → 운영.

권장 호스팅: Cloudflare Pages(`staging` 브랜치 → `staging.thegolftrend.co.kr`, 브랜치별 미리보기, 비밀번호 보호 가능). 대안: 스테이징용 별도 저장소 + GitHub Pages(저장소당 Pages 사이트가 하나뿐이라 같은 저장소 안에서는 불가).

단계
- 0단계(무료): `main` 보호, Playwright 점검 자동 실행, 병합 시 버전 태그(되돌리기 쉽게).
- 1단계: 스테이징 배포 주소, 접근 제한·색인 차단, 환경별 설정 블록.
- 2단계: 테스트 Supabase 프로젝트(현재 DB 구조 복제, 가짜 데이터, 관리자 계정·2단계 인증 분리).
- 3단계: "스테이징 확인 → 운영 반영" 체크리스트, DB 변경 순서 규칙. 이후 Supabase 브랜칭 등 자동화 검토.

**시작 전에 사용자 결정이 필요한 것**: ① 스테이징 주소와 도메인 DNS 관리처, ② 호스팅 방식(Cloudflare Pages 권장), ③ 테스트 Supabase 프로젝트 추가(비용은 요금 페이지에서 확인), ④ 접근 방식(비밀번호 제한 vs 색인 차단만).

## 7. 외부 서비스와 주의점
- **Cloudflare Worker**(수집): 유튜브 API 키는 Worker 쪽 비밀값. 저장소에 키를 두지 않음.
- **외부 AI 호출 없음**: 추천은 규칙 기반이고, 코드의 Gemini·ChatGPT 언급은 방문 유입 도메인 분류용입니다. 예전 Gemini API 키는 삭제됨. 새로 외부 AI를 붙이려면 먼저 상의.
- 링크 미리보기는 `allorigins.win` 프록시를 사용(OG 태그 수집).
- 카카오톡 채널 상담·챗봇 문서: `docs/kakao-channel-live-chat.md`, `docs/kanana-bot-knowledge.md`, 실시간 상담 설정 `docs/live-chat-setup.md`.
- 검색엔진·AI 검색 크롤러 정책은 `robots.txt`(AI 학습용 `GPTBot`·`ClaudeBot`만 차단, 검색용 크롤러는 허용 — 이용약관 문구와 맞춤).
- 이 환경에서는 일부 외부 호스트(환율, CDN, 날씨 API 등)가 막혀 있어 로컬 테스트 시 해당 요청은 실패해도 정상입니다.

## 8. 새 채팅 시작 체크리스트
1. `CLAUDE.md`와 이 문서를 읽는다.
2. `git fetch origin main`, 세션이 지정한 개발 브랜치에 `main`을 병합해 최신 상태로 시작.
3. Supabase 연결 확인(읽기 전용 조회 1건). 실패(`Bad Gateway`) 시 잠시 후 재시도.
4. 사용자 요청이 구조 변경이면 먼저 방향을 제안하고 승인을 받는다.
5. 작업 → Playwright 검증 → 커밋·푸시 → (요청 시) PR → ("병합해줘" 시) 병합 → 라이브 확인 → 보고.
- 환율 위젯·계산기(2026-12-22): 한국무역협회 환율종합(m.kita.net, KB국민은행 고시)의 매매기준율·현찰 살 때·현찰 팔 때를 쓴다. 방문자 브라우저가 직접 못 읽어 Supabase Edge Function `fx-kita`(verify_jwt=false, 사본 `docs/edge/fx-kita.ts`, 5분 보관)가 표를 읽어 JSON으로 준다. 엔·루피아는 원본이 100단위(per=100). 원본에 없는 통화(동·투그릭·대만달러·킵·짯)와 불러오기 실패 시에는 기존 방식(open.er-api 기준환율 + 관리자 현찰 스프레드·하나은행 참고값)으로 대신 보여 주고 '기준' 표시·안내 문구를 붙인다. 은행 간 기준환율과 15% 넘게 다른 통화는 쓰지 않는다. 달러는 계산기 창에서 따로 위쪽 패널로 보여 준다. 원본 페이지 표 구조(`th.bg-label` 행, `monyCd=`)가 바뀌면 함수가 502를 돌려주고 화면은 기존 방식으로 돌아간다.
- 숙소·골프장 등록부(2026-12-22): AI 추천 정보 ①②의 `📂 숙소/골프장 등록부 전체 보기`에서 전체 목록·연결된 상품·중복 의심(이름이 같거나 비슷한 항목)·연결 안 된 항목을 확인하고 삭제·현재 상품 연결·합치기(남길 항목의 빈 칸만 채움, 상품·요금 항목 연결 이동)를 한다. 다른 섹션과의 중복 점검 결과는 `docs/ai-info-overlap.md`.
- 상품 수신함(2026-12-26): TGT_MANAGEMENT가 `tgt_product_inbox`(관리자 전용 RLS, `docs/sql/2026-12-26_product_inbox.sql`)에 상품을 넣으면 관리자 패널 › 상품 탭의 `📥 상품 수신함`에서 미리보기·확인 후 가져온다(코드: `pib*` 함수). 새 상품은 항상 비노출, 정해진 항목(`PIB_UNITS`·`PIB_PE`)만 받고 나머지는 버린다. 다시 보낸 상품은 바뀐 항목만 체크해서 반영하며 홈페이지에서 고친 항목은 기본 해제. 상품 번호는 수신함 행 번호로 정해져(`pibUid`) 중복 등록되지 않는다. 보내는 형식: `docs/product-inbox-contract.md`.
- TGT_Management에서 보낸 값 겹치기(2026-12-26, 운영 적용 완료, PR #630. 보낸 값이 없으면 화면은 전과 같음): 운영 화면에서 "홈페이지에 반영"한 항목은 `tgt_site_publish`(공개 읽기, 정해 둔 항목만)에 들어오고 홈페이지가 읽어 겹친다(코드: `tgtPub*` 함수). 보낸 항목은 관리자 화면에서 잠긴다. 요금 항목·요금표·일정처럼 묶음으로 온 값(이름이 `_`로 시작)은 통째로 바꿔 보여 준다(2026-12-27, 보내는 쪽 DB 변경은 아직 적용 전). 규칙과 실패 시 동작: `docs/tgt-publish-overlay.md`. 테이블과 운영 화면은 TGT_Management 저장소에서 관리한다.
