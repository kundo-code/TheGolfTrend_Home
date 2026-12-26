// 운영 화면의 시작점. 홈페이지와 같은 주소에 두고, 홈페이지 관리자 로그인(2단계 인증)을 그대로 쓴다. 여기에는 비밀번호 입력칸이 없다.
import { url, key } from './config.js?v=e4962c7473';
const main = document.querySelector('main'), wait = ms => new Promise(r => setTimeout(r, ms));
function gate(title, text) {
  document.body.classList.add('gated');
  main.innerHTML = `<section class="card gate"><h1>${title}</h1><p>${text}</p><div class="acts"><a class="go" href="/">홈페이지로 가기</a><button type="button" id="again">다시 확인</button></div></section>`;
  document.querySelector('#again').onclick = () => location.reload();
}
async function start() {
  for (let i = 0; i < 50 && !window.supabase; i++) await wait(100);
  if (!window.supabase) return gate('연결하지 못했습니다', '인터넷 연결을 확인한 뒤 다시 확인을 눌러 주세요.');
  const client = window.supabase.createClient(url, key), { data } = await client.auth.getSession();
  if (!data?.session) return gate('관리자 로그인이 필요합니다', '홈페이지의 관리자 페이지에서 로그인한 뒤 이 화면을 다시 열어 주세요.');
  const { data: level, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || level.currentLevel !== 'aal2') return gate('2단계 인증이 필요합니다', '홈페이지의 관리자 페이지에서 인증 앱의 코드까지 입력한 뒤 다시 열어 주세요.');
  const { data: ok, error: e2 } = await client.rpc('tgt_is_admin');
  if (e2 || !ok) return gate('열 수 없는 계정입니다', '관리자로 등록된 계정으로 로그인해 주세요.');
  client.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') location.reload(); });
  globalThis.TGT_LIVE = { client, putImage: async d => {
    const b = await (await fetch(d)).blob(), name = `ops/${crypto.randomUUID()}.jpg`, box = client.storage.from('TGT_product-media'), { error: e } = await box.upload(name, b, { contentType: 'image/jpeg' }); if (e) throw new Error(e.message);
    return box.getPublicUrl(name).data.publicUrl; } };
  try { await client.rpc('tgt_app', { p_action: 'homeSync', p: {} }); } catch { /* 홈페이지를 못 읽어도 화면은 연다. 안내 줄에 이유가 나온다 */ }
  await import('./app.js?v=e4962c7473');
}
start().catch(e => gate('화면을 열지 못했습니다', String(e?.message || e).replace(/[<>&]/g, '')));
