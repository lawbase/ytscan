# ytscan — YouTube Data API v3 연결판

브라우저가 Google API를 직접 호출하지 않고, 로컬 Node 서버가 API 키를 환경변수에서 읽어 대신 호출합니다. 따라서 키가 HTML·JavaScript·브라우저 개발자 도구에 포함되지 않습니다.

## 1. Google Cloud 설정

1. [Google Cloud Console](https://console.cloud.google.com/)에서 새 프로젝트를 만들거나 기존 프로젝트를 선택합니다.
2. **API 및 서비스 → 라이브러리**에서 **YouTube Data API v3**를 검색해 **사용**을 누릅니다.
3. **API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키**를 선택합니다.
4. 생성된 키에서 **API 제한사항**을 `키 제한`으로 바꾸고 **YouTube Data API v3**만 선택합니다.
5. 이 프로젝트는 로컬 서버에서 키를 사용합니다. 고정 공인 IP가 있는 배포 서버라면 **애플리케이션 제한사항 → IP 주소**도 설정하세요. 일반 가정용 로컬 개발 환경은 공인 IP가 바뀔 수 있어 IP 제한이 곤란할 수 있습니다. 그래도 API 제한은 반드시 권장합니다.

> 브라우저 직접 호출 방식이라면 HTTP 리퍼러 제한을 사용해야 하지만, 키가 사용자에게 보입니다. 이 프로젝트의 서버 프록시 방식이 우선 권장됩니다. `.env`는 Git에 커밋하지 마세요.

## 2. 로컬 실행

Node.js 18 이상만 필요하며 별도 패키지 설치가 없습니다.

```bash
cp .env.example .env
```

`.env`를 열어 값을 바꿉니다.

```dotenv
YOUTUBE_API_KEY=발급받은_실제_키
PORT=3000
```

실행:

```bash
npm start
```

브라우저에서 <http://localhost:3000>을 엽니다. `index.html`을 파일로 직접 열면 `/api` 서버가 없어 동작하지 않습니다.

## 실제 동작 범위

- 키워드로 채널 또는 영상 검색
- 채널 구독자·총 조회수·영상 수 표시
- 영상 조회수·좋아요·댓글·재생시간 표시
- 채널 상세에서 업로드 재생목록 기반 최신 영상 표시
- 다음/이전 페이지, 5분 서버 메모리 캐시
- 키 미설정, 잘못된 키, API 미활성화, 쿼터 초과 오류 표시

YouTube Data API는 공식적인 예상 수익 값을 제공하지 않으므로 수익·꿀통 지수는 실제 API 연결 화면에서 제외했습니다. 구독자 수, 좋아요 수 등은 채널/영상 설정에 따라 비공개이거나 없을 수 있습니다.

## 쿼터 주의사항

Google은 쿼터 정책을 변경할 수 있으므로 [공식 쿼터 계산기](https://developers.google.com/youtube/v3/determine_quota_cost)와 Cloud Console의 할당량 화면을 기준으로 확인하세요. 2026년 6월 공식 문서 기준으로 `search.list`는 별도 일일 100회 버킷에서 호출당 1회로 계산되고, `channels.list`, `videos.list`, `playlistItems.list`는 일반 일일 10,000 단위 버킷에서 각각 1단위입니다. 다음 페이지 요청도 새 검색 호출입니다. 잘못된 요청도 최소 1단위를 소비할 수 있습니다.

- 이 앱의 검색 1회: `search.list` 1회 + 상세 정보 list 1회
- 채널 상세 1회: `channels.list` + `playlistItems.list` + `videos.list`, 일반 버킷 합계 약 3단위
- 동일 요청은 서버에서 5분 캐시해 반복 호출을 줄입니다.
- 공개 데이터 조회만 하므로 OAuth 2.0은 필요 없습니다. 내 채널 관리나 비공개 데이터 접근을 추가할 때는 OAuth 2.0이 필요합니다.

## 배포 시

HTTPS 뒤에서 Node 서버를 실행하고 호스팅 서비스의 비밀 환경변수에 `YOUTUBE_API_KEY`를 등록하세요. 공개 저장소, 프런트엔드 코드, 빌드 산출물에 키를 넣지 마세요. 고정 egress IP를 제공하는 서버라면 그 IP와 YouTube Data API v3 제한을 함께 적용하는 것이 가장 안전합니다.

공식 문서: [시작하기](https://developers.google.com/youtube/v3/getting-started) · [API 참조](https://developers.google.com/youtube/v3/docs) · [API 키 제한](https://cloud.google.com/api-keys/docs/add-restrictions-api-keys)
