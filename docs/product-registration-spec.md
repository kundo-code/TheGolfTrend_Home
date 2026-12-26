# 상품 등록 · 요금 항목 정리 (상품 카드 노출 기준)

THE GOLF TREND 관리자 패널(`index.html`)의 **상품 카드에 노출되는 정보**를 기준으로, 상품 등록 정보와 요금 등록 항목을 모두 정리한 문서입니다. 2026-12-22 기준 코드(`productCardHTML`, `ensureExtended`, `newPriceEntry`, `priceEntryHTML`, `PE_INHERIT`)를 읽어 작성했고, 값·단위·표기는 코드에 있는 그대로입니다. 코드에서 확인하지 못한 내용은 "확인 필요"로 표시했습니다. 고객 정보·개인 정보는 들어 있지 않습니다.

> 저장 위치: Supabase `kundo_site_state`(id=1) 한 행의 `data.productOverrides[<권역id>]` 배열. 상품 하나 = 배열의 객체 하나, 배열 순서 = 화면 표시 순서. 아직 저장한 적 없는 권역은 코드의 `DEFAULT_PRODUCTS`(샘플)를 보여 줍니다.

---

## 1. 권역(카테고리) 값

| 구분 | id → 표시 이름 |
|---|---|
| 국내(`isDomesticCat`) | `gangwon` 강원권 · `chungcheong` 충청권 · `honam` 호남권 · `yeongnam` 영남권 · `capital` 수도권 · `jeju` 제주 |
| 해외 | `japan` 일본 · `china` 중국 · `mongolia` 몽골 · `vietnam` 베트남 · `thailand` 태국 · `philippines` 필리핀 · `malaysia` 말레이시아 · `indonesia` 인도네시아 · `laos` 라오스(기본 숨김) · `myanmar` 미얀마(기본 숨김) · `guam` 미국령-괌/사이판 |

국내 상품은 항공 관련 입력(항공 포함 여부·출발 공항·항공 패턴·항공편·비행시간·항공 발권 대행)이 숨겨지고, 이동 시간 라벨이 "공항→호텔" 대신 "숙소→골프장"으로 바뀝니다.

---

## 2. 상품 카드에 보이는 것 (위 → 아래) ↔ 저장 필드

