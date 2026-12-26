# TGT_MANAGEMENT — 상품·요금 등록 기능 구현 프롬프트

아래 "프롬프트 본문"을 TGT_MANAGEMENT 프로젝트의 Claude Code 세션에 그대로 붙여 넣으세요.
함께 첨부할 파일 2개: `docs/product-registration-spec.md`(필드 정의 전체), **`docs/product-inbox-contract.md`(홈페이지로 보내는 형식 — 꼭 필요)**.

---

## 프롬프트 본문

당신은 (주)더골프트렌드의 내부 관리 시스템 **TGT_MANAGEMENT** 에 **골프여행 상품 등록**과 **요금 항목 등록** 기능을 구현합니다. 기존 홈페이지(thegolftrend.co.kr)의 관리자 패널이 쓰는 상품·요금 구조를 기준으로 하되, 이 프로젝트의 기존 구조와 규칙을 우선합니다. 한국어로 소통하고, 전문 용어는 풀어 쓰고, 결론을 먼저 말합니다.

### 0. 먼저 할 일 (코드를 쓰기 전에, 읽기 전용)
1. 이 프로젝트의 기술 스택·폴더 구조·DB(스키마·RLS)·인증·UI 컴포넌트·테스트 방법을 조사해 **5줄 이내로 요약**하세요. (이미 상품·요금 관련 테이블이나 화면이 있으면 그 목록도.)
2. 아래 "결정이 필요한 질문"에 대한 **추천안**을 붙여 한 번에 물어보세요. 답을 받기 전에는 DB 스키마 변경·새 외부 서비스·배포 방식 변경을 하지 않습니다.
   - (결정됨) 홈페이지 연동은 **상품 수신함 방식**입니다. 같은 Supabase 프로젝트의 `tgt_product_inbox`에 보내고, 홈페이지 관리자가 승인해 가져갑니다(§1-D). `kundo_site_state`에는 직접 쓰지 않습니다.
   - Q1. 이 시스템 사용자가 로그인하는 계정이 홈페이지의 `tgt_admins`에 등록된 관리자(2단계 인증)인가요? 아니라면 누가 [홈페이지로 보내기]를 누르게 할지 정해야 합니다.
   - Q2. 상품·요금을 **정규화 테이블**(상품 / 요금 항목 / 요일별·공휴일 요금 …)로 둘까요, **JSONB 한 덩어리**로 둘까요? (추천: 상품·요금 항목은 테이블, 서식 문구·일정은 JSONB)
   - Q3. 카드 가격(`from`)과 요금 항목 판매가를 **자동 연동**(카드 가격 = 노출 요금 항목 중 최저 판매가)할까요, 현재처럼 **따로 입력**할까요?
   - Q4. 이 시스템에서 저장할 때마다 **자동으로 보낼까요**, [홈페이지로 보내기] 버튼을 눌렀을 때만 보낼까요? (추천: 버튼 — 작성 중인 상품이 수신함에 쌓이지 않음)

