/* THE GOLF TREND — 고객·실시간 상담 › 고객 정보 도구: 수정 · 삭제 · 엑셀 가져오기 · 메시지 보내기(공지 / 예약 안내 / 이벤트·자유 안내)
 * assets/admin-chat.js가 처음 눌렀을 때 불러온다. 메시지는 이 화면에서 만들고, 문자·카카오톡·네이트온·위챗·라인 앱을 열거나 복사해서 보낸다(자동 발송 아님).
 * DB: 엑셀 가져오기는 관리자 전용 함수 tgt_chat_import(p_rows jsonb)를 사용한다(이름+연락처가 같은 고객은 건너뜀). */
(function(){
  'use strict';
  if (window.TGT_CUST_TOOLS) return;
  let H = null;   // admin-chat.js가 넘겨 주는 도구 모음
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const digits = s => String(s||'').replace(/\D/g,'');
  const WD = ['일','월','화','수','목','금','토'];
  const won = n => (Math.round(Number(n)||0)).toLocaleString('ko-KR');

  const CSS = `
.tct-ov{position:fixed;inset:0;z-index:100002;background:rgba(10,23,48,.62);display:flex;align-items:flex-start;justify-content:center;padding:18px;overflow:auto}
.tct-box{width:min(1180px,100%);margin:auto;background:#fff;color:#1b2536;border-radius:16px;box-shadow:0 24px 60px rgba(3,13,38,.45);padding:18px 18px 16px;font-family:inherit;box-sizing:border-box}
.tct-box h3{margin:0 0 10px;font-size:1.05rem;display:flex;align-items:center;gap:8px}.tct-box h3 .x{margin-left:auto;border:0;background:transparent;font-size:1.5rem;line-height:1;cursor:pointer;color:#6b7686}
.tct-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px 10px;margin:6px 0 10px}
.tct-g label{display:flex;flex-direction:column;gap:3px;font-size:.74rem;font-weight:800;color:#3a4658}
.tct-box input[type=text],.tct-box input[type=tel],.tct-box input[type=date],.tct-box input[type=number],.tct-box select,.tct-box textarea{padding:8px 9px;border:1px solid #c7cfdc;border-radius:9px;font:inherit;font-size:.86rem;font-weight:500;color:#1b2536;background:#fff;min-width:0;box-sizing:border-box;width:100%}
.tct-box textarea{min-height:90px;resize:vertical;line-height:1.5}
.tct-btns{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:10px}
.tct-box button.b{padding:8px 13px;border-radius:9px;border:1px solid #c7cfdc;background:#fff;font-weight:800;font-size:.82rem;cursor:pointer;font-family:inherit}
.tct-box button.b.go{background:#0f2347;border-color:#0f2347;color:#fff}.tct-box button.b.on{background:#E9C77E;border-color:#c9962b;color:#2a1d05}.tct-box button.b.danger{color:#c0392b;border-color:#f3b4ad}
.tct-tabs,.tct-chs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.tct-sec{border:1px solid rgba(10,23,48,.12);border-radius:12px;padding:10px 12px;margin:10px 0;background:#fafbfd}.tct-sec h4{margin:0 0 6px;font-size:1rem;font-weight:800;color:#8a6410}
.tct-2col{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start}.tct-2col .tct-sec{margin:10px 0 0}
@media(max-width:900px){.tct-2col{grid-template-columns:1fr}}
.tct-f,.tct-box .tct-f{background:linear-gradient(120deg,#ebe0c5 0%,#d7c5a6 100%)!important;border-color:#dac493!important;color:#0b1530!important;font-weight:700;box-shadow:inset 0 2px 5px rgba(122,90,28,.38)!important}
.tct-box input[type=checkbox]{accent-color:#a67c3d;width:auto;margin:0}
.tct-box .tct-f[data-k=per],.tct-box .tct-f[data-k=deposit],.tct-box input[data-k=per],.tct-box input[data-k=deposit]{font-weight:800;color:#1d4ed8!important}.tct-box .tct-f[data-k=total],.tct-box input[data-k=total]{font-weight:800}
.tct-sec input:not([type=checkbox]):not([data-k=total]),.tct-box .tct-sec input.tct-f:not([type=checkbox]):not([data-k=total]){color:#1d4ed8!important;font-weight:800}
.tct-tb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 6px}.tct-tb button{padding:4px 9px;border:1px solid #c7cfdc;border-radius:7px;background:#fff;font:inherit;font-size:.8rem;cursor:pointer;line-height:1.3}.tct-tb .sp{width:1px;height:18px;background:#d5dae3;margin:0 3px}
.tct-stg{display:inline-block;padding:1px 8px;border-radius:999px;background:#eef3ff;color:#1d4ed8;font-size:.74rem;font-weight:800;white-space:nowrap}.tct-stg.warn{background:#fff1e6;color:#b45309}.tct-stg.ok{background:#e6f6ec;color:#15803d}
.tct-g5{grid-template-columns:repeat(5,minmax(0,1fr))}@media(max-width:700px){.tct-g5{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tct-box label.tct-bl{color:#1d4ed8;font-weight:800}.tct-box label.tct-bd{font-weight:800}
.tct-r1,.tct-r2{display:grid;gap:8px 10px;margin:6px 0}.tct-r1{grid-template-columns:minmax(130px,1fr) minmax(160px,2fr) minmax(130px,1fr)}.tct-r2{grid-template-columns:repeat(2,minmax(130px,1fr)) minmax(160px,2fr) minmax(70px,.6fr) minmax(70px,.6fr)}
@media(max-width:900px){.tct-r1,.tct-r2{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tct-r1 label,.tct-r2 label,.tct-fee label{display:flex;flex-direction:column;gap:3px;font-size:.74rem;font-weight:800;color:#3a4658}
.tct-fee{display:flex;flex-wrap:wrap;gap:8px 10px;margin:6px 0 10px}.tct-fee label{flex:1 1 130px;min-width:120px}.tct-fee label.nr{flex:0 0 56px;min-width:56px}
.tct-fee input[type=number]{-moz-appearance:textfield;padding-left:6px!important;padding-right:4px!important}.tct-fee input[type=number]::-webkit-inner-spin-button,.tct-fee input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.tct-pv .rd{color:#d41f1f;font-weight:800}.tct-pv .bl{color:#1d4ed8}.tct-pv .rr{color:#d41f1f}
.tct-dh{display:flex;align-items:center;justify-content:space-between;gap:8px}.tct-hd{display:flex;align-items:center;gap:5px;font-size:.8rem;font-weight:700;color:#3a4658;cursor:pointer;white-space:nowrap}
.tct-mgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 18px;margin:4px 0 2px 4px}.tct-ml{display:grid;grid-template-columns:auto 62px;justify-content:start;gap:4px;align-items:center;margin:0}.tct-ml select{padding:5px 2px!important;font-size:.74rem!important}.tct-ml label{display:flex;align-items:center;gap:4px;font-size:.8rem;font-weight:700;cursor:pointer;white-space:nowrap}.tct-ml.s-in label{color:#1d4ed8}.tct-ml.s-out label{color:#c0392b}.tct-box .tct-ml.s-in>select.tct-f{color:#1d4ed8!important}.tct-box .tct-ml.s-out>select.tct-f{color:#c0392b!important}
.tct-pv{min-height:440px;max-height:70vh;overflow:auto;padding:10px 12px;border:1px solid #c7cfdc;border-radius:9px;background:#fff;font-size:.9rem;line-height:1.6;white-space:pre-wrap;outline:none}
.tct-pv .v{color:#1d4ed8;font-weight:800}.tct-pv .in .v,.tct-pv .out .v{color:inherit}.tct-pv .h{font-weight:800}.tct-pv .in{color:#1d4ed8}.tct-pv .out{color:#c0392b}.tct-pv .sep{color:#dde2ea}
.tct-it.s-in .d *{color:#1d4ed8}.tct-it.s-out .d *{color:#c0392b}.tct-it .l{white-space:nowrap}
.tct-box .tct-it.s-in>select.tct-f{color:#1d4ed8!important}.tct-box .tct-it.s-out>select.tct-f{color:#c0392b!important}.tct-it .d select,.tct-it .d input{width:100%}.tct-gr{display:grid;grid-template-columns:minmax(0,1fr) 84px;gap:6px}
.tct-dt{font-size:.95rem;font-weight:800;color:#8a6410}.tct-times .b{padding:7px 10px!important}
.tct-day{border:1px dashed rgba(10,23,48,.25);border-radius:10px;padding:8px;margin:6px 0;background:#fff}.tct-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0}.tct-row>input[type=text]{flex:1 1 110px;width:auto}.tct-row label{white-space:nowrap}
.tct-times{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.tct-times input{width:78px!important}
.tct-it{display:grid;grid-template-columns:122px minmax(0,1fr) 112px;gap:6px;align-items:center;margin:5px 0}.tct-it .l{font-size:.925rem;font-weight:800;color:#1b2536}
.tct-in{color:#1d4ed8}.tct-out{color:#c0392b}
.tct-rec{width:100%;border-collapse:collapse;font-size:.82rem;margin-top:6px}.tct-rec td,.tct-rec th{padding:6px 5px;border-bottom:1px solid rgba(10,23,48,.1);text-align:left;vertical-align:middle}
.tct-note{font-size:.76rem;color:#5b6778;line-height:1.5;margin:4px 0}
.tct-calc{font-size:.8rem;background:#eef3ff;border-radius:8px;padding:7px 10px;margin-top:6px;line-height:1.6}
@media(max-width:640px){.tct-it{grid-template-columns:1fr}.tct-row{grid-template-columns:1fr 1fr}}
.tct-it.meal{display:block}`;
  let styled = false;
  function style(){ if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  function modal(html){
    style();
    const ov = document.createElement('div'); ov.className = 'tct-ov'; ov.innerHTML = `<div class="tct-box">${html}</div>`;
    document.body.appendChild(ov);
    const close = ()=>{ ov.remove(); };
    ov.addEventListener('mousedown', e=>{ ov._d = e.target===ov; });
    ov.addEventListener('click', e=>{ if (e.target===ov && ov._d && !ov.dataset.keep) close(); });
    return {ov, box:ov.firstChild, close};
  }
  async function pinOk(action, title, desc){
    if (H.S.cust.unmask) return true;   // 이미 가림 해제(2중 비밀번호 확인)한 상태
    try{ await H.loadPin(); }catch(e){ alert('2중 비밀번호 확인 기능을 불러오지 못했어요.'); return false; }
    return !!(await window.TGT_PIN.require(action, title, {desc}));
  }
  const rowsById = ids => ids.map(id=>H.S.cust.rows.find(r=>r.id===id)).filter(Boolean);

  // ── 수정 ───────────────────────────────────────────────
  function custModal(title, r, saveFn){
    const sidos = (typeof KR_REGIONS!=='undefined') ? Object.keys(KR_REGIONS) : H.SIDO;
    const sgg = s => (typeof krSigungu==='function' ? krSigungu(s) : []);
    const m = modal(`<h3>${title}<button type="button" class="x" data-x>×</button></h3>
      <div class="tct-g">
        <label>이름<input type="text" name="name" maxlength="40" value="${esc(r.name)}"></label>
        <label>연락처<input type="tel" name="phone" maxlength="30" value="${esc(r.phone)}"></label>
        <label>성별<select name="gender"><option value="">미확인</option><option ${r.gender==='남'?'selected':''}>남</option><option ${r.gender==='여'?'selected':''}>여</option></select></label>
        <label>출발지역(시/도)<select name="sido"><option value="">미확인</option>${sidos.map(x=>`<option ${r.region_sido===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
        <label>출발지역(시/군/구)<select name="sgg"></select></label>
        <label>소식 수신 동의<select name="mk"><option value="0">미동의</option><option value="1" ${r.marketing_opt_in?'selected':''}>동의</option></select></label>
      </div>
      <label class="tct-note" style="display:block">메모<textarea name="memo" maxlength="2000">${esc(r.memo||'')}</textarea></label>
      <div class="tct-note" id="tctErr" style="color:#c0392b"></div>
      <div class="tct-btns"><button type="button" class="b" data-x>취소</button><button type="button" class="b go" data-save>저장</button></div>`);
    const q = n => m.box.querySelector(`[name=${n}]`);
    const fillSgg = ()=>{ const l = sgg(q('sido').value); q('sgg').innerHTML = `<option value="">미확인</option>` + l.map(x=>`<option ${r.region_sigungu===x?'selected':''}>${esc(x)}</option>`).join(''); };
    fillSgg(); q('sido').onchange = ()=>{ r.region_sigungu = ''; fillSgg(); };
    m.box.querySelectorAll('[data-x]').forEach(b=>b.onclick = m.close);
    m.box.querySelector('[data-save]').onclick = async ()=>{
      const name = q('name').value.trim(), phone = q('phone').value.trim(), err = m.box.querySelector('#tctErr');
      if (!name || name.length>40){ err.textContent = '이름을 1~40자로 입력해 주세요.'; return; }
      if (digits(phone).length<8 || digits(phone).length>15){ err.textContent = '연락처를 확인해 주세요(숫자 8~15자리).'; return; }
      const patch = {name, phone, gender:q('gender').value||null, region_sido:q('sido').value||null, region_sigungu:q('sgg').value||null, marketing_opt_in:q('mk').value==='1', memo:q('memo').value.trim()||null};
      const msg = await saveFn(patch);
      if (msg){ err.textContent = msg; return; }
      m.close();
    };
  }
  async function editCust(id){
    const r = H.S.cust.rows.find(x=>x.id===id); if (!r) return;
    if (!await pinOk('edit_customer','고객정보 수정','고객의 이름·연락처 원본을 보고 수정하려면 2중 관리자 비밀번호(숫자 4자리)를 입력하세요.')) return;
    custModal('✏️ 고객정보 수정', r, async patch=>{
      const { error } = await H.client().from('tgt_chat_sessions').update(patch).eq('id', id);
      if (error) return '저장하지 못했어요: ' + H.errText(error);
      Object.assign(r, patch); H.renderAll(); return '';
    });
  }
  // ── 고객 직접 추가 (관리자 전용 함수 tgt_chat_import를 한 명 분량으로 사용 · 이름+연락처가 같으면 추가하지 않음) ──
  async function addCust(){
    custModal('➕ 고객 추가', {name:'', phone:'', marketing_opt_in:false}, async patch=>{
      const row = {name:patch.name, phone:patch.phone, gender:patch.gender||'', region_sido:patch.region_sido||'', region_sigungu:patch.region_sigungu||'', memo:patch.memo||'', marketing:patch.marketing_opt_in, source:'manual'};
      const { data, error } = await H.client().rpc('tgt_chat_import', {p_rows:[row]});
      if (error) return '추가하지 못했어요: ' + H.errText(error);
      if (!(Number(data && data.inserted)>0)) return '이름과 연락처가 같은 고객이 이미 있어서 추가하지 않았어요.';
      H.S.cust.period = 'all'; H.S.cust.loaded = false; H.loadCustomers(); return '';
    });
  }
  // ── 삭제 ───────────────────────────────────────────────
  async function delCust(id){
    const r = H.S.cust.rows.find(x=>x.id===id); if (!r) return;
    if (!confirm(`"${H.maskName(r.name)}" 고객의 정보와 상담 대화 기록을 완전히 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`)) return;
    const { error } = await H.client().from('tgt_chat_sessions').delete().eq('id', id);
    if (error){ alert('삭제하지 못했어요: ' + H.errText(error)); return; }
    H.S.cust.rows = H.S.cust.rows.filter(x=>x.id!==id); H.S.cust.sel.delete(id); H.renderAll();
  }
  // ── 엑셀 가져오기 ──────────────────────────────────────
  const KEYS = {name:['이름','고객명','성함','name'], phone:['연락처','전화번호','휴대폰','핸드폰','phone'], gender:['성별','gender'], sido:['출발지역(시/도)','시/도','sido'], sgg:['출발지역(시/군/구)','시/군/구','sigungu'], region:['출발지역'], memo:['메모','memo'], mk:['소식 수신 동의','마케팅 동의']};
  function pick(o, names){ for (const n of names){ if (o[n]!==undefined && String(o[n]).trim()!=='') return String(o[n]).trim(); } return ''; }
  function importCust(){
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xls,.csv'; inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = async ()=>{
      const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      try{
        const X = await H.loadXlsx();
        const wb = /\.csv$/i.test(f.name) ? X.read(await f.text(), {type:'string'}) : X.read(await f.arrayBuffer(), {type:'array'});
        const raw = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {defval:''});
        const seen = new Set(), rows = []; let bad = 0;
        raw.forEach(o=>{
          const name = pick(o, KEYS.name); let phone = pick(o, KEYS.phone); let d = digits(phone);
          if (d.length===10 && d[0]==='1'){ phone = '0'+d; d = '0'+d; }   // 엑셀이 맨 앞 0을 지운 휴대폰 번호 복원
          if (!name || d.length<8 || d.length>15){ bad++; return; }
          const key = name+'|'+d; if (seen.has(key)) return; seen.add(key);
          let sido = pick(o, KEYS.sido), sgg = pick(o, KEYS.sgg);
          if (!sido){ const reg = pick(o, KEYS.region).split(/\s+/); sido = reg[0]||''; sgg = sgg || reg.slice(1).join(' '); }
          rows.push({name, phone, gender:pick(o, KEYS.gender), region_sido:sido, region_sigungu:sgg, memo:pick(o, KEYS.memo), marketing:pick(o, KEYS.mk)==='동의'});
        });
        if (!rows.length){ alert(`가져올 고객이 없어요. (이름·연락처가 있는 줄을 찾지 못했어요${bad?` · 건너뛴 줄 ${bad}개`:''})`); return; }
        if (!confirm(`파일에서 고객 ${rows.length}명을 읽었어요${bad?` (이름·연락처가 없는 ${bad}줄 제외)`:''}.\n이름과 연락처가 같은 기존 고객은 건너뛰고, 새 고객만 '가져온 고객'으로 추가합니다(기존 정보는 바꾸지 않아요). 진행할까요?`)) return;
        const tot = {inserted:0, skipped:0, invalid:0};
        for (let i=0; i<rows.length; i+=400){
          const { data, error } = await H.client().rpc('tgt_chat_import', {p_rows: rows.slice(i, i+400)});
          if (error){ alert('가져오지 못했어요: ' + H.errText(error) + (/PGRST202|42883|Could not find/i.test(H.errText(error)) ? '\n(DB에 가져오기 함수가 아직 없어요)' : '')); break; }
          ['inserted','skipped','invalid'].forEach(k=>{ tot[k] += Number(data && data[k])||0; });
        }
        alert(`가져오기 결과\n· 새로 추가 ${tot.inserted}명\n· 이미 있어서 건너뜀 ${tot.skipped}명${tot.invalid?`\n· 형식 오류 ${tot.invalid}명`:''}`);
        H.S.cust.period = 'all'; H.S.cust.loaded = false; H.loadCustomers();
      }catch(e){ alert('파일을 읽지 못했어요: ' + H.errText(e)); }
    };
    inp.click();
  }
  // ── 메시지 보내기 ──────────────────────────────────────
  const CHANNELS = [['sms','💬 문자(SMS)'],['kakao','💛 카카오톡'],['nateon','🟣 네이트온'],['wechat','🟢 위챗'],['line','🟩 라인']];
  const CART_OPTS = ['캐디피포함・캐디팁 별도(현장결제)','캐디피+팁 모두 별도(현장결제)','노캐디(셀프)','캐디피・팁 모두 포함'];
  const GREEN_T = [['g','그린피'],['gc','그린피+🛺카트비']];
  const MEALS = ['전일정 식사','조식','중식','석식','외부석식'];
  const mealO = (o,m)=>{ const x = ((o||{}).opts||{})[m]; return x ? x : {on:false, st:'in'}; };
  const MEAL_OLD = {'조식(클럽식)':'조식','중식(클럽식)':'중식','석식(클럽식)':'석식'};   // 이전에 저장된 이름(클럽식)을 새 이름으로
  const fixMeals = f => { try{ const o = f.items.meal; if (o && o.opts) Object.keys(MEAL_OLD).forEach(k=>{ if (o.opts[k]){ o.opts[MEAL_OLD[k]] = o.opts[k]; delete o.opts[k]; } }); }catch(e){} return f; };
  function toPlain(h){ const d = document.createElement('div'); d.innerHTML = String(h||'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|div|li|h\d|tr)>/gi,'\n'); return d.textContent.replace(/ /g,' ').replace(/\n{3,}/g,'\n\n').trim(); }
  // 보낼 내용 미리보기 — 항목 제목은 굵게, 포함 사항은 파랑, 불포함 사항은 빨강, 구분선은 연하게(문자·카카오톡에는 글자만 전달돼요)
  function linesHTML(text){
    let mode = '';
    return String(text||'').split('\n').map((ln,i)=>{
      if (!ln) return '<div><br></div>';
      let c = '';
      if (/^─/.test(ln)) c = 'sep';
      else if (/^(📦|✅)/.test(ln)){ c = 'h in'; mode = 'in'; } else if (/^(🚫|❌)/.test(ln)){ c = 'h out'; mode = 'out'; }
      else if (/^(📅|⛳|💰|📝)/.test(ln) || (i===0 && /안내$/.test(clean(ln)) && /\uE000/.test(ln)) || /^\[?(공지|📢|🎉)/.test(ln) || /^📢|^🎉/.test(ln)){ c = 'h'; mode = ''; }
      else if (/^✓/.test(ln)) c = 'in'; else if (/^X /.test(ln)) c = 'out';
      return `<div class="${c}">${esc(ln).replace(/\uE000/g,'<span class="v">').replace(/\uE001/g,'</span>').replace(/\uE002/g,'<span class="rd">').replace(/\uE003/g,'</span>').replace(/\uE004/g,'<span class="bl">').replace(/\uE005/g,'</span>').replace(/\uE006/g,'<span class="rr">').replace(/\uE007/g,'</span>')}</div>`;
    }).join('');
  }
  const fmtMD = d => d ? `${d.getMonth()+1}/${d.getDate()}(${WD[d.getDay()]})` : '';
  const pd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s||''); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; };
  const newRow = ()=>({hide:true, course:'', times:['']});   // 골프장명 숨김이 기본
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const rw = (course, times)=>({hide:true, course, times});
  // 국내·해외 기본값(날짜는 오늘 기준)
  function defForm(ver){
    const t = new Date(), e = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (ver==='ovs' ? 3 : 1));
    if (ver==='ovs') return {ver:'ovs', golf:'누마즈 2색', start:iso(t), end:iso(e), extra:'1', teams:'1', people:'4', stay:'후지산 미시마 도큐 온천 호텔', room:'2', ea:'2', total:'', per:'', deposit:'500000', depDone:'', depDate:'', balance:'', balDone:'', balDate:'',
      days:[{rows:[rw('골프 X',[''])]},{rows:[rw('IN 코스',['7:00','7:15'])]},{rows:[rw('OUT 코스',['7:00','7:15'])]},{rows:[rw('IN 코스',['7:00','7:15'])]}],
      items:{air:{st:'out'}, tr1:{st:'out'}, tr2:{st:'in'}, green:{st:'in', g:'gc', n:'3'}, cart:{st:'out', o:'노캐디(셀프)'}, stay:{st:'in', place:'시내호텔(2인실 x 2EA)'}, meal:{opts:{'전일정 식사':{on:true, st:'in'}}}}};
    return {ver:'dom', golf:'한맥CC', start:iso(t), end:iso(e), extra:'1', teams:'1', people:'4', stay:'미호안', room:'4', ea:'1', total:'', per:'', deposit:'100000', depDone:'', depDate:'', balance:'', balDone:'', balDate:'',
      days:[{rows:[rw('OUT 코스',['7:00','7:15'])]},{rows:[rw('IN 코스',['7:00'])]}],
      items:{air:{st:'in'}, tr1:{st:'in'}, tr2:{st:'in'}, green:{st:'in', g:'g', n:'2'}, cart:{st:'out', o:'캐디피+팁 모두 별도(현장결제)'}, stay:{st:'in', place:'골프텔(4인실 x 1EA)'}, meal:{opts:{'전일정 식사':{on:true, st:'in'}}}}};
  }
  function dayDates(f){ const a = pd(f.start), b = pd(f.end); if (!a || !b || b<a) return []; const out = []; for (let d=new Date(a); d<=b && out.length<31; d.setDate(d.getDate()+1)) out.push(new Date(d)); return out; }
  function syncDays(f){ const n = dayDates(f).length; while (f.days.length<n) f.days.push({rows:[newRow()]}); f.days.length = n; }
  const IT = f => [['air','✈️','왕복 항공 요금(유류 및 TAX포함)',1],['tr1','🚌','공항 ⇔ 호텔 왕복 송영비',1],['tr2','🚌','골프장 ⇔ 호텔 왕복 송영비',1],['green','⛳','그린피'],['cart','💁🏻‍♀️','캐디방식'],['stay','🛏️','숙박'],['meal','🍽️','식사']].filter(x=>f.ver==='ovs' || !x[3]);
  const V = x => '' + x + '';   // 입력값이 자동으로 들어간 자리 표시(미리보기에서 파랑 볼드로 구분 · 보낼 때는 제거)
  const RD = x => '' + x + '';   // 빨간색 볼드(입금 완료 안내 문구)
  const BL = x => '' + x + '';   // 파랑(굵지 않음)
  const RR = x => '' + x + '';   // 빨강(굵지 않음)
  const clean = t => String(t||'').replace(/[-]/g,'');
  // kind: 'resv'(예약 안내) / 'confirm'(예약 확정 안내) — 같은 양식(같은 입력 항목)에서 만든다
  function genResv(f, kind){
    const confirm = kind==='confirm';
    const ds = dayDates(f), nights = Math.max(0, ds.length-1), a = ds[0], dayN = nights + Number(f.extra||1);
    const people = Number(f.people)||0, total = Number(f.total)||0, dep = Number(f.deposit)||0;
    const L = []; const bar = '────────';
    L.push(`${V(f.golf||'골프장명')} ${f.ver==='ovs' && a ? V(a.getFullYear()+'년')+' ' : ''}${V(a ? (a.getMonth()+1) : 'n')}월 골프 패키지 ${confirm ? '예약 확정 안내' : '예약 안내'}`);
    if (confirm) L.push('{고객명}님, 예약금 입금이 확인되어 예약이 확정되었습니다.', '확정된 내용을 안내드립니다. 감사합니다~.', ''); else L.push('{고객명}님, 예약 및 요금에 대해서 안내드립니다.', '');
    L.push(`📅 일정${ds.length ? ` (${V(nights+'박 '+dayN+'일')})` : ''}`);
    L.push(`  ❖ 기간: ${ds.length ? V(fmtMD(ds[0])+' ~ '+fmtMD(ds[ds.length-1])) : V('출발일 ~ 종료일 선택')}`);
    L.push(`  ❖ 인원: ${V((f.teams||'n')+'팀')} (총 ${V((f.people||'n')+'명')})`);
    L.push(`  ❖ 숙박: ${V(f.stay||'숙소이름')} ${V((f.room||'n')+'인실')} × ${V((f.ea||'n')+'ea')}`, bar, '⛳ 티오프 시간');
    // 코스 이름 · ㅣ · 시간이 일차마다 같은 위치에서 시작하고 같은 칸에서 끝나도록 글자 폭(한글 1, 숫자·영문 약 0.55, 공백 0.28)을 계산해 공백으로 맞춘다
    const cw = c => /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]/.test(c) ? 1 : (c===' ' ? .28 : /[0-9]/.test(c) ? .56 : /[,.:;]/.test(c) ? .28 : c==='-' ? .36 : /[()]/.test(c) ? .34 : /[A-Z]/.test(c) ? .64 : .54);
    const sw = t => [...String(t)].reduce((a,c)=>a+cw(c),0);
    const pad = (t, w) => t + ' '.repeat(Math.max(0, Math.round((w - sw(t)) / .28)));
    const teeRows = [];
    ds.forEach((d,i)=>{ ((f.days[i]||{}).rows||[]).forEach(r=>{ const ts = r.times.map(x=>x.trim()).filter(Boolean); const nm = [f.golf && !r.hide ? f.golf : '', r.course].filter(Boolean).join(', '); if (nm || ts.length) teeRows.push({nm, ts}); }); });
    const nmW = Math.max(0, ...teeRows.map(x=>sw(x.nm))), tkW = [];
    teeRows.forEach(x=>x.ts.forEach((t,k)=>{ tkW[k] = Math.max(tkW[k]||0, sw(t)); }));
    ds.forEach((d,i)=>{
      L.push(`  ▶ ${i+1}일차${f.ver==='ovs' && i===ds.length-1 ? '(귀국일)' : ''} : ${V(fmtMD(d))}`);
      ((f.days[i]||{}).rows||[]).forEach(r=>{ const t = r.times.map(x=>x.trim()).filter(Boolean).join(', '); if (!r.course && !t) return; const nm = [f.golf && !r.hide ? f.golf : '', r.course].filter(Boolean).join(', '); const nmP = nm ? pad(nm, nmW) : ''; const tp = r.times.map(x=>x.trim()).filter(Boolean).map((x,k,arr)=>k<arr.length-1 ? pad(x+',', (tkW[k]||0)+.28)+' ' : x).join(''); L.push(`      - ${nm ? V(nmP.replace(/ +$/,'')) + nmP.slice(nmP.replace(/ +$/,'').length) : ''}${tp ? '  ㅣ  '+V(tp) : ''}`); });
    });
    L.push(' ※ 골프장 상황에 따라 약간의 시간이 변동 될 수 있습니다.', bar);
    const inn = [], out = [], it = f.items;
    IT(f).forEach(([k,ic,lab])=>{
      const o = it[k]||{}; let st = o.st, line = '';
      if (k==='meal'){
        const pk = st2 => MEALS.filter(m=>{ const x = mealO(o,m); return x.on && x.st===st2; });
        const i1 = pk('in'), o1 = pk('out');
        if (i1.length) inn.push(`✓ ${ic} ${lab} (${V(i1.join(', '))})`);
        if (o1.length) out.push(`X ${ic} ${lab} (${V(o1.join(', '))})`);
        return;
      }
      if (k==='green') line = `${ic} ${V(o.g==='gc' ? '그린피+🛺카트비' : '그린피')}${o.n ? ` (${V(o.n+'회')})` : ''}`;
      else if (k==='cart'){ if (!o.o) return; line = `${ic} ${V(o.o)}`; }   // 캐디방식은 선택한 결과값만 보여 줘요
      else if (k==='stay') line = `${ic} ${lab} (${V([o.place || f.stay, nights ? `${nights}박` : ''].filter(Boolean).join(', '))})`;
      else line = `${ic} ${lab}`;
      if (st==='in') inn.push('✓ '+line); else if (st==='out') out.push('X '+line);
    });
    L.push('✅ 포함 사항', ...(inn.length ? inn : ['  (선택한 항목 없음)']), '', '❌ 불포함 사항', ...(out.length ? out : ['  (선택한 항목 없음)']), bar);
    const per = people ? Math.round(total/people) : 0, bal = total - people*dep, balPer = people ? Math.round(bal/people) : 0;
    const due = a ? new Date(a.getFullYear(), a.getMonth(), a.getDate()-15) : null;
    const depTxt = dep%10000===0 ? dep/10000+'만' : won(dep);
    L.push('💰 요금 안내', `  ▶ 총금액: ${V(total ? won(total)+'원' : '000원')}`, `  ▶ 1인당 요금: ${V(per ? won(per)+'원' : '000원')}`);
    L.push(confirm ? `  ※ 예약금: 1인당 ${V(depTxt+'원')} ${RD('(입금 확인 완료)')}` : `  ※ 예약 입금 안내: 1인당 ${V(depTxt+'원')}씩 예약일 기준 3일 이내`, '  ※ 입금계좌: (주)더골프트렌드', '                     제주은행 700-100-433860', '');
    const dTxt = ds0 => { const d = pd(ds0); return d ? fmtMD(d)+' ' : ''; };
    const balAmt = Number(f.balance)||0;
    if (!confirm && f.depDone==='done') L.push(RD(`💰 ${dTxt(f.depDate)}예약금 입금 완료되셨습니다.`));   // 예약 안내: 잔금 윗줄
    L.push(`  ▶ 잔금: ${V(balAmt ? won(balAmt)+'원' : (total && people ? won(bal)+'원' : '000원'))}${confirm ? ' ' + (f.balDone==='done' ? RD(`- ${dTxt(f.balDate)}전액 입금 완료되셨습니다.`) : RD('- 입금 진행 부탁드립니다.')) : ''}`, `     (1인당 요금 ${V(balPer ? won(balPer)+'원' : '000원')})`, `  ※ 출발일 기준 15일 전까지${due ? ' - '+V(fmtMD(due))+' 까지' : ''}`, bar);
    L.push('📝 취소료 규정(예약 확정 기준)', '➣ 예약 취소 시 출발일까지 남은 기간에 따라 취소료가 발생할 수 있습니다.', '➣ 취소료는 총 여행경비를 기준으로 적용됩니다.', '',
      ...(f.ver==='ovs'
        ? ['30일 이상 전액 환불 ㅣ 20일 ~ 29일 10%', '10일 ~ 19일 20% ㅣ 7일 ~ 9일 30% ㅣ 4일 ~ 6일 50%', '1일 ~ 3일 (당일 No Show 포함) 100% (환불 X)']
        : [BL('22일 전 전액 환불') + ' ㅣ 15일 ~ 21일 20% ㅣ 8일 ~ 14일 50%', RR('1일 ~ 7일 (당일 No Show 포함) 100% (환불 X)')]), '',
      '※ 본 상품은 골프장 및 숙박시설의 사전 예약 조건에 따라 별도의 특별약관이 적용될 수 있습니다.', '※ 예약 전 취소·환불 기준을 안내하고 고객님의 동의를 받은 후 진행합니다.', '',
      ...(confirm ? ['📝 본 예약 확정 안내는 여행계약서를 대신합니다.'] : ['😊 예약 해주셔서 감사합니다.', '     즐거운 라운딩 되시길 바랍니다! 😊']));
    return L.join('\n');
  }
  function resvFormHTML(f, kind){
    const ds = dayDates(f), nights = Math.max(0, ds.length-1);
    const val = k => k.split('.').reduce((o,x)=>o&&o[x], f)||'';
    const inp = (k,type,ph) => `<input type="${type||'text'}" data-k="${k}" value="${esc(val(k))}" placeholder="${esc(ph||'')}">`;
    const money = (k,ph) => `<input type="text" inputmode="numeric" data-k="${k}" data-money value="${val(k) ? won(val(k)) : ''}" placeholder="${esc(ph||'0')}">`;
    const days = ds.map((d,i)=>{ const rows = f.days[i].rows; return `<div class="tct-day"><div class="tct-dh"><b class="tct-dt">${i+1}일차${f.ver==='ovs'&&i===ds.length-1?'(귀국일)':''} · ${fmtMD(d)}</b><label class="tct-hd"><input type="checkbox" data-d="${i}" data-f="hideday" ${rows.every(x=>x.hide)?'checked':''}> 골프장명 숨김</label></div>
      ${rows.map((r,j)=>`<div class="tct-row">
        <input type="text" data-d="${i}" data-r="${j}" data-f="course" value="${esc(r.course)}" placeholder="코스명 (예: IN 코스)">
        <div class="tct-times">${r.times.map((t,k)=>`<input type="text" data-d="${i}" data-r="${j}" data-t="${k}" value="${esc(t)}" placeholder="시간">`).join('')}<button type="button" class="b" data-act="addtime" data-d="${i}" data-r="${j}" title="시간 추가">＋</button><button type="button" class="b" data-act="deltime" data-d="${i}" data-r="${j}" title="마지막 시간 빼기">－</button><button type="button" class="b" data-act="addrow" data-d="${i}" title="코스 추가">＋ 코스 추가</button></div>
        <button type="button" class="b danger" data-act="delrow" data-d="${i}" data-r="${j}">✕</button></div>`).join('')}
      </div>`; }).join('');
    const stSel = (k,o)=>`<select data-i="${k}" data-f="st"><option value="in" ${o.st==='in'?'selected':''}>✓ 포함</option><option value="out" ${o.st==='out'?'selected':''}>X 불포함</option><option value="none" ${o.st==='none'?'selected':''}>해당 없음</option></select>`;
    const items = IT(f).map(([k,ic,lab])=>{
      const o = f.items[k]; let det = '';
      if (k==='meal') return `<div class="tct-it meal"><span class="l">${ic} ${lab} <span class="tct-note">(여러 개 선택 · 항목마다 포함/불포함)</span></span><div class="tct-mgrid">${MEALS.map(m=>{ const x = mealO(o,m); return `<div class="tct-ml s-${x.st}"><label><input type="checkbox" data-i="meal" data-pick="${esc(m)}" ${x.on?'checked':''}> ${esc(m)}</label><select data-i="meal" data-mst="${esc(m)}"><option value="in" ${x.st==='in'?'selected':''}>✓ 포함</option><option value="out" ${x.st==='out'?'selected':''}>X 불포함</option></select></div>`; }).join('')}</div></div>`;
      if (k==='green') det = `<div class="tct-gr"><select data-i="${k}" data-f="g">${GREEN_T.map(([v,l])=>`<option value="${v}" ${(o.g||'g')===v?'selected':''}>${l}</option>`).join('')}</select><select data-i="${k}" data-f="n">${[2,3,4,5,6].map(n=>`<option value="${n}" ${String(o.n)===String(n)?'selected':''}>${n}회</option>`).join('')}</select></div>`;
      if (k==='cart') det = `<select data-i="${k}" data-f="o">${CART_OPTS.map(n=>`<option ${o.o===n?'selected':''}>${esc(n)}</option>`).join('')}</select>`;
      if (k==='stay') det = `<input type="text" data-i="${k}" data-f="place" value="${esc(o.place||'')}" placeholder="숙박장소 이름(비우면 위 숙소이름) · ${nights?nights+'박':'박수는 기간에서 자동'}">`;
      return `<div class="tct-it s-${o.st}"><span class="l">${ic} ${lab}</span><div class="d">${det}</div>${stSel(k,o)}</div>`;
    }).join('');
    const people = Number(f.people)||0, total = Number(f.total)||0, dep = Number(f.deposit)||0;
    const calc = (people && total) ? `1인당 ${won(total/people)}원 · 예약금 합계 ${won(people*dep)}원 · 잔금 ${won(total-people*dep)}원(1인당 ${won((total-people*dep)/people)}원)` : '총금액과 총 인원을 입력하면 1인당·잔금이 자동 계산됩니다';
    const dsel = (k, opts) => `<select data-k="${k}">${opts.map(([v,l])=>`<option value="${v}" ${String(f[k]||'')===v?'selected':''}>${l}</option>`).join('')}</select>`;
    const balAuto = (people && total) ? total - people*dep : 0;
    const feeA = `<label class="nr">팀 수${inp('teams','number')}</label><label class="nr">총 인원${inp('people','number')}</label><label class="tct-bl">예약금(1인당, 원)${money('deposit','0')}</label>`;
    const feeResv = `<label>예약금 입금일${inp('depDate','date')}</label><label>예약금 입금 완료 여부${dsel('depDone',[['','미입금'],['done','입금 완료']])}</label>`;
    const feeB = `<label class="tct-bl">1인당 금액(원)${money('per','0')}</label><label class="tct-bd">총금액(원)${money('total','0')}</label>`;
    const feeConf = `<label>잔금(원)${money('balance', balAuto ? won(balAuto) : '0')}</label><label>잔금 입금일${inp('balDate','date')}</label><label>잔금 입금 완료 여부${dsel('balDone',[['','미입금'],['done','입금 완료']])}</label>`;
    return `<div class="tct-sec"><h4>📅 골프장 · 일정 · 숙박</h4>
      <div class="tct-r1"><label>국내/해외 구분<select data-k="ver"><option value="dom" ${f.ver==='dom'?'selected':''}>국내</option><option value="ovs" ${f.ver==='ovs'?'selected':''}>해외</option></select></label>
      <label>골프장/상품명${inp('golf','text','예: 한맥CC')}</label>
      <label>박수<select data-k="extra"><option value="1" ${f.extra==='1'?'selected':''}>${nights}박 ${nights+1}일</option><option value="2" ${f.extra==='2'?'selected':''}>${nights}박 ${nights+2}일(+1일)</option></select></label></div>
      <div class="tct-r2"><label>출발일${inp('start','date')}</label><label>종료일${inp('end','date')}</label>
      <label>숙소 이름${inp('stay','text')}</label><label>인실${inp('room','number')}</label><label>객실 수(ea)${inp('ea','number')}</label></div></div>
      <div class="tct-sec"><h4>💰 요금</h4><div class="tct-fee">${feeA}${kind==='confirm' ? feeB + feeConf : feeResv + feeB}</div><div class="tct-calc">${calc}${ds[0] ? ` · 잔금 기한 ${fmtMD(new Date(ds[0].getFullYear(), ds[0].getMonth(), ds[0].getDate()-15))}` : ''}</div></div>
      <div class="tct-2col"><div class="tct-sec"><h4>⛳ 티오프 시간 <span class="tct-note">(기간을 고르면 날짜 수만큼 일차가 만들어져요 · 골프장명은 '숨김'으로 뺄 수 있어요)</span></h4>${days || '<div class="tct-note">출발일·종료일을 선택하세요</div>'}</div>
      <div class="tct-sec"><h4><span style="color:#1d4ed8">✅ 포함</span> · <span style="color:#c0392b">❌ 불포함</span> <span class="tct-note">(상태를 고르면 포함/불포함 목록에 자동으로 들어가요)</span></h4>${items}</div>
      </div>`;
  }
  // 🛂 여권 정보 수집·이용 및 제공 동의 안내 — 해외 골프 패키지에서 여권을 받기 전에 보내는 별도 동의 안내.
  // 4개 항목(① 일반 개인정보 수집·이용 ② 고유식별정보(여권번호) 처리 ③ 제3자 제공 ④ 국외 이전)을 항목별로 동의/미동의 회신받는다.
  // 업체·국가·항목 등은 상품마다 달라 입력하고, 비어 있으면 [ … 입력] 자리표시로 남겨 둔다(자리표시가 남아 있으면 보내기가 막힌다).
  const PRIV_URL = ()=>{ try{ return (typeof getLegalUrl==='function' && getLegalUrl('privacy')) || ''; }catch(e){ return ''; } };
  const PP_DEF = {extra:'', tpName:'', tpItems:'영문 성명, 생년월일, 여권번호', tpPurpose:'해외 항공·숙소·골프장 예약 업무', tpKeep:'',
    ovCountry:'', ovName:'', ovContact:'', ovItems:'영문 성명, 생년월일, 여권번호', ovWhen:'예약·발권 진행 시', ovHow:'', ovPurpose:'해외 항공·숙소·골프장 예약 업무', ovKeep:'', link:''};
  const PP_BAR = '━━━━━━━━━━━━━━';
  function genPassport(pp){
    const q = (k, label) => (pp[k]||'').trim() || `[${label} 입력]`;
    const extra = (pp.extra||'').trim();
    return [
      '㈜더골프트렌드','',
      '안녕하세요, {고객명}님.','㈜더골프트렌드입니다.','',
      '고객님의 안전하고 원활한 해외 골프여행 예약을 위해 필요한 여권 정보의 수집·이용 및 제공에 대해 안내드립니다.','',
      '아래 내용을 확인하신 후 각 항목의 동의 여부를 회신해 주세요.','',
      PP_BAR,'🛂 여권 정보 수집·이용 및 제공 동의',PP_BAR,'',
      '① 일반 개인정보 수집·이용','',
      '■ 수집 항목','영문 성명, 생년월일' + (extra ? ', ' + extra : ''),'',
      '■ 이용 목적','항공권 예약·발권 및 해외 숙소·골프장 예약 등 여행계약 이행','',
      '■ 보유 기간','예약 및 여행 진행 등 이용 목적이 달성되어 더 이상 필요하지 않을 때까지','',
      '■ 동의 거부 권리','동의를 거부하실 수 있으나, 해당 정보가 필수적인 예약 서비스의 이용이 제한될 수 있습니다.','',
      '② 고유식별정보 처리','',
      '■ 수집 항목','여권번호','',
      '■ 이용 목적','항공권 예약·발권 및 여권번호가 필요한 해외 예약 업무','',
      '■ 보유 기간','이용 목적 달성 후 더 이상 필요하지 않은 경우 지체 없이 파기','',
      '■ 동의 거부 권리','동의를 거부하실 수 있으나, 여권번호가 필수적인 예약 서비스의 이용이 제한될 수 있습니다.','',
      '③ 개인정보 제3자 제공','',
      '■ 제공받는 자: ' + q('tpName','업체명'),
      '■ 제공 항목: ' + q('tpItems','제공 항목'),
      '■ 이용 목적: ' + q('tpPurpose','이용 목적'),
      '■ 보유 기간: ' + q('tpKeep','업체 보유 기간'),'',
      '동의를 거부하실 수 있으나, 해당 정보가 필수적인 예약 서비스의 이용이 제한될 수 있습니다.','',
      '④ 개인정보 국외 이전','',
      '■ 이전 국가: ' + q('ovCountry','국가명'),
      '■ 이전받는 자: ' + q('ovName','업체명'),
      '■ 연락처: ' + q('ovContact','전화번호 또는 이메일'),
      '■ 이전 항목: ' + q('ovItems','이전 항목'),
      '■ 이전 시기: ' + q('ovWhen','이전 시기'),
      '■ 이전 방법: ' + q('ovHow','전송 방법'),
      '■ 이용 목적: ' + q('ovPurpose','이용 목적'),
      '■ 보유 기간: ' + q('ovKeep','업체 보유 기간'),'',
      '국외 이전에 대한 동의를 거부하실 수 있습니다. 동의 거부 또는 철회는 본 메시지에 회신하거나 고객센터로 요청하실 수 있으며, 해당 정보의 국외 이전이 필수적인 예약 서비스는 이용이 제한될 수 있습니다.','',
      PP_BAR,'📋 동의 여부 회신 방법',PP_BAR,'',
      '아래 항목별로 동의 또는 미동의를 선택하여 회신해 주세요.','',
      '① 개인정보 수집·이용: 동의 / 미동의','② 고유식별정보 처리: 동의 / 미동의','③ 개인정보 제3자 제공: 동의 / 미동의','④ 개인정보 국외 이전: 동의 / 미동의','',
      '동의 확인 후 필요한 여권 정보 제출 방법을 안내해 드리겠습니다.','',
      '수집한 개인정보는 안내드린 목적에 한하여 이용하며, 관계 법령에 따라 보존해야 하는 정보를 제외하고 이용 목적이 달성되면 지체 없이 파기합니다.','',
      '자세한 내용은 개인정보 처리방침에서 확인하실 수 있습니다.', q('link','처리방침 링크'),'',
      '고객님의 소중한 개인정보를 안전하게 관리하겠습니다.','',
      '㈜더골프트렌드','☎ 010-9405-6842'].join('\n');
  }
  const PASSPORT_OK = ['{고객명}님, 감사합니다.','개인정보 처리에 대한 동의 여부가 확인되었습니다.','',
    '예약에 필요한 여권 정보를 안내드린 방법으로 제출해 주세요.','',
    '여권 사본이 필요한 경우에는 반드시 본인과 담당자 간의 1:1 대화방 또는 별도로 안내드리는 보안 제출 경로를 이용해 주시기 바랍니다.','',
    '제출하신 여권 정보는 예약 및 여행 진행 목적으로만 사용하며, 이용 목적 달성 후 더 이상 필요하지 않은 경우 지체 없이 파기합니다.','',
    '고객님의 소중한 개인정보를 안전하게 관리하겠습니다.','','㈜더골프트렌드','☎ 010-9405-6842'].join('\n');
  const PP_IS_OK = t => /동의 여부가 확인되었습니다/.test(String(t||''));
  const PP_CONS = [['c1','① 개인정보 수집·이용'],['c2','② 고유식별정보 처리'],['c3','③ 개인정보 제3자 제공'],['c4','④ 개인정보 국외 이전']];
  function passportFormHTML(pp, cons){
    const v = x => esc(pp[x]||'');
    const f = (k, lab, ph) => `<label>${lab}<input type="text" data-pp="${k}" value="${v(k)}" placeholder="${esc(ph||'')}"></label>`;
    const all = PP_CONS.every(([k])=>cons[k]);
    return `<div class="tct-sec"><h4>🛂 여권 정보 수집·이용 및 제공 동의 <span class="tct-note">(해외 골프 패키지 고객에게 여권을 받기 전에 보내는 별도 동의 안내 · 4개 항목을 따로 동의받아요)</span></h4>
      <div class="tct-r2">${f('extra','① 그 밖의 수집 항목(없으면 비워 두세요)','예: 항공 마일리지 번호')}</div>
      <h4 style="margin-top:10px">③ 제3자 제공</h4>
      <div class="tct-r1">${f('tpName','제공받는 자(업체명)','예: ○○호텔')}${f('tpItems','제공 항목','')}${f('tpPurpose','이용 목적','')}</div>
      <div class="tct-r2">${f('tpKeep','해당 업체의 실제 보유 기간','예: 예약 처리 후 30일')}</div>
      <h4 style="margin-top:10px">④ 국외 이전 <button type="button" class="b" data-act="pp3to4" style="margin-left:6px">③ 내용 복사</button></h4>
      <div class="tct-r1">${f('ovCountry','이전 국가','예: 말레이시아')}${f('ovName','이전받는 자(업체명)','')}${f('ovContact','연락처(전화·이메일)','')}</div>
      <div class="tct-r1">${f('ovItems','이전 항목','')}${f('ovWhen','이전 시기','')}${f('ovHow','이전 방법','예: 카카오톡 1:1 대화·이메일')}</div>
      <div class="tct-r1">${f('ovPurpose','이용 목적','')}${f('ovKeep','해당 업체의 실제 보유 기간','')}${f('link','개인정보 처리방침 링크','https://...')}</div>
      <h4 style="margin-top:10px">✅ 고객 회신 확인 <span class="tct-note">(고객이 4개 항목을 모두 "동의"로 회신한 것을 확인한 뒤 체크해요)</span></h4>
      <div class="tct-chs" style="gap:10px;flex-wrap:wrap">${PP_CONS.map(([k,l])=>`<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" data-cons="${k}" ${cons[k]?'checked':''}> ${l}</label>`).join('')}</div>
      <div class="tct-btns" style="justify-content:flex-start;margin:8px 0 6px"><button type="button" class="b" data-act="pprq">📋 동의 요청 문구</button><button type="button" class="b" data-act="ppok" ${all?'':'disabled'} title="${all?'':'4개 항목이 모두 동의로 확인되어야 보낼 수 있어요'}">✅ 동의 확인 답장 문구</button></div>
      <div class="tct-note">동의 확인 답장은 위 4개 항목이 모두 체크된 경우에만 넣고 보낼 수 있어요(미동의가 하나라도 있으면 보낼 수 없어요). 빈 칸([ … 입력])이 남아 있으면 동의 요청 문구도 보낼 수 없어요. 여러 명을 함께 보낼 때는 한 명씩 확인한 뒤 보내세요. 보낸 기록은 "마지막 발송 기록"에 남고, 고객 메모에 "여권 동의 확인: 날짜"를 한 줄 적어 두면 좋아요. 여권 사진은 정산 완료 후 대화방·갤러리에서 삭제하세요.</div></div>`;
  }
  const MSG_TABS = [['resv','📋 예약 안내'],['passport','🛂 여권 동의 안내'],['confirm','✅ 예약 확정 안내'],['free','🎉 이벤트·자유 안내'],['notice','📢 공지 전달']];
  const KIND_LABEL = {resv:'예약 안내', passport:'여권 동의 안내', confirm:'예약 확정 안내', free:'이벤트·자유 안내', notice:'공지 전달'};
  // 편집창의 줄(div)마다 글자만 모아 문자열로 — innerText는 빈 줄을 두 번 세는 경우가 있어서 직접 만든다
  const edText = ed => [...ed.childNodes].map(n=>n.textContent).join('\n');
  async function openMsg(){
    const ids = [...H.S.cust.sel]; const recs = rowsById(ids);
    if (!recs.length){ alert('메시지를 보낼 고객을 먼저 선택해 주세요. (목록 왼쪽 체크박스)'); return; }
    const M = {tab:'resv', chan:'sms', f:defForm('dom'), text:'', texts:{}, raws:{}, htmls:{}, sent:new Set(), noticeId:'', pp:Object.assign({}, PP_DEF, {link:PRIV_URL()}), cons:{c1:false, c2:false, c3:false, c4:false}};
    // 마지막으로 보낸 내용 불러오기(선택한 고객 중 가장 최근 발송 기록) — 다시 열어도 초기화되지 않게
    try{
      const { data } = await H.client().from('tgt_chat_sessions').select('id,last_msgs').in('id', ids);
      (data||[]).forEach(d=>{ const r = recs.find(x=>x.id===d.id); if (r) r.last_msgs = d.last_msgs || null; });
    }catch(e){}
    const latest = key => recs.map(r=>(r.last_msgs||{})[key]).filter(Boolean).sort((x,y)=>String(y.at).localeCompare(String(x.at)))[0];
    ['resv','passport','confirm','free','notice'].forEach(k=>{ const x = latest(k); if (!x) return; if (k==='passport'){ if (x.pp) Object.assign(M.pp, x.pp); return; } M.texts[k] = x.text||''; if (x.html) M.htmls[k] = x.html; else if (x.raw) M.raws[k] = x.raw; if (k==='notice') M.noticeId = x.noticeId||''; });
    const fx = [latest('resv'), latest('confirm')].filter(x=>x && x.form).sort((x,y)=>String(y.at).localeCompare(String(x.at)))[0];
    if (fx){ M.f = fixMeals(Object.assign(defForm(fx.form.ver==='ovs' ? 'ovs' : 'dom'), fx.form)); syncDays(M.f); }
    const m = modal(''); m.ov.dataset.keep = '1';
    const notices = ()=>{ try{ return (getNoticesList()||[]).filter(n=>n && n.active!==false); }catch(e){ return []; } };
    const personal = r => M.text.split('{고객명}').join(r.name);
    const isResv = ()=> M.tab==='resv' || M.tab==='confirm';
    const copy = async (txt, html) => {
      try{
        if (html && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write){
          await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([txt],{type:'text/plain'}), 'text/html':new Blob([html],{type:'text/html'})})]); return true;
        }
        await navigator.clipboard.writeText(txt); return true;
      }catch(e){ const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); let ok = false; try{ ok = document.execCommand('copy'); }catch(_){} ta.remove(); return ok; }
    };
    // 서식(굵게·색 등)이 있는 편집 내용 → 붙여넣기용 HTML (자동 입력값 표시용 파랑 볼드는 빼고, 고객 이름으로 바꿈)
    const richFor = r => { const ed = m.box.querySelector('#tctMsg'); if (!ed) return ''; const c = ed.cloneNode(true); c.querySelectorAll('span.v').forEach(sp=>{ sp.replaceWith(...sp.childNodes); }); return `<div>${c.innerHTML.split('{고객명}').join(esc(r.name))}</div>`; };
    const stageOf = r => { const k = H.stageKey(r), l = H.stageList(r), i = H.stageIdx(r); return {k, label:(l[i]||l[0])[1], i}; };
    function recHTML(){
      const iOS = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
      return `<table class="tct-rec"><thead><tr><th>보냄</th><th>이름</th><th>연락처</th><th>예약 진행 상태</th><th>${esc((CHANNELS.find(c=>c[0]===M.chan)||[])[1])}</th></tr></thead><tbody>${recs.map(r=>{
        const body = personal(r), enc = encodeURIComponent(body);
        let go = '';
        if (M.chan==='sms') go = `<a class="b go" style="text-decoration:none;display:inline-block" href="sms:${esc(digits(r.phone))}${iOS?'&':'?'}body=${enc}" data-act="mark" data-id="${esc(r.id)}">문자 앱 열기</a>`;
        else if (M.chan==='line') go = `<a class="b go" style="text-decoration:none;display:inline-block" target="_blank" rel="noopener" href="https://line.me/R/msg/text/?${enc}" data-act="mark" data-id="${esc(r.id)}">라인 열기(친구 선택)</a>`;
        else if (M.chan==='kakao') go = `<button type="button" class="b go" data-act="app" data-id="${esc(r.id)}" data-u="kakaotalk://launch">복사하고 카카오톡 열기</button>`;
        else if (M.chan==='wechat') go = `<button type="button" class="b go" data-act="app" data-id="${esc(r.id)}" data-u="weixin://">복사하고 위챗 열기</button>`;
        else go = `<button type="button" class="b go" data-act="app" data-id="${esc(r.id)}" data-u="">복사하기</button>`;
        const sg = stageOf(r), ls = r.last_sent || {};
        const warn = M.tab==='confirm' && sg.i < 2;   // 확정 안내인데 예약금 입금 확인 전
        const done = (M.tab==='resv' && ls.resv) || (M.tab==='confirm' && ls.confirm);
        return `<tr><td><input type="checkbox" data-act="mark" data-id="${esc(r.id)}" ${M.sent.has(r.id)?'checked':''}></td><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td><span class="tct-stg ${warn?'warn':''}">${esc(r.resv_ver==='ovs'?'해외':'국내')} · ${esc(sg.label)}</span>${warn ? '<div class="tct-note" style="color:#b45309;margin:2px 0 0">⚠ 예약금 입금 확인 전이에요</div>' : ''}<div class="tct-note" style="margin:2px 0 0">${done ? `<span class="tct-stg ok">이 안내 이미 보냄 ${esc(String((M.tab==='resv'?ls.resv:ls.confirm)||'').slice(5,10).replace('-','/'))}</span>` : esc(H.sentTxt(r))}</div></td><td>${go} <button type="button" class="b" data-act="copy" data-id="${esc(r.id)}">내용 복사</button></td></tr>`;
      }).join('')}</tbody></table>`;
    }
    const editorHTML = ()=> M.htmls[M.tab] || linesHTML(M.raws[M.tab] != null ? M.raws[M.tab] : M.texts[M.tab]);
    function refreshRec(){ const rc = m.box.querySelector('#tctRec'); if (rc) rc.innerHTML = recHTML(); }
    function setText(t){ M.texts[M.tab] = t; M.raws[M.tab] = t; delete M.htmls[M.tab]; M.text = clean(t); const ed = m.box.querySelector('#tctMsg'); if (ed) ed.innerHTML = linesHTML(t); refreshRec(); }
    const regen = ()=>{ if (isResv()){ const raw = genResv(M.f, M.tab); M.texts[M.tab] = clean(raw); M.raws[M.tab] = raw; delete M.htmls[M.tab]; M.text = clean(raw); const ed = m.box.querySelector('#tctMsg'); if (ed) ed.innerHTML = linesHTML(raw); refreshRec(); } };
    const syncFromEditor = ()=>{ const ed = m.box.querySelector('#tctMsg'); if (!ed) return; M.text = edText(ed); M.texts[M.tab] = M.text; M.raws[M.tab] = null; M.htmls[M.tab] = ed.innerHTML; };
    // 탭을 열 때: 저장된 내용이 있으면 그대로, 없으면 새로 만든다
    function openTab(k){
      M.tab = k; syncDays(M.f);
      if (M.texts[k] == null || (isResv() && M.texts[k] === '')){ if (isResv()){ const raw = genResv(M.f, k); M.texts[k] = clean(raw); M.raws[k] = raw; } else if (k==='passport'){ const raw = genPassport(M.pp); M.texts[k] = clean(raw); M.raws[k] = raw; } else M.texts[k] = ''; }
      M.text = M.texts[k] || '';
    }
    function paint(){
      m.box.querySelectorAll('.tct-sec input[type=text],.tct-sec input[type=number],.tct-sec input[type=date],.tct-sec select').forEach(e=>{ if (e.closest('.tct-pv')) return; const on = e.tagName==='SELECT' ? !!e.value && e.value!=='none' : String(e.value).trim()!==''; e.classList.toggle('tct-f', on); });
    }
    function draw(){ draw0(); paint(); }
    function draw0(){
      const tabs = MSG_TABS;
      let panel = '';
      if (M.tab==='notice'){ const ns = notices(); panel = `<div class="tct-sec"><h4>📢 전체 공지에서 불러오기</h4><select data-notice><option value="">공지를 선택하세요</option>${ns.map(n=>`<option value="${esc(n.id)}" ${M.noticeId===n.id?'selected':''}>${esc(toPlain(n.title).slice(0,60))}</option>`).join('')}</select>${ns.length?'':'<div class="tct-note">등록된 공지가 없어요(관리자 패널 › 전체 공지).</div>'}</div>`; }
      else if (M.tab==='passport') panel = passportFormHTML(M.pp, M.cons);
      else if (isResv()) panel = resvFormHTML(M.f, M.tab);
      else panel = `<div class="tct-sec"><h4>🎉 이벤트·자유 안내</h4><div class="tct-btns" style="justify-content:flex-start;margin:0 0 6px"><button type="button" class="b" data-act="preset" data-p="event">이벤트 안내 양식</button><button type="button" class="b" data-act="preset" data-p="info">일반 안내 양식</button><button type="button" class="b" data-act="name">＋ {고객명} 넣기</button></div></div>`;
      const fmt = [['bold','<b>B</b>','굵게'],['underline','<u>U</u>','밑줄'],['sep'],['fc:#1d4ed8','<span style="color:#1d4ed8">●</span> 파랑','글자색 파랑'],['fc:#c0392b','<span style="color:#c0392b">●</span> 빨강','글자색 빨강'],['fc:#1b2536','<span style="color:#1b2536">●</span> 검정','글자색 검정'],['clear','서식 지우기','선택한 글자의 서식 지우기'],['sep'],['ins:────────','─ 구분선','구분선 넣기'],['ins:✓ ','✓ 포함','포함 줄 머리'],['ins:X ','X 불포함','불포함 줄 머리'],['ins:▶ ','▶','▶ 넣기'],['ins:※ ','※','※ 넣기'],['ins:{고객명}','{고객명}','고객 이름 자리']]
        .map(x=>x[0]==='sep' ? '<span class="sp"></span>' : `<button type="button" data-fmt="${esc(x[0])}" title="${esc(x[2]||x[1])}">${x[1]}</button>`).join('');
      m.box.innerHTML = `<h3>✉️ 메시지 보내기 · 선택 ${recs.length}명<button type="button" class="x" data-act="close">×</button></h3>
        <div class="tct-tabs">${tabs.map(([k,l])=>`<button type="button" class="b ${M.tab===k?'on':''}" data-act="tab" data-t="${k}">${l}</button>`).join('')}</div>${panel}
        <div class="tct-sec"><h4>✍️ 보낼 내용 <span class="tct-note">{고객명}은 고객별 이름으로 바뀌어요 · <span style="color:#1d4ed8;font-weight:800">파랑 굵은 글씨</span>는 위 입력값이 자동으로 들어간 자리 · 아래에서 직접 고쳐도 돼요${isResv()?' (위 항목을 바꾸면 내용이 다시 만들어집니다)':''}</span></h4>
        <div class="tct-tb">${fmt}</div>
        <div id="tctMsg" class="tct-pv" contenteditable="true" spellcheck="false">${editorHTML()}</div>
        <div class="tct-note">※ 문자·카카오톡 등은 글자만 전달돼요(굵게·색은 미리보기와 서식을 지원하는 곳에 붙여넣을 때만 유지).</div></div>
        <div class="tct-sec"><h4>📲 보낼 메신저</h4><div class="tct-chs">${CHANNELS.map(([k,l])=>`<button type="button" class="b ${M.chan===k?'on':''}" data-act="chan" data-c="${k}">${l}</button>`).join('')}</div>
        <div class="tct-note">문자는 휴대폰의 문자 앱이 번호·내용이 채워진 채 열려요. 카카오톡·네이트온·위챗은 내용을 복사한 뒤 앱에서 해당 고객 대화창에 붙여넣어 보내세요. 라인은 친구 선택 화면으로 연결돼요. 한 명씩 확인하며 보내고 '보냄'에 체크해 두세요. <b>'보냄'을 체크하면 예약 진행 상태와 보낸 내용이 고객 정보에 기록돼요.</b></div>
        <div id="tctRec">${recHTML()}</div></div>`;
    }
    // 보냄 표시 → 고객 정보에 기록(예약 안내=‘예약안내 발송’, 예약 확정 안내=‘예약확정·확정안내 발송’ 단계로) — 마지막 발송 내용도 함께 저장
    async function markSent(id){
      if (M.sent.has(id)) return; M.sent.add(id);
      const r = recs.find(x=>x.id===id); if (!r) return;
      const now = new Date().toISOString(), tab = M.tab;
      const entry = {text:M.texts[tab]||M.text, html:M.htmls[tab]||'', raw:M.htmls[tab] ? '' : (M.raws[tab]||''), at:now}; if (isResv()) entry.form = M.f; if (tab==='passport'){ entry.pp = M.pp; entry.cons = Object.assign({}, M.cons); } if (tab==='notice') entry.noticeId = M.noticeId;
      const lm = Object.assign({}, r.last_msgs||{}, {[tab]:entry}), ls = Object.assign({}, r.last_sent||{}, {[tab]:now});
      const patch = {last_msgs:lm, last_sent:ls};
      if (tab==='resv' || tab==='confirm'){
        const ver = M.f.ver==='ovs' ? 'ovs' : 'dom', tmp = Object.assign({}, r, {resv_ver:ver}), want = tab==='resv' ? 'guided' : 'confirmed';
        const cur = H.stageList(tmp).findIndex(x=>x[0]===H.stageKey(tmp)), wi = H.stageList(tmp).findIndex(x=>x[0]===want);
        patch.resv_ver = ver; if (cur < wi) patch.resv_stage = want;
      }
      const { error } = await H.client().from('tgt_chat_sessions').update(patch).eq('id', id);
      if (error){ M.sent.delete(id); alert('발송 기록을 저장하지 못했어요: ' + H.errText(error)); return; }
      const hr = H.S.cust.rows.find(x=>x.id===id); Object.assign(r, patch); if (hr && hr!==r) Object.assign(hr, patch);
      refreshRec(); H.renderAll();
    }
    // 여권 동의 안내 탭 안전장치 — ① 동의 확인 답장은 4개 항목이 모두 동의로 확인된 경우에만, ② 동의 요청 문구는 빈 칸([ … 입력])이 없을 때만 복사·보냄 표시가 된다
    const consAll = ()=> PP_CONS.every(([k])=>M.cons[k]);
    const ppBlock = ()=>{
      if (M.tab!=='passport') return '';
      if (PP_IS_OK(M.text)) return consAll() ? '' : '동의 확인 답장은 ①~④ 4개 항목이 모두 동의로 확인된 경우에만 보낼 수 있어요. "✅ 고객 회신 확인"의 4개 항목을 모두 체크했는지 확인해 주세요.';
      return /\[[^\]]*입력\]/.test(M.text) ? '동의 요청 문구에 비어 있는 칸([ … 입력])이 남아 있어요. 입력란을 모두 채운 뒤 보내 주세요.' : '';
    };
    m.box.addEventListener('mousedown', e=>{ if (e.target.closest('[data-fmt]')) e.preventDefault(); });   // 글자 선택을 유지한 채 서식 버튼 누르기
    m.box.addEventListener('click', async e=>{
      const fb = e.target.closest('[data-fmt]');
      if (fb){
        const ed = m.box.querySelector('#tctMsg'); if (!ed) return; ed.focus(); const [c, arg] = fb.dataset.fmt.split(/:(.*)/s);
        try{ document.execCommand('styleWithCSS', false, true); }catch(_){}
        if (c==='bold') document.execCommand('bold'); else if (c==='underline') document.execCommand('underline');
        else if (c==='fc') document.execCommand('foreColor', false, arg);
        else if (c==='clear'){ document.execCommand('removeFormat'); ed.querySelectorAll('span.v').forEach(sp=>{ sp.replaceWith(...sp.childNodes); }); }
        else if (c==='ins') document.execCommand('insertText', false, arg);
        syncFromEditor(); refreshRec(); return;
      }
      const t = e.target.closest('[data-act]'); if (!t) return; const a = t.dataset.act;
      if (a==='close'){ m.close(); return; }
      if (a==='tab'){ openTab(t.dataset.t); draw(); return; }
      if (a==='chan'){ M.chan = t.dataset.c; draw(); return; }
      if (a==='pprq'){ setText(genPassport(M.pp)); return; }
      if (a==='ppok'){ if (!consAll()){ alert('①~④ 4개 항목이 모두 동의로 확인된 경우에만 동의 확인 답장을 넣을 수 있어요.'); return; } setText(PASSPORT_OK); return; }
      if (a==='pp3to4'){ const P = M.pp; P.ovName = P.tpName; P.ovItems = P.tpItems; P.ovPurpose = P.tpPurpose; P.ovKeep = P.tpKeep; setText(genPassport(P)); draw(); return; }
      if (a==='addrow'){ const rows = M.f.days[+t.dataset.d].rows; rows.push({...newRow(), hide: rows.every(x=>x.hide)}); draw(); regen(); return; }
      if (a==='delrow'){ const rows = M.f.days[+t.dataset.d].rows; if (rows.length>1) rows.splice(+t.dataset.r,1); else rows[0] = newRow(); draw(); regen(); return; }
      if (a==='deltime'){ const ts = M.f.days[+t.dataset.d].rows[+t.dataset.r].times; if (ts.length>1) ts.pop(); else ts[0] = ''; draw(); regen(); return; }
      if (a==='addtime'){ M.f.days[+t.dataset.d].rows[+t.dataset.r].times.push(''); draw(); return; }
      if (a==='name'){ const ta = m.box.querySelector('#tctMsg'); ta.focus(); document.execCommand('insertText', false, '{고객명}'); syncFromEditor(); refreshRec(); return; }
      if (a==='preset'){ setText(t.dataset.p==='event' ? '안녕하세요, {고객명}님.\n더골프트렌드입니다.\n\n🎉 이벤트 안내\n- 이벤트명:\n- 기간:\n- 혜택:\n- 신청 방법:\n\n궁금하신 점은 언제든 문의해 주세요. 감사합니다.\n☎ 010-9405-6842' : '안녕하세요, {고객명}님.\n더골프트렌드입니다.\n\n안내 말씀드립니다.\n\n\n감사합니다.\n☎ 010-9405-6842'); return; }
      if ((a==='copy' || a==='app') && ppBlock()){ alert(ppBlock()); return; }
      if (a==='copy'){ const r = recs.find(x=>x.id===t.dataset.id); const ok = await copy(personal(r), richFor(r)); t.textContent = ok ? '복사됨 ✓' : '복사 실패'; setTimeout(()=>{ t.textContent = '내용 복사'; }, 1500); return; }
      if (a==='app'){ const r = recs.find(x=>x.id===t.dataset.id); const ok = await copy(personal(r), richFor(r)); markSent(r.id); if (t.dataset.u) setTimeout(()=>{ try{ location.href = t.dataset.u; }catch(_){} }, 150); t.textContent = ok ? '복사됨 ✓' : '복사 실패'; return; }
      if (a==='mark' && t.tagName==='A'){ const bk = ppBlock(); if (bk){ e.preventDefault(); alert(bk); return; } markSent(t.dataset.id); }
    });
    m.box.addEventListener('change', e=>{
      const t = e.target;
      if (t.matches('[data-notice]')){ M.noticeId = t.value; const n = notices().find(x=>x.id===t.value); setText(n ? `안녕하세요, {고객명}님.\n더골프트렌드입니다.\n\n📢 ${toPlain(n.title)}\n\n${toPlain(n.body)}\n\n감사합니다.` : ''); return; }
      if (t.dataset.act==='mark'){ if (t.checked){ const bk = ppBlock(); if (bk){ t.checked = false; alert(bk); return; } markSent(t.dataset.id); } else M.sent.delete(t.dataset.id); return; }
      bind(t, true);
    });
    m.box.addEventListener('input', e=>{
      const t = e.target;
      if (t.dataset && t.dataset.pp){ M.pp[t.dataset.pp] = t.value; const raw = genPassport(M.pp); M.texts.passport = clean(raw); M.raws.passport = raw; delete M.htmls.passport; M.text = clean(raw); const ed = m.box.querySelector('#tctMsg'); if (ed) ed.innerHTML = linesHTML(raw); refreshRec(); return; }
      if (t.dataset && t.dataset.cons){ M.cons[t.dataset.cons] = !!t.checked; const ok = m.box.querySelector('[data-act="ppok"]'); if (ok){ ok.disabled = !consAll(); ok.title = consAll() ? '' : '4개 항목이 모두 동의로 확인되어야 보낼 수 있어요'; } if (!consAll() && PP_IS_OK(M.text)) setText(genPassport(M.pp)); return; }
      if (t.dataset && t.dataset.money!==undefined){ const pos = t.selectionStart||0, before = t.value.slice(0,pos).replace(/\D/g,'').length, raw = digits(t.value); t.value = raw ? won(raw) : ''; let c = 0, i = 0; for (; i<t.value.length && c<before; i++) if (/\d/.test(t.value[i])) c++; try{ t.setSelectionRange(i,i); }catch(_){} }
      if (t.id==='tctMsg'){ syncFromEditor(); refreshRec(); return; }
      bind(t, false);
    });
    function bind(t, isChange){
      const f = M.f; let struct = false;
      if (t.dataset.k){ const k = t.dataset.k;
        if (k==='ver' && t.value!==f.ver){   // 버전을 바꾸면 그 버전의 기본값(이미지 양식)으로 — 출발일·인원·금액은 유지
          const o = f; M.f = defForm(t.value); ['teams','people','total','per'].forEach(x=>{ if (o[x]) M.f[x] = o[x]; });
          if (o.start){ M.f.start = o.start; const e = pd(o.start); if (e){ e.setDate(e.getDate() + (t.value==='ovs' ? 3 : 1)); M.f.end = iso(e); } }
          syncDays(M.f); draw(); regen(); return; }
        f[k] = t.type==='checkbox' ? t.checked : (t.dataset.money!==undefined ? digits(t.value) : t.value);
        const pp = Number(f.people)||0, set = (kk,v)=>{ f[kk] = v; const e = m.box.querySelector(`[data-k=${kk}]`); if (e && e!==t) e.value = v ? won(v) : ''; };
        if (k==='per' && pp) set('total', f.per ? String(Math.round(Number(f.per)*pp)) : '');   // 1인당 금액 ↔ 총금액 서로 계산
        else if ((k==='total' || k==='people') && pp){ if (k==='people' && f.per) set('total', String(Math.round(Number(f.per)*pp))); else if (f.total) set('per', String(Math.round(Number(f.total)/pp))); } if (['start','end','ver','extra','people','total','deposit','per','balance'].includes(k) && isChange) struct = true; if (k==='start' && f.end && pd(f.end) < pd(f.start)) f.end = f.start; if (k==='start' && !f.end) f.end = f.start; if (['start','end'].includes(k)) syncDays(f); }
      else if (t.dataset.f==='hideday'){ f.days[+t.dataset.d].rows.forEach(x=>{ x.hide = t.checked; }); }
      else if (t.dataset.d!==undefined){ const row = f.days[+t.dataset.d].rows[+t.dataset.r]; if (t.dataset.t!==undefined) row.times[+t.dataset.t] = t.value; else row.course = t.value; }
      else if (t.dataset.i){ const o = f.items[t.dataset.i];
        if (t.dataset.pick!==undefined){ o.opts = o.opts||{}; const x = o.opts[t.dataset.pick] = o.opts[t.dataset.pick] || {on:false, st:'in'}; x.on = t.checked; }
        else if (t.dataset.mst!==undefined){ o.opts = o.opts||{}; const x = o.opts[t.dataset.mst] = o.opts[t.dataset.mst] || {on:false, st:'in'}; x.st = t.value; if (isChange) struct = true; }
        else { o[t.dataset.f] = t.value; if (t.dataset.f==='st' && isChange) struct = true; } }
      else return;
      if (struct){ draw(); } regen(); paint();
    }
    openTab('resv'); draw();
  }
  // ── 마지막 발송 기록 보기 ──────────────────────────────
  async function showLog(id){
    const r = H.S.cust.rows.find(x=>x.id===id); if (!r) return;
    const { data, error } = await H.client().from('tgt_chat_sessions').select('last_msgs').eq('id', id).maybeSingle();
    if (error){ alert('발송 기록을 불러오지 못했어요: ' + H.errText(error)); return; }
    const lm = (data && data.last_msgs) || {}, keys = ['resv','passport','confirm','free','notice'].filter(k=>lm[k]);
    const m = modal(`<h3>📨 마지막 발송 기록 · ${esc(H.S.cust.unmask ? r.name : H.maskName(r.name))}<button type="button" class="x" data-x>×</button></h3>
      ${keys.length ? keys.map(k=>`<div class="tct-sec"><h4>${esc(KIND_LABEL[k])} <span class="tct-note">${esc(new Date(lm[k].at).toLocaleString('ko-KR'))}</span></h4><div class="tct-pv" style="min-height:0;max-height:40vh">${esc(String(lm[k].text||'').split('{고객명}').join(H.S.cust.unmask ? r.name : H.maskName(r.name))).split('\n').map(l=>l?`<div>${l}</div>`:'<div><br></div>').join('')}</div></div>`).join('') : '<div class="tct-note">아직 보낸 메시지 기록이 없어요. (메시지 보내기에서 \'보냄\'을 체크하면 기록돼요)</div>'}
      <div class="tct-btns"><button type="button" class="b" data-x>닫기</button></div>`);
    m.box.querySelectorAll('[data-x]').forEach(b=>b.onclick = m.close);
  }
  // ── 개인정보 보관 기간 점검 ──────────────────────────────────
  // 기준표는 docs/privacy-retention.md. 마지막 상담·연락일(연락 기록이 없으면 등록·가져온 날)로부터 정해진 기간이 지나면 파기 대상이다.
  // 자동으로 지우지 않는다 — 만료된 고객 목록을 보여 주고, 관리자가 확인한 뒤 직접 선택해서 삭제한다(삭제는 되돌릴 수 없다).
  // 구분별 보관 연수(정책값). 바꾸려면 여기와 docs/privacy-retention.md, 개인정보처리방침을 함께 고친다.
  const RETENTION_YEARS = {booked:5, consult:3, imported:5};
  const RET_LABEL = {booked:'예약 진행 고객', consult:'상담 고객', imported:'가져온 고객(연락 이력 없음)'};
  const SOON_DAYS = 60;
  const tms = v => { const t = v ? new Date(v).getTime() : NaN; return isNaN(t) ? 0 : t; };
  function lastContact(r){
    const ls = r.last_sent || {};
    return Math.max(tms(r.created_at), tms(r.last_message_at), tms(r.first_response_at), tms(r.closed_at), ...Object.values(ls).map(tms));
  }
  function retClass(r, lc){
    const stage = r.resv_stage && r.resv_stage !== 'intake';
    if (stage) return 'booked';
    if (/#import/.test(r.page||'') && lc - tms(r.created_at) < 60000) return 'imported';   // 가져온 뒤 연락한 적이 없을 때만
    return 'consult';
  }
  function addYears(ms, y){ const d = new Date(ms); d.setFullYear(d.getFullYear() + y); return d.getTime(); }
  const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  async function showRetention(){
    const { data, error } = await H.client().from('tgt_chat_sessions').select('id,name,page,created_at,last_message_at,first_response_at,closed_at,resv_stage,last_sent').limit(5000);
    if (error){ alert('고객 목록을 불러오지 못했어요: ' + H.errText(error)); return; }
    const now = Date.now(), soonMs = now + SOON_DAYS*86400000;
    const items = (data||[]).map(r=>{ const lc = lastContact(r), cl = retClass(r, lc), exp = addYears(lc, RETENTION_YEARS[cl]); return {r, lc, cl, exp}; });
    const expired = items.filter(x=>x.exp <= now).sort((a,b)=>a.exp-b.exp);
    const soon = items.filter(x=>x.exp > now && x.exp <= soonMs);
    const first = items.filter(x=>x.exp > now).sort((a,b)=>a.exp-b.exp)[0];
    const nm = r => esc(H.S.cust.unmask ? r.name : H.maskName(r.name));
    const m = modal(`<h3>🗂 개인정보 보관 기간 점검<button type="button" class="x" data-x>×</button></h3>
      <div class="tct-sec"><h4>보관 기준</h4>
        <div style="font-size:.84rem;line-height:1.7">마지막 상담·연락일(연락 기록이 없으면 등록·가져온 날)로부터<br>
        ${Object.keys(RET_LABEL).map(k=>`· ${esc(RET_LABEL[k])}: <b>${RETENTION_YEARS[k]}년</b>`).join('<br>')}<br>
        <span class="tct-note">상담·예약으로 실제 연락하면 그날부터 다시 셉니다. 자동으로 지우지 않고, 아래 목록을 확인한 뒤 직접 삭제합니다.</span></div></div>
      <div class="tct-sec"><h4>현황</h4><div style="font-size:.86rem;line-height:1.8">전체 <b>${items.length}</b>명 · 보관 기간이 지난 고객 <b style="color:${expired.length?'#c0392b':'inherit'}">${expired.length}</b>명 · ${SOON_DAYS}일 안에 만료되는 고객 <b>${soon.length}</b>명${first ? `<br>다음 만료일: <b>${ymd(first.exp)}</b> (${esc(RET_LABEL[first.cl])})` : ''}${items.length>=5000?'<br><span class="tct-note">5,000명까지만 조회했어요.</span>':''}</div></div>
      <div class="tct-sec" id="retList"></div>
      <div class="tct-btns"><button type="button" class="b" data-x>닫기</button></div>`);
    m.box.querySelectorAll('[data-x]').forEach(b=>b.onclick = m.close);
    const list = m.box.querySelector('#retList');
    const sel = new Set(), SHOW = 200;
    function draw(confirming){
      if (!expired.length){ list.innerHTML = `<h4>삭제 대상</h4><div style="font-size:.86rem">보관 기간이 지난 고객이 없습니다.</div>`; return; }
      const rows = expired.slice(0, SHOW);
      list.innerHTML = `<h4>삭제 대상 (보관 기간 경과 ${expired.length}명${expired.length>SHOW?` · 오래된 ${SHOW}명 표시`:''})</h4>
        <div style="max-height:46vh;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:.82rem">
        <thead><tr style="text-align:left"><th style="padding:4px"><input type="checkbox" id="retAll" ${rows.every(x=>sel.has(x.r.id))?'checked':''}></th><th>이름</th><th>구분</th><th>기준일</th><th>만료일</th></tr></thead><tbody>
        ${rows.map(x=>`<tr style="border-top:1px solid #e3e8f0"><td style="padding:4px"><input type="checkbox" data-rid="${esc(x.r.id)}" ${sel.has(x.r.id)?'checked':''}></td><td>${nm(x.r)}</td><td>${esc(RET_LABEL[x.cl])}</td><td>${ymd(x.lc)}</td><td>${ymd(x.exp)}</td></tr>`).join('')}</tbody></table></div>
        <div class="tct-btns">${confirming
          ? `<span style="align-self:center;font-size:.84rem;color:#c0392b;font-weight:800">선택한 ${sel.size}명의 정보와 상담 대화를 완전히 삭제합니다. 되돌릴 수 없어요.</span><button type="button" class="b" id="retNo">취소</button><button type="button" class="b danger" id="retYes">삭제하기</button>`
          : `<button type="button" class="b danger" id="retDel" ${sel.size?'':'disabled'}>선택한 ${sel.size}명 삭제</button>`}</div>
        <div id="retMsg" class="tct-note" style="margin-top:6px"></div>`;
      list.querySelector('#retAll').onchange = e=>{ rows.forEach(x=>{ if (e.target.checked) sel.add(x.r.id); else sel.delete(x.r.id); }); draw(false); };
      list.querySelectorAll('[data-rid]').forEach(c=>c.onchange = ()=>{ if (c.checked) sel.add(c.dataset.rid); else sel.delete(c.dataset.rid); draw(false); });
      const del = list.querySelector('#retDel'); if (del) del.onclick = ()=>draw(true);
      const no = list.querySelector('#retNo'); if (no) no.onclick = ()=>draw(false);
      const yes = list.querySelector('#retYes'); if (yes) yes.onclick = async ()=>{
        yes.disabled = true; const msg = list.querySelector('#retMsg'); msg.textContent = '삭제하는 중...';
        const ids = [...sel]; let done = 0;
        try{
          for (let i=0; i<ids.length; i+=100){
            const part = ids.slice(i, i+100);
            const { error } = await H.client().from('tgt_chat_sessions').delete().in('id', part);
            if (error) throw error;
            done += part.length;
          }
        }catch(e){ msg.textContent = `${done}명 삭제 후 멈췄어요: ${H.errText(e)}`; yes.disabled = false; }
        if (done){
          try{ const { data:ss } = await H.client().auth.getSession(); await H.client().from('tgt_admin_access_logs').insert({user_id:(ss && ss.session && ss.session.user.id) || null, action:'retention_delete', target:'tgt_chat_sessions', detail:{count:done}}); }catch(e){}
          H.S.cust.rows = H.S.cust.rows.filter(x=>!ids.slice(0,done).includes(x.id)); ids.slice(0,done).forEach(id=>H.S.cust.sel.delete(id)); H.renderAll();
          for (const id of ids.slice(0,done)){ const k = expired.findIndex(x=>x.r.id===id); if (k>=0) expired.splice(k,1); sel.delete(id); }
          draw(false); const m2 = list.querySelector('#retMsg'); if (m2) m2.textContent = `${done}명을 삭제했어요.`;
        }
      };
    }
    draw(false);
  }
  function run(act, id, helpers){ H = helpers; ({cedit:editCust, cdel:delCust, cimport:importCust, cmsg:openMsg, cadd:addCust, cmlog:showLog, cret:showRetention})[act](id); }
  window.TGT_CUST_TOOLS = {run};
})();
