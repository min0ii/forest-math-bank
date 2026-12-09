@AGENTS.md

# 포레스트 매스 기출 해설 — 인수인계 설명서

> 이 저장소를 처음 맡는 사람(과 그 사람의 Claude)이 먼저 읽을 문서.
> 더 긴 배경·목표 설계는 `docs/설계.md`, 해설지 입력 기록은 `docs/해설지_분석.md`.
> 마지막 정리: 2026-12-09

---

## 0. 일하는 원칙 (꼭 지킬 것)

- **소유자(원장)는 개발 경험이 없다.** 설명은 쉬운 한국어로. 무엇을 바꿨는지, 소유자가 직접 해야 하는 일이 뭔지 분명히 말한다.
- **질문에는 설명만.** "어떻게 돼?"·"이거 왜 이래?"에는 답만 하고, 고쳐 달라는 말이 있을 때 고친다.
- **요청한 것만, 최소한으로.** 관련 없는 코드·주석·서식은 건드리지 않는다.
- **올리기 전에 `npm run build` 성공 확인.** `main`에 올리면 몇 분 안에 실제 사이트에 반영된다. "일단 올려 보자"는 하지 않는다.
- **실제 DB를 쓴다.** 개발용 DB가 따로 없다. 내 컴퓨터(localhost)에서 지우거나 바꿔도 실제 데이터가 바뀐다.
  테스트는 테스트용 계정으로, 테스트로 만든 해설은 끝나고 지운다.
- **DB에는 확정된 것만.** 아직 정하지 않은 칸·표는 미리 만들지 않는다. 정해지면 그때 `supabase/migrations/`에 다음 번호 SQL로 추가.
- **SQL은 소유자가 실행한다.** Supabase 대시보드 SQL Editor에 붙여 넣어 실행. DB 비밀번호로 직접 접속하지 않는다.
  DB를 바꾸는 코드는 **SQL 실행이 끝난 뒤** 올린다 (먼저 올리면 사이트가 없는 칸을 찾다가 멈춘다).
- **비밀 키(`.env.local`)는 저장소에 올리지 않는다.** 채팅·이슈·커밋 메시지에도 붙여 넣지 않는다.
- Linkademy 저장소(`min0ii/Academy-Manager`)는 별개 프로젝트다. 그쪽을 고칠 일이 있으면 그쪽 `CLAUDE.md`를 따른다.

## 1. 한눈에 보기

| 항목 | 값 |
|---|---|
| 무엇 | 평가원·교육청·사관학교·경찰대 기출을 학년도·시험·번호로 찾아 **손풀이 해설 사진**을 보는 사이트 |
| 주소 | https://forest.linkademy.space |
| 코드 | GitHub `min0ii/forest-math-bank` (**공개**, 2026-12-09~), `main` 브랜치 |
| 배포 | Vercel 프로젝트 **`forest-math-bank-fanx`** — `main`에 올리면 자동 배포 |
| 문제 DB | Supabase 프로젝트 `btcfvtscmehifjyrvefo` (이 사이트 전용) |
| 로그인 | Linkademy Supabase `avjlmhmwkogmvxmaqskv`의 계정 (전화번호 + 비밀번호) |
| 기술 | Next.js 16 (App Router, Turbopack) · React 19 · Tailwind CSS 4 · Supabase |
| 색 | 초록·청록 (Tailwind `emerald-*`, `teal-*`), 글꼴 Pretendard |

⚠️ 이 Next.js는 예전 버전과 다르다. 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 확인할 것 (`AGENTS.md`).

## 2. 개발 환경 만들기

```bash
npm install
npm run dev -- -p 3100     # http://localhost:3100  (Linkademy가 3000을 쓰므로)
npm run build              # 올리기 전 확인
npm run lint
```

`.env.local` (소유자에게 따로 받는다. 값은 Vercel 환경 변수에도 같은 이름으로 들어 있다):

