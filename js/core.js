/* =========================================================
   semsem — 데이터 · 저장 · 반복 · 공통 도구
   저장: 이 기기 브라우저(localStorage)에만. 서버·외부 연결 없음.
     daytl.v8   일정·할 일·덤프·메모·반복·도장   daytl.slp  수면 설정
     daytl.rcz2 용지  daytl.rcf 모양  daytl.rdn 며칠  daytl.rwk 주간 영수증 요일별(막대/목록)  daytl.rdi 다이어리 크기  daytl.rmp 한달 일정 영수증(목록/달력)  daytl.ryf 한 해 영수증(그림/목록)  semsem.intro 처음 안내 봤음  semsem.lang 언어  semsem.view 보던 화면

   파일 지도 (index.html이 이 순서로 불러옴, 모두 같은 전역 공간)
     js/i18n.js    언어(한·영·일): 번역표, 날짜 글씨, 글꼴
     js/core.js    데이터·저장·반복·예시·불러오기 검사·공통 도구
     js/views.js   네 화면 그리기: 요약 줄, 하루 시간표(수면 시간), 시계, 주간, 한달·트래커
     js/quarter.js 쿼터 캘린더: 한달 큰 제목(○년 ○월)을 누르면 뜨는 창
     js/edit.js    입력 창(시트), 끌어서 옮기기, 카테고리 편집
     js/print.js   인쇄: 영수증, 타임라인, 한 일 정리, A4 배치, 영수증 창
     js/manage.js  관리 창·백업·처음 안내·인쇄/저장 버튼·DAY OFF 도장·수면 창
     js/ics.js     캘린더로 보내기(.ics 만들기), 애플·구글 안내
     js/calin.js   캘린더에서 가져오기(붙여넣기·.ics 읽기), 미리 알림 할 일
     semsem-calendar.shortcut  아이폰 단축어: 고른 캘린더 일정과 할 일을 글로 복사
     js/main.js    시작(처음 그리기, 1분 타이머, 오프라인 캐시 등록)
   테스트: tests/run_all.sh (기능 테스트 + 화면·인쇄 결과 비교)
   ========================================================= */
let H = 60;
const KEY = 'daytl.v8',
  WD = WDS;
