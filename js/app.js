/* 세법총론 기말 스터디 – 앱 로직 (의존성 없음, Supabase는 선택) */
(function () {
  'use strict';
  const S = window.STUDY;
  const CFG = window.APP_CONFIG || {};
  const app = document.getElementById('app');

  /* ───────────── 유틸 ───────────── */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null || isNaN(n) ? '-' : Math.round(n).toLocaleString('ko-KR'));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const chById = Object.fromEntries(S.chapters.map((c) => [c.id, c]));
  const NUM = ['①', '②', '③', '④', '⑤'];
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } };
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
  }
  function timeAgo(ts) {
    if (!ts) return '-';
    const d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60) return '방금'; if (d < 3600) return Math.floor(d / 60) + '분 전';
    if (d < 86400) return Math.floor(d / 3600) + '시간 전'; return Math.floor(d / 86400) + '일 전';
  }

  /* 한국어 금액 파싱: "2억4천만원", "1,380만", "200000000", "4.6%" */
  function parseSmall(p) {
    if (p === '') return 1;
    let total = 0, rest = p;
    const units = { 천: 1000, 백: 100, 십: 10 };
    while (rest) {
      if (/^\d+(\.\d+)?$/.test(rest)) { total += parseFloat(rest); break; }
      const m = rest.match(/^(\d+(?:\.\d+)?)?([천백십])/);
      if (!m) return null;
      total += (m[1] ? parseFloat(m[1]) : 1) * units[m[2]];
      rest = rest.slice(m[0].length);
    }
    return total;
  }
  function parseAmount(raw) {
    const s = String(raw == null ? '' : raw).replace(/[\s,원%]/g, '');
    if (!s) return null;
    if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
    if (!/^[\d.조억만천백십]+$/.test(s)) return null;
    let total = 0, rest = s;
    for (const [u, v] of [['조', 1e12], ['억', 1e8], ['만', 1e4]]) {
      const i = rest.indexOf(u);
      if (i >= 0) { const n = parseSmall(rest.slice(0, i)); if (n == null) return null; total += n * v; rest = rest.slice(i + 1); }
    }
    if (rest) { const n = parseSmall(rest); if (n == null) return null; total += n; }
    return total;
  }
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, '').replace(/[,，·'"“”‘’()]/g, '').replace(/％/g, '%').replace(/원$/, '').replace(/\.$/, '');
  function checkShort(input, answers) {
    const n = norm(input); if (!n) return false;
    const vi = parseAmount(input);
    return answers.some((a) => {
      if (norm(a) === n) return true;
      const va = parseAmount(a);
      return va != null && vi != null && Math.abs(va - vi) < 1e-6;
    });
  }

  /* 문항 사전 */
  const ITEMS = {};
  S.quiz.forEach((q) => { ITEMS[q.id] = q; });
  S.calc.forEach((c) => { ITEMS[c.id] = Object.assign({ type: 'calc', q: c.title + ' – ' + c.ask }, c); });
  const itemsOfCh = (ch) => Object.values(ITEMS).filter((i) => i.ch === ch);

  /* ───────────── 상태 · 저장소 ───────────── */
  const state = { sb: null, remote: false, user: null, profile: null, route: 'home', param: null };
  const data = { attempts: [], cards: {}, notes: {} };
  const ns = () => 'sl:' + (state.user ? state.user.id : 'guest') + ':';
  function loadLocal() {
    data.attempts = lsGet(ns() + 'attempts', []);
    data.cards = lsGet(ns() + 'cards', {});
    data.notes = lsGet(ns() + 'notes', {});
  }
  function saveLocal() {
    lsSet(ns() + 'attempts', data.attempts);
    lsSet(ns() + 'cards', data.cards);
    lsSet(ns() + 'notes', data.notes);
  }
  function latestMap() {
    const m = {};
    data.attempts.forEach((a) => { if (!m[a.qid] || m[a.qid].ts <= a.ts) m[a.qid] = a; });
    return m;
  }
  function wrongIds() {
    const m = latestMap();
    return Object.keys(m).filter((k) => !m[k].correct && ITEMS[k]);
  }
  async function pushRemote(rows) {
    if (!state.remote || !state.user) return false;
    const { error } = await state.sb.from('attempts').insert(rows.map((a) => ({
      qid: a.qid, chapter: a.ch, kind: a.kind, correct: a.correct, answer: String(a.answer == null ? '' : a.answer).slice(0, 300), created_at: new Date(a.ts).toISOString()
    })));
    return !error;
  }
  async function flushPending() {
    if (!state.remote || !state.user) return;
    const key = ns() + 'pending';
    const pend = lsGet(key, []);
    if (!pend.length) return;
    if (await pushRemote(pend)) lsSet(key, []);
  }
  async function recordAttempt(item, kind, correct, answer) {
    const a = { qid: item.id, ch: item.ch, kind, correct, answer, ts: Date.now() };
    data.attempts.push(a); saveLocal();
    if (state.remote && state.user) {
      const ok = await pushRemote([a]);
      if (!ok) { const key = ns() + 'pending'; lsSet(key, lsGet(key, []).concat([a])); }
    }
  }
  async function pullRemote() {
    if (!state.remote || !state.user) return;
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await state.sb.from('attempts').select('qid,chapter,kind,correct,answer,created_at')
        .eq('user_id', state.user.id).order('created_at', { ascending: true }).range(from, from + 999);
      if (error) return;
      rows.push(...page);
      if (page.length < 1000) break;
    }
    const pend = lsGet(ns() + 'pending', []);
    data.attempts = rows.map((r) => ({ qid: r.qid, ch: r.chapter, kind: r.kind, correct: r.correct, answer: r.answer, ts: new Date(r.created_at).getTime() })).concat(pend);
    saveLocal();
  }

  /* ───────────── Supabase ───────────── */
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  async function initRemote() {
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) return;
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js');
      state.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
      state.remote = true;
      const { data: s } = await state.sb.auth.getSession();
      if (s && s.session) await onSignedIn(s.session.user);
      state.sb.auth.onAuthStateChange((ev, session) => {
        if (ev === 'SIGNED_IN' && session && (!state.user || state.user.id !== session.user.id)) onSignedIn(session.user).then(render);
        if (ev === 'SIGNED_OUT') { state.user = null; state.profile = null; loadLocal(); render(); }
      });
    } catch (e) {
      state.remote = false;
      console.warn('Supabase 연결 실패 – 로컬 모드로 동작합니다.', e);
    }
  }
  async function onSignedIn(user) {
    const guestAttempts = lsGet('sl:guest:attempts', []);
    state.user = user;
    let { data: prof } = await state.sb.from('profiles').select('id,name,student_no,role').eq('id', user.id).maybeSingle();
    if (!prof) {
      const meta = user.user_metadata || {};
      const ins = { id: user.id, name: meta.name || user.email, student_no: meta.student_no || '' };
      await state.sb.from('profiles').insert(ins);
      prof = Object.assign({ role: 'student' }, ins);
    }
    state.profile = prof;
    loadLocal();
    await flushPending();
    await pullRemote();
    const migratedKey = 'sl:guest:migrated:' + user.id;
    if (guestAttempts.length && !lsGet(migratedKey, false)) {
      if (confirm(`로그인 전에 이 기기에서 푼 기록 ${guestAttempts.length}개가 있습니다. 내 계정에 올릴까요?`)) {
        if (await pushRemote(guestAttempts)) { await pullRemote(); toast('기록을 계정에 올렸습니다'); }
      }
      lsSet(migratedKey, true);
    }
  }
  const isTeacher = () => !!(state.profile && state.profile.role === 'teacher');

  /* ───────────── 내비게이션 ───────────── */
  const ICON = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    notes: '<path d="M4 4h12l4 4v12H4z"/><path d="M8 12h8M8 16h8M8 8h4"/>',
    cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4"/>',
    wrong: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    teacher: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
  };
  const NAV = [['home', '홈'], ['notes', '요약노트'], ['cards', '암기카드'], ['quiz', '퀴즈'], ['calc', '계산연습'], ['wrong', '오답노트']];
  function renderNav() {
    const items = NAV.concat(isTeacher() ? [['teacher', '선생님']] : []);
    document.getElementById('tabs').innerHTML = items.map(([k, l]) => `<a href="#/${k}" class="${state.route === k ? 'on' : ''}">${l}</a>`).join('');
    document.getElementById('bottomNav').innerHTML = NAV.map(([k, l]) =>
      `<a href="#/${k}" class="${state.route === k ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${l.replace('노트', '').replace('카드', '').replace('연습', '')}</a>`).join('');
    const ub = document.getElementById('userBtn');
    if (!state.remote) { ub.textContent = '로컬 모드'; ub.title = '로그인 기능이 설정되지 않았습니다'; }
    else ub.textContent = state.profile ? (state.profile.name + (isTeacher() ? ' (선생님)' : '')) : '로그인';
  }
  function parseRoute() {
    const h = location.hash.replace(/^#\/?/, '');
    const [r, p] = h.split('/');
    state.route = NAV.some(([k]) => k === r) || r === 'teacher' ? r : 'home';
    state.param = p ? decodeURIComponent(p) : null;
  }
  let teardown = null;
  function render() {
    if (teardown) { teardown(); teardown = null; }
    parseRoute(); renderNav();
    const v = { home: viewHome, notes: viewNotes, cards: viewCards, quiz: viewQuiz, calc: viewCalc, wrong: viewWrong, teacher: viewTeacher }[state.route];
    v();
    window.scrollTo(0, 0);
  }

  /* ───────────── 홈 ───────────── */
  function chStats(ch) {
    const items = itemsOfCh(ch);
    const m = latestMap();
    const done = items.filter((i) => m[i.id]);
    const right = done.filter((i) => m[i.id].correct);
    const cards = S.cards.filter((c) => c.ch === ch);
    const known = cards.filter((c) => data.cards[c.id] === 'known');
    return { total: items.length, done: done.length, right: right.length, cards: cards.length, known: known.length, note: !!data.notes[ch] };
  }
  function viewHome() {
    const m = latestMap();
    const ids = Object.keys(m).filter((k) => ITEMS[k]);
    const right = ids.filter((k) => m[k].correct).length;
    const known = Object.values(data.cards).filter((v) => v === 'known').length;
    const banner = !state.remote
      ? '<div class="banner">🔒 로컬 모드 – 기록은 이 브라우저에만 저장됩니다. (점수 공유를 쓰려면 README의 Supabase 설정을 하세요)</div>'
      : !state.user ? '<div class="banner">로그인하면 점수가 저장되고 선생님이 확인할 수 있습니다. <a href="#" id="loginLink">로그인 / 회원가입</a></div>' : '';
    app.innerHTML = `
    <div class="stack">
      ${banner}
      <div class="card hero">
        <h2>${esc(CFG.COURSE_NAME || '세법총론 기말고사')} 시험 범위</h2>
        <div class="muted small">시험 형식: 오지선다 · 단답형 / 계산기 사용 가능 / 클로즈북</div>
        <ul class="scope-list">
          ${S.chapters.map((c) => `<li><span class="tag accent">${esc(c.law === '국세기본법' ? '국기법' : '상증법')}</span><span>${esc(c.title)}</span><span class="muted small">${esc(c.pages)}</span></li>`).join('')}
        </ul>
      </div>
      <div class="grid grid-3">
        <div class="card"><div class="stat-num">${ids.length}<span class="muted small"> / ${Object.keys(ITEMS).length}</span></div><div class="stat-label">푼 문제 (퀴즈+계산)</div></div>
        <div class="card"><div class="stat-num">${pct(right, ids.length)}%</div><div class="stat-label">현재 정답률 (최근 답 기준)</div></div>
        <div class="card"><div class="stat-num">${known}<span class="muted small"> / ${S.cards.length}</span></div><div class="stat-label">외운 암기카드</div></div>
      </div>
      <div class="card">
        <h3 style="font-size:16px;margin-bottom:6px">장별 진도</h3>
        ${S.chapters.map((c) => {
          const s = chStats(c.id);
          return `<div class="ch-row">
            <div class="ch-head"><a href="#/notes/${c.id}" style="font-weight:700;text-decoration:none;color:inherit">${esc(c.title)}</a>
            ${s.note ? '<span class="tag ok">요약 완료</span>' : '<span class="tag">요약 미완료</span>'}</div>
            <div class="meters">
              <div>문제 ${s.done}/${s.total}<div class="bar"><span style="width:${pct(s.done, s.total)}%"></span></div></div>
              <div>정답률 ${pct(s.right, s.done)}%<div class="bar ok"><span style="width:${pct(s.right, s.done)}%"></span></div></div>
              <div>카드 ${s.known}/${s.cards}<div class="bar"><span style="width:${pct(s.known, s.cards)}%"></span></div></div>
            </div></div>`;
        }).join('')}
      </div>
      <div class="row">
        <a class="btn primary" href="#/quiz">퀴즈 시작</a>
        <a class="btn" href="#/cards">암기카드</a>
        <a class="btn" href="#/wrong">오답노트 (${wrongIds().length})</a>
      </div>
    </div>`;
    const ll = document.getElementById('loginLink');
    if (ll) ll.onclick = (e) => { e.preventDefault(); openAuth(); };
  }

  /* ───────────── 요약노트 ───────────── */
  function viewNotes() {
    const ch = chById[state.param] ? state.param : S.chapters[0].id;
    const c = chById[ch];
    app.innerHTML = `
    <div class="notes-layout">
      <div class="notes-side"><div class="side-list">
        ${S.chapters.map((x) => `<a href="#/notes/${x.id}" class="${x.id === ch ? 'on' : ''}"><span>${esc(x.short)}</span>${data.notes[x.id] ? '<span>✓</span>' : ''}</a>`).join('')}
      </div></div>
      <article class="card">
        <div class="muted small">${esc(c.law)} · ${esc(c.pages)}</div>
        <h2 class="page-title" style="margin-bottom:16px">${esc(c.title)}</h2>
        <div class="note">${S.summaries[ch]}</div>
        <hr style="border:0;border-top:1px solid var(--border);margin:24px 0 16px">
        <div class="row">
          <button class="btn ${data.notes[ch] ? 'ok' : ''}" id="doneBtn">${data.notes[ch] ? '✓ 학습 완료' : '이 장 학습 완료 표시'}</button>
          <a class="btn primary" href="#/quiz/${ch}">이 장 퀴즈 풀기</a>
          <a class="btn" href="#/cards/${ch}">이 장 암기카드</a>
        </div>
      </article>
    </div>`;
    document.getElementById('doneBtn').onclick = () => { data.notes[ch] = !data.notes[ch]; saveLocal(); viewNotes(); renderNav(); };
  }

  /* ───────────── 암기카드 ───────────── */
  const cardUI = { chs: null, onlyUnknown: false, order: null, idx: 0, flipped: false };
  function viewCards() {
    if (state.param && chById[state.param]) { cardUI.chs = [state.param]; cardUI.order = null; history.replaceState(null, '', '#/cards'); }
    if (!cardUI.chs) cardUI.chs = S.chapters.map((c) => c.id);
    const pool = S.cards.filter((c) => cardUI.chs.includes(c.ch) && (!cardUI.onlyUnknown || data.cards[c.id] !== 'known'));
    if (!cardUI.order || cardUI.order.some((id) => !pool.find((p) => p.id === id)) || cardUI.order.length !== pool.length) { cardUI.order = pool.map((p) => p.id); cardUI.idx = 0; }
    if (cardUI.idx >= cardUI.order.length) cardUI.idx = 0;
    const cur = S.cards.find((c) => c.id === cardUI.order[cardUI.idx]);
    const knownCnt = pool.filter((c) => data.cards[c.id] === 'known').length;
    app.innerHTML = `
    <div class="stack">
      <div><div class="page-title">암기카드</div><div class="page-sub">카드를 눌러 뒤집고, 외웠으면 "알아요"를 누르세요. (키보드: Space 뒤집기, ← → 이동)</div></div>
      <div class="row">${S.chapters.map((c) => `<span class="chip ${cardUI.chs.includes(c.id) ? 'on' : ''}" data-ch="${c.id}">${esc(c.short)}</span>`).join('')}</div>
      <div class="row">
        <span class="chip ${cardUI.onlyUnknown ? 'on' : ''}" id="onlyUnknown">모르는 카드만</span>
        <button class="btn sm" id="shuf">섞기</button>
        <button class="btn sm" id="resetCards">이 범위 암기 기록 초기화</button>
        <span class="muted small">외움 ${knownCnt} / ${pool.length}</span>
      </div>
      ${cur ? `
      <div class="flash-wrap">
        <div class="muted small" style="text-align:center;margin-bottom:8px">${cardUI.idx + 1} / ${cardUI.order.length} · ${esc(chById[cur.ch].short)} ${data.cards[cur.id] === 'known' ? '<span class="tag ok">외움</span>' : data.cards[cur.id] === 'unknown' ? '<span class="tag bad">모름</span>' : ''}</div>
        <div class="flash ${cardUI.flipped ? 'flip' : ''}" id="flash" tabindex="0" role="button" aria-label="카드 뒤집기">
          <div class="flash-face"><div class="q">${esc(cur.f)}</div><div class="flash-hint">눌러서 정답 보기</div></div>
          <div class="flash-face flash-back"><div class="a">${esc(cur.b)}</div></div>
        </div>
        <div class="row" style="justify-content:center;margin-top:14px">
          <button class="btn" id="prev">← 이전</button>
          <button class="btn bad" id="unk">모르겠어요</button>
          <button class="btn ok" id="kn">알아요</button>
          <button class="btn" id="next">다음 →</button>
        </div>
      </div>` : '<div class="card empty">이 조건에 해당하는 카드가 없습니다. 🎉</div>'}
    </div>`;
    app.querySelectorAll('[data-ch]').forEach((el) => el.onclick = () => {
      const id = el.dataset.ch;
      cardUI.chs = cardUI.chs.includes(id) ? cardUI.chs.filter((x) => x !== id) : cardUI.chs.concat(id);
      if (!cardUI.chs.length) cardUI.chs = [id];
      cardUI.order = null; cardUI.flipped = false; viewCards();
    });
    document.getElementById('onlyUnknown').onclick = () => { cardUI.onlyUnknown = !cardUI.onlyUnknown; cardUI.order = null; viewCards(); };
    document.getElementById('shuf').onclick = () => { cardUI.order = shuffle(cardUI.order); cardUI.idx = 0; cardUI.flipped = false; viewCards(); };
    document.getElementById('resetCards').onclick = () => { if (confirm('선택한 범위의 암기 기록을 지울까요?')) { pool.forEach((c) => delete data.cards[c.id]); saveLocal(); cardUI.order = null; viewCards(); } };
    if (!cur) return;
    const go = (d) => { cardUI.idx = (cardUI.idx + d + cardUI.order.length) % cardUI.order.length; cardUI.flipped = false; viewCards(); };
    const mark = (v) => {
      data.cards[cur.id] = v; saveLocal();
      if (cardUI.onlyUnknown && v === 'known') { cardUI.order = cardUI.order.filter((x) => x !== cur.id); cardUI.flipped = false; viewCards(); }
      else go(1);
    };
    const flip = () => { cardUI.flipped = !cardUI.flipped; document.getElementById('flash').classList.toggle('flip', cardUI.flipped); };
    document.getElementById('flash').onclick = flip;
    document.getElementById('prev').onclick = () => go(-1);
    document.getElementById('next').onclick = () => go(1);
    document.getElementById('kn').onclick = () => mark('known');
    document.getElementById('unk').onclick = () => mark('unknown');
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === ' ') { e.preventDefault(); flip(); } else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    teardown = () => document.removeEventListener('keydown', onKey);
  }

  /* ───────────── 퀴즈 ───────────── */
  const quizSetup = { chs: null, types: ['mcq', 'short'], count: 10, unseenFirst: false };
  let session = null;
  function viewQuiz() {
    if (state.param && chById[state.param]) { quizSetup.chs = [state.param]; session = null; history.replaceState(null, '', '#/quiz'); }
    if (session) return renderQuestion();
    if (!quizSetup.chs) quizSetup.chs = S.chapters.map((c) => c.id);
    const pool = S.quiz.filter((q) => quizSetup.chs.includes(q.ch) && quizSetup.types.includes(q.type));
    app.innerHTML = `
    <div class="stack">
      <div><div class="page-title">퀴즈</div><div class="page-sub">오지선다와 단답형. 단답형은 띄어쓰기·쉼표·"원"을 무시하고, 금액은 "5억원"·"500,000,000" 모두 정답으로 처리합니다.</div></div>
      <div class="card stack">
        <div><div class="small" style="font-weight:700;margin-bottom:6px">범위</div>
          <div class="row">${S.chapters.map((c) => `<span class="chip ${quizSetup.chs.includes(c.id) ? 'on' : ''}" data-ch="${c.id}">${esc(c.short)}</span>`).join('')}</div></div>
        <div><div class="small" style="font-weight:700;margin-bottom:6px">유형</div>
          <div class="row"><span class="chip ${quizSetup.types.includes('mcq') ? 'on' : ''}" data-t="mcq">오지선다</span><span class="chip ${quizSetup.types.includes('short') ? 'on' : ''}" data-t="short">단답형</span></div></div>
        <div><div class="small" style="font-weight:700;margin-bottom:6px">문항 수</div>
          <div class="row">${[10, 20, 0].map((n) => `<span class="chip ${quizSetup.count === n ? 'on' : ''}" data-n="${n}">${n ? n + '문제' : '전체'}</span>`).join('')}
          <span class="chip ${quizSetup.unseenFirst ? 'on' : ''}" id="unseen">안 푼 문제 우선</span></div></div>
        <div class="row"><button class="btn primary" id="start" ${pool.length ? '' : 'disabled'}>시작하기 (${quizSetup.count ? Math.min(quizSetup.count, pool.length) : pool.length}문제)</button>
        <span class="muted small">선택 범위 문제 ${pool.length}개</span></div>
      </div>
    </div>`;
    app.querySelectorAll('[data-ch]').forEach((el) => el.onclick = () => {
      const id = el.dataset.ch; quizSetup.chs = quizSetup.chs.includes(id) ? quizSetup.chs.filter((x) => x !== id) : quizSetup.chs.concat(id);
      if (!quizSetup.chs.length) quizSetup.chs = [id]; viewQuiz();
    });
    app.querySelectorAll('[data-t]').forEach((el) => el.onclick = () => {
      const t = el.dataset.t; quizSetup.types = quizSetup.types.includes(t) ? quizSetup.types.filter((x) => x !== t) : quizSetup.types.concat(t);
      if (!quizSetup.types.length) quizSetup.types = [t]; viewQuiz();
    });
    app.querySelectorAll('[data-n]').forEach((el) => el.onclick = () => { quizSetup.count = +el.dataset.n; viewQuiz(); });
    document.getElementById('unseen').onclick = () => { quizSetup.unseenFirst = !quizSetup.unseenFirst; viewQuiz(); };
    document.getElementById('start').onclick = () => {
      let list = shuffle(pool);
      if (quizSetup.unseenFirst) { const m = latestMap(); list.sort((a, b) => (m[a.id] ? 1 : 0) - (m[b.id] ? 1 : 0)); }
      if (quizSetup.count) list = list.slice(0, quizSetup.count);
      startSession(list.map((q) => q.id), '퀴즈');
    };
  }
  function startSession(ids, label) {
    session = { ids, idx: 0, results: [], label, answered: false, sel: null, input: '' };
    if (state.route !== 'quiz') location.hash = '#/quiz'; else renderQuestion();
  }
  function renderQuestion() {
    if (session.idx >= session.ids.length) return renderResult();
    const q = ITEMS[session.ids[session.idx]];
    const res = session.answered ? session.results[session.idx] : null;
    let body;
    if (q.type === 'mcq') {
      body = `<div class="opts">${q.o.map((o, i) => {
        let cls = '';
        if (res) { if (i === q.a) cls = 'right'; else if (i === session.sel) cls = 'wrong'; }
        else if (i === session.sel) cls = 'sel';
        return `<button class="opt ${cls}" data-i="${i}" ${res ? 'disabled' : ''}><span class="n">${NUM[i]}</span><span>${o}</span></button>`;
      }).join('')}</div>`;
    } else {
      body = `<input class="input" id="ans" placeholder="정답 입력 후 Enter" autocomplete="off" value="${esc(session.input)}" ${res ? 'disabled' : ''}>`;
    }
    const fb = res ? `<div class="feedback ${res.correct ? 'ok' : 'bad'}"><b class="t">${res.correct ? '정답입니다 ✓' : '틀렸습니다 ✗'}</b>
      ${q.type === 'mcq' ? `정답: ${NUM[q.a]}` : `정답: ${esc(q.a[0])}`}<div style="margin-top:4px">${q.exp || ''}</div></div>` : '';
    app.innerHTML = `
    <div class="stack" style="max-width:760px;margin:0 auto">
      <div class="row"><span class="muted small">${esc(session.label)} · ${session.idx + 1} / ${session.ids.length}</span><div class="spacer"></div>
        <button class="btn sm" id="quit">그만하기</button></div>
      <div class="progress-line"><span style="width:${pct(session.idx, session.ids.length)}%"></span></div>
      <div class="card">
        <div class="row" style="margin-bottom:10px"><span class="tag accent">${esc(chById[q.ch].short)}</span><span class="tag">${q.type === 'mcq' ? '오지선다' : '단답형'}</span>${q.src ? `<span class="tag">${esc(q.src)}</span>` : ''}</div>
        <div class="q-text">${q.q}</div>
        ${body}
        ${fb}
        <div class="row" style="margin-top:14px;justify-content:flex-end">
          ${res ? `<button class="btn primary" id="next">${session.idx + 1 < session.ids.length ? '다음 문제 →' : '결과 보기'}</button>`
                : `<button class="btn primary" id="submit">제출</button>`}
        </div>
      </div>
      <div class="muted small" style="text-align:center">키보드: 1~5 선택 · Enter 제출/다음</div>
    </div>`;
    document.getElementById('quit').onclick = () => { if (session.results.length && !confirm('지금까지 푼 문제까지만 저장하고 그만할까요?')) return; session = null; viewQuiz(); };
    const submit = async () => {
      if (session.answered) return;
      let correct, answer;
      if (q.type === 'mcq') { if (session.sel == null) return toast('보기를 선택하세요'); correct = session.sel === q.a; answer = NUM[session.sel]; }
      else { const v = document.getElementById('ans').value.trim(); if (!v) return toast('정답을 입력하세요'); session.input = v; correct = checkShort(v, q.a); answer = v; }
      session.answered = true; session.results[session.idx] = { id: q.id, correct, answer };
      renderQuestion();
      recordAttempt(q, q.type, correct, answer);
    };
    const next = () => { session.idx++; session.answered = false; session.sel = null; session.input = ''; renderQuestion(); };
    app.querySelectorAll('.opt').forEach((b) => b.onclick = () => { session.sel = +b.dataset.i; renderQuestion(); });
    const sb = document.getElementById('submit'); if (sb) sb.onclick = submit;
    const nb = document.getElementById('next'); if (nb) { nb.onclick = next; nb.focus(); }
    const inp = document.getElementById('ans'); if (inp && !res) { inp.focus(); inp.oninput = () => { session.input = inp.value; }; }
    const onKey = (e) => {
      if (e.isComposing || e.keyCode === 229) return; // 한글 입력 조합 중 Enter 무시
      if (e.key === 'Enter') { e.preventDefault(); session.answered ? next() : submit(); }
      else if (q.type === 'mcq' && !session.answered && /^[1-5]$/.test(e.key)) { session.sel = +e.key - 1; renderQuestion(); }
    };
    if (teardown) teardown();
    document.addEventListener('keydown', onKey);
    teardown = () => document.removeEventListener('keydown', onKey);
  }
  function renderResult() {
    const r = session.results.filter(Boolean);
    const ok = r.filter((x) => x.correct).length;
    const wrong = r.filter((x) => !x.correct);
    app.innerHTML = `
    <div class="stack" style="max-width:760px;margin:0 auto">
      <div class="card" style="text-align:center">
        <div class="muted">${esc(session.label)} 결과</div>
        <div class="score-big">${ok} / ${r.length}</div>
        <div class="muted">정답률 ${pct(ok, r.length)}%${state.remote && state.user ? ' · 점수가 저장되었습니다' : ''}</div>
        <div class="row" style="justify-content:center;margin-top:14px">
          ${wrong.length ? '<button class="btn primary" id="retryWrong">틀린 문제 다시 풀기</button>' : ''}
          <button class="btn" id="again">새 퀴즈</button>
          <a class="btn" href="#/wrong">오답노트</a>
        </div>
      </div>
      ${wrong.length ? `<div class="card"><h3 style="font-size:16px;margin-bottom:8px">틀린 문제</h3>${wrong.map((w) => reviewBlock(ITEMS[w.id], w.answer)).join('')}</div>` : ''}
    </div>`;
    const ids = wrong.map((w) => w.id);
    const rw = document.getElementById('retryWrong'); if (rw) rw.onclick = () => startSession(shuffle(ids), '틀린 문제 다시');
    document.getElementById('again').onclick = () => { session = null; viewQuiz(); };
  }
  function correctText(q) {
    if (q.type === 'mcq') return NUM[q.a] + ' ' + q.o[q.a];
    if (q.type === 'short') return esc(q.a[0]);
    return fmt(q.answer) + '원';
  }
  function reviewBlock(q, myAnswer) {
    return `<details style="border-top:1px solid var(--border);padding:10px 0">
      <summary><span class="tag accent">${esc(chById[q.ch].short)}</span> ${q.type === 'calc' ? esc(q.title) : q.q.replace(/<br>[\s\S]*/, '').slice(0, 120)}</summary>
      <div style="margin-top:8px" class="small">
        ${q.type === 'calc' ? `<div class="calc-given">${q.given}</div><p><b>${esc(q.ask)}</b></p>` : `<div>${q.q}</div>`}
        ${q.type === 'mcq' ? `<ol class="small" style="list-style:none;padding:0">${q.o.map((o, i) => `<li>${NUM[i]} ${o}</li>`).join('')}</ol>` : ''}
        <div class="feedback bad"><b class="t">내 답: ${esc(myAnswer == null ? '-' : myAnswer)}</b>정답: ${correctText(q)}<div style="margin-top:4px">${q.exp || (q.steps ? '<ol class="steps">' + q.steps.map((s) => `<li>${s}</li>`).join('') + '</ol>' : '')}</div></div>
      </div></details>`;
  }

  /* ───────────── 계산연습 ───────────── */
  const calcUI = { ch: 'all', open: {}, shown: {}, res: {} };
  function viewCalc() {
    const list = S.calc.filter((c) => calcUI.ch === 'all' || c.ch === calcUI.ch);
    const m = latestMap();
    app.innerHTML = `
    <div class="stack">
      <div><div class="page-title">계산연습</div><div class="page-sub">답을 입력하고 채점한 뒤, 풀이를 한 단계씩 펼쳐 보세요. 금액은 숫자 또는 "1억4천5백만원"처럼 입력해도 됩니다.</div></div>
      <div class="row">${[['all', '전체'], ['inh', '상속세'], ['gift', '증여세']].map(([k, l]) => `<span class="chip ${calcUI.ch === k ? 'on' : ''}" data-c="${k}">${l}</span>`).join('')}</div>
      ${list.map((c, n) => {
        const r = calcUI.res[c.id];
        const shown = calcUI.shown[c.id] || 0;
        const last = m[c.id];
        return `<div class="card" id="${c.id}">
          <div class="row" style="margin-bottom:8px"><span class="tag accent">${esc(chById[c.ch].short)}</span>${c.src ? `<span class="tag">${esc(c.src)}</span>` : ''}
            ${last ? `<span class="tag ${last.correct ? 'ok' : 'bad'}">${last.correct ? '맞힘' : '틀림'}</span>` : ''}</div>
          <h3 style="font-size:16px;margin-bottom:8px">${n + 1}. ${esc(c.title)}</h3>
          <div class="calc-given">${c.given}</div>
          <p style="font-weight:700;margin:12px 0 8px">${esc(c.ask)}</p>
          <div class="row"><input class="input" style="flex:1;min-width:180px" data-in="${c.id}" placeholder="예: 145,000,000" value="${esc(r ? r.v : '')}" ${r && r.ok ? 'disabled' : ''}>
            <button class="btn primary" data-check="${c.id}" ${r && r.ok ? 'disabled' : ''}>채점</button></div>
          ${r ? `<div class="feedback ${r.ok ? 'ok' : 'bad'}"><b class="t">${r.ok ? '정답입니다 ✓' : '틀렸습니다 – 풀이를 확인하세요'}</b>${r.ok || shown >= c.steps.length ? `정답: ${fmt(c.answer)}원` : ''}</div>` : ''}
          ${shown ? `<ol class="steps">${c.steps.slice(0, shown).map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
          <div class="row" style="margin-top:10px">
            ${shown < c.steps.length ? `<button class="btn sm" data-step="${c.id}">풀이 다음 단계 (${shown}/${c.steps.length})</button><button class="btn sm" data-all="${c.id}">풀이 전체 보기</button>` : `<button class="btn sm" data-hide="${c.id}">풀이 접기</button>`}
            ${r ? `<button class="btn sm" data-retry="${c.id}">다시 풀기</button>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>`;
    app.querySelectorAll('[data-c]').forEach((el) => el.onclick = () => { calcUI.ch = el.dataset.c; viewCalc(); });
    const keep = (id) => { const y = window.scrollY; viewCalc(); window.scrollTo(0, y); const el = app.querySelector(`[data-in="${id}"]`); if (el && !el.disabled) el.focus({ preventScroll: true }); };
    const check = (id) => {
      const c = S.calc.find((x) => x.id === id);
      const v = app.querySelector(`[data-in="${id}"]`).value.trim();
      if (!v) return toast('답을 입력하세요');
      const n = parseAmount(v);
      const ok = n != null && Math.abs(n - c.answer) <= (c.tol || 0.5);
      calcUI.res[id] = { v, ok };
      recordAttempt(Object.assign({}, c), 'calc', ok, v);
      keep(id);
    };
    app.querySelectorAll('[data-check]').forEach((b) => b.onclick = () => check(b.dataset.check));
    app.querySelectorAll('[data-in]').forEach((i) => i.onkeydown = (e) => { if (e.key === 'Enter') check(i.dataset.in); });
    app.querySelectorAll('[data-step]').forEach((b) => b.onclick = () => { const id = b.dataset.step; calcUI.shown[id] = (calcUI.shown[id] || 0) + 1; keep(id); });
    app.querySelectorAll('[data-all]').forEach((b) => b.onclick = () => { const id = b.dataset.all; calcUI.shown[id] = S.calc.find((x) => x.id === id).steps.length; keep(id); });
    app.querySelectorAll('[data-hide]').forEach((b) => b.onclick = () => { calcUI.shown[b.dataset.hide] = 0; keep(b.dataset.hide); });
    app.querySelectorAll('[data-retry]').forEach((b) => b.onclick = () => { delete calcUI.res[b.dataset.retry]; calcUI.shown[b.dataset.retry] = 0; keep(b.dataset.retry); });
    if (state.param) { const el = document.getElementById(state.param); if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 0); }
  }

  /* ───────────── 오답노트 ───────────── */
  function viewWrong() {
    const m = latestMap();
    const ids = wrongIds();
    const quizIds = ids.filter((id) => ITEMS[id].type !== 'calc');
    const calcIds = ids.filter((id) => ITEMS[id].type === 'calc');
    app.innerHTML = `
    <div class="stack">
      <div><div class="page-title">오답노트</div><div class="page-sub">가장 최근에 틀린 문제만 모입니다. 다시 풀어 맞히면 자동으로 빠집니다.</div></div>
      ${!ids.length ? '<div class="card empty">오답이 없습니다. 퀴즈를 풀어 보세요!</div>' : `
      <div class="row">
        ${quizIds.length ? `<button class="btn primary" id="retryAll">오답 퀴즈 ${quizIds.length}문제 다시 풀기</button>` : ''}
        <span class="muted small">계산문제 오답 ${calcIds.length}개는 계산연습에서 다시 풀 수 있습니다.</span>
      </div>
      ${S.chapters.map((c) => {
        const list = ids.filter((id) => ITEMS[id].ch === c.id);
        if (!list.length) return '';
        return `<div class="card"><h3 style="font-size:16px">${esc(c.title)} <span class="tag bad">${list.length}</span></h3>
          ${list.map((id) => reviewBlock(ITEMS[id], m[id].answer) + (ITEMS[id].type === 'calc' ? `<div style="margin:-4px 0 8px"><a class="small" href="#/calc/${id}">계산연습에서 다시 풀기 →</a></div>` : '')).join('')}</div>`;
      }).join('')}`}
    </div>`;
    const b = document.getElementById('retryAll');
    if (b) b.onclick = () => startSession(shuffle(quizIds), '오답 다시 풀기');
  }

  /* ───────────── 선생님 ───────────── */
  const tUI = { sort: 'name', dir: 1, sel: null, profiles: [], attempts: [], loaded: false, ch: null };
  async function fetchTeacherData() {
    const { data: profs, error: e1 } = await state.sb.from('profiles').select('id,name,student_no,role,created_at');
    if (e1) throw e1;
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await state.sb.from('attempts').select('id,user_id,qid,chapter,kind,correct,answer,created_at').order('created_at', { ascending: true }).range(from, from + 999);
      if (error) throw error;
      rows.push(...page);
      if (page.length < 1000) break;
    }
    tUI.profiles = profs; tUI.attempts = rows; tUI.loaded = true;
  }
  function aggregate() {
    const by = {};
    tUI.profiles.filter((p) => p.role !== 'teacher').forEach((p) => { by[p.id] = { p, total: 0, right: 0, last: null, latest: {}, ch: {} }; });
    tUI.attempts.forEach((a) => {
      const s = by[a.user_id]; if (!s) return;
      s.total++; if (a.correct) s.right++;
      if (!s.last || a.created_at > s.last) s.last = a.created_at;
      s.latest[a.qid] = a;
      const c = s.ch[a.chapter] || (s.ch[a.chapter] = { t: 0, r: 0 }); c.t++; if (a.correct) c.r++;
    });
    Object.values(by).forEach((s) => { const l = Object.values(s.latest); s.solved = l.length; s.wrongNow = l.filter((a) => !a.correct).length; s.rate = pct(s.right, s.total); });
    const perQ = {};
    tUI.attempts.forEach((a) => { if (!by[a.user_id]) return; const q = perQ[a.qid] || (perQ[a.qid] = { t: 0, w: 0, users: new Set() }); q.t++; if (!a.correct) q.w++; q.users.add(a.user_id); });
    return { by, perQ };
  }
  function viewTeacher() {
    if (teardown) { teardown(); teardown = null; }
    if (!state.remote) { app.innerHTML = '<div class="card empty">Supabase가 설정되지 않아 선생님 화면을 쓸 수 없습니다. README를 참고하세요.</div>'; return; }
    if (!state.user) { app.innerHTML = '<div class="card empty">선생님 계정으로 로그인하세요.</div>'; return; }
    if (!isTeacher()) { app.innerHTML = '<div class="card empty">선생님 권한이 있는 계정만 볼 수 있습니다.</div>'; return; }
    if (!tUI.loaded) {
      app.innerHTML = '<div class="card empty">학생 기록을 불러오는 중…</div>';
      fetchTeacherData().then(() => { if (state.route === 'teacher') drawTeacher(); }).catch((e) => { app.innerHTML = `<div class="card empty">불러오기 실패: ${esc(e.message)}</div>`; });
    } else drawTeacher();
    const ch = state.sb.channel('attempts-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attempts' }, (payload) => {
        tUI.attempts.push(payload.new);
        if (!tUI.profiles.find((p) => p.id === payload.new.user_id)) { tUI.loaded = false; }
        clearTimeout(tUI.t); tUI.t = setTimeout(() => { if (state.route === 'teacher') (tUI.loaded ? drawTeacher() : viewTeacher()); }, 600);
      })
      .subscribe((status) => { tUI.live = status === 'SUBSCRIBED'; const el = document.getElementById('liveState'); if (el) el.innerHTML = tUI.live ? '<span class="live-dot"></span>실시간 반영 중' : '연결 중…'; });
    teardown = () => { state.sb.removeChannel(ch); };
  }
  function drawTeacher() {
    const { by, perQ } = aggregate();
    let list = Object.values(by);
    const key = { name: (s) => s.p.name || '', no: (s) => s.p.student_no || '', total: (s) => s.total, rate: (s) => s.rate, wrong: (s) => s.wrongNow, last: (s) => s.last || '' }[tUI.sort];
    list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * tUI.dir; });
    const active = list.filter((s) => s.total);
    const totalAtt = active.reduce((a, s) => a + s.total, 0);
    const totalRight = active.reduce((a, s) => a + s.right, 0);
    const hardest = Object.entries(perQ).filter(([id, q]) => ITEMS[id] && q.t >= 2).map(([id, q]) => ({ id, ...q, rate: pct(q.w, q.t) })).sort((a, b) => b.rate - a.rate || b.t - a.t).slice(0, 15);
    const th = (k, l) => `<th data-sort="${k}">${l}${tUI.sort === k ? (tUI.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const sel = tUI.sel && by[tUI.sel];
    app.innerHTML = `
    <div class="stack">
      <div class="row"><div><div class="page-title">선생님 화면</div><div class="page-sub" id="liveState">${tUI.live ? '<span class="live-dot"></span>실시간 반영 중' : '연결 중…'}</div></div>
        <div class="spacer"></div><button class="btn sm" id="reload">새로고침</button><button class="btn sm" id="csv">CSV 내려받기</button></div>
      <div class="grid grid-3">
        <div class="card"><div class="stat-num">${list.length}</div><div class="stat-label">가입 학생 (활동 ${active.length}명)</div></div>
        <div class="card"><div class="stat-num">${fmt(totalAtt)}</div><div class="stat-label">총 풀이 수</div></div>
        <div class="card"><div class="stat-num">${pct(totalRight, totalAtt)}%</div><div class="stat-label">전체 정답률 (모든 시도)</div></div>
      </div>
      ${sel ? studentDetail(sel) : ''}
      <div class="card"><h3 style="font-size:16px;margin-bottom:8px">학생별 현황 <span class="muted small">(행을 누르면 상세)</span></h3>
        <div class="table-wrap"><table class="data-table"><thead><tr>${th('name', '이름')}${th('no', '학번')}${th('total', '풀이 수')}${th('rate', '정답률')}${th('wrong', '현재 오답')}${th('last', '최근 활동')}</tr></thead>
        <tbody>${list.map((s) => `<tr class="click" data-u="${esc(s.p.id)}"><td>${esc(s.p.name)}</td><td>${esc(s.p.student_no)}</td><td>${s.total}</td><td>${s.total ? s.rate + '%' : '-'}</td><td>${s.wrongNow}</td><td>${timeAgo(s.last)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">아직 가입한 학생이 없습니다.</td></tr>'}</tbody></table></div>
      </div>
      <div class="card"><h3 style="font-size:16px;margin-bottom:8px">많이 틀린 문항 TOP 15 <span class="muted small">(2회 이상 시도된 문항)</span></h3>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>장</th><th>문항</th><th>시도</th><th>오답률</th><th>학생 수</th></tr></thead>
        <tbody>${hardest.map((h) => `<tr><td>${esc(chById[ITEMS[h.id].ch].short)}</td><td style="white-space:normal;min-width:240px">${esc(stripTags(ITEMS[h.id].q).slice(0, 80))}</td><td>${h.t}</td><td>${h.rate}%</td><td>${h.users.size}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">데이터가 아직 부족합니다.</td></tr>'}</tbody></table></div>
      </div>
    </div>`;
    app.querySelectorAll('[data-sort]').forEach((el) => el.onclick = () => { const k = el.dataset.sort; tUI.dir = tUI.sort === k ? -tUI.dir : 1; tUI.sort = k; drawTeacher(); });
    app.querySelectorAll('[data-u]').forEach((el) => el.onclick = () => { tUI.sel = tUI.sel === el.dataset.u ? null : el.dataset.u; drawTeacher(); window.scrollTo(0, 0); });
    document.getElementById('reload').onclick = () => { tUI.loaded = false; viewTeacher(); };
    document.getElementById('csv').onclick = () => downloadCsv(list);
    const cl = document.getElementById('closeSel'); if (cl) cl.onclick = () => { tUI.sel = null; drawTeacher(); };
  }
  const stripTags = (h) => String(h).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '');
  function studentDetail(s) {
    const wrong = Object.values(s.latest).filter((a) => !a.correct && ITEMS[a.qid]);
    return `<div class="card" style="border-color:var(--accent)">
      <div class="row"><h3 style="font-size:16px">${esc(s.p.name)} <span class="muted small">${esc(s.p.student_no)}</span></h3><div class="spacer"></div><button class="btn sm" id="closeSel">닫기</button></div>
      <div class="meters" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:10px 0">
        ${S.chapters.map((c) => { const x = s.ch[c.id]; return `<div>${esc(c.short)} ${x ? pct(x.r, x.t) + '% (' + x.t + '회)' : '-'}<div class="bar ok"><span style="width:${x ? pct(x.r, x.t) : 0}%"></span></div></div>`; }).join('')}
      </div>
      <div class="small" style="font-weight:700;margin-top:8px">현재 오답 ${wrong.length}개</div>
      ${wrong.map((a) => `<div class="small" style="border-top:1px solid var(--border);padding:6px 0"><span class="tag">${esc(chById[ITEMS[a.qid].ch].short)}</span> ${esc(stripTags(ITEMS[a.qid].q).slice(0, 90))} <span class="muted">– 답: ${esc(a.answer)}</span></div>`).join('') || '<div class="muted small">없음</div>'}
    </div>`;
  }
  function downloadCsv(list) {
    const head = ['이름', '학번', '풀이수', '정답수', '정답률(%)', '현재오답', '최근활동'].concat(S.chapters.map((c) => c.short + ' 정답률(%)'));
    const lines = [head].concat(list.map((s) => [s.p.name, s.p.student_no, s.total, s.right, s.total ? s.rate : '', s.wrongNow, s.last || '']
      .concat(S.chapters.map((c) => (s.ch[c.id] ? pct(s.ch[c.id].r, s.ch[c.id].t) : '')))));
    const csv = '﻿' + lines.map((r) => r.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `세법총론_학생현황_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ───────────── 로그인 · 계정 ───────────── */
  function modal(html) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal">${html}</div>`;
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    document.body.appendChild(bg);
    return bg;
  }
  function openAuth(mode) {
    mode = mode || 'login';
    const m = modal(`
      <div class="stack">
        <div class="seg"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">로그인</button><button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">회원가입</button></div>
        ${mode === 'signup' ? `<label class="field">이름<input class="input" id="fName" autocomplete="name"></label>
        <label class="field">학번<input class="input" id="fNo" inputmode="numeric"></label>` : ''}
        <label class="field">이메일<input class="input" id="fEmail" type="email" autocomplete="email"></label>
        <label class="field">비밀번호 ${mode === 'signup' ? '<span class="muted">(6자 이상)</span>' : ''}<input class="input" id="fPw" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}"></label>
        <div class="err" id="fErr"></div>
        <button class="btn primary" id="fGo">${mode === 'signup' ? '가입하기' : '로그인'}</button>
      </div>`);
    m.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { m.remove(); openAuth(b.dataset.m); });
    const go = async () => {
      const email = m.querySelector('#fEmail').value.trim(), pw = m.querySelector('#fPw').value;
      const err = m.querySelector('#fErr'); err.textContent = '';
      if (!email || !pw) { err.textContent = '이메일과 비밀번호를 입력하세요.'; return; }
      const btn = m.querySelector('#fGo'); btn.disabled = true;
      try {
        if (mode === 'signup') {
          const name = m.querySelector('#fName').value.trim(), no = m.querySelector('#fNo').value.trim();
          if (!name || !no) { err.textContent = '이름과 학번을 입력하세요.'; btn.disabled = false; return; }
          const { data: r, error } = await state.sb.auth.signUp({ email, password: pw, options: { data: { name, student_no: no } } });
          if (error) throw error;
          if (!r.session) { m.remove(); modal('<div class="stack"><b>가입 확인 메일을 보냈습니다.</b><div class="small muted">메일의 링크를 누른 뒤 다시 로그인하세요.</div></div>'); return; }
        } else {
          const { error } = await state.sb.auth.signInWithPassword({ email, password: pw });
          if (error) throw error;
        }
        m.remove(); toast('로그인되었습니다');
      } catch (e) {
        err.textContent = /Invalid login/i.test(e.message) ? '이메일 또는 비밀번호가 올바르지 않습니다.' : /confirm/i.test(e.message) ? '이메일 인증을 먼저 완료하세요.' : e.message;
        btn.disabled = false;
      }
    };
    m.querySelector('#fGo').onclick = go;
    m.querySelectorAll('input').forEach((i) => i.onkeydown = (e) => { if (e.key === 'Enter') go(); });
    const first = m.querySelector('input'); if (first) first.focus();
  }
  function openUserMenu() {
    if (!state.remote) {
      const m = modal(`<div class="stack"><b>로컬 모드</b><div class="small muted">로그인 기능이 아직 설정되지 않았습니다. 기록은 이 브라우저에만 저장됩니다.</div>
        <button class="btn" id="wipe">이 기기의 학습 기록 지우기</button></div>`);
      m.querySelector('#wipe').onclick = wipeLocal(m); return;
    }
    if (!state.user) return openAuth();
    const m = modal(`<div class="stack">
      <div><b>${esc(state.profile.name)}</b> <span class="muted small">${esc(state.profile.student_no)}</span><div class="small muted">${esc(state.user.email)} · ${isTeacher() ? '선생님' : '학생'}</div></div>
      ${isTeacher() ? '<a class="btn primary" href="#/teacher" id="toT">선생님 화면</a>' : ''}
      <button class="btn" id="logout">로그아웃</button></div>`);
    const t = m.querySelector('#toT'); if (t) t.onclick = () => m.remove();
    m.querySelector('#logout').onclick = async () => { await state.sb.auth.signOut(); m.remove(); toast('로그아웃되었습니다'); };
  }
  const wipeLocal = (m) => () => {
    if (!confirm('이 기기의 퀴즈·카드·진도 기록을 모두 지울까요?')) return;
    ['attempts', 'cards', 'notes', 'pending'].forEach((k) => { try { localStorage.removeItem(ns() + k); } catch (e) { /* noop */ } });
    loadLocal(); m.remove(); render();
  };

  /* ───────────── 시작 ───────────── */
  document.getElementById('userBtn').onclick = openUserMenu;
  document.getElementById('themeBtn').onclick = () => {
    const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('sl:theme', next); } catch (e) { /* noop */ }
  };
  window.addEventListener('hashchange', () => { if (state.route === 'quiz' && session && !location.hash.startsWith('#/quiz')) session = null; render(); });
  window.addEventListener('online', flushPending);
  loadLocal();
  render();
  initRemote().then(render);

  // 테스트용 노출
  window.__study = { parseAmount, checkShort, ITEMS };
})();
