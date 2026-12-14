# PokeDB — Pokémon Champions (Reg M-C) 배틀 통계 & 샘플 노트

포켓몬 랭크배틀을 위한 샘플 저장, 정보 검색 용도를 위해 만든 웹 서비스입니다.

- **배포 주소 (JCloud):** http://s.jedutools.io:21159
- **대상 시즌:** Pokémon Champions Regulation M-C (2026.09.09 ~ 2026.12.02)

---

## 주요 기능

- **실시간 배틀 통계 조회:** 싱글(BSS) / 더블(VGC) 룰 전환, 사용률·기대승률(GXE)·이름순 정렬, 실시간 검색, 파트너 포켓몬 클릭 이동
- **계정 인증 및 북마크:** Firebase Authentication 기반 아이디·비밀번호 회원가입/로그인/로그아웃 및 관심 포켓몬 북마크
- **포켓몬별 배틀 메모장 (Firestore CRUD):**
  - 메모 등록 · 조회 · 수정 · 삭제 (새로고침 및 재로그인 후 유지)
  - **입력 규칙:** 제목 2~40자, 본문 5~300자 제한 및 동일 포켓몬 내 중복 제목 등록 방지
  - **확정(잠금) 규칙:** `작성중(draft)` 메모를 `확정(confirmed)`으로 전환하면 잠금 해제 전까지 수정·삭제 불가
  - **공개 범위:** 공개 메모는 다른 사용자도 열람 가능하며, 비공개 메모는 본인만 조회 가능

---

## 적용한 디자인 패턴 (9종)

| 분류 | 패턴 | 구현 위치 | 역할 |
| :--- | :--- | :--- | :--- |
| 생성 | **Singleton** | `src/patterns/singleton/FirebaseManager.ts` | Firebase 앱과 Auth 인스턴스가 중복 초기화되지 않도록 단일 인스턴스로 관리 |
| 생성 | **Factory Method** | `src/patterns/factory-method/StatChartFactory.tsx` | 기술·지닌물건·특성·성격·파트너 상세 차트 위젯 5종 생성 로직 캡슐화 |
| 생성 | **Abstract Factory** | `src/patterns/abstract-factory/BattleRuleUIFactory.tsx` | 싱글/더블 룰 선택에 따라 헤더 배너와 순위 배지 스타일을 일관되게 생성 |
| 생성 | **Builder** | `src/patterns/builder/PokemonStatBuilder.ts` | 16개 필드로 구성된 `PokemonStat` 객체를 역할별 단계로 조립하고 필수값 누락 검증 |
| 구조 | **Adapter** | `src/patterns/adapter/PokemonDataAdapter.ts` | Smogon·PokéAPI의 서로 다른 응답 형식을 내부 도메인 모델·한국어·전국 도감 번호로 변환 |
| 구조 | **Proxy** | `src/patterns/proxy/PokemonApiProxy.ts` | 원격 API 응답 메모리 캐싱 및 30마리 단위 지연 로딩 제어 |
| 구조 | **Facade** | `src/patterns/facade/PokemonServiceFacade.ts` | `App.tsx`가 인증·상태·데이터 조회·정렬을 단일 창구로 호출하도록 단순화 |
| 행동 | **Strategy** | `src/patterns/strategy/` | 사용률순·기대승률순·이름순 정렬 기준을 런타임에 교체 |
| 행동 | **Observer** | `src/patterns/observer/AppStateSubject.ts` | 로그인 상태 및 북마크 변경 시 구독 중인 UI 컴포넌트에 자동 반영 |

---

## Firebase 구조 및 Security Rules

- **Authentication:** 이메일/비밀번호 로그인 방식을 사용하며, 사용자가 입력한 아이디를 내부 도메인 이메일 형태로 매핑해 처리합니다.
- **Firestore 컬렉션 (`battleNotes/{noteId}`):**
  - `ownerId` (string): 작성자 UID
  - `ownerName` (string): 작성자 아이디
  - `pokemonName` / `pokemonKoName` (string): 포켓몬 영문명·한글명
  - `rule` (`'single' | 'double'`): 배틀 룰
  - `title` (string, 2~40자), `content` (string, 5~300자)
  - `status` (`'draft' | 'confirmed'`): 작성중 / 확정(잠금) 상태
  - `isPublic` (boolean): 공개 여부
  - `createdAt`, `updatedAt` (Timestamp)
- **보안 규칙 (`firestore.rules`):** 저장소 루트의 `firestore.rules`와 동일한 규칙이 Firebase 콘솔에 배포되어 있습니다.

---

## 로컬 실행 및 테스트 방법

### 1. 환경 변수 설정
프로젝트 루트에 `.env` 파일을 만들고 본인 Firebase 프로젝트의 웹 앱 설정값을 채웁니다.

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 2. 실행 및 검증 명령어

```bash
# 패키지 설치
npm install

# 로컬 개발 서버 실행
npm run dev

# 핵심 규칙 자동화 테스트 실행 (Vitest)
npm test

# 프로덕션 빌드 (TypeScript 타입 검사 + Vite 번들링)
npm run build
```

---

## 기능 확인 순서

- **권장 확인 흐름:**
  1. `http://s.jedutools.io:21159` 접속 후 싱글/더블 전환, 정렬, 포켓몬 검색 및 상세 정보 확인
  2. 계정 A로 로그인 후 배틀 메모 등록(공개 체크) → `F5` 새로고침 및 로그아웃 후 재로그인 시 데이터 유지 확인
  3. 메모 **확정(잠금)** 클릭 후 수정·삭제 제한 안내 확인 → **잠금 해제** 후 정상 수정·삭제 확인
  4. 로그아웃 후 상세 화면 하단 `Firebase Security Rules 권한 거절 검증 도구`로 비로그인 쓰기 거절 확인
  5. 계정 B로 로그인 후 계정 A의 공개 메모 조회 및 타인 수정 시도 거절 확인 *(테스트 계정 정보는 LMS 제출란에 별도 기재)*