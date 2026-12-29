/* 시험용 예시 데이터. 앱은 불러오지 않고, 시험(ci_check.py, golden.py)이 열린 페이지에 넣어 fillSample()로 채움.
   지어낸 예시일 뿐, 실제 사람의 기록이 아님. 앱의 전역(items, T, _t, TR …)을 그대로 씀 */
Object.assign(TR, {
  저녁: ['Dinner', '夕ごはん'],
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
  비타민: ['Vitamins', 'ビタミン'],
  '물 마시기': ['Drink water', '水を飲む'],
  '일기 쓰기': ['Write diary', '日記を書く'],
  '영어 단어': ['English words', '英単語']
});
function fillSample() {
  items = seed();
  series = [];
  rest = {};
  {
    const s0 = weekStart(T);
    const sat = new Date(s0);
    sat.setDate(s0.getDate() + 5);
    if (ymd(sat) !== T) rest[ymd(sat)] = true;
  }
  inbox = ['우표 사기', '겨울 이불 꺼내기', '달력 주문'].map(x => ({ id: uid(), title: _t(x), done: false }));
  memos = {};
  dmemos = {};
  mevs = {};
  mrng = [];
  qcal = [];
}
function seed() {
  sample = true;
  const L = [];
  const td0 = pd(T),
    mon = new Date(td0);
  mon.setDate(td0.getDate() - ((td0.getDay() + 6) % 7));
  const dOff = n => {
    const x = new Date(mon);
    x.setDate(mon.getDate() + n);
    return ymd(x);
  };
  const past = k => k < T;
  let seq = 0;
  const ev = (date, t, st, en, subs, star) => {
    const id = uid();
    L.push({
      id,
      type: 'ev',
      date,
      start: st,
      end: en,
      title: t,
      cat: 'c1',
      done: false,
      ...(star ? { star: true } : {})
    });
    (subs || []).forEach(([x, d]) =>
      L.push({
        id: uid(),
        type: 'td',
        date,
        start: st,
        end: st,
        title: x,
        cat: 'c1',
        done: d === undefined ? past(date) && seq++ % 4 !== 3 : !!d,
        parent: id
      })
    );
  };
  const one = (date, t, st, d) =>
    L.push({ id: uid(), type: 'td', date, start: st, end: st, title: t, cat: 'c1', done: d, parent: null });
  /* 이번 주 (오늘이 아닌 날) */
  const W = [
    [
      ['출근 준비', 480, 510, [['도시락 싸기']]],
      ['회의', 600, 660, [['자료 출력']]],
      ['요가', 1170, 1230]
    ],
    [
      ['병원 예약', 600, 630],
      ['도서관', 1080, 1170, [['책 반납'], ['새 책 빌리기']]]
    ],
    [
      ['미용실', 660, 750],
      ['친구 생일', 1140, 1260, [['케이크 픽업'], ['카드 쓰기']]]
    ],
    [
      ['회의', 600, 660, [['메모 정리']]],
      ['요가', 1170, 1230]
    ],
    [
      ['외근', 780, 960, [['서류 제출'], ['커피 사기']]],
      ['동네 산책', 1110, 1140]
    ],
    [
      ['브런치', 660, 750],
      ['전시 보기', 900, 1020]
    ],
    [
      ['장 보기', 660, 720, [['두부 사기']]],
      ['주간 정리', 1200, 1260, [['다음 주 보기']]]
    ]
  ];
  const WT = [
    ['장갑 찾기', '답장하기'],
    ['세탁', '화분 물'],
    ['선물 포장', '사진 인화'],
    ['분리배출', '펜 리필'],
    ['이불 빨래', '책상 정리'],
    ['방 청소'],
    ['우산 챙기기']
  ];
  W.forEach((day, i) => {
    const k = dOff(i);
    if (k === T) {
      ev(T, '아침 산책', 450, 480, [['햇볕 쬐기', 1]]);
      ev(T, '카페 작업', 540, 630, [['메일 답장', 1], ['사진 고르기', 1], ['일정 정리']]);
      ev(T, '꽃시장', 660, 720, [['유칼립투스 사기']]);
      ev(T, '점심 약속', 750, 810, [['예약 확인', 1]], 1);
      ev(T, '다이어리 꾸미기', 840, 960, [['스티커 정리'], ['마테 고르기'], ['영수증 붙이기']]);
      ev(T, '우체국', 990, 1020, [['엽서 부치기']]);
      ev(T, '저녁', 1080, 1140, [['두부 사기']]);
      ev(T, '영화 보기', 1170, 1260);
      ev(T, '내일 준비', 1290, 1320, [['가방 챙기기'], ['알람 맞추기']]);
      one(T, '비타민', 480, true);
    } else {
      (day || []).forEach(([t, a, b, sub]) => ev(k, t, a, b, sub));
      (WT[i] || []).forEach((t, j) => one(k, t, 540 + j * 60, past(k) && (i + j) % 3 !== 2));
    }
  });
  /* 이번 달 반복 할 일 (트래커용) */
  const y = td0.getFullYear(),
    m = td0.getMonth(),
    nd = new Date(y, m + 1, 0).getDate();
  for (let dd = 1; dd <= nd; dd++) {
    const k = `${y}-${p2(m + 1)}-${p2(dd)}`,
      ps = k < T,
      isT = k === T;
    one(k, '물 마시기', 600, ps ? dd % 4 !== 1 : isT);
    one(k, '일기 쓰기', 1350, ps ? dd % 3 !== 0 : false);
    if (new Date(y, m, dd).getDay() % 6) one(k, '영어 단어', 420, ps ? dd % 5 !== 2 : false);
  }
  L.forEach(i => {
    i.title = _t(i.title);
  });
  return L;
}