const PATS = ['line', 'dash', 'hatch', 'fill', 'double', 'dots', 'cross'];
let cats = [{ id: 'c1', name: _t('기본'), p: 'line' }];
const $ = id => document.getElementById(id);
/* 중요 표시 모양: 관리에서 고름 (점 / 선 별 / 검은 별, 2026-12-25). 이 기기에만 저장 */
const IMPS = { dot: '•', line: '☆', star: '★' };
let impMk = 'line';
try {
  const v = localStorage.getItem('semsem.imp');
  if (IMPS[v]) impMk = v;
} catch (_) {}
const impC = () => IMPS[impMk];
const nm = i => i.title + (i.star ? ' ' + impC() : '');
const esc = s =>
  String(s).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const ymd = d =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pd = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addD = (s, n) => {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/* 수면 일정 이름 규칙(이 이름의 일정은 수면 띠로 합침) · 시간 길이 글씨 — 여러 곳에서 같이 씀 */
const SLEEP_RE = /^(수면|잠|취침|숙면|sleep|bed|bedtime|睡眠|就寝|寝る)$|^(수면|sleep|睡眠)\s/i,
  isSleepEv = i => i.type === 'ev' && SLEEP_RE.test(i.title.trim());
const durTxt = m => {
  m = ((m % 1440) + 1440) % 1440;
  return D_.dur(Math.floor(m / 60), m % 60);
};
/* 반복: 규칙(series)으로 앞으로 90일치를 실제 항목으로 만들어 둠. 이미 있거나 지운 날은 건너뜀 */
const repOk = (r, date, from) => {
  const w = pd(date).getDay();
  return (
    r === 'd' ||
    (r === 'wd' && w > 0 && w < 6) ||
    (r === 'we' && (w === 0 || w === 6)) ||
    (r === 'w' && w === pd(from).getDay())
  );
};
function genSeries() {
  if (!series.length) return false;
  const T0 = ymd(new Date()),
    end = addD(T0, 90),
    have = new Set(items.filter(i => i.sid).map(i => i.sid + '|' + i.date));
  let ch = false;
  const lo = addD(T0, -400); /* 오래된 반복도 끊기지 않게 최근 400일부터 훑음 */
  series.forEach(sr => {
    let d = sr.from < lo ? lo : sr.from,
      n = 0;
    while (d <= end && n < 500) {
      n++;
      if (
        (!sr.until || d <= sr.until) &&
        repOk(sr.r, d, sr.from) &&
        !have.has(sr.sid + '|' + d) &&
        !(sr.skip || []).includes(d)
      ) {
        items.push({
          id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
          sid: sr.sid,
          type: sr.type,
          title: sr.title,
          date: d,
          start: sr.start,
          end: sr.end,
          cat: sr.cat,
          star: sr.star,
          done: false,
          parent: null
        });
        have.add(sr.sid + '|' + d);
        ch = true;
      }
      d = addD(d, 1);
    }
  });
  return ch;
}
const p2 = n => String(n).padStart(2, '0');
const hm = m => `${p2(Math.floor(m / 60) % 24)}:${p2(m % 60)}`;
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const catOf = c => cats.find(x => x.id === c) || cats[0];
const okCat = c => catOf(c).id;
let T = ymd(new Date());

let items = [],
  sample = false,
  series = [],
  rest = {};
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
/* 예시 데이터: 화면에서는 안 쓰고 테스트·홍보 이미지용으로만 씀(fillSample). 만든 예시일 뿐, 실제 사람의 기록이 아님 */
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
/* 불러온 데이터 정리: 백업 파일이나 저장소에서 읽은 값을 정해진 모양으로만 받음(이상한 값이 화면 코드에 들어가지 않게) */
/* 날짜 글(YYYY-MM-DD)인지: 모양이 맞고 달력에 실제로 있는 날만 (2026-13-01, 2027-02-29는 아님) */
const DRE = {
    test: v => {
      if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
      const [y, m, d] = v.split('-').map(Number),
        leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
      return y > 0 && d > 0 && d <= ([31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] || 0);
    }
  },
  S = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : ''),
  M = v => {
    v = +v;
    return Number.isFinite(v) ? Math.max(0, Math.min(1440, Math.round(v))) : 0;
  };
const cleanItem = i => {
  if (!i || typeof i !== 'object' || !S(i.id) || !DRE.test(i.date) || (i.type !== 'ev' && i.type !== 'td'))
    return null;
  const o = {
    id: S(i.id, 40),
    type: i.type,
    date: i.date,
    start: M(i.start),
    end: M(i.end),
    title: S(i.title),
    cat: S(i.cat, 20) || 'c1',
    done: !!i.done,
    parent: i.parent ? S(i.parent, 40) : null
  };
  if (o.end < o.start) o.end = o.start;
  if (i.star) o.star = true;
  if (i.mo && i.type === 'ev') o.mo = true; /* 한달에 표시 */
  if (i.cal) o.cal = typeof i.cal === 'string' ? S(i.cal, 40) : true;
  if (i.sid) o.sid = S(i.sid, 40);
  if (Number.isFinite(+i.row) && i.row != null) o.row = Math.max(0, Math.min(50, Math.round(+i.row)));
  if (i.type === 'td' && i.ord != null && Number.isFinite(+i.ord)) o.ord = Math.max(0, Math.min(999, Math.round(+i.ord))); /* 주간·한달에서 끌어 바꾼 할 일 순서(그날 안) */
  return o;
};
/* 쿼터 캘린더 항목의 색 번호(0~9). 화면은 모두 검정이라 안 그리지만, 저장·백업 모양을 그대로 두려고 남김.
   한 번 정해지면 항목에 저장돼 안 바뀜.
   번호가 없는 항목만 채움: 그 해에 가장 적게 쓴 번호 중 앞 번호(안 쓴 번호가 있으면 그것) */