| 이름 | 뜻 |
|---|---|
| `NEXT_PUBLIC_LINKADEMY_SUPABASE_URL` | Linkademy Supabase 주소 (로그인 확인용) |
| `NEXT_PUBLIC_LINKADEMY_SUPABASE_ANON_KEY` | Linkademy 공개 키 (브라우저에 노출돼도 되는 키) |
| `BANK_SUPABASE_URL` | 문제 DB 주소 |
| `BANK_SUPABASE_SERVICE_ROLE_KEY` | 문제 DB **비밀 키** — 서버에서만. 브라우저로 보내는 코드 금지 |

- 내 컴퓨터에서는 Linkademy와 로그인이 공유되지 않는다 (공유 쿠키는 `*.linkademy.space`에서만). 따로 로그인하면 된다.
- 로그인 가능한 계정: Linkademy에서 **학원 가입 승인이 끝난 선생님**, **재원 중인 학생**. 학부모·퇴원생은 안 된다.

## 3. 폴더 구조

```
src/
  app/
    page.tsx                  검색 화면 (종류 → 학년도 → 시험 → 구역 → 번호 → 문제·정답·해설)
    login/page.tsx            로그인 (Linkademy에 이미 로그인돼 있으면 자동 통과)
    teacher/upload/page.tsx   선생님: 손풀이 해설 올리기
    teacher/pending/page.tsx  선생님: 확인 대기함 (해설지 자동 입력에서 애매했던 쪽 처리)
    api/
      me/                     로그인한 사람 정보
      catalog/                검색 선택지 (등록된 문항 목록)
      problem/                문항 1개 + 해설 그림 주소
      upload/                 선생님: JPG 한 장 올리기 (최대 4MB)
      solutions/              선생님: 해설 붙이기 (문항이 없으면 정답과 함께 새로 만듦)
      solutions/[id]/         선생님: 내가 웹에서 올린 해설 지우기
      pending/, pending/[id]/ 선생님: 대기함 목록 / 처리(문항 정해 넣기·버리기)
    icon.svg, apple-icon.png  탭 아이콘
  components/                 Header, Logo, Spinner
  lib/
    client.ts                 브라우저: Linkademy 로그인(공유 쿠키), api() 호출 도우미, uploadPhoto()
    useViewer.ts              화면에서 로그인 확인 + 역할별 접근
    constants.ts              시험 종류·시험·구역 규칙 (DB 허용 목록과 같아야 함)
    pages.ts                  사진·PDF → 쪽마다 JPG (브라우저에서, pdfjs-dist)
    server/viewer.ts          서버: 요청한 사람이 누구인지 Linkademy에 확인
    server/bank.ts            서버: 문제 DB 연결(비밀 키), 그림 서명 주소, 오류 처리
    server/sources.ts         서버: 시험(sources) 찾기/만들기
supabase/migrations/          DB SQL (번호 순서대로 실행된 상태: 0001~0004)
scripts/                      해설지 PDF 일괄 입력 도구 (아래 7장)
imports/                      해설지 입력 계획·읽기 결과 (기록 보관용)
docs/                         설계·해설지 분석 문서. docs/drafts/의 SQL은 실행하지 않는다(미확정 초안)
```

## 4. 로그인과 보안

- **브라우저**는 Linkademy Supabase로 로그인한다. 로그인 정보는 `.linkademy.space` **공유 쿠키**
  (`sb-avjlmhmwkogmvxmaqskv-auth-token`, `@supabase/ssr`의 `createBrowserClient`)에 저장된다.
  → Linkademy에 로그인돼 있으면 이 사이트도 자동 로그인. 여기서 로그아웃하면 그 기기의 Linkademy도 로그아웃.
  - 이 규칙은 Linkademy `src/lib/supabase.ts`와 **똑같아야 한다.** 한쪽만 바꾸면 자동 로그인이 깨진다.
  - 예전 localStorage 로그인(`forest-math-bank-auth`)은 첫 접속 때 쿠키로 옮겨 담는 코드가 `client.ts`에 있다.
  - 로그아웃은 `signOutHere()` (`scope: 'local'`). 권한 없음(403)이어도 로그아웃시키지 않는다 (Linkademy까지 로그아웃되므로).
