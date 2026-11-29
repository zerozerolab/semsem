/* semsem — 언어 (한국어 · English · 日本語)
   원칙: 한국어 문장이 그대로 열쇠. _t('한국어') → 고른 언어 문장(없으면 한국어 그대로).
   {0} {1} 자리에 값이 들어감. 언어를 바꾸면 저장하고 새로 고침(모든 글을 처음부터 다시 그림).
   저장: semsem.lang = ko | en | ja (없으면 폰 언어로 정함: 한국어→ko, 일본어→ja, 나머지→en) */
const LANGS=['ko','en','ja'];
const LANG=(()=>{try{const v=localStorage.getItem('semsem.lang');if(LANGS.includes(v))return v}catch(_){}
 const n=String((navigator.languages&&navigator.languages[0])||navigator.language||'ko').toLowerCase();return n.startsWith('ko')?'ko':n.startsWith('ja')?'ja':'en'})();
const setLang=l=>{if(!LANGS.includes(l))return;try{localStorage.setItem('semsem.lang',l)}catch(_){}if(l!==LANG)location.reload()};
/* [영어, 일본어] */
const TR={
/* 머리·탭·공통 */
'하루 타임라인':['semsem','semsem'],'오늘':['Today','今日'],'관리':['Settings','設定'],
'하루':['Day','1日'],'시계':['Clock','時計'],'주간':['Week','週'],'한달':['Month','月'],
'이전 주':['Previous week','前の週'],'다음 주':['Next week','次の週'],'이전 달':['Previous month','前の月'],'다음 달':['Next month','次の月'],
'지난 주':['Last week','先週'],
'추가하기':['Add','追加'],'일정 · 할 일':['Plan · To-do','予定 · やること'],
'일정':['Plans','予定'],'할 일':['To-dos','やること'],'완료율':['Done','達成率'],'오늘 남음':['Left today','今日の残り'],
'영수증':['Receipt','レシート'],'쉬는 날':['Day off','休みの日'],
'완료':['Done','完了'],'완료 취소':['Undo','完了を取り消す'],'삭제':['Delete','削除'],'닫기':['Close','閉じる'],'저장':['Save','保存'],
'한 번 더':['Tap again','もう一度'],
/* 입력 창 */
'추가':['Add','追加'],'수정':['Edit','編集'],'종류':['Type','種類'],'제목':['Title','タイトル'],'무엇을 할까요?':['What will you do?','何をしますか？'],
'중요 표시':['Mark important','重要マーク'],'★ 중요':['★ Important','★ 重要'],
'날짜 · 시작 · 종료':['Date · Start · End','日付 · 開始 · 終了'],'날짜 · 시각':['Date · Time','日付 · 時刻'],'날짜':['Date','日付'],
'시작 시각':['Start time','開始時刻'],'시작 시':['Start hour','開始（時）'],'시작 분':['Start minute','開始（分）'],
'종료 시각':['End time','終了時刻'],'종료 시':['End hour','終了（時）'],'종료 분':['End minute','終了（分）'],
'반복':['Repeat','繰り返し'],'안 함':['None','なし'],'매일':['Daily','毎日'],'평일':['Weekdays','平日'],'주말':['Weekends','週末'],'매주':['Weekly','毎週'],
'카테고리':['Categories','カテゴリ'],'어느 일정 안의 할 일?':['Inside which plan?','どの予定の中のやること？'],'없음 (시각으로)':['None (by time)','なし（時刻で）'],
'이 일정의 세부 할 일':['To-dos in this plan','この予定のやること'],'세부 할 일 추가':['Add a to-do','やることを追加'],'아직 없어요':['None yet','まだありません'],
'이날부터 반복 끝내기':['End repeat from this day','この日から繰り返しを終了'],'한 번 더 누르면 이날부터 모두 지워요':['Tap again to delete from this day on','もう一度押すとこの日以降を削除します'],
'제목을 입력해 주세요':['Please enter a title','タイトルを入力してください'],'날짜와 시각을 정해 주세요':['Please set a date and time','日付と時刻を決めてください'],'종료가 시작보다 늦어야 해요':['End must be after start','終了は開始より後にしてください'],
/* 카테고리 */
'완료':['Done','完了'],'이름은 바로 고치고, 왼쪽 무늬를 누르면 무늬가 바뀌어요':['Edit names directly. Tap the pattern on the left to change it.','名前はそのまま編集できます。左の模様を押すと模様が変わります。'],
'+ 카테고리 추가':['+ Add category','+ カテゴリを追加'],'기본':['Default','基本'],'분류':['Category','分類'],'이름 없음':['Untitled','名前なし'],'새 카테고리':['New category','新しいカテゴリ'],
'이름':['Name','名前'],'{0} 무늬 바꾸기':['Change pattern of {0}','{0}の模様を変える'],
/* 끌기 */
'새 일정 {0}–{1}':['New plan {0}–{1}','新しい予定 {0}–{1}'],'할 일로 · {0} {1}':['To to-do · {0} {1}','やることへ · {0} {1}'],'일정으로 · {0} {1}–':['To plan · {0} {1}–','予定へ · {0} {1}–'],
/* 하루·시계·주간·한달 */
'수면 · {0}–{1} · {2}':['Sleep · {0}–{1} · {2}','睡眠 · {0}–{1} · {2}'],'취침 · {0}':['Bedtime · {0}','就寝 · {0}'],'접기':['Collapse','たたむ'],
'24시간 원형 일정':['24-hour clock of plans','24時間の円形スケジュール'],'{0} 외 {1}':['{0} +{1}','{0} 他{1}'],'{0} 외 {1}':['{0} +{1}','{0} 他{1}'],' · 오늘':[' · Today',' · 今日'],
'비어 있는 하루':['Nothing planned','予定のない1日'],'{0}일 할 일 추가':['Add to-do on {0}','{0}日にやることを追加'],'일정 {0}개':['{0} plans','予定 {0}件'],
'이번 주 메모':['Note for this week','今週のメモ'],'이번 주에 남길 말':['A note for this week','今週ひとこと'],
'덤프 {0}':['Dump {0}','とりあえず {0}'],'왼쪽 일정 · 오른쪽 할 일':['left: plan · right: to-do','左: 予定 · 右: やること'],'{0} 삭제':['Delete {0}','{0}を削除'],
'생각나는 할 일을 일단 적어 두세요':['Jot down to-dos as they come to mind','思いついたやることをとりあえず書いておきましょう'],'덤프에 적기':['Jot it down','とりあえず書く'],'적기':['Add','追加'],'모두 보기':['Show all','すべて表示'],
'다 함':['All done','全部済'],'남음':['Left','残り'],'예정':['Upcoming','予定'],'함':['Done','した'],'없음':['None','なし'],
'이번 달 많이 한 것':['Most done this month','今月よくしたこと'],'이번 달에 두 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요':['Plans and to-dos you do often this month will show up here.','今月よくした予定・やることがここに表示されます'],
'{0} 할 일 {1}/{2}':['{0} to-dos {1}/{2}','{0} やること {1}/{2}'],'{0} {1} 쉬는 날':['{0} {1} day off','{0} {1} 休みの日'],
/* 영수증·인쇄 */
'발행 {0}':['Issued {0}','発行 {0}'],'{0}건':['{0}','{0}件'],'수면':['Sleep','睡眠'],'오전':['Morning','午前'],'오후':['Afternoon','午後'],'저녁|구간':['Evening','夜'],'저녁':['Dinner','夕ごはん'],'안 함|트래커':['Missed','してない'],
'기록 없음':['Nothing recorded','記録なし'],'요일별':['By day','曜日別'],'주별':['By week','週別'],'{0}주':['Wk {0}','{0}週'],'반복 할 일':['Repeated to-dos','繰り返しのやること'],
'이번 주도 수고했어요':['Good work this week','今週もおつかれさま'],'이번 달도 수고했어요':['Good work this month','今月もおつかれさま'],'오늘도 수고했어요':['Good work today','今日もおつかれさま'],
'오늘 한 줄':['One line for today','今日のひとこと'],'적은 일정이 없어요':['No plans written','予定はありません'],'일정 {0}':['Plans {0}','予定 {0}'],'한 일 {0}':['Done {0}','したこと {0}'],'못 한 일 {0}':['Not done {0}','できなかったこと {0}'],
'모양':['Style','スタイル'],'타임라인':['Timeline','タイムライン'],'한 일 정리':['Done list','したこと'],'며칠':['Days','日数'],'며칠치':['Number of days','日数'],
'1일':['1 day','1日'],'2일':['2 days','2日'],'3일':['3 days','3日'],'{0}일 · ':['{0} days · ','{0}日分 · '],
'용지':['Paper','用紙'],'감열 58':['58mm','感熱 58'],'감열 80':['80mm','感熱 80'],'다이어리':['Diary','手帳'],'다이어리 크기':['Diary size','手帳サイズ'],
'인쇄하기':['Print','印刷'],'이미지 저장':['Save image','画像を保存'],'인쇄 창이 안 뜨면 이미지 저장 → 사진 앱에서 프린트':['If the print dialog doesn’t open, save the image and print it from Photos.','印刷画面が出ないときは、画像を保存して写真アプリから印刷してください'],
'인쇄 창에서 이 방향을 고르세요':['Choose this orientation in the print dialog','印刷画面でこの向きを選んでください'],'세로로 인쇄':['Print portrait','縦向きで印刷'],'가로로 인쇄':['Print landscape','横向きで印刷'],
'긴 날은 나눔':['long days split','長い日は分割'],'{0}%까지 줄임':['shrunk to {0}%','{0}%まで縮小'],'그대로':['actual size','そのまま'],
'{0}장 · {1} · 점선대로 오리기':['{0} pg · {1} · cut on dotted lines','{0}枚 · {1} · 点線に沿って切る'],'{0}mm 용지 폭에 맞춤':['fit to {0}mm paper','{0}mm幅の用紙に合わせる'],
'{0}장 · {1}cm씩 나눔 · 점선대로 오리기':['{0} pg · {1}cm strips · cut on dotted lines','{0}枚 · {1}cmずつ分割 · 点線に沿って切る'],'{0} 이미지 {1}':['{0} image {1}','{0} 画像 {1}'],
/* 관리 */
'수면 띠':['Sleep band','睡眠の帯'],'표시':['Show','表示'],'끄기':['Off','オフ'],'취침':['Bedtime','就寝'],'기상':['Wake','起床'],
'백업 · 다른 기기로 옮기기':['Backup · Move','バックアップ · 移行'],'기록은 내 기기에만 저장돼요.':['Saved only on this device.','記録はこの端末にだけ保存。'],'내보내 두면 불러올 수 있어요.':['Export to restore on a new phone.','書き出せば機種変更後も戻せます。'],
'내보내기':['Export','書き出し'],'가져오기':['Import','読み込み'],'합치기':['Merge','統合'],'바꾸기':['Replace','置き換え'],
'합치기는 지금 기록에 없는 것만 더하고, 바꾸기는 지금 기록을 지우고 파일로 바꿔요.':['Merge adds only what’s missing. Replace erases your current records and uses the file instead.','統合は今の記録にないものだけ追加し、置き換えは今の記録を消してファイルの内容にします。'],
'다른 기기로 옮기는 법':['Moving to another device','他の端末へ移す方法'],'서버를 쓰지 않아서 자동으로 맞춰지지는 않아요.':['There’s no server, so devices don’t sync automatically.','サーバーを使わないため、自動では同期されません。'],
'데이터':['Data','データ'],'처음 안내 다시 보기':['Show the intro again','はじめの案内をもう一度見る'],'홈 화면 추가 · 저장 방식 · 백업 안내':['Home screen · storage · backup','ホーム画面 · 保存方法 · バックアップ'],

'모두 지우기':['Erase everything','すべて消去'],'일정 · 할 일 · 덤프 · 메모를 전부 지워요':['Erases all plans, to-dos, dumps and notes','予定 · やること · とりあえず · メモをすべて消します'],
'한 번 더 누르면 모두 지워져요<small>되돌릴 수 없어요</small>':['Tap again to erase everything<small>This can’t be undone</small>','もう一度押すとすべて消えます<small>元に戻せません</small>'],

'한 번 더 누르면 바꿔요':['Tap again to replace','もう一度押すと置き換えます'],
'일정·할 일 {0}개 · 메모 {1}개':['{0} plans & to-dos · {1} notes','予定・やること {0}件 · メモ {1}件'],'{0} 저장됨':['{0} saved','{0} を保存しました'],
'이 화면에서는 파일 저장이 막혀 있어요. 배포된 앱에서 다시 해 주세요.':['Saving files is blocked here. Please try again in the installed app.','この画面ではファイルを保存できません。公開中のアプリでもう一度お試しください。'],
'{0} · 일정·할 일 {1}개':['{0} · {1} plans & to-dos','{0} · 予定・やること {1}件'],'백업 파일이 아니에요. 내보내기로 만든 .json 파일을 골라 주세요.':['This isn’t a backup file. Please choose a .json file made with Export.','バックアップファイルではありません。書き出しで作った .json ファイルを選んでください。'],
' · 합쳤어요':[' · merged',' · 統合しました'],' · 바꿨어요':[' · replaced',' · 置き換えました'],'백업':['backup','backup'],
'수면 시간':['Sleep time','睡眠時間'],'이날만':['This day only','この日だけ'],'{0} 밤 ~ {1} 아침만 바뀌어요. 다른 날은 그대로예요.':['Only the night of {0} to the morning of {1} changes. Other days stay the same.','{0}の夜〜{1}の朝だけ変わります。他の日はそのままです。'],'{0} 밤만 바뀌어요. 다른 날은 그대로예요.':['Only the night of {0} changes. Other days stay the same.','{0}の夜だけ変わります。他の日はそのままです。'],'매일 기본으로 쓰는 시간이에요.':['The default time for every day.','毎日の基本の時間です。'],
'언어':['Language','言語'],'사용법 보기':['How to use','使い方を見る'],'사용법':['How to use','使い方'],'그림 4장으로 보는 기능 안내':['The main features in 4 pictures','4枚の画像で機能を紹介'],'사용법 {0}':['How-to {0}','使い方 {0}'],'보내는 기기에서':['On the sending device:','送る端末で'],'→ 에어드롭·메일·메신저로 파일 보내기':['→ send the file by AirDrop, email or messenger','→ AirDrop・メール・メッセンジャーでファイルを送る'],'받는 기기에서':['On the receiving device:','受け取る端末で'],
/* 처음 안내 */
'semsem 쓰기 전에':['Before you start','はじめる前に'],
'기록은 내 기기에만 저장돼요':['Records stay on this device','記録はこの端末にだけ保存されます'],
'가끔 백업해 두세요':['Back up now and then','ときどきバックアップを'],
'알아두면 좋은 것':['Good to know','知っておくと便利'],
'· 쉬는 날엔 도장! (주간·한달에서 날짜를 길게 눌러요)':['· Stamp your days off! (press and hold a date in Week/Month)','· 休みの日にはスタンプ！（週・月で日付を長押し）'],
'시작하기':['Get started','はじめる'],
'홈 화면에 추가해 주세요':['Add it to your home screen','ホーム画面に追加してください'],'지금 홈 화면 앱이에요':['Already on your home screen','ホーム画面のアプリです'],
'아이폰: 사파리 공유 → 홈 화면에 추가':['iPhone: Safari Share → Add to Home Screen','iPhone：Safariの共有 → ホーム画面に追加'],
'안드로이드: 크롬 메뉴(⋮) → 홈 화면에 추가':['Android: Chrome menu (⋮) → Add to Home screen','Android：Chromeのメニュー(⋮) → ホーム画面に追加'],
'브라우저에서만 쓰면 기록이 지워질 수 있어요.':['Used only in the browser, your records may be erased.','ブラウザだけで使うと記録が消えることがあります。'],
'가입 없이 쓰고, 나만 볼 수 있어요.':['No sign-up, and only you can see it.','登録なしで使えて、見られるのは自分だけ。'],
'⚙︎ 관리 → 내보내기. 앱을 지우면 기록도 지워져요.':['⚙︎ Settings → Export. Removing the app erases your records too.','⚙︎ 設定 → 書き出し。アプリを消すと記録も消えます。'],
'· 빈 곳을 눌러 적어요 (왼쪽은 일정, 오른쪽은 할 일)':['· Tap an empty spot to add (left for plans, right for to-dos)','· 空いた所を押して追加（左は予定、右はやること）'],
'· 일정을 추가할 때 세부 할 일도 같이 적을 수 있어요':['· Add to-dos inside a plan while creating it','· 予定を追加するとき、やることも一緒に書けます'],
'· 일정과 할 일을 길게 눌러 옮겨요 (덤프도!)':['· Hold plans or to-dos to move them (dump too!)','· 予定とやることは長押しで移動（とりあえずメモも！）'],
'· 수면 띠를 눌러 취침·기상 시간도 바꿀 수 있어요':['· Tap the sleep band to change bedtime and wake time','· 睡眠の帯を押して就寝・起床時間も変えられます'],
"· '영수증'을 눌러 뽑아서 다이어리에 붙여요":['· Tap “Receipt”, print it, and stick it in your journal','· 「レシート」を押して印刷し、手帳に貼りましょう'],
/* 예시 데이터 */
'우표 사기':['Buy stamps','切手を買う'],'겨울 이불 꺼내기':['Get out the winter duvet','冬布団を出す'],'달력 주문':['Order a calendar','カレンダー注文'],
'출근 준비':['Get ready for work','出勤準備'],'도시락 싸기':['Pack lunch','お弁当を作る'],'회의':['Meeting','会議'],'자료 출력':['Print handouts','資料を印刷'],'요가':['Yoga','ヨガ'],
'병원 예약':['Clinic appointment','病院の予約'],'도서관':['Library','図書館'],'책 반납':['Return books','本を返す'],'새 책 빌리기':['Borrow new books','新しい本を借りる'],
'미용실':['Hair salon','美容院'],'친구 생일':['Friend’s birthday','友だちの誕生日'],'케이크 픽업':['Pick up cake','ケーキを受け取る'],'카드 쓰기':['Write a card','カードを書く'],'메모 정리':['Tidy notes','メモの整理'],
'외근':['Field work','外回り'],'서류 제출':['Submit papers','書類の提出'],'커피 사기':['Buy coffee','コーヒーを買う'],'동네 산책':['Neighborhood walk','近所の散歩'],
'브런치':['Brunch','ブランチ'],'전시 보기':['See an exhibition','展示を見る'],'장 보기':['Groceries','買い物'],'두부 사기':['Buy tofu','豆腐を買う'],'주간 정리':['Weekly wrap-up','週のまとめ'],'다음 주 보기':['Look at next week','来週を見る'],
'장갑 찾기':['Find gloves','手袋を探す'],'답장하기':['Reply to messages','返信する'],'세탁':['Laundry','洗濯'],'화분 물':['Water plants','植物に水'],'선물 포장':['Wrap a gift','プレゼント包装'],'사진 인화':['Print photos','写真プリント'],
'분리배출':['Recycling','ゴミの分別'],'펜 리필':['Pen refill','ペンの替芯'],'이불 빨래':['Wash bedding','布団の洗濯'],'책상 정리':['Tidy desk','机の整理'],'방 청소':['Clean room','部屋の掃除'],'우산 챙기기':['Take an umbrella','傘を持つ'],
'아침 산책':['Morning walk','朝の散歩'],'햇볕 쬐기':['Get some sun','日光を浴びる'],'카페 작업':['Work at a café','カフェで作業'],'메일 답장':['Answer email','メールの返信'],'사진 고르기':['Pick photos','写真を選ぶ'],'일정 정리':['Sort schedule','予定の整理'],
'꽃시장':['Flower market','花市場'],'유칼립투스 사기':['Buy eucalyptus','ユーカリを買う'],'점심 약속':['Lunch date','ランチの約束'],'예약 확인':['Check reservation','予約の確認'],
'다이어리 꾸미기':['Decorate journal','手帳デコ'],'스티커 정리':['Sort stickers','シールの整理'],'마테 고르기':['Pick washi tape','マステを選ぶ'],'영수증 붙이기':['Stick receipts','レシートを貼る'],
'우체국':['Post office','郵便局'],'엽서 부치기':['Mail postcards','はがきを出す'],'영화 보기':['Watch a movie','映画を見る'],'내일 준비':['Prep for tomorrow','明日の準備'],'가방 챙기기':['Pack bag','かばんの準備'],'알람 맞추기':['Set the alarm','アラームをセット'],
'비타민':['Vitamins','ビタミン'],'영수증 모으기':['Collect receipts','レシートを集める'],/* 다음 둘은 홍보 이미지용 예시에만 씀 */'식물 영양제':['Plant food','植物の栄養剤'],'메일 확인':['Check email','メール確認'],'물 마시기':['Drink water','水を飲む'],'일기 쓰기':['Write diary','日記を書く'],'영어 단어':['English words','英単語'],
};
const _t=(s,...a)=>{const r=LANG==='ko'?s.split('|')[0]:((TR[s]||[])[LANG==='en'?0:1]??s);return a.length?r.replace(/\{(\d)\}/g,(_,i)=>a[i]):r};
/* 날짜 글씨 */
const WDS={ko:['일','월','화','수','목','금','토'],en:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],ja:['日','月','火','水','木','金','土']}[LANG];
const MON_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MONL_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WDL_EN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const D_={
 wdl:d=>LANG==='en'?WDL_EN[d.getDay()]:LANG==='ja'?`${WDS[d.getDay()]}曜日`:`${WDS[d.getDay()]}요일`,                 /* 토요일 */
 md:(m,dd)=>LANG==='en'?`${MON_EN[m]} ${dd}`:LANG==='ja'?`${m+1}月${dd}日`:`${m+1}월 ${dd}일`,                        /* 11월 28일 */
 full:d=>LANG==='en'?`${WDS[d.getDay()]}, ${MON_EN[d.getMonth()]} ${d.getDate()}`:LANG==='ja'?`${d.getMonth()+1}月${d.getDate()}日(${WDS[d.getDay()]})`:`${d.getMonth()+1}월 ${d.getDate()}일 ${WDS[d.getDay()]}요일`,
 ym:(y,m)=>LANG==='en'?`${MONL_EN[m]} ${y}`:LANG==='ja'?`${y}年${m+1}月`:`${y}년 ${m+1}월`,
 mon:m=>LANG==='en'?MON_EN[m]:LANG==='ja'?`${m+1}月`:`${m+1}월`,
 day:dd=>LANG==='en'?String(dd):LANG==='ja'?`${dd}日`:`${dd}일`,
 dur:(h,m)=>LANG==='en'?`${h}h${m?` ${m}m`:''}`:LANG==='ja'?`${h}時間${m?`${m}分`:''}`:`${h}시간${m?` ${m}분`:''}`,
};
/* index.html에 적힌 한국어(글·placeholder·aria-label·title)를 한 번에 바꿈 */
function applyLang(root){if(LANG==='ko')return;document.documentElement.lang=LANG;
 const w=document.createTreeWalker(root||document.body,NodeFilter.SHOW_TEXT);let n;
 while((n=w.nextNode())){const s=n.nodeValue,k=s.trim();if(k&&TR[k])n.nodeValue=s.replace(k,_t(k))}
 (root||document).querySelectorAll('[placeholder],[aria-label],[title]').forEach(el=>['placeholder','aria-label','title'].forEach(a=>{const v=el.getAttribute(a);if(v&&TR[v])el.setAttribute(a,_t(v))}));
 if(TR[document.title])document.title=_t(document.title)}
/* 자주 쓰는 말(목록 안에서 t라는 이름이 겹치지 않게 미리 만들어 둠) */
const T_DONE=_t('완료'),T_UNDO=_t('완료 취소'),T_NOT=_t('안 함|트래커'),T_DEL=n=>_t('{0} 삭제',n);
/* 글꼴: 일본어는 한자·가나를 일본 글꼴로(한국 글꼴로 나오면 한자 모양이 다름) */
const PF=LANG==='ja'?'"Pretendard Variable","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",system-ui,sans-serif':'"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
