# 💣 과제 폭탄 (assignment-reminder)

확인할 때까지 **필사적으로** 알려주는 안드로이드 과제 리마인더 앱입니다. (Expo SDK 58 / React Native, TypeScript)

## 알림 규칙

| 마감까지 | 동작 |
|---|---|
| 7일·3일·1일·12시간·6시간·3시간 전 | 단계마다 알림 |
| 확인 안 하면 | 1일 넘게 남았을 땐 4시간마다, 6시간 넘게는 2시간마다, 그 이후는 30분마다 다시 알림. 3번 넘게 무시하면 2연타 |
| **2시간 전 ~ 마감** (설정에서 30분~6시간, 1~15분 간격으로 변경) | 💣 **알람 폭탄: 3분마다** 알람 소리(알람 볼륨)로 울리고, 밀어서 지울 수 없음 |
| 15분 전 | 🚨 최종 경고 |
| 마감 후 | 3시간 동안 30분마다, 그 뒤로 24시간까지 3시간마다 |

알림 버튼
- ✅ **완료**: 그 과제 알림 전부 멈춤 (폭탄을 멈추는 유일한 방법)
- 👀 **확인**: 다음 단계까지 조용히 (폭탄 구간에선 효과 없음)
- ⏰ **1시간 뒤**: 미루기 (마감 2시간 전 폭탄 구간으로는 못 미룸)

앱이 꺼져 있어도 울리도록 전체 알림 계획을 계산해 두고, 안드로이드 예약 한도 안에서 가까운 것부터 최대 400개를 걸어 둡니다(롤링 예약). 앱을 열 때와 백그라운드 작업(expo-background-task, 약 30분 간격, 시스템이 늦출 수 있음)에서 빈 자리를 다시 채워요. 절전 예외는 플레이 제한 권한(REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)을 쓰지 않고 설정 화면으로 안내합니다.

## 기능
- 과목별 그룹, 기본 마감 시각 설정 → 과목의 **“+ 과제”** 한 번이면 지난 과제의 1주 뒤 같은 시각으로 자동 생성
- 과제를 눌러 마감 변경 (날짜/시간 선택, -1일 -1시간 +1시간 +1일 +1주 버튼)
- **JSON 가져오기** (파일 선택 또는 붙여넣기). 양식은 `sample-import.json` 참고
- **AI 프롬프트 복사**: Claude·ChatGPT에 강의계획서/캘린더를 넣고 프롬프트를 붙여넣으면 위 JSON이 나옴
- 과제별 **제출 링크** → 알림의 “📤 제출하러 가기” 버튼
- 매주 반복 과제 한 번에 만들기, 과목별/마감순 보기, 완료·삭제 실행 취소, 당겨서 새로고침
- **AI 과제 도우미** (선택): 설정에 내 OpenAI API 키를 넣으면 앱 안에서 과제 질문, 말로 과제 추가. 키는 SecureStore, 기본 모델 `gpt-6-luna`(설정에서 변경)
- **AI 변환 프롬프트**: `AI_PROMPT.md` (파일·캘린더·말로 알려준 일정 → 앱 JSON). AI 답변을 통째로 붙여넣어도 JSON만 골라 가져옴
- “밤에는 조용히” 옵션 (기본 꺼짐, 켜면 0~8시 일반 알림을 아침으로 미룸, 폭탄은 예외)
- 다크 모드, 설정(테스트 알림, 권한 상태, JSON 백업, 데이터 삭제, 개인정보처리방침)
- 첫 실행 **튜토리얼** (권한 설정까지 따라하기), 오른쪽 위 “가이드”로 다시 보기

## ⚡ 가장 쉬운 설치: GitHub 릴리스

폰 브라우저에서 아래 링크를 열면 최신 APK가 바로 받아져요. PC가 필요 없어요.

**https://github.com/alwaysful/assignment-reminder/releases/latest/download/assignment-bomb.apk**

1. 받은 파일 열기 → "출처를 알 수 없는 앱 설치" 허용
2. 갤럭시는 설치할 때만 설정 → 보안 및 개인정보 보호 → **보안 위험 자동 차단** 끄기
3. 앱을 열고 튜토리얼에서 "동의하고 계속"

