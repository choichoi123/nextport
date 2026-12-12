# nextport

Next.js Pages Router로 만든 개인 포트폴리오입니다. 개발자 소개와 대표 프로젝트를 보여 주는 홈, 검색·분야 필터가 있는 전체 프로젝트 목록, 다크 모드와 Notion 연동을 제공합니다. 기존 홈과 Lottie 애니메이션은 `/archive`에 보관합니다.

## 문서 안내

| 문서 | 역할 |
| --- | --- |
| [작업 규칙](AGENTS.md) | 작업 범위·콘텐츠 원칙·브라우저 접근·검증 기준 |
| [Notion·콘텐츠 기준](docs/NOTION.md) | 운영 DB 출처·연결 설정·필드·소개 양식·변경 절차 |
| [Vercel에서 개인 Notion DB로 전환](docs/VERCEL_NOTION_MIGRATION.md) | 다른 컴퓨터에서 Git·읽기 권한·환경변수 설정, 새 배포·검증·복구를 진행하는 절차 |
| [프로젝트 자료 전달 가이드](docs/PORTFOLIO_HANDOFF_GUIDE.md) | 다른 프로젝트 담당 AI에게 줄 요청문·공개 초안·기술 근거·이미지 전달 템플릿 |
| [현재 상태](docs/CURRENT_STATE.md) | 구현·검증·공개 배포·미확인 사항과 다음 작업 |
| [의존성 보안 수정](docs/DEPENDENCY_SECURITY_PLAN.md) | 치명적 경고의 수정 근거·버전 선택·검증 범위 |
| [화면과 미리보기](docs/PREVIEW.md) | 메인·전체 목록·이전 홈·예시의 경로와 데이터 구분 |
| [검색 결과 정비 계획](docs/drafts/SEARCH_APPEARANCE_REFRESH_PLAN.md) | 검색 문구·사이트명·파비콘·sitemap·robots의 기준과 후속 검증 |
| [100m 작업 재개](docs/PREVIEW.md#100m-달리기-작업-재개) | 읽기 순서·기능별 파일·실행·회귀 검증. 최신 운영 상태는 [마감·재개 기준](docs/CURRENT_STATE.md#100m-달리기-마감과-재개-기준) |
| [100m TOP10 초기 DB 계획](docs/drafts/SPRINT_LEADERBOARD_DB_PLAN.md) | 연결 전 설계 기록. 현재 API·SQL·운영 상태는 재개 안내를 우선 |

## 기술 구성

- Next.js 16.4.6 / React 18.2.0 / JavaScript / Tailwind CSS 3.4.19
- Node.js 22.13 이상인 22계열, npm (`.nvmrc`와 `package.json` 기준)
- 기존 번들링 동작을 유지하도록 개발·빌드는 Webpack을 명시합니다. lint는 ESLint 10과 Next 플러그인을 사용합니다.
- 프로젝트 콘텐츠는 Notion API로 조회하며 빌드 시 생성 및 ISR을 사용합니다.
- 놀이터의 온라인 100m 기록은 별도 Neon PostgreSQL과 게임 전용 서버 API를 사용합니다. 미설정이면 로컬 경기·리플레이를 유지하며 [연결 기준](docs/PREVIEW.md#온라인-top10과-neon-연결)을 따릅니다.
- 한국어를 기본으로 `/en`·`/en/projects` 영어 화면과 헤더 언어 전환을 제공합니다. [번역 범위와 관리 방법](docs/PREVIEW.md#한국어와-english)을 참고합니다.
- 현재 로컬 코드와 공개 배포본의 확인 수준은 현재 상태 문서에서 구분합니다.

## 로컬 실행

저장소 루트에서 실행합니다. 먼저 `node --version`·`npm --version`과 package/lock·주요 설치 버전이 프로젝트 기준에 맞는지 확인합니다. 일반 로컬 테스트와 커밋을 위해 런타임·의존성을 임의로 올리거나 다른 버전을 내려받아 바꾸지 않습니다. 버전 전환 검증은 사용자가 명시적으로 요청한 별도 범위에서 진행하며, [버전 확인 규칙](AGENTS.md#실행-환경과-커밋-전-버전-확인)을 따릅니다.

```powershell
npm ci
npm run dev
```

[http://localhost:3000](http://localhost:3000)에서 확인합니다. 기본 운영 방식은 로컬 Notion 환경변수를 비워 두는 것입니다. 이 상태에서도 홈과 전체 목록을 실행할 수 있으며 실제 프로젝트 목록은 비어 있습니다. 예시 3개는 `/preview`에서만 표시합니다. 현재 실데이터 로컬 실행 위치와 공개 배포 여부는 [현재 상태](docs/CURRENT_STATE.md)를 따릅니다.

다른 앱이 포트를 사용 중이라면 소유자를 확인하고 기존 서버를 보존합니다. 비어 있는 다른 포트를 지정할 수 있습니다.

```powershell
npm run dev -- -p 3001
```

이 예시의 주소는 [http://localhost:3001](http://localhost:3001)입니다.

## 빌드와 검증

다음 순서로 검사합니다. 기존 서버와 설치 모듈을 보존해야 하면 환경 파일을 복사하지 않은 별도 설치 사본에서 검증합니다. 의존성을 변경한 뒤에는 해당 사본에서 `npm ci`로 lock과 설치 버전을 맞춥니다.

```powershell
npm run lint
npm test
npm run build
npm start
```

프로덕션 서버도 다른 포트를 지정할 수 있습니다.

```powershell
npm start -- -p 3001
```

Next 16의 빌드는 lint를 자동 실행하지 않으므로 별도로 검사합니다. `npm test`는 모의 응답을 사용하는 Notion 조회와 달리기 규칙·렌더링·서버 API 등을 검사합니다. 실제 인증된 Notion 조회·Neon 접속·브라우저 조작·공개 배포 검증은 별도로 확인합니다. 화면 확인 도구와 대체 순서는 작업 규칙의 브라우저 접근 절차를 따릅니다.

## Notion 운영

프로젝트 내용은 확인된 Notion DB에서 관리하고 실제 연결 값은 배포 서버 환경변수에서 관리합니다. 로컬에서 실데이터 조회가 필요할 때만 선택적으로 설정합니다. 원본 DB 주소, 환경변수, 연결 권한, 필드 구조와 콘텐츠 반영 절차는 [Notion·콘텐츠 기준](docs/NOTION.md)에 모았습니다.

## 놀이터 기타 공부

`/playground/guitar`에서 YouTube 영상 주소를 입력합니다. 마디를 고르면 여섯 줄 TAB 아래에 왼손 운지가 음과 같은 열에 표시됩니다. 동시에 짚는 손가락은 위아래로 읽습니다. 박자표, 음의 위치·길이, 줄·프렛, 주법, 운지가 일치하는 완전한 마디는 한 번만 연습 목록에 표시합니다. 해당 마디가 다시 나오는 시각은 반복 위치 목록에서 고릅니다.

**PDF 다운로드**를 누르면 불러온 마디를 실제 연주 순서대로 배치해 A4 악보로 저장합니다. 반복 마디, 운지, 출처 링크를 포함하며 AI 판독본에는 초안 또는 부분 판독 표시를 유지합니다. PDF는 브라우저에서 만들며 추가 판독 요청을 보내지 않습니다.

**원본에서 이 마디 보기**를 누르면 A에 시작 시각이 채워집니다. 영상을 보며 B를 지정한 뒤 **구간 반복 재생**을 누르세요. 직접 입력하는 시각은 초 또는 분:초 단위이며 영상에서 현재 재생 위치를 가져올 수도 있습니다. 이 기능은 곡 전체에서 사용할 수 있습니다.

재사용이 확인된 영상에서는 **악보 비교**를 열어 A·B로 0.5~5초 구간을 지정할 수 있습니다. 원본과 같은 시각에서 시작하는 영상 파일 1개 또는 선택 구간의 TAB 이미지 1~4장을 재생 순서대로 고릅니다. 두 모델이 같은 이미지를 읽고, 서로 다른 줄·프렛과 한쪽에만 나온 음을 표시합니다. 원본에서 확인한 뒤 연습할 초안을 고르고 PDF로 저장할 수 있습니다.

Solacoustic 편곡은 원본 영상과 대조한 22마디 TAB을 키 없이 엽니다. 첫 마디부터 마지막 겹세로줄까지 원래 마디 번호로 연습할 수 있습니다. 왼손 운지는 연습용 추천이며 원본 영상과 편곡자의 악보 링크를 함께 제공합니다. [Solacoustic 원본 연주](https://www.youtube.com/watch?v=tIl3YVEWF4c)

새 영상의 전체 TAB 판독은 서버에서 재사용 근거와 영상 길이를 확인한 뒤 진행합니다. 지원 길이는 15분까지입니다. 자동 판독 결과는 연습용 초안이므로 원본에서 줄과 프렛, 마지막 마디를 확인하세요. 진행률은 처리한 영상 구간의 비율입니다.

운영 키는 해당 Vercel 프로젝트의 **Production → Secret**에 저장합니다. 새 운영 배포부터 서버 API가 값을 읽습니다. 로컬에서 실제 API 호출을 시험할 때는 개발 서버 프로세스에 키를 전달할 수 있습니다. Git에는 빈 변수명만 둡니다.

| 서버 환경변수 | 용도 |
| --- | --- |
| `YOUTUBE_DATA_API_KEY` | 공개 여부·라이선스·재생 시간 확인. Google Cloud에서 YouTube Data API v3를 사용 설정하고 이 API로 키를 제한합니다. |
| `GEMINI_API_KEY` | Google AI Studio에서 발급한 키로 영상에 표시된 TAB을 판독합니다. |
| `OPENAI_API_KEY` | 선택한 5초 이내 구간의 TAB을 GPT-6.2 Sol `max`로 판독합니다. |
| `GUITAR_STUDY_AUTHORIZED_VIDEO_IDS` | 권리자로부터 전체 악보를 재사용할 수 있다는 허락을 별도로 확인한 영상 ID 목록입니다. |

키를 비워 두어도 수록곡과 원본 영상의 구간 반복을 이용할 수 있습니다. [Google AI Studio](https://aistudio.google.com/apikey) · [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com)

## 놀이터 온라인 기록

100m 온라인 TOP10은 **Notion과 분리된 Neon PostgreSQL**에 저장합니다. 비로그인 이용자의 익명 쿠키로 경기 시도를 발급하고, 완주 시 서버가 해당 규칙의 유효 입력 이력으로 기록을 재계산합니다. 검증과 잠정 TOP10 진입을 통과한 뒤 **등록 / Register**를 한 번 누르면 DB 트랜잭션에서 최신 순위와 해당 브라우저의 기존 최고를 다시 확인해 저장합니다. 자동 시연·리플레이는 등록 대상이 아닙니다. 현재 `sprint-v2`는 별도 순위표를 사용하며 기존 v1 기록은 보존합니다. 기존 DB를 사용할 때는 [v2 보드 추가 절차](docs/PREVIEW.md#온라인-top10과-neon-연결)를 확인합니다.

- 공개 순위에는 이름·닉네임, 국적, 0.01초 기록, 서버 등록일시와 순위만 제공합니다. 첫 기록·역대 최고 갱신·동점은 서버가 확정하며, 게임 안의 가상 경쟁 순위와 구분합니다.
- 서버 전용 `PLAYGROUND_LEADERBOARD_ENABLED`, `PLAYGROUND_DATABASE_URL`, `PLAYGROUND_SIGNING_SECRET`을 사용합니다. 연결 문자열은 DB 소유자 대신 게임 전용 역할을 사용하고, 비밀값을 `NEXT_PUBLIC_`·Git·페이지 props에 넣지 않습니다. 기본 로컬 값은 비워 두며 기존 Notion 설정은 유지합니다.
- 미설정 상태에서는 미연결 안내와 함께 로컬 경기·리플레이·저장 없는 기록 미리보기를 제공합니다. 이 경기를 나중에 온라인 기록으로 소급 등록하지 않습니다. 미연결·정상 빈 순위·조회 실패·등록 성공을 구분합니다.
- 등록 IP는 공개 응답에 포함하지 않고 관리 목적으로만 보관합니다. 30일 만료 뒤 정리하는 정책이며, 운영 정기 삭제에는 별도 `CRON_SECRET`과 Cron 배포·실행 확인이 필요합니다. [비공개 정리 이력](docs/PREVIEW.md#cron-비공개-실행-이력)은 해당 SQL 적용 후 DB 실행 시각·성공 여부·삭제 건수만 저장합니다. 실제 DB 적용·배포 여부는 현재 상태 문서에서 확인합니다.

SQL·마이그레이션 적용 순서, 역할·환경변수·API·IP 보관은 [Neon 연결 안내](docs/PREVIEW.md#온라인-top10과-neon-연결)를 따릅니다. 개발용 연결과 Vercel 운영 연결·배포는 별도로 관리하며 현재 확인 범위는 [현재 상태](docs/CURRENT_STATE.md)에서 구분합니다.

## 야구 육성 로컬 개발

`/playground/baseball/career`·영문 경로는 선수 선택 → 육성/준비 → 직접 타격 → 결산으로 이어지는3경기·경기당2타석의 개발용 화면입니다. 새 선수만 미트·파워가 적용되는v2로 만들고 기존v1 선수·타석·저널·기록은 원래 규칙으로 유지합니다. 미트는40에서 시작해 훈련마다+2이며 접촉 보조와 파워 보정은 서버가 타석 입장 때 고정한 스냅샷으로 계산합니다. 기존10구·단독 타석의 기본 판정은 유지합니다.

선수 탭에서 복구 코드를 확인하고 최초 발급한 뒤, 기본 숨김 상태의 코드를 표시하거나 복사해 보관할 수 있습니다. 다른 브라우저에서는 선수 선택 화면에서 코드를 불러와 해당 선수만 이어갑니다. **코드는 선수1명의 제어 권한이므로 공유하지 않습니다.** 조회·교체·폐기는 원래 소유 브라우저만 가능하며 교체/폐기하면 이전 코드로 연결한 브라우저의 접근도 해제됩니다. 코드는 자동 만료되지 않지만 원 익명쿠키는30일이고, 원쿠키를 잃은 뒤 코드로 복원한 브라우저에는 코드 관리 권한이 생기지 않습니다.

복사는 Clipboard API → 기존 복사 방식 → 코드 표시·선택을 통한 수동 복사 순서로 지원합니다. 코드 원문은 저장 저널·URL·로그에 남기지 않습니다. v1/v2/복구 API·SQL 순서와 사용법은 [육성·복구 안내](docs/PREVIEW.md#야구-선수-세이브와-3경기-육성)를 따릅니다. 승인된 개발 DB에만 적용하며 새 환경변수·운영 연결·Notion/100m 변경은 없습니다. Production 저장 API는 DB 초기화 전에503을 반환합니다. 실행 근거와 새 기능의 실제 휴대폰 미검수 범위는 [현재 상태](docs/CURRENT_STATE.md)에만 기록합니다.

## 주요 경로

| 경로 | 역할 |
| --- | --- |
| `pages/index.js` | 새 메인·대표 프로젝트의 정적 페이지 생성 |
| `pages/projects.js` | 검색·분야 필터·최근 시작 순/이름순 정렬이 있는 전체 목록 |
| `pages/playground/` | 헤더 놀이터 → 게임 선택 → 100m 경기·큰 플레이 화면과 조작 연습. 비교·자동 시연은 개발용 |
| `lib/playground-*.mjs`, `components/playground/` | 달리기 규칙·선수·리플레이·관절·테마 HUD·음향·온라인 기록 등록과 로컬 미리보기 |
| `pages/api/playground/sprint/`, `lib/server/` | 게임 시도 발급·완주 검증·TOP10 조회/등록·만료 IP 정리와 서버 전용 Neon 접근 |
| `db/playground-sprint.sql`, `db/migrations/` | Neon 전용 역할·비공개 스키마·등록 함수와 IP 보관·역대 최고 마이그레이션 |
| `pages/archive.js` | 이전 홈 보관본, 검색엔진 수집 제외 |
| `pages/preview.js` | 같은 디자인을 확인하는 별도 미리보기, 무설정에서만 예시 사용 |
| `lib/notion.mjs` | Notion 데이터 소스 탐색·조회·오류 처리 |
| `lib/portfolio-preview.mjs` | 공개 실데이터 로더·미리보기 로더·카드 정규화·대표작 선정 |
| `lib/portfolio-catalog.mjs` | 목록 검색·분야·정렬 처리 |
| `lib/portfolio-i18n.mjs`, `lib/portfolio-messages.mjs` | 한영 경로와 공통 화면 문구 |
| `components/portfolio/` | 공통 Shell·홈·프로젝트 카드 |
| `config/portfolio-brand.js` | A·B·C 브랜드 선택과 테마별 로고·파비콘. [전환 방법](docs/PREVIEW.md#로고와-파비콘-전환) |
| `scripts/generate-favicons.mjs` | 개발·빌드 전 활성 브랜드의 기본 ICO와 검색용 PNG 동기화 |
| `lib/portfolio-seo.mjs`, `pages/robots.txt.js`, `pages/sitemap.xml.js` | 사이트명 구조화 데이터와 한영 공개 경로의 수집 안내 |
| `components/projects/project-item.js` | 이전 프로젝트 카드 소스 보존, 현재 목록에서는 사용하지 않음 |
| `components/animation.js` | 브라우저에서만 로드하는 Lottie 애니메이션 |
| `components/layout.js` | 헤더·푸터·방문 및 성능 측정 |
| `styles/portfolio-preview.module.css` | 새 메인·목록·미리보기의 공유 디자인 |
| `styles/portfolio-catalog.module.css` | 전체 목록의 탐색 UI |
| `styles/globals.css` | Tailwind와 이전 화면의 공통 스타일 |
| `tests/notion.test.mjs` | 모의 응답을 사용하는 조회 테스트 |
| `pages/gallery.js` | 메모리에만 저장되는 게시판 데모 |
| `pages/about-me.js` | 자기소개 초안 |

## 홈 애니메이션 오류

기존 Lottie는 `navigator` 유무로 브라우저를 판별합니다. Node.js 22에는 `navigator`가 있지만 `document`는 없어 서버에서 모듈을 직접 불러오면 `document is not defined`가 발생할 수 있습니다. `components/animation.js`에서는 `next/dynamic`의 `ssr: false`로 브라우저에서만 로드합니다. 페이지나 서버 실행 경로에 `react-lottie-player`의 직접 import를 다시 추가하지 않습니다.