### 1. 만들 것 (범위)
**A. 상품 등록·수정 화면**
- 권역 선택(국내 6·해외 11) → 상품 목록(드래그로 순서 변경) → 상품 편집.
- 편집은 **상품 카드에 보이는 순서**로 섹션을 나눕니다: ① 카드 이미지·리본 ② 제목 영역(지역명·제목·제목보조·요약 설명) ③ 기본 정보 박스(최소 인원·항공 포함 여부·기간·박수·출발 지역·숙소 위치·항공 발권) ④ 라운드·숙박·식사·이동 시간 ⑤ 체크포인트·카드 태그 ⑥ 카드 가격(최저가·정가·"~부터"·별도 문의) ⑦ 노출·분류(추천 판매 시기·시즌·노출 여부·EDITOR'S PICK) ⑧ 상세 공통 정보(공통 요금·포함/불포함·안내·예약 규정·추가 요금·일정·갤러리·연락처·위치 링크).
- **우측(또는 하단)에 상품 카드 실시간 미리보기**: 입력 즉시 카드가 어떻게 보이는지 확인. 값이 없는 박스·줄은 만들지 않습니다(§4 규칙).
- 국내 권역 상품은 해외 전용 입력(항공 포함 여부·항공 발권·비행시간·출발 공항·항공 패턴·항공편)을 **숨기고**, 이동 시간 라벨을 "숙소→골프장"으로 바꿉니다.
- 상품 복제, 숨김(`visible=false`)/자동(추천 시기 만료 시 숨김)/항상 노출, 삭제(확인 2단계).

**B. 요금 항목 등록 (상품 하나에 여러 개)**
- 항목 추가·복제·삭제·숨김·드래그 순서·"위에 구분선".
- 항상 보이는 값: 대표 문구(서식 가능)+박스 색+음영, 박수(복수), 표시할 월(복수), 강조 태그(복수), 판매가·정가(각각 통화·"~부터"), 팝업 노출(상품 전체에서 최대 6개).
- 접이식: 인원·라운드·숙박·식사 / 항공정보(해외만) / 출발 요일별 요금·특정일 지정·공휴일 지정 요금 / 포함·불포함·참고사항 / 일정 요약 타임라인.
- **상속 규칙**: 요금 항목의 일부 칸은 비워 두면 상품 공통값을 그대로 씁니다(복사 아님, 표시할 때 참조). 각 칸 아래에 "비우면 공통값: …" 안내를 보여 주고, 직접 입력하면 "공통과 같음/다름" 상태를 표시합니다. 상속 대상은 §3 표 참조.

**C. 검증·저장**
- 자동 저장(변경 후 짧은 지연) + "저장됨/저장 실패" 표시, 실패 시 입력을 잃지 않게 재시도.
- 여러 탭·여러 사람이 동시에 편집해도 **다른 상품끼리는 서로 덮어쓰지 않게**(상품 단위 저장 또는 낙관적 동시성). 같은 상품을 동시에 고치면 마지막 저장이 이기되 경고를 보여 주세요.
- 서식 HTML은 허용 태그만 남기는 소독을 거쳐 저장하고, 검색·요약에는 글자만 꺼내 씁니다.

**D. 홈페이지로 보내기 (상품 수신함)**
- 상품 화면에 [홈페이지로 보내기] 버튼. 누르면 이 시스템의 상품·요금 항목을 `product-inbox-contract.md` 형식의 `payload`로 바꿔 `tgt_product_inbox`에 upsert합니다(`source='TGT_MANAGEMENT'`, `external_id`=상품 번호, `onConflict:'source,external_id'`).
- 변환 함수는 한 파일에 모으고, **계약 문서에 있는 항목만** 넣습니다. 원가·마진·거래처·내부 메모는 절대 넣지 않습니다(홈페이지 상품 데이터는 공개됩니다). 이를 확인하는 테스트를 둡니다.
- 요금 항목마다 바뀌지 않는 번호를 `extId`로 보냅니다(다시 보낼 때 짝을 맞추는 기준).
- 보낸 뒤 수신함의 `status`를 읽어 "확인 대기 / 홈페이지에 등록됨 / 무시됨"과 마지막으로 보낸 시각을 보여 줍니다. 보낸 뒤 이 시스템에서 다시 고쳤으면 "보내지 않은 변경 있음"을 표시합니다.
- 권한 오류가 나면 "홈페이지 관리자 계정으로 로그인(2단계 인증)해야 보낼 수 있습니다"라고 알립니다. service_role 키를 브라우저 코드나 저장소에 두지 않습니다.

### 2. 반드시 지킬 원칙
1. 이 저장소/프로젝트의 기존 규칙(CLAUDE.md 등)이 있으면 그대로 따릅니다. 구조를 바꾸는 일(데이터 구조·배포 방식·새 외부 서비스)은 먼저 묻습니다.
2. **숫자·가격·일정·정보를 지어내지 않습니다.** 없는 값은 비워 두거나 "확인 필요". 화면에 보이는 값과 구조화 데이터(SEO)는 1:1로 맞춥니다.
3. 운영 데이터를 임의로 고치거나 지우지 않습니다. 기존 상품·요금 데이터가 있으면 읽기 전용 조회로 먼저 확인하고, 이관은 **되돌릴 수 있는 방식**(백업·롤백 SQL)으로 합니다. 조회 결과를 보고서에 옮겨 적지 않고 집계 숫자만 씁니다.
4. 비밀키·고객 정보·개인 이메일·전화번호를 파일·커밋·PR에 쓰지 않습니다. 사용자의 개인정보를 외부 서비스로 보내지 않습니다.
5. 새 테이블은 **RLS를 켜고 정책을 함께** 만듭니다. 관리 기능은 관리자 인증(2단계 인증 포함 여부는 기존 방식을 따름)으로만 접근합니다. 보호를 약화시키지 않습니다.
6. DB 변경은 SQL 파일로 저장소에 남기고(가능하면 `_rollback.sql`도), 적용 전·후에 읽기 전용으로 상태를 확인합니다.

### 3. 데이터 스키마 (압축본 — 전체는 첨부 `product-registration-spec.md`)

**상품(`product`)**
| 그룹 | 필드 |
|---|---|
| 식별·순서 | `uid`(불변, 접두 `p_`), `category_id`(국내: gangwon·chungcheong·honam·yeongnam·capital·jeju / 해외: japan·china·mongolia·vietnam·thailand·philippines·malaysia·indonesia·laos·myanmar·guam), `sort_order` |
| 카드 제목 영역 | `title_region`, `title`, `title_sub`, `meta_desc`(서식·줄별·들여쓰기 0~2) |
| 카드 박스 | `min_people`(숫자만이면 "N인 이상"), `airfare_included`(''\|included\|excluded, 해외만), `nights`(예 "2박 3일"), `stay_nights`(`[{n:'3박'}]` 복수), `dep_region`(+ 출발 공항 배열), `lodge_location`(outside\|inside\|golftel\|none), `ticket_service`(none\|service, 해외만) |
| 카드 meta | `rounds`, `stay`, `meals`, `flight_time`(해외만), `transfer_time`(해외=공항→호텔, 국내=숙소→골프장), `hotel_to_golf_time`, `meta_wide{rounds,stay,meals,flightTime,transferTime,hotelToGolf}`(각각 "한 줄로") |
| 카드 문구 | `checkpoint1`(체크포인트1-주의사항, 서식·박스색, 카드에서 태그 **아래**), `checkpoint2`(체크포인트2-참고사항, 서식·박스색, 카드에서 태그 **위**), `card_tags[1..10]`{html, bg, style} |
| 카드 가격 | `from`, `from_currency`, `from_label`(~부터), `from_original`(정가), `price_inquiry`, `price_inquiry_text`, `from_day`, `from_start`, `from_end` |
| 카드 이미지 | `title_media{type:image\|video,url}`, `prep_overlay`, `prep_overlay_text`, `card_labels[]{url,active,corner:tl\|tr\|bl\|br,outside}`(기본 리본 11종, 등급은 하나만) |
| 노출 | `visible`(true\|false\|null=추천 시기 만료 시 자동 숨김), `months[]`(1~12), `season_tags[]`(spring·summer·fall·winter·hasummer·dongwinter), `editors_pick`, `editors_pick_popup`, `link_url` |
| 상세 공통 | `common_day_prices`, `common_day_dates`, `common_holiday_prices`, `common_included`, `common_not_included`, `common_precautions`, `notes`, `schedule_overview`, `schedule_note`, `booking_policy`, `extra_fees[]`, `schedule`(+추가 그룹·순서), `calendar_mode`(none\|daily\|auto), `gallery`·`gallery_config`·`extra_galleries`·`video_gallery`·`pkg_poster`, `loc_links{stay,golf,food,sight}`, `contact{phone,kakaoChannel,kakaoFriend}`, `labels`(공통 항공·박수·출발 요일) |

**요금 항목(`price_entry`, 상품당 N개, `sort_order`)**
`hidden`, `divider_before`, `headline`(서식)+`headline_bg`+`headline_shadow`, `stay_nights[]`, `show_months`(예 "1,2,12"), `emphasis[]`(일반·실속·특가 (기간한정)·특가 (하계)·특가 (동계)·특가 (긴급)), `sale_price`+`sale_currency`+`sale_from_label`, `original_price`+`original_currency`+`original_from_label`, `popup`, 그리고 **상속 가능 칸**: `min_people`, `rounds`, `stay`, `meals`, `labels`{`airfare`(none\|included\|excluded), `air_pattern[]`(조조·조석·석석), `departure_airport[]`(인천1·인천2·김해·양양·무안·대구·청주·제주), `arr_airport`, `flight_no`, `departure_day[]`(월~일·월~화·월~수·월~목·화~목·일~화·금~토·매일출발·공휴일), `tee_off_times{day1..day4}`}, `day_prices[]`, `day_dates`, `holiday_prices[]`, `included`, `not_included`, `precautions`, `schedule`.
- `day_prices[]` 행: `{day, price, original, currency, months, ptype:range|single, start, end}` 또는 마커 `{kind:divider|group, title, showLine}`.
- `holiday_prices[]` 행: `{type:single|range, date, endDate, price, original, currency, show:''|local}` 또는 부제목 마커(+ `bulk`·`bulkPrice`·`bulkCurrency`: 아래 행 전체 통합 금액).
- `day_dates`: `{dates[], sep:none|br|line|month, merge, groups[{title,dates[],price,currency,original,months,days,start,end} | {kind:divider}]}`.
- 통화코드: KRW·USD·SGD·THB·VND·PHP·MYR·IDR·KHR·LAK·MMK·BND·JPY·EUR·CNY (없으면 KRW). **환율 환산 없이 입력한 금액에 단위만 붙입니다.**

**상속 표(항목 칸이 비면 → 상품 공통값 참조)**
최소 인원·라운드·숙박·식사 → 같은 이름 / 항공 포함·항공 패턴·출발 공항·도착 공항·항공편·박수·출발 요일 → 상품 `labels` / 요일별·특정일·공휴일 요금 → `common_*` / 포함·불포함·참고사항 → `common_*` / 일정 → 상품 `schedule`.

### 4. 카드·화면 규칙 (미리보기와 검증에 그대로 사용)
- 값이 비어 있으면 그 박스·줄을 **아예 만들지 않습니다**. 카드에 보이는 순서: 이미지(+준비중 덮개·리본) → 권역 · 영문 → 지역명 → 제목 + 【시기】 → 제목보조 → [👥 최소 인원][✈️ 항공][🗓 기간] → 구분선 → ⛳ 라운드·🏨 숙박·🍽 식사 → 구분선 → 🌙 박수·🛫 출발 지역·📍 숙소 위치·🎟️ 발권 → 🛫 비행시간·🚌 이동·⛳ 호텔→골프장 → (펼쳐보기) 요약 설명·체크포인트2(참고사항)·카드 태그·체크포인트1(주의사항) → 가격 + 자세히 →.
- 최소 인원이 숫자만이면 "N인 이상". 정가 > 가격이면 정가 취소선 + 할인율(%↓). 가격 대신 `price_inquiry`면 문구(기본 "별도 문의").
- 🗓 기간 박스 색: `months`가 1~11개면 월별 파스텔(글자 `#121A33`; 1 #E1C3F3 · 2 #FFC8E8 · 3 #FFE8FB · 4 #FFE9A3 · 5 #D6F3E0 · 6 #C3E1FF · 7 #A2F4F6 · 8 #BFFFD3 · 9 #F5D79B · 10 #ECB3B3 · 11 #D9AEA8 · 12 #B9C5EC), 여러 달이면 그라데이션, 0개·12개면 기본색. 제목 뒤 표기: 연속 `9~11월`, 띄엄띄엄 `3·5월`, 전체 `연중`, 시즌 이름 앞에 붙임.
- 박수 정렬: 숫자 오름차순, `장박`은 뒤. 박수는 7박·9박처럼 자유 추가.
- 요금 항목 숨김은 삭제가 아님. 팝업 노출은 상품 전체 6개 상한.
- 공휴일 외화 추가요금은 원화로 환산해 보여 줄 수 있으나(위젯 "현찰 살 때" 환율, 천원 단위 반올림), **저장은 외화 금액 그대로**입니다.

### 5. 단계별 진행 (각 단계가 끝나면 멈추고 보고)
1. **조사·질문** (§0) → 답을 받은 뒤 설계서 1쪽(테이블·화면·API) 제시, 승인 후 진행.
2. **DB**: 마이그레이션 SQL + 롤백 SQL + RLS 정책. 기존 데이터가 있으면 읽기 전용 조회로 영향 확인.
3. **상품 CRUD + 카드 미리보기** (국내/해외 분기 포함).
4. **요금 항목 CRUD** (상속 표시, 요일별·특정일·공휴일 요금, 일정 타임라인), 이어서 **홈페이지로 보내기**(§1-D).
5. **검증**: 입력 규칙, 동시 편집, 서식 소독, 빈 값일 때 박스가 안 생기는지.
6. **이관(선택)**: 홈페이지 `productOverrides` JSON → 이 시스템으로 가져오는 스크립트(드라이런 → 건수·누락 필드 리포트 → 승인 후 실행). 필드 이름 매핑을 리포트에 포함.

### 6. 테스트
- 화면은 브라우저 자동화(Playwright)로 직접 검증하고 스크린샷을 확인합니다(PC·모바일). 운영 DB에는 쓰기 요청을 보내지 않고 가짜 응답이나 개발용 DB를 씁니다.
- 필수 시나리오: 해외 상품 전체 입력 → 카드 미리보기 일치 / 국내 상품에서 항공 칸 숨김 / 요금 항목 비워 둔 칸의 상속 표시 / 요금 항목 3개 복제·순서 변경·숨김 / 공휴일 부제목 통합 금액 / 두 탭에서 서로 다른 상품 동시 수정 / 서식 문구 소독 / 홈페이지로 보낼 payload에 계약 문서 밖의 항목(원가 등)이 없는지 / 같은 상품을 두 번 보내도 수신함에 한 줄만 남는지.
- 페이지 오류(콘솔 에러) 0건.

### 7. 보고 형식
결론 먼저 → 변경 파일·DB 변경 → 테스트 결과(통과/미검증 구분) → 남은 결정 사항. 미검증 항목은 "검증 못 함"으로 솔직히 적습니다.
