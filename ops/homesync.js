// 홈페이지 상품과 맞추기: 상품 목록 위의 안내 줄, 아직 홈페이지에 없는 변경 목록과 내보내기, 상품마다 붙는 표시.
// 값을 맞추고 내보내는 일은 데이터베이스(db/20, 22번)가 하고, 여기서는 보여 주고 고르기만 한다.
import * as db from './data.js?v=7a20920b55';
import { catOf, LODGES, SEASONS, SYMBOL, plain } from './card.js?v=7a20920b55';
import { cautions, entriesText, faresText } from './fares.js?v=7a20920b55';

const NAMES = { category_id: '권역', title: '제목', place: '지역명', title_sub: '제목 보조', meta_desc: '요약 설명', card_media: '카드 사진', card_labels: '리본', prep_text: '사진 위 문구', min_people: '최소 인원', airfare: '항공 포함 여부', period: '기간', stay_nights: '박수', dep_region: '출발 지역', dep_airports: '출발 공항', lodge: '숙소 위치', ticket_service: '항공 발권 서비스',
  rounds: '라운드', stay: '숙박', meals: '식사', flight_time: '비행시간', transfer_time: '이동 시간', hotel_golf_time: '호텔→골프장', meta_wide: '한 줄로 표시', checkpoint_top: '참고사항', checkpoint_top_bg: '참고사항 박스 색', checkpoint_bottom: '주의사항', checkpoint_bottom_bg: '주의사항 박스 색', card_tags: '카드 태그', price_mode: '카드 가격 방식', card_price: '카드 가격', card_price_original: '정가', card_currency: '통화', card_price_from: '"~부터" 표시', price_inquiry: '별도 문의', price_inquiry_text: '문의 문구',
  months: '추천 판매 시기', season_tags: '시즌', visibility: '홈페이지 노출', editors_pick: "EDITOR'S PICK", editors_pick_popup: '첫 화면 팝업', link_url: '연결 주소', 'detail.included': '포함사항', 'detail.not_included': '불포함사항', 'detail.notes': '공통 안내', 'detail.booking_policy': '예약 규정', 'detail.schedule_overview': '일정 개요', 'detail.extra_fees': '추가 요금 안내', 'detail.gallery': '사진 갤러리', 'detail.contact': '연락처', 'detail.loc_links': '위치 링크', 'detail.air': '항공편과 출발 요일',
  'detail.price_entries': '요금 항목', 'detail.day_prices': '공통 요일별 요금', 'detail.day_dates': '공통 특정일 요금', 'detail.holiday_prices': '공통 공휴일 요금', 'detail.schedule': '공통 일정표', 'detail.tee_off': '공통 티오프 시간', 'detail.schedule_note': '일정 안내 박스', 'detail.from_day': '카드 가격 출발 요일', 'detail.from_start': '카드 가격 시작일', 'detail.from_end': '카드 가격 종료일' };
const WORDS = { included: '포함', excluded: '불포함', auto: '자동', manual: '직접 입력', show: '항상 보이기', hide: '숨기기', ...Object.fromEntries(LODGES), ...Object.fromEntries(SEASONS.map(s => [s[0], s[1]])) };
const cut = s => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 70) + '…' : t; };

