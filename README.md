# semsem

흑백 하루 일정표. 폰으로 기록하고, 영수증으로 뽑아 다꾸하기.

- 열기: https://zerozerolab.github.io/semsem/
- 홈 화면에 추가하면 앱처럼 쓸 수 있어요. (아이폰: 사파리 공유 → 홈 화면에 추가)

## 데이터

- 회원가입, 서버 없음. 모든 기록은 **내 폰(브라우저)에만** 저장돼요.
- 다른 기기로 옮기거나 백업하려면 ⚙ 관리 → 백업 파일 저장 / 불러오기.
- 브라우저 데이터를 지우면 기록도 지워지니, 가끔 백업해 두세요.

## 라이선스

- 앱 코드·디자인·아이콘: © 2026 zerozerolab. All rights reserved. 허락 없이 복제·수정·재배포·판매 금지 (LICENSE)
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) v1.3.9, Copyright (c) 2021 Kil Hyung-jin, SIL Open Font License 1.1 (fonts/Pretendard-LICENSE.txt). 공식 배포 파일을 수정 없이 사용.

## 고치는 사람을 위한 메모

- 코드는 `js/` 폴더에 기능별로 나뉘어 있어요. 지도는 `js/core.js` 맨 위에 있어요.
  `i18n`(언어) → `core`(데이터·저장) → `views`(네 화면) → `edit`(입력·끌기) → `print`(인쇄) → `manage`(관리·백업) → `main`(시작)
- 언어: 한국어·영어·일본어. 화면 글은 한국어 문장이 그대로 열쇠이고, 번역은 `js/i18n.js`에 있어요. 한국어 문장을 바꾸면 그 파일의 같은 문장도 같이 바꿔 주세요.
- 사용법 그림: `howto/언어-번호.webp` (한·영·일 4장씩).
- 기능 목록: `FEATURES.md`
- 테스트: `sh tests/run_all.sh .` (파이썬 playwright 필요)
  - 기능 테스트가 오류 없이 끝나는지, 그리고 화면·인쇄 결과가 `tests/golden_base.json`과 같은지 비교해요.
  - 일부러 겉모습을 바꾼 뒤에는 `python3 tests/golden.py . --save tests/golden_base.json`으로 기준을 새로 저장하세요.
- 올릴 때마다 `sw.js`의 `semsem-v숫자`를 하나 올려 주세요.
