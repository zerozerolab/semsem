/* semsem — 날짜 고르는 달력: 흰 바탕. 아이폰 기본 달력(input type=date)은 바탕색을 바꿀 수 없어서 직접 그림
   앱의 날짜 칸은 모두 이 달력을 씀: 쿼터 캘린더는 dpOpen을 직접 부르고(js/quarter.js), 나머지는 버튼에 data-dpf="입력 칸 id"만 붙이면 됨(맨 밑)
   누른 칸 바로 위에, 그 칸 줄과 같은 폭으로 뜸. 위가 모자라면 밑에 뜸. 날짜를 누르면 정해지고 닫힘. 달력 밖을 누르면 그대로 닫힘
   제목을 누르면 달 고르기(양옆 화살표는 해 넘기기). 달마다 높이가 같음: 여섯 줄인 달은 줄을 좁히고, 네 줄인 달은 밑이 빔 */
const dpD = document.createElement('dialog');
dpD.id = 'dpBox';
dpD.className = 'dpk';
dpD.tabIndex = -1; /* 열 때 초점을 버튼 말고 창에(아이폰에서 검은 테두리가 안 보이게) */
document.body.appendChild(dpD);
let dpO = null /* { at 누른 칸, v 고른 날, min, max, on 고르면 부를 것, many 여러 날이면 고른 날들 } */,
  dpM = '' /* 보는 달 YYYY-MM */,
  dpMs = false; /* 달 고르기인지 */
const dpAdd = (ym, n) => ymd(new Date(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1)).slice(0, 7);
/* o = { v 고른 날(없으면 ''), from 비었을 때 보여 줄 날, min·max 고를 수 있는 끝(없으면 1900~2199년), label 이름, on(날짜) }
   over 덮을 상자(밑과 폭을 거기에 맞춤), none 날짜를 안 정하는 버튼 이름(제목 줄에 놓임. 누르면 on(''))
   여러 날 고르기: many 고른 날들, top 한 해에 고를 수 있는 개수. 누를 때마다 on(날들), 달력은 완료나 밖을 눌러야 닫히고 그때 end() */
