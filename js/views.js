/* semsem — 네 화면 그리기
   들어 있는 것: 요약 줄, 하루 시간표(renderTL·수면 시간), 시계(renderClock), 주간(renderWeekView), 한달·트래커(renderMonth), render
   (js/ 파일들은 index.html에서 i18n → core → views → edit → print → manage → ics → calin → main 순서로 불러옴. 같은 전역 공간을 같이 씀) */
/* 주간: 일정 이름 펴기/접기(기억함, 기본 접힘) */
let wevOpen = false;
try {
  wevOpen = localStorage.getItem('daytl.wev') === '1';
} catch (_) {}
/* 영수증 버튼: 글자 대신 흑백 선 영수증 그림 (2026-12-25, 네 화면 모두) */
const RCB = () =>
  `<button class="rcb" aria-label="${_t('영수증')}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5h8v11l-1.33-1-1.34 1-1.33-1-1.33 1-1.34-1L3 12.5z" fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path d="M5 4.5h4M5 7h4M5 9.5h2" stroke="currentColor" stroke-width="1"/></svg></button>`;
/* 시계·주간·한달 윗줄: 왼쪽 '항목 값 · 항목 값', 오른쪽 끝 영수증 (하루는 memoBar) */
function sumBar(parts, act = '') {
  return `<div class="sbar"><span class="sv">${parts.map(([k, v]) => `<span>${k} <strong>${v}</strong></span>`).join('')}</span><span class="sact">${act}${RCB()}</span></div>`;
}
/* 하루 윗줄: 이날 짧은 메모 + 영수증 (2026-12-25). 상자·선 없이 시간표 세로선 위 클립만, 글자는 일정 이름 줄에 맞춤 */
const memoBar = () =>
  `<div class="sbar"><label class="dmw"><svg class="clip" viewBox="0 0 12 12" aria-hidden="true"><path d="M8.2 3.6v4.8a2.2 2.2 0 0 1-4.4 0V3.2a1.4 1.4 0 0 1 2.8 0v5a.6.6 0 0 1-1.2 0V4" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg><input class="dmemo" id="dmemo" maxlength="40" aria-label="${_t('이날 메모')}" autocomplete="off" enterkeyhint="done" value="${esc(dmemos[sel] || '')}"></label><span class="sact">${RCB()}</span></div>`;
const STAMP = (cls = '') =>
  `<span class="stamp ${cls}" aria-label="${_t('쉬는 날')}"><i>DAY<br>OFF</i></span>`;
function renderSum() {
  /* 하루 윗줄: 요약 글자("일정 n · 할 일 n/n") 대신 이날 메모 칸 (2026-12-24~25) */
  $('dsum').innerHTML = memoBar() + (rest[sel] ? STAMP('sday') : '');
}
function layoutEv(evs) {
  evs.sort((a, b) => a.start - b.start || b.end - a.end);
  let grp = [],
    gEnd = -1;
  const out = [];
  const flush = () => {
    const cols = [];
    grp.forEach(e => {
      let c = cols.findIndex(en => en <= e.start);
      if (c < 0) {
        c = cols.length;
        cols.push(0);
      }
      cols[c] = e.end;
      e._c = c;
    });
    grp.forEach(e => (e._n = cols.length));
    out.push(...grp);
    grp = [];
  };
  evs.forEach(e => {
    if (grp.length && e.start >= gEnd) flush();
    grp.push(e);
    gEnd = Math.max(gEnd, e.end);
  });
  if (grp.length) flush();
  return out;
}
const CHK =
  '<svg viewBox="0 0 14 14"><path d="M2.5 7.2 5.6 10 11.5 3.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function fitH() {
  const tl = $('tl'),
    top = tl.getBoundingClientRect().top + scrollY,
    dock = document.querySelector('.dock').offsetHeight;
  H = 44;
}
let slotY = [];
const yAt = m => {
  m = Math.max(0, Math.min(1440, m));
  const sl = Math.min(47, Math.floor(m / 30));
  return slotY[sl] + ((m - sl * 30) / 30) * (slotY[sl + 1] - slotY[sl]);
};
const mAt = y => {
  let sl = 0;
  while (sl < 47 && slotY[sl + 1] <= y) sl++;
  return sl * 30 + Math.min(1, Math.max(0, (y - slotY[sl]) / (slotY[sl + 1] - slotY[sl]))) * 30;
};
/* 하루 시간표: 중요 표시는 관리에서 고른 모양. 점은 그린 작은 점, 별은 글자 (다른 화면·영수증은 글자) */
const nmImp = i =>
  esc(i.title) +
  (i.star
    ? impMk === 'dot'
      ? `<span class="imp" role="img" aria-label="${_t('중요 표시')}"></span>`
      : `<span class="imps" aria-label="${_t('중요 표시')}">${impC()}</span>`
    : '');
