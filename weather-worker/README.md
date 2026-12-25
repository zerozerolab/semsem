# 셈셈 날씨 준비 (직접 할 일)

키·비밀번호는 채팅에 보내지 말 것. 기상청 키는 클라우드플레어 '비밀값' 칸에만 직접 붙여넣기.
사이트 메뉴 이름은 조금 다를 수 있음. 막히면 그 화면을 캡처해서 보내기.

## 1. 기상청 키 받기 (공공데이터포털)
1. data.go.kr 접속 → 로그인 (없으면 회원가입)
2. 검색창에 `기상청_단기예보 조회서비스` 검색
3. 결과에서 '오픈 API' 쪽 `기상청_단기예보 조회서비스` 열기
4. `활용신청` 버튼 누르기
5. 활용목적: 앱 개발 선택, 내용은 "셈셈 하루 화면 날씨 표시" 정도
6. 상세기능: `단기예보조회` 체크 (나머지는 선택)
7. 이용허락범위 내용 읽고 동의 → 신청 (자동승인)
8. 마이페이지 → 데이터활용 → Open API → 활용신청 현황 → 방금 신청한 항목 열기
9. `일반 인증키(Decoding)` 확인만 해 두기 (붙여넣기는 5단계에서)
   - 막 받은 키는 바로 안 될 수 있음. 안 되면 몇 시간 뒤 다시

## 2. 클라우드플레어 가입 (무료)
1. dash.cloudflare.com 접속 → 회원가입 (Free 요금제)
2. 이메일 인증까지 끝내기

## 3. 날씨 저장 칸(KV) 만들기 ← 호출 수 지키기 1번
1. 왼쪽 메뉴 `Storage & databases` → `Workers KV`
2. `Create` (또는 Create instance / Create namespace)
3. 이름: `semsem-weather-cache` → 만들기
4. 목록에 생긴 줄의 `ID` (긴 영문·숫자) 복사
5. 이 ID를 채팅으로 보내기 (ID는 비밀 아님)
6. Claude가 설정 파일에 ID를 넣고 "준비됐어요"라고 할 때까지 기다리기

## 4. 중계 서버 만들기 (깃허브에서 바로 올리기) ← 횟수 제한 2번이 여기서 켜짐
1. 왼쪽 메뉴 `Workers & Pages` (또는 `Compute`) → `Create application`
2. `Import a repository` (GitHub) 고르기
3. 깃허브 연결 창이 뜨면 → 클라우드플레어 앱 설치
   - 저장소 선택은 `Only select repositories` → `zerozerolab/semsem`만
4. 저장소 목록에서 `semsem` 고르기
5. 설정 칸 채우기
   - Project name(Worker 이름): `semsem-weather` (꼭 이대로)
   - Production branch: `claude/project-thread-3acsnc` (앱 배포 때 `main`으로 바꿈)
   - Root directory (Advanced settings 안에 있을 수 있음): `weather-worker`
   - Build command: 비워 두기
   - Deploy command: `npx wrangler deploy`
6. `Save and Deploy` (또는 Create and deploy) → 빌드 끝날 때까지 기다리기
   - 빨간 실패가 뜨면 그 화면 캡처해서 보내기

## 5. 기상청 키 넣기 (여기에만)
1. 만든 `semsem-weather` 열기 → `Settings` → `Variables and Secrets` → `Add`
2. Type: `Secret` (Text 아님)
3. Variable name: `KMA_KEY`
4. Value: 1단계의 `일반 인증키(Decoding)` 붙여넣기
5. `Deploy` (또는 Save)

## 6. 기록 꺼졌는지 확인
1. `semsem-weather` → `Settings` → `Observability` (Logs)
2. `Workers Logs`가 꺼져 있으면 끝 (설정 파일에서 꺼 둠). 켜져 있으면 끄기

## 7. 주소 알려 주기
1. `semsem-weather` 화면 위쪽 주소 복사: `https://semsem-weather.(내 이름).workers.dev`
2. 이 주소만 채팅으로 보내기 (주소는 비밀 아님, 키는 보내지 말 것)

## 참고: 호출 수 지키기
- 같은 5km 칸 예보는 KV에 저장해 두고 하루 동안 재사용 → 기상청에는 칸마다 하루 1~2번만 물음
- 같은 접속당 1분 20번 넘으면 막음, 기상청에 새로 묻는 건 지역마다 1분 60번까지
- 저장하는 건 칸별 공개 예보뿐. IP·위치는 저장 안 함