const dpOpen = (at, o) => kbDown(at.closest('dialog'), () => dpOpen2(at, o));
/* 자판이 떠 있으면 내리고, 창이 제자리로 내려온 뒤에 함 */
function kbDown(dg, fn) {
  const ae = document.activeElement,
    kb = () => dg?.matches('.kbup, .tall'); /* 자판 때문에 옮겨진 창(.tall은 한달 그날 창) */
  if (ae?.matches(KB_SEL)) {
    /* 자판 내리기. 달력을 닫은 뒤 자판이 다시 뜨지도 않음 */
    dg?.focus({ preventScroll: true });
    if (document.activeElement === ae) ae.blur();
  }
  if (kb()) {
    /* 창이 자판 위에서 제자리로 내려온 뒤에 엶(최대 1초) */
    const t0 = performance.now(),
      go = () => (kb() && performance.now() - t0 < 1000 ? setTimeout(go, 50) : setTimeout(() => dg.open && fn(), 230));
    return go();
  }
  fn();
}
function dpOpen2(at, o) {
  if (dpD.open || !at.isConnected) return;
  const d = o.many?.[0] || o.v || o.from || T;
  o = { ...o, min: o.min || '1900-01-01', max: o.max || '2199-12-31' };
  dpO = { ...o, at };
  dpM = (d < o.min ? o.min : d > o.max ? o.max : d).slice(0, 7);
  dpMs = false;
  at.setAttribute('aria-expanded', 'true');
  dpD.setAttribute('aria-label', o.label);
  dpDraw();
  dpD.showModal();
  dpD.focus({ preventScroll: true });
  dpPut();
  /* 창이 아직 올라오는 중이면 다 올라온 자리에 다시 맞춤 */
  Promise.allSettled((at.closest('dialog')?.getAnimations?.() || []).map(a => a.finished)).then(dpPut);
  if (!mCalm()) dpD.animate?.([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 160, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
function dpDraw() {
  const [y, m] = dpM.split('-').map(Number),
    { v, min, max, many } = dpO,
    k = dpMs ? 12 : 1,
    out = n => (dpMs ? String(y + n / 12) < min.slice(0, 4) || String(y + n / 12) > max.slice(0, 4) : dpAdd(dpM, n) < min.slice(0, 7) || dpAdd(dpM, n) > max.slice(0, 7)),
    ar = (n, l, p) =>
      `<button type="button" class="dpa" data-n="${n}" aria-label="${_t(l)}"${out(n) ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg></button>`;
  let g;
  if (dpMs)
    g = `<div class="dpg ms">${[...Array(12)]
      .map((_, i) => {
        const q = `${y}-${p2(i + 1)}`;
        return `<button type="button" data-m="${q}"${q === dpM ? ' aria-pressed="true"' : ''}${q < min.slice(0, 7) || q > max.slice(0, 7) ? ' disabled' : ''}><b>${D_.mon(i)}</b></button>`;
      })
      .join('')}</div>`;
  else {
    const n = new Date(y, m, 0).getDate(),
      a = (new Date(y, m - 1, 1).getDay() + 6) % 7 /* 월요일부터 */;
    g = `<div class="dpw" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span>${WDS[i]}</span>`).join('')}</div><div class="dpg" style="--dn:${Math.max(5, Math.ceil((a + n) / 7))};--da:${a + 1}">${[
      ...Array(n)
    ]
      .map((_, i) => {
        const d = `${dpM}-${p2(i + 1)}`;
        return `<button type="button" data-dd="${d}" aria-label="${D_.full(pd(d))}"${(many ? many.includes(d) : d === v) ? ' aria-pressed="true"' : ''}${d === T ? ' aria-current="date"' : ''}${d < min || d > max ? ' disabled' : ''}><b${i % 10 ? '' : ' class="o"'}>${i + 1}</b></button>`;
      })
      .join('')}</div>`;
  }
  dpD.innerHTML = `<div class="dph"><button type="button" class="dpt" aria-expanded="${dpMs}">${dpO.none && LANG === 'en' ? `${MON_EN[m - 1]} ${y}` : D_.ym(y, m - 1)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>${dpO.none && !dpMs ? `<button type="button" class="dpn" data-none aria-pressed="${!v}">${dpO.none}</button>` : ''}${ar(-k, dpMs ? '이전 해' : '이전 달', 'M15 5l-7 7 7 7')}${ar(k, dpMs ? '다음 해' : '다음 달', 'M9 5l7 7-7 7')}</div>${g}${
    many ? `<div class="dpe"><span role="status">${many.length ? _t('{0}개 고름', many.length) : _t('날짜를 여러 개 누르기')}</span><button type="button" data-ok>${_t('완료')}</button></div>` : ''
  }`;
}
/* 자리: 누른 칸이 있는 줄과 같은 왼쪽·폭으로 그 위에. 위가 모자라면 날짜 줄을 좁히고, 그래도 모자라면 더 넓은 쪽(밑)에 */
const DP_ROW = '.qfd, .mevdl, .tm2'; /* 칸이 둘이거나 옆에 다른 것이 있는 줄. 없으면 누른 칸이 곧 한 줄 */
function dpPut() {
  if (!dpD.open) return;
  const r = (dpO.over || dpO.at.closest(DP_ROW) || dpO.at.closest('.qfc') || dpO.at).getBoundingClientRect(),
    a = dpO.over ? { top: r.bottom + 8, bottom: r.bottom + 8 } : dpO.at.getBoundingClientRect(),
    up = a.top - 16,
    dn = innerHeight - a.bottom - 16,
    h = dpO.many ? 138 : 90 /* 날짜 줄 말고 나머지 높이 */,
    below = up < 180 + h && dn > up,
    s = dpD.style;
  s.left = `${r.left}px`;
  s.width = `${r.width}px`;
  s.setProperty('--dh', `${Math.max(180, Math.min(240, (below ? dn : up) - h))}px`);
  s.top = `${below ? Math.min(a.bottom + 8, innerHeight - 8 - dpD.offsetHeight) : Math.max(8, a.top - 8 - dpD.offsetHeight)}px`;
  /* 제목 앞을 바로 밑 첫 요일 글자 앞에 맞춤(언어마다 요일 폭이 다름) */
  const w = dpD.querySelector('.dpw span'),
    q = document.createRange();
  if (!w) return;
  q.selectNodeContents(w);
  s.setProperty('--ti', `${(q.getBoundingClientRect().left - w.getBoundingClientRect().left).toFixed(2)}px`);
  /* 밑줄의 앞·끝도 첫 요일·끝 요일 글자에 맞춤 */
  const f = dpD.querySelector('.dpe');
  if (!f) return;
  const b = f.getBoundingClientRect();
  s.setProperty('--fl', `${(q.getBoundingClientRect().left - b.left).toFixed(2)}px`);
  q.selectNodeContents(w.parentNode.lastElementChild);
  s.setProperty('--fr', `${(b.right - q.getBoundingClientRect().right).toFixed(2)}px`);
}
addEventListener('resize', dpPut);
window.visualViewport?.addEventListener('resize', dpPut);
dpD.addEventListener('close', () => {
  const end = dpO?.end;
  dpO?.at.removeAttribute('aria-expanded');
  dpO = null;
  dpD.innerHTML = '';
  end?.();
});
dpD.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) {
    const r = dpD.getBoundingClientRect();
    if (e.target === dpD && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dpD.close();
    return;
  }
  if ('ok' in b.dataset) return dpD.close();
  if (b.dataset.dd && dpO.many) {
    const d = b.dataset.dd,
      L = dpO.many,
      key = b.matches(':focus-visible');
    if (!L.includes(d) && L.filter(k => k.slice(0, 4) === d.slice(0, 4)).length >= dpO.top) return (dpD.querySelector('.dpe span').textContent = _t('{0}개까지', dpO.top));
    dpO.many = L.includes(d) ? L.filter(k => k !== d) : [...L, d].sort();
    dpO.on(dpO.many);
    dpDraw();
    dpPut();
    return key && dpD.querySelector(`[data-dd="${d}"]`).focus();
  }
  if (b.dataset.dd || 'none' in b.dataset) {
    const on = dpO.on;
    dpD.close();
    return on(b.dataset.dd || '');
  }
  const was = b.className.split(' ')[0] === 'dpa' ? `[data-n="${b.dataset.n}"]` : '.dpt',
    kb = b.matches(':focus-visible');
  if (b.dataset.n) dpM = dpAdd(dpM, +b.dataset.n);
  else {
    if (b.dataset.m) dpM = b.dataset.m;
    dpMs = !dpMs;
  }
  dpDraw();
  if (dpO.many) dpPut();
  if (kb) dpD.querySelector(was)?.focus();
});
/* 자판이 있는 기기: 화살표로 날짜 옮기기 */
dpD.addEventListener('keydown', e => {
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: dpMs ? -3 : -7, ArrowDown: dpMs ? 3 : 7 }[e.key];
  if (!n) return;
  e.preventDefault();
  const L = [...dpD.querySelectorAll('.dpg button:not([disabled])')],
    i = L.indexOf(document.activeElement);
  (i < 0 ? L.find(b => b.hasAttribute('aria-pressed')) || L.find(b => b.hasAttribute('aria-current')) || L[0] : L[i + n])?.focus();
});
/* 날짜 칸: data-dpf가 가리키는 입력 칸에 값이 있음(YYYY-MM-DD). 바뀌면 그 칸에 change가 남(기본 달력과 같음).
   보이는 칸(.dpf)은 글자를 기기 표기 그대로 보여 주려고 input type=date를 두되, 위에 덮은 버튼만 눌려서 기본 달력은 안 뜸 */
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-dpf]');
  if (!b) return;
  const i = $(b.dataset.dpf);
  dpOpen(b, {
    v: i.value,
    min: i.min,
    max: i.max,
    label: i.getAttribute('aria-label'),
    on: d => {
      if (d === i.value) return;
      i.value = d;
      i.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
});
