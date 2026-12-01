# 세법총론 기말 스터디

기말고사 범위(국세기본법 제6~8장, 상속세 및 증여세법 제1~2장)를 공부하는 웹사이트입니다.

| 메뉴 | 내용 |
|---|---|
| 요약노트 | 장별 핵심 정리 (표 · 계산구조 · 숫자 강조) |
| 암기카드 | 148장 – 숫자·요건·기한, "알아요/모르겠어요" 기록 |
| 퀴즈 | 오지선다 45문항 + 단답형 74문항 (교재 연습문제 포함), 즉시 채점·해설 |
| 계산연습 | 상속세·증여세 계산 18문제, 단계별 풀이 |
| 오답노트 | 최근에 틀린 문제 모음, 다시 풀기 |
| 선생님 | 학생별 점수·정답률·오답, 많이 틀린 문항, CSV 내려받기, 실시간 갱신 |

빌드 과정이 없습니다. HTML · CSS · JavaScript 파일 그대로 올리면 됩니다.

```
study-site/
├─ index.html
├─ assets/style.css
├─ js/config.js        ← Supabase 주소·키 입력
├─ js/app.js           ← 화면·채점·저장 로직
├─ js/data/            ← 학습 내용 (고치기 쉬움)
│   ├─ summary.js      요약노트
│   ├─ cards.js        암기카드
│   ├─ quiz.js         퀴즈
│   └─ calc.js         계산문제
└─ supabase/schema.sql ← 데이터베이스 설정
```

---

## 1. 내 컴퓨터에서 보기

`study-site` 폴더에서:

```powershell
python -m http.server 8765
```

브라우저에서 http://localhost:8765 를 엽니다. (index.html을 더블클릭해서 열어도 동작합니다.)

Supabase 설정 전에는 **로컬 모드**로 동작합니다. 기록은 각자 브라우저에만 저장됩니다.

---

## 2. Supabase 설정 (점수 저장 · 선생님 화면)

1. https://supabase.com 에서 무료 프로젝트를 만듭니다. (지역은 Northeast Asia (Seoul) 추천)
2. 왼쪽 메뉴 **SQL Editor** → `supabase/schema.sql` 내용을 전부 붙여넣고 **Run**.
3. **Project Settings → API**에서 두 값을 복사해 `js/config.js`에 넣습니다.
   - `Project URL` → `SUPABASE_URL`
   - `anon public` 키 (또는 `publishable` 키) → `SUPABASE_ANON_KEY`
   - ⚠️ `service_role` / `secret` 키는 절대 넣지 마세요.
4. (선택) **Authentication → Sign In / Providers → Email**에서 *Confirm email*을 끄면, 학생이 인증 메일 없이 바로 가입·로그인할 수 있습니다. 켜 두면 가입 후 메일의 링크를 눌러야 합니다.
5. **Authentication → URL Configuration**의 Site URL을 배포 주소(아래 3번)로 바꿉니다. 인증 메일 링크가 이 주소로 연결됩니다.
6. **선생님 계정 지정**: 선생님이 사이트에서 먼저 회원가입한 뒤, SQL Editor에서 실행합니다.
   ```sql
   update public.profiles set role = 'teacher'
     where id = (select id from auth.users where email = '선생님이메일@example.com');
   ```
   다시 로그인하면 상단에 **선생님** 탭이 생깁니다.

### 보안 구조
- 학생은 **자기 기록만** 보고 쓸 수 있습니다. (Row Level Security)
- 선생님(`role = 'teacher'`)만 전체 학생의 기록을 볼 수 있습니다.
- 학생이 스스로 선생님 권한으로 바꿀 수 없습니다. (profiles에 update 정책 없음)

---

## 3. 배포 (GitHub Pages, 무료)

1. GitHub에서 새 저장소를 만듭니다.
2. **`study-site` 폴더 안의 파일만** 올립니다. 교재 PDF 같은 원본 파일은 올리지 마세요.
   ```powershell
   cd study-site
   git init
   git add .
   git commit -m "세법총론 기말 스터디"
   git branch -M main
   git remote add origin https://github.com/<아이디>/<저장소이름>.git
   git push -u origin main
   ```
3. 저장소 **Settings → Pages** → Source: *Deploy from a branch*, Branch: `main` / `(root)` → Save.
4. 1~2분 뒤 `https://<아이디>.github.io/<저장소이름>/` 주소로 열립니다. 이 링크를 학생과 선생님에게 공유하세요.

Netlify를 쓰려면 https://app.netlify.com/drop 에 `study-site` 폴더를 끌어다 놓으면 바로 배포됩니다.

> 참고: GitHub 무료 계정에서 Pages를 쓰려면 저장소가 공개(public)여야 합니다. 교재 내용이 들어 있으므로, 수업 참여자에게만 링크를 공유하는 것을 권장합니다.

---

## 4. 내용 고치기

- 문제 추가: `js/data/quiz.js`에 같은 형식으로 한 줄 추가
  - 오지선다: `{ id: '고유ID', ch: 'inh', type: 'mcq', q: '질문', o: ['①','②','③','④','⑤'], a: 정답번호(0부터), exp: '해설' }`
  - 단답형: `{ id: '고유ID', ch: 'gift', type: 'short', q: '질문', a: ['정답', '허용답안'], exp: '해설' }`
  - 금액 답은 `'5억원'` 하나만 적어도 `500,000,000`, `5억` 등이 모두 정답 처리됩니다.
- 장 ID: `gb6` 국세환급금 · `gb7` 조세구제 · `gb8` 납세자의 권리 · `inh` 상속세 · `gift` 증여세
- **id는 바꾸지 마세요.** 저장된 점수가 id로 연결되어 있습니다.
- 수정 후 GitHub에 push하면 1~2분 뒤 모두에게 반영됩니다.
