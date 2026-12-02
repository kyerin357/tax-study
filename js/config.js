/* ─────────────────────────────────────────────────────────────
   배포 설정
   Supabase 프로젝트를 만든 뒤 아래 두 값을 채우면
   로그인 · 점수 저장 · 선생님 화면이 켜집니다.
   (비워 두면 '로컬 모드' – 기록은 각자 브라우저에만 저장)

   SUPABASE_ANON_KEY 는 공개용(anon/publishable) 키입니다.
   service_role 키는 절대 여기에 넣지 마세요.
   ───────────────────────────────────────────────────────────── */
window.APP_CONFIG = {
  SUPABASE_URL: 'https://xqmpltsfpawwdnncnjlb.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_8FawUnLJ1AV6P31Sj1gP6g_3ceKkqjv',
  COURSE_NAME: '세법총론 기말 스터디룸'
};
