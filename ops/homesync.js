// 홈페이지 상품과 맞추기: 상품 목록 위의 안내 줄, 아직 홈페이지에 없는 변경 목록과 내보내기, 상품마다 붙는 표시.
// 값을 맞추고 내보내는 일은 데이터베이스(db/20, 22번)가 하고, 여기서는 보여 주고 고르기만 한다.
import * as db from './data.js?v=a1e44f01b0';
import { catOf, LODGES, SEASONS, SYMBOL, plain } from './card.js?v=a1e44f01b0';

const NAMES = { category_id: '권역', title: '제목', place: '지역명', title_sub: '제목 보조', meta_desc: '요약 설명', card_media: '카드 사진', card_labels: '리본', prep_text: '사진 위 문구', min_people: '최소 인원', airfare: '항공 포함 여부', period: '기간', stay_nights: '박수', dep_region: '출발 지역', dep_airports: '출발 공항', lodge: '숙소 위치', ticket_service: '항공 발권 서비스',
  rounds: '라운드', stay: '숙박', meals: '식사', flight_time: '비행시간', transfer_time: '이동 시간', hotel_golf_time: '호텔→골프장', meta_wide: '한 줄로 표시', checkpoint_top: '참고사항', checkpoint_top_bg: '참고사항 박스 색', checkpoint_bottom: '주의사항', checkpoint_bottom_bg: '주의사항 박스 색', card_tags: '카드 태그', price_mode: '카드 가격 방식', card_price: '카드 가격', card_price_original: '정가', card_currency: '통화', card_price_from: '"~부터" 표시', price_inquiry: '별도 문의', price_inquiry_text: '문의 문구',
  months: '추천 판매 시기', season_tags: '시즌', visibility: '홈페이지 노출', editors_pick: "EDITOR'S PICK", editors_pick_popup: '첫 화면 팝업', link_url: '연결 주소', 'detail.included': '포함사항', 'detail.not_included': '불포함사항', 'detail.notes': '공통 안내', 'detail.booking_policy': '예약 규정', 'detail.schedule_overview': '일정 개요', 'detail.extra_fees': '추가 요금 안내', 'detail.gallery': '사진 갤러리', 'detail.contact': '연락처', 'detail.loc_links': '위치 링크', 'detail.air': '항공편과 출발 요일' };
const WORDS = { included: '포함', excluded: '불포함', auto: '자동', manual: '직접 입력', show: '항상 보이기', hide: '숨기기', ...Object.fromEntries(LODGES), ...Object.fromEntries(SEASONS.map(s => [s[0], s[1]])) };
const cut = s => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 70) + '…' : t; };

// 두 값을 사람이 견줄 수 있는 짧은 글로 바꾼다.
export function show(k, v) {
  if (v == null) return '비어 있음'; if (k === 'category_id') return catOf(v)?.[1] || v; if (k === 'card_currency') return SYMBOL[v] || v; if (typeof v === 'boolean') return v ? '켬' : '끔'; if (typeof v === 'number') return v.toLocaleString('ko-KR');
  if (k === 'card_media') return '사진 ' + String(v.url).split('/').at(-1).slice(-24); if (k === 'detail.gallery') return `사진 ${v.length}장`; if (k === 'card_labels') return `리본 ${v.length}개`; if (k === 'months') return v.join(', ') + '월'; if (k === 'card_tags') return cut(v.map(t => plain(t?.text)).join(', '));
  if (k === 'detail.extra_fees') return cut(v.filter(f => f && f.kind !== 'divider').map(f => plain(f.title || `${f.label || ''} ${f.amount || ''}`)).join(', ')); if (k === 'detail.loc_links') return cut(Object.values(v).flat().map(x => x.name || x.url).join(', '));
  if (Array.isArray(v)) return cut(v.map(x => WORDS[x] || x).join(', ')); if (typeof v === 'object') return cut(Object.values(v).flat().join(', ')); return cut(WORDS[v] || plain(v));
}