function renderTL() {
  /* '수면·잠·취침'으로 적은 일정은 수면 띠와 합침 */
  const dayAll = items.filter(i => i.date === sel),
    isSl = isSleepEv;
  const slE = slp.mode === 'off' ? [] : dayAll.filter(isSl);
  const sd = slpOf(sel);
  let B0 = sd.bed < 720 ? sd.bed + 1440 : sd.bed,
    W0 = sd.wake; /* 낮 12시 전 취침(예: 01:00)은 다음 날로 넘어간 밤 */
  slE.forEach(e => {
    if (e.start >= 720) B0 = Math.min(B0, e.start);
    else W0 = Math.max(W0, Math.min(e.end, 720));
  });
  const day = dayAll.filter(i => !slE.includes(i));
  let h = '';
  const R = H / 2;
  $('tl').style.setProperty('--R', R + 'px');
  /* 한 줄 = 30분 칸. 일정 하나 = [일정 이름 | 세부 할 일들] 묶음. 넘치면 그 칸만 늘어남 */
  const evs = layoutEv(day.filter(i => i.type === 'ev')),
    em = Object.fromEntries(evs.map(e => [e.id, e]));
  const groups = [];
  evs.forEach(e => groups.push({ a: Math.min(47, Math.floor(e.start / 30)), e, list: [] }));
  const gm = Object.fromEntries(groups.map(g => [g.e.id, g])),
    loose = {};
  day
    .filter(i => i.type === 'td')
    .forEach(t => {
      const hid = t.parent && gm[t.parent] ? t.parent : hostAt(sel, t.start);
      const p = hid && gm[hid];
      if (p) p.list.push(t);
      else {
        const a = Math.min(47, Math.floor(t.start / 30));
        (loose[a] = loose[a] || { a, e: null, list: [] }).list.push(t);
      }
    });
  groups.push(...Object.values(loose));
  /* 같은 칸 안에서는 실제 시각 순서대로 */
  const gt = g => (g.e ? g.e.start : Math.min(...g.list.map(t => t.start)));
  groups.sort((x, y) => x.a - y.a || gt(x) - gt(y) || (x.e ? 0 : 1) - (y.e ? 0 : 1));
  /* 일정 안 할 일은 자기 시각에 맞는 줄에 (놓은 자리 그대로) */
  groups.forEach(g => {
    g.list.sort((p, q) => p.start - q.start);
    let k = 0;
    g.pos = g.list.map(t => {
      const want = g.e ? (t.row != null ? t.row : Math.max(0, Math.floor((t.start - g.e.start) / 30))) : 0;
      const v = Math.max(k, want);
      k = v + 1;
      return v;
    });
    g.rn = g.list.length ? g.pos[g.pos.length - 1] + 1 : 0;
  });
  const slotH = Array(48).fill(R);
  const calcSlotY = () => {
    slotY = [0];
    for (let i = 0; i < 48; i++) slotY.push(slotY[i] + slotH[i]);
  };
  calcSlotY();
  const foldH = 22,
    ws = Math.floor(W0 / 30),
    bs = Math.min(48, Math.ceil(B0 / 30)),
    lateBed = B0 >= 1440,
    firstA = groups.length ? Math.min(...groups.map(g => g.a)) : 48,
    lastA = groups.length ? Math.max(...groups.map(g => (g.e ? Math.ceil(g.e.end / 30) - 1 : g.a))) : -1;
  const bedLineH = 24,
    fm = slp.mode === 'fold',
    foldTop = fm ? Math.min(ws, firstA) : 0,
    foldEnd = fm ? Math.max(bs, lastA + 1) : 48,
    tail =
      fm && lateBed && foldEnd >= 48
        ? bedLineH
        : 0; /* 취침이 자정 이후면 24시 아래에 취침 줄을 하나 더 붙임 */
  if (fm) {
    if (foldTop > 0) {
      for (let i = 0; i < foldTop; i++) slotH[i] = 0;
      slotH[0] = foldH;
    }
    if (foldEnd < 48) {
      for (let i = foldEnd + 1; i < 48; i++) slotH[i] = 0;
      slotH[foldEnd] = bedLineH;
    }
    calcSlotY();
  }
  let last = fm && foldTop > 0 ? foldH : 0;
  const rows = [];
  groups.forEach((g, gi) => {
    const nextA = gi + 1 < groups.length ? groups[gi + 1].a : 48,
      n = Math.max(g.e ? 2 : 1, g.rn);
    let u = g.e ? Math.ceil(g.e.end / 30) : g.a - (g.a % 2) + 2;
    u = Math.min(48, Math.max(g.a + 1, Math.min(u, Math.max(nextA, g.a + 1))));
    const top = Math.max(slotY[g.a], last);
    if (top + n * R > slotY[u]) {
      slotH[u - 1] += top + n * R - slotY[u];
      calcSlotY();
    }
    rows.push({ g, top });
    last = top + n * R;
  });
  /* 수면: 접기 = 빈 새벽·밤 칸을 띠 하나로, 흐리게 = 칸은 두고 색만 */
  for (let i = 0; i <= 24; i++) {
    const a = i * 2;
    if (fm && ((a > 0 && a < foldTop) || (a > foldEnd && a < 48))) continue;
    h += `<div class="hr" style="top:${slotY[a] + (a === 48 ? tail : 0)}px"><span>${i < 24 && !(fm && ((a === 0 && foldTop > 0) || (a === foldEnd && foldEnd < 48))) ? p2(i) : ''}</span></div>`;
    if (i < 24 && !(fm && (a + 1 < foldTop || a + 1 >= foldEnd)))
      h += `<div class="hr half" style="top:${slotY[a + 1]}px"></div>`;
  }
  const ZZ = `<span class="zz"><i>z</i><i>z</i><i>Z</i></span>`;
  /* 수면: 잠은 일어난 날에 한 번만. 맨 위 = 어젯밤 잠 전체(잔 시간 계산), 맨 아래 = 오늘 밤 취침 시각만 얇은 줄로 */
  const pBed = slpOf(addD(sel, -1)).bed,
    dur = durTxt;
  const slTop = w =>
    _t('수면 · {0}–{1} · {2}', pBed >= 720 ? hm(pBed) : pBed > 0 ? hm(pBed) : '00:00', hm(w), dur(w - pBed));
  const slBot = b => _t('취침 · {0}', hm(b));
  if (fm) {
    if (foldTop > 0)
      h += `<div class="slpb" data-slp="top" style="top:${slotY[0]}px;height:${foldH - 1}px"><span class="slt">${slTop(W0)}</span>${ZZ}</div>`;
    if (foldEnd < 48)
      h += `<div class="slpb end" data-slp="bot" style="top:${slotY[foldEnd]}px;height:${bedLineH - 1}px"><span class="slt">${slBot(B0)}</span></div>`;
    else if (tail)
      h += `<div class="slpb end" data-slp="bot" style="top:${slotY[48]}px;height:${bedLineH - 1}px"><span class="slt">${slBot(B0)}</span></div>`;
  }
  /* 실제로 잔 구간 = 설정한 수면 시간 중 그날 기록이 없는 부분 */
  const TOT = slotY[48],
    lanes = evs.reduce((m, e) => Math.max(m, e._c + 1), 1),
    LW = 3,
    TX = 30 + LW + 8;
  $('tl').style.setProperty('--tx', TX + 'px');
  /* 세로 막대 = 일정 시간 범위. 겹치면 막대가 옆 칸으로 */
  /* 선은 일정 이름이 놓인 줄에서 시작 — 칸이 늘어나도 이름과 어긋나지 않게 */
  const rt = {};
  rows.forEach(({ g, top }) => {
    if (g.e) rt[g.e.id] = [top, top + Math.max(2, g.rn) * R];
  });
  h += `<i class="spine" style="top:0;height:${slotY[48] + tail}px"></i>`;
  evs.forEach(e => {
    const [t0, t1] = rt[e.id] || [yAt(e.start), yAt(e.end)],
      bot = Math.max(yAt(e.end), t1);
    h += `<i class="lane" style="left:30px;top:${t0}px;height:${Math.max(bot - t0 + 1, 6)}px"></i>`; /* 시작·끝 가로선에 딱 맞게 (선 1px 포함) */
  });
  /* 끌어다 놓을 때 '보이는 자리'로 소속 일정을 정하려고 줄 위치 기억 */
  hitRows = rows
    .map(({ g, top }, ri) => {
      if (!g.e) return null;
      const nx = ri + 1 < rows.length ? rows[ri + 1].top : TOT;
      return { id: g.e.id, top, bot: Math.max(top + Math.max(2, g.rn) * R, Math.min(nx, yAt(g.e.end))) };
    })
    .filter(Boolean);
  rows.forEach(({ g, top }, ri) => {
    if (g.e) {
      const nx = ri + 1 < rows.length ? rows[ri + 1].top : TOT,
        two = true,
        eh = Math.max(2 * R, Math.min(nx, Math.max(yAt(g.e.end), top + Math.max(2, g.rn) * R)) - top);
      h += `<button class="et${two ? ' two' : ''}" data-id="${esc(g.e.id)}" style="top:${top}px;height:${eh}px"><b>${nmImp(g.e)}</b><small>${hm(g.e.start)}–${hm(g.e.end)}</small></button>`;
    }
    g.list.forEach((t, i) => {
      h += `<div class="td${t.done ? ' done' : ''}${g.e ? '' : ' loose'}" style="top:${top + g.pos[i] * R}px"><button class="ck" data-ck="${esc(t.id)}" aria-label="${t.done ? T_UNDO : T_DONE}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${nmImp(t)}</button>${g.e ? '' : `<span class="ltm2">${hm(t.start)}</span>`}</div>`;
    });
  });
  if (sel === T)
    h += `<div class="nowl" id="nowl" style="top:${yAt(nowMin())}px"><b>${hm(nowMin())}</b></div>`;
  /* 빈 날 안내: 지금 시각 아래, 자기 전이 가까우면 아침 쪽에 (수면 띠와 겹치지 않게) */
  $('tl').innerHTML = h;
  $('tl').style.height = TOT + tail + 'px';
}
/* 시계 */
const C = 180,
  RO = 150,
  RI = 70;