const tintOk = c => Number.isInteger(c) && c >= 0 && c < 10;
const qcTint = L => {
  const used = {},
    of = x => {
      const y = x.s.slice(0, 4);
      return (used[y] = used[y] || Array(10).fill(0));
    };
  L.forEach(x => tintOk(x.c) && of(x)[x.c]++);
  L.forEach(x => {
    if (tintOk(x.c)) return;
    const n = of(x);
    x.c = n.indexOf(Math.min(...n));
    n[x.c]++;
  });
  return L;
};
const MEV_MAX = 10,
  MRNG_MAX = 200; /* 한달에 적을 수 있는 개수: 하루 일정은 날짜마다, 여러 날 일정은 모두 합쳐 */
/* 백업 합치기로 늘릴 수 있는 개수(하루 일정은 날짜마다). 넘으면 합치지 않음.
   저장된 기록을 읽을 때는 개수로 자르지 않음: 이미 있는 기록이 다시 열 때 사라지지 않게 */
const tooMany = o => Object.values(o.mevs).some(v => v.length > 50) || o.mrng.length > 1000 || o.qcal.length > 600;
const cleanAll = o => {
  o = o && typeof o === 'object' ? o : {};
  const arr = a => (Array.isArray(a) ? a : []);
  const R = ['d', 'wd', 'we', 'w'];
  return {
    items: arr(o.items).map(cleanItem).filter(Boolean),
    inbox: arr(o.inbox)
      .filter(x => x && S(x.id))
      .map(x => ({ id: S(x.id, 40), title: S(x.title), done: !!x.done })),
    memos: Object.fromEntries(
      Object.entries(o.memos && typeof o.memos === 'object' ? o.memos : {})
        .filter(([k]) => DRE.test(k))
        .map(([k, v]) => [k, S(v, 80)])
    ),
    /* 하루 메모: 날짜(YYYY-MM-DD)마다 짧은 한 줄 (2026-12-25) */
    dmemos: Object.fromEntries(
      Object.entries(o.dmemos && typeof o.dmemos === 'object' ? o.dmemos : {})
        .filter(([k, v]) => DRE.test(k) && S(v, 40))
        .map(([k, v]) => [k, S(v, 40)])
    ),
    /* 한달 중요 이벤트: 날짜마다 짧은 글 여러 개(각 40자). 일정과 따로. 적을 때는 날짜당 10개까지 */
    mevs: Object.fromEntries(
      Object.entries(o.mevs && typeof o.mevs === 'object' ? o.mevs : {})
        .filter(([k, v]) => DRE.test(k) && Array.isArray(v))
        .map(([k, v]) => [k, v.map(t => S(t, 40)).filter(Boolean)])
        .filter(([, v]) => v.length)
    ),
    /* 한달 여러 날 이어지는 이벤트: 시작·끝 날짜 + 글(40자). 적을 때는 200개까지 */
    mrng: arr(o.mrng)
      .filter(r => r && DRE.test(r.s) && DRE.test(r.e) && r.s < r.e && S(r.t, 40))
      .map(r => ({ s: r.s, e: r.e, t: S(r.t, 40) })),
    /* 쿼터 캘린더(js/quarter.js): 이름(14자)·시작·마감(없으면 빈 글)·메모(80자, 여러 줄)·반복(r: 몇 달마다, 반복할 때만 있음)·색 번호(c: 0~9). 적을 때는 한 해 12개까지 */
    qcal: arr(o.qcal)
      .filter(x => x && S(x.id) && DRE.test(x.s) && S(x.n, 14).trim())
      .map(x => ({
        id: S(x.id, 40),
        n: S(x.n, 14),
        s: x.s,
        e: DRE.test(x.e) && x.e > x.s && x.e.slice(0, 4) === x.s.slice(0, 4) ? x.e : '',
        m: S(x.m, 80),
        ...(Number.isInteger(x.r) && x.r > 0 && x.r < 12 ? { r: x.r } : {}),
        ...(tintOk(x.c) ? { c: x.c } : {}) /* 없거나 이상하면 뺐다가 qcTint가 정함 */
      })),
    cats: arr(o.cats)
      .filter(c => c && S(c.id))
      .map(c => ({
        id: S(c.id, 20),
        name: S(c.name, 10) || _t('분류'),
        p: PATS.includes(c.p) ? c.p : 'line'
      })),
    series: arr(o.series)
      .filter(
        x =>
          x &&
          S(x.sid) &&
          DRE.test(x.from) &&
          (!x.until || DRE.test(x.until)) /* 끝이 이상하면 규칙을 뺌(끝없이 이어지지 않게). 만들어 둔 날은 남음 */ &&
          R.includes(x.r) &&
          (x.type === 'ev' || x.type === 'td')
      )
      .map(x => ({
        sid: S(x.sid, 40),
        type: x.type,
        title: S(x.title),
        start: M(x.start),
        end: M(x.end),
        cat: S(x.cat, 20) || 'c1',
        star: !!x.star,
        r: x.r,
        from: x.from,
        until: x.until || undefined,
        skip: arr(x.skip).filter(d => DRE.test(d))
      })),
    rest: Object.fromEntries(
      Object.keys(o.rest && typeof o.rest === 'object' ? o.rest : {})
        .filter(k => DRE.test(k) && o.rest[k])
        .map(k => [k, true])
    )
  };
};
let inbox = [],
  memos = {},
  dmemos = {},
  mevs = {},
  mrng = [],
  qcal = [],
  view = 'day',
  dumpOpen = false;
