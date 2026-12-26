// 홈페이지 상품 카드의 규칙. 홈페이지 index.html의 productCardHTML과 같은 순서와 표기로 그린다.
// 다른 점 하나: 비어 있는 값은 칸도 구분선도 만들지 않는다.
export const DOMESTIC = [['gangwon', '강원권', 'GANGWON'], ['chungcheong', '충청권', 'CHUNGCHEONG'], ['honam', '호남권', 'HONAM'], ['yeongnam', '영남권', 'YEONGNAM'], ['capital', '수도권', 'CAPITAL'], ['jeju', '제주', 'JEJU']];
export const OVERSEAS = [['japan', '일본', 'JAPAN'], ['china', '중국', 'CHINA'], ['mongolia', '몽골', 'MONGOLIA'], ['vietnam', '베트남', 'VIETNAM'], ['thailand', '태국', 'THAILAND'], ['philippines', '필리핀', 'PHILIPPINES'], ['malaysia', '말레이시아', 'MALAYSIA'], ['indonesia', '인도네시아', 'INDONESIA'], ['laos', '라오스', 'LAOS'], ['myanmar', '미얀마', 'MYANMAR'], ['guam', '미국령-괌/사이판', 'GUAM']];
export const CATS = [...DOMESTIC, ...OVERSEAS], catOf = id => CATS.find(c => c[0] === id), isDomestic = id => DOMESTIC.some(c => c[0] === id);
// 리본: [파일 번호, 이름, 묶음]. 같은 묶음에서는 하나만 켠다.
export const ribbonSort = a => [...a].sort((x, y) => STACK.indexOf(ribbonNo(x.url)) - STACK.indexOf(ribbonNo(y.url)));
const STACK = [6, 8, 11, 1, 9, 10, 7, 5, 4, 3, 2];   // 홈페이지가 리본을 쌓는 순서
export const RIBBONS = [[7, '럭셔리', 'grade'], [5, '프리미엄', 'grade'], [4, '품격', 'grade'], [3, '스탠다드', 'grade'], [2, '실속+', 'grade'], [6, '신상품', 'new'], [1, '특가', 'special'], [8, '강력추천', 'pick'], [11, '추천', 'pick'], [9, '가격인상', 'price'], [10, '가격인하', 'price']];
export const ribbonUrl = n => `assets/card-labels/label-${n}.png`, ribbonNo = url => +(/card-labels\/label-(\d+)\.png$/.exec(url || '')?.[1] || 0);
export const MONTHS = ['', '#E1C3F3', '#FFC8E8', '#FFE8FB', '#FFE9A3', '#D6F3E0', '#C3E1FF', '#A2F4F6', '#BFFFD3', '#F5D79B', '#ECB3B3', '#D9AEA8', '#B9C5EC'];
export const SEASONS = [['spring', '봄(3~4월)', [3, 4]], ['summer', '여름(5~8월)', [5, 6, 7, 8]], ['fall', '가을(9~11월)', [9, 10, 11]], ['winter', '겨울(12~2월)', [12, 1, 2]], ['hasummer', '하계시즌(7~8월)', [7, 8]], ['dongwinter', '동계시즌(12~2월)', [12, 1, 2]]];
export const AIRPORTS = ['인천1', '인천2', '김해', '양양', '무안', '대구', '청주', '제주'], LODGES = [['outside', '골프장 外 숙박'], ['inside', '골프장 內 숙박'], ['golftel', '골프텔 or 외부숙소']];
const NEAR = { 인천1: ['서울', '경기', '인천', '수도권'], 인천2: ['서울', '경기', '인천', '수도권'], 김해: ['부산', '경남', '울산', '김해'], 양양: ['강원', '양양', '속초', '강릉'], 무안: ['광주', '전남', '전라', '무안', '목포'], 대구: ['대구', '경북', '경상북도'], 청주: ['청주', '충북', '충청', '대전', '세종'], 제주: ['제주'] };
export const SYMBOL = { KRW: '원', USD: '$', SGD: 'S$', THB: '฿', VND: '₫', PHP: '₱', MYR: 'RM', IDR: 'Rp', KHR: '៛', LAK: '₭', MMK: 'K', BND: 'B$', JPY: '¥', EUR: '€', CNY: '¥' };
export const BLANK = { category_id: null, card_media: null, card_labels: [], prep_text: null, place: '', title: '', title_sub: '', meta_desc: '', min_people: '', airfare: null, period: '', stay_nights: [], dep_region: '', dep_airports: [], lodge: null, ticket_service: false,
  rounds: '', stay: '', meals: '', flight_time: '', transfer_time: '', hotel_golf_time: '', meta_wide: [], checkpoint_top: '', checkpoint_top_bg: null, checkpoint_bottom: '', checkpoint_bottom_bg: null, card_tags: [],
  price_mode: 'auto', card_price: null, card_price_original: null, card_currency: 'KRW', card_price_from: true, price_inquiry: false, price_inquiry_text: '', months: [], season_tags: [], visibility: 'auto', editors_pick: false, editors_pick_popup: false, link_url: '', detail: {} };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), T = s => String(s ?? '').trim();