| # | 카드 요소 | 필드 | 타입 · 값 | 비고 |
|---|---|---|---|---|
| 1 | 이미지(영상) | `titleMedia` | `{type:'image'\|'video', url}` \| null | 없으면 권역 대표 이미지 사용. 영상은 음소거 자동재생 |
| 2 | "상품 준비중" 덮개 | `prepOverlay`(bool), `prepOverlayText` | bool, 문자열 | 문구 비면 "상품 준비중" |
| 3 | 코너 리본(레이블 이미지) | `cardLabels[]` | `{url, active, corner:'tl'\|'tr'\|'bl'\|'br', outside}` | `active`인 것만 카드에 노출. 기본 리본 11종(아래 §5.4). 직접 올린 이미지도 가능 |
| 4 | 지역 알약·"권역 · 영문" | (권역 id에서 자동) | — | 입력 없음 |
| 5 | 제목 위 한 줄 | `titleRegion` (카드는 지역명만) | 문자열 | 비면 줄 없음 |
| 6 | 제목 | `title` + 제목 뒤 `【 시기 】` | 문자열 | 시기는 `months`·`seasonTags`에서 자동(§5.3) |
| 7 | 제목보조(인원 줄 위) | `titleSub` | 문자열 | 비면 줄 없음 |
| 8 | 👥 최소 인원 | `minPeople` | 문자열 | 숫자만이면 "N인 이상"으로 표시 |
| 9 | ✈️ 항공 포함 여부 | `airfareIncluded` | `''`\|`'included'`\|`'excluded'` | 국내 상품은 입력 숨김 |
| 10 | 🗓 기간 박스 | `nights` | 문자열(예 `2박 3일`) | 박스 색은 `months`로 결정(§5.3) |
| 11 | ⛳ 라운드 | `rounds` | 문자열(예 `2R`) | `metaWide.rounds`로 "한 줄로" |
| 12 | 🏨 숙박 | `stay` | 문자열 | `metaWide.stay` |
| 13 | 🍽 식사 | `meals` | 문자열 | `metaWide.meals` |
| 14 | 🌙 박수 박스 | `labels.stayNights` | `[{n:'3박', apt:[]}]` (복수) | 박수는 자유 추가(7박·9박…). 정렬은 숫자순, `장박`은 뒤 |
| 15 | 🛫 출발 지역 박스 | `depRegion` + `labels.departureAirport` | 문자열(쉼표로 여러 지역) + 공항 배열 | 지역을 적어야 박스 생성. 공항은 지역과 자동 짝짓기 |
| 16 | 📍 숙소 위치 박스 | `lodgeLocation` | `'outside'`\|`'inside'`\|`'golftel'`\|`'none'` | `none`이면 안 보임 |
| 17 | 🎟️ 항공 발권 서비스 | `ticketService` | `'none'`\|`'service'` | 해외만 |
| 18 | 🛫 비행시간 | `flightTime` | 문자열 | 해외만. `metaWide.flightTime` |
| 19 | 🚌 공항→호텔(국내: 숙소→골프장) | `transferTime` | 문자열 | `metaWide.transferTime` |
| 20 | ⛳ 호텔→골프장 | `hotelToGolfTime` | 문자열 | `metaWide.hotelToGolf` |
| 21 | 요약 설명(✓ 목록) | `metaDesc` | 서식 HTML 또는 일반 글, 줄마다 1줄, 들여쓰기 0~2단계 | 카드 접힘 상태에선 아래쪽, 펼치면 이동 정보 위 |
| 22 | 체크포인트2 - 참고사항 박스(카드에서 **위쪽**) | `checkpoint2`(= `commonPrecautions`, 두 값은 항상 같게 저장), 박스색 `checkpoint2Bg` | 서식 HTML | 카드에는 제목 없이 내용만 회색 박스로. 자세히 보기의 "참고사항"과 같은 값 |
| 23 | 카드 태그(최대 10) | `cardTag1`~`cardTag10`, 박스색 `cardTagBg1`~`10`, 선호 스타일 연동 `cardTagStyle1`~`10` | 서식 HTML, `#rrggbb`, 스타일 값 | 비어 있으면 저장하지 않음 |
| 24 | 체크포인트1 - 주의사항 박스(카드에서 **아래쪽**, 태그 다음) | `checkpoint1`, 박스색 `checkpoint1Bg` | 서식 HTML | 빨간 글자. 자세히 보기의 "추가 요금 안내" 아래에도 노출 |
| 25 | 가격 | `from`(숫자), `fromCurrency`, `fromLabel`(false면 "~부터" 숨김), `fromOriginal`(정가) | 숫자·통화코드·bool | 정가>가격이면 취소선+할인율(%↓) 표시. **카드 가격은 요금 항목 판매가와 별개로 직접 입력** |
| 26 | 별도 문의 | `priceInquiry`(bool), `priceInquiryText` | bool, 서식 HTML | 켜면 가격 대신 문구(기본 "별도 문의") |
| 27 | (카드에는 안 보임) 최저가 조건 | `fromDay`, `fromStart`, `fromEnd` | 요일(쉼표), 날짜 | 카드 가격의 출발 요일·적용 기간. 카드가 아니라 **자세히 보기의 요금표**에 표시됨 |
| 28 | "펼쳐보기"·"자세히 →" | (자동) | — | 요약 설명·체크포인트·태그 중 하나라도 있으면 펼쳐보기 생김 |

카드 노출 여부를 정하는 상품 단위 값: `visible`(`true` 항상 노출 / `false` 숨김 / 미지정이면 추천 시기가 지난 상품은 자동 숨김), `months`(추천 판매 시기, 1~12 복수), `seasonTags`(`spring`·`summer`·`fall`·`winter`·`hasummer`·`dongwinter` 복수).

---

## 3. 카드 외 상품 등록 정보 (상세 페이지·팝업·검색용)