const SKEY = 'daytl.slp',
  SLP0 = { mode: 'fold', bed: 1410, wake: 420 };
let slp = { ...SLP0 },
  slpRaw = null; /* 켤 때 저장소에서 읽은 글 그대로(여러 탭 합치기의 첫 기준) */
try {
  slpRaw = localStorage.getItem(SKEY);
  const o = JSON.parse(slpRaw || 'null');
  if (o) slp = { ...slp, ...o };
} catch (_) {}
if (slp.mode === 'shade') slp.mode = 'fold';
const slpOf = d => {
  const o = (slp.days || {})[d];
  return {
    bed: o && o.bed != null ? o.bed : slp.bed,
    wake: o && o.wake != null ? o.wake : slp.wake,
    own: !!o
  };
};
/* 백업 파일의 수면 시간 검사: 모양이 틀린 값은 버림. 옛 백업처럼 없으면 null */
const cleanSlp = o => {
  if (!o || typeof o !== 'object') return null;
  const m = v => (Number.isInteger(v) && v >= 0 && v < 1440 ? v : null),
    days = {};
  Object.entries(o.days && typeof o.days === 'object' ? o.days : {}).forEach(([k, v]) => {
    if (!DRE.test(k) || !v || typeof v !== 'object') return;
    const x = {};
    if (m(v.bed) != null) x.bed = v.bed;
    if (m(v.wake) != null) x.wake = v.wake;
    if (Object.keys(x).length) days[k] = x;
  });
  return { mode: o.mode === 'off' ? 'off' : 'fold', bed: m(o.bed) ?? 1410, wake: m(o.wake) ?? 420, days };
};
let keyRaw = null;
try {
  const raw = (keyRaw = localStorage.getItem(KEY));
  if (raw) {
    const o = JSON.parse(raw),
      c = cleanAll(o);
    items = c.items;
    series = c.series;
    rest = c.rest;
    sample = !!o.sample;
    inbox = c.inbox;
    memos = c.memos;
    dmemos = c.dmemos;
    mevs = c.mevs;
    mrng = c.mrng;
    qcal = qcTint(c.qcal);
    if (c.cats.length) cats = c.cats;
    view = ['day', 'clock', 'week', 'month'].includes(o.view) ? o.view : 'day';
  }
} catch (_) {}
/* 보던 화면은 기록과 따로 저장: 화면만 바꿀 때 기록을 다시 쓰지 않음. 없으면 기록에 같이 적혀 있던 값(옛 버전) */
const VKEY = 'semsem.view';
try {
  const v = localStorage.getItem(VKEY);
  if (['day', 'clock', 'week', 'month'].includes(v)) view = v;
} catch (_) {}
/* ---------- 여러 탭: 저장 전에 다른 탭이 바꾼 것을 먼저 합침 ----------
   기준(이 탭이 마지막으로 본 저장 글) · 이 탭의 지금 기록 · 저장소의 지금 기록, 셋을 견줘서
   한쪽만 바꾼 것은 바꾼 쪽을 따름(지운 것도 지운 대로). 둘 다 같은 것을 바꿨으면 나중에 한 쪽을 따름:
   저장할 때는 이 탭(mine), 다른 탭이 저장했다는 알림을 받았을 때는 저장소.
   못 읽는 저장 글은 '빈 기록'으로 보지 않고 합치지 않음. */
const eqJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const srtO = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
const stNow = () => ({ items, sample, inbox, memos, dmemos, mevs, mrng, qcal, view, cats, series, rest });
/* 견주기 좋게 같은 모양으로 */
const canonAll = o => {
  const c = cleanAll(JSON.parse(JSON.stringify(o)));
  ['memos', 'dmemos', 'mevs', 'rest'].forEach(k => (c[k] = srtO(c[k])));
  if (!Array.isArray(o.qcal)) c.qcal = null; /* 이 칸을 모르는 옛 버전 탭이 저장한 글: 다 지운 것과 다름 */
  return { ...c, sample: !!o.sample };
};
const canonSlp = o => {
  const c = cleanSlp(o);
  return { ...c, days: srtO(c.days) };
};
/* 하나짜리 값: 한쪽만 바뀌었으면 그쪽, 둘 다 바뀌었으면 합치는 법(f), 없으면 나중 쪽 */
const mix = (b, m, t, mine, f) =>
  eqJ(m, t) || eqJ(m, b) ? t : eqJ(t, b) ? m : f && m !== undefined && t !== undefined ? f(b, m, t, mine) : mine ? m : t;
const M_TIME = ['type', 'date', 'start', 'end', 'parent']; /* 같이 움직이는 값: 섞지 않고 한쪽 것으로 */
const mixRec = (b, m, t, mine) => {
  const o = {},
    pick = L => mix(L.map(k => b?.[k] ?? null), L.map(k => m[k] ?? null), L.map(k => t[k] ?? null), mine),
    tm = 'date' in m && pick(M_TIME);
  new Set([...Object.keys(t), ...Object.keys(m)]).forEach(k => {
    const i = tm ? M_TIME.indexOf(k) : -1,
      v = i >= 0 ? tm[i] : k === 'skip' ? [...new Set([...t[k], ...m[k]])] : mix(b?.[k], m[k], t[k], mine);
    if (v !== undefined) o[k] = v;
  });
  return o;
};
const mixMap = f => (b, m, t, mine) => {
  const o = {};
  new Set([...Object.keys(t), ...Object.keys(m)]).forEach(k => {
    const v = mix(b[k], m[k], t[k], mine, f);
    if (v !== undefined) o[k] = v;
  });
  return srtO(o);
};
/* 목록: 순서는 저장소 것을 따르고, 이 탭에만 새로 있는 것은 뒤에 */
const mixList = id => (b, m, t, mine) => {
  const by = L => new Map(L.map(x => [x[id], x])),
    B = by(b),
    M = by(m),
    N = by(t),
    out = [];
  [...N.keys(), ...[...M.keys()].filter(k => !N.has(k))].forEach(k => {
    const v = mix(B.get(k), M.get(k), N.get(k), mine, mixRec);
    if (v !== undefined) out.push(v);
  });
  return out;
};
/* 번호가 없는 목록(한달 일정): 내용이 같은 것끼리 짝지음 */
const mixBag = (b = [], m, t, mine) => {
  const tag = L => {
    const n = {};
    return L.map(x => {
      const j = JSON.stringify(x);
      n[j] = (n[j] || 0) + 1;
      return { j: j + n[j], x };
    });
  };
  return mixList('j')(tag(b), tag(m), tag(t), mine).map(o => o.x);
};
/* 날짜마다 여러 개: 한 탭이 그날 마지막 것을 지워 날짜가 없어져도, 다른 탭이 그날 새로 적은 것은 남게 빈 목록으로 견줌 */
const mixDays = (b, m, t, mine) => {
  const o = {};
  new Set([...Object.keys(t), ...Object.keys(m)]).forEach(k => {
    const v = mix(b[k] || [], m[k] || [], t[k] || [], mine, mixBag);
    if (v.length) o[k] = v;
  });
  return srtO(o);
};
const mixAll = (b, m, t, mine) => {
  const w = (k, f) => mix(b[k], m[k], t[k], mine, f),
    o = {
      items: w('items', mixList('id')),
      sample: w('sample'),
      inbox: w('inbox', mixList('id')),
      memos: w('memos', mixMap()),
      dmemos: w('dmemos', mixMap()),
      mevs: w('mevs', mixDays),
      mrng: w('mrng', mixBag),
      /* 옛 버전 탭이 저장해 이 칸이 없으면 지운 것으로 보지 않고 이 탭 것을 그대로 둠(곧 다시 저장됨) */
      qcal: t.qcal ? mix(b.qcal || [], m.qcal, t.qcal, mine, mixList('id')) : m.qcal,
      cats: w('cats', mixList('id')),
      series: w('series', mixList('sid')),
      rest: w('rest', mixMap())
    };
  if (!o.cats.length) o.cats = mine ? m.cats : t.cats;
  if (eqJ(o.items, m.items) && eqJ(o.series, m.series)) return o;
  /* 반복으로 만든 할 일은 탭마다 번호가 달라서: 같은 반복 · 같은 날이면 하나만. 반복이 끝났거나 지운 날이면 뺌 */
  const rk = i => i.sid + '|' + i.date,
    had = new Set([...b.items, ...t.items].map(i => i.id)),
    own = new Map(t.items.filter(i => i.sid).map(i => [rk(i), i.id])),
    re = {};
  o.items = o.items.filter(i => {
    if (!i.sid || i.done || had.has(i.id)) return true;
    if (own.has(rk(i))) {
      re[i.id] = own.get(rk(i));
      return false;
    }
    const r = o.series.find(x => x.sid === i.sid);
    return !!r && (!r.until || i.date <= r.until) && !r.skip.includes(i.date);
  });
  const ids = new Set(o.items.map(i => i.id));
  o.items.forEach(i => {
    if (i.parent && !ids.has(i.parent)) i.parent = re[i.parent] || null; /* 품고 있던 일정이 없어졌으면 혼자 있는 할 일로 */
  });
  return o;
};
/* 합친 것을 이 탭에 넣음. 같은 항목은 같은 객체를 그대로 씀(끌고 있던 것·열어 둔 창이 안 끊기게) */
let syncN = 0;
/* 되돌리기(한달에서 옮기기·순서 바꾸기, 캘린더에서 가져오기)는 옛 기록을 통째로 되살림.
   그래서 그 뒤에 기록이 또 바뀌면(이 탭이든 다른 탭이든) 거둠: 새로 적은 것까지 지워지지 않게 */
