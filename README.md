# 세법총론 기말 스터디룸

국세기본법 6~8장(환급·조세구제·납세자 권리)과 상속세및증여세법 1~3장(상속세·증여세·재산평가) 기말 대비 사이트입니다.
개념 노트 → 빈칸·OX → 단답형 → 객관식 → 계산 → 실전 함정 → ∞ 무한 연습 → 오답노트 순서로 공부합니다.

- 주소: https://kyerin357.github.io/tax-study/
- 로그인하지 않아도 모든 기능을 쓸 수 있습니다 (기록은 그 기기에만 저장).
- 오른쪽 위 **로그인 · 기기 연동**으로 로그인하면 폰과 컴퓨터 사이에 읽음 표시·정답 기록·오답노트가 이어집니다.

빌드 과정이 없습니다. 파일을 그대로 올리면 됩니다.

```
study-site/
├─ index.html
├─ assets/style.css
├─ js/config.js     ← Supabase 주소·공개 키
├─ js/data.js       ← 학습 내용 (노트·문항)
├─ js/app.js        ← 화면·채점 로직
├─ js/sync.js       ← 로그인·기기 간 동기화
└─ supabase/schema.sql
```

---

## 1. Supabase 설정 (처음 한 번)

1. https://supabase.com 대시보드에서 이 프로젝트(`xqmpltsfpawwdnncnjlb`)를 엽니다.
2. **SQL Editor** → `supabase/schema.sql` 내용을 전부 붙여넣고 **Run**.
   `study_state` 테이블이 생깁니다. 계정마다 한 줄에 기록 전체를 저장하고, 본인만 읽고 쓸 수 있습니다.
3. **Authentication → URL Configuration**의 Site URL을 `https://kyerin357.github.io/tax-study/` 로 둡니다.
4. 계정: 이전 버전에서 가입한 계정이 있으면 그대로 로그인하면 됩니다. 없으면 사이트에서 **처음이면 가입**.
   (Authentication → Sign In / Providers → Email의 *Confirm email*이 켜져 있으면 가입 후 메일의 링크를 눌러야 합니다.)

`js/config.js`의 키는 공개용(publishable) 키라 GitHub에 올라가도 괜찮습니다. `service_role`/`secret` 키는 절대 넣지 마세요.

## 2. 동기화 방식

- 문제를 풀거나 "다 읽었어요"를 누르면 1.5초 뒤 서버에 저장됩니다.
- 다른 앱에 갔다가 돌아오거나 창을 다시 누르면, 다른 기기에서 더 최근에 바꾼 기록이 있으면 받아옵니다. 열어 둔 상태에서는 1분마다 확인합니다.
- 두 기기 중 **더 나중에 바꾼 쪽**이 이깁니다. 그래서 폰과 컴퓨터를 **동시에** 오프라인으로 쓰고 나중에 연결하면 한쪽 기록이 덮일 수 있습니다.
- 한 기기에서 이 계정으로 **처음** 로그인할 때는 그 기기에 있던 기록과 서버 기록을 합칩니다. 로그인 전에 풀었던 것도 사라지지 않습니다.

## 3. 비밀번호를 잊었을 때

1. 로그인 창에 가입한 이메일을 적고 **비밀번호를 잊었어요**를 누릅니다.
2. 메일의 링크를 누르면 사이트로 돌아와 **새 비밀번호** 입력 창이 뜹니다.
3. 저장하면 모든 기기에서 새 비밀번호로 로그인할 수 있습니다.

메일 링크가 엉뚱한 주소(localhost 등)로 가면 Supabase **Authentication → URL Configuration**의 Site URL이
`https://kyerin357.github.io/tax-study/` 인지 확인하세요. 무료 요금제는 시간당 보낼 수 있는 메일 수가 적습니다.
계정을 삭제하고 다시 가입하면 서버에 저장된 기록도 지워지니 그렇게 하지 마세요.

## 4. 내 컴퓨터에서 보기

```powershell
python -m http.server 8765
```

http://localhost:8765 을 엽니다.

## 5. 배포 (GitHub Pages)

이미 `main` 브랜치의 루트에서 GitHub Pages로 배포되고 있습니다. 고친 뒤:

```powershell
git add -A
git commit -m "수정 내용"
git push
```

1~2분 뒤 사이트에 반영됩니다.

## 6. 내용 고치기

- 문항은 `js/data.js`에 있습니다 (`FILL` 빈칸, `OX`, `SH` 단답, `MC` 객관식, `CA` 계산, `TR` 실전 함정, `NOTES` 개념 노트).
- 저장된 기록은 **문항 순서**(`f0`, `o3`, `s12` …)로 연결되어 있습니다. 새 문항은 **각 배열의 맨 끝에** 추가하고, 중간 문항은 지우거나 순서를 바꾸지 마세요.
