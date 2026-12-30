# 개발 안내

셈셈을 처음 고치는 사람을 위한 글. 무엇이 어떻게 동작해야 하는지는 [FEATURES.md](FEATURES.md)에 있음.

## 한눈에

- 빌드 도구 없음. `index.html` + `styles.css` + `js/` 그대로가 앱. 서버·로그인·외부 연결 없음.
- `main`에 올라간 파일이 그대로 깃허브 페이지에 나감. 올리기 전에 시험을 모두 통과할 것.
- 켜 보기: 앱 폴더에서 `python3 -m http.server 8000` → `http://localhost:8000`

## 파일

`index.html`이 아래 순서로 불러옴. 모듈이 아니라 보통 `<script>`라서 **모든 파일이 같은 전역 이름을 같이 씀**: 이름이 겹치면 안 되고, 불러오는 순서를 바꾸면 안 됨.

| 파일 | 하는 일 |
| --- | --- |
| `js/i18n.js` | 한·영·일 번역표(`TR`)와 `_t()`, 날짜 글씨(`D_`), 기기 설정 읽고 쓰기(`getPref`·`setPref`) |
| `js/core.js` | 날짜 도구, 반복 만들기, 읽은 값 정리(`cleanAll`), 저장(`save`·`saveSlp`), 여러 탭 합치기, 되돌리기 |
| `js/views.js` | 네 화면 그리기: 하루(`renderTL`), 시계(`renderClock`), 주간(`renderWeekView`), 한달(`renderMonth`). 한달 그날 창과 주간·한달 끌기, 자판이 뜰 때 창 자리(`kb…`) |
| `js/datepick.js` | 날짜 고르는 흰 달력(`dpOpen`). 앱의 날짜 칸은 모두 이것을 씀: 버튼에 `data-dpf="입력 칸 id"`를 붙이면 누를 때 뜨고, 고르면 그 입력 칸 값이 바뀌고 `change`가 남. 기기 기본 달력(`input type=date`)은 바탕색을 웹에서 못 바꿔서 안 씀 |
| `js/quarter.js` | 쿼터 캘린더 창(한달 큰 제목을 누르면 뜸) |
| `js/edit.js` | 일정·할 일 적고 고치는 창, 하루 화면 끌어서 옮기기, 분류 편집, 모두 지우기 |
| `js/print.js` | 영수증: 내용(`rcLines`) → 그리기(`drawReceipt`), 눕힌 한 해 그림(`yearH`), A4 배치(`packA4`·`a4Pages`), 영수증 창(`showReceipt`) |
| `js/manage.js` | 관리 창, 백업, 처음 안내, 인쇄·이미지 저장, 쉬는 날 도장, 수면 창 |
| `js/ics.js` · `js/calin.js` | 캘린더로 보내기(.ics) · 캘린더에서 가져오기 |
| `js/main.js` | 처음 그리기, 1분마다 새로 고침, 오프라인 캐시 등록 |

그 밖: `sw.js` 오프라인 캐시 · `howto/` 사용법 그림(언어마다 4장) · `semsem-calendar.shortcut` 아이폰 단축어 · `tests/` 시험.

화면을 바꾸는 순서는 늘 같음: 전역 값(`items` 등)을 고침 → `save()` → `render()`.

## 저장 모양

모두 이 기기의 `localStorage`. **이미 쓰는 사람의 기록이 들어 있으니 열쇠 이름과 모양을 바꾸지 말 것.** 칸을 더할 때는 없어도 읽히게 하고, `cleanAll`(core.js)에 검사를 같이 넣음. 여러 탭 합치기(`mixAll`)와 백업 합치기에도 새 칸을 더해야 함.

`daytl.v8` — 기록 전부(JSON 하나)

| 칸 | 모양 |
| --- | --- |
| `items` | 일정·할 일 `{ id, type: 'ev'\|'td', date: 'YYYY-MM-DD', start, end, title, cat, done, parent }`. 시각은 0시부터 몇 분인지. `parent`는 딸린 일정의 id. 있을 때만: `star` 중요, `mo` 한달에 표시, `sid` 반복 규칙, `cal` 캘린더에서 가져옴, `row` 일정 안의 줄, `ord` 그날 할 일 순서 |
| `series` | 반복 규칙 `{ sid, type, title, start, end, cat, star, r: 'd'\|'wd'\|'we'\|'w', from, until, skip: [날짜] }`. 90일치를 `items`로 미리 만들어 둠. 요일을 여러 개 고른 것은 아래 "요일 여러 개 반복" |
| `inbox` | 덤프 `{ id, title, done }` |
| `dmemos` · `memos` | 날짜별 메모 · 주간 메모(그 주 월요일 날짜) |
| `mevs` · `mrng` | 한달에 바로 적은 하루 일정 `{ 날짜: [글] }` · 여러 날 일정 `{ s, e, t }` |
| `qcal` | 쿼터 캘린더 `{ id, n, s, e, m, r, c }`. `e`는 다음 해여도 됨. `c`(색 번호)는 화면에 안 그리지만 저장은 그대로 |
| `cats` · `rest` · `sample` · `view` | 분류 · 쉬는 날 `{ 날짜: true }` · 예시인지 · 옛 버전이 쓰던 보던 화면 |