| 묶음 | 필드 | 설명 |
|---|---|---|
| 식별 | `uid` | `p_<시간36진수><랜덤>` 형태의 숨은 고유번호. 상담·예약·행동 기록이 이 값으로 상품에 연결됨. **한 번 붙으면 바꾸지 않음** |
| 노출 | `editorsPick`, `editorsPickPopup`, `linkUrl` | EDITOR'S PICK 노출, 홈 진입 팝업 노출, 연결 링크 |
| 공통 가격 안내 | `commonDayPrices[]`, `commonDayDates`, `commonHolidayPrices[]` | 요금 항목이 비워 두면 쓰는 "공통" 출발 요일별·특정일·공휴일 요금(구조는 §4.5) |
| 공통 문구 | `commonIncluded`, `commonNotIncluded`, `commonPrecautions`, `notes`(공통 안내), `scheduleOverview`(상단 개요), `scheduleNote`(안내 박스), `scheduleNoteCommon`(bool, 켜면 안내 박스에 `checkpoint1`(주의사항) 값을 사용) | 서식 HTML |
| 추가 요금 안내 | `extraFees[]` | `{kind:'item', label, amount}` / `{kind:'group', title}` / `{kind:'divider', showLine}`. 기본값: ⛳️ [골프관련] 캐디피 150,000원/팀 · 카트비 100,000원/팀, 🏨 [숙박 선택 옵션] |
| 예약·결제·취소 규정 | `bookingPolicy` | 서식 HTML. 비어 있으면 국내/해외 기본 문구로 채움(국내에는 항공 표현 없음) |
| 일정 요약 타임라인 | `schedule`, `scheduleTitle`, `extraSchedules[]`, `schedGroupOrder`, `labels.teeOffTimes` | §4.6 |
| 이미지·영상 | `gallery[]`, `galleryConfig{layout:'slide'\|'thumb', autoSlide}`, `gallerySubtitle`, `extraGalleries[]`(최대 5: `{subtitle, items:[{url}]}`), `videoGallery[]`, `pkgPoster` | |
| 위치·가이드 | `locLinks{stay[],golf[],food[],sight[]}`, `locGuides[]`(`{url,name,title,size,at,lib?}`) | 국내는 카카오맵·해외는 구글맵 링크. 가이드 HTML은 비공개 저장소 + 임시 주소 |
| 연락처 | `contact{phone, kakaoChannel, kakaoFriend}` | |
| 캘린더 | `calendarMode` | `'none'`(표시 안 함) \| `'daily'`(일별 가격표) \| `'auto'`(레이블 지정값 자동) |
| 공통 레이블 | `labels` | 요금 항목이 없을 때 쓰는 항공·박수·출발 요일(§4.4와 같은 구조) |
| AI 추천 정보 | `aiInfo{...}` | 숙소·골프장 연결 `lodgeIds`·`courseIds`와 식사·인원·구성·추천 대상 등. 고객 화면에는 직접 안 보이고 AI 추천·정적 SEO 페이지에 쓰임. 구조는 `docs/ai-info-overlap.md` 참고 |

---

## 4. 요금 항목 (`priceEntries[]` — 상품 하나에 여러 개, 배열 순서 = 요금표 순서)

### 4.1 항상 보이는 값

| 필드 | 타입 | 설명 |
|---|---|---|
| `hidden` | bool | 고객 화면에서 숨김(삭제 아님) |
| `dividerBefore` | bool | 요금표에서 이 항목 위에 구분선 |
| `headline` | 서식 HTML | 대표 문구(요금표 항목 위 박스). 한 줄 입력(Enter 막음) |
| `headlineBg` | `#rrggbb` | 대표 문구 박스 색(기본 `#f6ecd4`) |
| `headlineShadow` | bool(false면 음영 없음) | |
| `labels.stayNights` | `[{n, apt[]}]` | 항목의 박수(복수) |
| `showMonths` | `"1,2,12"` 문자열 | 표시할 월(항목 하나로 통일). 미지정이면 요일별 요금 줄의 월을 합쳐 사용 |
| `emphasis` | 문자열 배열 | `일반` · `실속` · `특가 (기간한정)` · `특가 (하계)` · `특가 (동계)` · `특가 (긴급)` 복수 선택 |
| `salePrice`, `saleCurrency`, `saleFromLabel` | 숫자, 통화코드, bool | 판매가(실결제). `saleFromLabel` = "~부터" 표시 |
| `originalPrice`, `originalCurrency`, `originalFromLabel` | 숫자, 통화코드, bool | 정가(할인 전) |
| `popup` | bool | 홈 진입 팝업 노출(상품 전체에서 최대 `POPUP_MAX`=6개) |

