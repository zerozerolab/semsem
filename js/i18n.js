/* semsem — 언어 (한국어 · English · 日本語)
   원칙: 한국어 문장이 그대로 열쇠. _t('한국어') → 고른 언어 문장(없으면 한국어 그대로).
   {0} {1} 자리에 값이 들어감. 언어를 바꾸면 저장하고 새로 고침(모든 글을 처음부터 다시 그림).
   저장: semsem.lang = ko | en | ja (없으면 폰 언어로 정함: 한국어→ko, 일본어→ja, 나머지→en) */
/* 기기마다 기억하는 작은 설정(언어·용지·모양 등). 저장소가 막힌 브라우저에서는 읽으면 null, 쓰면 조용히 넘어감 */
const getPref = k => {
  try {
    return localStorage.getItem(k);
  } catch (_) {
    return null;
  }
};
const setPref = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch (_) {}
};
const LANGS = ['ko', 'en', 'ja'];
const LANG = (() => {
  const v = getPref('semsem.lang');
  if (LANGS.includes(v)) return v;
  const n = String(
    (navigator.languages && navigator.languages[0]) || navigator.language || 'ko'
  ).toLowerCase();
  return n.startsWith('ko') ? 'ko' : n.startsWith('ja') ? 'ja' : 'en';
})();
const setLang = l => {
  if (!LANGS.includes(l)) return;
  setPref('semsem.lang', l);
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
  '이전 해': ['Previous year', '前の年'],
  '다음 해': ['Next year', '次の年'],
  '지난 주': ['Last week', '先週'],
  추가하기: ['Add', '追加'],
  '완료 기록': ['Done log', '完了の記録'],
  '중요 일정': ['Key events', '大事な予定'],
  '되돌리기': ['Undo', '元に戻す'],
  '옮김': ['Moved', '移動しました'],
  '날짜순': ['By date', '日付順'],
  '한달에 표시': ['Show in month', '月に表示'],
  '{0}개': ['{0}', '{0}件'],
  '{0}까지': ['until {0}', '{0}まで'],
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
  /* 관리 창 묶음 제목 */
  화면: ['Display', '表示'],
  기록: ['Data', 'データ'],
  '작은 점': ['Dot', '小さな点'],
  '선 별': ['Outline star', '白い星'],
  '검은 별': ['Solid star', '黒い星'],
  '이날 메모': ['Note for this day', 'この日のメモ'],
  메모: ['Note', 'メモ'],
  시작: ['Start', '開始'],
  종료: ['End', '終了'],
  시각: ['Time', '時刻'],
  날짜: ['Date', '日付'],
  '시간 미정': ['No time', '時間なし'],
  미정: ['None', 'なし'],
  '오늘 {0}': ['Today {0}', '今日 {0}'],
  '이날 {0}': ['This day {0}', 'この日 {0}'],
  '오늘 할 일 적기': ['Add for today', '今日のやることを書く'],
  '이날 할 일 적기': ['Add for this day', 'この日のやることを書く'],
  '시간을 안 정한 할 일을 적어 두세요': ['To-dos without a time go here', '時間を決めていないやることを書いておきます'],
  지움: ['Deleted', '削除しました'],
  '오늘로 · {0}': ['To today · {0}', '今日へ · {0}'],
  '이날로 · {0}': ['To this day · {0}', 'この日へ · {0}'],
  '덤프로 · {0}': ['To dump · {0}', 'とりあえずへ · {0}'],
  '시작 시각': ['Start time', '開始時刻'],
  '시작 시': ['Start hour', '開始（時）'],
  '시작 분': ['Start minute', '開始（分）'],
  '종료 시각': ['End time', '終了時刻'],
  '종료 시': ['End hour', '終了（時）'],
  '종료 분': ['End minute', '終了（分）'],
  '오전|시각': ['AM', '午前'],
  '오후|시각': ['PM', '午後'],
  '{0} {1}, 누르면 {2}': ['{0} {1}, tap for {2}', '{0} {1}、押すと{2}'],
  반복: ['Repeat', '繰り返し'],
  '반복할 요일': ['Repeat on', '繰り返す曜日'],
  '·|요일 사이': [', ', '・'],
  계속: ['Forever', 'ずっと'],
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
  그림: ['Picture', '図'],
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
  '24시간 원형 일정': ['24-hour clock of plans', '24時間の円形スケジュール'],
  '{0} 외 {1}': ['{0} +{1}', '{0} 他{1}'],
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
  '모두 완료': ['All done', 'すべて完了'],
  함: ['Done', 'した'],
  없음: ['None', 'なし'],
  '이번 달 많이 한 것': ['Most done this month', '今月よくしたこと'],
  '이번 달에 세 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요': [
    'Plans and to-dos you do often this month will show up here.',
    '今月よくした予定・やることがここに表示されます'
  ],
  '{0} 할 일 {1}/{2}': ['{0} to-dos {1}/{2}', '{0} やること {1}/{2}'],
  '{0} {1} 쉬는 날': ['{0} {1} day off', '{0} {1} 休みの日'],
  /* 새해 첫날 포춘쿠키. 영어·일본어는 길어서 두 줄 */
  포춘쿠키: ['Fortune cookie', 'フォーチュンクッキー'],
  '27년은 뜻밖의 행운이 찾아와요': ['In 2027,\nunexpected luck finds you', '2027年は\n思いがけない幸運が訪れます'],
  '27년은 들어오는 돈이 늘어나요': ['In 2027,\nmore money comes your way', '2027年は\n入ってくるお金が増えます'],
  '27년은 기대하지 않은 돈이 생겨요': ['In 2027,\nsurprise money turns up', '2027年は\n思わぬお金が入ります'],
  '27년은 웃을 일이 많아져요': ['In 2027,\nthere is more to smile about', '2027年は\n笑うことが増えます'],
  '27년은 걱정하던 일이 잘 지나가요': ['In 2027,\nyour worries work out fine', '2027年は\n心配ごとが無事に片づきます'],
  '27년은 오래 준비한 일이 결실을 맺어요': ['In 2027,\nlong preparation pays off', '2027年は\n長い準備が実を結びます'],
  '27년은 귀인을 만나요': ['In 2027,\na helping hand finds you', '2027年は\n助けてくれる人に出会います'],
  '27년은 몸과 마음이 건강해져요': ['In 2027,\nbody and mind grow strong', '2027年は\n心も体も元気になります'],
  '27년은 막혔던 일이 풀려요': ['In 2027,\nwhat was stuck moves again', '2027年は\n滞っていたことが進みます'],
  '27년은 기다리던 기회가 와요': ['In 2027,\nthe chance you want arrives', '2027年は\n待っていたチャンスが来ます'],
  '27년은 반가운 소식이 도착해요': ['In 2027,\ngood news arrives', '2027年は\nうれしい知らせが届きます'],
  '27년은 시작한 일을 끝까지 해내요': ['In 2027,\nyou finish what you start', '2027年は\n始めたことをやり遂げます'],
  '27년은 가고 싶던 곳에 가요': ['In 2027,\nyou go where you want to go', '2027年は\n行きたかった場所に行きます'],
  '27년은 고민하던 답을 찾아요': ['In 2027,\nyou find your answer', '2027年は\n悩んでいた答えが見つかります'],
  '27년은 노력한 만큼 돌아와요': ['In 2027,\nyour efforts are rewarded', '2027年は\n努力した分だけ返ってきます'],
  '27년은 통장에 여유가 생겨요': ['In 2027,\nyour bank account grows', '2027年は\n貯金に余裕ができます'],
  '27년은 칭찬받을 일이 생겨요': ['In 2027,\nyou earn some praise', '2027年は\nほめられる出来事があります'],
  '27년은 새로운 재능을 발견해요': ['In 2027,\nyou discover a new talent', '2027年は\n新しい才能を見つけます'],
  '27년은 원하던 것을 손에 넣어요': ['In 2027,\nyou get what you wanted', '2027年は\n欲しかったものが手に入ります'],
  '27년은 작은 습관이 큰 힘이 돼요': ['In 2027,\nsmall habits grow powerful', '2027年は\n小さな習慣が力になります'],
  '27년은 때맞춰 도움이 와요': ['In 2027,\nhelp arrives right on time', '2027年は\nちょうどいい時に助けが来ます'],
  '27년은 나를 더 좋아하게 돼요': ['In 2027,\nyou like yourself more', '2027年は\n自分をもっと好きになります'],
  '27년은 작은 행운이 자주 와요': ['In 2027,\nsmall wins come often', '2027年は\n小さな幸運がよく訪れます'],
  '27년은 미루던 일을 끝내요': ['In 2027,\nyou finish what you put off', '2027年は\n後回しのことを片づけます'],
  '27년은 좋은 제안을 받아요': ['In 2027,\nyou get a good offer', '2027年は\n良い提案を受けます'],
  '27년은 자랑할 일이 생겨요': ['In 2027,\nyou have reason to be proud', '2027年は\n自慢できることができます'],
  '27년은 생각보다 일이 쉽게 풀려요': ['In 2027,\nthings turn out easier', '2027年は\n思ったより楽に進みます'],
  '27년은 뭘 해도 잘 해내요': ['In 2027,\nyou do well at anything', '2027年は\n何をしてもうまくやれます'],
  '27년은 하고 싶은 대로 해도 괜찮아요': ['In 2027,\nyou can do it your way', '2027年は\nやりたいようにして大丈夫です'],
  '27년은 내가 한 선택이 맞아요': ['In 2027,\nyour choices are right', '2027年は\n自分の選んだ道が正解です'],
  '27년은 다시 시작해도 늦지 않아요': ['In 2027,\nit is not too late to restart', '2027年は\nやり直しても遅くありません'],
  '27년은 꾸준히 한 일이 빛나요': ['In 2027,\nyour steady work shines', '2027年は\n続けてきたことが輝きます'],
  '27년은 좋은 기회를 먼저 알아봐요': ['In 2027,\nyou spot good chances first', '2027年は\n良い機会にいち早く気づきます'],
  '27년은 운이 내 쪽으로 와요': ['In 2027,\nluck comes to your side', '2027年は\n運が味方してくれます'],
  '27년은 마음먹은 일을 해내요': ['In 2027,\nyou do what you set out to do', '2027年は\n決めたことを成し遂げます'],
  '27년은 새로운 문이 열려요': ['In 2027,\nnew doors open', '2027年は\n新しい扉が開きます'],
  '27년은 기대보다 더 잘돼요': ['In 2027,\nit goes better than hoped', '2027年は\n期待以上にうまくいきます'],
  '27년은 망설이던 일을 시작해요': ['In 2027,\nyou dare to begin at last', '2027年は\n迷っていたことを始めます'],
  '27년은 좋은 일이 먼저 찾아와요': ['In 2027,\ngood things find you first', '2027年は\n良いことが向こうから来ます'],
  '27년은 용기 낸 일이 잘돼요': ['In 2027,\nyour courage pays off', '2027年は\n勇気を出したことが実ります'],
  '27년은 새로운 길이 보여요': ['In 2027,\na new path appears', '2027年は\n新しい道が見えてきます'],
  '27년은 계획한 대로 흘러가요': ['In 2027,\nthings go as planned', '2027年は\n計画どおりに進みます'],
  '27년은 실력이 눈에 띄게 늘어요': ['In 2027,\nyour skills clearly grow', '2027年は\n実力が目に見えて伸びます'],
  '27년은 바라던 자리에 가요': ['In 2027,\nyou get where you want to be', '2027年は\n望んだ場所にたどり着きます'],
  '27년은 뜻한 바를 이뤄요': ['In 2027,\nyou reach your goals', '2027年は\n志したことを叶えます'],
  '27년은 큰 산을 넘어요': ['In 2027,\nyou clear a big hurdle', '2027年は\n大きな山を越えます'],
  '27년은 하나씩 다 이루어져요': ['In 2027,\nwishes come true one by one', '2027年は\n一つずつすべて叶います'],
  '27년은 좋은 결과로 돌아와요': ['In 2027,\ngood results come your way', '2027年は\n良い結果になって返ってきます'],
  /* 영수증·인쇄 */
  수면: ['Sleep', '睡眠'],
  오전: ['Morning', '午前'],
  오후: ['Afternoon', '午後'],
  '저녁|구간': ['Evening', '夜'],
  '기록 없음': ['Nothing recorded', '記録なし'],
  요일별: ['By day', '曜日別'],
  '중요한 일 적기': ['Add an important event', '大事なことを書く'],

  '일정 {0}': ['Plans {0}', '予定 {0}'],
  '한 일 {0}': ['Done {0}', 'したこと {0}'],
  '못 한 일 {0}': ['Not done {0}', 'できなかったこと {0}'],
  모양: ['Style', 'スタイル'],
  막대: ['Bars', 'バー'],
  목록: ['List', 'リスト'],
  '요일별 보기': ['By-day view', '曜日別の表示'],
  타임라인: ['Timeline', 'タイムライン'],
  '한 일 정리': ['Done list', 'したこと'],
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
  '{0}장 · 점선대로 오리기': ['{0} pg · cut on dotted lines', '{0}枚 · 点線に沿って切る'],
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
  '캘린더로 보내기': ['Send to calendar', 'カレンダーへ送る'],
  '로그인 없음. 누를 때만 옮김, 자동 동기화 아님': [
    'No login. Copies only when tapped, no auto sync.',
    'ログインなし。押した時だけ送信、自動同期なし'
  ],
  '이번 주': ['This week', '今週'],
  '이번 달': ['This month', '今月'],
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
  '직접 고르기': ['Pick dates', '自分で選ぶ'],
  직접: ['Custom', '自分で'],
  '날짜 1개': ['1 date', '日付1件'],
  '날짜 {0}개': ['{0} dates', '日付{0}件'],
  '{0}개 고름': ['{0} picked', '{0}件'],
  '날짜를 여러 개 누르기': ['Tap several dates', '日付をいくつか押す'],
  '이날 메모 지우기': ['Clear note for this day', 'この日のメモを消す'],
  '메모 {0}개 가려짐 · 날짜를 되돌리면 보임': ['Notes hidden: {0} · Restore dates to show', 'メモ{0}件が非表示 · 日付を戻すと表示'],
  '해 고르기': ['Choose year', '年を選ぶ'],
  '이름 없음|알림': ['No name', '名前なし'],
  '시작 없음': ['No start date', '開始日なし'],
  '{0}년은 {1}개까지': ['Up to {1} in {0}', '{0}年は{1}件まで'],
  '마감이 시작보다 앞': ['Due is before start', '締切が開始より前']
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
  ymd: d =>
    LANG === 'en'
      ? `${MON_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
      : `${D_.ym(d.getFullYear(), d.getMonth())}${LANG === 'ja' ? '' : ' '}${D_.day(d.getDate())}` /* 2027년 1월 15일 */,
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
  T_DEL = n => _t('{0} 삭제', n);
/* 글꼴: 일본어는 한자·가나를 일본 글꼴로(한국 글꼴로 나오면 한자 모양이 다름) */
const PF =
  LANG === 'ja'
    ? '"Pretendard Variable","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",system-ui,sans-serif'
    : '"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
