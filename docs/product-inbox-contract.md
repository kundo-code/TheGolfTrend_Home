# 상품 수신함 — TGT_MANAGEMENT → 홈페이지 전송 형식

TGT_MANAGEMENT가 상품을 `tgt_product_inbox` 테이블에 넣으면, 홈페이지 관리자 패널 › **상품** 탭의 "📥 상품 수신함"에 나타납니다. 관리자가 확인하고 **[가져오기]**를 눌러야 홈페이지 상품이 되며, 새 상품은 항상 **비노출**로 등록됩니다.

```
TGT_MANAGEMENT ──upsert──▶ tgt_product_inbox (관리자 전용)
                                  │ 관리자 패널에서 미리보기·확인·[가져오기]
                                  ▼
                    kundo_site_state.productOverrides (홈페이지 상품, 비노출)
                                  │ 관리자가 "상품 노출"을 켬
                                  ▼
                              고객 화면
```

- Supabase 프로젝트: 홈페이지와 같은 프로젝트. 테이블 정의: `docs/sql/2026-12-26_product_inbox.sql`
- **`kundo_site_state`에 직접 쓰지 않습니다.** 관리자 패널의 저장과 충돌하고 검수 없이 공개될 수 있습니다.

## 1. 보내는 방법

```js
const { error } = await supabase.from('tgt_product_inbox').upsert({
  source: 'TGT_MANAGEMENT',        // 고정
  external_id: String(product.id), // TGT_MANAGEMENT의 상품 번호 — 같은 상품은 항상 같은 값
  category_id: 'japan',            // 권역 값(아래 §2)
  payload: { /* §3 */ }
}, { onConflict: 'source,external_id' });
```

- **권한**: `tgt_admins`에 등록된 계정으로 로그인하고 2단계 인증까지 마친 상태(aal2)에서만 됩니다. 그 밖의 계정·비로그인은 거부됩니다. 서버에서만 실행되는 코드라면 service_role 키로 넣을 수 있지만, 그 키는 브라우저 코드·저장소에 절대 두지 않습니다.
- `status`·`revision`·`imported_*`는 보내지 않습니다(보내도 무시). 읽어서 처리 상태를 보여 줄 수는 있습니다: `pending` 확인 대기 · `imported` 가져감 · `dismissed` 무시함.
- **다시 보내기**: 내용이 그대로면 아무 일도 없고, 바뀌었으면 다시 `pending`이 됩니다. 관리자 화면에는 **바뀐 항목만** 나오고, 홈페이지에서 따로 고친 항목은 기본으로 체크가 꺼져 있습니다.
- 보내지 않은 항목은 "변경 없음"입니다. 값을 지우려면 빈 문자열(`""`)이나 빈 배열(`[]`)을 보냅니다. `null`은 보내지 않은 것으로 봅니다.
- 삭제는 전달되지 않습니다. 홈페이지 상품 삭제는 관리자 패널에서 합니다.
- payload 최대 1MB. 이미지는 파일이 아니라 `https://` 주소로 보냅니다.

## 2. 권역 값 (`category_id`)
국내: `gangwon` `chungcheong` `honam` `yeongnam` `capital` `jeju` / 해외: `japan` `china` `mongolia` `vietnam` `thailand` `philippines` `malaysia` `indonesia` `laos` `myanmar` `guam`

## 3. payload 항목

`title`만 필수입니다. 이름이 정확히 같아야 하며, **표에 없는 항목은 버려지고 관리자 화면에 "반영하지 않는 값"으로 표시됩니다.** 홈페이지 상품 데이터는 누구나 읽을 수 있으므로 **원가·마진·거래처·내부 메모는 보내지 않습니다.**

형식 표시 — 글자: 일반 글자(태그 제거) · 서식: HTML 가능(위험한 태그 제거) · 수: 0 이상 숫자(쉼표 없이) · 색: `#rrggbb` · 날짜: `YYYY-MM-DD` · ✈: 해외 상품만(국내에 보내면 버림)

| 묶음 | 항목 |
|---|---|
| 제목 | `title` 글자(필수), `titleRegion` 글자, `titleSub` 글자, `metaDesc` 서식(줄마다 한 줄) |
| 이미지 | `titleMedia` `{type:"image"\|"video", url}`, `gallery` `[{url}]`, `labelKeys` 배열: 등급 하나(`luxury` `premium` `quality` `standard` `value`) + `new` `special` + (`recommend`\|`suggest`) + (`priceUp`\|`priceDown`) |
| 기본 정보 | `minPeople` 글자("4"→"4인 이상"), `nights` 글자("3박 4일"), `stayNights` `["3박"]`, `depRegion` 글자, `lodgeLocation` `outside`\|`inside`\|`golftel`\|`none`, `rounds`·`stay`·`meals` 글자, `transferTime`(해외 공항→호텔, 국내 숙소→골프장)·`hotelToGolfTime` 글자, `airfareIncluded` `""`\|`included`\|`excluded` ✈, `ticketService` `none`\|`service` ✈, `flightTime` 글자 ✈ |
| 문구 | `checkpoint1`(주의사항) 서식 + `checkpoint1Bg` 색, `checkpoint2`(참고사항) 서식 + `checkpoint2Bg` 색, `cardTags` `[{text, bg}]` 최대 10 |
| 카드 가격 | `from` 수, `fromCurrency`, `fromLabel` true/false("~부터"), `fromOriginal` 수(정가), `fromDay` 요일, `fromStart`·`fromEnd` 날짜, `priceInquiry` true/false, `priceInquiryText` 서식 |
| 시기 | `months` `[11,12]`, `seasonTags` `spring` `summer` `fall` `winter` `hasummer` `dongwinter` |
| 공통 항공·요일 | `departureAirport` 배열 ✈, `airPattern` 배열(`조조` `조석` `석석`) ✈, `arrAirport`·`flightNo` 글자 ✈, `departureDay` 요일 배열, `teeOffTimes` `{day1..day4}` |
| 공통 요금·상세 | `commonDayPrices`·`commonDayDates`·`commonHolidayPrices`(§3.2), `commonIncluded`·`commonNotIncluded`·`notes`·`scheduleOverview`·`scheduleNote`·`bookingPolicy` 서식, `extraFees` `[{kind:"item",label,amount}\|{kind:"group",title}\|{kind:"divider",showLine}]`, `schedule`(§3.3) |
| 요금 항목 | `priceEntries` 배열(§3.1) |

