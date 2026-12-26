// 상품 등록: 홈페이지에 보일 내용을 카드 순서대로 고치고, 오른쪽에 카드를 바로 보여 준다. 고치면 초안으로 자동 저장한다.
import * as db from './data.js?v=e3227b08dd';
import { DOMESTIC, OVERSEAS, RIBBONS, MONTHS, SEASONS, AIRPORTS, LODGES, SYMBOL, BLANK, ribbonUrl, ribbonNo, ribbonSort, same, catOf, isDomestic, nightsSort, discount, monthsLabel, cardHTML, clean, plain, filled, toStore, toEdit } from './card.js?v=e3227b08dd';
import { fares, newFares, fillFares, lowest } from './fares.js?v=e3227b08dd';

const TAB = crypto.randomUUID(), NIGHTS = ['1박', '2박', '3박', '4박', '5박', '6박', '장박'], PATTERN = ['조조', '조석', '석석'], DAYS = ['월', '화', '수', '목', '금', '토', '일', '월~화', '월~수', '월~목', '화~목', '일~화', '금~토', '매일출발', '공휴일'];
const PLACES = [['golf', '골프장'], ['stay', '숙소'], ['food', '맛집'], ['sight', '관광, 쇼핑']], PARTS = ['이미지', '제목', '기본 정보', '라운드·이동', '체크포인트', '가격', '노출', '상세 정보', '요금 항목'];
const TOOLS = [['bold', '<b>가</b>', '굵게'], ['c#d6293e', '<i style="color:#d6293e">가</i>', '빨간 글자'], ['c#2563eb', '<i style="color:#2563eb">가</i>', '파란 글자'], ['c#16a34a', '<i style="color:#16a34a">가</i>', '초록 글자'], ['z1.25em', '가+', '크게'], ['z.85em', '가-', '작게'], ['in', '들여쓰기', '들여쓰기'], ['off', '서식 지움', '서식 지움']];
const newDetail = () => ({ included: '', not_included: '', notes: '', booking_policy: '', schedule_overview: '', extra_fees: [], gallery: [], contact: { phone: '', kakaoChannel: '', kakaoFriend: '' }, loc_links: { golf: [], stay: [], food: [], sight: [] }, air: { pattern: [], arrive: '', flight: '', days: [] }, ...newFares() });
// 저장된 내용을 화면이 쓰는 모양으로: 없는 값은 빈 값으로 채운다.
const shape = f => { const d = Object.fromEntries(Object.entries(BLANK).map(([k, v]) => [k, structuredClone(f[k] ?? v)])), nd = newDetail(), dt = d.detail; for (const k of ['contact', 'loc_links', 'air']) dt[k] = { ...nd[k], ...dt[k] }; d.detail = fillFares({ ...nd, ...dt }); return d; };
// 처음 열었을 때(b)와 다르게 고친 항목만 모은다. 홈페이지에 있는 상품은 이것만 저장해야, 그동안 홈페이지에서 바뀐 다른 항목을 옛값으로 덮지 않는다.
const diff = (d, b) => { const o = {}; for (const k of Object.keys(BLANK)) if (k !== 'detail' && !same(d[k], b[k])) o[k] = d[k]; for (const k of Object.keys(d.detail)) if (!same(d.detail[k], b.detail[k])) (o.detail ??= {})[k] = d.detail[k]; return o; };
const over = (b, o) => ({ ...b, ...o, detail: { ...b.detail, ...o?.detail } });
const num = v => { const s = String(v).replace(/[,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : null; };

export function product({ S, esc, opt, toast, failText, entered, onStatus }) {
  let W = null, timer, open = false, sheet = false;   // W: 고치는 중인 상품 { uid, d, rev, n(고친 횟수), dirty, … }
  const $ = s => document.querySelector(s), pics = {}, src = u => pics[u] || (/^(https:|data:image\/)/.test(u || '') ? u : ''), key = () => 'tgt-draft-' + W.uid, id = p => 'p-' + p.replaceAll('.', '-');
  const at = (p, set) => { const k = p.split('.'), l = k.pop(), o = k.reduce((x, y) => x[y], W.d); if (set !== undefined) o[l] = set; return o[l]; };
  const keep = v => { try { if (v) localStorage.setItem(key(), v); else localStorage.removeItem(key()); } catch { /* 보관을 못 해도 화면의 내용은 남아 있다 */ } };

  async function start(uid, cat) {
    open = sheet = false; F.reset();
    if (!uid) { W = { uid: 'p-' + crypto.randomUUID().slice(0, 13), d: { ...structuredClone(BLANK), category_id: cat, visibility: 'hide', detail: newDetail() }, rev: null, n: 0, popups: await db.countPopups(null).catch(() => 0) }; return; }   // 새 상품은 숨긴 채로 시작한다
    const r = await db.openProduct(uid); if (!r) throw new Error('상품을 찾을 수 없습니다. 새로고침해 주세요.');
    W = { uid, d: shape(over(r.base, r.draft)), base: r.base.published_at ? shape(r.base) : null, rev: r.rev, n: 0, popups: r.popups, more: Object.keys(r.more || {}).filter(k => r.more[k]) };
    try { const b = JSON.parse(localStorage.getItem(key())); if (b?.rev === r.rev) { W.d = b.base && W.base ? shape(over(W.base, diff(b.d, b.base))) : b.d; W.dirty = true; W.n = 1; timer = setTimeout(save, 300); toast('지난번에 저장하지 못한 내용을 되살렸습니다.'); } } catch { /* 보관한 것이 없다 */ }
    loadPics();
  }
  // 사진만 그 자리에서 바꾼다. 입력칸을 다시 그리면 치고 있던 글자를 잃는다.
  function shots() { card(); const n = $('#pgn'); if (n) n.hidden = !W.nopic; document.querySelectorAll('.gal [data-u]').forEach(x => { x.style.backgroundImage = src(x.dataset.u) ? `url("${src(x.dataset.u)}")` : ''; }); }
  // 연습 화면에서는 홈페이지에 있는 사진을 열 수 없다. 빈칸으로 두지 않고 사진이 있다고 알려 준다.
  function seen() { const w = W, u = [w.d.card_media, ...w.d.detail.gallery].map(x => x?.url).find(x => /^https:/.test(x || '')); if (!u || w.nopic != null) return; const i = new Image(); i.onload = () => { w.nopic = false; if (W === w) $('.gal')?.classList.add('on'); }; i.onerror = () => { w.nopic = true; if (W === w) shots(); }; i.src = u; }
  async function loadPics() {
    seen(); const u = [W.d.card_media, ...W.d.detail.gallery].map(x => x?.url).filter(x => x?.startsWith('practice:') && !pics[x]); if (!u.length) return;
    try { for (const r of await db.images(u.map(x => x.slice(9)))) pics['practice:' + r.id] = r.data; shots(); } catch (e) { toast('사진을 불러오지 못했습니다. ' + failText(e)); }
  }

  // 저장은 한 번에 하나씩 한다. 저장하는 동안 더 고친 것은 이어서 저장하고, 실패하면 입력을 그대로 두고 다시 시도한다.
  function touch() { W.dirty = true; W.n++; keep(JSON.stringify({ rev: W.rev, d: W.d, base: W.base })); clearTimeout(timer); timer = setTimeout(save, 900); status(); card(); F.sync(); }
  async function save() {
    clearTimeout(timer); const w = W; if (!w?.dirty) return true; if (w.run) { await w.run; return save(); }
    const n = w.n; w.run = db.saveDraft(w.uid, w.base ? { category_id: w.d.category_id, ...diff(w.d, w.base) } : w.d, w.rev, TAB).then(r => { w.rev = r.rev; w.clash ||= r.clash; w.fails = 0; w.at = new Date(); if (w.n === n) { w.dirty = false; if (W === w) keep(); } return true; }, e => { w.fails = (w.fails || 0) + 1; w.err = failText(e); return false; });
    status(); const ok = await w.run; w.run = null; if (W !== w) return ok; status(); if (w.dirty) timer = setTimeout(save, ok ? 200 : Math.min(60, 2 ** w.fails * 2) * 1000); return ok && !w.dirty;
  }
  async function flush() { for (let i = 0; i < 5 && W?.dirty; i++) if (!await save() && W.fails) return false; return !W?.dirty; }
  const count = () => { const o = diff(W.d, W.base); return Object.keys(o).length + (o.detail ? Object.keys(o.detail).length - 1 : 0); };
  function status() {
    const el = $('#pst'); if (!el) return; const t = W.at?.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    el.innerHTML = W.fails ? `<span class="warn">저장 실패. 입력한 내용은 그대로 있습니다.</span> <button type="button" data-psave>다시 저장</button>` : W.run ? '저장 중' : W.dirty ? '저장 대기' : W.rev == null ? '아직 저장할 내용이 없습니다.' : !W.base ? `초안 저장됨${t ? ' ' + t : ''}` : count() ? `초안 저장됨${t ? ' ' + t : ''}, 고친 항목 ${count()}개` : '홈페이지와 같습니다.'; el.title = W.fails ? W.err : '';
    const c = $('#pclash'); if (c) c.hidden = !W.clash; $('#gtitle').textContent = W.d.title.trim() || '새 상품'; onStatus(W.base ? count() : 0);
  }

  /* 화면 */
  const inp = (p, v, a = '') => `<input id="${id(p)}" data-p="${p}" value="${esc(v ?? '')}" autocomplete="off" ${a}>`;
  const txt = (p, label, { ph = '', cls = '', hint = '', max = 80, wide, a = '' } = {}) => `<div class="fd ${cls}"><div class="fl"><label for="${id(p)}">${label}</label>${wide ? `<label class="mini"><input type="checkbox" id="w-${wide}" data-pw="${wide}" ${W.d.meta_wide.includes(wide) ? 'checked' : ''}>한 줄로</label>` : ''}</div>${inp(p, at(p), `placeholder="${esc(ph)}" maxlength="${max}" ${a}`)}${hint ? `<small>${hint}</small>` : ''}</div>`;
  const chips = (p, o, label, multi) => { const v = at(p), on = x => multi ? v.includes(x) : v === x; return `<div class="fd w9"><div class="fl"><span>${label}</span></div><div class="chips" role="group" aria-label="${label}">${o.map(([x, t, dot]) => `<button type="button" id="${id(p)}-${x ?? 'none'}" data-pc="${p}" data-pv="${esc(JSON.stringify(x))}" ${multi ? 'data-pm' : ''} aria-pressed="${on(x)}">${dot ? `<i style="background:${dot}"></i>` : ''}${esc(t)}</button>`).join('')}</div></div>`; };
  const color = (p, name) => { const v = at(p); return `<span class="cl"><label>박스 색<input type="color" id="${id(p)}" data-p="${p}" value="${v || '#ffffff'}" aria-label="${name} 박스 색"></label>${v ? `<button type="button" data-pnull="${p}">기본색</button>` : ''}</span>`; };
  const rich = (p, label, { hint = '', ph = '', one, extra = '', cls = 'w9' } = {}) => `<div class="fd ${cls}"><div class="fl"><span id="${id(p)}-l">${label}</span>${extra}</div><div class="rf ${one ? 'one' : ''}" contenteditable="true" role="textbox" ${one ? '' : 'aria-multiline="true"'} id="${id(p)}" data-r="${p}" aria-labelledby="${id(p)}-l" data-ph="${esc(ph)}">${toEdit(at(p))}</div>${hint ? `<small>${hint}</small>` : ''}</div>`;
  const line = (p, ph, name, cls = '') => `<div class="rf one ${cls}" contenteditable="true" role="textbox" id="${id(p)}" data-r="${p}" aria-label="${name}" data-ph="${esc(ph)}">${toEdit(at(p))}</div>`, also = (o, v) => [...new Set([...o, ...v])].map(x => [x, x]);
  const tail = (list, i, name) => `<div class="tl">${i ? `<button type="button" data-pup="${list}.${i}" aria-label="${name} 위로">↑</button>` : ''}<button type="button" data-px="${list}.${i}" aria-label="${name} 빼기">빼기</button></div>`;
  const sec = (n, body, note = '') => `<section class="card" id="ps${n}"><h2>${n}. ${PARTS[n - 1]}</h2>${note ? `<p class="mute">${note}</p>` : ''}<div class="pf">${body}</div></section>`;

  function form() {
    const el = $('#gbody'); if (!el || !W) return; F.clear(); const { d } = W, home = isDomestic(d.category_id), dt = d.detail, rib = d.card_labels, on = n => rib.some(l => ribbonNo(l.url) === n), nights = nightsSort([...NIGHTS, ...d.stay_nights]);
    const manual = d.price_mode === 'manual', best = auto(), cur = Object.keys(SYMBOL).map(c => [c, c]);
    el.innerHTML = `<div class="pn"><nav aria-label="입력 순서">${PARTS.map((t, i) => `<button type="button" data-pj="${i + 1}">${t}</button>`).join('')}</nav><div class="pr"><span id="pst" role="status"></span><button type="button" class="go" id="hgo" data-hgo hidden>등록 완료</button></div></div><div id="hpub"></div>
    <p class="note" id="pclash" hidden>다른 창에서도 이 상품을 고치고 있습니다. 나중에 저장한 내용이 남습니다. <button type="button" data-preload>저장된 내용 다시 불러오기</button></p>
    <div class="ed"><div id="pw">
    ${sec(1, `<div class="fd w9"><div class="fl"><span>카드 사진</span></div><div class="acts" style="margin-top:0"><button type="button" data-pfile="card_media">${d.card_media ? '사진 바꾸기' : '사진 고르기'}</button>${d.card_media ? '<button type="button" data-pnull="card_media">사진 빼기</button>' : ''}</div><small>가로 4 대 세로 3이 알맞습니다. 비우면 홈페이지의 권역 대표 사진이 나옵니다.</small></div>
      <div class="fd w9"><div class="fl"><span>등급 리본 (하나만)</span></div><div class="chips">${RIBBONS.map(([n, t, g], i) => `${i === 5 ? '</div><div class="fl" style="margin-top:10px"><span>알림 리본</span></div><div class="chips">' : ''}<button type="button" id="rb${n}" data-prb="${n}" aria-pressed="${on(n)}">${t}</button>`).join('')}</div></div>
      ${rib.length ? `<div class="fd"><div class="fl"><label for="p-corner">리본 자리</label></div><select id="p-corner" data-pcorner>${[['tr', '오른쪽 위'], ['tl', '왼쪽 위'], ['br', '오른쪽 아래'], ['bl', '왼쪽 아래']].map(([v, t]) => opt(v, t, rib[0].corner)).join('')}</select></div>` : ''}
      ${txt('prep_text', '사진 위 문구', { ph: '예: 상품 준비중', max: 20, hint: '비우면 나오지 않습니다.' })}`)}
    ${sec(2, `<div class="fd"><div class="fl"><label for="p-category_id">권역</label></div><select id="p-category_id" data-p="category_id"><optgroup label="국내">${DOMESTIC.map(c => opt(c[0], c[1], d.category_id)).join('')}</optgroup><optgroup label="해외">${OVERSEAS.map(c => opt(c[0], c[1], d.category_id)).join('')}</optgroup></select></div>
      ${txt('place', '지역명', { ph: home ? '예: 전남 해남' : '예: 일본 규슈', max: 60, a: 'list="gpl2"', hint: '제목 위에 나옵니다. 인원표와 추가 요금표도 이 이름으로 묶습니다.' })}
      ${txt('title', '제목', { cls: 'w9', max: 100, ph: '예: 규슈 3색 골프' })}${txt('title_sub', '제목 보조', { cls: 'w9', ph: '예: 항공 포함 3박 4일 패키지' })}${rich('meta_desc', '요약 설명', { ph: '한 줄에 하나씩 적습니다.' })}`)}
    ${sec(3, `${txt('min_people', '최소 인원', { ph: '예: 4', max: 20, hint: '숫자만 적으면 "4인 이상"으로 나옵니다.' })}${txt('period', '기간', { ph: home ? '예: 1박 2일' : '예: 3박 5일', max: 30 })}
      ${home ? '' : chips('airfare', [[null, '표시 안 함'], ['included', '항공 포함'], ['excluded', '항공 불포함']], '항공 포함 여부')}
      ${chips('stay_nights', nights.map(x => [x, x]), '박수 (여러 개 가능)', 1).replace(/<\/div><\/div>$/, '<span class="add"><input id="p-night" inputmode="numeric" maxlength="2" placeholder="7" aria-label="다른 박수"><button type="button" data-pnight>박 더하기</button></span></div></div>')}
      ${txt('dep_region', '출발 지역', { cls: 'w9', ph: '예: 서울, 부산', max: 60, hint: home ? '' : '쉼표로 나눠 적으면 아래 공항과 짝지어 나옵니다. 지역이 비면 공항도 나오지 않습니다.' })}${home ? '' : chips('dep_airports', also(AIRPORTS, d.dep_airports), '출발 공항', 1)}
      ${chips('lodge', [[null, '표시 안 함'], ...LODGES], '숙소 위치')}${home ? '' : `<label class="ck w9"><input type="checkbox" id="p-ticket_service" data-p="ticket_service" ${d.ticket_service ? 'checked' : ''}>항공 발권 서비스 표시</label>`}`)}
    ${sec(4, `${txt('rounds', '라운드', { ph: '예: 54홀', wide: 'rounds' })}${txt('stay', '숙박', { ph: '예: 온천 호텔 2인 1실', wide: 'stay' })}${txt('meals', '식사', { ph: '예: 조식 3회, 석식 2회', wide: 'meals' })}${home ? '' : txt('flight_time', '비행시간', { ph: '예: 1시간 30분', wide: 'flight_time' })}
      ${txt('transfer_time', home ? '숙소→골프장' : '공항→호텔', { ph: '예: 40분', wide: 'transfer_time' })}${home && !d.hotel_golf_time ? '' : txt('hotel_golf_time', '호텔→골프장', { ph: '예: 20분', wide: 'hotel_golf_time' })}`, '"한 줄로"를 켜면 카드에서 그 항목이 한 줄을 다 씁니다.')}
    ${sec(5, `${rich('checkpoint_top', '체크포인트 2 (참고사항)', { extra: color('checkpoint_top_bg', '체크포인트 2') })}
      <div class="fd w9"><div class="fl"><span>카드 태그 (최대 10개)</span></div>${d.card_tags.map((t, i) => `<div class="tr">${rich(`card_tags.${i}.text`, `태그 ${i + 1}`, { one: 1, cls: '', extra: color(`card_tags.${i}.bg`, `태그 ${i + 1}`) })}${tail('card_tags', i, `태그 ${i + 1}`)}</div>`).join('')}${d.card_tags.length < 10 ? '<div class="acts"><button type="button" data-padd="card_tags">태그 더하기</button></div>' : ''}</div>
      ${rich('checkpoint_bottom', '체크포인트 1 (주의사항)', { extra: color('checkpoint_bottom_bg', '체크포인트 1') })}`)}
    ${sec(6, `${chips('price_mode', [['auto', '요금 항목에서 자동'], ['manual', '직접 입력']], '카드 가격')}
      ${manual ? `${txt('card_price_original', '정가 (선택)', { max: 14, a: 'inputmode="decimal" class="n"', hint: `<span id="psale">${sale()}</span>` })}<div class="fd"><div class="fl"><label for="p-card_price">판매가</label></div><div class="cu"><select id="p-card_currency" data-p="card_currency" aria-label="통화">${cur.map(([v, t]) => opt(v, t, d.card_currency)).join('')}</select>${inp('card_price', d.card_price == null ? '' : d.card_price.toLocaleString('ko-KR'), 'inputmode="decimal" class="n" maxlength="14"')}</div></div>` : `<p class="mute w9">보이는 요금 항목 중 가장 낮은 판매가가 나옵니다. ${best?.n ? `지금은 ${best.n.toLocaleString('ko-KR')}${SYMBOL[best.c] || best.c}입니다.` : best ? '요금 항목의 통화가 섞여 있어 정할 수 없습니다. 직접 입력해 주세요.' : '아직 판매가를 적은 요금 항목이 없습니다. 아래 9번에서 넣거나 직접 입력해 주세요.'}</p>`}
      <label class="ck"><input type="checkbox" id="p-card_price_from" data-p="card_price_from" ${d.card_price_from ? 'checked' : ''}>금액 뒤에 "~부터" 표시</label><label class="ck"><input type="checkbox" id="p-price_inquiry" data-p="price_inquiry" ${d.price_inquiry ? 'checked' : ''}>금액 대신 "별도 문의" 표시</label>${d.price_inquiry ? rich('price_inquiry_text', '문의 문구', { one: 1, ph: '별도 문의' }) : ''}${F.cardWhen()}`)}
    ${sec(7, `${chips('months', MONTHS.map((c, i) => [i, i + '월', c]).slice(1), '추천 판매 시기', 1)}${chips('season_tags', SEASONS.map(s => [s[0], s[1]]), '시즌 이름으로 표시', 1)}<p class="mute w9">${monthsLabel(d) ? `제목 옆에 "${esc(monthsLabel(d))}"로 나옵니다.` : '고르면 제목 옆에 나오고 기간 칸의 색이 정해집니다.'}</p>
      ${chips('visibility', [['auto', '자동'], ['show', '항상 보이기'], ['hide', '숨기기']], '홈페이지 노출')}<p class="mute w9">${{ auto: '추천 판매 시기가 모두 지나면 홈페이지에서 저절로 빠집니다.', show: '시기가 지나도 계속 보입니다.', hide: '고객에게 보이지 않습니다. 새 예약은 받을 수 있습니다.' }[d.visibility]}</p>
      <label class="ck"><input type="checkbox" id="p-editors_pick" data-p="editors_pick" ${d.editors_pick ? 'checked' : ''}>EDITOR'S PICK에 올리기</label>${d.editors_pick ? `<label class="ck"><input type="checkbox" id="p-editors_pick_popup" data-p="editors_pick_popup" ${d.editors_pick_popup ? 'checked' : ''}>첫 화면 팝업에도 띄우기</label>` : ''}${txt('link_url', '연결 주소', { cls: 'w9', ph: 'https://', max: 500, a: 'type="url" inputmode="url"' })}`)}
    ${sec(8, `${rich('detail.included', '포함사항')}${rich('detail.not_included', '불포함사항')}${rich('detail.schedule_overview', '일정 개요')}${rich('detail.notes', '공통 안내', { hint: '비우면 홈페이지의 기본 안내 문구가 나옵니다.' })}${rich('detail.booking_policy', '예약, 결제, 취소 규정', { hint: '비우면 홈페이지의 기본 규정이 나옵니다.' })}
      <div class="fd w9 cf"><div class="fl"><span>공통 요금과 일정</span></div><small>모든 요금 항목에 똑같이 쓰는 요금과 일정은 여기에 한 번만 적습니다.</small>${F.common(home)}</div>${rich('detail.schedule_note', '일정 안내 박스', { hint: '비우면 체크포인트 1(주의사항)을 씁니다.' })}
      ${home ? '' : chips('detail.air.pattern', also(PATTERN, dt.air.pattern), '항공 패턴', 1)}${chips('detail.air.days', also(DAYS, dt.air.days), '출발 요일', 1)}${home ? '' : `${txt('detail.air.arrive', '도착 공항', { ph: '예: 후쿠오카' })}${txt('detail.air.flight', '항공편', { ph: '예: KE787' })}`}
      <div class="fd w9"><div class="fl"><span>추가 요금 안내</span></div>${dt.extra_fees.map((f, i) => `<div class="tr">${f.kind === 'divider' ? `<div class="dv">${f.showLine ? '구분선' : '빈 줄'}</div>` : f.kind === 'group' ? line(`detail.extra_fees.${i}.title`, '묶음 제목', `${i + 1}번째 묶음 제목`, 'gt0') : `<div class="fe ${f.indent ? 'sub' : ''}">${line(`detail.extra_fees.${i}.label`, '예: 캐디피', `${i + 1}번째 이름`)}${line(`detail.extra_fees.${i}.amount`, '예: 15만원/팀', `${i + 1}번째 금액`)}</div>`}${tail('detail.extra_fees', i, `${i + 1}번째 줄`)}</div>`).join('')}<div class="acts"><button type="button" data-padd="detail.extra_fees" data-kind="item">요금 더하기</button><button type="button" data-padd="detail.extra_fees" data-kind="group">묶음 제목 더하기</button></div></div>
      <div class="fd w9"><div class="fl"><span>사진 갤러리</span></div>${dt.gallery.some(g => /^https:/.test(g.url)) ? `<small id="pgn" ${W.nopic ? '' : 'hidden'}>홈페이지에 등록된 사진 ${dt.gallery.filter(g => /^https:/.test(g.url)).length}장은 이 화면에서 보이지 않습니다. 순서를 바꾸거나 빼는 것은 할 수 있습니다.</small>` : ''}${dt.gallery.length ? `<div class="gal ${W.nopic === false ? 'on' : ''}">${dt.gallery.map((g, i) => `<figure><div data-u="${esc(g.url)}" style="background-image:url(&quot;${esc(src(g.url))}&quot;)" role="img" aria-label="${i + 1}번째 사진${g.caption ? ', ' + esc(plain(g.caption)) : ''}">${/^https:/.test(g.url) ? `<span>${i + 1}번${g.caption ? '<br>' + esc(plain(g.caption)) : ''}</span>` : ''}</div>${tail('detail.gallery', i, `${i + 1}번째 사진`)}</figure>`).join('')}</div>` : ''}<div class="acts"><button type="button" data-pfile="gallery">사진 더하기</button></div></div>
      ${txt('detail.contact.phone', '문의 전화', { max: 30, a: 'type="tel"', hint: '비우면 회사 대표번호를 씁니다.' })}${txt('detail.contact.kakaoChannel', '카카오 채널 주소', { ph: 'https://', max: 300, a: 'type="url"', hint: '비우면 회사 채널을 씁니다.' })}${txt('detail.contact.kakaoFriend', '카카오톡 상담 주소', { ph: 'https://', max: 300, a: 'type="url"' })}
      <div class="fd w9"><div class="fl"><span>위치 링크</span></div>${PLACES.map(([k, t]) => dt.loc_links[k].map((x, i) => `<div class="tr"><div class="fe">${inp(`detail.loc_links.${k}.${i}.name`, x.name, `maxlength="60" placeholder="${t} 이름" aria-label="${t} ${i + 1} 이름"`)}${inp(`detail.loc_links.${k}.${i}.url`, x.url, `type="url" maxlength="500" placeholder="지도 주소 https://" aria-label="${t} ${i + 1} 지도 주소"`)}</div>${tail('detail.loc_links.' + k, i, `${t} ${i + 1}`)}</div>`).join('')).join('')}<div class="acts">${PLACES.map(([k, t]) => `<button type="button" data-padd="detail.loc_links.${k}">${t} 더하기</button>`).join('')}</div></div>`, '카드에는 나오지 않고 "자세히"를 눌렀을 때 나옵니다.')}
    ${sec(9, `<div class="w9">${F.section(home)}</div>`, '"자세히"를 눌렀을 때 요금표에 나옵니다. 비워 둔 칸은 위에 적은 상품 공통값을 따라가므로, 다른 것만 적으면 됩니다.')}
    </div><aside class="pv pc ${sheet ? 'up' : ''}" id="pside" aria-label="카드 미리보기"><div class="phd"><b>홈페이지 카드</b><button type="button" class="mob" data-ppv>닫기</button></div><div id="pcard"></div><div id="pfare"></div></aside></div>
    <button type="button" class="go mob pvb" data-ppv>카드 미리보기</button><datalist id="gpl2">${(entered?.() || []).map(s => `<option value="${esc(s)}">`).join('')}</datalist><input type="file" id="pfile" accept="image/*" hidden>`;
    status(); card(); F.sync();
  }
  const sale = () => { const n = discount(W.d.card_price_original, W.d.card_price); return n ? `${n}% 할인으로 나옵니다.` : '판매가보다 클 때만 할인으로 나옵니다.'; };
  const auto = () => lowest(W.d.detail.price_entries);
  const card = () => { const el = $('#pcard'); if (el) el.innerHTML = cardHTML(W.d, { src, open, nopic: W.nopic && /^https:/.test(W.d.card_media?.url || ''), auto: auto()?.n ? auto() : null }); };
  const again = to => { const a = to || document.activeElement?.id; form(); const t = a ? document.getElementById(a) : null; t?.focus({ preventScroll: true }); return t; };

  /* 서식 도구: 입력칸을 누르면 그 칸의 이름 옆에 나온다 */
  const bar = document.createElement('div'); bar.className = 'tb'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '글자 서식'); bar.innerHTML = TOOLS.map(([k, h, t]) => `<button type="button" data-tb="${k}" aria-label="${t}" title="${t}">${h}</button>`).join('');
  bar.addEventListener('pointerdown', e => e.preventDefault());
  bar.addEventListener('click', e => {
    const k = e.target.closest('[data-tb]')?.dataset.tb, f = bar.f; if (!k || !f?.isConnected) return; if (!f.contains(getSelection().anchorNode)) f.focus(); const run = (c, v) => document.execCommand(c, false, v);
    run('styleWithCSS', k[0] !== 'z');
    if (k === 'bold') run('bold'); else if (k[0] === 'c') run('foreColor', k.slice(1));
    else if (k[0] === 'z') { run('fontSize', '7'); f.querySelectorAll('font[size="7"]').forEach(x => { const s = document.createElement('span'); s.style.fontSize = k.slice(1); s.append(...x.childNodes); x.replaceWith(s); }); }
    else if (k === 'in') { let n = getSelection().anchorNode; const row = () => { let x = getSelection().anchorNode; while (x && x.parentNode !== f) x = x.parentNode; return x; }; n = row(); if (n?.nodeName !== 'DIV') { run('formatBlock', 'div'); n = row(); } if (n?.nodeName === 'DIV') n.className = n.className === 'rtf-sub' ? 'rtf-sub rtf-sub2' : n.className ? '' : 'rtf-sub'; }
    else { run('removeFormat'); f.querySelectorAll('[class]').forEach(x => x.removeAttribute('class')); }
    take(f);
  });
  const take = f => { at(f.dataset.r, toStore(f.innerHTML)); touch(); };

  /* 사진: 화면에서 작게 줄여 올린다 */
  async function shrink(file) {
    let b; try { b = await createImageBitmap(file); } catch { throw new Error('이 사진은 열 수 없습니다. JPG나 PNG로 골라 주세요.'); }
    const r = Math.min(1, 720 / b.width, 720 / b.height), c = document.createElement('canvas'); c.width = Math.max(1, b.width * r); c.height = Math.max(1, b.height * r); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    let q = .8, u; do u = c.toDataURL('image/jpeg', q); while (u.length > 190000 && (q -= .15) > .2); return u;
  }

  const F = fares({ W: () => W, at, id, inp, line, rich, chips, color, tail, opt, esc, touch, again, toast });
  const live = () => S.view === 'goods' && W && $('#pw');
  document.addEventListener('click', async e => {
    const t = e.target.closest('button'), d = t?.dataset; if (!d || !live() || F.click(t)) return;
    if (d.pc) { let v = JSON.parse(d.pv); if ('pm' in d) { const a = at(d.pc); v = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; if (d.pc === 'stay_nights') v = nightsSort(v); if (d.pc === 'months') v.sort((a, b) => a - b); } at(d.pc, v); touch(); again(t.id); }
    else if (d.pnull) { at(d.pnull, null); touch(); again(); }
    else if (d.prb) { const n = +d.prb, g = RIBBONS.find(r => r[0] === n)[2], a = W.d.card_labels, had = a.some(l => ribbonNo(l.url) === n), c = a[0]?.corner || 'tr'; W.d.card_labels = a.filter(l => RIBBONS.find(r => r[0] === ribbonNo(l.url))?.[2] !== g); if (!had) W.d.card_labels = ribbonSort([...W.d.card_labels, { url: ribbonUrl(n), corner: c, outside: true }]); touch(); again(t.id); }
    else if ('pnight' in d) { const n = +$('#p-night').value; if (!(n >= 1 && n <= 60)) { toast('박수를 숫자로 적어 주세요.'); $('#p-night').focus(); return; } W.d.stay_nights = nightsSort([...W.d.stay_nights, n + '박']); touch(); again('p-night'); }
    else if (d.padd) { const a = at(d.padd); a.push(d.padd === 'card_tags' ? { text: '', bg: null } : d.kind === 'group' ? { kind: 'group', title: '' } : d.kind ? { kind: 'item', label: '', amount: '' } : { name: '', url: '' }); touch(); const k = d.padd === 'card_tags' ? 'text' : d.kind === 'group' ? 'title' : d.kind ? 'label' : 'name'; again(id(`${d.padd}.${a.length - 1}.${k}`)); }
    else if (d.px || d.pup) { const p = d.px || d.pup, i = +p.slice(p.lastIndexOf('.') + 1), l = p.slice(0, p.lastIndexOf('.')), a = at(l), w = W; if (d.pup) a.splice(i - 1, 0, a.splice(i, 1)[0]); else { const x = a.splice(i, 1)[0]; toast(l === 'detail.price_entries' ? '요금 항목을 지웠습니다.' : '뺐습니다.', () => { if (W !== w) return; at(l).splice(i, 0, x); touch(); form(); }); } touch(); form(); }
    else if (d.pfile) { const f = $('#pfile'); f.dataset.to = d.pfile; f.multiple = d.pfile === 'gallery'; f.value = ''; f.click(); }
    else if (d.pj) $('#ps' + d.pj).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    else if ('psave' in d) save();
    else if ('hc' in d) { open = !open; card(); $('[data-hc]')?.focus(); }
    else if ('ppv' in d) { sheet = !sheet; $('#pside').classList.toggle('up', sheet); (sheet ? $('#pside [data-ppv]') : $('.pvb')).focus(); }
    else if ('preload' in d) { const u = W.uid; clearTimeout(timer); W.dirty = false; keep(); try { await start(u); form(); toast('저장된 내용을 다시 불러왔습니다.'); } catch (x) { toast(failText(x)); } }
  });
  document.addEventListener('input', e => {
    if (!live()) return; const t = e.target, d = t.dataset; if (F.input(t)) return;
    if (d.r) return take(t); if (d.pw) { const a = W.d.meta_wide; W.d.meta_wide = t.checked ? [...a, d.pw] : a.filter(x => x !== d.pw); return touch(); }
    if ('pcorner' in d) { W.d.card_labels.forEach(l => { l.corner = t.value; }); return touch(); } if (!d.p) return;
    if (/^card_price(_original)?$/.test(d.p)) { const v = num(t.value); t.setAttribute('aria-invalid', !!t.value.trim() && v == null); at(d.p, v); $('#psale').textContent = sale(); return touch(); }
    at(d.p, t.type === 'checkbox' ? t.checked : t.value); if (d.p === 'editors_pick' && !t.checked) W.d.editors_pick_popup = false; touch();
    if ('re' in d || ['category_id', 'price_inquiry', 'editors_pick'].includes(d.p)) again(t.id);
  });
  document.addEventListener('change', async e => {
    if (!live()) return; const t = e.target; if (F.change(t)) return;
    if (t.type === 'color') return again(t.id);
    if (/^card_price(_original)?$/.test(t.dataset.p || '')) { const v = at(t.dataset.p); if (v == null && t.value.trim()) toast('금액을 숫자로 적어 주세요.'); else t.value = v == null ? '' : v.toLocaleString('ko-KR'); return; }
    if (t.id !== 'pfile') return; const to = t.dataset.to, w = W; toast('사진을 올리는 중입니다.');
    for (const f of [...t.files]) try { const u = await shrink(f), k = await db.putImage(u); pics[k] = u; if (W !== w) return; if (to === 'gallery') w.d.detail.gallery.push({ url: k }); else w.d.card_media = { type: 'image', url: k }; touch(); toast('사진을 넣었습니다.'); } catch (x) { toast('사진을 넣지 못했습니다. ' + failText(x)); break; }
    if (live()) form();
  });
  document.addEventListener('focusin', e => { const f = e.target.closest?.('[data-r]'); if (f && live()) { bar.f = f; const h = f.closest('.fd, .fb').querySelector(':scope > .fl'); if (h) h.append(bar); else if (f.previousElementSibling !== bar) f.before(bar); } });
  document.addEventListener('paste', e => { const f = e.target.closest?.('[data-r]'); if (!f || !live()) return; e.preventDefault(); let t = e.clipboardData.getData('text/plain').replace(/\r/g, ''); if (f.classList.contains('one')) t = t.replace(/\n+/g, ' '); document.execCommand('insertText', false, t); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest?.('.rf.one')) e.preventDefault(); if (e.key === 'Enter' && e.target.id === 'p-night') { e.preventDefault(); $('[data-pnight]').click(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && W?.dirty) save(); });

  return { start, form, flush, get now() { return W; }, close() { clearTimeout(timer); W = null; }, keep: () => W && { uid: W.uid, d: W.d, base: W.base, popups: W.popups, more: W.more, rev: W.rev, n: W.n, dirty: W.dirty, open }, restore: s => { if (!s) return; W = { ...s }; open = s.open; if (W.dirty) timer = setTimeout(save, 500); }, pics: () => W && loadPics() };
}