export function homeSync({ D, esc, toast, refresh, failText, list, editor }) {
  let open = false, busy = false, ask = null, ed = null; const H = () => D().home, rows = () => H()?.rows || [], of = id => rows().find(r => r.id === id), title = id => { const p = D().products.find(x => x.id === id); return p?.draft_title?.trim() || p?.title || id; };
  const when = s => { const d = new Date(s), now = new Date(), t = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === now.toDateString() ? t : `${d.getMonth() + 1}/${d.getDate()} ${t}`; };

  function bar() {
    if (ed) ed = ask = null; const h = H(); if (!h || (!h.total && !h.error)) return ''; const diff = rows().filter(r => r.diff.length), n = diff.reduce((s, r) => s + r.diff.length, 0), both = diff.reduce((s, r) => s + r.diff.filter(d => d.both).length, 0), gone = rows().filter(r => r.gone).length;
    const old = h.checked_at && Date.now() - new Date(h.checked_at) > 36e5;
    return `<section class="card hs" aria-label="홈페이지와 맞추기"><div class="gh" style="margin:0"><div><b>홈페이지 상품 ${h.total}개와 맞추는 중</b><p class="mute">${h.checked_at ? `마지막 확인 ${when(h.checked_at)}` : '아직 확인하지 않았습니다.'}${gone ? `, 홈페이지에서 삭제된 상품 ${gone}개` : ''}</p></div><div class="hb"><button type="button" data-hsync ${busy ? 'disabled' : ''}>${busy ? '확인하는 중' : '지금 확인'}</button></div></div>
      ${h.error ? `<p class="warn">홈페이지를 읽지 못했습니다. 아래 상품은 ${h.synced_at ? when(h.synced_at) + '에 ' : ''}받은 내용입니다. (${esc(h.error)})</p>` : old ? '<p class="warn">한 시간 넘게 확인하지 못했습니다. 지금 확인을 눌러 주세요.</p>' : ''}
      ${both ? `<p class="warn">홈페이지와 여기에서 서로 다르게 고친 항목이 ${both}개 있습니다. 어느 쪽을 쓸지 골라 주세요.</p>` : ''}
      ${n ? `<p>여기에서 고쳤고 아직 홈페이지에 없는 항목이 ${n}개 있습니다. <button type="button" data-hopen aria-expanded="${open}">${open ? '접기' : '보기'}</button></p>${open ? table(diff) : ''}` : ''}${h.can_send && h.fresh?.length ? fresh(h.fresh) : ''}</section>`;
  }
  const table = diff => `<div class="hsd">${diff.map(r => `<h3>${esc(title(r.id))}${r.gone ? ' <span class="tag ex">홈페이지에서 삭제됨</span>' : ''}</h3>${items(r)}${send(r)}`).join('')}${H().can_send ? '' : '<p class="mute">여기에서 고친 내용을 홈페이지로 보내는 기능은 실제로 연결할 때 켭니다. 그때까지 홈페이지는 바뀌지 않습니다.</p>'}</div>`;
  const items = r => r.diff.map(d => `<div class="hsr ${d.both ? 'both' : ''}"><b>${esc(NAMES[d.k] || d.k)}</b><span><small>홈페이지</small>${esc(show(d.k, d.home))}</span><span><small>여기</small>${esc(show(d.k, d.tgt))}</span>
    <span class="acts">${H().can_send && !d.send ? '<small>홈페이지에서 고치는 항목</small>' : ''}<button type="button" data-huse="home" data-hid="${esc(r.id)}" data-hk="${esc(d.k)}" aria-label="${esc(NAMES[d.k] || d.k)}: 홈페이지 값 쓰기">홈페이지 값 쓰기</button>${d.both ? `<button type="button" data-huse="tgt" data-hid="${esc(r.id)}" data-hk="${esc(d.k)}" aria-label="${esc(NAMES[d.k] || d.k)}: 여기 값 쓰기">여기 값 쓰기</button>` : ''}</span></div>`).join('');
  // 내보내기는 한 번 더 확인한다. 누르면 손님 화면이 바로 바뀌기 때문이다.
  const send = r => { const n = r.diff.filter(d => d.send).length; if (!H().can_send || r.gone || !n) return ''; if (r.diff.some(d => d.both && d.send)) return '<p class="mute">다르게 고친 항목을 먼저 골라야 홈페이지에 반영할 수 있습니다.</p>';
    const two = r.table && r.diff.some(d => d.k === 'card_price') ? '<p class="warn">이 상품은 홈페이지에 요금표가 따로 있습니다. 카드 가격만 바뀌므로, 홈페이지 관리자 페이지에서 요금표도 함께 고쳐 주세요.</p>' : '';
    return `${two}<div class="hsp">${ask === r.id ? `<span class="warn">위 항목 ${n}개가 손님에게 바로 보입니다.</span><button type="button" class="go" data-hsend="${esc(r.id)}">반영</button><button type="button" data-hask="">취소</button>` : `<button type="button" class="go" data-hask="${esc(r.id)}">홈페이지에 반영</button>`}</div>`; };

  // 상품을 고치는 화면: 위쪽 줄의 단추(#hgo)와 그 아래 상자(#hpub). ed: { id, step: 'ask' 확인하는 중 | 'done' 반영함 | 'undone' 되돌림, n, log }
  const box = r => ed.step === 'done' ? `<p><b>${ed.n}개 항목을 홈페이지에 반영했습니다.</b></p><div class="hsp"><button type="button" data-hundo>되돌리기</button><button type="button" data-hclose>닫기</button></div>`
    : ed.step === 'undone' ? '<p><b>홈페이지를 반영하기 전 값으로 되돌렸습니다.</b></p><p class="mute">보냈던 값은 여기에 초안으로 남아 있습니다.</p><div class="hsp"><button type="button" data-hclose>닫기</button></div>'
    : `<b>홈페이지와 다른 내용</b><div class="hsd">${items(r)}${send(r)}${r.diff.some(d => d.send) ? '' : '<p class="mute">모두 홈페이지 관리자 페이지에서 고치는 항목이라 여기서 보낼 수 없습니다.</p>'}${r.diff.some(d => d.send) && !r.diff.some(d => d.both && d.send) ? '' : '<div class="hsp"><button type="button" data-hclose>닫기</button></div>'}</div>`;
  function draw(n) {
    const w = editor().now, b = document.querySelector('#hgo'), x = document.querySelector('#hpub'); if (!w || !b || !x) return; const r = of(w.uid);
    if (ed && (ed.id !== w.uid || ed.step === 'ask' && (w.dirty || !r?.diff.length))) ed = ask = null;   // 더 고치면 확인 상자를 닫고, 다시 누를 때 새로 보여 준다
    b.hidden = !H()?.can_send || !r || r.gone || !n; b.disabled = busy; const h = ed ? `<section class="card hs" role="status">${box(r)}</section>` : ''; if (x.dataset.h !== h) { x.innerHTML = h; x.dataset.h = h; }
  }
  const shown = s => { const x = document.querySelector('#hpub'); x?.scrollIntoView({ block: 'start' }); (x?.querySelector(s) || x?.querySelector('button'))?.focus({ preventScroll: true }); };
  // 보내거나 고른 뒤에는 데이터베이스의 내용으로 화면을 다시 연다.
  const again = async next => { const e = editor(), ok = await refresh() && await e.reload().then(() => true, () => false); ed = next; if (!next) ask = null; busy = false; list(); if (!ok) toast('처리했지만 화면을 새로 그리지 못했습니다. 새로고침해 주세요.'); };
  async function inside(d) {
    const e = editor(), id = e.now?.uid; if (!id) return;
    if ('hclose' in d || 'hask' in d && !d.hask) { ed = ask = null; list(); document.querySelector('#hgo:not([hidden])')?.focus(); return; }
    if (d.hask) { ask = id; list(); shown('[data-hsend]'); return; }
    busy = true; list();
    try {
      if (!await e.flush()) { busy = false; list(); toast('초안을 저장하지 못했습니다. 연결을 확인한 뒤 다시 눌러 주세요.'); return; }
      if ('hgo' in d) { const ok = await refresh(); busy = false; if (ok && of(id)?.diff.length) { ed = { id, step: 'ask' }; ask = id; } list(); if (ed) shown('[data-hsend]'); else if (ok) toast('홈페이지와 같은 내용입니다.'); }
      else if (d.hsend) { const r = await db.homePublish(id, of(id).rev); ask = null; await again({ id, step: 'done', n: r.sent.length, log: r.log }); shown('[data-hclose]'); }
      else if ('hundo' in d) { await db.homeUndo(id, ed.log); await again({ id, step: 'undone' }); shown('[data-hclose]'); }
      else { await db.homeResolve(id, d.hk, d.huse); await again({ id, step: 'ask' }); toast(d.huse === 'home' ? '홈페이지 값으로 바꿨습니다.' : '여기 값을 남겼습니다.'); if (ed) shown('[data-hsend]'); }
    } catch (x) { busy = false; ed = ask = null; await refresh(); toast('처리하지 못했습니다. ' + failText(x)); }
  }
  const STAT = { pending: '홈페이지 관리자 페이지의 상품 수신함에서 가져오기를 기다리는 중', imported: '가져왔습니다. 지금 확인을 누르면 연결됩니다', dismissed: '홈페이지에서 무시함' };
  const fresh = a => `<div class="hsd"><h3>아직 홈페이지에 없는 상품 ${a.length}개</h3>${a.map(x => `<div class="hsr new"><b>${esc(title(x.id))}</b><span>${STAT[x.status] || '보낸 적 없음'}</span><span class="acts"><button type="button" data-hnew="${esc(x.id)}">${x.status ? '다시 보내기' : '홈페이지로 보내기'}</button></span></div>`).join('')}</div>`;
  const tag = id => { const r = of(id); return !r ? '' : (r.gone ? ' <span class="tag ex">홈페이지에서 삭제됨</span>' : '') + (r.diff.some(d => d.both) ? ' <span class="tag s0">확인 필요</span>' : ''); };

  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-hsync],[data-hopen],[data-huse],[data-hask],[data-hsend],[data-hnew],[data-hgo],[data-hundo],[data-hclose]'), d = t?.dataset; if (!d || busy) return;
    if (t.closest('#gbody')) return inside(d);
    if ('hopen' in d) { open = !open; list(); document.querySelector('[data-hopen]')?.focus(); return; }
    if ('hask' in d) { ask = d.hask || null; list(); document.querySelector(ask ? '[data-hsend]' : '[data-hask]')?.focus(); return; }
    busy = true;
    try {
      if ('hsync' in d) {
        list(); const r = await db.homeSyncNow(); busy = false; await refresh();
        toast(r.error ? '홈페이지를 읽지 못했습니다. 이미 있는 상품은 그대로입니다.' : r.same || !(r.new + r.changed + r.gone) ? '홈페이지에서 바뀐 것이 없습니다.' : `${[r.new && `새 상품 ${r.new}개`, r.changed && `바뀐 상품 ${r.changed}개`, r.gone && `삭제된 상품 ${r.gone}개`].filter(Boolean).join(', ')}를 맞췄습니다.`);
      } else if (d.hsend) {
        const id = d.hsend, r = await db.homePublish(id, of(id).rev); busy = false; ask = null; await refresh();
        toast(`${title(id)}: ${r.sent.length}개 항목을 홈페이지에 반영했습니다.`, async () => { try { await db.homeUndo(id, r.log); await refresh(); toast('홈페이지를 반영하기 전 값으로 되돌렸습니다.'); } catch (x) { toast('되돌리지 못했습니다. ' + failText(x)); } });
      } else if (d.hnew) { await db.homeSendNew(d.hnew); busy = false; await refresh(); toast('홈페이지의 상품 수신함으로 보냈습니다. 가져오면 비노출로 등록됩니다.');
      } else { await db.homeResolve(d.hid, d.hk, d.huse); busy = false; await refresh(); toast(d.huse === 'home' ? '홈페이지 값으로 바꿨습니다.' : '여기 값을 남겼습니다.'); }
    } catch (x) { busy = false; ask = null; list(); toast('처리하지 못했습니다. ' + failText(x)); }
  });
  return { bar, tag, draw };
}