const ang = m => (m / 1440) * 2 * Math.PI - Math.PI / 2;
const pt = (r, m) => [(C + r * Math.cos(ang(m))).toFixed(2), (C + r * Math.sin(ang(m))).toFixed(2)];
function seg(s, e, ro, ri) {
  const L = e - s > 720 ? 1 : 0,
    [a, b] = pt(ro, s),
    [c, d] = pt(ro, e),
    [f, g] = pt(ri, e),
    [h, k] = pt(ri, s);
  return `M${a} ${b}A${ro} ${ro} 0 ${L} 1 ${c} ${d}L${f} ${g}A${ri} ${ri} 0 ${L} 0 ${h} ${k}Z`;
}
/* 글자의 '보이는 부분'이 (x,y) 한가운데에 오도록 놓을 자리. 글꼴의 위아래 여백 때문에 은근히 틀어지는 것을 막음 */
let inkCx = null;
const inkAt = (lines, fs, LH, x, y) => {
  inkCx = inkCx || document.createElement('canvas').getContext('2d');
  inkCx.font = `700 ${fs * 10}px ${getComputedStyle(document.body).fontFamily}`;
  const M = lines.map(l => inkCx.measureText(l)),
    n = lines.length - 1;
  return {
    xs: M.map(m => (+x + (m.width - m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 20).toFixed(2)),
    y: (+y - (n * LH + (M[n].actualBoundingBoxDescent - M[0].actualBoundingBoxAscent) / 10) / 2).toFixed(2)
  };
};
/* 넓은 칸(4시간 이상)은 시간의 중간이 아니라 눈에 보이는 모양의 가운데: 칸의 위아래 중간 높이에서, 그 높이의 좌우 중간 */
const midOf = (a, b) => {
  if (b - a < 240) return pt((RO + RI) / 2, (a + b) / 2);
  let y0 = 1e9,
    y1 = -1e9;
  for (let i = 0; i <= 96; i++)
    for (const r of [RO, RI]) {
      const y = +pt(r, a + ((b - a) * i) / 96)[1];
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const y = (y0 + y1) / 2,
    dy = y - C;
  let best = [0, 0],
    st = null;
  for (let x = C - RO; x <= C + RO + 1; x += 0.5) {
    const dx = x - C,
      q = Math.hypot(dx, dy);
    let m = ((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) * 1440;
    while (m < a) m += 1440;
    while (m - 1440 >= a) m -= 1440;
    const on = q >= RI && q <= RO && m <= b;
    if (on && st === null) st = x;
    if (!on && st !== null) {
      if (x - st > best[1] - best[0]) best = [st, x];
      st = null;
    }
  }
  const x = (best[0] + best[1]) / 2,
    q = Math.hypot(x - C, dy);
  let m = ((Math.atan2(dy, x - C) + Math.PI / 2) / (2 * Math.PI)) * 1440;
  while (m < a) m += 1440;
  while (m - 1440 >= a) m -= 1440;
  /* 위나 아래를 감싸는 긴 칸은 그 높이가 구석이 되므로 시간의 중간에 둠 */
  return best[1] && Math.abs(q - (RO + RI) / 2) < 16 && Math.abs(m - (a + b) / 2) <= 90
    ? [x.toFixed(2), y.toFixed(2)]
    : pt((RO + RI) / 2, (a + b) / 2);
};
/* zzZ 자리: 넓은 수면 칸(4시간 이상)은 부채꼴 넓이의 무게중심. 띠 밖으로는 안 나가게 */
const zzOf = (a, b) => {
  const r0 = (RO + RI) / 2;
  if (b - a < 240) return pt(r0, (a + b) / 2);
  const h = ((b - a) / 1440) * Math.PI,
    rc = (((2 / 3) * (RO ** 3 - RI ** 3)) / (RO ** 2 - RI ** 2)) * (Math.sin(h) / h);
  return pt(Math.min(RO - 14, Math.max(RI + 14, rc)), (a + b) / 2);
};
/* 시계의 수면 칸(화면·영수증 같이 씀). '수면·잠' 일정은 합치고, 다른 일정과 겹치는 시간은 뺀 나머지 */
const slpSlots = evs => {
  const slE = slp.mode === 'off' ? [] : evs.filter(isSleepEv),
    slP = [];
  if (slp.mode !== 'off') {
    const o = slpOf(sel);
    let B = o.bed < 720 ? o.bed + 1440 : o.bed,
      W = o.wake;
    slE.forEach(e => {
      if (e.start >= 720) B = Math.min(B, e.start);
      else W = Math.max(W, Math.min(e.end, 720));
    });
    let cur = B - 1440;
    evs
      .filter(e => !slE.includes(e))
      .flatMap(e => [
        [e.start, e.end],
        [e.start - 1440, e.end - 1440]
      ])
      .sort((a, b) => a[0] - b[0])
      .forEach(([a, b]) => {
        if (b <= cur || a >= W) return;
        if (a > cur) slP.push([cur, a]);
        cur = Math.max(cur, b);
      });
    if (cur < W) slP.push([cur, W]);
  }
  return { slE, slP };
};
function renderClock() {
  const day = items.filter(i => i.date === sel),
    evs = layoutEv(day.filter(i => i.type === 'ev')),
    tds = day.filter(i => i.type === 'td').sort((a, b) => a.start - b.start),
    d = pd(sel);
  /* 시계 윗줄: 할 일 숫자·메모 칸 없이 영수증만 (2026-12-25) */
  let s = sumBar([]) + `<svg class="clk" viewBox="-6 -6 372 372" role="img" aria-label="${_t('24시간 원형 일정')}">`;
  const boxes = [],
    late = [];
  let lab = ''; /* 이름은 모아 뒀다가 현재 시각 점선 위에 그림 */
  /* 겹치면 칸을 쪼개지 않고 긴 일정 위에 짧은 일정을 겹쳐 그림 */
  /* 겹치는 일정은 시계에서 한 칸으로 묶음: 가장 긴 일정 이름 + '외 n' */
  /* 수면: 하루 화면과 같은 규칙. '수면·잠'으로 적은 일정은 합치고, 다른 일정과 겹치는 시간은 뺀 나머지만 한 칸으로 */
  const { slE, slP } = slpSlots(evs);
  const order = [];
  {
    const so = evs.filter(e => !slE.includes(e)).sort((p, q) => p.start - q.start);
    let g = null;
    so.forEach(e => {
      if (g && e.start < g.end) {
        g.list.push(e);
        g.end = Math.max(g.end, e.end);
      } else {
        g = { start: e.start, end: e.end, list: [e] };
        order.push(g);
      }
    });
    order.forEach(g => {
      const m = g.list.slice().sort((p, q) => q.end - q.start - (p.end - p.start))[0];
      g.id = m.id;
      g.name = m.title;
      g.mk = t =>
        (g.list.length > 1 ? _t('{0} 외\u00A0{1}', t, g.list.length - 1) : t) +
        (g.list.some(i => i.star) ? ' ' + impC() : '');
      g.title = g.mk(m.title);
    });
  }
  s += `<circle cx="${C}" cy="${C}" r="${RO}" fill="none" stroke="#000" stroke-width="1"/><circle cx="${C}" cy="${C}" r="${RI}" fill="none" stroke="#000" stroke-width="1"/>`;
  for (let h = 0; h < 24; h++) {
    const m = h * 60,
      big = h % 6 === 0,
      [x1, y1] = pt(RO, m),
      [x2, y2] = pt(RO + (big ? 8 : 4), m),
      [tx, ty] = pt(RO + 20, m),
      K = inkAt([String(h)], big ? 13 : 10.5, 0, tx, ty);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1"/><text x="${K.xs[0]}" y="${K.y}" font-size="${big ? 13 : 10.5}" font-weight="${big ? 800 : 500}" text-anchor="middle">${h}</text>`;
  }
  const deg = m => (m / 1440) * 360 - 90;
  const slM = slP.reduce((m, x) => (!m || x[1] - x[0] > m[1] - m[0] ? x : m), null);
  slP.forEach(x => {
    s += `<path class="arc a-line" data-slp="top" d="${seg(x[0], x[1], RO, RI)}"><title>${_t('수면 시간')}</title></path>`;
    /* 가장 긴 칸에만 zzZ. 너무 얇으면 글자 없이 칸만. 큰 Z 쪽으로 쏠려 보여 글자 무게 중심을 칸 가운데에 맞춤 */
    if (x === slM && x[1] - x[0] >= 60) {
      const [zx, zy] = zzOf(x[0], x[1]);
      lab += `<text class="el" data-slp="top" x="${+zx - 1.8}" y="${+zy + 7.2}" text-anchor="middle" style="font-weight:800"><tspan font-size="9">z</tspan><tspan font-size="12" dx="1" dy="-2">z</tspan><tspan font-size="15" dx="1" dy="-2">Z</tspan></text>`;
    }
  });
  order.forEach((e, oi) => {
    const ro = RO,
      ri = RI;
    e._n = 1;
    s += `<path class="arc a-line" data-id="${esc(e.id)}" d="${seg(e.start, Math.max(e.end, e.start + 5), ro, ri)}"><title>${esc(e.title)}</title></path>`;
    {
      /* 겹치면 다른 일정과 안 겹치는 구간 가운데에 이름 */
      let sa = e.start,
        sb = e.end;
      {
        const oth = [].sort((p, q) => p.start - q.start);
        let cur = e.start,
          best = [0, 0];
        oth.forEach(o => {
          if (o.start > cur && o.start - cur > best[1] - best[0]) best = [cur, Math.min(o.start, e.end)];
          cur = Math.max(cur, o.end);
        });
        if (e.end - cur > best[1] - best[0]) best = [cur, e.end];
        if (oth.length) {
          sa = best[0];
          sb = best[1];
        }
      }
      const mm = (sa + sb) / 2,
        rm0 = (ro + ri) / 2,
        rm = rm0,
        [x, y] = midOf(sa, sb),
        th = ang(mm),
        band = ro - ri,
        len = ((rm0 * (sb - sa)) / 1440) * 2 * Math.PI;
      const ca = Math.max(0.05, Math.abs(Math.cos(th))),
        sa2 = Math.max(0.05, Math.abs(Math.sin(th)));
      const wrap = (ttl, n) => {
        const ln = [];
        ttl
          .split(/ +/)
          .filter(Boolean)
          .forEach(w => {
            while (w.length > n) {
              ln.push(w.slice(0, n));
              w = w.slice(n);
            }
            const l = ln.length ? ln[ln.length - 1] : null;
            if (l !== null && (l + ' ' + w).length <= n) ln[ln.length - 1] = l + ' ' + w;
            else ln.push(w);
          });
        return ln;
      };
      /* 글자 상자의 테두리 점들이 모두 칸(부채꼴) 안에 들어오는 가장 큰 글자 크기·줄바꿈을 고름 */
      const inside = (px, py) => {
        const dx = px - C,
          dy = py - C,
          r = Math.hypot(dx, dy);
        if (r < ri + 2.5 || r > ro - 2.5) return false;
        let m = ((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) * 1440;
        if (m < 0) m += 1440;
        const pad = (1.5 / (r * 2 * Math.PI)) * 1440;
        return m >= e.start + pad && m <= e.end - pad;
      };
      const ok = (w, hh) => {
        const x0 = +x - w / 2,
          y0 = +y - hh / 2;
        for (let i = 0; i <= 4; i++)
          for (let j = 0; j <= 2; j++) {
            if (j === 1 && i > 0 && i < 4) continue;
            if (!inside(x0 + (w * i) / 4, y0 + (hh * j) / 2)) return false;
          }
        return true;
      };
      /* 이름 하나를 적어 봄. 자리가 없으면 false */
      const put = ttl => {
        let fit = null;
        const wl = Math.max(...ttl.split(/ +/).map(w => w.length)),
          lay = lo => {
            const fs = 9.5,
              LH = fs * 1.2,
              cw = fs * 1.05;
            for (let n = ttl.length; n >= lo; n--) {
              const ln = wrap(ttl, n),
                w = Math.max(...ln.map(l => l.length)) * cw,
                hh = ln.length * LH;
              if (ok(w, hh)) return { fs, LH, ln, w, h: hh };
            }
            return null;
          };
        /* 단어 중간을 쪼개기 전에, 칸 방향으로 눕혀 한 줄에 들어가면 그쪽을 씀(띄어쓰기가 없는 일본어는 그대로 쪼갬) */
        const lie = ttl.length * 9.5 * 1.05 <= band - 8 && 9.5 * 1.15 <= len - 3;
        fit = lay(LANG === 'ja' ? 2 : Math.max(2, wl));
        if (!fit && !lie) fit = lay(2);
        if (fit) {
          const bx = [+x - fit.w / 2, +y - fit.h / 2, +x + fit.w / 2, +y + fit.h / 2];
          if (!boxes.some(b => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1])) {
            boxes.push(bx);
            const K = inkAt(fit.ln, fit.fs, fit.LH, x, y);
            lab += `<text class="el" data-id="${esc(e.id)}" x="${x}" y="${K.y}" font-size="${fit.fs}" text-anchor="middle">${fit.ln.map((l, i) => `<tspan x="${K.xs[i]}" dy="${i ? fit.LH : 0}">${esc(l)}</tspan>`).join('')}</text>`;
            return true;
          }
        }
        {
          /* 가로로 안 들어가는 얇은 칸: 칸 방향(반지름)으로 눕혀 가운데 */
          const arcW = len - 3;
          for (const fs of [9.5, 8.5, 7.5]) {
            const w = ttl.length * fs * 1.05;
            if (w <= band - 8 && fs * 1.15 <= arcW) {
              let a = deg(mm);
              const rot = a > 90 && a < 270 ? a - 180 : a,
                K = inkAt([ttl], fs, 0, x, y);
              lab += `<text class="el" data-id="${esc(e.id)}" x="${K.xs[0]}" y="${K.y}" font-size="${fs}" transform="rotate(${rot.toFixed(1)} ${x} ${y})" text-anchor="middle">${esc(ttl)}</text>`;
              return true;
            }
          }
        }
        return false;
      };
      /* 긴 이름은 들어가는 만큼만 앞부분을 적고 … */
      if (!put(e.title))
        for (let k = Math.min(24, e.name.length - 1); k >= 2; k--)
          if (put(e.mk(e.name.slice(0, k).trimEnd() + '…'))) break;
    }
  });
  const nums = {};
  s += `<text x="${C}" y="${C - 2.8}" font-size="20" font-weight="800" text-anchor="middle">${d.getMonth() + 1}.${d.getDate()}</text><text x="${C}" y="${C + 15.2}" font-size="11" font-weight="600" text-anchor="middle">${D_.wdl(d)}${sel === T ? _t(' · 오늘') : ''}</text>`;
  if (sel === T) {
    const n = nowMin(),
      [x0, y0] = pt(RI, n),
      [x, y] = pt(RO + 4, n);
    s += `<line x1="${x0}" y1="${y0}" x2="${x}" y2="${y}" stroke="#000" stroke-width="1" stroke-dasharray="2 3"/><circle cx="${x}" cy="${y}" r="6" fill="#000" stroke="#fff" stroke-width="2.5"/>`;
  }
  s += lab + `</svg>`;
  /* 아래 목록: 일정마다 그 할 일을 칩으로 묶음 */
  const chip = t =>
    `<span class="cc${t.done ? ' done' : ''}"><button class="ck" data-ck="${esc(t.id)}" aria-label="${t.done ? T_UNDO : T_DONE}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button></span>`;
  const evIds = new Set(evs.map(e => e.id)),
    rows = [
      ...evs.map(e => ({ e, s: e.start })),
      ...tds.filter(t => !t.parent || !evIds.has(t.parent)).map(t => ({ t, s: t.start }))
    ].sort((a, b) => a.s - b.s || (a.e ? -1 : 1));
  s += rows.length
    ? `<ul class="log">${rows
        .map(r => {
          if (r.t)
            return `<li class="lo"><span class="lt">${hm(r.t.start)}</span><div class="cs">${chip(r.t)}</div></li>`;
          const e = r.e,
            sub = tds.filter(t => t.parent === e.id);
          return `<li><span class="lt">${hm(e.start)}–${hm(e.end)}</span><div class="lb2">${nums[e.id] ? `<b class="nb3">${nums[e.id]}</b>` : ''}<button class="ln" data-id="${esc(e.id)}">${esc(nm(e))}</button>${sub.length ? `<div class="cs">${sub.map(chip).join('')}</div>` : ''}</div></li>`;
        })
        .join('')}</ul>`
    : `<p class="empty">${_t('비어 있는 하루')}</p>`;
  $('vClock').innerHTML = s;
}
/* 주간 */
function renderWeekView() {
  const st = weekStart(sel),
    wk = ymd(st),
    days = [];
  for (let i = 0; i < 7; i++) {
    const x = new Date(st);
    x.setDate(st.getDate() + i);
    days.push(x);
  }
  const keys = days.map(ymd),
    wt = items.filter(i => i.type === 'td' && keys.includes(i.date));
  const rem = items.filter(i => i.type === 'td' && i.date === T && !i.done).length;
  const wev = items.filter(i => i.type === 'ev' && keys.includes(i.date)).length;
  let h =
    sumBar(
      [
        [_t('일정'), wev],
        [_t('할 일'), `${wt.filter(i => i.done).length}/${wt.length}`],
        ...(keys.includes(T) ? [[_t('오늘 남음'), rem]] : [])
      ],
      wev
        ? `<button class="wvb" id="wvb" aria-expanded="${wevOpen}">${_t(wevOpen ? '일정 접기' : '일정 펴기')}</button>`
        : ''
    ) + `<div class="wg">`;
  days.forEach((x, i) => {
    const k = keys[i],
      its = items.filter(t => t.date === k),
      tds = its.filter(t => t.type === 'td').sort((a, b) => a.start - b.start),
      evs = its.filter(t => t.type === 'ev').sort((a, b) => a.start - b.start);
    h += `<div class="wd${k === T ? ' today' : ''}${rest[k] && its.length ? (tds.length > 1 ? ' off' : ' off few') : ''}">${rest[k] ? STAMP(its.length ? 'swk side' : 'swk') : ''}<div class="wh"><button class="go" data-go="${k}"><b>${x.getDate()}</b><small>${WD[x.getDay()]}</small></button><button class="pl" data-addd="${k}" aria-label="${_t('{0}일 할 일 추가', x.getDate())}"><svg width="11" height="11" viewBox="0 0 11 11"><path d="M5.5 1v9M1 5.5h9" stroke="currentColor" stroke-width="1.5"/></svg></button></div>
  ${evs.length && wevOpen ? `<button class="evn evl" data-go="${k}" aria-label="${esc(_t('일정 {0}개', evs.length) + ': ' + evs.map(nm).join(', '))}">${esc(evs.map(nm).join(' › '))}</button>` : ''}
  <ul class="wl">${tds.map(t => `<li class="${t.done ? 'done' : ''}"><button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button></li>`).join('')}</ul>
  ${evs.length && !wevOpen ? `<button class="evn" data-go="${k}">${_t('일정 {0}개', evs.length)}</button>` : ''}</div>`;
  });
  h += `<div class="wd memo"><label class="lbl" for="memo">${_t('이번 주 메모')}</label><input class="fld" id="memo" maxlength="80" placeholder="${_t('이번 주에 남길 말')}" value="${esc(memos[wk] || '')}"></div></div>`;
  $('vWeek').innerHTML = h;
}
/* 덤프 두 칸 배치: 긴 글은 말줄임(…). 누른 글(dumpFull)만 한 줄을 다 써서 끝까지 보임 */
let dumpFull = null;
function dumpLay() {
  document.querySelectorAll('#chips .dg').forEach(g => {
    const t = g.firstChild,
      cut = t.scrollWidth > t.clientWidth + 1;
    g.classList.toggle('cut', cut);
    g.classList.toggle('o', cut && dumpFull === t.dataset.dp);
  });
}
function renderDump() {
  const d = $('dump'),
    on = view === 'day';
  d.hidden = !on;
  document.body.classList.toggle('dd', on);
  if (!on) return;
  const L = inbox.filter(i => !i.done),
    keep = $('chips') ? $('chips').scrollTop : 0;
  document.body.classList.toggle('dopen', dumpOpen);
  d.innerHTML = `<div class="dh">${_t('덤프 {0}', L.length)}<button class="dmore" id="dmore" hidden></button></div>${L.length ? `<div class="chips${dumpOpen ? ' open' : ''}" id="chips">${L.map(t => `<span class="dg"><span class="dchip" data-dp="${esc(t.id)}">${esc(t.title)}</span><button class="cx" data-dpx="${esc(t.id)}" aria-label="${esc(T_DEL(t.title))}">✕</button></span>`).join('')}</div>` : `<div class="em">${_t('생각나는 할 일을 일단 적어 두세요')}</div>`}<form id="dpf"><input class="fld" id="dpi" placeholder="${_t('덤프에 적기')}" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">${_t('적기')}</button></form>`;
  dumpLay();
  if ($('chips')) {
    $('chips').classList.toggle('scr', dumpOpen && $('chips').scrollHeight > $('chips').clientHeight + 2);
    $('chips').scrollTop = keep;
  }
  setTimeout(() => {
    const ch = $('chips'),
      mo = $('dmore');
    if (ch && mo) {
      const over = ch.scrollHeight > ch.clientHeight + 2;
      mo.hidden = !(over || dumpOpen);
      mo.textContent = dumpOpen ? _t('접기') : _t('모두 보기');
    }
  });
}
function render() {
  renderDump();
  renderTop();
  $('tabs')
    .querySelectorAll('button')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
  $('vDay').hidden = view !== 'day';
  $('vClock').hidden = view !== 'clock';
  $('vWeek').hidden = view !== 'week';
  $('vMonth').hidden = view !== 'month';
  $('week').hidden = view === 'week' || view === 'month';
  {
    const wm = view === 'week' || view === 'month',
      w = $('wkn');
    w.hidden = !wm;
    if (wm) {
      const d = pd(sel);
      let L = _t('지난 주'),
        R = _t('다음 주');
      if (view === 'month') {
        L = D_.mon((d.getMonth() + 11) % 12);
        R = D_.mon((d.getMonth() + 1) % 12);
      }
      w.innerHTML = `<button data-sh="-1">${L}</button><button data-sh="1">${R}</button>`;
    }
    $('prev').setAttribute('aria-label', _t(view === 'month' ? '이전 달' : '이전 주'));
    $('next').setAttribute('aria-label', _t(view === 'month' ? '다음 달' : '다음 주'));
  }
  renderWeek();
  if (view === 'day') {
    renderSum();
    fitH();
    renderTL();
  } else if (view === 'clock') renderClock();
  else if (view === 'month') renderMonth();
  else {
    renderWeekView();
    const s = weekStart(sel),
      e = new Date(s);
    e.setDate(s.getDate() + 6);
    $('mon').textContent = `${D_.md(s.getMonth(), s.getDate())} – ${D_.md(e.getMonth(), e.getDate())}`;
  }
}
/* 한달: 달력 + 트래커 */
function renderMonth() {
  const d = pd(sel),
    y = d.getFullYear(),
    m = d.getMonth(),
    first = new Date(y, m, 1),
    lead = (first.getDay() + 6) % 7,
    nd = new Date(y, m + 1, 0).getDate();
  const pre = `${y}-${p2(m + 1)}-`,
    mi = items.filter(i => i.date.startsWith(pre));
  const tds = mi.filter(i => i.type === 'td'),
    done = tds.filter(i => i.done).length,
    evn = mi.length - tds.length;
  $('mon').textContent = D_.ym(y, m);
  $('vMonth').classList.toggle('vmon-s', 'sr'.includes(moFr[0])); /* 시안: 셈셈 결 맞춤 */
  const st = k => {
    const t = tds.filter(i => i.date === k);
    return {
      n: t.length,
      d: t.filter(i => i.done).length,
      e: mi.filter(i => i.date === k && i.type === 'ev').length
    };
  };
  let h = sumBar(
    [
      [_t('일정'), evn],
      [_t('할 일'), `${done}/${tds.length}`],
      [_t('완료율'), `${tds.length ? Math.round((done / tds.length) * 100) : 0}%`]
    ],
    moFr[0] === 'r' ? (mTap === 'day' || mPen === 'top' ? PEN() : '') /* 시안 r: 펜은 그날 칸 제목 줄에 (B는 임시로 위 줄) */ : `<button class="mwr" id="mwr" aria-pressed="${mWrite}">${_t(mWrite ? '적는 중' : '적기|이벤트')}</button>`
  );
  /* 날짜 칸: 위에 날짜 표시, 밑에 이달 중요 이벤트(한달 화면에서 적은 것) 두 줄까지 (2026-12-26) */
  const gw = GW.includes(moFr);
  if (mWrite && gw) h += `<p class="mhint">${_t('눌러서 하루, 끌어서 여러 날')}</p>`;
  h += `<div class="mh${gw ? ' fr-g' : ''} fr-${moFr}${moFr[0] === 'r' ? ' fr-s' + moFr[1] : ''}">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span>${WDS[i]}</span>`).join('')}</div>`;
  if (gw) h += monthWeeks(y, m, lead, nd, st);
  else h += `<div class="mg mev mk-${moMk} fr-${moFr}">`;
  if (!gw) {
  const pnd = new Date(y, m, 0).getDate(); /* 앞뒤 달 날짜는 흐리게(구글 캘린더 느낌 시안에서만 보임) */
  for (let i = 0; i < lead; i++) h += `<span class="mc x"><span class="md">${pnd - lead + 1 + i}</span></span>`;
  for (let dd = 1; dd <= nd; dd++) {
    const k = pre + p2(dd),
      q = st(k),
      pc = q.n ? Math.round((q.d / q.n) * 100) : 0;
    const cs = rest[k] ? 'rest' : !q.n ? '' : q.d === q.n ? 'all' : k > T ? 'fut' : 'part';
    const me = mevs[k] || [];
    h += `<button class="mc${k === T ? ' today' : ''}${k === sel ? ' on' : ''}" data-go="${k}" aria-label="${rest[k] ? _t('{0} {1} 쉬는 날', D_.md(m, dd), '') : _t('{0} 할 일 {1}/{2}', D_.md(m, dd), q.d, q.n)}${me.length ? ' · ' + esc(me.join(', ')) : ''}"><span class="md ${cs}">${dd}</span>${me
      .slice(0, 2)
      .map(t => `<span class="mtx">${esc(t)}</span>`)
      .join('')}${me.length > 2 ? `<span class="mmo">+${me.length - 2}</span>` : ''}</button>`;
  }
  const tail = (7 - ((lead + nd) % 7)) % 7;
  for (let i = 0; i < tail; i++) h += `<span class="mc x"><span class="md">${i + 1}</span></span>`;
  h += '</div>';
  }
  h += `<div class="mlg mk-${moMk}"><span><i class="md all">7</i>${_t('다 함')}</span>${moMk === 'c' ? `<span><i class="md part">7</i>${_t('남음')}</span>` : ''}<span><i class="md rest">7</i>${_t('쉬는 날')}</span></div>`;
  /* 이번 달에 가장 많이 한 것 순서 (할 일은 체크한 날, 일정은 지나간 날) */
  const pre2 = pre,
    mon = items.filter(i => i.date.startsWith(pre2)),
    nowM = nowMin(),
    stat = {};
  mon.forEach(i => {
    const o = (stat[i.title] = stat[i.title] || {});
    const d = (o[i.date] = o[i.date] || { n: 0, ok: 0 });
    d.n++;
    if (i.type === 'td' ? i.done : i.date < T || (i.date === T && i.end <= nowM)) d.ok++;
  });
  const dayState = (name, k) => {
    const d = (stat[name] || {})[k];
    if (!d) return '';
    if (d.ok === d.n) return 'all';
    return k > T ? 'fut' : 'none';
  };
  const doneDays = name => Object.values(stat[name]).filter(d => d.ok === d.n).length;
  const rep = Object.keys(stat)
    .map(n => [n, doneDays(n), Object.keys(stat[n]).length])
    .filter(x => x[1] >= 3)
    .sort((x, y) => y[1] - x[1] || y[2] - x[2])
    .slice(0, 6)
    .map(x => x[0]);
  /* 시안 r: 달력 밑 칸 = 그날 | 이번 달. 그날은 고른 날의 중요 이벤트·일정·할 일, 이번 달은 많이 한 것 (2026-12-26) */
  const rr = moFr[0] === 'r' && mTap === 'panel',
    tabd = mTk === 'tab' ? mTab : 'day',
    fold = rr && (mTk === 'none' || (mTk === 'tab' && mTab === 'day'));
  if (rr) {
    if (mTk === 'tab') h += `<div class="mtab"><button data-mtab="day" aria-pressed="${mTab === 'day'}">${_t('그날')}</button><button data-mtab="mon" aria-pressed="${mTab === 'mon'}">${_t('이번 달')}</button>${mPen === 'tab' ? PEN() : ''}</div>`;
    if (tabd === 'day') {
      const its = items.filter(i => i.date === sel),
        evs = its.filter(i => i.type === 'ev').sort((a, b) => a.start - b.start),
        tdl = its.filter(i => i.type === 'td'),
        dm = [...mrng.filter(r => r.s <= sel && r.e >= sel).map(r => r.t), ...(mevs[sel] || [])],
        sd = pd(sel);
      h += monthDay(sel, sd, dm, evs, tdl);
    }
  }
  h += `<div class="trk${fold ? ' x' : ''}"><div class="tk-h"><span class="lbl">${_t('이번 달 많이 한 것')}</span><span class="tk-l"><i class="q all"></i>${_t('함')}<i class="q none"></i>${T_NOT}</span></div><div class="tkg">`;
  (fold ? [] : rep).forEach(name => {
    let dn = 0,
      past = 0,
      cells = '';
    for (let i = 0; i < lead; i++) cells += '<i></i>';
    for (let dd = 1; dd <= nd; dd++) {
      const k = pre + p2(dd),
        c = dayState(name, k);
      if (c === 'all') {
        dn++;
        past++;
      } else if (c === 'none') past++;
      cells += `<button class="q ${c}${k === T ? ' tday' : ''}" data-go="${k}" aria-label="${D_.day(dd)} ${esc(name)} ${c === 'all' ? _t('함') : c === 'none' ? T_NOT : c === 'fut' ? _t('예정') : _t('없음')}">${dd}</button>`;
    }
    const pc = past ? Math.round((dn / past) * 100) : 0;
    h += `<div class="tkc"><div class="tkc-h"><b>${esc(name)}</b><span>${dn}/${past} · ${pc}%</span></div><div class="tkw">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span>${WDS[i]}</span>`).join('')}</div><div class="tkd">${cells}</div></div>`;
  });
  h += '</div>';
  if (!rep.length && !fold)
    h += `<p class="tk-note">${_t('이번 달에 세 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요')}</p>`;
  h += '</div>';
  $('vMonth').innerHTML = h;
}
/* 한달 날짜 표시 비교용(미리보기): h 형광펜 / b 굵기 / h2·hb·b2·hb2 다듬기 (c·u·k 남겨 둠). 고른 뒤 지움 */
/* 한달 밑 칸 '그날' 목록 (2026-12-26 시안 mDl): 머리는 주간 칸처럼 '24 목 ›' + 펜. d1 한 목록 칸 맞춤 / d2 구역 나눔 / d3 시간순 */
function monthDay(k, sd, dm, evs, tdl) {
  const hol = HOL[k] && LANG === 'ko' ? `<small>${HOL[k]}</small>` : '';
  let h = `<div class="mday md-${mDl}"><div class="mdh"><button class="mdt" data-go="${k}" aria-label="${_t('하루 보기')}"><b>${sd.getDate()}</b><span class="mwd">${WD[sd.getDay()]}</span>${hol}<span class="mgo" aria-hidden="true">›</span></button>${mPen === 'day' ? PEN() : ''}</div>`;
  if (!dm.length && !evs.length && !tdl.length) return h + `<p class="mdn">${_t('일정·할 일 없음')}</p></div>`;
  const rowE = t => `<li class="mr me"><span class="mc1"><i class="mbr"></i></span><span class="mt"><b>${esc(t)}</b></span></li>`,
    rowV = i => `<li class="mr mv"><span class="mc1 tm">${hm(i.start)}</span><button class="mt" data-id="${esc(i.id)}">${esc(nm(i))}</button></li>`,
    rowT = (t, tm) => `<li class="mr mtd${t.done ? ' done' : ''}"><span class="mc1${tm ? ' tm' : ''}">${tm ? hm(t.start) : `<button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button>`}</span>${tm ? `<button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button>` : ''}<button class="mt" data-id="${esc(t.id)}">${esc(nm(t))}</button></li>`;
  const ckb = t => `<button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button>`,
    imp = dm.length ? `<p class="mim"><i class="mbr"></i>${dm.map(t => `<b>${esc(t)}</b>`).join('<span class="msp">·</span>')}</p>` : '',
    chipT = t => `<span class="mch${t.done ? ' done' : ''}">${ckb(t)}<button class="mt" data-id="${esc(t.id)}">${esc(nm(t))}</button></span>`,
    chipV = i => `<span class="mch"><span class="tm">${hm(i.start)}</span><button class="mt" data-id="${esc(i.id)}">${esc(nm(i))}</button></span>`;
  if (mDl === 'e1') {
    h += imp + `<div class="m2c"><div><p class="msl">${_t('일정')}</p>${evs.map(i => `<p class="m2r"><span class="tm">${hm(i.start)}</span><button class="mt" data-id="${esc(i.id)}">${esc(nm(i))}</button></p>`).join('') || '<p class="m2r mdn">-</p>'}</div><div><p class="msl">${_t('할 일')}</p>${tdl.map(t => `<p class="m2r${t.done ? ' done' : ''}">${ckb(t)}<button class="mt" data-id="${esc(t.id)}">${esc(nm(t))}</button></p>`).join('') || '<p class="m2r mdn">-</p>'}</div></div>`;
  } else if (mDl === 'e2') {
    h += imp + (evs.length ? `<p class="msl">${_t('일정')}</p><div class="mfl">${evs.map(chipV).join('')}</div>` : '') + (tdl.length ? `<p class="msl">${_t('할 일')}</p><div class="mfl">${tdl.map(chipT).join('')}</div>` : '');
  } else if (mDl === 'e3') {
    const S0 = 360,
      SPAN = 1080,
      pos = m => Math.max(0, Math.min(100, ((m - S0) / SPAN) * 100));
    h +=
      imp +
      (evs.length
        ? `<p class="msl">${_t('일정')}</p><div class="mtl"><div class="mtlb">${evs.map(i => `<i style="left:${pos(i.start)}%;width:${Math.max(1.5, pos(i.end ?? i.start + 60) - pos(i.start))}%"></i>`).join('')}</div><div class="mtll">${evs.map(i => `<button class="mt" data-id="${esc(i.id)}" style="${pos(i.start) > 55 ? 'right:0;text-align:right' : `left:${pos(i.start)}%`}"><span class="tm">${hm(i.start)}</span> ${esc(nm(i))}</button>`).join('')}</div><div class="mtlx"><span>6</span><span>12</span><span>18</span><span>24</span></div></div>`
        : '') +
      (tdl.length ? `<p class="msl">${_t('할 일')}</p><div class="mfl">${tdl.map(chipT).join('')}</div>` : '');
  } else if (mDl === 'd2') {
    const sec = (l, rows) => (rows ? `<p class="msl">${l}</p><ul class="mdl2">${rows}</ul>` : '');
    h += sec(_t('중요'), dm.map(rowE).join('')) + sec(_t('일정'), evs.map(rowV).join('')) + sec(_t('할 일'), tdl.map(t => rowT(t)).join(''));
  } else if (mDl === 'd3') {
    const all = [...evs.map(i => ['v', i]), ...tdl.map(t => ['t', t])].sort((a, b) => (a[1].start ?? 9999) - (b[1].start ?? 9999));
    h += `<ul class="mdl2">${dm.map(rowE).join('')}${all.map(([x, i]) => (x === 'v' ? rowV(i) : rowT(i, true))).join('')}</ul>`;
  } else h += `<ul class="mdl2">${dm.map(rowE).join('')}${evs.map(rowV).join('')}${tdl.map(t => rowT(t)).join('')}</ul>`;
  return h + '</div>';
}
/* 펜 버튼: 그날 칸 제목 줄 오른쪽. 켜면 달력 날짜를 눌러(끌어) 중요 이벤트 적기 */
const PEN = () =>
  `<button class="mwr pen" id="mwr" aria-pressed="${mWrite}" aria-label="${_t(mWrite ? '적는 중' : '적기|이벤트')}"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15l.8-3.4L12.2 3.2a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L6.4 14.2 3 15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10.8 4.6l2.6 2.6" stroke="currentColor" stroke-width="1.5"/></svg></button>`;