자세한 내용은 **`과제폭탄_설치가이드.pdf`**(QR 포함), 앱 사용법은 **`과제폭탄_사용가이드.pdf`**를 보세요. 둘 다 첫 페이지가 한 장 요약이에요. Claude·ChatGPT에게 설치나 과제 등록을 도와 달라고 할 때는 **[`AI_GUIDE.md`](AI_GUIDE.md)**를 같이 주세요.

### 다른 방법: bat 파일로 직접 빌드

| 파일 | 하는 일 |
|---|---|
| `1_폰에설치_APK만들기.bat` | Expo 클라우드(EAS)에서 APK 빌드 → QR/링크로 설치 (Node.js + Expo 계정 필요) |
| `2_USB로바로설치.bat` | USB 연결된 폰에 바로 설치 (Android Studio 필요) |
| `3_플레이스토어용_빌드.bat` | 플레이 업로드용 .aab 빌드 |

bat으로 만든 APK와 릴리스 APK는 서명이 달라서 덮어 설치가 안 돼요. 바꿀 때는 백업 → 삭제 → 설치 → 가져오기 순서로 하세요.

### 개발자: 자동 빌드

Actions → **Android APK** → Run workflow(또는 `v*` 태그 푸시)를 실행하면 APK가 최신 릴리스에 올라가요. 배포 전에는 **Android smoke test**(Android 16·17 에뮬레이터 자동 진행)를 통과시키세요.

## 폰에서 실행해 보기 (직접 명령어로)

```powershell
cd C:\mynodejs\assignment-reminder
npm install
```

**A. 개발 빌드 (권장, 알람 소리·버튼까지 실제와 동일)**
1. 폰에서 개발자 옵션 → USB 디버깅 켜고 PC에 연결, PC에 Android Studio(SDK) 설치
2. `npx expo run:android`

**B. 클라우드 빌드 (Android Studio 없이 APK 받기)**
1. https://expo.dev 가입 → `npx eas-cli@latest login`
2. `npx eas-cli@latest build -p android --profile preview` → 나온 링크로 APK 설치

**C. Expo Go로 빠르게 화면만 보기**: `npx expo start` 후 Expo Go 앱으로 QR 스캔. 로컬 알림은 되지만 폭탄 전용 알람 소리는 개발 빌드에서만 나요.

## 테스트
```powershell
npm run typecheck   # 타입 검사
npm test            # 알림 스케줄 로직 테스트 (3분 간격 폭탄 등)
```

## 구글 플레이 출시
1. [Play Console](https://play.google.com/console) 개발자 계정 등록 (1회 $25)
2. `npx eas-cli@latest build -p android --profile production` → `.aab` 파일 생성
3. Play Console에서 앱 만들기 (문구: `STORE_LISTING.md`, 아이콘: `store/icon-512.png`, 개인정보처리방침: `PRIVACY.md` 를 공개 페이지로 올려 URL 입력) → `.aab` 업로드, 스토어 등록정보·개인정보처리방침 URL·데이터 보안 양식 작성 (이 앱은 데이터를 폰 밖으로 보내지 않음)
4. **개인 계정은 프로덕션 출시 전에 테스터 12명 이상으로 14일 비공개 테스트**를 거쳐야 해요
5. 권한 메모: 정확한 알람은 `SCHEDULE_EXACT_ALARM`(사용자가 설정에서 허용)만 씁니다. 플레이가 알람/캘린더 앱에만 허용하는 `USE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT` 는 일부러 막아뒀어요.
6. 패키지 이름 `com.alwaysful.assignmentbomb` 은 `app.json` 에서 출시 전에 바꿀 수 있어요 (출시 후엔 변경 불가).

## 폴더 구조
```
App.tsx                 메인 화면
src/scheduler.ts        알림 단계·간격·폭탄 로직 (순수 함수, 테스트 대상)
src/notifications.ts    예약 알림, 채널, 버튼 처리
src/model.ts            과목/과제 데이터 구조
src/storage.ts          폰 저장소 (AsyncStorage)
src/importer.ts         JSON 가져오기
src/aiPrompt.ts         AI 변환 프롬프트
src/ui/                 과목·과제·가져오기 창, 튜토리얼
assets/sounds/bomb.wav  폭탄 알람 소리
```

## 다음 단계 (계획)
PC의 AI(Claude 등)가 과제를 대신 넣고 고칠 수 있게 PC 연동(동기화 서버 + API/MCP). 데이터 처리(`model.ts`, `importer.ts`)는 화면과 분리돼 있어서 그대로 재사용할 수 있어요.