통화코드: `KRW USD SGD THB VND PHP MYR IDR KHR LAK MMK BND JPY EUR CNY`. 값이 없으면 `KRW`. **환율 환산 없이 입력한 금액에 단위만 붙입니다.**

### 4.2 접이식: 인원 · 라운드 · 숙박 · 식사

`minPeople`, `rounds`, `stay`, `meals`, `metaWide{rounds,stay,meals}`(요금 옆 "한 줄로"). **비우면 상품 공통값(§2의 `minPeople`·`rounds`·`stay`·`meals`)을 그대로 씀.**

### 4.3 상속 규칙 (매우 중요)

요금 항목의 다음 필드는 **비워 두면 상품 공통값을 참조**합니다(복사 아님 — 표시할 때마다 참조). `PE_INHERIT` 기준:

| 요금 항목 필드 | 공통값(상품) |
|---|---|
| `minPeople` `rounds` `stay` `meals` | 같은 이름 |
| `labels.airfare` `airPattern` `departureAirport` `arrAirport` `flightNo` `stayNights` `departureDay` | `labels.*` (airfare는 `airfareIncluded` 포함 규칙 `_peCommonAirfare`) |
| `dayPrices` `dayDates` `holidayPrices` | `commonDayPrices` `commonDayDates` `commonHolidayPrices` |
| `included` `notIncluded` `precautions` | `commonIncluded` `commonNotIncluded` `commonPrecautions` |
| `schedule` + `labels.teeOffTimes` | `schedule` + `labels.teeOffTimes` |

화면 규칙: 상세 페이지는 공통 정보를 한 번만 보여 주고, 각 항목 카드에는 공통과 **다른 값만** 표시. 단 `minPeople` `rounds` `stay` `meals` `airfare` `airPattern` `departureAirport` `arrAirport` `flightNo` `stayNights`는 항목에 직접 입력했으면 공통과 같아도 항목 카드에 그대로 노출(`PE_OWN_SHOW`).

### 4.4 접이식: 항공정보 (해외만) — `labels`

| 필드 | 값 |
|---|---|
| `airfare` | `'none'`(표시 안 함) \| `'included'` \| `'excluded'` |
| `airPattern` | 배열: `조조` `조석` `석석` |
| `departureAirport` | 배열: `인천1` `인천2` `김해` `양양` `무안` `대구` `청주` `제주` |
| `arrAirport` | 문자열 |
| `flightNo` | 문자열 |
| `departureDay` | 배열: `월 화 수 목 금 토 일 월~화 월~수 월~목 화~목 일~화 금~토 매일출발 공휴일` |
| `stayNights` | `[{n:'3박', apt:[]}]` |
| `stayDuration` | 예전 단일 값(읽기만, 보존) |
| `teeOffTimes` | `{day1,day2,day3,day4}` 문자열(티오프 시간) |

### 4.5 접이식: 출발 요일별 · 특정일 · 공휴일 요금

- `dayPrices[]` — 일반 행 `{day, price, original, currency, months, ptype:'range'|'single', start, end}`(적용 기간: 기간 지정 `start~end` 또는 단일 지정 `start`). `day`는 요일 선택값(쉼표로 여러 개 가능, 토=파랑·일=빨강 자동). 표시용 행 `{kind:'divider', showLine}` · `{kind:'group', title(서식 HTML)}`로 구간을 나눔.
- `dayDates` — `{dates:['YYYY-MM-DD'…], sep:'none'|'br'|'line'|'month', merge:'', groups:[…]}`. `groups[]` 행: `{title, dates[], price, currency, original, months, days, start, end}` 또는 `{kind:'divider', showLine}`. 특정일 지정.
- `holidayPrices[]` — `{type:'single'|'range', date, endDate, price, original, currency, show:'local'|''}`(`show:'local'`이면 외화 금액을 그대로 표시, 원화 환산 안 함). 부제목 행 `{kind:'group', title, bulk, bulkPrice, bulkCurrency, bulkShow}`로 **통합 금액**(아래 행 전체에 같은 금액) 가능. 통화가 원화가 아니면 "추가요금(+)"으로 보고 **위젯의 "현찰 살 때" 환율로 원화 환산해 천원 단위 반올림**(500원 미만 버림·이상 올림)해서 표시.