const GW = ['g', 't1', 't2', 't3', 's1', 's2', 'r1', 'r2']; /* 주 한 줄 달력(여러 날 막대) 쓰는 시안 */
let moFr = 'r2', moMk = 'n2',
  mTab = 'day' /* 시안 r 밑 칸: day 그날 / mon 이번 달 */,
  mDl = 'e1' /* 그날 목록: 구역 나눔(d2) 바탕, 덜 나열식 비교 e1 두 칸 / e2 흐름 / e3 시간 막대. 고른 뒤 지움 */,
  mTk = 'tab' /* 이번 달 많이 한 것: 탭으로 정함(2026-12-26) */,
  mPen = 'day' /* 펜 자리 비교: day 그날 제목 줄 / top 맨 위 줄 영수증 옆 / tab 탭 줄 오른쪽. 고른 뒤 지움 */,
  mTap = 'panel' /* 날짜 누르면: panel 밑에 그날(A) / day 하루 화면(B). 고른 뒤 지움 */,
  mWrite = false; /* 적기 켜면 날짜를 눌러 그날 중요 이벤트 적기, 끄면 하루 화면으로 */
$('vMonth').addEventListener('click', e => {
  const tb = e.target.closest('[data-mtab]');
  if (tb) {
    mTab = tb.dataset.mtab;
    if (mTab === 'mon') mWrite = false;
    renderMonth();
    return;
  }
  const ck = e.target.closest('[data-ck]');
  if (ck) {
    const it = items.find(i => i.id === ck.dataset.ck);
    if (it) {
      it.done = !it.done;
      save();
      render();
    }
    return;
  }
  const o = e.target.closest('[data-id]');
  if (o) {
    const it = items.find(i => i.id === o.dataset.id);
    if (it) openSheet(it);
    return;
  }
  if (e.target.closest('#mwr')) {
    mWrite = !mWrite;
    renderMonth();
    return;
  }
  const b = e.target.closest('[data-go]');
  if (b) {
    if (mWrite && b.classList.contains('mc')) return GW.includes(moFr) ? undefined : openMev(b.dataset.go);
    if (moFr[0] === 'r' && mTap === 'panel' && b.classList.contains('mc')) {
      sel = b.dataset.go; /* 시안 r: 날짜 누르면 밑 칸에 그날 보기 */
      mTab = 'day';
      save();
      renderMonth();
      return;
    }
    sel = b.dataset.go;
    setView('day');
  }
});
/* 한국 공휴일(대체공휴일·선거일 포함). 날짜 옆 한 줄에 들어가게 줄인 이름(대체공휴일→대체, 부처님오신날→부처님, 지방선거→선거일). 출처: 한국천문연구원 월력요항 2026·2027 (2027년분은 우주항공청 2026-06-29 발표). 해마다 덧붙임 (2026-12-26) */
const HOL = Object.fromEntries(
  [
    '2026-01-01 신정', '2026-02-16 설날', '2026-02-17 설날', '2026-02-18 설날', '2026-03-01 3·1절', '2026-03-02 대체', '2026-05-05 어린이날',
    '2026-05-24 부처님', '2026-05-25 대체', '2026-06-03 선거일', '2026-06-06 현충일', '2026-07-17 제헌절', '2026-08-15 광복절', '2026-08-17 대체',
    '2026-09-24 추석', '2026-09-25 추석', '2026-09-26 추석', '2026-10-03 개천절', '2026-10-05 대체', '2026-10-09 한글날', '2026-12-25 성탄절',
    '2027-01-01 신정', '2027-02-06 설날', '2027-02-07 설날', '2027-02-08 설날', '2027-02-09 대체', '2027-03-01 3·1절', '2027-05-01 노동절', '2027-05-03 대체',
    '2027-05-05 어린이날', '2027-05-13 부처님', '2027-06-06 현충일', '2027-07-17 제헌절', '2027-07-19 대체', '2027-08-15 광복절', '2027-08-16 대체',
    '2027-09-14 추석', '2027-09-15 추석', '2027-09-16 추석', '2027-10-03 개천절', '2027-10-04 대체', '2027-10-09 한글날', '2027-10-11 대체',
    '2027-12-25 성탄절', '2027-12-27 대체'
  ].map(x => [x.slice(0, 10), x.slice(11)])
);
/* 구글 캘린더 느낌(g): 주마다 한 줄. 칸 위에 날짜, 밑에 이벤트 막대(여러 날 이어지면 칸을 건너 쭉), 세 줄까지 + n (2026-12-26) */
function monthWeeks(y, m, lead, nd, st) {
  const start = new Date(y, m, 1 - lead),
    weeks = Math.ceil((lead + nd) / 7),
    pre = `${y}-${p2(m + 1)}-`,
    LANES = 3;
  /* 여러 날 이벤트 선 모양: 날짜가 겹치는 것끼리 다르게(실선·긴 점선·짧은 점선) */
  const sty = new Map();
  [...mrng]
    .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : b.e.localeCompare(a.e)))
    .forEach(r => {
      const used = [...sty].filter(([o]) => o.s <= r.e && r.s <= o.e).map(([, v]) => v);
      let v = 0;
      while (used.includes(v) && v < 2) v++;
      sty.set(r, v);
    });
  let h = `<div class="mg mev mk-${moMk} fr-g fr-${moFr}${moFr[0] === 'r' ? ' fr-s' + moFr[1] : ''} gw${mWrite ? ' wr' : ''}">`;
  for (let w = 0; w < weeks; w++) {
    const days = [...Array(7)].map((_, c) => {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + c);
      return ymd(d);
    });
    const ws = days[0],
      we = days[6];
    h += `<div class="mwk${we < T ? ' past' : ws <= T && T <= we ? ' now' : ''}">`;
    days.forEach((k, c) => {
      const dd = +k.slice(8);
      if (!k.startsWith(pre)) return (h += `<span class="mc x" style="grid-column:${c + 1}"><span class="md">${dd}</span></span>`);
      const q = st(k),
        cs = rest[k] ? 'rest' : !q.n ? '' : q.d === q.n ? 'all' : k > T ? 'fut' : 'part',
        names = [...(mevs[k] || []), ...mrng.filter(r => r.s <= k && r.e >= k).map(r => r.t)];
      const hol = LANG === 'ko' ? HOL[k] : ''; /* 공휴일 이름은 한국어 화면에서만 */
      h += `<button class="mc${cs ? ' c-' + cs : ''}${k === T ? ' today' : ''}${k === sel ? ' on' : ''}" style="grid-column:${c + 1}" data-go="${k}" aria-label="${rest[k] ? _t('{0} {1} 쉬는 날', D_.md(m, dd), '') : _t('{0} 할 일 {1}/{2}', D_.md(m, dd), q.d, q.n)}${hol ? ' · ' + hol : ''}${names.length ? ' · ' + esc(names.join(', ')) : ''}"><span class="mtop"><span class="md ${cs}">${dd}</span>${hol ? `<span class="mhol">${hol}</span>` : ''}</span></button>`;
    });
    /* 막대 자리 정하기: 여러 날 먼저(이른 것, 긴 것 순), 그다음 하루짜리 */
    const ev = [];
    mrng
      .filter(r => r.s <= we && r.e >= ws)
      .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : b.e.localeCompare(a.e)))
      .forEach(r => ev.push({ a: days.indexOf(r.s < ws ? ws : r.s), b: days.indexOf(r.e > we ? we : r.e), t: r.t, sp: 1, cl: r.s < ws, cr: r.e > we, st: sty.get(r) }));
    days.forEach((k, c) => {
      if (k.startsWith(pre)) (mevs[k] || []).forEach(t => ev.push({ a: c, b: c, t }));
    });
    const occ = [],
      hid = Array(7).fill(0);
    ev.forEach(e => {
      let l = 0;
      while (occ[l] && occ[l].slice(e.a, e.b + 1).some(Boolean)) l++;
      if (l >= LANES) {
        for (let c = e.a; c <= e.b; c++) hid[c]++;
        return;
      }
      occ[l] = occ[l] || Array(7).fill(false);
      for (let c = e.a; c <= e.b; c++) occ[l][c] = true;
      h += `<span class="mbar${e.sp ? ' sp st' + e.st : ''}${e.cl ? ' cl' : ''}${e.cr ? ' cr' : ''}" style="grid-column:${e.a + 1}/${e.b + 2};grid-row:${l + 2}">${esc(e.t)}</span>`;
    });
    hid.forEach((n, c) => {
      if (n) h += `<span class="mmo" style="grid-column:${c + 1};grid-row:${LANES + 2}">+${n}</span>`;
    });
    h += '</div>';
  }
  return h + '</div>';
}
/* 적기 켠 채로 끌면 여러 날 고르기 (구글 캘린더 느낌에서만) */
let mDrag = null;
const mDragPaint = () =>
  document.querySelectorAll('.gw .mc[data-go]').forEach(c => {
    const k = c.dataset.go,
      [a, b] = mDrag ? [mDrag.s, mDrag.e].sort() : ['', ''];
    c.classList.toggle('dr', !!mDrag && k >= a && k <= b);
  });
