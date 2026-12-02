/* ─────────────────────────────────────────────────────────────
   폰·PC 진도 연동 (Supabase)
   - 로그인 안 하면: 이 기기(localStorage)에만 저장
   - 로그인하면: 풀 때마다 1.5초 뒤 서버에 저장, 화면으로 돌아올 때 최신 기록을 받아옴
   - 두 기기 중 더 나중에 바꾼 쪽(S.t)이 이김.
     단, 이 기기에서 이 계정으로 처음 로그인할 때는 양쪽 기록을 합침.
   ───────────────────────────────────────────────────────────── */
(function () {
  const CFG = window.APP_CONFIG || {};
  const TABLE = 'study_state';
  const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  const $ = (id) => document.getElementById(id);

  let sb = null, user = null, timer = null, lastSync = 0, lastPull = 0, status = 'off', errMsg = '';
  let recovering = false;   // 재설정 메일 링크로 들어와 새 비밀번호를 정하는 중

  const enabled = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  const flagKey = (uid) => 'taxstudy-synced-' + uid;
  const hhmm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

  /* ---------- 상태 표시 ---------- */
  function paint() {
    const b = $('acct');
    if (!b) return;
    if (!enabled) { b.hidden = true; return; }
    b.hidden = false;
    b.dataset.s = user ? status : 'off';
    b.textContent = !user ? '로그인 · 기기 연동'
      : status === 'err' ? '동기화 오류'
      : status === 'ok' ? '연동됨 ' + hhmm(lastSync)
      : '저장 중…';
    const st = $('acctStatus');
    if (st) {
      st.textContent = !user ? ''
        : status === 'err' ? '오류: ' + errMsg
        : lastSync ? '마지막 동기화 ' + hhmm(lastSync) : '동기화 준비 중';
    }
    const inForm = $('acctForm'), inInfo = $('acctInfo'), inReset = $('acctReset');
    if (inForm) inForm.hidden = !!user || recovering;
    if (inInfo) inInfo.hidden = !user || recovering;
    if (inReset) inReset.hidden = !recovering;
    const em = $('acctEmail');
    if (em) em.textContent = user ? user.email : '';
  }
  function setStatus(s, msg) { status = s; errMsg = msg || ''; paint(); }

  /* ---------- 합치기 (첫 로그인용) ---------- */
  function merge(remote, local) {
    const m = Object.assign({}, remote, local);
    m.r = Object.assign({}, remote.r, local.r);
    m.read = Object.assign({}, remote.read, local.read);
    m.unlock = remote.unlock || local.unlock;
    const rg = remote.gs, lg = local.gs;
    if (rg || lg) m.gs = ((rg && rg.n) || 0) >= ((lg && lg.n) || 0) ? (rg || lg) : lg;
    else delete m.gs;
    const seen = new Set();
    m.gw = [...(remote.gw || []), ...(local.gw || [])].filter((x) => {
      if (!x) return false;
      const k = JSON.stringify(x.d);
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).slice(-300);
    m.t = Date.now();
    return m;
  }
  const isEmpty = (s) => !s || (!Object.keys(s.r || {}).length && !Object.keys(s.read || {}).length && !(s.gs && s.gs.n));

  /* ---------- 서버와 주고받기 ---------- */
  async function push() {
    if (!user) return;
    clearTimeout(timer); timer = null;
    setStatus('sync');
    const { error } = await sb.from(TABLE).upsert({
      user_id: user.id, data: StudyApp.state, updated_at: new Date().toISOString()
    });
    if (error) return setStatus('err', error.message);
    lastSync = Date.now();
    setStatus('ok');
  }

  async function pull(first) {
    if (!user) return;
    lastPull = Date.now();
    const { data, error } = await sb.from(TABLE).select('data').eq('user_id', user.id).maybeSingle();
    if (error) return setStatus('err', error.message);
    const remote = data && data.data;
    const local = StudyApp.state;

    let synced = false;
    try { synced = localStorage.getItem(flagKey(user.id)) === '1'; } catch (e) {}

    if (!remote || isEmpty(remote)) {
      await push();
    } else if (!synced && !isEmpty(local)) {
      StudyApp.replace(merge(remote, local));       // 이 기기 첫 연동: 합치기
      await push();
    } else if ((remote.t || 0) > (local.t || 0)) {
      if (!first && StudyApp.busy()) return;        // 입력 중이면 다음 기회에
      StudyApp.replace(remote);                     // 다른 기기가 더 최신
      lastSync = Date.now(); setStatus('ok');
    } else if ((local.t || 0) > (remote.t || 0)) {
      await push();                                 // 이 기기가 더 최신
    } else {
      lastSync = Date.now(); setStatus('ok');
    }
    try { localStorage.setItem(flagKey(user.id), '1'); } catch (e) {}
  }

  /* ---------- 앱에서 호출 ---------- */
  window.StudySync = {
    changed() {
      if (!user) return;
      setStatus('pending');
      clearTimeout(timer);
      timer = setTimeout(push, 1500);
    }
  };

  /* ---------- 로그인 창 ---------- */
  function bindDialog() {
    const dlg = $('acctDlg'), msg = $('acctMsg');
    const say = (t, bad) => { msg.textContent = t; msg.className = 'acct-msg' + (bad ? ' bad' : ''); };
    $('acct').addEventListener('click', () => { say(''); paint(); dlg.showModal(); });
    $('acctClose').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

    const creds = () => ({ email: $('acctId').value.trim(), password: $('acctPw').value });
    $('acctForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const c = creds();
      if (!c.email || !c.password) return say('이메일과 비밀번호를 입력해 주세요.', true);
      const signup = e.submitter && e.submitter.value === 'signup';
      if (signup && c.password.length < 6) return say('비밀번호는 6자 이상이어야 해요.', true);
      say(signup ? '가입하는 중…' : '로그인하는 중…');
      const r = signup ? await sb.auth.signUp(c) : await sb.auth.signInWithPassword(c);
      if (r.error) {
        const m = r.error.message || '';
        return say(/Invalid login/i.test(m) ? '이메일 또는 비밀번호가 맞지 않아요.'
          : /not confirmed/i.test(m) ? '메일함의 인증 링크를 먼저 눌러 주세요.'
          : /already registered/i.test(m) ? '이미 가입된 이메일이에요. 로그인을 눌러 주세요.'
          : m, true);
      }
      if (signup && !r.data.session) return say('인증 메일을 보냈어요. 메일의 링크를 누른 뒤 여기서 로그인하세요.');
      $('acctPw').value = '';
      say('');
      dlg.close();
    });

    // 비밀번호 재설정 메일 보내기
    $('acctForgot').addEventListener('click', async () => {
      const email = $('acctId').value.trim();
      if (!email) { $('acctId').focus(); return say('위 칸에 가입한 이메일을 적고 다시 눌러 주세요.', true); }
      say('메일 보내는 중…');
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) {
        return say(/rate limit|seconds/i.test(error.message || '')
          ? '메일을 너무 자주 요청했어요. 잠시 뒤 다시 시도해 주세요.' : error.message, true);
      }
      say('재설정 메일을 보냈어요. 메일의 링크를 누르면 이 사이트에서 새 비밀번호를 정할 수 있어요. (스팸함도 확인)');
    });

    // 메일 링크로 들어온 뒤 새 비밀번호 저장
    $('acctReset').addEventListener('submit', async (e) => {
      e.preventDefault();
      const p1 = $('acctNew1').value, p2 = $('acctNew2').value;
      if (p1.length < 6) return say('비밀번호는 6자 이상이어야 해요.', true);
      if (p1 !== p2) return say('두 칸의 비밀번호가 달라요.', true);
      say('저장하는 중…');
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) {
        return say(/different from the old/i.test(error.message || '')
          ? '예전과 다른 비밀번호를 정해 주세요.' : error.message, true);
      }
      $('acctNew1').value = $('acctNew2').value = '';
      recovering = false;
      paint();
      say('새 비밀번호로 바꿨어요. 다른 기기에서도 이 비밀번호로 로그인하세요.');
    });

    $('acctNow').addEventListener('click', async () => { await pull(false); });
    $('acctOut').addEventListener('click', async () => {
      if (timer) await push();
      await sb.auth.signOut();
      dlg.close();
    });
  }

  /* ---------- 시작 ---------- */
  function loadScript(src) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => no(new Error('스크립트를 불러오지 못했어요'));
      document.head.appendChild(s);
    });
  }

  async function init() {
    paint();
    if (!enabled) return;
    bindDialog();
    try { await loadScript(SDK); } catch (e) { return setStatus('err', '네트워크 연결을 확인해 주세요.'); }
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'taxstudy-auth', detectSessionInUrl: false }
    });

    // 메일 링크(재설정·가입 인증)로 들어온 경우: index.html이 보관해 둔 주소 조각 처리
    if (window.__authHash) {
      const h = new URLSearchParams(window.__authHash);
      window.__authHash = '';
      const dlg = $('acctDlg'), msg = $('acctMsg');
      if (h.get('error')) {
        msg.className = 'acct-msg bad';
        msg.textContent = /expired|invalid/i.test(h.get('error_code') + ' ' + h.get('error_description'))
          ? '메일 링크가 만료됐거나 이미 사용됐어요. "비밀번호를 잊었어요"를 다시 눌러 새 메일을 받아 주세요.'
          : '메일 링크로 로그인하지 못했어요: ' + (h.get('error_description') || h.get('error'));
        dlg.showModal();
      } else if (h.get('access_token') && h.get('refresh_token')) {
        const { error } = await sb.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') });
        if (error) {
          msg.className = 'acct-msg bad';
          msg.textContent = '메일 링크가 만료됐어요. "비밀번호를 잊었어요"를 다시 눌러 주세요.';
          dlg.showModal();
        } else if (h.get('type') === 'recovery') {
          recovering = true;
          msg.textContent = '';
          dlg.showModal();
        }
      }
    }

    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    paint();
    if (user) await pull(true);

    sb.auth.onAuthStateChange((_ev, session) => {
      const nu = session ? session.user : null;
      if ((nu && nu.id) === (user && user.id)) return;
      user = nu; lastSync = 0;
      setStatus(user ? 'sync' : 'off');
      if (user) pull(true);
    });

    // 다른 앱/탭에 갔다 돌아오면 최신 기록 받기, 떠날 때 남은 저장 처리
    document.addEventListener('visibilitychange', () => {
      if (!user) return;
      if (document.hidden) { if (timer) push(); }
      else pull(false);
    });
    window.addEventListener('focus', () => { if (user && Date.now() - lastPull > 5000) pull(false); });
    // 열어둔 채로 있으면 1분마다 확인
    setInterval(() => { if (user && !document.hidden && !timer) pull(false); }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