let recTxt = null;
const undoOff = () => {
  const u = $('mUndo');
  if (u?.dataset.b) u.hidden = true;
  cinUndo = null;
  $('cinUn').hidden = true;
};
const putBack = (cur, next, id) => {
  const by = new Map(cur.map(x => [x[id], x]));
  return next.map(n => {
    const x = by.get(n[id]);
    if (!x) return n;
    Object.keys(x).forEach(k => k in n || delete x[k]);
    return Object.assign(x, n);
  });
};
const adoptAll = o => {
  const ed = $('sheet').open && editId && !o.items.some(i => i.id === editId) && items.find(i => i.id === editId);
  items = putBack(items, o.items, 'id');
  if (ed) items.push(ed); /* 지금 고치는 창에 열려 있는 것은 창을 닫을 때까지 둠 */
  inbox = putBack(inbox, o.inbox, 'id');
  cats = putBack(cats, o.cats, 'id');
  series = putBack(series, o.series, 'sid');
  const tint = new Map(qcal.map(x => [x.id, x.c])); /* 다른 탭이 색 번호 없이 저장했으면 이 탭이 알던 색 그대로 */
  o.qcal.forEach(x => 'c' in x || !tintOk(tint.get(x.id)) || (x.c = tint.get(x.id)));
  qcal = qcTint(putBack(qcal, o.qcal, 'id'));
  ({ sample, memos, dmemos, mevs, mrng, rest } = o);
  syncN++;
  undoOff();
};
const jsonOr = raw => {
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
};
const RACE = 1500; /* ms. 방금 저장한 것은 다른 탭이 못 보고 덮었을 수 있어서, 이 동안은 그 저장 전을 기준으로 견줌 */
const TABS = {
  [KEY]: {
    seen: keyRaw,
    zero: canonAll({ cats: [{ id: 'c1', name: _t('기본'), p: 'line' }] }),
    read: raw => {
      const o = jsonOr(raw);
      return o && Array.isArray(o.items) ? canonAll(o) : null;
    },
    now: () => canonAll(stNow()),
    text: () => JSON.stringify(stNow()),
    mix: mixAll,
    put: adoptAll
  },
  [SKEY]: {
    seen: slpRaw,
    zero: canonSlp(SLP0),
    read: raw => {
      const o = jsonOr(raw);
      return o && typeof o === 'object' ? canonSlp(o) : null;
    },
    now: () => canonSlp(slp),
    text: () => JSON.stringify(slp),
    mix: (b, m, t, mine) => {
      const o = mixRec({ ...b, days: 0 }, { ...m, days: 0 }, { ...t, days: 0 }, mine);
      return { ...o, days: mix(b.days, m.days, t.days, mine, mixMap(mixRec)) };
    },
    put: o => (slp = o)
  }
};
const tabBase = s => {
  s.own = (s.own || []).filter(o => performance.now() - o.t < RACE);
  return s.own.length ? s.own[0].prev : s.seen;
};
/* 저장소에 다른 탭이 바꾼 것이 있으면 합침. 이 탭 기록이 바뀌었으면 true.
   s.more: 합친 결과에 저장소에는 없는 것이 있음(다시 저장해야 함) */