$('vMonth').addEventListener('pointerdown', e => {
  const c = mWrite && e.target.closest('.gw .mc[data-go]');
  if (!c) return;
  mDrag = { s: c.dataset.go, e: c.dataset.go };
  mDragPaint();
});
document.addEventListener('pointermove', e => {
  if (!mDrag) return;
  const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.gw .mc[data-go]');
  if (c && c.dataset.go !== mDrag.e) {
    mDrag.e = c.dataset.go;
    mDragPaint();
  }
});
const mDragEnd = () => {
  if (!mDrag) return;
  const [a, b] = [mDrag.s, mDrag.e].sort();
  mDrag = null;
  mDragPaint();
  openMev(a, b);
};
document.addEventListener('pointerup', mDragEnd);
document.addEventListener('pointercancel', () => {
  mDrag = null;
  mDragPaint();
});
/* 중요 이벤트 적는 창: 그날 목록(× 지우기) + 40자 입력 + 추가 */
function openMev(k, ke = k) {
  let dg = $('mevSheet');
  if (!dg) {
    dg = document.createElement('dialog');
    dg.className = 'sheet';
    dg.id = 'mevSheet';
    document.body.appendChild(dg);
    dg.addEventListener('click', e => {
      if (e.target === dg || e.target.closest('#mevClose')) return dg.close();
      const r = e.target.closest('[data-dr]');
      if (r) {
        mrng.splice(+r.dataset.dr, 1);
        save();
        drawMev();
        renderMonth();
        return;
      }
      const x = e.target.closest('[data-del]');
      if (x) {
        const key = dg.dataset.k;
        mevs[key].splice(+x.dataset.del, 1);
        if (!mevs[key].length) delete mevs[key];
        save();
        drawMev();
        renderMonth();
      }
    });
    dg.addEventListener('submit', e => {
      e.preventDefault();
      const i = $('mevIn'),
        t = i.value.trim(),
        key = dg.dataset.k,
        ke = dg.dataset.e;
      if (!t) return;
      if (ke !== key) {
        if (mrng.length >= 200) return;
        mrng.push({ s: key, e: ke, t: t.slice(0, 40) });
      } else {
        if ((mevs[key] || []).length >= 10) return;
        (mevs[key] = mevs[key] || []).push(t.slice(0, 40));
      }
      save();
      i.value = '';
      drawMev();
      renderMonth();
    });
  }
  dg.dataset.k = k;
  dg.dataset.e = ke;
  drawMev();
  if (!dg.open) dg.showModal();
  $('mevIn').focus();
}
function drawMev() {
  const dg = $('mevSheet'),
    k = dg.dataset.k,
    ke = dg.dataset.e,
    one = k === ke,
    L = one ? mevs[k] || [] : [],
    dmd = x => D_.md(pd(x).getMonth(), pd(x).getDate()),
    R = mrng.map((r, i) => [r, i]).filter(([r]) => (one ? r.s <= k && r.e >= k : r.s === k && r.e === ke));
  dg.innerHTML = `<div class="grab"></div><h2 class="mevh">${one ? D_.full(pd(k)) : `${dmd(k)} ~ ${dmd(ke)}`}</h2>${R.map(([r, i]) => `<div class="mevr"><span>${esc(r.t)} <small>${dmd(r.s)} ~ ${dmd(r.e)}</small></span><button type="button" data-dr="${i}" aria-label="${_t('지우기')}">×</button></div>`).join('')}${L.map((t, i) => `<div class="mevr"><span>${esc(t)}</span><button type="button" data-del="${i}" aria-label="${_t('지우기')}">×</button></div>`).join('')}<form class="mevf"><input id="mevIn" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="${_t('중요한 일 적기')}" aria-label="${_t('중요한 일 적기')}"><button>${_t('추가')}</button></form><button type="button" class="mevx" id="mevClose">${_t('닫기')}</button>`;
}
const setView = v => {
  view = v;
  save();
  scrollTo({ top: 0 });
  render();
  if (v === 'day') scrollToTime(sel === T ? nowMin() : 540);
};
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) setView(b.dataset.v);
});
/* 글꼴이 늦게 오면 시계 글자 자리를 다시 맞춤 */
if (document.fonts && document.fonts.ready)
  document.fonts.ready.then(() => {
    if (view === 'clock') renderClock();
  });
