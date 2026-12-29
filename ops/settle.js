// 정산 화면: 팀별 정산, 입출금 장부, 월별 합계와 팀 하나의 정산 칸. 계산은 모두 데이터베이스(db/25_settlement.sql)가 하고 여기서는 보여 주고 적기만 한다.
import * as db from './data.js?v=0a5f4135fe';

const LABEL = { KRW: '원', MYR: 'RM', USD: '달러' }, HQ = '본사 통장', SITE = '현지 현금';
const CATS = { 수입: ['여행 대금', '거래처 환불 받음', '송영비', '현장 판매', '기타 수입'], 지출: ['거래처 송금', '취소 환불', '여행사 수수료', '여행자보험', '식대·식료품', '차량·주유', '현지 수당', '소모품·사무용품', '교통비', '수수료·구독료', '세금·보험료', '기타 지출'] };
const HELD = ['카트 진입비', '캐디피·팁', '대납', '운영자금'], SUPPLY = ['거래처 송금', '여행사 수수료', '거래처 환불 받음'], TEAMED = ['여행 대금', '취소 환불'], KINDS = [['수입', '들어온 돈'], ['지출', '나간 돈'], ['옮김', '옮긴 돈 (환전)']];
const STAGE = ['출발 전', '여행 중', '정산할 차례', '정산 완료', '예약 대기', '취소'], AGENT = '에이전시 수수료';
const IC = { due: '<path d="M4 8h16v11H4z"/><path class="g" d="M4 12h16"/><path d="M8 5h8"/>', owe: '<path d="M4 12h13"/><path class="g" d="m12 6 6 6-6 6"/><path d="M20 5v14"/>', todo: '<path d="M6 3h12v18H6z"/><path class="g" d="m9 13 2 2 4-5"/>', wait: '<circle cx="12" cy="12" r="8.5"/><path class="g" d="M12 7v5l3 2"/>', diff: '<path d="M4 19h16"/><path class="g" d="M7 16V9M12 16V5M17 16v-5"/>' };
const catName = c => c === '취소 환불' ? '고객 환불' : c, curName = c => LABEL[c] || c, clean = s => String(s ?? '').replace(/[,\s]/g, ''), num = s => Number(clean(s)) || 0, fmt = n => Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
const uuid = () => crypto.randomUUID(), nextM = (m, n) => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };

export function settle({ D, S, esc, won, day, opt, toast, failText, refresh, draw, endOf }) {
  const $ = s => document.querySelector(s), cash = (n, c) => c === 'KRW' ? won(Math.round(n)) : `${fmt(n)} ${curName(c)}`;
  let B = null, busy = false, F = null, N = null, H = null;   // B: 데이터베이스가 계산한 내용, F: 새로 적는 거래, N: 새로 적는 청구액, H: 여권번호 지우기를 미루는 이유
  let T = { tab: 'team', f: 'all', team: null, doc: false, month: null, w: '', un: false, cur: '', quarter: null, open: false, closed: true };
  const blank = (kind = '수입') => ({ kind, date: D().today, booking: '', category: { 수입: '여행 대금', 지출: '거래처 송금', 옮김: '' }[kind], payee: '', amount: '', krw: '', currency: 'KRW', wallet: HQ, memo: '', to_wallet: SITE, to_currency: 'MYR', to_amount: '', twice: false, requestId: uuid() });
  const curs = () => ['KRW', ...new Set(['MYR', 'USD', ...D().fx.map(f => f.currency)])], rate = c => c === 'KRW' ? 1 : D().fx.find(f => f.currency === c)?.rate || null;
  async function load() { T.month ??= D()?.today.slice(0, 7) ?? new Date(Date.now() + 324e5).toISOString().slice(0, 7); B = await db.books({ month: T.month, team: T.doc ? T.team : null }); }
  const teams = () => B.teams.map(t => { const b = D().bookings.find(x => x.booking_id === t.booking_id); if (!b) return null; const end = endOf(b), off = t.booking_status === '예약취소', stage = t.closed ? 3 : off ? 5 : t.booking_status === '예약대기' ? 4 : end < D().today ? 2 : b.departure_date <= D().today ? 1 : 0; return { ...t, b, end, off, stage, id: t.booking_id, ask: t.balance - t.wait_in, name: b.customer_name }; }).filter(Boolean);
  const pass = c => D().pass?.[c.id] || { n: 0, names: 0, rows: [] };   // 여권번호의 상태(26번). 번호 자체는 여기로 오지 않는다
  const listed = () => teams().filter(c => c.stage !== 4 && (!c.off || c.revenue || c.owe || c.cost || c.extra || c.held || c.wait_n || pass(c).n)), team = id => teams().find(c => c.id === Number(id));
  const sum = (a, k) => a.reduce((s, x) => s + Math.max(0, x[k]), 0), flow = m => B.months.filter(r => r.m === m && !HELD.includes(r.category)).reduce((s, r) => s + (r.kind === '수입' ? 1 : -1) * r.krw, 0);

  function cards() {
    const C = listed(), a = C.filter(c => c.balance > 0), b = C.filter(c => c.owe > 0), late = a.filter(c => c.b.overdue).length, w = B.waiting.length, m = D().today.slice(0, 7), d = flow(m);
    const on = k => k === 'wait' ? T.tab === 'led' && T.un : k === 'diff' ? T.tab === 'mon' : T.tab === 'team' && T.f === k;
    $('#filters').innerHTML = [['due', '받을 돈', won(sum(a, 'balance')), `${a.length}팀${late ? `, 기한 지남 ${late}팀` : ''}`], ['owe', '보낼 돈', won(sum(b, 'owe')), `${b.length}팀`], ['todo', '정산할 차례', C.filter(c => c.stage === 2).length + '<i>팀</i>', '여행을 마친 팀'], ['wait', '확인할 거래', w + '<i>건</i>', w ? '통장에서 아직 못 본 돈' : '모두 확인했습니다'], ['diff', `${+m.slice(5)}월 차액`, (d > 0 ? '+' : '') + won(d), '들어온 돈 − 나간 돈']]
      .map(([k, n, v, s]) => `<button data-s="card" data-x="${k}" aria-pressed="${on(k)}"><span>${n}</span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg><b>${v}</b><small>${s}</small></button>`).join('');
  }

  const VIEW = {
    team() {
      const pick = { all: () => true, due: c => c.balance > 0, owe: c => c.owe > 0, todo: c => c.stage === 2 }[T.f], q = S.q.trim().toLowerCase(), C = listed().filter(c => pick(c) && (T.closed || c.stage !== 3) && (!q || `${c.name} ${c.b.product_title} ${c.b.booking_no}`.toLowerCase().includes(q))).sort((a, b) => (a.stage === 3) - (b.stage === 3) || b.b.departure_date.localeCompare(a.b.departure_date)), all = k => C.reduce((s, c) => s + c[k], 0);
      return `<div class="sub"><p class="mute">팀을 누르면 받을 돈과 보낼 돈을 처리하고 정산을 마감합니다.</p><label class="ck"><input type="checkbox" id="s-closed" ${T.closed ? 'checked' : ''}>마감한 팀도 보기</label>${T.f !== 'all' ? '<button data-s="all">전체 팀 보기</button>' : ''}</div>
      <table class="lst"><thead><tr><th>팀</th><th>진행</th><th>여행 날짜</th><th class="n">판매 총액</th><th class="n">받을 돈</th><th class="n">보낼 돈</th><th class="n">이익</th></tr></thead><tbody>${C.map(c => `<tr class="${T.team === c.id ? 'on' : ''}"><td data-l="팀"><div><button class="lk" data-s="team" data-x="${c.id}">${esc(c.name)}</button><small>${esc(c.b.product_title)}, ${c.b.people}명</small></div></td><td data-l="진행"><span class="stg s${c.stage}">${STAGE[c.stage]}</span></td><td data-l="여행 날짜">${day(c.b.departure_date)} ~ ${day(c.end)}</td><td class="n" data-l="판매 총액">${won(c.revenue)}</td>
        <td class="n" data-l="받을 돈"><div>${c.balance > 0 ? `<b class="${c.b.overdue ? 'warn' : ''}">${won(c.balance)}</b><small>${c.b.overdue ? '기한 지남' : '기한'} ${day(c.b.balance_due_date)}</small>` : c.balance < 0 ? `<b class="warn">${won(-c.balance)}</b><small>더 받음</small>` : '<span class="mute">다 받음</span>'}</div></td><td class="n" data-l="보낼 돈"><div>${c.no_rate ? '<b class="warn">환율 없음</b>' : c.owe > 0 ? `<b>${won(c.owe)}</b>${c.open_lines.length ? '<small>견적 원가 포함</small>' : ''}` : '<span class="mute">다 보냄</span>'}</div></td><td class="n" data-l="이익"><div><b class="${c.profit < 0 ? 'warn' : ''}">${c.no_rate ? '미정' : won(c.profit)}</b><small>${c.stage === 3 ? '확정' : '예상'}</small></div></td></tr>`).join('') || '<tr><td colspan="7">해당하는 팀이 없습니다.</td></tr>'}
        ${C.length ? `<tr class="tot"><td data-l="합계">${C.length}팀 합계</td><td></td><td></td><td class="n" data-l="판매 총액">${won(all('revenue'))}</td><td class="n" data-l="받을 돈">${won(sum(C, 'balance'))}</td><td class="n" data-l="보낼 돈">${won(sum(C, 'owe'))}</td><td class="n" data-l="이익">${won(all('profit'))}</td></tr>` : ''}</tbody></table>`;
    },
    led() {
      const q = S.q.trim().toLowerCase(), R = (T.un ? B.waiting : B.rows).filter(r => (!T.w || r.wallet === T.w || r.to_wallet === T.w) && (!q || [r.memo, r.payee, catName(r.category), team(r.booking)?.name].join(' ').toLowerCase().includes(q))), add = k => R.filter(r => r.ok && !r.void && r.kind === k).reduce((s, r) => s + r.krw, 0), site = ['KRW', 'MYR', 'USD', ...Object.keys(B.site).filter(c => !LABEL[c] && B.site[c])];
      return `<section class="card have" aria-label="지금 있는 돈"><div><small>${HQ}</small><b class="${B.hq < 0 ? 'warn' : ''}">${won(B.hq)}</b></div>${site.map(c => `<div><small>${SITE} (${{ KRW: '원화', MYR: '링깃', USD: '달러' }[c] || c})</small><b class="${B.site[c] < 0 ? 'warn' : ''}">${cash(B.site[c] || 0, c)}</b></div>`).join('')}</section>${opening()}
      <section class="card entry" aria-label="새로 적기">${entry()}</section>
      <div class="sub">${T.un ? '<b>모든 달의 확인할 거래</b>' : `<div class="mon"><button data-s="mon" data-x="-1" aria-label="이전 달">‹</button><b>${T.month.slice(0, 4)}년 ${+T.month.slice(5)}월</b><button data-s="mon" data-x="1" aria-label="다음 달" ${T.month >= D().today.slice(0, 7) ? 'disabled' : ''}>›</button></div>`}<div class="seg" role="group" aria-label="어느 돈">${[['', '전체'], [HQ, '본사'], [SITE, '현지']].map(([k, n]) => `<button data-s="w" data-x="${k}" aria-pressed="${T.w === k}">${n}</button>`).join('')}</div><label class="ck"><input type="checkbox" id="s-un" ${T.un ? 'checked' : ''}>확인할 거래만</label></div>
      <table class="lst" id="ledger"><thead><tr><th>날짜</th><th>분류</th><th>팀과 내용</th><th class="n">들어온 돈</th><th class="n">나간 돈</th><th>확인</th><th></th></tr></thead><tbody>${R.map(line).join('') || `<tr><td colspan="7">${T.un ? '확인할 거래가 없습니다.' : '이 달에 적은 거래가 없습니다.'}</td></tr>`}
      ${R.length && !T.un ? `<tr class="tot"><td data-l="합계">합계</td><td></td><td data-l="기준"><small>원화로 바꾼 금액. 확인 전, 취소, 옮긴 돈은 뺍니다.</small></td><td class="n" data-l="들어온 돈">${won(add('수입'))}</td><td class="n" data-l="나간 돈">${won(add('지출'))}</td><td></td><td></td></tr>` : ''}</tbody></table>`;
    },
    mon() {
      const now = D().today.slice(0, 7), q = T.quarter ??= `${now.slice(0, 5)}${String(Math.floor((now.slice(5) - 1) / 3) * 3 + 1).padStart(2, '0')}`, M = [0, 1, 2].map(n => nextM(q, n)), c1 = T.cur, f = n => n ? c1 && c1 !== 'KRW' ? cash(n, c1) : won(n) : '<span class="mute">-</span>', R = B.months.filter(r => !c1 || r.currency === c1), v = r => c1 ? r.amount : r.krw;
      const cell = (k, t) => M.map(m => R.filter(r => r.kind === k && r.m === m && t(r.category)).reduce((s, r) => s + v(r), 0)), tr = (n, a, c = '') => `<tr class="${c}"><td>${n}</td>${[...a, a.reduce((x, y) => x + y, 0)].map(x => `<td class="n">${f(x)}</td>`).join('')}</tr>`, head = t => `<tr class="hd2"><td colspan="5">${t}</td></tr>`, own = c => !HELD.includes(c);
      const block = (k, t) => { const cs = [...new Set([...CATS[k], ...R.filter(r => r.kind === k && own(r.category)).map(r => r.category)])]; return head(t) + cs.map(c => [c, cell(k, x => x === c)]).filter(([, a]) => a.some(Boolean)).map(([c, a]) => tr(esc(catName(c)), a)).join('') + tr('합계', cell(k, own), 'tot'); };
      const i = cell('수입', own), o = cell('지출', own), hold = HELD.map(c => [c, cell('수입', x => x === c).map((n, j) => n - cell('지출', x => x === c)[j])]).filter(([, a]) => a.some(Boolean)), pro = M.map(m => listed().filter(c => c.b.departure_date.startsWith(m)).reduce((s, c) => s + c.profit, 0));
      return `<div class="sub"><div class="mon"><button data-s="q" data-x="-3" aria-label="이전 분기">‹</button><b>${q.slice(0, 4)}년 ${(q.slice(5) - 1) / 3 + 1}분기</b><button data-s="q" data-x="3" aria-label="다음 분기">›</button></div><div class="seg" role="group" aria-label="통화">${[['', '원화로 모두'], ['KRW', '원화만'], ['MYR', '링깃만'], ['USD', '달러만']].map(([k, n]) => `<button data-s="cur" data-x="${k}" aria-pressed="${T.cur === k}">${n}</button>`).join('')}</div></div>
      <section class="card"><div class="wrap"><table class="mtx"><thead><tr><th>분류</th>${M.map(m => `<th class="n">${+m.slice(5)}월</th>`).join('')}<th class="n">합계</th></tr></thead><tbody>${block('수입', '들어온 돈')}${block('지출', '나간 돈')}${tr('차액 (들어온 돈 − 나간 돈)', i.map((x, n) => x - o[n]), 'tot')}
      ${hold.length ? head('맡은 돈 (위 합계에 넣지 않음)') + hold.map(([c, a]) => tr(c, a)).join('') : ''}${c1 ? '' : head('참고') + tr('그 달에 출발한 팀의 이익', pro)}</tbody></table></div><p class="mute"><small>장부에 적은 거래를 더한 표라 따로 입력하지 않습니다. 차액은 돈이 움직인 달 기준이고, 팀 이익은 출발한 달 기준이라 서로 다릅니다.</small></p></section>`;
    }
  };

  function opening() {
    const o = B.opening, v = (k, x) => `<label>${k}<input data-op="${x}" inputmode="decimal" value="${fmt(x === 'hq' ? o.hq || 0 : o.site?.[x] || 0)}"></label>`;
    return `<details id="s-open" ${T.open ? 'open' : ''}><summary>${o.from ? `시작 금액 (${day(o.from)}부터 셈)` : '시작 금액을 넣으면 실제 잔액과 맞습니다'}</summary><form id="s-fo"><label>이 날짜 아침 기준<input type="date" id="s-of" required max="${D().today}" value="${o.from || D().today}"></label>${v(HQ + ' (원)', 'hq')}${v('현지 원화', 'KRW')}${v('현지 링깃', 'MYR')}${v('현지 달러', 'USD')}<button ${busy ? 'disabled' : ''}>시작 금액 저장</button><p class="mute"><small>그날부터 적은 거래만 더해서 지금 있는 돈을 셉니다. 월별 합계와 팀 이익은 바뀌지 않습니다.</small></p></form></details>`;
  }

  function line(r) {
    const t = team(r.booking), v = r.void ? 'void' : '', amt = `<div><b class="${v} ${r.kind === '수입' ? 'in' : ''}">${cash(r.amount, r.currency)}</b>${r.currency !== 'KRW' ? `<small>${won(r.krw)}</small>` : ''}</div>`, dis = busy ? 'disabled' : '';
    const what = r.kind === '옮김' ? `${r.wallet} ${cash(r.amount, r.currency)} → ${r.to_wallet} ${cash(r.to_amount, r.to_currency)}` : [t ? `<button class="lk" data-s="team" data-x="${t.id}">${esc(t.name)}</button>` : '', esc(r.payee)].filter(Boolean).join(' · ') || '<span class="mute">팀 없음</span>';
    return `<tr class="${r.ok || r.void ? '' : 'un'}"><td data-l="날짜">${day(r.date)}</td><td data-l="분류"><span class="tagc ${HELD.includes(r.category) || r.kind === '옮김' ? 'hold' : ''}">${esc(catName(r.category))}</span></td><td data-l="팀과 내용"><div class="${v}">${what}<small>${[r.kind === '옮김' ? '' : r.wallet, esc(r.memo)].filter(Boolean).join(', ')}</small></div></td><td class="n" data-l="들어온 돈">${r.kind === '수입' ? amt : ''}</td><td class="n" data-l="나간 돈">${r.kind === '지출' ? amt : ''}</td>
      <td data-l="확인">${r.void ? '<span class="mute">취소함</span>' : `<label class="ck"><input type="checkbox" data-ok="${r.id}" ${r.ok ? 'checked' : ''} ${t?.closed ? 'disabled' : dis} aria-label="${day(r.date)} ${esc(catName(r.category))} 확인">${r.ok ? '' : '<span class="warn">확인 전</span>'}</label>`}</td><td>${t?.closed ? '<small>마감됨</small>' : `<button class="lk" data-s="void" data-x="${r.id}" data-on="${r.void ? 0 : 1}" ${dis}>${r.void ? '되살리기' : '취소'}</button>`}</td></tr>`;
  }

  const krwHint = () => { const r = rate(F.currency), a = num(F.amount); return !r ? '환율 없음' : a ? fmt(Math.round(a * r)) : `1 ${curName(F.currency)} = ${fmt(r)}원`; };
  function chips() {
    const c = F.booking && team(F.booking); if (!c) return [];
    if (F.kind === '수입') return c.ask > 0 && !c.off ? [[`${c.wait_in ? '확인 전 입금을 뺀 ' : ''}남은 금액 ${won(c.ask)}`, { category: '여행 대금', amount: c.ask, currency: 'KRW', wallet: HQ }]] : [];
    return [...c.bills.filter(b => b.rest > 0).map(b => [`${b.payee} ${cash(b.rest, b.currency)}`, { category: b.what === '여행사 수수료' ? '여행사 수수료' : '거래처 송금', payee: b.payee, amount: b.rest, currency: b.currency, wallet: b.currency === 'MYR' ? SITE : HQ }]), ...c.owe - c.bill_owe > 0 ? [[`견적 원가에서 남은 ${won(c.owe - c.bill_owe)}`, { category: '거래처 송금', amount: c.owe - c.bill_owe, currency: 'KRW', wallet: HQ }]] : [], ...c.off && c.paid > 0 ? [[`받은 돈 전액 환불 ${won(c.paid)}`, { category: '취소 환불', amount: c.paid, currency: 'KRW', wallet: HQ }]] : []];
  }
  const curOpt = v => curs().map(c => opt(c, curName(c), v)).join(''), walOpt = v => [HQ, SITE].map(w => opt(w, w, v)).join('');
  function entry() {
    F ??= blank(); const cs = chips(), wide = F.kind !== '옮김' && F.currency !== 'KRW', L = teams().filter(c => c.stage !== 3 && (!c.off || c.paid || c.owe || String(c.id) === F.booking)).sort((a, b) => a.b.departure_date.localeCompare(b.b.departure_date));
    const inp = (k, c, n, a = '') => `<label class="${c}">${n}<input id="e-${k}" data-e="${k}" value="${esc(F[k])}" autocomplete="off" ${a}></label>`, sel = (k, c, n, o) => `<label class="${c}">${n}<select id="e-${k}" data-e="${k}">${o}</select></label>`, date = `<label class="c2">날짜<input type="date" id="e-date" data-e="date" required max="${D().today}" value="${F.date}"></label>`, go = `<div class="c2"><button class="go" ${busy ? 'disabled' : ''}>${F.twice ? '그래도 저장' : '저장'}</button></div>`, dec = 'inputmode="decimal"';
    const dup = F.twice ? '<p class="c12 warn">날짜, 팀, 분류, 금액이 같은 거래가 이미 있습니다. 두 번 적는 것이 아닌지 확인해 주세요.</p>' : '', head = `<div class="seg" role="group" aria-label="구분">${KINDS.map(([k, n]) => `<button type="button" data-s="kind" data-x="${k}" aria-pressed="${F.kind === k}">${n}</button>`).join('')}</div>`;
    if (F.kind === '옮김') return `${head}<form id="s-fe">${date}${sel('wallet', 'c2', '어디에서', walOpt(F.wallet))}${inp('amount', 'c2', '보낸 금액', dec)}${sel('currency', 'c2', '통화', curOpt(F.currency))}${sel('to_wallet', 'c2', '어디로', walOpt(F.to_wallet))}${inp('to_amount', 'c2', '받은 금액', dec)}${sel('to_currency', 'c2', '통화', curOpt(F.to_currency))}${inp('memo', 'c5', '내용 (선택)', 'maxlength="100"')}${go}${dup}<p class="c12 mute"><small>환전과 운영비 이동은 수입도 지출도 아니어서 합계와 이익에 넣지 않습니다.</small></p></form>`;
    return `${head}<form id="s-fe">${date}${sel('booking', 'c3', '팀', opt('', '팀 없음 (회사 비용)', F.booking) + L.map(c => opt(c.id, `${c.name} (${day(c.b.departure_date)})`, F.booking)).join(''))}${sel('category', 'c3', '분류', `<optgroup label="${F.kind === '수입' ? '들어온 돈' : '나간 돈'}">${CATS[F.kind].map(c => opt(c, catName(c), F.category)).join('')}</optgroup><optgroup label="맡은 돈 (이익에 넣지 않음)">${HELD.map(c => opt(c, c, F.category)).join('')}</optgroup>`)}${inp('payee', 'c4', '거래처나 쓴 곳 (선택)', 'list="s-who" maxlength="60"')}
      ${cs.length ? `<div class="c12 sg"><small class="mute">눌러서 채우기</small>${cs.map((s, i) => `<button type="button" data-s="chip" data-x="${i}">${esc(s[0])}</button>`).join('')}</div>` : ''}${inp('amount', 'c2', '금액', dec)}${sel('currency', 'c2', '통화', curOpt(F.currency))}${wide ? inp('krw', 'c2', '원화로 (비우면 자동)', `${dec} placeholder="${krwHint()}"`) : ''}${sel('wallet', 'c2', '어느 돈', walOpt(F.wallet))}${inp('memo', wide ? 'c2' : 'c4', '내용 (선택)', 'maxlength="100"')}${go}${dup}</form><datalist id="s-who">${B.payees.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
  }

  // 팀 하나의 정산
  function panel() {
    const el = $('#panel'), c = B && T.team && team(T.team); document.body.classList.toggle('open', !!c); el.hidden = !c; if (!c) return;
    const off = !!c.closed, dis = busy ? 'disabled' : '', y = el.scrollTop, done = [['받을 돈이 없음', c.balance === 0], ['보낼 돈이나 돌려받을 돈이 없음', !c.no_rate && c.owe === 0 && c.bill_refund === 0], ['확인할 거래가 없음', !c.wait_n], c.off ? ['취소한 예약임', true] : ['여행이 끝남', c.stage >= 2 && c.stage < 4], ...pass(c).had ? [[pass(c).hold ? '여권번호 지우기를 미룸' : '여권 사진과 사본을 지움', !!(pass(c).hold || pass(c).copies)]] : []], W = B.waiting.filter(r => r.booking === c.id);
    el.innerHTML = `<div class="ph"><div><strong>${esc(c.name)}</strong><span class="mute">${esc(c.b.product_title)}, ${c.b.people}명<br>${day(c.b.departure_date)} ~ ${day(c.end)}, ${STAGE[c.stage]}</span></div><button data-close>닫기</button></div>
    <div class="due"><span>${off ? '확정한 이익' : '예상 이익'}</span><strong>${c.no_rate ? '미정' : won(c.profit)}</strong><span class="mute">${c.no_rate ? '상품·요금 화면에서 환율을 넣어 주세요.' : `1인당 ${won(Math.round(c.profit / c.b.people))}${c.revenue ? `, 판매액의 ${(c.profit / c.revenue * 100).toFixed(1)}%` : ''}`}</span></div>
    <h2>받을 돈</h2><dl><dt>${c.off ? '취소 뒤 돌려주지 않은 돈' : '판매 총액'}</dt><dd>${won(c.revenue)}</dd>${c.b.adjustment && !c.off ? `<dt>그 가운데 조정: ${esc(c.b.adjustment_note)}</dt><dd>${won(c.b.adjustment)}</dd>` : ''}<dt>받은 돈 (환불 뺌)</dt><dd>${won(c.paid)}</dd><dt class="t">${c.balance < 0 ? '더 받은 금액' : '남은 금액'}</dt><dd class="t ${c.b.overdue || c.balance < 0 ? 'warn' : ''}">${won(Math.abs(c.balance))}</dd></dl>
    ${W.length ? `<p class="warn sp">확인 전 거래 ${W.length}건은 아직 넣지 않았습니다.</p>${W.map(r => `<p>${day(r.date)} ${esc(catName(r.category))} ${cash(r.amount, r.currency)} <button class="lk" data-s="okb" data-x="${r.id}" ${dis}>확인함</button></p>`).join('')}` : ''}${!off && !c.off && c.ask > 0 ? `<div class="acts"><button class="go" data-s="recv" ${dis}>${c.wait_in ? '나머지' : '남은'} ${won(c.ask)} 받음</button><button data-s="goto" data-x="수입" ${dis}>나눠서 적기</button></div>` : ''}
    <h2>보낼 돈</h2>${c.bills.map((b, i) => `<div class="bill"><div><span><b>${esc(b.payee)}</b>${b.what || b.covers.length ? `<br><small class="mute">${esc(b.what || b.covers.join(', '))}</small>` : ''}</span><span class="n">${b.rest > 0 ? `<b>${cash(b.rest, b.currency)}</b><br><small class="mute">남음</small>` : b.rest < 0 ? `<b class="warn">${cash(-b.rest, b.currency)}</b><br><small class="mute">돌려받을 돈</small>` : '<span class="mute">다 보냄</span>'}</span></div><label for="s-b${i}">청구액 <input id="s-b${i}" data-bill="${b.id}" inputmode="decimal" value="${fmt(b.amount)}" ${off ? 'disabled' : dis}> ${esc(curName(b.currency))}</label><div><small class="mute">보낸 돈 ${cash(b.sent, b.currency)}</small>${off ? '' : `<span>${b.sent ? '' : `<button data-s="drop" data-x="${b.id}" ${dis}>지우기</button> `}${b.rest > 0 ? `<button data-s="send" data-x="${b.id}" ${dis}>${b.currency === 'KRW' ? '남은 금액 보냄' : '송금 적기'}</button>` : ''}</span>`}</div></div>`).join('')}
    ${c.open_lines.length ? `<div class="bill"><div><b>${c.bills.length ? '청구액을 안 적은 원가' : '견적 원가'}</b><b>${won(c.est)}</b></div><dl>${c.open_lines.map(l => `<dt>${esc(l.name)}</dt><dd>${won(l.amount)}</dd>`).join('')}</dl><p class="mute"><small>거래처가 청구한 금액을 적기 전까지는 견적 금액으로 계산합니다.</small></p></div>` : !c.bills.length ? '<p class="mute">적힌 원가가 없습니다.</p>' : ''}${c.loose ? `<p class="mute">청구액 없이 보낸 돈 ${won(c.loose)}</p>` : ''}
    ${off ? '' : N ? billForm(c) : `<div class="acts"><button data-s="nbill" ${dis}>거래처 청구액 적기</button><button data-s="goto" data-x="지출" ${dis}>보낸 돈 적기</button></div>`}
    <h2>이익 계산</h2><dl><dt>판매 총액</dt><dd>${won(c.revenue)}</dd><dt>거래처와 여행사에 줄 돈</dt><dd>${c.no_rate ? '미정' : `−${won(c.cost)}`}</dd><dt>현장 수입과 비용</dt><dd>${c.extra >= 0 ? '+' : '−'}${won(Math.abs(c.extra))}</dd><dt class="t">이익</dt><dd class="t">${c.no_rate ? '미정' : won(c.profit)}</dd></dl>${c.held ? `<p class="mute sp"><small>${c.held > 0 ? `맡은 돈 ${won(c.held)}은 골프장 등에 전달할 돈이라` : `대신 내준 돈 ${won(-c.held)}은 돌려받을 돈이라`} 이익에 넣지 않았습니다.</small></p>` : ''}
    ${passBox(c, off, dis)}<h2>정산 마감</h2>${off ? `<p>${day(c.closed)}에 마감했습니다. 이 팀의 거래와 금액은 바뀌지 않습니다.</p><div class="acts"><button data-s="open" ${dis}>다시 열기</button></div>` : `<ul class="chk">${done.map(([n, ok]) => `<li><span class="${ok ? 'yes' : 'no'}">${ok ? '✓' : ''}</span>${n}</li>`).join('')}</ul><button class="go" data-s="shut" ${done.every(x => x[1]) && !busy ? '' : 'disabled'}>이익 ${won(c.profit)}으로 마감</button>${!pass(c).hold && gone(c) ? `<p class="warn sp"><small>마감하면 ${gone(c)}이 지워지고 되돌릴 수 없습니다.</small></p>` : ''}`}
    <h2>정산서</h2><button data-s="doc" aria-expanded="${T.doc}">${T.doc ? '접기' : '미리보기'}</button>${T.doc ? doc(c) : ''}`; el.scrollTop = y;
  }
  const gone = c => [pass(c).n ? `여권번호 ${pass(c).n}명분` : '', pass(c).names ? `영문 이름 ${pass(c).names}명분` : ''].filter(Boolean).join('과 ');
  function passBox(c, off, dis) {
    const a = pass(c); if (!a.had && !a.names) return '';
    return `<h2>여권번호</h2>${gone(c) ? `<p>${gone(c)} 보관 중입니다. ${a.hold ? '' : `정산을 마감하면 지우고, 마감하지 않아도 ${day(a.due)}에 자동으로 지웁니다.`}</p>` : a.erased ? `<p>${day(a.erased)}에 번호를 지웠습니다.</p>` : ''}
      ${a.had ? `<label class="ck"><input type="checkbox" id="s-copies" ${a.copies ? 'checked' : ''} ${dis}>카카오톡, 사진첩, PC, 메일의 여권 사진을 지웠고 업체에 보낸 사본도 확인했음</label>` : ''}
      ${a.hold ? `<p class="warn">지우기를 미룬 이유: ${esc(a.hold)}</p><div class="acts"><button data-s="unhold" ${dis}>${a.shut ? '이유가 끝나 지금 지우기' : '미루기 끝내기'}</button></div>` : gone(c) ? `<details id="s-hd" ${H != null ? 'open' : ''}><summary>분쟁이나 사고로 더 보관해야 하면</summary><form id="s-fh"><label>이유<input id="s-hold" maxlength="200" autocomplete="off" value="${esc(H || '')}"></label><button ${dis}>지우기 미루기</button></form></details>` : ''}`;
  }
  function billForm(c) {
    return `<form id="s-fb" class="nb">${c.open_lines.length ? `<fieldset class="w"><legend>이 청구서에 들어 있는 원가</legend>${c.open_lines.map((l, i) => `<label class="ck"><input type="checkbox" data-cv="${i}" ${N.covers.includes(l.name) ? 'checked' : ''}>${esc(l.name)} ${won(l.amount)}</label>`).join('')}</fieldset>` : ''}<label class="w">거래처<input id="n-payee" data-n="payee" list="s-who2" maxlength="60" autocomplete="off" value="${esc(N.payee)}"></label><datalist id="s-who2">${B.payees.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <label>청구액<input id="n-amount" data-n="amount" inputmode="decimal" autocomplete="off" value="${esc(N.amount)}"></label><label>통화<select id="n-currency" data-n="currency">${curOpt(N.currency)}</select></label><button type="button" data-s="nclose">닫기</button><button class="go" ${busy ? 'disabled' : ''}>청구액 저장</button></form>`;
  }
  function doc(c) {
    const site = B.team_rows.filter(r => r.booking === c.id && r.wallet === SITE && r.kind === '수입' && r.category !== '여행 대금'), b = c.b, base = b.total - b.adjustment - b.extra, ex = b.extras.filter(x => x.pay === '잔금');
    return `<div class="doc"><h3>정산서</h3><dl><dt>팀</dt><dd>${esc(c.name)}, ${b.people}명</dd><dt>상품</dt><dd>${esc(b.product_title)}</dd><dt>일정</dt><dd>${day(b.departure_date)} ~ ${day(c.end)}</dd></dl><h2>여행 대금</h2><dl><dt>상품 요금 ${b.people}명${base % b.people ? '' : ` × ${won(base / b.people)}`}</dt><dd>${won(base)}</dd>${ex.map(x => `<dt>${esc(x.name)} × ${x.qty}</dt><dd>${won(x.krw)}</dd>`).join('')}${b.adjustment ? `<dt>${esc(b.adjustment_note)}</dt><dd>${won(b.adjustment)}</dd>` : ''}<dt class="t">합계</dt><dd class="t">${won(b.total)}</dd><dt>받은 금액</dt><dd>${won(c.paid)}</dd>${c.off ? '' : `<dt>남은 금액</dt><dd><b>${won(c.balance)}</b></dd>`}</dl>${site.length ? `<h2>현지에서 받은 돈</h2><dl>${site.map(r => `<dt>${day(r.date)} ${esc(catName(r.category))}${r.memo ? `, ${esc(r.memo)}` : ''}</dt><dd>${cash(r.amount, r.currency)}</dd>`).join('')}</dl><p class="mute"><small>통화가 다른 금액은 더하지 않습니다.</small></p>` : ''}</div><p class="mute"><small>원가, 수수료, 이익은 정산서에 나오지 않습니다.</small></p>`;
  }

  function view() {
    $('#sum').textContent = '한 번 적은 입출금으로 팀별 이익과 월별 합계를 계산합니다.';
    if (!B) { $('#filters').innerHTML = ''; $('#list').innerHTML = '<div class="note"><p>정산 내용을 불러오는 중입니다.</p></div>'; return; }
    cards(); $('#list').innerHTML = `<div class="sub"><div class="seg" role="group" aria-label="정산 보기">${[['team', '팀별 정산'], ['led', '입출금 장부'], ['mon', '월별 합계']].map(([k, n]) => `<button data-s="tab" data-x="${k}" aria-pressed="${T.tab === k}">${n}</button>`).join('')}</div></div>${VIEW[T.tab]()}`;
  }
  const paint = () => { if (S.view === 'settle') draw(); };
  async function reread(then) { if (busy) return; busy = true; try { await load(); } catch (e) { toast('불러오지 못했습니다. ' + failText(e)); } busy = false; paint(); then?.(); }
  // 저장하고 다시 불러온다. 데이터베이스가 {"why"}로 답하면 저장하지 않은 것이다.
  async function run(fn, msg, undo, after) {
    if (busy) return; busy = true; paint(); let r, err; try { r = await fn(); } catch (e) { err = e; } busy = false;
    if (r?.ok) after?.();
    if (err || r?.why === 'dup') paint(); else if (!await refresh()) { paint(); return; }
    toast(err ? '저장됐는지 확인하지 못했습니다. 새로고침한 뒤 없으면 다시 저장해 주세요. ' + failText(err) : r?.ok ? msg : r?.why === 'dup' ? '같은 거래가 이미 있습니다. 두 번 적는 것이 아닌지 장부에서 확인해 주세요.' : r?.why || '바뀐 내용이 없습니다. 최신 내용을 다시 불러왔습니다.', r?.ok && undo ? undo : null);
  }
  const setOk = (id, on) => run(() => db.setConfirmed(id, on), on ? '확인했습니다. 합계에 넣었습니다.' : '확인 전으로 바꿨습니다. 합계에서 뺐습니다.', () => run(() => db.setConfirmed(id, !on), '되돌렸습니다.'));
  const setVoid = (id, on) => run(async () => ({ ok: (await db.setVoid(id, on)).length > 0 }), on ? '거래를 취소했습니다. 줄은 남고 합계에서만 빠집니다.' : '거래를 되살렸습니다.', () => run(async () => ({ ok: (await db.setVoid(id, !on)).length > 0 }), '되돌렸습니다.'));
  const setBill = (id, amount, was) => run(() => db.saveBill({ id, amount }), '청구액을 바꿨습니다. 보낼 돈과 이익을 다시 계산했습니다.', () => run(() => db.saveBill({ id, amount: was }), '되돌렸습니다.'));
  const fill = o => { Object.assign(F, o, { amount: fmt(o.amount), krw: '', twice: false }); };
  const write = o => { F = { ...blank(o.kind), ...o }; T.tab = 'led'; T.un = false; T.team = null; draw(); $('.entry').scrollIntoView({ block: 'center' }); $('#e-amount').focus(); };
  const pay = (o, msg) => { const e = { ...blank(o.kind), ...o }; return run(() => db.saveEntry(e), msg, null); };

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b || S.view !== 'settle' || busy || !B) return; const x = b.dataset.x, c = T.team && team(T.team);
    const again = () => document.querySelector(`[data-s="${b.dataset.s}"]${x == null ? '' : `[data-x="${x}"]`}`)?.focus();
    ({ tab: () => { T.tab = x; T.f = 'all'; T.un = false; draw(); again(); }, all: () => { T.f = 'all'; draw(); },
      card: () => { if (x === 'wait') { T.un = !(T.tab === 'led' && T.un); T.tab = 'led'; } else if (x === 'diff') T.tab = 'mon'; else { T.f = T.tab === 'team' && T.f === x ? 'all' : x; T.tab = 'team'; } draw(); again(); },
      team: () => { const was = T.doc; T.team = +x; T.doc = false; N = H = null; draw(); $('#panel').scrollTop = 0; $('#panel').focus({ preventScroll: true }); if (was) B.team_rows = []; },
      mon: () => { T.month = nextM(T.month, +x); reread(again); }, q: () => { T.quarter = nextM(T.quarter, +x); draw(); again(); }, w: () => { T.w = x; draw(); again(); }, cur: () => { T.cur = x; draw(); again(); },
      kind: () => { F = { ...blank(x), date: F.date, booking: x === '옮김' ? '' : F.booking, memo: F.memo }; draw(); again(); }, chip: () => { fill(chips()[x][1]); draw(); $('#e-amount').focus(); },
      void: () => setVoid(+x, b.dataset.on === '1'), okb: () => setOk(+x, true),
      recv: () => pay({ kind: '수입', category: '여행 대금', booking: c.id, amount: c.ask, memo: '정산 화면에서 받음' }, `${c.name} 입금 ${won(c.ask)}을 장부에 적었습니다.`),
      send: () => { const l = c.bills.find(y => y.id === x), o = { kind: '지출', category: l.what === '여행사 수수료' ? '여행사 수수료' : '거래처 송금', booking: String(c.id), payee: l.payee, currency: l.currency, wallet: l.currency === 'MYR' ? SITE : HQ }; if (l.currency !== 'KRW') write({ ...o, amount: fmt(l.rest) }); else pay({ ...o, amount: l.rest }, `${l.payee} ${won(l.rest)} 보냄을 장부에 적었습니다.`); },
      goto: () => write({ kind: x, booking: String(c.id) }), nbill: () => { N = { id: uuid(), payee: '', amount: '', currency: 'KRW', covers: [] }; panel(); ($('[data-cv]') || $('#n-payee')).focus(); }, nclose: () => { N = null; panel(); $('[data-s=nbill]')?.focus(); },
      drop: () => run(() => db.saveBill({ id: x, drop: true }), '청구액을 지웠습니다.'),
      shut: () => { const g = !pass(c).hold && gone(c); run(() => db.closeTeam(c.id, true, c.profit), `${c.name} 정산을 마감했습니다.${g ? ` 지운 것: ${g}.` : ''}`, () => run(() => db.closeTeam(c.id, false), g ? '정산만 되돌렸습니다. 지운 번호는 돌아오지 않습니다.' : '되돌렸습니다.')); },
      unhold: () => run(() => db.passportHold(c.id, ''), pass(c).shut ? '여권번호를 지웠습니다.' : '미루기를 끝냈습니다. 정해진 날에 지웁니다.'), open: () => run(() => db.closeTeam(c.id, false), '정산을 다시 열었습니다.'),
      doc: () => { T.doc = !T.doc; if (T.doc) reread(again); else { panel(); again(); } } })[b.dataset.s]?.();
  });
  document.addEventListener('input', e => {
    const t = e.target, d = t.dataset || {}; if (S.view !== 'settle') return;
    if (d.e && F && t.tagName === 'INPUT') { F[d.e] = t.value; if (['amount', 'date'].includes(d.e)) F.twice = false; if (d.e === 'amount' && $('#e-krw')) $('#e-krw').placeholder = krwHint(); } else if (d.n && N) N[d.n] = t.value; else if (t.id === 's-hold') H = t.value;
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset || {}; if (S.view !== 'settle' || !B) return;
    if (t.id === 's-un') { T.un = t.checked; draw(); $('#s-un').focus(); } else if (t.id === 's-closed') { T.closed = t.checked; draw(); $('#s-closed').focus(); }
    else if (t.id === 's-copies') run(() => db.passportCopies(T.team, t.checked), t.checked ? '여권 사진과 사본을 확인했다고 적었습니다.' : '확인을 취소했습니다.');
    else if (d.ok) setOk(+d.ok, t.checked);
    else if (d.bill) { const b = team(T.team).bills.find(x => x.id === d.bill), n = num(t.value); if (clean(t.value) === '' || !(Number(clean(t.value)) >= 0)) { t.value = fmt(b.amount); toast('청구액은 0 이상의 숫자로 적어 주세요.'); } else if (n !== b.amount) setBill(b.id, n, b.amount); }
    else if (d.cv != null) { const c = team(T.team); N.covers = [...document.querySelectorAll('[data-cv]:checked')].map(x => c.open_lines[x.dataset.cv].name); if (N.currency === 'KRW') { const s = c.open_lines.filter(l => N.covers.includes(l.name)).reduce((a, l) => a + l.amount, 0); N.amount = $('#n-amount').value = s ? fmt(s) : ''; } if (N.covers.length === 1 && N.covers[0] === AGENT && !N.payee && c.b.partner_name) N.payee = $('#n-payee').value = c.b.partner_name; }
    else if (d.e && t.tagName === 'SELECT') {
      F[d.e] = t.value; F.twice = false; if (d.e === 'booking' && !F.booking && TEAMED.includes(F.category)) F.category = CATS[F.kind].at(-1); if (d.e === 'currency' && F.kind !== '옮김') { F.krw = ''; if (F.currency === 'MYR') F.wallet = SITE; }
      if (F.kind === '옮김') { if (F.wallet === HQ) F.currency = 'KRW'; if (F.to_wallet === HQ) F.to_currency = 'KRW'; } draw(); $('#e-' + d.e).focus();
    }
  });
  document.addEventListener('focusout', e => { const t = e.target, d = t.dataset || {}; if (S.view === 'settle' && (['amount', 'to_amount', 'krw'].includes(d.e) || d.n === 'amount') && num(t.value) > 0) { t.value = fmt(num(t.value)); if (d.e) F[d.e] = t.value; else if (N) N.amount = t.value; } });
  document.addEventListener('toggle', e => { if (e.target.id === 's-open') T.open = e.target.open; }, true);
  document.addEventListener('submit', e => {
    if (S.view !== 'settle' || !/^s-f/.test(e.target.id)) return; e.preventDefault(); e.stopImmediatePropagation(); if (busy) return; const stop = (m, id) => { toast(m); $(id)?.focus(); };
    if (e.target.id === 's-fo') { const v = x => num($(`[data-op="${x}"]`).value), o = { from: $('#s-of').value, hq: v('hq'), site: { KRW: v('KRW'), MYR: v('MYR'), USD: v('USD') } }, was = B.opening; run(() => db.saveOpening(o), '시작 금액을 저장했습니다.', () => run(() => db.saveOpening(was), '되돌렸습니다.'), () => { T.open = false; }); return; }
    if (e.target.id === 's-fh') { const v = (H || '').trim(), id = T.team; if (!v) return stop('더 보관해야 하는 이유를 적어 주세요.', '#s-hold'); run(() => db.passportHold(id, v), '지우기를 미뤘습니다. 이유가 끝나면 여기서 지워 주세요.', null, () => { H = null; }); return; }
    if (e.target.id === 's-fb') { const n = num(N.amount), c = team(T.team); if (!N.payee.trim()) return stop('거래처를 적어 주세요.', '#n-payee'); if (clean(N.amount) === '' || !(Number(clean(N.amount)) >= 0)) return stop('청구액을 적어 주세요.', '#n-amount'); run(() => db.saveBill({ ...N, booking: c.id, amount: n, what: N.covers.length === 1 && N.covers[0] === AGENT ? '여행사 수수료' : N.covers.join(', ').slice(0, 100) }), `${N.payee.trim()} 청구액을 저장했습니다.`, null, () => { N = null; }); return; }
    const a = num(F.amount), c = F.booking && team(F.booking); if (!(a > 0) || F.currency === 'KRW' && a % 1) return stop('금액을 적어 주세요.', '#e-amount');
    if (F.kind === '옮김') { if (!(num(F.to_amount) > 0)) return stop('받은 금액을 적어 주세요.', '#e-to_amount'); if (F.wallet === F.to_wallet && F.currency === F.to_currency) return stop('보낸 곳과 받은 곳이 같습니다.', '#e-to_wallet'); }
    else if (TEAMED.includes(F.category) && !c) return stop(`${catName(F.category)}은 팀을 골라야 합니다.`, '#e-booking');
    if (F.category === '취소 환불' && a * (rate(F.currency) || 1) > c.paid) return stop('받은 돈보다 많이 환불할 수 없습니다.', '#e-amount');
    if (F.krw && !(num(F.krw) > 0)) return stop('원화 금액을 확인해 주세요.', '#e-krw');
    const f = F, m = f.date.slice(0, 7), text = f.kind === '옮김' ? '옮긴 돈을 적었습니다.' : f.category === '거래처 환불 받음' ? '환불 받은 돈을 적었습니다. 팀 화면에서 청구액도 줄여 주세요.' : `${f.kind === '수입' ? '들어온 돈' : '나간 돈'} ${cash(a, f.currency)}을 적었습니다.`;
    run(async () => { const r = await db.saveEntry(f); if (r.why === 'dup') f.twice = true; return r; }, text, null, () => { F = blank(f.kind); T.month = m; T.un = false; });
  }, true);
  return { view, panel, load, open: () => T.team, ready: () => !!B, start: () => reread(), close: () => { const id = T.team; if (N) { N = null; panel(); $('[data-s=nbill]')?.focus(); return; } T.team = null; T.doc = false; draw(); document.querySelector(`[data-s="team"][data-x="${id}"]`)?.focus(); }, keep: () => ({ T, F, N }), restore: s => { if (s) { T = { ...T, ...s.T }; F = s.F; N = s.N; } } };
}