// 두 값을 사람이 견줄 수 있는 짧은 글로 바꾼다. 요금 항목은 상대 쪽(other)과 다른 것만 적는다.
export function show(k, v, other, long) {
  if (k === 'detail.price_entries') return entriesText(v, other, long);
  if (v == null) return '비어 있음'; if (k === 'category_id') return catOf(v)?.[1] || v; if (k === 'card_currency') return SYMBOL[v] || v; if (typeof v === 'boolean') return v ? '켬' : '끔'; if (typeof v === 'number') return v.toLocaleString('ko-KR');
  if (faresText[k]) return (long ? faresText[k](v) : cut(faresText[k](v))) || '금액이 없는 줄만 있음';
  if (k === 'card_media') return '사진 ' + String(v.url).split('/').at(-1).slice(-24); if (k === 'detail.gallery') return `사진 ${v.length}장`; if (k === 'card_labels') return `리본 ${v.length}개`; if (k === 'months') return v.join(', ') + '월'; if (k === 'card_tags') return cut(v.map(t => plain(t?.text)).join(', '));
  if (k === 'detail.extra_fees') return cut(v.filter(f => f && f.kind !== 'divider').map(f => plain(f.title || `${f.label || ''} ${f.amount || ''}`)).join(', ')); if (k === 'detail.loc_links') return cut(Object.values(v).flat().map(x => x.name || x.url).join(', '));
  if (Array.isArray(v)) return cut(v.map(x => WORDS[x] || x).join(', ')); if (typeof v === 'object') return cut(Object.values(v).flat().join(', ')); return cut(WORDS[v] || plain(v));
}