// 서식 소독: 허용한 태그, 글자 모양, rtf- 클래스만 남긴다. 나머지 태그는 글자만 남기고, 스크립트류는 통째로 버린다.
const TAGS = new Set('B STRONG I EM U S STRIKE SPAN FONT BR DIV P UL OL LI SUB SUP MARK TABLE TBODY THEAD TR TD TH'.split(' ')), DROP = 'script,style,iframe,object,embed,link,meta,base,form,input,button,select,textarea,svg,math,template,noscript,title,img,picture,video,audio';
const STYLES = new Set(['color', 'background-color', 'font-size', 'font-weight', 'text-decoration', 'font-style', 'font-family', 'line-height']);
export function clean(html) {
  if (!html) return ''; const doc = new DOMParser().parseFromString(String(html), 'text/html'), b = doc.body;
  b.querySelectorAll(DROP).forEach(x => x.remove());
  const it = doc.createNodeIterator(b, NodeFilter.SHOW_COMMENT); for (let n; (n = it.nextNode());) n.remove();
  for (const x of b.querySelectorAll('*')) {
    if (!TAGS.has(x.tagName)) { x.replaceWith(...x.childNodes); continue; }
    for (const a of [...x.attributes]) {
      const n = a.name.toLowerCase(); let v = null;
      if (n === 'style') v = a.value.split(';').map(s => s.trim()).filter(s => STYLES.has(s.split(':')[0].trim().toLowerCase()) && !/url\s*\(|expression|javascript|\\|@/i.test(s)).join(';');
      else if (n === 'class') v = a.value.split(/\s+/).filter(c => /^rtf-[a-z0-9-]+$/.test(c)).join(' ');
      else if (/^(col|row)span$/.test(n) && /^\d{1,2}$/.test(a.value) || x.tagName === 'FONT' && /^(color|size)$/.test(n) && /^#?[\w+-]{1,20}$/.test(a.value)) v = a.value;
      if (v) x.setAttribute(n, v); else x.removeAttribute(a.name);
    }
  }
  return b.innerHTML;
}
const rich = v => String(v ?? '').includes('<');
const text = html => { const d = new DOMParser().parseFromString(html, 'text/html'); return (d.body.textContent || '').replace(/\u00a0/g, ' '); };
export const plain = v => rich(v) ? text(clean(v)).trim() : T(v);
export const filled = v => !!plain(v) || /<table/i.test(v || '');
// 입력칸의 내용을 저장할 모양으로: 서식이 없으면 일반 글자, 있으면 소독한 HTML.
export function toStore(html) {
  const h = clean(html); if (!filled(h)) return '';
  if (/<(?!\/?(?:div|br|p)\b)[a-z]|\s(?:class|style)=/i.test(h)) return h;
  const t = text(h.replace(/<(div|p)><br><\/\1>/gi, '<$1></$1>').replace(/<br>/gi, '\n').replace(/<(?:div|p)>/gi, '\n')).replace(/^\n+|\s+$/g, '');
  return t.includes('<') ? `<span>${esc(t).replace(/\n/g, '<br>')}</span>` : t;
}
export const toEdit = v => rich(v) ? clean(v) : esc(v).replace(/\n/g, '<br>');
const body = v => rich(v) ? clean(v) : esc(T(v));
// 줄 단위로 나누되 들여쓰기 단계(rtf-sub, rtf-sub2)를 함께 남긴다.
export function lines(v) {
  if (!rich(v)) return String(v ?? '').split('\n').map(x => x.trim()).filter(Boolean).map(x => ({ h: esc(x), lv: 0 }));
  return clean(v).replace(/<div[^>]*class="[^"]*\brtf-sub2\b[^"]*"[^>]*>/gi, '\n\u0002').replace(/<div[^>]*class="[^"]*\brtf-sub\b[^"]*"[^>]*>/gi, '\n\u0001').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li)>/gi, '\n').replace(/<(div|p|li|ul|ol)(\s[^>]*)?>|<\/(ul|ol)>/gi, '')
    .split('\n').map(x => x.trim()).map(x => ({ h: clean(x.replace(/^[\u0001\u0002]/, '')), lv: x[0] === '\u0002' ? 2 : x[0] === '\u0001' ? 1 : 0 })).filter(o => o.h && plain(o.h));
}