**요일 여러 개 반복** — 새 칸이나 새 값이 없음. 고른 요일마다 `r: 'w'` 규칙을 하나씩 두고 `sid`의 점(`.`) 앞을 같게 해서 묶음.

```
월·수·금을 2026-12-02(수)에 적으면
{ sid: 'abc',            r: 'w', from: '2026-12-02', … }   첫 요일
{ sid: 'abc.2026-12-04', r: 'w', from: '2026-12-04', … }   점 뒤는 그 요일이 시작한 날
{ sid: 'abc.2026-12-07', r: 'w', from: '2026-12-07', … }
```

- 요일은 전처럼 `from`의 요일. 그래서 이 묶음을 모르는 옛 버전도 요일마다 따로인 매주 반복으로 그대로 읽고, 이어 만들고, 다시 저장함(옛 버전에서 고치면 그 요일만 바뀜). `r`에 새 값을 넣으면 옛 버전의 `cleanAll`이 규칙을 통째로 버리니 넣지 말 것.
- 묶음에서 지금 쓰는 요일은 가장 늦게까지 이어지는 규칙들(`srLive`). 뺀 요일은 지우지 않고 `until`을 하루라도 더 일찍 끝냄: 지우면 옛 백업을 합칠 때 되살아남.
- 고치기는 `itSeries`·`srTurn`(edit.js), 지금 값 읽기는 `repOf`(core.js), 백업 합치기는 `bkApply`의 `mates`(manage.js).
- 다른 판(앱스토어판 등)으로 옮길 때도 같은 모양으로 저장할 것. 묶음을 모르는 판에서도 기록은 안 사라지고 요일마다 따로 고쳐질 뿐임.

`daytl.slp` — 수면 시간 `{ mode: 'fold'|'off', bed, wake, days: { 날짜: { bed, wake } } }`

작은 설정(없으면 기본값): `semsem.lang` 언어 · `semsem.imp` 중요 표시 모양 · `semsem.view` 보던 화면 · `semsem.intro` 처음 안내 봄 · `semsem.sc` 단축어 받음 · `daytl.wev` 주간 일정 펴기 · 영수증: `daytl.rcz2` 용지, `daytl.rdi` 다이어리 크기, `daytl.rcf` 하루 모양, `daytl.rwk` 주간 모양, `daytl.rmp` 한달 일정 모양, `daytl.ryf` 한 해 모양, `daytl.rdn` 며칠치.

백업 파일은 위 기록에 `app: 'daytl'`, `v: 1`, `exported`, `slp`를 더한 JSON. 옛 백업도 계속 읽혀야 함.

## 시험

```sh
python3 -m pip install playwright==1.66.1 && python3 -m playwright install chromium
python3 tests/ci_check.py
```

깃허브에 올리면 같은 시험이 저절로 돌아감(`.github/workflows/test.yml`). 하나라도 틀리면 빨간 X. 다른 크롬을 쓰려면 `CHROME=/경로`.

겉모습이 바뀌면 안 되는 고침이면 앞뒤를 비교:

```sh
python3 tests/golden.py <고치기 전 폴더> --save /tmp/before.json
python3 tests/golden.py . --check /tmp/before.json
```

새 기능에는 `ci_check.py`에 `t_…` 함수를 하나 만들고 맨 아래 목록에 넣음. 예시 데이터는 `tests/sample.js`(지어낸 것만).

## 올리기

1. 버전 숫자를 하나 올림. `sw.js`의 `CACHE`와 `index.html`의 `?v=` 열두 곳이 늘 같은 숫자여야 함: `sed -i 's/semsem-v47/semsem-v48/; s/?v=47/?v=48/' sw.js index.html`. 안 올리면 쓰던 기기에서 새 파일과 옛 파일이 섞여 화면이 깨질 수 있음(깃허브 페이지의 파일은 브라우저가 10분 동안 들고 있음).
2. 앱 파일을 더하거나 뺐으면 `sw.js`의 `FILES`와 `index.html`도 고침.
3. 동작을 바꿨으면 FEATURES.md도 고침.
4. 시험을 모두 통과하면 `main`에 올림. 다음에 앱을 열 때 새 버전이 됨.

## 조심할 것

- 사람이 적은 글을 화면에 넣을 때는 꼭 `esc()`. `index.html`의 보안 설정(CSP)이 밖으로 나가는 연결과 끼워 넣은 스크립트를 막고 있으니 풀지 말 것.
- 화면에 나오는 한국어는 `_t('…')`로 쓰고 `TR`에 영어·일본어를 넣음. 한국어 문장이 곧 열쇠.
- 영수증은 검정과 흰색만(감열지에는 회색이 안 찍힘). 이름은 자르지 않고 줄을 바꿈.
- 화면은 아이폰 사파리와 홈 화면 앱이 기준. 자판·끌기를 고치면 실제 기기로도 볼 것(시험은 크롬으로 돌아감).
- 한달 달력의 클래스(`fr-r2`, `gr-pp`, `bd-u2`, `lg-n` …)는 모양을 정한 꼬리표이고 늘 같이 붙음. 규칙끼리 순서와 세기에 기대고 있어서 한 묶음으로 다룰 것.
- 공휴일(`HOL`, views.js)은 해마다 새로 넣어야 함.