export function homeSync({ D, esc, toast, refresh, failText, list, editor }) {
  let open = false, busy = false, ed = null; const H = () => D().home, rows = () => H()?.rows || [], of = id => rows().find(r => r.id === id), title = id => { const p = D().products.find(x => x.id === id); return p?.draft_title?.trim() || p?.title || id; };
  const when = s => { const d = new Date(s), now = new Date(), t = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === now.toDateString() ? t : `${d.getMonth() + 1}/${d.getDate()} ${t}`; };

  function bar() {
    ed = null; const h = H(); if (!h || (!h.total && !h.error)) return ''; const diff = rows().filter(r => r.diff.length), n = diff.reduce((s, r) => s + r.diff.length, 0), both = diff.reduce((s, r) => s + r.diff.filter(d => d.both).length, 0), gone = rows().filter(r => r.gone).length;
    const old = h.checked_at && Date.now() - new Date(h.checked_at) > 36e5;
    return `<section class="card hs" aria-label="홈페이지와 맞추기"><div class="gh" style="margin:0"><div><b>홈페이지 상품 ${h.total}개와 맞추는 중</b><p class="mute">${h.checked_at ? `마지막 확인 ${when(h.checked_at)}` : '아직 확인하지 않았습니다.'}${gone ? `, 홈페이지에서 삭제된 상품 ${gone}개` : ''}</p></div><div class="hb"><button type="button" data-hsync ${busy ? 'disabled' : ''}>${busy ? '확인하는 중' : '지금 확인'}</button></div></div>
      ${h.error ? `<p class="warn">홈페이지를 읽지 못했습니다. 아래 상품은 ${h.synced_at ? when(h.synced_at) + '에 ' : ''}받은 내용입니다. (${esc(h.error)})</p>` : old ? '<p class="warn">한 시간 넘게 확인하지 못했습니다. 지금 확인을 눌러 주세요.</p>' : ''}
      ${both ? `<p class="warn">홈페이지와 여기에서 서로 다르게 고친 항목이 ${both}개 있습니다. 어느 쪽을 쓸지 골라 주세요.</p>` : ''}
      ${n ? `<p>여기에서 고쳤고 아직 홈페이지에 없는 항목이 ${n}개 있습니다. <button type="button" data-hopen aria-expanded="${open}">${open ? '접기' : '보기'}</button></p>${open ? table(diff) : ''}` : ''}${h.can_send && h.fresh?.length ? fresh(h.fresh) : ''}</section>`;
  }
  const table = diff => `<div class="hsd">${diff.map(r => `<h3>${esc(title(r.id))}${r.gone ? ' <span class="tag ex">홈페이지에서 삭제됨</span>' : ''}</h3>${items(r)}${send(r)}`).join('')}${H().can_send ? H().test ? '<p class="mute">시험용입니다. 등록 완료를 눌러도 시험용 홈페이지만 바뀌고, 실제 홈페이지는 바뀌지 않습니다.</p>' : '' : '<p class="mute">홈페이지로 보내기가 꺼져 있습니다. 여기에서 고친 내용은 초안으로만 남고, 홈페이지는 바뀌지 않습니다.</p>'}</div>`;
  const site = () => H()?.test ? '시험용 홈페이지' : '홈페이지', see = () => H()?.view ? `<a class="btn" href="${esc(H().view)}" target="_blank" rel="noopener">${site()} 열기</a>` : '';
  const items = (r, long) => r.diff.map(d => `<div class="hsr ${d.both ? 'both' : ''}"><b>${esc(NAMES[d.k] || d.k)}</b><span><small>${long ? '지금 ' : ''}홈페이지</small>${esc(show(d.k, d.home, d.tgt, long))}</span><span><small>${long ? '바뀐 뒤' : '여기'}</small>${esc(show(d.k, d.tgt, d.home, long))}</span>
    <span class="acts">${H().can_send && !d.send ? '<small>홈페이지에서 고치는 항목</small>' : ''}${d.auto ? '<small>요금 항목에서 자동으로 정함</small>' : `<button type="button" data-huse="home" data-hid="${esc(r.id)}" data-hk="${esc(d.k)}" aria-label="${esc(NAMES[d.k] || d.k)}: 홈페이지 값 쓰기">홈페이지 값 쓰기</button>`}${d.both ? `<button type="button" data-huse="tgt" data-hid="${esc(r.id)}" data-hk="${esc(d.k)}" aria-label="${esc(NAMES[d.k] || d.k)}: 여기 값 쓰기">여기 값 쓰기</button>` : ''}</span></div>`).join('');
  // 목록에서는 보내지 않고 상품을 열어 확인하게 한다. 보내는 길은 하나뿐이다.
  const send = r => !H().can_send || r.gone || !r.diff.some(d => d.send) ? '' : `<div class="hsp"><button type="button" class="go" data-hgoto="${esc(r.id)}" aria-label="${esc(title(r.id))}: 등록 완료">등록 완료</button></div>`;

  // 상품을 고치는 화면: 위쪽 줄의 단추(#hgo)와 그 아래 상자(#hpub).
  // ed: { id, step, … }  ask 보낼 내용 확인(v: 데이터베이스가 답한 내용) | done 보냄 | back 되돌릴지 확인 | undone 되돌림 | new 아직 홈페이지에 없는 상품 | newdone
  const close = (t = '닫기') => `<button type="button" data-hclose>${t}</button>`, foot = h => `<div class="hsp">${h}</div>`;
  const list1 = (a, t) => a.length ? `<div class="warn"><b>${t}</b><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const BOX = {
    ask: () => { const v = ed.v, mine = new Set((of(ed.id)?.diff || []).map(d => d.k)), diff = v.items.filter(d => d.k !== 'price_mode' || v.items.length === 1).map(d => ({ ...d, auto: !mine.has(d.k) })), n = diff.filter(d => d.send).length;
      return `<b>${site()}에서 바뀌는 내용</b><div class="hsd">${items({ id: ed.id, diff }, true)}</div>${list1(v.stop, '이대로는 보낼 수 없습니다')}${v.stop.length ? foot(close()) : `${list1(cautions(editor().now.d), '금액이 서로 다릅니다. 맞는지 확인해 주세요')}<p>${v.hidden ? `숨긴 상품입니다. ${site()}에 저장되지만 손님에게는 보이지 않습니다.` : `보내면 ${site()}에 바로 보입니다.`}${H().test ? ' 실제 홈페이지는 바뀌지 않습니다.' : ''}</p>${foot(`<button type="button" class="go" data-hsend>위 ${n}개 항목 보내기</button>${close('취소')}`)}`}`; },
    done: () => `<p><b>${ed.n}개 항목을 ${site()}로 보냈습니다.</b></p>${foot(`${see()}<button type="button" data-hundo>되돌리기</button>${close()}`)}`,
    back: () => `<p><b>${when(ed.at)}에 보낸 ${ed.n}개 항목을 보내기 전 값으로 되돌립니다.</b></p><p class="mute">${site()}에 바로 반영됩니다. 보냈던 값은 여기에 초안으로 남습니다.</p>${foot(`<button type="button" class="go" data-hundo>되돌리기</button>${close('취소')}`)}`,
    undone: () => `<p><b>${site()}를 보내기 전 값으로 되돌렸습니다.</b></p><p class="mute">보냈던 값은 여기에 초안으로 남아 있습니다.</p>${foot(see() + close())}`,
    new: () => H().inbox ? `<p><b>아직 홈페이지에 없는 상품입니다.</b></p><p class="mute">상품 수신함으로 보내면, 홈페이지 관리자 페이지에서 가져올 때 비노출로 등록됩니다.</p>${foot(`<button type="button" class="go" data-hnew="${esc(ed.id)}">상품 수신함으로 보내기</button>${close('취소')}`)}` : `<p><b>새 상품은 연습용에서 보낼 수 없습니다.</b></p><p class="mute">새 상품은 홈페이지의 상품 수신함을 거쳐 등록되는데, 연습용에는 수신함이 없습니다. 입력한 내용은 초안으로 저장되어 있습니다.</p>${foot(close())}`,
    newdone: () => `<p><b>홈페이지의 상품 수신함으로 보냈습니다.</b></p><p class="mute">홈페이지 관리자 페이지에서 가져오면 비노출로 등록됩니다.</p>${foot(close())}` };
  function draw(n) {
    const w = editor().now, b = document.querySelector('#hgo'), x = document.querySelector('#hpub'); if (!w || !b || !x) return; const r = of(w.uid), on = H()?.can_send && !r?.gone;
    if (ed && (ed.id !== w.uid || ['ask', 'back', 'new'].includes(ed.step) && w.dirty)) ed = null;   // 더 고치면 확인 상자를 닫고, 다시 누를 때 새로 보여 준다
    b.hidden = !on || (r ? !n : w.rev == null); b.disabled = busy;
    const h = ed ? `<section class="card hs" role="status">${BOX[ed.step]()}</section>` : on && r?.last ? `<p class="hl"><span>${when(r.last.at)}에 ${r.last.n}개 항목을 ${site()}로 보냈습니다.</span>${see()}<button type="button" data-hback>되돌리기</button></p>` : ''; if (x.dataset.h !== h) { x.innerHTML = h; x.dataset.h = h; }
  }
  const shown = s => { const x = document.querySelector('#hpub'); x?.scrollIntoView({ block: 'start' }); (x?.querySelector(s) || x?.querySelector('button'))?.focus({ preventScroll: true }); };
  // 보내거나 고른 뒤에는 데이터베이스의 내용으로 화면을 다시 연다.
  const again = async next => { const e = editor(), ok = await refresh() && await e.reload().then(() => true, () => false); ed = next; busy = false; list(); if (!ok) toast('처리했지만 화면을 새로 그리지 못했습니다. 새로고침해 주세요.'); };
  async function inside(d) {
    const e = editor(), id = e.now?.uid; if (!id) return;
    if ('hclose' in d) { ed = null; list(); document.querySelector('#hgo:not([hidden]),[data-hback]')?.focus(); return; }
    if ('hback' in d) { const l = of(id).last; ed = { id, step: 'back', log: l.id, at: l.at, n: l.n }; list(); shown('[data-hundo]'); return; }
    busy = true; list();
    try {
      if (!await e.flush()) { busy = false; list(); toast('초안을 저장하지 못했습니다. 연결을 확인한 뒤 다시 눌러 주세요.'); return; }
      if ('hgo' in d) await review(id);
      else if ('hsend' in d) { const r = await db.homePublish(id, ed.v.rev); await again({ id, step: 'done', n: r.sent.filter(k => k !== 'price_mode').length || r.sent.length, log: r.log }); shown('[data-hclose]'); }
      else if ('hundo' in d) { await db.homeUndo(id, ed.log); await again({ id, step: 'undone' }); shown('[data-hclose]'); }
      else if (d.hnew) { await db.homeSendNew(id); await again({ id, step: 'newdone' }); shown('[data-hclose]'); }
      else { await db.homeResolve(id, d.hk, d.huse); await again(null); toast(d.huse === 'home' ? '홈페이지 값으로 바꿨습니다.' : '여기 값을 남겼습니다.'); if (of(id)?.diff.length) await review(id); }
    } catch (x) { busy = false; ed = null; await refresh(); toast('처리하지 못했습니다. ' + failText(x)); }
  }
  // 보낼 내용은 데이터베이스에 물어본다. 보낼 때와 같은 함수라 여기서 본 것과 나가는 것이 같다.
  async function review(id) {
    const ok = await refresh(), v = ok && of(id) ? await db.homeReview(id) : null; busy = false; if (!ok) { list(); return; }
    ed = !of(id) ? { id, step: 'new' } : v.items.length ? { id, step: 'ask', v } : null; list(); if (ed) shown('[data-hsend],[data-hnew]'); else toast('홈페이지와 같은 내용입니다.');
  }
  const STAT = { pending: '홈페이지 관리자 페이지의 상품 수신함에서 가져오기를 기다리는 중', imported: '가져왔습니다. 지금 확인을 누르면 연결됩니다', dismissed: '홈페이지에서 무시함' };
  const fresh = a => `<div class="hsd"><h3>아직 홈페이지에 없는 상품 ${a.length}개</h3>${a.map(x => `<div class="hsr new"><b>${esc(title(x.id))}</b><span>${STAT[x.status] || '보낸 적 없음'}</span><span class="acts"><button type="button" data-hnew="${esc(x.id)}">${x.status ? '다시 보내기' : '홈페이지로 보내기'}</button></span></div>`).join('')}</div>`;
  const tag = id => { const r = of(id); return !r ? '' : (r.gone ? ' <span class="tag ex">홈페이지에서 삭제됨</span>' : '') + (r.diff.some(d => d.both) ? ' <span class="tag s0">확인 필요</span>' : ''); };

  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-hsync],[data-hopen],[data-huse],[data-hgoto],[data-hsend],[data-hnew],[data-hgo],[data-hback],[data-hundo],[data-hclose]'), d = t?.dataset; if (!d || busy) return;
    if (t.closest('#gbody')) return inside(d);
    if ('hopen' in d) { open = !open; list(); document.querySelector('[data-hopen]')?.focus(); return; }
    if (d.hgoto) { await editor().open(d.hgoto); if (editor().now?.uid === d.hgoto) await inside({ hgo: '' }); return; }
    busy = true;
    try {
      if ('hsync' in d) {
        list(); const r = await db.homeSyncNow(); busy = false; await refresh();
        toast(r.error ? '홈페이지를 읽지 못했습니다. 이미 있는 상품은 그대로입니다.' : r.same || !(r.new + r.changed + r.gone) ? '홈페이지에서 바뀐 것이 없습니다.' : `${[r.new && `새 상품 ${r.new}개`, r.changed && `바뀐 상품 ${r.changed}개`, r.gone && `삭제된 상품 ${r.gone}개`].filter(Boolean).join(', ')}를 맞췄습니다.`);
      } else if (d.hnew) { await db.homeSendNew(d.hnew); busy = false; await refresh(); toast('홈페이지의 상품 수신함으로 보냈습니다. 가져오면 비노출로 등록됩니다.');
      } else { await db.homeResolve(d.hid, d.hk, d.huse); busy = false; await refresh(); toast(d.huse === 'home' ? '홈페이지 값으로 바꿨습니다.' : '여기 값을 남겼습니다.'); }
    } catch (x) { busy = false; list(); toast('처리하지 못했습니다. ' + failText(x)); }
  });
  return { bar, tag, draw };
}