export const boxStyle = bg => { if (!/^#[0-9a-f]{6}$/i.test(bg || '')) return ''; const [r, g, b] = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16)); return ` style="background:${bg};border-color:${bg};${(0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.6 ? 'color:#fff' : ''}"`; };
export const people = v => /^\d+$/.test(T(v)) ? T(v) + '인 이상' : T(v);
export const nightsSort = a => [...new Set((a || []).map(T).filter(Boolean))].sort((x, y) => (parseInt(x) || 1e3) - (parseInt(y) || 1e3));
export const discount = (was, now) => +was > +now && +now > 0 ? Math.round((1 - now / was) * 100) : 0;
export function monthsLabel(d) {
  const m = [...new Set((d.months || []).map(Number))].sort((a, b) => a - b), parts = []; let own = '';
  if (m.length === 12) own = '연중'; else if (m.length) { for (let i = 0; i < m.length; i++) { const s = m[i]; while (m[i + 1] === m[i] + 1) i++; parts.push(s === m[i] ? s : `${s}~${m[i]}`); } own = parts.join('·') + '월'; }
  return [...SEASONS.filter(s => d.season_tags?.includes(s[0])).map(s => s[1]), own].filter(Boolean).join(' · ');
}
export function periodStyle(d) {
  const c = [...new Set((d.months || []).map(Number))].sort((a, b) => a - b).map(m => MONTHS[m]); if (!c.length || c.length >= 12) return '';
  return ` style="background:${c.length === 1 ? c[0] : `linear-gradient(90deg,${c.join(',')})`};border-color:${c.length === 1 ? c[0] : 'rgba(0,0,0,.08)'};color:#121A33"`;
}
export function departText(d) {
  const raw = T(d.dep_region); if (!raw) return ''; const apts = isDomestic(d.category_id) ? [] : AIRPORTS.filter(a => d.dep_airports?.includes(a)), regs = raw.split(/\s*[,，、/]\s*/).map(T).filter(Boolean);
  if (regs.length <= 1 || !apts.length) return (regs.length <= 1 ? regs[0] || raw : raw) + (apts.length ? `(${apts.join('·')})` : '');
  const out = regs.map(r => ({ r, a: [] })), left = apts.filter(a => { const o = out.find(x => NEAR[a].some(w => x.r.includes(w))); if (o) o.a.push(a); return !o; }), empty = out.filter(x => !x.a.length);
  left.forEach((a, i) => (empty[i] || out.at(-1)).a.push(a)); return out.map(x => x.r + (x.a.length ? `(${x.a.join('·')})` : '')).join(', 🛫 ');
}

// 두 값이 같은 내용인지 본다. 빈 값(null, '', [], {})은 모두 같은 것으로 친다. 데이터베이스의 tgt_home_norm과 같은 규칙이다.
const norm = v => { if (typeof v === 'string') return v.trim() ? v : null; if (Array.isArray(v)) return v.length ? v.map(norm) : null; if (v && typeof v === 'object') { const e = Object.keys(v).sort().map(k => [k, norm(v[k])]).filter(x => x[1] != null); return e.length ? e : null; } return v ?? null; };
export const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

// d: 상품 내용, o: { src(주소) → 보일 주소, nopic: 등록된 사진을 이 화면에서 열 수 없음, auto: 요금 항목의 최저 판매가 또는 null, open: 펼친 모습 }
export function cardHTML(d, { src = x => x, nopic = false, auto = null, open = false } = {}) {
  const c = catOf(d.category_id) || ['', '권역을 고르세요', ''], home = isDomestic(c[0]), wide = k => d.meta_wide?.includes(k), has = k => !!T(d[k]), pill = (t, cls = '', st = '') => t ? `<span class="hc-box ${cls}"${st}>${t}</span>` : '';
  const pic = src(d.card_media?.url), rib = {}; for (const l of d.card_labels || []) (rib[l.corner || 'tr'] ??= []).push(l);
  const ribs = Object.entries(rib).map(([k, a]) => `<div class="hc-rib ${/^(tl|tr|bl|br)$/.test(k) ? k : 'tr'}">${a.map(l => `<img src="${esc(ribbonNo(l.url) ? `labels/label-${ribbonNo(l.url)}.webp` : src(l.url))}" alt="${esc(RIBBONS.find(r => r[0] === ribbonNo(l.url))?.[1] || '리본')}">`).join('')}</div>`).join('');
  const when = monthsLabel(d), top = pill(has('min_people') && '👥 ' + esc(people(d.min_people)), 'gold') + (home ? '' : pill(d.airfare && `✈️ 항공 ${d.airfare === 'included' ? '포함' : '불포함'}`, 'gold ' + (d.airfare === 'excluded' ? 'red' : 'blue'))), term = pill(has('period') && '🗓 ' + esc(T(d.period)), '', periodStyle(d));
  const cell = (k, ic, label) => has(k) ? [{ full: wide(k), h: label ? `${ic} <span>${label} <b>${esc(T(d[k]))}</b></span>` : `${ic} <b>${esc(T(d[k]))}</b>` }] : [];
  const a = [...cell('rounds', '⛳'), ...cell('stay', '🏨'), ...cell('meals', '🍽')], lodge = LODGES.find(x => x[0] === d.lodge), dep = departText(d), nts = nightsSort(d.stay_nights);
  const boxes = pill(nts.length && '🌙 ' + esc(nts.join(' / '))) + pill(dep && '🛫 ' + esc(dep)) + pill(lodge && '📍 ' + lodge[1], 'l-' + d.lodge) + (home ? '' : pill(d.ticket_service && '🎟️ 항공 발권 서비스', 'tick'));
  const b = [...(home ? [] : cell('flight_time', '🛫', '비행시간')), ...cell('transfer_time', '🚌', home ? '숙소→골프장' : '공항→호텔'), ...cell('hotel_golf_time', '⛳', '호텔→골프장')];
  const items = [...a, ...(a.length && (boxes || b.length) ? [{ full: 1, cls: 'ln', h: '' }] : []), ...(boxes ? [{ full: 1, cls: 'boxes', h: boxes }] : []), ...b]; let col = 0;
  const meta = items.map((x, i) => { if (x.full) { col = 0; return `<span class="full ${x.cls || ''}">${x.h}</span>`; } const l = !col; col = l ? 1 : 0; return `<span class="${l && items[i + 1] && !items[i + 1].full ? 'lb' : ''}">${x.h}</span>`; }).join('');
  const sum = lines(d.meta_desc).map(o => `<div class="s${o.lv}">${o.h}</div>`).join(''), tags = (d.card_tags || []).filter(t => filled(t.text)).map(t => `<span class="hc-tag"${boxStyle(t.bg)}>${body(t.text)}</span>`).join('');
  const cp = (k, cls) => filled(d[k]) ? `<div class="${cls}"${boxStyle(d[k + '_bg'])}>${body(d[k])}</div>` : '', c1 = cp('checkpoint_top', 'cp1'), c2 = cp('checkpoint_bottom', 'cp2'), fold = !!(sum || tags || c1 || c2), hr = '<div class="hc-hr"></div>';
  const p = d.price_mode === 'manual' ? { n: d.card_price, was: d.card_price_original, c: d.card_currency } : auto, unit = SYMBOL[p?.c] || '원', off = p && discount(p.was, p.n), num = n => Number(n).toLocaleString('ko-KR');
  const price = d.price_inquiry ? `<span class="hc-price ask">${filled(d.price_inquiry_text) ? body(d.price_inquiry_text) : '별도 문의'}</span>` : p?.n > 0 ? `<span class="hc-price">${off ? `<span class="was"><s>${num(p.was)}${unit}</s><em>${off}% ↓</em></span>` : ''}${num(p.n)}<small>${unit}</small>${d.card_price_from !== false ? '<small class="from"> ~부터</small>' : ''}</span>` : '<span class="hc-none">가격 입력 전</span>';
  return `<article class="hc ${open ? 'open' : ''}"><div class="hc-pic">${pic && nopic ? '<div class="im emp"><span>홈페이지에 등록된 사진이 있습니다.<br>이 화면에서는 보이지 않습니다.</span></div>' : pic ? `<div class="im" role="img" aria-label="${esc(T(d.title) || '상품')} 사진" style="background-image:url(&quot;${esc(pic.replace(/["\\\s]/g, encodeURIComponent))}&quot;)"></div>` : `<div class="im emp"><span>${c[1]} 대표 사진</span></div>`}${T(d.prep_text) ? `<div class="hc-prep"><span>${esc(T(d.prep_text))}</span></div>` : ''}${ribs}</div>
