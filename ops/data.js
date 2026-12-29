// 데이터 통로. 화면(app.js)은 이 파일의 함수만 부르고, 이 파일은 데이터베이스 함수 tgt_app(db/21_app_functions.sql)만 부른다.
// 연습용: 보는 사람의 Claude 커넥터(Supabase Practice)로 연습용 데이터베이스에 연결한다.
// 운영용: live.js가 홈페이지 관리자 로그인(2단계 인증)을 확인한 연결을 globalThis.TGT_LIVE에 넣어 두면 그 연결을 쓴다.
const SERVER = '', PROJECT = '';
let mcp;

const lit = v => "'" + String(v).replace(/\0/g, '').replace(/'/g, "''") + "'";
const int = v => { const n = Number(v); if (!Number.isSafeInteger(n)) throw new Error('숫자를 확인해 주세요.'); return n; };

export function rowsOf(payload) {
  let p = payload;
  if (typeof p === 'string') { try { p = JSON.parse(p); } catch { /* 글 그대로 읽는다 */ } }
  if (Array.isArray(p)) return p;
  const t = typeof p === 'string' ? p : p?.result;
  if (Array.isArray(t)) return t;
  const m = /<untrusted-data-[^>]*>\n(\[[\s\S]*\])\n<\/untrusted-data-/.exec(t || '');
  if (!m) throw new Error('데이터베이스의 답을 읽지 못했습니다.');
  return JSON.parse(m[1]);
}

async function call(action, p = {}) {
  const live = globalThis.TGT_LIVE;
  if (live) {
    const { data, error } = await live.client.rpc('tgt_app', { p_action: action, p }); if (!error) return data;
    const e = new Error(error.code === '42501' || /JWT|401/.test(`${error.code} ${error.message}`) ? '로그인이 풀렸습니다. 홈페이지 관리자 페이지에서 다시 로그인한 뒤 새로고침해 주세요.' : error.message || '연결을 확인해 주세요.'); e.code = error.code; throw e;
  }
  mcp ??= await window.claude?.use?.('mcp');
  if (!mcp) { const e = new Error('연결 없음'); e.code = 'no_mcp'; throw e; }
  const r = await mcp.callTool(SERVER, 'execute_sql', { project_id: PROJECT, query: `select public.tgt_app(${lit(action)}, ${lit(JSON.stringify(p))}::jsonb) as r` });
  return rowsOf(r.payload ?? r.content?.find(c => c.type === 'text')?.text)[0].r;
}

export const load = () => call('load');
export const addPayment = p => call('addPayment', { ...p, booking: int(p.booking), amount: int(p.amount) });
export const setVoid = (id, on) => call('setVoid', { id: int(id), on: !!on });
export const setAdjustment = (booking, amount, note) => call('setAdjustment', { booking: int(booking), amount: int(amount), note });
export const quote = f => call('quote', { product: f.product, departure: f.departure, people: int(f.people), nights: int(f.nights), options: (f.options || []).map(int), tee: f.tee ? int(f.tee) : null });
export const saveBooking = f => call('saveBooking', { ...f, tee: f.tee || null });
export const cancelWaiting = (booking, reason) => call('cancelWaiting', { booking: int(booking), reason });
export const confirmBooking = booking => call('confirmBooking', { booking: int(booking) });

export const saveMoves = (booking, rows) => call('saveMoves', { booking: int(booking), rows });
export const saveHeads = rows => call('saveHeads', { rows });   // people이 null이면 자동 계산으로 돌아간다.
export const saveGuests = rows => call('saveGuests', { rows });
export const saveOps = (booking, ops) => call('saveOps', { booking: int(booking), ops });   // 넘겨받은 칸만 바꾼다.
export const saveSheet = (booking, d) => call('saveSheet', { ...d, booking: int(booking) });
// 여권번호: 목록에는 뒤 세 자리만 오고, 전체 번호는 한 팀씩 불러오며 기록이 남는다.
export const openPassports = booking => call('openPassports', { booking: int(booking) });
export const passportLog = booking => call('passportLog', { booking: int(booking) });
export const passportHold = (booking, reason) => call('passportHold', { booking: int(booking), reason });
export const passportCopies = (booking, on) => call('passportCopies', { booking: int(booking), on: !!on });
export const saveNote = (month, note) => call('saveNote', { month, note });
export const saveRules = r => call('saveRules', { ...r, ...Object.fromEntries(['pickup_go_min', 'pickup_meet_min', 'sending_min', 'golf_gap_min', 'golf_back_min'].map(k => [k, int(r[k])])) });

// 상품 등록: 초안은 상품 하나씩 저장하므로 다른 상품과 섞이지 않는다.
export const openProduct = uid => call('openProduct', { uid });
export const countPopups = async uid => (await call('countPopups', { uid: uid ?? null })).n;   // 다른 상품에서 첫 화면 팝업을 켠 요금 항목의 수
export const saveDraft = (uid, draft, seen, tab) => call('saveDraft', { uid, draft, seen: seen ?? null, tab });
export const copyProduct = (uid, to) => call('copyProduct', { uid, to });
export const orderProducts = ids => call('orderProducts', { ids });
export const removeProduct = (uid, on) => call('removeProduct', { uid, on: !!on });
// 사진: 연습에서는 작은 사진을 표에 넣고, 운영에서는 홈페이지 사진 보관함에 올려 그 주소를 쓴다.
export const putImage = async data => globalThis.TGT_LIVE ? globalThis.TGT_LIVE.putImage(data) : 'practice:' + await call('putImage', { data });
export const images = ids => call('images', { ids });

// 정산. 저장하면 {"ok":true}, 저장하지 않았으면 {"why":"이유"}를 받는다.
const dec = v => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); if (!Number.isFinite(n)) throw new Error('숫자를 확인해 주세요.'); return n; };
export const books = o => call('books', o);
export const saveEntry = f => { const mv = f.kind === '옮김'; return call('saveEntry', { kind: f.kind, date: f.date, booking: !mv && f.booking ? int(f.booking) : null, category: f.category, payee: mv ? '' : f.payee, amount: dec(f.amount), currency: f.currency, krw: !mv && f.currency !== 'KRW' && f.krw ? dec(f.krw) : null, wallet: f.wallet, memo: f.memo, twice: !!f.twice, requestId: f.requestId, ...mv && { to_wallet: f.to_wallet, to_currency: f.to_currency, to_amount: dec(f.to_amount) } }); };
export const setConfirmed = (id, on) => call('setConfirmed', { id: int(id), on: !!on });
export const saveBill = b => call('saveBill', b);
export const closeTeam = (booking, on, profit) => call('closeTeam', { booking: int(booking), on: !!on, profit: profit ?? null });
export const saveOpening = opening => call('saveOpening', { opening });

// 원가와 요금
export const saveProduct = p => call('saveProduct', p);
export const previewProduct = (product, o) => call('previewProduct', { product, day: o.day, people: int(o.people), options: o.options, tee: o.tee ? int(o.tee) : null });
export const savePrices = (rows, gone) => call('savePrices', { rows, gone });
export const saveFx = rows => call('saveFx', { rows });
export const saveBase = o => call('saveBase', Object.fromEntries(['deposit_domestic', 'deposit_overseas', 'balance_due_days'].map(k => [k, int(o[k])])));

// 홈페이지 상품과 맞추기
export const homeSyncNow = () => call('homeSync');
export const homeResolve = (uid, key, use) => call('homeResolve', { uid, key, use });
export const homeReview = uid => call('homeReview', { uid });
export const homePublish = (uid, rev) => call('homePublish', { uid, rev });
export const homeUndo = (uid, log) => call('homeUndo', { uid, log });
export const homeRelease = uid => call('homeRelease', { uid });
export const homeSendNew = uid => call('homeSendNew', { uid });
