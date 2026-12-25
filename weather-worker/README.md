# 셈셈 날씨 준비 (직접 할 일)

키·비밀번호는 채팅에 보내지 말 것. 키는 클라우드플레어 '비밀값' 칸에만 직접 붙여넣기.
사이트 메뉴 이름은 조금 다를 수 있음.

## 1. 기상청 키 받기 (공공데이터포털)
1. data.go.kr 접속 → 로그인 (없으면 회원가입)
2. 검색창에 `기상청_단기예보 조회서비스` 검색
3. 결과에서 '오픈 API' 쪽 `기상청_단기예보 조회서비스` 열기
4. `활용신청` 버튼 누르기
5. 활용목적: 앱 개발 선택, 내용은 "셈셈 하루 화면 날씨 표시" 정도
6. 상세기능: `단기예보조회` 체크 (나머지는 선택)
7. 이용허락범위 내용 읽고 동의 → 신청 (자동승인)
8. 마이페이지 → 데이터활용 → Open API → 활용신청 현황 → 방금 신청한 항목 열기
9. `일반 인증키(Decoding)` 확인만 해 두기 (복사는 3단계에서)
   - 막 받은 키는 바로 안 될 수 있음. 안 되면 몇 시간 뒤 다시

## 2. 중계 서버 만들기 (클라우드플레어, 무료)
1. dash.cloudflare.com 접속 → 회원가입 (무료 요금제)
2. 왼쪽 메뉴 `Workers & Pages` (또는 `Compute`) → `Create`
3. `Worker` 고르기 (Hello World 시작)
4. 이름: `semsem-weather` → `Deploy`
5. `Edit code` → 왼쪽 코드 모두 지우기
6. `worker.js` 내용 전부 붙여넣기 (파일: semsem/weather-1226/worker.js) → `Deploy`

## 3. 키 넣기 (여기에만)
1. 워커 화면 → `Settings` → `Variables and Secrets` → `Add`
2. Type: `Secret` (Text 아님)
3. Variable name: `KMA_KEY`
4. Value: 1단계의 `일반 인증키(Decoding)` 붙여넣기
5. `Deploy` (또는 Save)

## 4. 기록 끄기
1. 워커 `Settings` → `Observability` (Logs)
2. `Workers Logs` 꺼져 있는지 확인, 켜져 있으면 끄기

## 5. 주소 알려 주기
1. 워커 화면 위쪽 주소 복사: `https://semsem-weather.(내 이름).workers.dev`
2. 이 주소만 채팅으로 보내기 (주소는 비밀 아님, 키는 보내지 말 것)