- **서버 API**는 요청마다 `Authorization: Bearer <토큰>`을 받아 `server/viewer.ts`의 `getViewer()`로 확인한다.
  - Linkademy 비밀 키는 이 사이트에 없다. **사용자 본인 토큰으로 본인 정보만** 읽는다 (Linkademy RLS가 허용하는 범위).
  - 선생님: `academy_teachers`에 소속이 있고 그 학원 `status`가 비었거나 `'approved'`.
  - 학생: `students.status = 'active'`.
  - 새 API를 만들면 맨 앞에서 `getViewer(req, ['teacher'])` 처럼 역할을 꼭 확인한다.
- **문제 DB**는 서버만 연다 (`bank()`, 비밀 키). 표는 RLS가 켜져 있고 정책이 없어 다른 키로는 못 읽는다.
  그림 보관함(`problem-images`, `solution-images`)도 비공개 — 화면에는 1시간짜리 서명 주소(`signedUrls`)로 보여 준다.
- 학생은 **보기만**. 올리기·지우기·대기함은 선생님만.

## 5. DB (문제 DB)

| 표 | 한 행 | 주요 칸 |
|---|---|---|
| `sources` | 시험지 1회분 | `kind`(종류), `school_year`(학년도), `exam`(시험) — 셋이 같으면 하나만 |
| `problems` | 문항 1개 | `source_id`, `section`(구역), `number`(1~50), `answer_format`, `answers`, `question_images` |
| `problem_solutions` | 해설 1개 (사진 여러 장) | `problem_id`, `order_num`(보여 주는 순서), `title`, `image_paths`, `created_by`, `source_file`/`source_pages`(해설지 PDF에서 넣은 경우) |
| `pending_pages` | 확인 대기함 1건 | 해설지 자동 입력에서 애매했던 쪽. `guess_*`(추측값), `reasons`(걸린 이유), `status` pending/done/discarded |

**시험 종류 규칙** (`0004_exam_kinds.sql` + `src/lib/constants.ts`, 둘이 같아야 함)

| kind | 이름 | exam 값 | 학년도 |
|---|---|---|---|
| `kice` | 평가원 | `6월` `9월` `수능` `예비` | 시험지에 적힌 학년도 (수능은 전년도 11월 시행) |
| `edu` | 교육청 | `고3 3월`처럼 학년 + 월(3~11월) | 시험지에 적힌 학년도 = 시행 연도 |
| `military` | 사관학교 | `1차` | 시험지에 적힌 학년도 (전년도 시행) |
| `police` | 경찰대 | `1차` | 시험지에 적힌 학년도 (전년도 시행) |

**구역**(`section`): `공통` `미적분` `확률과 통계` `기하` `이과` `문과`. 어떤 시험에 어떤 구역을 허용하는지는 `sectionsFor()`.
- 옛 시험(~2021학년도)의 가형·B형·자연 = `이과`, 나형·A형·인문 = `문과`로 기록한다 (소유자 결정).
  같은 문제가 이과·문과에 모두 나왔으면 **이과 번호로만** 기록한다.
- **정답** `answers`: 객관식 `'1'`~`'5'`, 주관식 숫자 문자열. Linkademy 문제은행과 같은 규칙.
- "2024 6월"처럼 말하면 **학년도** 기준이다.

## 6. 선생님 손풀이 올리기 흐름 (`/teacher/upload`)

1. 종류 → 학년도 → 시험 → 구역 → 번호를 고른다. `/api/problem`으로 이미 있는 문항인지 확인
   (없으면 정답도 입력받아 새로 만든다).
2. 사진·PDF를 고르면 **브라우저에서** 너비 최대 1600px JPG로 바꾼다 (`lib/pages.ts`, PDF는 쪽마다).
3. 한 장씩 `/api/upload` → `solution-images/teacher-uploads/<선생님 id>/<무작위>.jpg`.
   Vercel은 요청 하나에 약 4.5MB까지라 한 장씩 보낸다.