- 화폐: `KRW USD SGD THB VND PHP MYR IDR KHR LAK MMK BND JPY EUR CNY` (안 보내면 KRW)
- 출발 공항: `인천1 인천2 김해 양양 무안 대구 청주 제주`
- 요일: `월 화 수 목 금 토 일 월~화 월~수 월~목 화~목 일~화 금~토 매일출발 공휴일` — 배열 또는 쉼표로 연결한 글자
- `from`(카드 가격)은 요금 항목에서 자동 계산되지 않습니다. 안 보내면 카드에 0원으로 보이므로 꼭 보내거나 `priceInquiry:true`를 보냅니다.
- `bookingPolicy`·`notes`를 안 보내면 홈페이지 기본 문구가 들어갑니다(관리자 패널의 "+ 새 상품 추가"와 같음). 추가 요금(`extraFees`)은 기본 금액을 넣지 않고 비워 둡니다.

### 3.1 요금 항목 `priceEntries[]`
- **`extId`(필수)**: TGT_MANAGEMENT의 요금 항목 번호. 다시 보낼 때 이 번호로 짝을 맞춥니다. 홈페이지 공개 데이터에 남으므로 의미 없는 번호를 씁니다. 배열 순서가 요금표 순서입니다.
- `headline` 서식, `headlineBg` 색, `salePrice`·`originalPrice` 수, `saleCurrency`·`originalCurrency`, `saleFromLabel`·`originalFromLabel` true/false, `emphasis` 배열(`일반` `실속` `특가 (기간한정)` `특가 (하계)` `특가 (동계)` `특가 (긴급)`), `showMonths` `[1,2]`, `stayNights`, `hidden`, `dividerBefore`
- **비우면 상품 공통값을 쓰는 항목**: `minPeople` `rounds` `stay` `meals` `included` `notIncluded` `precautions` `dayPrices` `dayDates` `holidayPrices` `schedule` `departureDay` `teeOffTimes`, ✈ `airfare`(`none`\|`included`\|`excluded`) `airPattern` `departureAirport` `arrAirport` `flightNo`
- 목록에서 빠진 `extId`는 가져올 때 홈페이지에서도 빠집니다. 홈페이지에서 직접 추가한 항목(`extId` 없음)과 팝업 노출 설정은 유지됩니다.

### 3.2 날짜·요일 요금
- `dayPrices` / `commonDayPrices`: `[{day:"월~목", price:1290000, original:1490000, currency:"KRW", months:[11,12], ptype:"range", start:"2026-11-01", end:"2026-12-31"}]`
- `holidayPrices` / `commonHolidayPrices`: `[{type:"single", date:"2027-01-01", price:1590000}]`, 기간은 `{type:"range", date, endDate, price}`. 화폐가 원화가 아니면 "추가요금(+)"으로 표시되며 원화로 환산해 보여 줍니다(`show:"local"`이면 외화 그대로).
- `dayDates` / `commonDayDates`: `{dates:["2026-12-24"], sep:"none"|"br"|"line"|"month", groups:[{title, dates, price, original, currency, days, months, start, end}]}`
- 목록 사이에 `{kind:"group", title:"주말"}`(부제목)·`{kind:"divider", showLine:true}`(구분선)를 넣을 수 있습니다. 금액이나 날짜가 없는 행은 버립니다.

### 3.3 일정 `schedule`
`{enabled:true, days:[{dayLabel:"1일차", route:"인천-후쿠오카", options:[{tag, flight, activity}], meals:{breakfast, lunch, dinner}}]}` (모두 서식)

## 4. 보내지 않는 항목 (홈페이지 관리자 패널에서만 관리)
노출 여부, EDITOR'S PICK, 팝업 노출, AI 추천 정보(숙소·골프장 등록부), 위치·가이드 파일, 연락처, 연결 링크, 캘린더 방식, 상품 고유번호, 추가 갤러리·영상·요금 포스터.

## 5. 예시
```json
{
  "title": "예시 상품 3박4일", "titleRegion": "후쿠오카", "nights": "3박 4일", "stayNights": ["3박"], "minPeople": "4",
  "airfareIncluded": "included", "rounds": "54홀", "from": 1290000, "months": [11, 12],
  "priceEntries": [
    { "extId": "101", "headline": "주중 출발", "salePrice": 1290000, "emphasis": ["실속"], "dayPrices": [{ "day": "월~목", "price": 1290000 }] },
    { "extId": "102", "headline": "주말 출발", "salePrice": 1490000 }
  ]
}
```
(금액·상품명은 형식을 보여 주기 위한 예시입니다.)
