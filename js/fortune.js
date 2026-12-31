/* semsem — 2027년 새해 포춘쿠키
   2026년 12월 31일과 2027년 1월 1일 이틀(기기 날짜) 오늘의 하루 화면에서만 영수증 왼쪽에 고리 선 단추가 하나 더 보임(fcBtn, views.js memoBar가 부름). 누르면 과자 창(#fcSheet)이 뜨고,
   과자를 누르면 바삭 깨지며 문구 하나가 나옴. 그 창의 인쇄하기를 누르면 영수증 창(print.js)에 고리 선과 문구만 있는 작은 종이.
   이틀이 지나면 단추가 없어지고, 켜 둔 두 창도 닫힘(fcEnd, main.js가 부름). 기록·백업에는 아무것도 안 더함
   파일 지도·저장 모양·시험하는 법은 DEVELOP.md */
const FC_LINE =
  'M-150 57C-115 69 -75 75 -50 59C-30 46 -19 26 -19 9C-19 -9 -32 -18 -48 -18C-68 -18 -78 -1 -78 21C-78 61 -40 101 0 101C40 101 78 61 78 21C78 -1 68 -18 48 -18C32 -18 19 -9 19 9C19 26 30 46 50 59C75 75 115 69 150 57';
/* 저장은 몇 번째인지로 하므로 차례를 바꾸거나 가운데에 끼워 넣지 말 것(더할 때는 맨 뒤에) */
const FC_SAY = [
  '27년은 뜻밖의 행운이 찾아와요',
  '27년은 들어오는 돈이 늘어나요',
  '27년은 기대하지 않은 돈이 생겨요',
  '27년은 웃을 일이 많아져요',
  '27년은 걱정하던 일이 잘 지나가요',
  '27년은 오래 준비한 일이 결실을 맺어요',
  '27년은 귀인을 만나요',
  '27년은 몸과 마음이 건강해져요',
  '27년은 막혔던 일이 풀려요',
  '27년은 기다리던 기회가 와요',
  '27년은 반가운 소식이 도착해요',
  '27년은 시작한 일을 끝까지 해내요',
  '27년은 가고 싶던 곳에 가요',
  '27년은 고민하던 답을 찾아요',
  '27년은 노력한 만큼 돌아와요',
  '27년은 통장에 여유가 생겨요',
  '27년은 칭찬받을 일이 생겨요',
  '27년은 새로운 재능을 발견해요',
  '27년은 원하던 것을 손에 넣어요',
  '27년은 작은 습관이 큰 힘이 돼요',
  '27년은 때맞춰 도움이 와요',
  '27년은 나를 더 좋아하게 돼요',
  '27년은 작은 행운이 자주 와요',
  '27년은 미루던 일을 끝내요',
  '27년은 좋은 제안을 받아요',
  '27년은 자랑할 일이 생겨요',
  '27년은 생각보다 일이 쉽게 풀려요',
  '27년은 뭘 해도 잘 해내요',
  '27년은 하고 싶은 대로 해도 괜찮아요',
  '27년은 내가 한 선택이 맞아요',
  '27년은 다시 시작해도 늦지 않아요',
  '27년은 꾸준히 한 일이 빛나요',
  '27년은 좋은 기회를 먼저 알아봐요',
  '27년은 운이 내 쪽으로 와요',
  '27년은 마음먹은 일을 해내요',
  '27년은 새로운 문이 열려요',
  '27년은 기대보다 더 잘돼요',
  '27년은 망설이던 일을 시작해요',
  '27년은 좋은 일이 먼저 찾아와요',
  '27년은 용기 낸 일이 잘돼요',
  '27년은 새로운 길이 보여요',
  '27년은 계획한 대로 흘러가요',
  '27년은 실력이 눈에 띄게 늘어요',
  '27년은 바라던 자리에 가요',
  '27년은 뜻한 바를 이뤄요',
  '27년은 큰 산을 넘어요',
  '27년은 하나씩 다 이루어져요',
  '27년은 좋은 결과로 돌아와요'
];
const FC_HI = 'Happy New Year!'; /* 모든 문구 밑에 같이 나오는 한 줄(어느 언어에서나 같음) */
const FC_DAYS = ['2026-12-31', '2027-01-01']; /* 이 이틀만. 다음 해에는 안 나옴 */
const FC_KEY = 'semsem.fc'; /* 나온 문구가 몇 번째인지 */
let rcFc = false /* 영수증 창이 지금 포춘쿠키 종이인지 */,
  fcMem = null; /* 저장이 막힌 브라우저에서도 켜 둔 동안은 같은 문구 */