4. `/api/solutions`가 해설 1개(제목 `○○○ 선생님 손풀이`)를 그 문항의 마지막 순서로 붙인다.
5. 검색 화면에서 **내가 웹에서 올린 해설만** "지우기" 가능 (`created_by`가 나이고 `source_file`이 빈 것).
   해설지에서 넣은 해설·다른 선생님 해설은 웹에서 못 지운다. **수정 기능은 아직 없다.**
   단, **Linkademy 관리자**(`profiles.is_admin = true`)는 모든 해설을 지울 수 있다 (2026-12-09).
   웹에서 올린 사진은 함께 지우고, 해설지에서 넣은 사진 파일은 보관함에 남겨 둔다.

## 7. 해설지 PDF 일괄 입력 (스크립트, 소유자 컴퓨터에서 Claude와 함께 했던 작업)

웹 기능이 아니라 손으로 돌리는 도구다. 자세한 방법·의심 기준·기록은 `docs/해설지_분석.md`.

1. PDF를 쪽 사진(`p001.png` …)으로 나눈다.
2. 쪽마다 맨 위 **머리**(예: `21-수-10(가)`, `25-6-12`)와 **답**을 두 번 읽는다 (글자 인식 + 직접 읽기).
3. `scripts/plan-haeseol.py`가 쪽을 문항별로 묶고 **의심 기준**에 걸린 쪽은 대기함으로 보내는 계획(JSON)을 만든다.
4. `node --env-file=.env.local scripts/import-haeseol.mjs <계획.json> <사진 폴더> [--dry]`로 DB에 넣는다
   (여러 번 돌려도 같은 쪽은 다시 넣지 않음).

지금까지: 대수 평가원 해설지 2개 파일 입력 완료 (자동 273문항, 대기함 52건 — 선생님이 앱에서 처리할 몫).
해설지 PDF 원본은 소유자 컴퓨터에만 있다.

## 8. Vercel·Next.js 주의

- 서버 클라이언트는 함수 안에서 만든다 (`bank()`처럼). 모듈 맨 위에서 `createClient`를 부르면 빌드가 깨질 수 있다.
- 응답을 돌려준 뒤에 이어서 할 일이 있으면 `void`로 띄우지 말고 `after()`를 쓰고, 그 라우트에 `export const maxDuration = 60`.
  (`void`로 띄우면 Vercel이 응답 시점에 함수를 멈춰 작업이 중간에 끊긴다.)
- 이 저장소는 **공개**다 (Vercel 무료 요금제는 비공개 저장소면 소유자 커밋만 배포하므로, 협업을 위해 2026-12-09 공개로 바꿈).
  → **누구나 코드를 볼 수 있다. 비밀 키·DB 비밀번호·학생 정보를 코드·문서·커밋에 절대 넣지 않는다.** 키는 `.env.local`과 Vercel 환경 변수에만.
  저장소를 다시 비공개로 돌리면 소유자가 아닌 사람의 커밋은 배포가 막힌다.
- Vercel에 `forest-math-bank`(-fanx 없는 것)라는 프로젝트가 남아 있다면 환경 변수가 없는 중복 프로젝트다. 그 실패 메일은 무시해도 되고, 소유자가 지우면 된다.

## 9. 할 일 · 보류 (소유자와 다시 확인하고 시작)

- [ ] 교육청(교사경) 해설지 PDF 넣기 — 머리 형식은 `docs/해설지_분석.md` "교사경 해설지 머리 형식"
- [ ] 해설 요청 시스템 (학생이 없는 해설을 요청)
- [ ] 올린 해설 수정 기능 (사진 순서·추가·빼기, 다른 문항으로 옮기기, 정답 고치기) — 범위 미정
- 보류: 해설 올리기 화면에서 **해설지 PDF 자동 분류**(Claude API로 쪽 머리·답 읽기 → 자동 입력/대기함).
  Anthropic API 키(별도 유료)가 필요하고, 자동 분류는 소유자 계정만 쓰게 하는 쪽을 추천해 둠. 소유자가 다시 꺼낼 때까지 하지 않는다.
- 먼 목표 (`docs/설계.md`): 문제 본문을 한글 수식으로 → hwpx 자동 조판, AI 변형 문제·검수, 자체교재(뿌리 등).