<div class="hc-cat">${c[1]} · ${c[2]}</div>${has('place') ? `<div class="hc-kick">${esc(T(d.place))}</div>` : ''}<h4 class="${has('title_sub') ? 'sub' : ''}">${esc(T(d.title)) || '<i>제목 입력 전</i>'}${when ? `<span class="hc-when">【 ${when} 】</span>` : ''}</h4>${has('title_sub') ? `<div class="hc-sum t">${esc(T(d.title_sub))}</div>` : ''}
${top || term ? `<div class="hc-top"><span>${top}</span><span>${term}</span></div>` : ''}${meta ? `${top || term ? hr : ''}<div class="hc-meta">${meta}</div>` : ''}
${fold ? `<div class="hc-fold">${sum ? hr + `<div class="hc-sum">${sum}</div>` : ''}${c1 ? c1 + hr : ''}${tags ? `<div class="hc-tags">${tags}</div>` : ''}${c2 ? hr + c2 : ''}</div>${sum ? `<div class="hc-sum main">${sum}</div>` : ''}<button type="button" class="hc-more" data-hc aria-expanded="${open}">${open ? '접기 ▴' : '펼쳐보기 ▾'}</button>` : ''}
<div class="hc-foot">${price}<span class="hc-go">자세히 →</span></div></article>`;
}