/* 화면의 오늘(T)과 기기 날짜가 둘 다 그 이틀 안일 때만. 1월 2일 0시가 되면 화면이 새로 그려지기 전이라도 바로 꺼짐 */
const fcOn = () => FC_DAYS.includes(T) && FC_DAYS.includes(ymd(new Date()));
const fcBtn = () =>
  fcOn() && sel === T
    ? `<button type="button" class="fcb" aria-haspopup="dialog" aria-label="${_t('포춘쿠키')}"><svg viewBox="0 0 18 14" aria-hidden="true"><path d="${FC_LINE}" transform="translate(9 7) scale(.0535) translate(0 -41.5)" fill="none" stroke="currentColor" stroke-width="18.69" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
    : '';
/* 문구 고르기: 기록은 안 보고 무작위로 하나. 한 번 나오면 이 기기에서는 늘 같은 것 */
function fcPick() {
  const had = [getPref(FC_KEY), fcMem].find(v => /^\d+$/.test(v) && FC_SAY[+v]);
  if (had) return FC_SAY[+had];
  fcMem = String(Math.floor(Math.random() * FC_SAY.length));
  setPref(FC_KEY, fcMem);
  return FC_SAY[+fcMem];
}
/* 날이 바뀌면: 이틀이 끝났을 때만 열려 있는 두 창(과자, 종이)을 닫음. 12월 31일에서 1월 1일로 넘어갈 때는 그대로 둠 */
const fcEnd = () => {
  if (fcOn()) return;
  if ($('fcSheet').open) $('fcSheet').close();
  if (rcFc && $('rcSheet').open) $('rcSheet').close();
  rcFc = false;
};
/* ---------- 과자 창 ----------
   처음 열 때 한 번 만듦(다른 날에는 빈 창). 과자는 고리 선 그대로 한 줄.
   온 선(.w)과 가운데 톱니선에서 갈라진 반쪽 둘(.l .r)을 겹쳐 두고, 누르면(#fcSheet.on) 바꿔 보여 줌. 움직임은 styles.css */
function fcMake() {
  const JAG = '3 90L-4 95.5L3.5 101L-4 106L3 112' /* 깨진 자리 */,
    CRUMB = [[-58, -26], [-38, 30], [-20, -46], [-6, 50], [14, -34], [22, 44], [38, -48], [54, 18], [66, -20], [-66, 10], [6, 26], [44, 40]] /* 부스러기가 튀는 곳 */,
    line = `<path d="${FC_LINE}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`,
    at = 'transform="scale(.58) translate(0 -41.5)"',
    clip = (id, x) => `<clipPath id="${id}"><path d="M${x} -200L0 -200L0 86L${JAG}L-1 300L${x} 300z"/></clipPath>`,
    half = (c, id) => `<g class="h ${c}"><g ${at}><g clip-path="url(#${id})">${line}</g></g></g>`,
    crumbs = CRUMB.map(
      ([x, y], i) =>
        `<g class="c" style="--x:${x}px;--y:${y}px"><path transform="translate(0 34) rotate(${i * 47}) scale(${[1.5, 1, 1.25, 0.8][i % 4]})" d="M-2 -1.3L.6 -2L2.2 .4L.4 1.9L-1.8 1.2z"/></g>`
    ).join('');
  $('fcSheet').innerHTML = `<button type="button" id="fcCk"><svg viewBox="-160 -116 320 232" aria-hidden="true"><defs>${clip('fcL', -300)}${clip('fcR', 300)}</defs><g class="a" fill="none" stroke="currentColor"><g class="w"><g ${at}>${line}</g></g>${half('l', 'fcL')}${half('r', 'fcR')}<g fill="currentColor" stroke="none">${crumbs}</g></g></svg></button><div class="fct" aria-live="polite" aria-atomic="true"><p id="fcSay"></p><p id="fcHi"></p></div><button type="button" id="fcPrint">${_t('인쇄하기')}</button>`;
}
/* 바삭 소리: 파일 없이 그 자리에서 만듦. 울림이 있는 아주 짧은 잡음 여러 개(와 → 삭 → 부스러기). 소리를 못 내는 브라우저에서는 조용히 넘어감 */
let fcAc;
function fcCrunch() {
  try {
    const ac = (fcAc = fcAc || new (window.AudioContext || window.webkitAudioContext)());
    if (ac.state !== 'running') ac.resume()?.catch(() => {});
    const sr = ac.sampleRate,
      n = Math.floor(sr * 0.28),
      b = ac.createBuffer(1, n, sr),
      o = b.getChannelData(0);
    /* 울림이 있는 알갱이: 잡음을 좁은 음높이로 한 번 울려서 과자 속이 빈 느낌 */
    const grain = (at, len, amp, hz, r) => {
      const s = Math.floor(at * sr),
        m = Math.floor(len * sr),
        k = 2 * r * Math.cos((6.2832 * hz) / sr);
      let y1 = 0,
        y2 = 0;
      for (let i = 0; i < m && s + i < n; i++) {
        const y = (Math.random() * 2 - 1) * (1 - r) * 4 + k * y1 - r * r * y2;
        y2 = y1;
        y1 = y;
        o[s + i] += y * amp * Math.min(1, i / 12) * Math.exp((-5.5 * i) / m);
      }
    };
    const R = (a, b) => a + Math.random() * (b - a);
    /* 얇은 과자가 톡 부러지고(바) 잘게 바스러짐(삭) */
    grain(0, 0.012, 1.5, 3400, 0.82);
    grain(0.002, 0.018, 0.7, 1900, 0.9);
    for (let t = 0.014; t < 0.05; t += R(0.005, 0.011)) grain(t, R(0.004, 0.01), R(0.4, 0.9), R(3000, 6500), 0.8);
    grain(0.075, 0.012, 1.1, 4200, 0.8);
    for (let t = 0.085; t < 0.24; t += R(0.006, 0.02)) grain(t, R(0.003, 0.01), R(0.25, 0.8) * (1.2 - t * 3.6), R(3200, 8000), 0.78);
    let pk = 0;
    for (const v of o) pk = Math.max(pk, Math.abs(v));
    for (let i = 0; i < n; i++) o[i] = Math.tanh((o[i] / pk) * 1.4) * 0.75;
    const src = ac.createBufferSource();
    src.buffer = b;
    src.connect(ac.destination);
    src.start();
  } catch (_) {}
}
let fcAt = 0; /* 깨진 때 */
function fcOpen() {
  const d = $('fcSheet');
  if (!d.firstChild) fcMake();
  d.classList.remove('on');
  $('fcCk').setAttribute('aria-label', _t('포춘쿠키'));
  $('fcSay').textContent = $('fcHi').textContent = '';
  d.showModal();
}
function fcBreak() {
  $('fcSay').textContent = _t(fcPick());
  $('fcHi').textContent = FC_HI;
  $('fcCk').setAttribute('aria-label', _t('닫기'));
  $('fcSheet').classList.add('on');
  fcAt = performance.now();
  fcCrunch();
}
document.addEventListener('click', e => {
  if (!e.target.closest('.fcb')) return;
  if (fcOn()) fcOpen();
  else renderSum(); /* 1월 2일 0시가 막 지남: 단추만 없앰 */
});
/* 1월 2일이 됐으면 두 창에서 무엇을 눌러도 닫기만 함(인쇄·저장도 안 됨) */
['fcSheet', 'rcSheet'].forEach(id =>
  $(id).addEventListener(
    'click',
    e => {
      if (fcOn() || (id === 'rcSheet' && !rcFc)) return;
      e.stopPropagation();
      fcEnd();
      renderSum();
    },
    true
  )
);
/* 과자를 누르면 깨지고, 깨진 뒤에는 아무 데나 누르면 닫힘. 바깥은 언제나 닫힘. 빠르게 두 번 눌러 문구를 못 보고 닫히지 않게 깨진 뒤 0.6초는 안 닫음 */
$('fcSheet').addEventListener('click', e => {
  const d = $('fcSheet'),
    out = e.target === d;
  if (!d.classList.contains('on')) return out ? d.close() : fcBreak();
  if (performance.now() - fcAt < 600) return;
  d.close();
  if (!e.target.closest('#fcPrint')) return;
  rcFc = true;
  rcYear = rcPlan = false;
  rcOpen();
});