$('vClock').addEventListener('click', e => {
  if (e.target.closest('[data-slp]')) {
    openSlpSheet('top');
    return;
  }
  const ck = e.target.closest('[data-ck]');
  if (ck) {
    const it = items.find(i => i.id === ck.dataset.ck);
    if (it) {
      it.done = !it.done;
      save();
      render();
    }
    return;
  }
  const o = e.target.closest('[data-id]');
  if (o) {
    const it = items.find(i => i.id === o.dataset.id);
    if (it) openSheet(it);
  }
});
$('vWeek').addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  const ds = t.dataset;
  if (t.id === 'wvb') {
    wevOpen = !wevOpen;
    try {
      localStorage.setItem('daytl.wev', wevOpen ? '1' : '0');
    } catch (_) {}
    render();
    return;
  }
  if (ds.ck) {
    const it = items.find(i => i.id === ds.ck);
    if (it) {
      it.done = !it.done;
      save();
      render();
    }
  } else if (ds.id) {
    const it = items.find(i => i.id === ds.id);
    if (it) openSheet(it);
  } else if (ds.go) {
    sel = ds.go;
    setView('day');
  } else if (ds.addd) openSheet(null, { type: 'td', date: ds.addd, start: 540, end: 540, cat: cats[0].id });
  else if (ds.ib) {
    const it = inbox.find(i => i.id === ds.ib);
    if (it) {
      it.done = !it.done;
      save();
      render();
    }
  } else if (ds.ibx) {
    inbox = inbox.filter(i => i.id !== ds.ibx);
    save();
    render();
  }
});
$('vWeek').addEventListener('input', e => {
  if (e.target.id === 'memo') {
    memos[ymd(weekStart(sel))] = e.target.value;
    save();
  }
});
const scrollToTime = m => {
  const y = $('tl').getBoundingClientRect().top + scrollY + yAt(m) - 120;
  scrollTo({ top: Math.max(0, y) });
};
/* 이날 메모: 적는 대로 저장, 완료(엔터)는 키보드 닫기 */
document.addEventListener('input', e => {
  if (e.target.id !== 'dmemo') return;
  const v = e.target.value.slice(0, 40);
  if (v.trim()) dmemos[sel] = v;
  else delete dmemos[sel];
  save();
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'dmemo' && e.key === 'Enter') e.target.blur();
});