### 4.6 접이식: 포함 · 불포함 · 참고사항 / 일정 요약 타임라인

- `included`, `notIncluded`, `precautions` — 서식 HTML(비우면 공통값).
- `schedule` — `{enabled, days:[{dayLabel, route, options:[{tag, flight, activity}], meals:{breakfast, lunch, dinner}}]}` + `labels.teeOffTimes`. 상품 공통은 `schedule`·`extraSchedules[]`(그룹 `{id,title,schedule,labels:{teeOffTimes}}`)·`schedGroupOrder`.

### 4.7 그 밖에 항목에 보존만 되는 값
`link`, `linkVisible`, `layout`(`'card'`\|`'hero'`), `pe.aiInfo`(AI 항목별 값). 입력칸은 없앴지만 저장된 값은 그대로 보존·적용됩니다.

---

## 5. 목록·규칙 모음

### 5.1 숙소 위치(`lodgeLocation`)
`outside` 골프장 外 숙박 · `inside` 골프장 內 숙박 · `golftel` 골프텔 or 외부숙소 · `none` 없음.

### 5.2 항공 발권(`ticketService`) · 항공 포함(`airfareIncluded`·`labels.airfare`)
`none`/`service` · `''`(미표시)/`included`/`excluded`.

### 5.3 추천 판매 시기와 기간 박스 색
- `months`가 1~11개면 월별 파스텔 색(1 `#E1C3F3` 2 `#FFC8E8` 3 `#FFE8FB` 4 `#FFE9A3` 5 `#D6F3E0` 6 `#C3E1FF` 7 `#A2F4F6` 8 `#BFFFD3` 9 `#F5D79B` 10 `#ECB3B3` 11 `#D9AEA8` 12 `#B9C5EC`, 글자 `#121A33`)이 🗓 기간 박스에 입혀지고(여러 달이면 그라데이션), 비어 있거나 12개월 모두면 기본색.
- 제목 뒤 표기: 연속된 달은 `9~11월`, 띄엄띄엄이면 `3·5월`, 12개월이면 `연중`. `seasonTags` 이름(`봄(3~4월)` 등)을 앞에 붙임.
- 추천 시기가 모두 지난 상품은 `visible`을 직접 정하지 않았다면 자동으로 목록에서 빠짐.

### 5.4 기본 코너 리본 11종(`assets/card-labels/label-N.png`)과 의미
등급(하나만 적용, 안 켜면 기본 스탠다드): 럭셔리(5)=`label-7` · 프리미엄(4)=`label-5` · 품격(3)=`label-4` · 스탠다드(2)=`label-3` · 실속+(1)=`label-2`. 상태: 신상품 `label-6` · 특가 `label-1` · 강력추천 `label-8`/추천 `label-11`(둘 중 하나) · 가격인상 `label-9`/가격인하 `label-10`(둘 중 하나). 상품이 리본을 "적용"했는지는 그 리본의 `active` 여부로 판단하며, 새 상품에는 기본 리본 11종이 모두 `active:false`로 자동 등록됩니다.

### 5.5 카드 태그 ↔ 선호 스타일
태그를 선호 스타일 카드에서 끌어다 만들면 `cardTagStyleN`에 스타일 값이 저장되고, 직접 입력한 태그라도 문구가 선호 스타일 이름과 같으면 연동된 것으로 봅니다(AI 추천이 "부합"으로 판정). `__none`이면 연동 해제.

### 5.6 서식 HTML 규칙
카드 태그·체크포인트·요약 설명·대표 문구·본문 문구는 "서식 HTML" 입니다. 서식이 없으면 일반 글자로 저장하고, 서식이 있으면 허용 태그만 남기는 소독(`sanitizeRichHTML`)을 거쳐 저장합니다. 검색·요약에는 항상 글자만 꺼내 씁니다(`richToPlain`).