const tabIn = (key, mine) => {
  const s = TABS[key],
    raw = localStorage.getItem(key);
  if (raw === s.seen || raw === null) return false;
  const t = s.read(raw);
  if (!t) return false;
  const b = s.read(s.late ?? tabBase(s)) || s.zero,
    m = s.now(),
    r = s.mix(b, m, t, mine),
    ch = !eqJ(r, { ...r, ...m });
  if (ch) s.put(r);
  s.more = !eqJ(r, { ...r, ...t });
  s.late = undefined;
  s.seen = raw;
  return ch;
};
/* 저장: 됐으면 true. over면 다른 탭 것과 합치지 않고 통째로 바꿈(모두 지우기·백업으로 바꾸기) */
const tabOut = (key, over) => {
  const s = TABS[key];
  try {
    if (!over && tabIn(key, true)) tabDraw();
  } catch (_) {}
  try {
    tabBase(s); /* 오래된 own 비우기 */
    const prev = s.seen,
      txt = s.text();
    if (key === KEY && txt !== recTxt) {
      recTxt = txt;
      undoOff();
    }
    localStorage.setItem(key, txt);
    if (txt !== s.seen) s.own.push({ t: performance.now(), prev });
    s.seen = txt;
    s.late = undefined;
    s.more = false;
    return true;
  } catch (_) {
    return false;
  }
};
/* 합친 뒤 화면 다시 그리기. 창이 열려 있거나 누르고 있거나 글을 적는 중이면 끝날 때까지 기다림 */
let tabPt = -1e6,
  tabDn = false,
  tabT = null,
  tabRe = false;
