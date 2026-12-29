/* semsem — 언어 (한국어 · English · 日本語)
   원칙: 한국어 문장이 그대로 열쇠. _t('한국어') → 고른 언어 문장(없으면 한국어 그대로).
   {0} {1} 자리에 값이 들어감. 언어를 바꾸면 저장하고 새로 고침(모든 글을 처음부터 다시 그림).
   저장: semsem.lang = ko | en | ja (없으면 폰 언어로 정함: 한국어→ko, 일본어→ja, 나머지→en) */
const LANGS = ['ko', 'en', 'ja'];
const LANG = (() => {
  try {
    const v = localStorage.getItem('semsem.lang');
    if (LANGS.includes(v)) return v;
  } catch (_) {}
  const n = String(
    (navigator.languages && navigator.languages[0]) || navigator.language || 'ko'
  ).toLowerCase();
  return n.startsWith('ko') ? 'ko' : n.startsWith('ja') ? 'ja' : 'en';
})();
const setLang = l => {
  if (!LANGS.includes(l)) return;
  try {
    localStorage.setItem('semsem.lang', l);
  } catch (_) {}
  if (l !== LANG) location.reload();
};
/* [영어, 일본어] */
const TR = {
  /* 머리·탭·공통 */
  오늘: ['Today', '今日'],
  관리: ['Settings', '設定'],
  하루: ['Day', '1日'],
  시계: ['Clock', '時計'],
  주간: ['Week', '週'],
  한달: ['Month', '月'],
  '이전 주': ['Previous week', '前の週'],
  '다음 주': ['Next week', '次の週'],
  '이전 달': ['Previous month', '前の月'],
  '다음 달': ['Next month', '次の月'],
  '지난 주': ['Last week', '先週'],
  추가하기: ['Add', '追加'],
  '완료 기록': ['Done log', '完了の記録'],
  '중요 일정': ['Key events', '大事な予定'],
  '되돌리기': ['Undo', '元に戻す'],
  '옮김': ['Moved', '移動しました'],
  '한달에 표시': ['Show in month', '月に表示'],
  '없음': ['None', 'なし'],
  '{0}개': ['{0}', '{0}件'],
  '접기': ['Less', '閉じる'],
  '{0}까지': ['until {0}', '{0}まで'],
  '하루 화면에서 옮기기': ['Move it in the day view', '日の画面で移動'],
  달력: ['Calendar', 'カレンダー'],
  '적어 둔 일정 없음': ['No events written', '予定なし'],
  마침: ['End', '終了'],
  '그날 일정 보기·적기': ['View or add events for the day', 'その日の予定を見る・追加'],
  '고치기': ['Edit', '編集'],
  '더 적을 수 없음': ['No more room', 'これ以上追加できません'],
  '끝나는 날이 시작 날보다 앞': ['End date is before start', '終了日が開始日より前'],
  '날짜 없음': ['Date needed', '日付がありません'],
  '일정 · 할 일': ['Plan · To-do', '予定 · やること'],
  일정: ['Plans', '予定'],
  '할 일': ['To-dos', 'やること'],
  완료율: ['Done', '達成率'],
  '오늘 남음': ['Left today', '今日の残り'],
  영수증: ['Receipt', 'レシート'],
  '쉬는 날': ['Day off', '休みの日'],
  완료: ['Done', '完了'],
  삭제: ['Delete', '削除'],
  닫기: ['Close', '閉じる'],
  저장: ['Save', '保存'],
  '한 번 더': ['Tap again', 'もう一度'],
  '저장 안 됨': ['Not saved', '保存できません'],
  '앱을 닫으면 방금 적은 내용이 사라질 수 있음. 관리 → 백업 저장 누르기': [
    'Recent entries may be lost when you close the app. Tap Settings → Save backup.',
    'アプリを閉じると直前の内容が消えることがあります。設定 → バックアップ保存を押す'
  ],
  /* 입력 창 */
  추가: ['Add', '追加'],
  수정: ['Edit', '編集'],
  종류: ['Type', '種類'],
  제목: ['Title', 'タイトル'],
  '무엇을 할까요?': ['What will you do?', '何をしますか？'],
  '중요 표시': ['Mark important', '重要マーク'],
  '작은 점': ['Dot', '小さな点'],
  '선 별': ['Outline star', '白い星'],
  '검은 별': ['Solid star', '黒い星'],
  '이날 메모': ['Note for this day', 'この日のメモ'],
  '★ 중요': ['★ Important', '★ 重要'],
  중요: ['Important', '重要'],
  메모: ['Note', 'メモ'],
  시작: ['Start', '開始'],
  종료: ['End', '終了'],
  시각: ['Time', '時刻'],
  날짜: ['Date', '日付'],
  '시작 시각': ['Start time', '開始時刻'],
  '시작 시': ['Start hour', '開始（時）'],
  '시작 분': ['Start minute', '開始（分）'],
  '종료 시각': ['End time', '終了時刻'],
  '종료 시': ['End hour', '終了（時）'],
  '종료 분': ['End minute', '終了（分）'],
  반복: ['Repeat', '繰り返し'],
  '반복 기간': ['Repeat until', '繰り返し期間'],
  계속: ['Forever', 'ずっと'],
  날짜까지: ['Until date', '日付まで'],
  '반복 끝나는 날': ['Repeat end date', '繰り返しの終了日'],
  '반복 끝나는 날이 시작 날짜보다 빠름': ['End date is before the start date', '終了日が開始日より前'],
  '안 함': ['None', 'なし'],
  매일: ['Daily', '毎日'],
  평일: ['Weekdays', '平日'],
  주말: ['Weekends', '週末'],
  매주: ['Weekly', '毎週'],
  카테고리: ['Categories', 'カテゴリ'],
  '어느 일정 안의 할 일?': ['Inside which plan?', 'どの予定の中のやること？'],
  '없음 (시각으로)': ['None (by time)', 'なし（時刻で）'],
  '이 일정의 세부 할 일': ['To-dos in this plan', 'この予定のやること'],
  '세부 할 일 추가': ['Add a to-do', 'やることを追加'],
  '아직 없어요': ['None yet', 'まだありません'],
  '이날부터 반복 끝내기': ['End repeat from this day', 'この日から繰り返しを終了'],
  '한 번 더 누르면 이날부터 모두 지워요': [
    'Tap again to delete from this day on',
    'もう一度押すとこの日以降を削除します'
  ],
  '제목을 입력해 주세요': ['Please enter a title', 'タイトルを入力してください'],
  '날짜와 시각을 정해 주세요': ['Please set a date and time', '日付と時刻を決めてください'],
  '종료가 시작보다 늦어야 해요': ['End must be after start', '終了は開始より後にしてください'],
  /* 카테고리 */
  '이름은 바로 고치고, 왼쪽 무늬를 누르면 무늬가 바뀌어요': [
    'Edit names directly. Tap the pattern on the left to change it.',
    '名前はそのまま編集できます。左の模様を押すと模様が変わります。'
  ],
  '+ 카테고리 추가': ['+ Add category', '+ カテゴリを追加'],
  기본: ['Default', '基本'],
  분류: ['Category', '分類'],
  '이름 없음': ['Untitled', '名前なし'],
  '새 카테고리': ['New category', '新しいカテゴリ'],
  이름: ['Name', '名前'],
  '{0} 무늬 바꾸기': ['Change pattern of {0}', '{0}の模様を変える'],
  /* 끌기 */
  '새 일정 {0}–{1}': ['New plan {0}–{1}', '新しい予定 {0}–{1}'],
  '할 일로 · {0} {1}': ['To to-do · {0} {1}', 'やることへ · {0} {1}'],
  '일정으로 · {0} {1}–': ['To plan · {0} {1}–', '予定へ · {0} {1}–'],
  /* 하루·시계·주간·한달 */
  '수면 · {0}–{1} · {2}': ['Sleep · {0}–{1} · {2}', '睡眠 · {0}–{1} · {2}'],
  '취침 · {0}': ['Bedtime · {0}', '就寝 · {0}'],
  접기: ['Collapse', 'たたむ'],
  펴기: ['Expand', '開く'],
  '24시간 원형 일정': ['24-hour clock of plans', '24時間の円形スケジュール'],
  '{0} 외 {1}': ['{0} +{1}', '{0} 他{1}'],
  '{0} 외 {1}': ['{0} +{1}', '{0} 他{1}'],
  ' · 오늘': [' · Today', ' · 今日'],
  '비어 있는 하루': ['Nothing planned', '予定のない1日'],
  '{0}일 할 일 추가': ['Add to-do on {0}', '{0}日にやることを追加'],
  '일정 {0}개': ['{0} plans', '予定 {0}件'],
  '이번 주 메모': ['Note for this week', '今週のメモ'],
  '이번 주에 남길 말': ['A note for this week', '今週ひとこと'],
  '덤프 {0}': ['Dump {0}', 'とりあえず {0}'],
  '생각나는 할 일을 일단 적어 두세요': [
    'Jot down to-dos as they come to mind',
    '思いついたやることをとりあえず書いておきましょう'
  ],
  '덤프에 적기': ['Jot it down', 'とりあえず書く'],
  적기: ['Add', '追加'],
  '모두 보기': ['Show all', 'すべて表示'],
  '다 함': ['All done', '全部済'],
  남음: ['Left', '残り'],
  예정: ['Upcoming', '予定'],
  함: ['Done', 'した'],
  없음: ['None', 'なし'],
  '이번 달 많이 한 것': ['Most done this month', '今月よくしたこと'],
  '이번 달에 세 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요': [
    'Plans and to-dos you do often this month will show up here.',
    '今月よくした予定・やることがここに表示されます'
  ],
  '{0} 할 일 {1}/{2}': ['{0} to-dos {1}/{2}', '{0} やること {1}/{2}'],
  '{0} {1} 쉬는 날': ['{0} {1} day off', '{0} {1} 休みの日'],
  /* 영수증·인쇄 */
  '발행 {0}': ['Issued {0}', '発行 {0}'],
  '{0}건': ['{0}', '{0}件'],
  수면: ['Sleep', '睡眠'],
  오전: ['Morning', '午前'],
  오후: ['Afternoon', '午後'],
  '저녁|구간': ['Evening', '夜'],
  저녁: ['Dinner', '夕ごはん'],
  '안 함|트래커': ['Missed', 'してない'],
  '기록 없음': ['Nothing recorded', '記録なし'],
  요일별: ['By day', '曜日別'],
  주별: ['By week', '週別'],
  '{0}주': ['Wk {0}', '{0}週'],
  지우기: ['Delete', '消す'],
  '중요한 일 적기': ['Add an important event', '大事なことを書く'],
  '반복 할 일': ['Repeated to-dos', '繰り返しのやること'],

  '오늘 한 줄': ['One line for today', '今日のひとこと'],
  '적은 일정이 없어요': ['No plans written', '予定はありません'],
  '일정 {0}': ['Plans {0}', '予定 {0}'],
  '한 일 {0}': ['Done {0}', 'したこと {0}'],
  '못 한 일 {0}': ['Not done {0}', 'できなかったこと {0}'],
  모양: ['Style', 'スタイル'],
  막대: ['Bars', 'バー'],
  목록: ['List', 'リスト'],
  '요일별 보기': ['By-day view', '曜日別の表示'],
  타임라인: ['Timeline', 'タイムライン'],
  '한 일 정리': ['Done list', 'したこと'],
  며칠: ['Days', '日数'],
  며칠치: ['Number of days', '日数'],
  '1일': ['1 day', '1日'],
  '2일': ['2 days', '2日'],
  '3일': ['3 days', '3日'],
  '{0}일 · ': ['{0} days · ', '{0}日分 · '],
  용지: ['Paper', '用紙'],
  다이어리: ['Diary', '手帳'],
  '다이어리 크기': ['Diary size', '手帳サイズ'],
  인쇄하기: ['Print', '印刷'],
  '이미지 저장': ['Save image', '画像を保存'],
  '인쇄 창이 안 뜨면 이미지 저장 → 사진 앱에서 프린트': [
    'If the print dialog doesn’t open, save the image and print it from Photos.',
    '印刷画面が出ないときは、画像を保存して写真アプリから印刷してください'
  ],
  '인쇄 창에서 이 방향을 고르세요': [
    'Choose this orientation in the print dialog',
    '印刷画面でこの向きを選んでください'
  ],
  '세로로 인쇄': ['Print portrait', '縦向きで印刷'],
  '가로로 인쇄': ['Print landscape', '横向きで印刷'],
  '긴 날은 나눔': ['long days split', '長い日は分割'],
  '{0}%까지 줄임': ['shrunk to {0}%', '{0}%まで縮小'],
  그대로: ['actual size', 'そのまま'],
  '{0}장 · {1} · 점선대로 오리기': ['{0} pg · {1} · cut on dotted lines', '{0}枚 · {1} · 点線に沿って切る'],
  '{0}mm 용지 폭에 맞춤': ['fit to {0}mm paper', '{0}mm幅の用紙に合わせる'],
  '{0}장 · {1}cm씩 나눔 · 점선대로 오리기': [
    '{0} pg · {1}cm strips · cut on dotted lines',
    '{0}枚 · {1}cmずつ分割 · 点線に沿って切る'
  ],
  '{0} 이미지 {1}': ['{0} image {1}', '{0} 画像 {1}'],
  /* 관리 */
  캘린더: ['Calendar', 'カレンダー'],
  '캘린더로 보내기': ['Send to calendar', 'カレンダーへ送る'],
  '로그인 없음. 누를 때만 옮김, 자동 동기화 아님': [
    'No login. Copies only when tapped, no auto sync.',
    'ログインなし。押した時だけ送信、自動同期なし'
  ],
  '이번 주': ['This week', '今週'],
  '이번 달': ['This month', '今月'],
  그날: ['That day', 'その日'],
  '하루 보기': ['Open day', '一日を見る'],
  '일정·할 일 없음': ['No plans or to-dos', '予定・やることなし'],
  '적은 일 없음': ['Nothing added', '追加なし'],
  '완료 취소': ['Mark as not done', '完了を取り消す'],
  '{0} 삭제': ['Delete {0}', '{0}を削除'],
  시간: ['Time', '時間'],
  '세부 할 일': ['To-dos', 'やること'],
  직접: ['Custom', '指定'],
  '애플 캘린더': ['Apple Calendar', 'Appleカレンダー'],
  '구글 캘린더': ['Google Calendar', 'Googleカレンダー'],
  '처음 한 번만': ['First time only', '初回のみ'],
  '아이폰 설정 → 앱 → 캘린더 → 캘린더 계정에 구글 추가': [
    'iPhone Settings → Apps → Calendar → Calendar Accounts → add Google',
    'iPhoneの設定 → アプリ → カレンダー → カレンダーアカウントにGoogleを追加'
  ],
  '모두 추가 누르고 구글 캘린더 고르기': [
    'Tap Add All and pick a Google calendar',
    '「すべて追加」を押してGoogleカレンダーを選ぶ'
  ],
  '컴퓨터는 calendar.google.com → 설정 → 가져오기': [
    'On a computer: calendar.google.com → Settings → Import',
    'パソコンは calendar.google.com → 設定 → インポート'
  ],
  받기: ['Get', '入手'],
  '캘린더 고르기': ['Pick calendars', 'カレンダーを選ぶ'],
  '파일로 가져오기': ['Import a file', 'ファイルから取り込む'],
  '캘린더에 넣기': ['Add to calendar', 'カレンダーに入れる'],
  '넣는 방법': ['How to add', '入れ方'],
  '캘린더에 넣기를 누르고 파일 열기': [
    'Tap Add to calendar, then open the file',
    '「カレンダーに入れる」を押してファイルを開く'
  ],
  '모두 추가 누르고 애플 캘린더 고르기': [
    'Tap Add All and pick an Apple calendar',
    '「すべて追加」を押してAppleカレンダーを選ぶ'
  ],
  '아이폰에 구글 추가': ['Add Google to iPhone', 'iPhoneにGoogleを追加'],
  '처음 한 번만 · 설정 → 앱 → 캘린더 → 캘린더 계정': [
    'First time only · Settings → Apps → Calendar → Calendar Accounts',
    '初回のみ · 設定 → アプリ → カレンダー → カレンダーアカウント'
  ],
  '단축어 받기': ['Get the shortcut', 'ショートカットを入手'],
  열기: ['Open', '開く'],
  '고른 일정 붙여넣기': ['Paste picked events', '選んだ予定を貼り付け'],
  '구글 캘린더 설정 → 내보내기 → 압축 풀기': [
    'Google Calendar Settings → Export → unzip',
    'Googleカレンダーの設定 → エクスポート → 解凍'
  ],
  '.ics 파일': ['.ics file', '.icsファイル'],
  고르기: ['Choose', '選ぶ'],
  '캘린더에서 가져오기': ['Import from calendar', 'カレンダーから取り込む'],
  붙여넣기: ['Paste', '貼り付け'],
  '여기에 붙여넣기': ['Paste here', 'ここに貼り付け'],
  '복사한 일정': ['Copied events', 'コピーした予定'],
  '셈셈에 넣기': ['Add to semsem', 'semsemに入れる'],
  '{0}개 넣기': ['Add {0}', '{0}件を入れる'],
  '모두 빼기': ['Clear all', 'すべて外す'],
  '모두 고르기': ['Select all', 'すべて選ぶ'],
  '방금 넣은 것 되돌리기': ['Undo', '取り消す'],
  '새 일정 {0}개': ['{0} new', '新しい予定 {0}件'],
  '할 일 {0}개': ['{0} to-dos', 'やること {0}件'],
  덤프: ['Dump', 'とりあえず'],
  '바뀐 일정 {0}개': ['{0} changed', '変更 {0}件'],
  '이미 있음 {0}개': ['{0} already added', '追加済み {0}件'],
  '종일 {0}개 제외': ['{0} all-day skipped', '終日 {0}件を除く'],
  '종일': ['All day', '終日'],
  /* 구글 캘린더 로그인 가져오기 */
  로그인: ['Sign in', 'ログイン'],
  '{0}개 넣음': ['{0} added', '{0}件を追加'],
  '제목 없음': ['Untitled', '無題'],
  '읽을 수 있는 일정 없음. 단축어로 복사했는지 확인': [
    'No readable events. Copy them with the shortcut first.',
    '読み取れる予定なし。ショートカットでコピーしたか確認'
  ],
  '캘린더 파일(.ics) 아님': ['Not a calendar file (.ics)', 'カレンダーファイル(.ics)ではありません'],
  '시작과 종료 날짜 확인': ['Check the start and end dates', '開始日と終了日を確認'],
  ' · 캘린더에서 가져온 {0}개 제외': [' · {0} from calendar excluded', ' · カレンダーからの{0}件を除く'],
  '일정 펴기': ['Show plans', '予定を開く'],
  '일정 접기': ['Hide plans', '予定を閉じる'],
  '보낼 일정 없음': ['No events to send', '送る予定なし'],
  표시: ['Show', '表示'],
  끄기: ['Off', 'オフ'],
  취침: ['Bedtime', '就寝'],
  기상: ['Wake', '起床'],
  '백업 · 다른 기기로 옮기기': ['Backup · Move', 'バックアップ · 移行'],
  '기록은 내 기기에만 저장돼요.': ['Saved only on this device.', '記録はこの端末にだけ保存。'],
  '저장해 두면 불러올 수 있어요.': ['Save a backup to restore it later.', '保存しておけば後で復元できます。'],
  '백업 저장': ['Save backup', 'バックアップ保存'],
  '백업 불러오기': ['Restore', '復元'],
  보내기: ['Send', '送る'],
  가져오기: ['Import', '取り込む'],
  합치기: ['Merge', '統合'],
  바꾸기: ['Replace', '置き換え'],
  '합치기는 지금 기록에 없는 것만 더하고, 바꾸기는 지금 기록을 지우고 파일로 바꿔요.': [
    'Merge adds only what’s missing. Replace erases your current records and uses the file instead.',
    '統合は今の記録にないものだけ追加し、置き換えは今の記録を消してファイルの内容にします。'
  ],
  '다른 기기로 옮기는 법': ['Moving to another device', '他の端末へ移す方法'],
  '서버를 쓰지 않아서 자동으로 맞춰지지는 않아요.': [
    'There’s no server, so devices don’t sync automatically.',
    'サーバーを使わないため、自動では同期されません。'
  ],
  데이터: ['Data', 'データ'],
  '처음 안내 다시 보기': ['Show the intro again', 'はじめの案内をもう一度見る'],

  '모두 지우기': ['Erase everything', 'すべて消去'],
  '한 번 더 누르면 모두 지워져요<small>되돌릴 수 없어요</small>': [
    'Tap again to erase everything<small>This can’t be undone</small>',
    'もう一度押すとすべて消えます<small>元に戻せません</small>'
  ],

  '한 번 더 누르면 바꿔요': ['Tap again to replace', 'もう一度押すと置き換えます'],
  '일정·할 일 {0}개 · 메모 {1}개': ['{0} plans & to-dos · {1} notes', '予定・やること {0}件 · メモ {1}件'],
  '{0} 저장됨': ['{0} saved', '{0} を保存しました'],
  '이 화면에서는 파일 저장이 막혀 있어요. 배포된 앱에서 다시 해 주세요.': [
    'Saving files is blocked here. Please try again in the installed app.',
    'この画面ではファイルを保存できません。公開中のアプリでもう一度お試しください。'
  ],
  '{0} · 일정·할 일 {1}개': ['{0} · {1} plans & to-dos', '{0} · 予定・やること {1}件'],
  '백업 파일이 아니에요. 백업 저장으로 만든 .json 파일을 골라 주세요.': [
    'This isn’t a backup file. Please choose a .json file made with Save backup.',
    'バックアップファイルではありません。バックアップ保存で作った .json ファイルを選んでください。'
  ],
  '읽을 수 없는 {0}개 빠짐': ['{0} unreadable, left out', '読めない{0}件を除外'],
  '합치기 안 됨 · 기록이 너무 많음': ['Not merged · Too many entries', '統合できません · 記録が多すぎます'],
  ' · 합쳤어요': [' · merged', ' · 統合しました'],
  '불러오기 안 됨 · 저장 공간이 찼거나 막힘. 지금 기록은 그대로': [
    'Not restored · Storage is full or blocked. Your current records are unchanged',
    '復元できません · 保存容量がいっぱいか、使えない状態。今の記録はそのまま'
  ],
  ' · 바꿨어요': [' · replaced', ' · 置き換えました'],
  백업: ['backup', 'backup'],
  '수면 시간': ['Sleep time', '睡眠時間'],
  이날만: ['This day only', 'この日だけ'],
  '{0} 밤 ~ {1} 아침만 바뀌어요. 다른 날은 그대로예요.': [
    'Only the night of {0} to the morning of {1} changes. Other days stay the same.',
    '{0}の夜〜{1}の朝だけ変わります。他の日はそのままです。'
  ],
  '{0} 밤만 바뀌어요. 다른 날은 그대로예요.': [
    'Only the night of {0} changes. Other days stay the same.',
    '{0}の夜だけ変わります。他の日はそのままです。'
  ],
  '매일 기본으로 쓰는 시간이에요.': ['The default time for every day.', '毎日の基本の時間です。'],
  언어: ['Language', '言語'],
  '사용법 보기': ['How to use', '使い方を見る'],
  사용법: ['How to use', '使い方'],
  '사용법 {0}': ['How-to {0}', '使い方 {0}'],
  '보내는 기기에서': ['On the sending device:', '送る端末で'],
  '→ 에어드롭·메일·메신저로 파일 보내기': [
    '→ send the file by AirDrop, email or messenger',
    '→ AirDrop・メール・メッセンジャーでファイルを送る'
  ],
  '받는 기기에서': ['On the receiving device:', '受け取る端末で'],
  /* 처음 안내 */
  'semsem 쓰기 전에': ['Before you start', 'はじめる前に'],
  '기록은 내 기기에만 저장돼요': ['Records stay on this device', '記録はこの端末にだけ保存されます'],
  '가끔 백업해 두세요': ['Back up now and then', 'ときどきバックアップを'],
  '알아두면 좋은 것': ['Good to know', '知っておくと便利'],
  '· 쉬는 날엔 도장! (주간에서 날짜를 길게 눌러요)': [
    '· Stamp your days off! (press and hold a date in Week)',
    '· 休みの日にはスタンプ！（週で日付を長押し）'
  ],
  시작하기: ['Get started', 'はじめる'],
  '홈 화면에 추가해 주세요': ['Add it to your home screen', 'ホーム画面に追加してください'],
  '지금 홈 화면 앱이에요': ['Already on your home screen', 'ホーム画面のアプリです'],
  '아이폰: 사파리 공유 → 홈 화면에 추가': [
    'iPhone: Safari Share → Add to Home Screen',
    'iPhone：Safariの共有 → ホーム画面に追加'
  ],
  '안드로이드: 크롬 메뉴(⋮) → 홈 화면에 추가': [
    'Android: Chrome menu (⋮) → Add to Home screen',
    'Android：Chromeのメニュー(⋮) → ホーム画面に追加'
  ],
  '아이폰 사파리로만 쓰면 7일 안 열었을 때 기록이 지워질 수 있어요.': [
    'iPhone Safari only: records may clear after 7 days unused.',
    'iPhoneのSafariだけだと7日開かないと記録が消えることも。'
  ],
  '가입 없이 쓰고, 나만 볼 수 있어요.': [
    'No sign-up, and only you can see it.',
    '登録なしで使えて、見られるのは自分だけ。'
  ],
  '관리(⚙︎) → 백업 저장. 앱을 지우면 기록도 지워져요.': [
    'Settings (⚙︎) → Save backup. Removing the app erases your records too.',
    '設定(⚙︎) → バックアップ保存。アプリを消すと記録も消えます。'
  ],
  '· 빈 곳을 눌러 적어요 (왼쪽은 일정, 오른쪽은 할 일)': [
    '· Tap an empty spot to add (left for plans, right for to-dos)',
    '· 空いた所を押して追加（左は予定、右はやること）'
  ],
  '· 일정을 추가할 때 세부 할 일도 같이 적을 수 있어요': [
    '· Add to-dos inside a plan while creating it',
    '· 予定を追加するとき、やることも一緒に書けます'
  ],
  '· 일정과 할 일을 길게 눌러 옮겨요 (덤프도!)': [
    '· Hold plans or to-dos to move them (dump too!)',
    '· 予定とやることは長押しで移動（とりあえずメモも！）'
  ],
  '· 하루에서 수면 시간을 눌러 취침·기상도 바꿀 수 있어요': [
    '· In Day, tap your sleep time to change bedtime and wake time',
    '· 1日画面で睡眠時間を押すと就寝・起床も変えられます'
  ],
  "· '영수증'을 눌러 뽑아서 다이어리에 붙여요": [
    '· Tap “Receipt”, print it, and stick it in your journal',
    '· 「レシート」を押して印刷し、手帳に貼りましょう'
  ],
  /* 예시 데이터 */
  '우표 사기': ['Buy stamps', '切手を買う'],
  '겨울 이불 꺼내기': ['Get out the winter duvet', '冬布団を出す'],
  '달력 주문': ['Order a calendar', 'カレンダー注文'],
  '출근 준비': ['Get ready for work', '出勤準備'],
  '도시락 싸기': ['Pack lunch', 'お弁当を作る'],
  회의: ['Meeting', '会議'],
  '자료 출력': ['Print handouts', '資料を印刷'],
  요가: ['Yoga', 'ヨガ'],
  '병원 예약': ['Clinic appointment', '病院の予約'],
  도서관: ['Library', '図書館'],
  '책 반납': ['Return books', '本を返す'],
  '새 책 빌리기': ['Borrow new books', '新しい本を借りる'],
  미용실: ['Hair salon', '美容院'],
  '친구 생일': ['Friend’s birthday', '友だちの誕生日'],
  '케이크 픽업': ['Pick up cake', 'ケーキを受け取る'],
  '카드 쓰기': ['Write a card', 'カードを書く'],
  '메모 정리': ['Tidy notes', 'メモの整理'],
  외근: ['Field work', '外回り'],
  '서류 제출': ['Submit papers', '書類の提出'],
  '커피 사기': ['Buy coffee', 'コーヒーを買う'],
  '동네 산책': ['Neighborhood walk', '近所の散歩'],
  브런치: ['Brunch', 'ブランチ'],
  '전시 보기': ['See an exhibition', '展示を見る'],
  '장 보기': ['Groceries', '買い物'],
  '두부 사기': ['Buy tofu', '豆腐を買う'],
  '주간 정리': ['Weekly wrap-up', '週のまとめ'],
  '다음 주 보기': ['Look at next week', '来週を見る'],
  '장갑 찾기': ['Find gloves', '手袋を探す'],
  답장하기: ['Reply to messages', '返信する'],
  세탁: ['Laundry', '洗濯'],
  '화분 물': ['Water plants', '植物に水'],
  '선물 포장': ['Wrap a gift', 'プレゼント包装'],
  '사진 인화': ['Print photos', '写真プリント'],
  분리배출: ['Recycling', 'ゴミの分別'],
  '펜 리필': ['Pen refill', 'ペンの替芯'],
  '이불 빨래': ['Wash bedding', '布団の洗濯'],
  '책상 정리': ['Tidy desk', '机の整理'],
  '방 청소': ['Clean room', '部屋の掃除'],
  '우산 챙기기': ['Take an umbrella', '傘を持つ'],
  '아침 산책': ['Morning walk', '朝の散歩'],
  '햇볕 쬐기': ['Get some sun', '日光を浴びる'],
  '카페 작업': ['Work at a café', 'カフェで作業'],
  '메일 답장': ['Answer email', 'メールの返信'],
  '사진 고르기': ['Pick photos', '写真を選ぶ'],
  '일정 정리': ['Sort schedule', '予定の整理'],
  꽃시장: ['Flower market', '花市場'],
  '유칼립투스 사기': ['Buy eucalyptus', 'ユーカリを買う'],
  '점심 약속': ['Lunch date', 'ランチの約束'],
  '예약 확인': ['Check reservation', '予約の確認'],
  '다이어리 꾸미기': ['Decorate journal', '手帳デコ'],
  '스티커 정리': ['Sort stickers', 'シールの整理'],
  '마테 고르기': ['Pick washi tape', 'マステを選ぶ'],
  '영수증 붙이기': ['Stick receipts', 'レシートを貼る'],
  우체국: ['Post office', '郵便局'],
  '엽서 부치기': ['Mail postcards', 'はがきを出す'],
  '영화 보기': ['Watch a movie', '映画を見る'],
  '내일 준비': ['Prep for tomorrow', '明日の準備'],
  '가방 챙기기': ['Pack bag', 'かばんの準備'],
  '알람 맞추기': ['Set the alarm', 'アラームをセット'],
  /* 쿼터 캘린더 */
  '{0} 쿼터 캘린더': ['{0} quarter calendar', '{0}年 四半期カレンダー'],
  '{0} 쿼터 캘린더 열기': ['Open {0} quarter calendar', '{0}年の四半期カレンダーを開く'],
  '+ 눌러 첫 항목 추가': ['Tap + to add the first item', '＋で最初の項目を追加'],
  '한 해': ['Year', '1年'],
  '{0}분기': ['Q{0}', '第{0}四半期'],
  '이 분기에 없음': ['Nothing this quarter', 'この四半期はなし'],
  '이번 분기 마감': ['Due this quarter', 'この四半期の締切'],
  마감: ['Due', '締切'],
  '마감 비우기': ['Clear due date', '締切を消す'],
  항목: ['Item', '項目'],
  '새 항목': ['New item', '新しい項目'],
  '항목 이름': ['Item name', '項目名'],
  '{0} 시작 · {1}일째': ['{0} start · day {1}', '{0}開始 · {1}日目'],
  매달: ['Monthly', '毎月'],
  '{0}달마다': ['Every {0} mo', '{0}か月ごと'],
  '{0}개까지': ['Up to {0}', '{0}件まで'],
  '이름 없음|알림': ['No name', '名前なし'],
  '시작 없음': ['No start date', '開始日なし'],
  '{0}년 날짜만': ['Dates in {0} only', '{0}年の日付のみ'],
  '마감이 시작보다 앞': ['Due is before start', '締切が開始より前'],
  비타민: ['Vitamins', 'ビタミン'],
  /* 다음 둘은 홍보 이미지용 예시에만 씀 */ '물 마시기': ['Drink water', '水を飲む'],
  '일기 쓰기': ['Write diary', '日記を書く'],
  '영어 단어': ['English words', '英単語']
};
const _t = (s, ...a) => {
  const r = LANG === 'ko' ? s.split('|')[0] : ((TR[s] || [])[LANG === 'en' ? 0 : 1] ?? s);
  return a.length ? r.replace(/\{(\d)\}/g, (_, i) => a[i]) : r;
};
/* 날짜 글씨 */
const WDS = {
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ja: ['日', '月', '火', '水', '木', '金', '土']
}[LANG];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  MONL_EN = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
const WDL_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const D_ = {
  wdl: d =>
    LANG === 'en'
      ? WDL_EN[d.getDay()]
      : LANG === 'ja'
        ? `${WDS[d.getDay()]}曜日`
        : `${WDS[d.getDay()]}요일` /* 토요일 */,
  md: (m, dd) =>
    LANG === 'en'
      ? `${MON_EN[m]} ${dd}`
      : LANG === 'ja'
        ? `${m + 1}月${dd}日`
        : `${m + 1}월 ${dd}일` /* 11월 28일 */,
  full: d =>
    LANG === 'en'
      ? `${WDS[d.getDay()]}, ${MON_EN[d.getMonth()]} ${d.getDate()}`
      : LANG === 'ja'
        ? `${d.getMonth() + 1}月${d.getDate()}日(${WDS[d.getDay()]})`
        : `${d.getMonth() + 1}월 ${d.getDate()}일 ${WDS[d.getDay()]}요일`,
  ym: (y, m) =>
    LANG === 'en' ? `${MONL_EN[m]} ${y}` : LANG === 'ja' ? `${y}年${m + 1}月` : `${y}년 ${m + 1}월`,
  mon: m => (LANG === 'en' ? MON_EN[m] : LANG === 'ja' ? `${m + 1}月` : `${m + 1}월`),
  day: dd => (LANG === 'en' ? String(dd) : LANG === 'ja' ? `${dd}日` : `${dd}일`),
  dur: (h, m) =>
    LANG === 'en'
      ? `${h}h${m ? ` ${m}m` : ''}`
      : LANG === 'ja'
        ? `${h}時間${m ? `${m}分` : ''}`
        : `${h}시간${m ? ` ${m}분` : ''}`
};
/* index.html에 적힌 한국어(글·placeholder·aria-label·title)를 한 번에 바꿈 */
function applyLang(root) {
  if (LANG === 'ko') return;
  document.documentElement.lang = LANG;
  const w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const s = n.nodeValue,
      k = s.trim();
    if (k && TR[k]) n.nodeValue = s.replace(k, _t(k));
  }
  (root || document).querySelectorAll('[placeholder],[aria-label],[title]').forEach(el =>
    ['placeholder', 'aria-label', 'title'].forEach(a => {
      const v = el.getAttribute(a);
      if (v && TR[v]) el.setAttribute(a, _t(v));
    })
  );
  if (TR[document.title]) document.title = _t(document.title);
}
/* 자주 쓰는 말(목록 안에서 t라는 이름이 겹치지 않게 미리 만들어 둠) */
const T_DONE = _t('완료'),
  T_UNDO = _t('완료 취소'),
  T_NOT = _t('안 함|트래커'),
  T_DEL = n => _t('{0} 삭제', n);
/* 글꼴: 일본어는 한자·가나를 일본 글꼴로(한국 글꼴로 나오면 한자 모양이 다름) */
const PF =
  LANG === 'ja'
    ? '"Pretendard Variable","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",system-ui,sans-serif'
    : '"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