### 5.7 새 상품 기본값 (`addProduct` + `newExtendedFields`)
`{title:'새 상품', from:990000, nights:'2박 3일', rounds:'2R'}` + 확장 필드(빈 갤러리·빈 `priceEntries`·`extraFees` 기본값·`calendarMode:'none'`·기본 리본 등). `ensureExtended`가 매번 누락 필드를 채웁니다(보강만 하고 사용자가 지운 기본 문구를 되살리지 않는 `*Seeded` 표시 포함).

---

## 6. 요금 항목 새로 만들 때 기본값 (`newPriceEntry`)
```js
{ hidden:false, dividerBefore:false, headline:'', link:'', linkVisible:true, layout:'card', emphasis:[],
  salePrice:0, saleCurrency:'KRW', saleFromLabel:true,
  originalPrice:0, originalCurrency:'KRW', originalFromLabel:false,
  minPeople:'', included:'', notIncluded:'', precautions:'',
  dayPrices:[], holidayPrices:[], dayDates:{dates:[],sep:'none',merge:'',groups:[]},
  labels:{ airfare:'none', airPattern:[], departureAirport:[], arrAirport:'', flightNo:'',
           stayDuration:'none', stayNights:[], departureDay:[], teeOffTimes:{day1:'',day2:'',day3:'',day4:''} },
  popup:false, schedule:{enabled:false, days:[]} }
```
(`rounds` `stay` `meals` `metaWide`는 `ensureExtended`가 빈 값으로 채웁니다.)

---

## 7. 카드 노출 기준 필수/권장 정리

- **카드가 의미 있게 보이려면**: `title`, `from`(또는 `priceInquiry`), 권역(저장 위치), `nights`, `rounds`.
- **카드에 박스로 노출되는 선택값**: 제목 위 `titleRegion`·`titleSub`, `minPeople`, `airfareIncluded`(해외), `stay`, `meals`, `labels.stayNights`, `depRegion`, `lodgeLocation`, `ticketService`(해외), `flightTime`(해외), `transferTime`, `hotelToGolfTime`, `metaDesc`, 체크포인트 2종, 카드 태그, 리본, `months`.
- **요금 항목은 카드에 직접 보이지 않습니다.** 카드의 가격은 `from` 등 상품 값이고, 요금 항목(`priceEntries`)은 "자세히 보기"의 요금표·팝업·AI 판정에 쓰입니다. 카드 가격과 요금 항목 판매가가 서로 다를 수 있으니, 새 시스템에서도 둘을 따로 둘지 합칠지 결정이 필요합니다(§8).

---

## 8. 새 시스템으로 옮길 때 결정이 필요한 점 (현재 구조의 특징)

1. **카드 가격 vs 요금 항목 판매가**: 현재는 완전히 별개 입력(자동 동기화 없음).
2. **체크포인트 1·2의 순서**: 이름과 저장 필드는 일치한다(체크포인트1-주의사항=`checkpoint1`, 체크포인트2-참고사항=`checkpoint2`). 다만 카드에서는 2가 위, 1이 아래에 나온다. (이 문서의 첫 판은 오래된 코드 주석을 옮겨 "이름이 뒤바뀌어 있다"고 잘못 적었다 — 2026-12-26 정정)
3. **상속**: 요금 항목의 빈 칸 = 공통값 참조(복사 아님). 정규화 테이블 구조에서는 "항목 값이 NULL이면 상품 값 사용" 규칙으로 구현.
4. **서식 HTML 저장**: 소독 규칙·허용 태그 목록 필요.
5. **다형 배열**: `dayPrices`·`holidayPrices`·`dayDates.groups`는 행과 표시용 마커(구분선·부제목)가 섞여 있음. 정규화하면 `kind` 컬럼으로 구분.
6. **환산 규칙**: 공휴일 외화 추가요금의 원화 환산(현찰 살 때 환율, 천원 단위 반올림)은 표시 계산이며 저장값은 외화 금액 그대로.
7. **카드 노출 규칙**: `visible` + 추천 시기 만료 자동 숨김, `months` 기반 색.
8. **uid 불변**, 배열 순서 = 표시 순서(순번 컬럼 필요).

## 9. TGT_MANAGEMENT에서 홈페이지로 보내기

상품 수신함(`tgt_product_inbox`)으로 보내고 관리자가 승인해 가져온다. 받는 항목·형식은 `docs/product-inbox-contract.md`.