const tabBusy = () => {
  const a = document.activeElement;
  return !!(
    document.querySelector('dialog[open]') ||
    performance.now() - tabPt < (tabDn ? 10000 : 500) ||
    $('dpi')?.value ||
    (document.hasFocus() && a && a.matches('input,textarea'))
  );
};
const tabDraw = () => {
  tabRe = true;
  clearTimeout(tabT);
  tabT = setTimeout(tabPull, 300);
};
/* 다른 탭이 저장했거나 이 탭으로 돌아왔을 때: 저장소를 다시 읽어 맞춤 */
function tabPull() {
  clearTimeout(tabT);
  const keys = Object.keys(TABS);
  try {
    if (tabBusy()) {
      let w = tabRe;
      keys.forEach(k => {
        const s = TABS[k],
          raw = localStorage.getItem(k);
        if (raw === s.seen || raw === null) return;
        s.late ??= tabBase(s);
        w = true;
        if (k === KEY) undoOff();
      });
      if (w) tabT = setTimeout(tabPull, 400);
      return;
    }
    keys.forEach(k => tabIn(k) && (tabRe = true));
    if (tabRe) {
      tabRe = false;
      render();
    }
    /* 같은 순간에 저장해서 덮인 것이 있으면 다시 저장. 두 탭이 또 겹치지 않게 조금 어긋난 때에 */
    if (keys.some(k => TABS[k].more))
      setTimeout(() => keys.forEach(k => (tabIn(k) && tabDraw(), TABS[k].more && (k === KEY ? save() : saveSlp()))), 40 + Math.random() * 260);
  } catch (_) {}
}
/* 저장이 안 된 열쇠. 하나라도 있으면 '저장 안 됨' 알림 */
const noSave = new Set();
const saveKey = (key, over) => {
  const ok = tabOut(key, over);
  noSave[ok ? 'delete' : 'add'](key);
  if (ok && noSave.size) [...noSave].forEach(k => tabOut(k) && noSave.delete(k)); /* 앞서 안 된 것도 다시 */
  saveWarn(noSave.size > 0);
  return ok;
};
const save = over => saveKey(KEY, over === true),
  saveSlp = over => saveKey(SKEY, over === true);
const saveView = () => {
  try {
    localStorage.setItem(VKEY, view);
  } catch (_) {}
  if (noSave.size) save(); /* 앞서 저장이 안 된 기록이 있으면 이때 다시 */
};
/* 기록과 수면 시간을 같이 저장: 둘 다 되거나, 하나라도 안 되면 저장소를 원래대로 돌리고 false.
   수면을 먼저 저장하고, 기록이 안 되면 수면을 전 글로 돌림(전에 들어가 있던 길이라 자리가 모자라지 않음) */
const saveBoth = over => {
  const s = TABS[SKEY],
    old = { ...s, own: [...(s.own || [])] };
  let raw = null;
  try {
    raw = localStorage.getItem(SKEY);
  } catch (_) {
    return false;
  }
  if (!tabOut(SKEY, over)) return false;
  if (tabOut(KEY, over)) {
    noSave.clear();
    saveWarn(false);
    return true;
  }
  try {
    if (raw === null) localStorage.removeItem(SKEY);
    else localStorage.setItem(SKEY, raw);
  } catch (_) {}
  Object.assign(s, old);
  return false;
};
/* 저장 실패 알림: 저장 공간이 찼거나 막혔을 때 제목 줄 밑에 띄우고(관리 버튼은 안 가림), 다음 저장이 되면 사라짐 */
function saveWarn(on) {
  let w = $('noSave');
  if (!on) {
    if (w) w.remove();
    return;
  }
  if (w) return;
  w = document.createElement('div');
  w.id = 'noSave';
  w.setAttribute('role', 'alert');
  w.innerHTML = `<b>${_t('저장 안 됨')}</b><span>${_t('앱을 닫으면 방금 적은 내용이 사라질 수 있음. 관리 → 백업 저장 누르기')}</span>`;
  document.querySelector('.hd .wk').after(w);
}
let sel = T;
const weekStart = s => {
  const d = pd(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

function renderTop() {}
function renderWeek() {
  const d = pd(sel),
    st = weekStart(sel);
  $('mon').textContent = D_.full(d);
  let h = '';
  for (let i = 0; i < 7; i++) {
    const x = new Date(st);
    x.setDate(st.getDate() + i);
    const k = ymd(x);
    h += `<button class="day${k === sel ? ' on' : ''}${k === T ? ' today' : ''}" data-d="${k}" aria-label="${D_.md(x.getMonth(), x.getDate())}" aria-pressed="${k === sel}"><small>${WD[x.getDay()]}</small><b>${x.getDate()}</b><i></i></button>`;
  }
  $('week').innerHTML = h;
}
