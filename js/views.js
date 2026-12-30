/* semsem — 네 화면 그리기
   들어 있는 것: 요약 줄, 하루 시간표(renderTL·수면 시간), 시계(renderClock), 주간(renderWeekView), 한달·트래커(renderMonth), render
   파일 지도·저장 모양·시험하는 법은 DEVELOP.md */
/* 주간: 일정 이름 펴기/접기(기억함, 기본 접힘) */
let wevOpen = getPref('daytl.wev') === '1';
/* 영수증 버튼: 글자 대신 흑백 선 영수증 그림 (네 화면 모두) */
const RCB = () =>
  `<button class="rcb" aria-label="${_t('영수증')}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5h8v11l-1.33-1-1.34 1-1.33-1-1.33 1-1.34-1L3 12.5z" fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path d="M5 4.5h4M5 7h4M5 9.5h2" stroke="currentColor" stroke-width="1"/></svg></button>`;
/* 도장 버튼(한달 달력 밑, 영수증 왼쪽): 일정 달력과 도장 달력(완료 기록)을 바꿈. 둥근 손잡이, 둥근 네모 몸통, 몸통 바닥은 잉크 묻은 검은 띠.
   영수증 그림과 같은 14칸·선 굵기 1, 맨 위 1.5·밑선 12.5. 손잡이는 몸통 윗선 가운데(7.9)에서 끝나 이음새가 안 보임. 도장 달력일 때는 전부 검게 차고 바닥 띠 위에 흰 줄 하나(줄이 없으면 작은 크기에서 사람 얼굴처럼 보임) */
const STB = on =>
  `<button type="button" class="mstp" aria-pressed="${on}" aria-label="${_t('완료 기록')}"><svg viewBox="0 0 14 14" aria-hidden="true" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"><path d="M5.7 7.9C5.7 6 4.7 5.3 4.7 3.8a2.3 2.3 0 0 1 4.6 0C9.3 5.3 8.3 6 8.3 7.9"/><rect x="2" y="7.9" width="10" height="4.6" rx="1.1"/>${on ? '<path d="M2.6 10.6h8.8" stroke="var(--paper)" stroke-width=".9"/>' : '<path d="M2 10.9h10v.5a1.1 1.1 0 0 1-1.1 1.1H3.1A1.1 1.1 0 0 1 2 11.4z" fill="currentColor" stroke-width=".4"/>'}</svg></button>`;
/* 시계·주간·한달 윗줄: 왼쪽 '항목 값 · 항목 값', 오른쪽 끝 영수증 (하루는 memoBar) */
/* parts: [이름, 값]. 이름이 빈 글이면 값만 보이고, 셋째는 화면 읽기용 이름 */
function sumBar(parts, act = '', rcb = true) {
  return `<div class="sbar"><span class="sv">${parts.map(([k, v, a]) => `<span>${k ? k + ' ' : ''}<strong${a ? ` role="img" aria-label="${a} ${v}"` : ''}>${v}</strong></span>`).join('')}</span><span class="sact">${act}${rcb ? RCB() : ''}</span></div>`;
}
/* 하루 윗줄: 이날 짧은 메모 + 영수증. 상자·선 없이 시간표 세로선 위 클립만, 글자는 일정 이름 줄에 맞춤 */
const memoBar = () =>
  `<div class="sbar"><label class="dmw"><svg class="clip" viewBox="0 0 12 12" aria-hidden="true"><path d="M8.2 3.6v4.8a2.2 2.2 0 0 1-4.4 0V3.2a1.4 1.4 0 0 1 2.8 0v5a.6.6 0 0 1-1.2 0V4" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg><input class="dmemo" id="dmemo" maxlength="40" aria-label="${_t('이날 메모')}" autocomplete="off" enterkeyhint="done" value="${esc(dmemos[sel] || '')}"></label><span class="sact">${RCB()}</span></div>`;
const STAMP = (cls = '') =>
  `<span class="stamp ${cls}" aria-label="${_t('쉬는 날')}"><i>DAY<br>OFF</i></span>`;
function renderSum() {
  $('dsum').innerHTML = memoBar() + (rest[sel] ? STAMP('sday') : '');
}
/* 일정을 시작이 빠른 순(같으면 긴 것 먼저)으로. 겹칠 때의 칸 번호 _c·칸 수 _n은 지금 화면에서 안 쓰지만,
   저장·백업 글에 함께 적혀 온 값이라(읽을 때는 버림) 저장 모양을 지키려고 그대로 둠 */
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
/* 하루·시계·한달에서 같이 씀: 체크칸(data-ck)을 누르면 했음/안 했음, 이름(data-id)을 누르면 고치는 창. 눌린 것이 있으면 true */
const tapItem = e => {
  const ck = e.target.closest('[data-ck]'),
    o = ck || e.target.closest('[data-id]');
  if (!o) return false;
  const it = items.find(i => i.id === (ck ? ck.dataset.ck : o.dataset.id));
  if (!it) return true;
  if (ck) {
    it.done = !it.done;
    save();
    render();
  } else openSheet(it);
  return true;
};
const CHK =
  '<svg viewBox="0 0 14 14"><path d="M2.5 7.2 5.6 10 11.5 3.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
  const evs = layoutEv(day.filter(i => i.type === 'ev'));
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
/* 시계 칸 안 이름(화면·영수증): 낱말들을 한 줄 n글자까지 이어 쓴 줄들. 긴 낱말은 쪼갬 */
const clkWrap = (words, n) => {
  const ln = [];
  words.forEach(w => {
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
  /* 시계 윗줄: 할 일 숫자·메모 칸 없이 영수증만 */
  let s = sumBar([]) + `<svg class="clk" viewBox="-6 -6 372 372" role="img" aria-label="${_t('24시간 원형 일정')}">`;
  const boxes = [];
  let lab = ''; /* 이름은 모아 뒀다가 현재 시각 점선 위에 그림 */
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
  order.forEach(e => {
    const ro = RO,
      ri = RI;
    s += `<path class="arc a-line" data-id="${esc(e.id)}" d="${seg(e.start, Math.max(e.end, e.start + 5), ro, ri)}"><title>${esc(e.title)}</title></path>`;
    {
      const mm = (e.start + e.end) / 2,
        rm = (ro + ri) / 2,
        [x, y] = midOf(e.start, e.end),
        band = ro - ri,
        len = ((rm * (e.end - e.start)) / 1440) * 2 * Math.PI;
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
              const ln = clkWrap(ttl.split(/ +/).filter(Boolean), n),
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
        ? `<button class="wvb" id="wvb" aria-expanded="${wevOpen}" aria-label="${_t(wevOpen ? '일정 접기' : '일정 펴기')}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="${wevOpen ? 'M3.5 8.8 7 5.3l3.5 3.5' : 'M3.5 5.3 7 8.8l3.5-3.5'}" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
        : ''
    ) + `<div class="wg">`;
  days.forEach((x, i) => {
    const k = keys[i],
      its = items.filter(t => t.date === k),
      tds = its.filter(t => t.type === 'td').sort(tdOrder),
      evs = its.filter(t => t.type === 'ev').sort((a, b) => a.start - b.start);
    h += `<div class="wd${k === T ? ' today' : ''}${rest[k] && its.length ? (tds.length > 1 ? ' off' : ' off few') : ''}">${rest[k] ? STAMP(its.length ? 'swk side' : 'swk') : ''}<div class="wh"><button class="go" data-go="${k}"><b>${x.getDate()}</b><small>${WD[x.getDay()]}</small></button><button class="pl" data-addd="${k}" aria-label="${_t('{0}일 할 일 추가', x.getDate())}"><svg width="11" height="11" viewBox="0 0 11 11"><path d="M5.5 1v9M1 5.5h9" stroke="currentColor" stroke-width="1.5"/></svg></button></div>
  ${evs.length && wevOpen ? `<button class="evn evl" data-go="${k}" aria-label="${esc(_t('일정 {0}개', evs.length) + ': ' + evs.map(nm).join(', '))}">${esc(evs.map(nm).join(' › '))}</button>` : ''}
  <ul class="wl">${tds.map(t => `<li class="${t.done ? 'done' : ''}" data-tid="${esc(t.id)}"><button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button></li>`).join('')}</ul>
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
  if (upE) upChk(); /* 적던 칸이 새로 그려지며 초점이 없어졌으면 내림 */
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
/* 한달 한 장. k = 고른 날(그 달을 그림), pg = 0 일정 달력 + 그날 / 1 도장 달력(완료 기록) + 이번 달 많이 한 것 */
function monthPage(k, pg) {
  const d = pd(k),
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
  const st = k => {
    const t = tds.filter(i => i.date === k);
    return {
      n: t.length,
      d: t.filter(i => i.done).length,
      e: mi.filter(i => i.date === k && i.type === 'ev').length
    };
  };
  const sbar = sumBar(
    [
      [_t('일정'), evn],
      [_t('할 일'), `${done}/${tds.length}`],
      ['', `${tds.length ? Math.round((done / tds.length) * 100) : 0}%`, _t('완료율')]
    ],
    '',
    false
  );
  const mhH = `<div class="mh fr-g gr-pp sep-ln fr-r2 fr-s2">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span>${WDS[i]}</span>`).join('')}</div>`;
  /* 달력 바로 밑 한 줄: 오른쪽 끝에 도장·영수증. 영수증은 보고 있는 달력의 것. 도장 달력은 왼쪽 끝에 "다 함" 표시 */
  const under = `<div class="mdr">${pg ? `<div class="mlg mk-n2 gr-pp dn-no pg2l"><span><i class="md all">7</i>${_t('다 함')}</span></div>` : ''}<div class="mtl">${STB(!!pg)}${RCB().replace('class="rcb"', `class="rcb rcp"${pg ? '' : ' data-rk="plan"'}`)}</div></div>`;
  if (!pg) {
    const its = items.filter(i => i.date === k),
      evs = its.filter(i => i.type === 'ev').sort((a, b) => a.start - b.start),
      tdl = its.filter(i => i.type === 'td').sort(tdOrder);
    /* 쉬는 날 표시 안 함 */
    return `<div class="mpp" aria-label="${_t('중요 일정')}">${mhH}${monthWeeks(y, m, lead, nd, st, k, true)}${under}${monthDay(k, d, evs, tdl)}</div>`;
  }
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
  let h = `<div class="mpp pg2 pl-a" aria-label="${_t('완료 기록')}">${sbar}${mhH}${monthWeeks(y, m, lead, nd, st, k)}${under}`;
  h += `<div class="trk tq-ci"><div class="tk-h"><span class="lbl">${_t('이번 달 많이 한 것')}</span><span class="tk-l"><i class="q all"></i>${_t('함')}<i class="q none"></i>${T_NOT}</span></div><div class="tkg">`;
  rep.forEach(name => {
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
  if (!rep.length)
    h += `<p class="tk-note">${_t('이번 달에 세 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요')}</p>`;
  h += '</div>';
  return h + '</div>';
}
/* 한달: 보는 달의 한 장만 그림. 옆 달은 옆으로 미는 동안에만 옆에 붙음(mSide) */
function renderMonth() {
  const d = pd(sel);
  $('mon').innerHTML = qcMid(d.getFullYear(), d.getMonth()); /* 제목을 누르면 그 해의 쿼터 캘린더 */
  $('vMonth').classList.add('vmon-s');
  $('vMonth').innerHTML = `<div class="mpg" id="mpg">${monthPage(sel, mPg)}</div>`;
  mFit();
}
/* 달력 글자 자리. 글자 폭이 아니라 그려진 모양으로 맞춤.
   첫 쪽(일정): 요일은 왼쪽 끝이 칸 왼쪽에서 M_IN. 한 자리 숫자는 가운데를 요일 글자의 가운데에. 두 자리는 첫 숫자가 위의 한 자리 숫자 자리에 오게,
   앞을 요일 가운데에서 2~9 모양 폭 평균의 반만큼 왼쪽에(뒤 숫자는 오른쪽으로 나감). 일정 이름(긴 일정도)은 그날 숫자의 앞에. 긴 일정은 테두리만 숫자보다 앞. 공휴일 이름은 숫자를 따라감(간격 그대로)
   둘째 쪽(완료 기록): 숫자의 가운데를 그 열 요일 글자의 가운데에. 다 한 날 검은 원은 원의 가운데를 */
const M_IN = 4.4;
/* 일정 이름은 획의 맨 끝이 아니라 눈에 보이는 앞을 맞춤: 뾰족하게 시작하는 첫 글자(산, 음)는 그 길이(mInk의 e)의 M_EYE배만큼 왼쪽으로. 0이면 획 끝 그대로 */
const M_EYE = 0.6,
  M_EYEX = 0.143; /* 글자 크기의 비율 */
const M_DL = [55, 143, 84, 66, 47, 81, 54, 76, 54, 54], /* 숫자 0~9 왼쪽·오른쪽 빈 자리(글자 크기의 1/1000). 글꼴 Pretendard 500, 폭이 같은 숫자 */
  M_DR = [54, 204, 68, 53, 40, 56, 54, 76, 54, 54],
  M_BL = [38, 149, 68, 57, 43, 69, 50, 77, 48, 50], /* 굵기 800(오늘) */
  M_BR = [38, 189, 68, 52, 37, 57, 49, 81, 48, 49],
  M_1W = [2, 3, 4, 5, 6, 7, 8, 9].reduce((n, i) => n + M_DL[i] + M_DR[i], 0) / 8000 /* 2~9 양옆 빈 자리의 평균(글자 크기의 비율) */,
  mDigOff = (d, bold) => ((bold ? M_BL : M_DL)[d[0]] - (bold ? M_BR : M_DR)[d[d.length - 1]]) / 2000; /* 숫자 모양의 가운데가 글자 폭의 가운데에서 벗어난 만큼 */
/* 글자의 그려진 모양(글자 크기의 비율). o: 모양의 가운데가 글자 폭의 가운데에서 벗어난 만큼, l: 왼쪽 빈 자리, w: 모양의 폭, h: 모양의 가운데가 밑선(글자가 놓이는 줄)에서 위로 떨어진 만큼, e: 맨 왼쪽 끝에서 눈에 보이는 앞까지(ㅅ처럼 뾰족하게 시작하면 큼. 글자 높이의 15%, 20% 넘게 칠해진 첫 줄까지 거리의 평균, 각각 많아도 M_EYEX). 크게 그려서 점을 셈(measureText의 모양 값은 브라우저마다 다름) */
const mInkM = new Map();
let mInkX;
function mInk(t, wt, ff) {
  const k = wt + ff + t;
  if (mInkM.has(k)) return mInkM.get(k);
  if (!mInkX) {
    mInkX = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    mInkX.canvas.width = 300;
    mInkX.canvas.height = 150;
  }
  mInkX.font = `${wt} 100px ${ff}`;
  mInkX.clearRect(0, 0, 300, 150);
  mInkX.fillText(t, 20, 110);
  const d = mInkX.getImageData(0, 0, 300, 150).data;
  let a = 300,
    b = -1,
    y0 = 150,
    y1 = -1;
  const n = Array(300).fill(0);
  for (let i = 3; i < d.length; i += 4)
    if (d[i] > 127) {
      const x = ((i - 3) / 4) % 300,
        y = Math.floor((i - 3) / 1200);
      n[x]++;
      if (x < a) a = x;
      if (x > b) b = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  const eye = q => Math.min(Math.max(0, n.findIndex(c => c > (y1 - y0 + 1) * q) - a) / 100, M_EYEX),
    v = b < 0 ? { o: 0, l: 0, w: 0, e: 0, h: 0 } : { h: (110 - (y0 + y1 + 1) / 2) / 100, w: (b + 1 - a) / 100, o: ((a + b + 1) / 2 - 20 - mInkX.measureText(t).width / 2) / 100, l: (a - 20) / 100, e: (eye(0.15) + eye(0.2)) / 2 };
  mInkM.set(k, v);
  return v;
}
function mMid(root = $('vMonth')) {
  const tops = [...root.querySelectorAll('#vMonth .mpp .mc .mtop')],
    rg = document.createRange(),
    box = e => (rg.selectNodeContents(e), rg.getBoundingClientRect());
  tops.forEach(t => (t.style.translate = ''));
  /* 쪽마다 열 일곱의 기준: 요일 글자의 가운데 */
  const at = new Map();
  document.querySelectorAll('#vMonth .mpp').forEach(p => {
    if (!root.contains(p)) return;
    const hs = [...p.querySelectorAll('.mh span')];
    if (!hs.length) return;
    const f = getComputedStyle(hs[0]),
      z = parseFloat(f.fontSize),
      ink = e => mInk(e.textContent, f.fontWeight, f.fontFamily);
    if (!p.classList.contains('pg2')) {
      hs.forEach(e => (e.style.translate = ''));
      const dx = hs.map(e => e.getBoundingClientRect().left + M_IN - box(e).left - ink(e).l * z);
      hs.forEach((e, i) => (e.style.translate = `${dx[i].toFixed(2)}px 0`));
    }
    at.set(
      p,
      hs.map(e => {
        const r = box(e);
        return (r.left + r.right) / 2 + ink(e).o * z;
      })
    );
  });
  const xs = tops.map(t => {
    const p = t.closest('.mpp'),
      n = t.querySelector('.md'),
      c = at.get(p)?.[parseInt(t.parentNode.style.gridColumnStart) - 1];
    if (!n || c == null) return [0, 0];
    const pg2 = p.classList.contains('pg2'),
      ring = t.parentNode.classList.contains('today') || (pg2 && n.classList.contains('all')),
      r = ring ? n.getBoundingClientRect() : box(n),
      d = n.textContent,
      f = getComputedStyle(n),
      z = parseFloat(f.fontSize),
      bold = +f.fontWeight > 650,
      off = mDigOff(d, bold) * z;
    const tw = box(n).width,
      L = (bold ? M_BL : M_DL)[d[0]] / 1000,
      w = tw - (L + (bold ? M_BR : M_DR)[d[d.length - 1]] / 1000) * z /* 숫자 모양의 폭 */;
    let x = c - (r.left + r.right) / 2 - (ring ? 0 : off);
    if (!pg2) {
      /* 두 자리: 앞(l)을 2~9가 가운데 왔을 때의 앞(평균)에. 그 줄은 굵기와 상관없이 보통 굵기로. 오늘 원은 숫자를 따라감 */
      const l = d.length > 1 ? c - (tw / d.length - M_1W * z) / 2 : c - w / 2;
      if (d.length > 1) x += l + w / 2 - c;
      t.parentNode.dataset.l = (l - t.parentNode.getBoundingClientRect().left).toFixed(2); /* 일정 이름이 시작할 자리(mInd) */
    }
    return [x, ring ? -2 * off : 0]; /* 원 안에서는 숫자를 들여쓰기로 옮김(가운데 정렬이라 두 배) */
  });
  tops.forEach((t, i) => {
    t.style.translate = `${xs[i][0].toFixed(2)}px 0`;
    if (xs[i][1]) t.querySelector('.md').style.textIndent = `${xs[i][1].toFixed(2)}px`;
  });
  mMidY(root);
}
/* 도장 달력의 숫자를 위아래로도 칸(원) 가운데에: 큰 달력(--my)과 카드 작은 달력(--ky). 같은 글꼴이라도 줄 안에서 글자가 놓이는 높이가 브라우저마다 달라
   (아이폰은 크롬보다 0.7px쯤 아래) 정해 둔 값으로는 둘 다 맞출 수 없음. 글자가 놓인 줄을 직접 재서, 위 여백(음수면 아래 여백)으로 옮김 */
let mBsS;
const mBsM = new Map(); /* 글꼴이 늦게 오면 비움 */
/* 글자 상자의 맨 위에서 밑선까지(px) */
function mBase(f) {
  const k = f.fontWeight + f.fontSize + f.fontFamily;
  if (mBsM.has(k)) return mBsM.get(k);
  if (!mBsS) {
    mBsS = document.createElement('span');
    mBsS.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;line-height:2';
    mBsS.innerHTML = '0<i style="display:inline-block;width:0;height:0"></i>';
    document.body.appendChild(mBsS);
  }
  Object.assign(mBsS.style, { fontWeight: f.fontWeight, fontSize: f.fontSize, fontFamily: f.fontFamily, fontVariantNumeric: f.fontVariantNumeric });
  const g = document.createRange();
  g.selectNodeContents(mBsS.firstChild);
  const v = mBsS.lastChild.getBoundingClientRect().bottom - g.getBoundingClientRect().top;
  mBsM.set(k, v);
  return v;
}
function mMidY(root) {
  document.querySelectorAll('#vMonth .mpp.pg2').forEach(p => {
    if (!root.contains(p)) return;
    [['.mc:not(.x) .md', '--my'], ['.tkd .q:not(.all)', '--ky']].forEach(([q, k]) => {
      const e = p.querySelector(q);
      if (!e) return;
      const f = getComputedStyle(e),
        id = k + f.fontWeight + f.fontSize + f.fontFamily;
      if (mBsM.has(id)) return p.style.setProperty(k, mBsM.get(id)); /* 달마다 다시 재지 않음 */
      const up = mBase(f) - mInk('0', f.fontWeight, f.fontFamily).h * parseFloat(f.fontSize),
        g = document.createRange(),
        off = v => {
          p.style.setProperty(k, v + 'px');
          const r = e.getBoundingClientRect();
          return g.getBoundingClientRect().top + up - (r.top + r.bottom) / 2; /* 숫자 가운데 - 칸 가운데 */
        };
      g.selectNodeContents(e.firstChild);
      const a = off(0),
        b = off(2);
      mBsM.set(id, (b - a > 0.1 ? (-2 * a) / (b - a) : 0).toFixed(2) + 'px');
      p.style.setProperty(k, mBsM.get(id));
    });
  });
}
/* 일정 이름(하루·긴 일정)과 "+n"도 그날 숫자와 같은 자리에서 시작(앞뒤 달 자리는 숫자가 안 보여서 요일 글자의 앞): 상자 왼쪽(칸에서 4)에서 첫 글자의 왼쪽 빈 자리만큼 빼고 옮김.
   옮기면 넘친 것으로 재는 브라우저가 있어, 이름 줄이기(mFit)가 끝난 뒤에 함. 하루 이름은 상자째 옮기고 오른쪽 끝은 칸을 안 넘음.
   상자 폭이 달라질 수 있어 하루 이름은 줄이기 전에도 한 번 함 */
function mInd(root = $('vMonth'), qs = ['.mbar.m1', '.mbar.sp i', '.mmo']) {
  qs.forEach(q => {
    const es = [...root.querySelectorAll('#vMonth .mpp:not(.pg2) ' + q)].filter(e => e.textContent);
    if (!es.length) return;
    const f = getComputedStyle(es[0]),
      cell = e => {
        const m = e.closest('.mbar');
        return e.closest('.mwk').querySelectorAll('.mc')[m ? +m.dataset.c : parseInt(e.style.gridColumnStart) - 1];
      };
    /* 긴 일정: 테두리 굵기가 화면마다 달라 글자가 시작하는 자리를 직접 잼 */
    const sp = q.endsWith('i');
    if (sp) es.forEach(e => (e.style.translate = ''));
    const at = es.map(e => (sp ? e.getBoundingClientRect().left - cell(e).getBoundingClientRect().left : 4));
    es.forEach((e, i) => {
      const m = e.closest('.mbar'),
        z = parseFloat(f.fontSize),
        k = mInk([...e.textContent][0], f.fontWeight, f.fontFamily),
        d = +(cell(e)?.dataset.l || M_IN) - at[i] - k.l * z - (m ? M_EYE * k.e * z : 0);
      if (e.classList.contains('m1')) {
        e.style.marginLeft = `${(4 + d).toFixed(2)}px`;
        e.style.marginRight = `${Math.max(2 - d, 0.5).toFixed(2)}px`;
      } else e.style.translate = `${d.toFixed(2)}px 0`;
    });
  });
}
/* 하루짜리 글자 폭: 화면 글꼴 그대로(자간 포함) 숨은 글자로 잼 */
let mTwS;
const mTw = t => {
  if (!mTwS) {
    mTwS = document.createElement('span');
    mTwS.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-size:9.5px;letter-spacing:0.2px;font-weight:400';
    document.body.appendChild(mTwS);
  }
  mTwS.textContent = t;
  return mTwS.getBoundingClientRect().width;
};
/* 한 칸 안 일정 이름은 같은 간격으로 붙임(한 줄 10.5px, 한 일정 안 두 줄과 같은 간격). 옆 칸에 긴 일정이 있어 줄 높이가 달라도 같게.
   긴 일정 테두리 바로 밑 첫 이름은 제자리, "+n"도 바로 위 이름에 붙임. 주 높이는 그대로 */
const M_LH = 10.5;
function mStack(root) {
  root.querySelectorAll('#vMonth .mpp:not(.pg2) .gr-pp .mwk').forEach(w => {
    const its = [...w.querySelectorAll('.mbar, .mmo')].map(e => {
      const c = e.classList.contains('mmo') ? +e.style.gridColumnStart - 1 : +e.dataset.c,
        z = e.classList.contains('mmo') ? c : +e.dataset.e;
      return { e, a: c, b: z, t: e.getBoundingClientRect().top, m1: e.classList.contains('m1'), r2: e.classList.contains('r2') };
    });
    for (let c = 0; c < 7; c++) {
      const L = its.filter(q => q.a <= c && q.b >= c).sort((x, y) => x.t - y.t);
      for (let i = 1; i < L.length; i++) {
        const p = L[i - 1],
          q = L[i];
        if (!p.m1 || q.a !== q.b || !(q.m1 || q.e.classList.contains('mmo'))) continue;
        const to = (p.nt ?? p.t) + (p.r2 ? 2 : 1) * M_LH;
        if (to < q.t - 0.25) {
          q.nt = to;
          q.e.style.transform = `translateY(${(to - q.t).toFixed(2)}px)`;
        }
      }
    }
  });
}
/* 종이 먼슬리: 칸·띠 글자가 넘치면 점(…) 없이 글자 단위로 끊기. 전체 이름은 밑 그날 목록에 */
function mFit(root = $('vMonth')) {
  mMid(root);
  root.querySelectorAll('#vMonth .gr-pp .mc.on .mhol').forEach(h => {
    if (h.closest('.mpp:not(.pg2)')) return; /* 첫 쪽은 고른 칸에 + 없음(누르면 그날 창), 공휴일 이름 그대로 */
    if (h.scrollWidth > h.clientWidth + 0.5) h.closest('.mc').classList.add('nh'); /* 고른 칸 + 자리 */
  });
  mStack(root);
  /* 여러 주 긴 일정: 주마다 이름을 다시 쓰고, 칸이 좁아 다 안 들어가는 주는 이름 없이 선만(중간에 자르지 않음). 어느 주에도 안 들어가면 가장 넓은 주에서만 낱말 단위로 줄임 */
  const grp = {};
  root.querySelectorAll('#vMonth .mpp:not(.pg2) .gr-pp .mbar.sp').forEach(b => {
    if (b.querySelector('i') && b.dataset.mv && (b.classList.contains('cl') || b.classList.contains('cr'))) (grp[b.dataset.mv] = grp[b.dataset.mv] || []).push(b);
  });
  Object.values(grp).forEach(bs => {
    const fit = b => {
      const i = b.querySelector('i');
      return b.scrollWidth <= b.clientWidth + 0.5 && i.scrollWidth <= i.clientWidth + 0.5;
    };
    const ok = bs.filter(fit);
    /* 이름 반복 줄이기: 처음 조각에 온전한 이름이 들어가면 다음 주부터는 선만 */
    let shown = false;
    bs.forEach(b => {
      const i = b.querySelector('i');
      if (!shown && ok.includes(b)) {
        shown = true;
        return;
      }
      if (!b.classList.contains('cl') || !shown) return;
      i.textContent = '';
      b.classList.add('nn');
      b.dataset.fx = '1';
    });
    bs.forEach(b => {
      if (b.classList.contains('nn')) return;
      b.dataset.fx = '1';
      if (ok.includes(b)) return;
      /* 좁은 조각: 낱말 단위로 줄인 이름(제주도 가족 여행 → 제주도), 한 낱말도 안 들어가면 선만 */
      const i = b.querySelector('i');
      let w = (b.dataset.t || '').split(' ');
      while (w.length > 1 && !fit(b)) i.textContent = (w = w.slice(0, -1)).join(' ');
      if (!fit(b)) i.textContent = '';
    });
    if (!ok.length) {
      const wide = bs.reduce((a, b) => (b.clientWidth > a.clientWidth ? b : a));
      wide.querySelector('i').textContent = wide.dataset.t || '';
      delete wide.dataset.fx;
    }
  });
  mInd(root, ['.mbar.m1']);
  root.querySelectorAll('#vMonth .gr-pp .mbar').forEach(box => {
    if (box.dataset.fx) return;
    const el = box.querySelector('i') || box,
      two = box.classList.contains('r2'),
      over = () => box.scrollWidth > box.clientWidth + 0.5 || (el !== box && el.scrollWidth > el.clientWidth + 0.5) || (two && box.scrollHeight > box.clientHeight + 0.5);
    if (!over()) return;
    /* 이어지는 주의 기간 이름: 안 들어가면 이름 없이 선만 */
    if (el !== box && box.classList.contains('cl')) return (el.textContent = '');
    /* 낱말 단위로 줄이고, 한 낱말도 안 들어가면 글자 단위로. 중요 표시는 줄인 이름 뒤에 그대로 */
    const im = box.dataset.im || '',
      put = s => ((el.textContent = s + im), s);
    let t = el.textContent.slice(0, el.textContent.length - im.length),
      w = t.split(' ');
    while (w.length > 1 && over()) t = put((w = w.slice(0, -1)).join(' '));
    while (t.length > 1 && over()) t = put(t.slice(0, -1).replace(/[\s\-·,.(]+$/, ''));
  });
  mInd(root);
}
/* 한달 첫 쪽 밑 '그날': 머리는 주간 칸처럼 '24 목 ›', 밑은 일정 | 할 일 두 칸 */
function monthDay(k, sd, evs, tdl) {
  const hol = HOL[k] && LANG === 'ko' ? `<small>${HOL[k]}</small>` : '';
  let h = `<div class="mday md-e1"><div class="mdh"><button class="mdt" data-go="${k}" aria-label="${_t('하루 보기')}"><b>${sd.getDate()}</b><span class="mwd">${WD[sd.getDay()]}</span>${hol}<span class="mgo" aria-hidden="true">›</span></button></div>`;
  /* 한달 일정 이름 목록은 여기 안 씀: 그날 창에서 보고 순서 바꾸기 */
  if (!evs.length && !tdl.length) return h + `<p class="mdn">${_t('일정·할 일 없음')}</p></div>`;
  const ckb = t => `<button class="ck" data-ck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button>`;
  h += `<div class="m2c"><div><p class="msl">${_t('일정')}</p>${evs.map(i => `<p class="m2r"><span class="tm">${hm(i.start)}</span><button class="mt" data-id="${esc(i.id)}">${esc(nm(i))}</button></p>`).join('') || '<p class="m2r mdn">-</p>'}</div><div><p class="msl">${_t('할 일')}</p>${tdl.map(t => `<p class="m2r${t.done ? ' done' : ''}" data-tid="${esc(t.id)}">${ckb(t)}<button class="mt" data-id="${esc(t.id)}">${esc(nm(t))}</button></p>`).join('') || '<p class="m2r mdn">-</p>'}</div></div>`;
  return h + '</div>';
}
let mPg = 0; /* 보는 달력: 0 일정 / 1 도장(완료 기록). 한달을 새로 열면 일정, 달을 넘겨도 그대로 */
let mSw = null /* 옆으로 미는 중: 시작 자리·시간·움직인 거리 */,
  mSlT = null;
/* 일정 달력 ↔ 도장 달력 */
function mGo(i) {
  if (i) mevHalfClose(); /* 도장 달력에서는 그날 창을 안 씀 */
  mPg = i;
  if (view === 'month') renderMonth();
}
/* 옆으로 밀어 달 넘기기. 보는 달은 제자리(높이는 내용만큼)이고, 옆 달은 --n(-1 지난달, 1 다음 달)만큼 옆에 얹혀 같이 움직임(--dx).
   높이를 숫자로 정하는 것은 움직이는 동안뿐. 멈추면 mSlEnd가 옆 달과 높이를 치움(밑에 빈 자리가 안 남게) */
const mSideH = (pg, h) => (pg.style.height = h + 'px');
function mSide(pg, n) {
  if (pg.querySelector(`.mpp[data-n="${n}"]`)) return;
  const d = pd(sel);
  pg.insertAdjacentHTML('beforeend', monthPage(ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)), mPg));
  mAside(pg.lastElementChild, n);
  mFit(pg.lastElementChild);
  mSideH(pg, Math.max(...[...pg.children].map(c => c.offsetHeight)));
}
const mAside = (el, n) => {
  el.dataset.n = n;
  el.style.setProperty('--n', n);
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
};
function mSlEnd() {
  clearTimeout(mSlT);
  mSlT = null;
  const pg = $('mpg');
  if (!pg) return;
  pg.classList.remove('mslg');
  pg.style.height = '';
  pg.style.removeProperty('--dx');
  pg.querySelectorAll('.mpp[data-n]').forEach(e => e.remove());
}
/* 지금 자리에서 제자리로 미끄러짐. 높이도 같이 바뀌어 같이 끝남 */
function mSettle(pg) {
  pg.offsetHeight;
  pg.classList.add('mslg');
  pg.style.setProperty('--dx', '0px');
  mSideH(pg, pg.firstElementChild.offsetHeight);
  clearTimeout(mSlT);
  mSlT = setTimeout(mSlEnd, 320);
}
/* 달 넘기기: 제목·버튼·고른 날은 달 버튼을 눌렀을 때와 같음(그 달 1일). 새 달을 바로 그리고, 보던 달을 옆에 붙여 같이 밀려나게 함. dx = 손가락이 이미 민 거리 */
function mTurn(n, dx = 0) {
  mevHalfClose();
  const o = $('mpg'),
    old = o?.querySelector('.mpp:not([data-n])'),
    h = o?.offsetHeight;
  shift(n);
  const pg = $('mpg');
  if (!pg || !old || mCalm()) return;
  mAside(old, -n);
  pg.append(old);
  pg.style.setProperty('--dx', n * pg.clientWidth + dx + 'px');
  mSideH(pg, Math.max(h, pg.firstElementChild.offsetHeight));
  mSettle(pg);
}
$('vMonth').addEventListener('click', e => {
  if (tapItem(e)) return;
  if (e.target.closest('.mstp')) {
    mGo(mPg ? 0 : 1);
    scrollTo({ top: 0, behavior: 'instant' }); /* 두 달력의 높이가 달라, 바뀐 달력이 처음부터 보이게 */
    if (!e.detail) $('vMonth').querySelector('.mstp').focus({ preventScroll: true }); /* 자판으로 눌렀을 때 */
    return;
  }
  /* 앞뒤 달 자리에 보이는 긴 일정: 그 일정 고치기 창. 고른 날과 보는 달은 그대로 */
  const ox = e.target.closest('.mpp:not(.pg2) .mc.x, .mout');
  if (ox) {
    /* 자리는 손가락이 닿은 곳으로(누르기의 자리는 브라우저가 가까운 버튼 안으로 옮기기도 함). 자판으로 누르면 자리 없이 그 버튼 */
    const [x, y] = mDownAt || [e.clientX, e.clientY];
    if (mNoClick || (e.detail && Math.hypot(e.clientX - x, e.clientY - y) > 14)) return;
    const ed = e.detail ? mHitOut(ox, x, y) : ox.dataset.ed;
    if (!ed) return;
    const r = mrng[+ed.slice(2)],
      k = [...ox.closest('.mwk').querySelectorAll('.mc.x')].map(c => c.dataset.x).find(x => r && r.s <= x && x <= r.e); /* 창이 자리 잡을 주 */
    if (k) openMev(k, k, ed);
    return;
  }
  const b = e.target.closest('[data-go]');
  if (b) {
    if (b.classList.contains('mc')) {
      if (mNoClick) return; /* 끌기 끝난 뒤 따라오는 누르기는 무시 */
      if (b.closest('.pg2')) {
        /* 도장 달력에서 날짜 누르면: 일정 달력으로 가서 그날 보여 주기 */
        sel = b.dataset.go;
        return mGo(0);
      }
      /* 칸 한 번 누르면 그날만 고름(회색 칸, 밑 그날 목록도 그날로). 고른 칸을 다시 누르면 그날 창.
         "+n"은 바로 그날 창. 창이 절반으로 떠 있으면 다른 칸 누름은 창 내용만 그날로 바꿈.
         처음 화면에 골라져 있는 날(오늘)은 한 번 눌러 고른 셈이 아니라서 첫 누름은 고르기만 */
      const k = b.dataset.go,
        dg = $('mevSheet'),
        now = e.target.closest('.mmo') || (dg?.open && dg.classList.contains('half')) || mTapSel === k;
      mTapSel = k;
      if (sel !== k) {
        sel = k;
        renderMonth();
      }
      if (now) return openMev(k);
      return;
    }
    sel = b.dataset.go;
    setView('day');
  }
});
/* 한국 공휴일(대체공휴일·선거일 포함). 날짜 옆 한 줄에 들어가게 줄인 이름(대체공휴일→대체, 부처님오신날→부처님, 지방선거→선거일). 출처: 한국천문연구원 월력요항 2026·2027 (2027년분은 우주항공청 2026-06-29 발표). 해마다 덧붙임 */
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
/* 종이 먼슬리: 주마다 한 줄. 칸 위에 날짜, 밑에 일정(여러 날은 칸을 건너 쭉), 주마다 쓴 줄만큼 최대 세 줄 + n */
function monthWeeks(y, m, lead, nd, st, on, noRest) {
  const start = new Date(y, m, 1 - lead),
    weeks = Math.ceil((lead + nd) / 7),
    pre = `${y}-${p2(m + 1)}-`,
    LANES = 3,
    colw = (($('vMonth').clientWidth || Math.min(innerWidth, 560) - 32) / 7) - 6.5,
    /* 요일이 넓은 언어(Wed)는 숫자와 이름이 안쪽에서 시작해 이름 자리가 그만큼 좁음 */
    fb = getComputedStyle(document.body).fontFamily,
    room = c => colw - Math.max(0, (mInk(WDS[(c + 1) % 7], '500', fb).w * 10) / 2 - 4.2),
    tw = mTw; /* 글자 폭(한 줄에 들어가는지) */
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
  let h = `<div class="mg mev mk-n2 fr-g fr-r2 fr-s2 gr-pp dn-no sep-ln bd-u2 tx-w2 wh-fit h66 gw lg-n en-bx">`;
  for (let w = 0; w < weeks; w++) {
    const days = [...Array(7)].map((_, c) => {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + c);
      return ymd(d);
    });
    const ws = days[0],
      we = days[6];
    const w0 = h.length;
    h += `<div class="mwk${we < T ? ' past' : ws <= T && T <= we ? ' now' : ''}"@@WR@@>`;
    days.forEach((k, c) => {
      const dd = +k.slice(8);
      if (!k.startsWith(pre)) return (h += `<span class="mc x${noRest && mrng.some(r => r.s <= k && r.e >= k) ? ' xo' : ''}"${noRest ? ` data-x="${k}"` : ''} style="grid-column:${c + 1}"><span class="md">${dd}</span></span>`);
      const q = st(k),
        off = rest[k] && !noRest,
        cs = rest[k] ? (noRest ? '' : 'rest') : !q.n ? '' : q.d === q.n ? 'all' : k > T ? 'fut' : 'part',
        names = [...(mevs[k] || []), ...moIts(k).map(i => i.title + mImp(i)), ...mrng.filter(r => r.s <= k && r.e >= k).map(r => r.t)];
      const hol = LANG === 'ko' ? HOL[k] : ''; /* 공휴일 이름은 한국어 화면에서만 */
      h += `<button class="mc${cs ? ' c-' + cs : ''}${k === T ? ' today' : ''}${k === on ? ' on' : ''}" style="grid-column:${c + 1}" data-go="${k}" aria-label="${off ? _t('{0} {1} 쉬는 날', D_.md(m, dd), '') : _t('{0} 할 일 {1}/{2}', D_.md(m, dd), q.d, q.n)}${hol ? ' · ' + hol : ''}${names.length ? ' · ' + esc(names.join(', ')) : ''} · ${_t('그날 일정 보기·적기')}"><span class="mtop"><span class="md ${cs}">${dd}</span>${hol ? `<span class="mhol">${hol}</span>` : ''}</span></button>`;
    });
    /* 막대 자리 정하기: 여러 날 먼저(이른 것, 긴 것 순), 그다음 하루짜리 */
    const ev = [];
    mrng
      .filter(r => r.s <= we && r.e >= ws)
      .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : b.e.localeCompare(a.e)))
      .forEach(r => ev.push({ a: days.indexOf(r.s < ws ? ws : r.s), b: days.indexOf(r.e > we ? we : r.e), t: r.t, sp: 1, cl: r.s < ws, cr: r.e > we, st: sty.get(r), mv: 'r:' + mrng.indexOf(r) }));
    days.forEach((k, c) => {
      if (k.startsWith(pre)) (mevs[k] || []).forEach((t, i) => ev.push({ a: c, b: c, t, mv: `m:${i}:${k}` }));
      /* 하루·주간 일정 중 "한달에 표시"를 켠 것: 복사 말고 그 일정을 그대로 보여 줌. 반복 일정은 켠 그날만 */
      if (k.startsWith(pre)) moIts(k).forEach(i => ev.push({ a: c, b: c, t: i.title, im: mImp(i), mv: 'i:' + i.id }));
    });
    /* 여러 주에 걸친 긴 일정은 늘 위 줄부터 */
    ev.sort((x, y) => +!!(y.sp && (y.cl || y.cr)) - +!!(x.sp && (x.cl || x.cr)));
    const occ = [],
      hid = Array(7).fill(0),
      put = [];
    for (let l = 0; l < LANES; l++) occ[l] = Array(7).fill(false);
    const need = Array(7).fill(0);
    ev.forEach(e => {
      for (let c = e.a; c <= e.b; c++) need[c]++;
    });
    ev.forEach(e => {
      let l = 0;
      while (l < LANES && occ[l].slice(e.a, e.b + 1).some(Boolean)) l++;
      if (l >= LANES) {
        for (let c = e.a; c <= e.b; c++) hid[c]++;
        return;
      }
      for (let c = e.a; c <= e.b; c++) occ[l][c] = true;
      put.push({ e, l, b: e.b, rows: 1 });
    });
    /* 긴 하루짜리 이름: 밑 줄이 비어 있으면 두 줄로 (점 없이 글자 단위로 끊음) */
    put
      .filter(q => !q.e.sp && q.rows === 1 && tw(q.e.t + (q.e.im || '')) > room(q.e.a))
      .forEach(q => {
        if (q.l + 1 < LANES && !occ[q.l + 1][q.e.a]) {
          occ[q.l + 1][q.e.a] = true;
          q.rows = 2;
        }
      });
    put.forEach(({ e, l, b, rows }) => {
      h += `<span class="mbar${e.sp ? ' sp st' + e.st : ' m1'}${e.sp && e.a === e.b && !e.cl && !e.cr && mrng.some(r => r.t === e.t && r.s === r.e) ? ' d1' : ''}${rows > 1 ? ' r2' : ''}${e.cl ? ' cl' : ''}${e.cr ? ' cr' : ''}" data-c="${e.a}" data-e="${e.b}" data-mv="${e.mv || ''}" data-t="${esc(e.t)}"${e.im ? ` data-im="${e.im}"` : ''} style="grid-column:${e.a + 1}/${b + 2};grid-row:${l + 2}${rows > 1 ? ' / span 2' : ''}">${e.sp ? `${!e.cl && (e.cr || e.b > e.a) ? '<b class="mst" aria-hidden="true"></b>' : ''}<i>${esc(e.t)}</i>${!e.cr && (e.cl || e.b > e.a) ? `<b class="mend" aria-hidden="true">${+days[e.b].slice(8)}</b>` : ''}` : esc(e.t) + (e.im || '')}</span>`;
    });
    /* 앞뒤 달 자리에 걸친 긴 일정: 누르면 바로 고치기. 그 자리만큼 안 보이는 버튼을 얹음(이번 달 칸은 덮지 않음) */
    const out = noRest ? [0, 1, 2, 3, 4, 5, 6].filter(c => !days[c].startsWith(pre)) : [];
    put.forEach(({ e, l }) => {
      const cs = e.sp ? out.filter(c => c >= e.a && c <= e.b) : [];
      if (!cs.length) return;
      const r = mrng[+e.mv.slice(2)];
      h += `<button type="button" class="mout" data-ed="${e.mv}" style="grid-column:${cs[0] + 1}/${cs[cs.length - 1] + 2};grid-row:${l + 2}" aria-label="${esc(`${_t('고치기')} ${e.t} ${mevMd(r.s)} ~ ${mevMd(r.e)}`)}"></button>`;
    });
    /* 주 높이: 주마다 쓴 줄만큼(최대 세 줄) */
    const used = occ.reduce((n, row, i) => (row.some(Boolean) ? i + 1 : n), 0),
      anyHid = hid.some(Boolean),
      mrow = used + 2;
    hid.forEach((n, c) => {
      if (n) h += `<span class="mmo" style="grid-column:${c + 1};grid-row:${mrow}">+${n}</span>`;
    });
    h += '</div>';
    /* 줄 높이: 날짜 15, 긴 일정(테두리) 줄 14, 하루짜리 줄 11, +n 줄 9 */
    const wr = ` style="grid-template-rows:15px${used ? ' ' + [...Array(used)].map((_, l) => (put.some(q => q.e.sp && q.l === l) ? 14 : 11) + 'px').join(' ') : ''}${anyHid ? ' 9px' : ''} minmax(0,1fr)"`;
    h = h.slice(0, w0) + h.slice(w0).replace('@@WR@@', wr);
  }
  return h + '</div>';
}
/* 일정 옮기기 도우미 */
let mMove = null,
  mUndo = null;
const mDayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const mShift = (k, n) => {
  const d = pd(k);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/* 한달에 나오는 하루 일정의 중요 표시: 하루와 같은 모양. 이름과 떨어져 혼자 다음 줄로 가지 않게 붙는 빈칸을 씀 */
const mImp = i => (i.star ? '\u00a0' + impC() : '');
/* 누른 자리의 일정: 같은 주에서 손가락 위아래 4px까지 넉넉히, 가장 가까운 것 하나 */
const moIts = k => items.filter(i => i.mo && i.type === 'ev' && i.date === k).sort((a, b) => a.start - b.start);
function mHitBar(cell, x, y) {
  const wk = cell.closest('.mwk');
  if (!wk || cell.closest('.pg2')) return '';
  let best = '',
    bd = 99;
  wk.querySelectorAll('.mbar[data-mv]').forEach(b => {
    if (!b.dataset.mv) return;
    const r = b.getBoundingClientRect();
    if (x < r.left - 2 || x > r.right + 2) return;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d <= 4 && d < bd) {
      bd = d;
      best = b.dataset.mv;
    }
  });
  return best;
}
/* 앞뒤 달 자리에서 누른 긴 일정: 위아래 15px까지 가장 가까운 것 하나. "+n"과 일정 없는 곳은 빈 값 */
function mHitOut(el, x, y) {
  const wk = el.closest('.mwk'),
    inX = r => x >= r.left && x <= r.right;
  if (!wk || el.closest('.pg2')) return '';
  if ([...wk.querySelectorAll('.mmo')].some(m => { const r = m.getBoundingClientRect(); return inX(r) && y >= r.top && y <= r.bottom; })) return '';
  let best = '',
    bd = 15.5;
  wk.querySelectorAll('.mout').forEach(b => {
    const r = b.getBoundingClientRect(),
      d = Math.max(r.top - y, y - r.bottom, 0);
    if (inX(r) && d < bd) {
      bd = d;
      best = b.dataset.ed;
    }
  });
  return best;
}
/* 놓을 칸 연한 회색: 일정 길이 그대로 */
/* 끌기 움직임: 회색 칸은 손가락 따라 이어서 채움(--f, 칸 안 비율), 옮기는 이름은 손가락에 바로 붙음(translate),
   놓은 뒤 다시 그린 달력은 전 자리에서 새 자리로 미끄러짐(FLIP). 달력 전체는 끄는 동안 다시 그리지 않음. '동작 줄이기'면 전환 없음 */
const mCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function mFill(cells, f, x, fin) {
  /* f: 날짜 → 0~1, fin: 손가락 칸(전환 없이 바로 따라감) */
  cells.forEach(c => {
    const v = f(c.dataset.go, c),
      o = c._f || 0;
    c.classList.toggle('dfx', c === fin);
    if (Math.abs(v - o) < 0.004) return;
    c._f = v;
    c.style.setProperty('--f', v.toFixed(3));
  });
}
function mFillOff(gw, later) {
  const go = () => {
    (gw || document).querySelectorAll('.gw .mc[data-go]').forEach(c => {
      c.classList.remove('dfx');
      if (c._f) c.style.setProperty('--f', '0');
      c._f = 0;
    });
  };
  later ? setTimeout(go, later) : go();
}
const mGwOn = on => document.querySelectorAll('.mpp:not(.pg2) .gw, .gw:not(.mpp .gw)').forEach(g => g.classList.toggle('mdg', on));
function mKeyOf(e) {
  if (e.tagName === 'LI') return 'l|' + e.textContent;
  const w = e.closest('.mwk'),
    cs = w ? w.querySelectorAll('.mc[data-go]') : [];
  return 'b|' + e.dataset.t + '|' + (cs[+e.dataset.c]?.dataset.go || '') + '|' + (cs[+e.dataset.e]?.dataset.go || '');
}
const M_FLIPSEL = '#vMonth .mpp:not(.pg2) .mbar[data-t]';
function mSnap() {
  const m = new Map(),
    n = {};
  document.querySelectorAll(M_FLIPSEL).forEach(e => {
    const k = mKeyOf(e);
    n[k] = (n[k] || 0) + 1;
    m.set(k + '#' + n[k], e.getBoundingClientRect());
  });
  return m;
}
function mSlide(e, dx, dy, ms = 180) {
  if (mCalm() || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) || !e.animate) return;
  e.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
/* 다시 그린 뒤: 같은 일정은 전 자리에서 미끄러져 옴. moved = [새 요소 고르는 조건, 전 자리] */
function mFlip(old, moved) {
  const n = {},
    skip = new Set();
  if (moved) {
    const els = [...document.querySelectorAll(M_FLIPSEL)].filter(moved[0]);
    if (els.length) {
      const r0 = els[0].getBoundingClientRect(),
        dx = moved[1].left - r0.left,
        dy = moved[1].top - r0.top;
      els.forEach(e => {
        skip.add(e);
        mSlide(e, dx, dy, 200);
      });
    }
  }
  document.querySelectorAll(M_FLIPSEL).forEach(e => {
    if (skip.has(e)) return;
    const k = mKeyOf(e);
    n[k] = (n[k] || 0) + 1;
    const r0 = old.get(k + '#' + n[k]);
    if (!r0) return;
    const r = e.getBoundingClientRect();
    mSlide(e, r0.left - r.left, r0.top - r.top);
  });
}
function mMovePaint() {
  const [kind, i, key] = mMove.mv.split(':'),
    r = kind === 'r' ? mrng[+i] : kind === 'i' ? { s: mMove.g, e: mMove.g } : { s: key, e: key },
    n = mMove.to ? mDayDiff(mMove.g, mMove.to) : null,
    a = n === null ? '' : mShift(r.s, n),
    b = n === null ? '' : mShift(r.e, n);
  const cs = document.querySelectorAll('.mpp:not(.pg2) .gw .mc[data-go]');
  cs.forEach(c => c.classList.toggle('dr', !!a && c.dataset.go >= a && c.dataset.go <= b));
  mFill(cs, k => (a && k >= a && k <= b ? 1 : 0));
}
/* "한달에 표시"한 하루 일정: 날짜만 바꿈(시각·중요 표시·분류 그대로). 세부 할 일·반복은 고치는 창에서 날짜를 바꿔 저장할 때와 같음 */
const mvIt = mv => (mv.startsWith('i:') ? items.find(i => i.id === mv.slice(2)) : null);
const mvUntil = it => repOf(it).until;
function mMoveIt(it, date) {
  const v = { kind: it.type, title: it.title, date, s: it.start, en: it.end, cat: it.cat, parent: it.type === 'td' ? hostAt(date, it.start, it.id) : null, star: !!it.star, mo: !!it.mo, ...repOf(it) };
  itChange(it, v);
  itSeries(it, v);
}
function mMoveApply(mv, n, from) {
  mevHalfClose(); /* 창이 뜬 채로 일정을 옮겼으면 창을 닫음(옮긴 결과·되돌리기가 보이게) */
  const [kind, i, key] = mv.split(':'),
    before = JSON.stringify({ mevs, mrng, n: syncN, ...(kind === 'i' ? { items, series } : {}) }),
    old = mSnap();
  let nv = mv;
  if (kind === 'r') {
    const r = mrng[+i];
    if (!r) return;
    r.s = mShift(r.s, n);
    r.e = mShift(r.e, n);
  } else if (kind === 'i') {
    const it = mvIt(mv);
    if (!it) return renderMonth();
    mMoveIt(it, mShift(it.date, n));
  } else {
    const t = (mevs[key] || [])[+i];
    if (t == null) return;
    const to = mShift(key, n);
    if ((mevs[to] || []).length >= MEV_MAX) return renderMonth();
    mevs[key].splice(+i, 1);
    if (!mevs[key].length) delete mevs[key];
    (mevs[to] = mevs[to] || []).push(t);
    nv = `m:${mevs[to].length - 1}:${to}`;
  }
  save();
  renderMonth();
  mFlip(old, from && [e => e.dataset.mv === nv, from]);
  mUndoShow(before);
}
/* 되돌리기: 4초 동안 밑에 작게 */
function mNote(t) {
  mUndoShow('');
  const u = $('mUndo');
  u.innerHTML = `<span>${esc(t)}</span>`;
  clearTimeout(mUndo);
  mUndo = setTimeout(() => (u.hidden = true), 2500);
}
function mUndoShow(before) {
  clearTimeout(mUndo);
  let u = $('mUndo');
  if (before && JSON.parse(before).n !== syncN) return; /* 다른 탭 기록이 막 섞였으면 통째로 되돌리지 않음 */
  if (!u) {
    u = document.createElement('div');
    u.id = 'mUndo';
    u.className = 'mundo';
    u.setAttribute('role', 'status');
    document.body.appendChild(u);
    u.addEventListener('click', e => {
      if (!e.target.closest('button')) return;
      const o = JSON.parse(u.dataset.b);
      mevs = o.mevs;
      mrng = o.mrng;
      if (o.items) ({ items, series } = o);
      save();
      if (view === 'month') renderMonth();
      else render();
      u.hidden = true;
    });
  }
  u.dataset.b = before;
  u.innerHTML = `<span>${_t('옮김')}</span><button type="button">${_t('되돌리기')}</button>`;
  u.hidden = false;
  mUndo = setTimeout(() => (u.hidden = true), 4000);
}
/* 기간 적기: 칸을 꾹 누른 뒤(0.3초) 끌기. 그냥 옆으로 밀면 달 넘기기, 위아래는 스크롤. 꾹 누르기 전에 움직이면 끌기 아님.
   끄는 동안 칸은 손가락 자리로 계산(주 사이 틈·일정 글자·지난달 빈 칸·달력 밖에서도 가장 가까운 날), 칠하는 칸은 처음 한 번만 모아 둠 */
let mDrag = null,
  mDown = null,
  mDownAt = null /* 누르기 시작한 자리 */,
  mNoClick = false;
const M_HOLD = 300;
const mWeeks = () => [...document.querySelectorAll('.mpp:not(.pg2) .gw .mwk, .gw:not(.mpp .gw) .mwk')];
/* 손가락 자리의 날: 가장 가까운 주, 그 주에서 가장 가까운 날. out이면 달력에서 멀리 벗어났을 때 null */
function mCellAt(x, y, out) {
  const ws = mWeeks();
  if (!ws.length) return null;
  const R = ws.map(w => w.getBoundingClientRect());
  if (out) {
    const top = R[0].top,
      bot = R[R.length - 1].bottom,
      l = R[0].left,
      r = R[0].right;
    if (y < top - 24 || y > bot + 24 || x < l - 24 || x > r + 24) return null;
  }
  let wi = 0,
    bd = 1e9;
  R.forEach((r, i) => {
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < bd) {
      bd = d;
      wi = i;
    }
  });
  let best = null;
  bd = 1e9;
  ws[wi].querySelectorAll('.mc[data-go]').forEach(c => {
    const r = c.getBoundingClientRect(),
      d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    if (d < bd) {
      bd = d;
      best = c;
    }
  });
  return best;
}
const mDragPaint = x => {
  const [a, b] = mDrag ? [mDrag.s, mDrag.e].sort() : ['', ''];
  const cs = mDrag?.cells || document.querySelectorAll('.gw .mc[data-go]');
  cs.forEach(c => {
    const k = c.dataset.go;
    c.classList.toggle('dr', !!mDrag && k >= a && k <= b);
  });
  if (!mDrag) return;
  /* 손가락 칸은 손가락 자리까지만, 그 앞 칸은 다 채움. 거꾸로 끌면 오른쪽부터 */
  const { s, e } = mDrag,
    back = e < s,
    fin = e !== s ? cs.find(c => c.dataset.go === e) : null;
  let fr = 1;
  if (fin && x != null) {
    const r = mDrag.rc.get(fin) || fin.getBoundingClientRect();
    fr = Math.max(0.06, Math.min(1, back ? (r.right - x) / r.width : (x - r.left) / r.width));
  }
  if (fin) fin.style.setProperty('--fx', back ? 'right' : 'left');
  mFill(cs, k => (k === e && fin ? fr : k >= a && k <= b ? 1 : 0), x, fin);
};
$('vMonth').addEventListener('pointerdown', e => {
  if (!e.isPrimary) return;
  const c = e.target.closest('.mpp:not(.pg2) .gw .mc[data-go], .gw:not(.mpp .gw) .mc[data-go]');
  mNoClick = false;
  mDownAt = [e.clientX, e.clientY];
  clearTimeout(mDown?.tm);
  if (zoomed()) return ((mSw = null), (mDown = null)); /* 확대돼 있으면 손가락은 화면 움직이기에만 */
  if (mSlT) mSlEnd(); /* 아직 미끄러지는 중이면 바로 끝냄(이어서 또 밀 수 있게) */
  /* 달 넘기기 준비: 손가락·펜으로 누른 경우 */
  const pgEl = e.target.closest('#mpg');
  mSw = pgEl && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY, on: false, pts: [[e.timeStamp, e.clientX]] } : null;
  mDown = c ? { k: c.dataset.go, x: e.clientX, y: e.clientY, mv: mHitBar(c, e.clientX, e.clientY) } : null;
  if (mDown)
    mDown.tm = setTimeout(() => {
      if (!mDown || mSw?.on) return;
      mSw = null;
      mNoClick = true;
      navigator.vibrate?.(10);
      if (mDown.mv) {
        /* 이미 적은 일정 옮기기: 잡은 날 기준으로 놓은 날만큼 옮김 */
        mMove = { mv: mDown.mv, g: mDown.k, to: mDown.k, x: mDown.x, y: mDown.y, els: [...document.querySelectorAll(`.mpp:not(.pg2) .mbar[data-mv="${CSS.escape(mDown.mv)}"]`)] };
        mMove.els.forEach(b => b.classList.add('lift'));
        mGwOn(true);
        mMovePaint();
        return;
      }
      const cells = [...document.querySelectorAll('.mpp:not(.pg2) .gw .mc[data-go], .gw:not(.mpp .gw) .mc[data-go]')];
      mDrag = { s: mDown.k, e: mDown.k, cells, rc: new Map(cells.map(c => [c, c.getBoundingClientRect()])) };
      mGwOn(true);
      mDragPaint(mDown.x);
    }, M_HOLD);
});
$('vMonth').addEventListener('contextmenu', e => {
  if (e.target.closest('.gw .mc, .mout')) e.preventDefault();
});
document.addEventListener(
  'touchmove',
  e => {
    if (mDrag || mMove || mSw?.on) e.preventDefault(); /* 끄는 동안·넘기는 동안 화면이 같이 움직이지 않게 */
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (mMove) {
    /* 이름은 손가락에 바로 붙어 따라옴 */
    const t = `${(e.clientX - mMove.x).toFixed(1)}px ${(e.clientY - mMove.y).toFixed(1)}px`;
    mMove.els.forEach(b => (b.style.translate = t));
    const c = mCellAt(e.clientX, e.clientY, true);
    const to = c ? c.dataset.go : null; /* 달력 밖이면 놓아도 취소 */
    if (to !== mMove.to) {
      mMove.to = to;
      mMovePaint();
    }
    return;
  }
  if (mDrag) {
    const c = mCellAt(e.clientX, e.clientY);
    if (c) mDrag.e = c.dataset.go;
    mDragPaint(e.clientX);
    return;
  }
  if (mSw) {
    const dx = e.clientX - mSw.x,
      dy = e.clientY - mSw.y,
      pgEl = $('mpg');
    if (!mSw.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        mSw = null; /* 위아래: 화면 스크롤 */
      } else if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2 && pgEl) {
        mSw.on = true;
        clearTimeout(mDown?.tm);
        mDown = null;
      }
    }
    if (mSw?.on && pgEl) {
      if (dx) mSide(pgEl, dx < 0 ? 1 : -1); /* 미는 중에 화면이 다시 그려져도 이어지게 매번 */
      pgEl.style.setProperty('--dx', dx + 'px');
      mSw.pts.push([e.timeStamp, e.clientX]);
      if (mSw.pts.length > 6) mSw.pts.shift();
    }
    if (mSw) return;
  }
  if (mDown && Math.hypot(e.clientX - mDown.x, e.clientY - mDown.y) > 10) {
    clearTimeout(mDown.tm);
    mDown = null;
  }
});
function mSwEnd(cancel, up) {
  const s = mSw,
    pgEl = $('mpg');
  mSw = null;
  if (!s?.on || !pgEl) return;
  mNoClick = true;
  setTimeout(() => (mNoClick = false), 350);
  const p = s.pts,
    [t0, x0] = p[0],
    [t1, x1] = p[p.length - 1],
    v = t1 > t0 && !(up - t1 > 80) ? (x1 - x0) / (t1 - t0) : 0 /* 멈췄다 떼면 빠르기는 0 */,
    dx = x1 - s.x,
    w = pgEl.clientWidth || 1,
    /* 빠르게 튕기면 그쪽으로(되돌리는 쪽이면 안 넘김), 천천히면 화면의 22% 넘게 밀었을 때 */
    n = Math.abs(v) > 0.35 ? -Math.sign(v) : Math.abs(dx) > w * 0.22 ? -Math.sign(dx) : 0;
  if (!cancel && n && n === -Math.sign(dx)) return mTurn(n, dx);
  mSettle(pgEl);
}
const mDragEnd = e => {
  clearTimeout(mDown?.tm);
  mDown = null;
  if (mSw) return mSwEnd(false, e.timeStamp);
  if (mMove) {
    const m = mMove;
    mMove = null;
    setTimeout(() => (mNoClick = false), 400);
    if (!m.to || m.to === m.g) return mMoveBack(m);
    const un = mvUntil(mvIt(m.mv));
    if (un && m.to > un) return mNote(_t('반복 끝나는 날이 시작 날짜보다 빠름')), mMoveBack(m); /* 고치는 창에서도 못 하는 것 */
    /* 먼저 놓을 칸으로 미끄러져 들어가고(움직이는 동안은 다시 그리지 않음), 그다음 달력을 새로 그림 */
    const c0 = document.querySelector(`.mpp:not(.pg2) .gw .mc[data-go="${m.g}"]`),
      c1 = document.querySelector(`.mpp:not(.pg2) .gw .mc[data-go="${m.to}"]`),
      go = () => mMoveApply(m.mv, mDayDiff(m.g, m.to), m.els[0]?.getBoundingClientRect());
    if (!c0 || !c1 || mCalm()) return go();
    const r0 = c0.getBoundingClientRect(),
      r1 = c1.getBoundingClientRect(),
      to = `${(r1.left - r0.left).toFixed(1)}px ${(r1.top - r0.top).toFixed(1)}px`;
    m.els.forEach(b => {
      const t = b.style.translate || '0px 0px';
      b.style.translate = to;
      b.animate?.([{ translate: t }, { translate: to }], { duration: 150, easing: 'cubic-bezier(.2,.8,.3,1)' });
    });
    mNoClick = true;
    setTimeout(go, 150);
    return;
  }
  if (!mDrag) return;
  const [a, b] = [mDrag.s, mDrag.e].sort(),
    cells = mDrag.cells;
  mDrag = null;
  mNoClick = true;
  setTimeout(() => (mNoClick = false), 400);
  if (a === b) {
    mGwOn(false);
    mDragPaint();
    mFillOff();
    return mPick(a); /* 꾹 누르고 다른 칸으로 안 끌고 떼면: 짧게 누를 때처럼 그 칸 고르기 */
  }
  /* 손가락 칸까지 마저 채우고 적기 창이 올라옴. 회색은 창 뒤에서 천천히 빠짐 */
  mFill(cells, k => (k >= a && k <= b ? 1 : 0));
  const w = mCalm() ? 0 : 140; /* 칸이 다 차고 나서 창을 그림(그리는 동안 움직이는 것이 없게) */
  setTimeout(() => {
    openMev(a, b);
    setTimeout(() => {
      cells.forEach(c => c.classList.remove('dr'));
      mFillOff(null);
      setTimeout(() => !mDrag && !mMove && mGwOn(false), 220);
    }, 260);
  }, w);
};
/* 놓을 곳이 없으면 이름이 제자리로 미끄러져 돌아감 */
function mMoveBack(m) {
  m.els.forEach(b => {
    const t = b.style.translate;
    b.style.translate = '';
    b.classList.remove('lift');
    if (t && !mCalm()) b.animate?.([{ translate: t }, { translate: '0px 0px' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)' });
  });
  document.querySelectorAll('.mpp:not(.pg2) .gw .mc.dr').forEach(c => c.classList.remove('dr'));
  mFillOff();
  setTimeout(() => !mDrag && !mMove && mGwOn(false), 220);
}
function mPick(k) {
  mTapSel = k;
  if (sel === k) return;
  sel = k;
  renderMonth();
}
document.addEventListener('pointerup', mDragEnd);
document.addEventListener('pointercancel', () => {
  clearTimeout(mDown?.tm);
  mDown = null;
  if (mSw) mSwEnd(true);
  if (mMove) {
    const m = mMove;
    mMove = null;
    mMoveBack(m);
  }
  if (mDrag && mDrag.s === mDrag.e) {
    /* 기기가 오래 누르기를 가져가 취소돼도(크롬 등) 그 칸 고르기로 같게 */
    const k = mDrag.s;
    mDrag = null;
    mDragPaint();
    mGwOn(false);
    mFillOff();
    mNoClick = true;
    setTimeout(() => (mNoClick = false), 400);
    return mPick(k);
  }
  if (mDrag) {
    mDrag = null;
    mDragPaint();
    mFillOff();
    setTimeout(() => !mDrag && !mMove && mGwOn(false), 220);
  }
});
/* 그날 칸 하루 일정 순서 바꾸기: 0.3초 꾹 누르고 위아래로 끌기. 손가락을 따라오고, 놓은 자리로 넣음. 달력 칸·+n·영수증도 이 순서 */
let mOrdP = null,
  mOrd = null;
/* 아이폰: 손가락은 터치 이벤트로 따로 받음(포인터는 화면이 위아래로 움직이기 시작하면 끊김). 줄 위에서는 화면이 같이 움직이지 않게 touch-action: none */
function mOrdDown(li, x, y) {
  clearTimeout(mOrdP?.tm);
  mOrdP = { li, x, y };
  mOrdP.tm = setTimeout(() => {
    if (!mOrdP || mSw?.on) return;
    mSw = null;
    mNoClick = true;
    navigator.vibrate?.(10);
    const rows = [...li.parentNode.querySelectorAll('.mo1')],
      R = rows.map(r => r.getBoundingClientRect()),
      i = rows.indexOf(li);
    mOrd = { rows, R, i, to: i, y: mOrdP.y, k: li.dataset.om.split(':')[2] };
    mOrdP = null;
    li.parentNode.classList.add('mdr');
    li.classList.add('lift');
  }, M_HOLD);
}
/* 순서 끌기에 같이 씀: 잡은 줄(i)을 y까지 끌었을 때 옮길 거리(dy, 끝에서 반 줄까지만)와 들어갈 차례(to). R = 줄마다 자리, o.y = 잡은 곳 */
const ordAt = (o, y) => {
  const { R, i } = o,
    h = R[i].height,
    dy = Math.max(R[0].top - R[i].top - h / 2, Math.min(R[R.length - 1].bottom - R[i].bottom + h / 2, y - o.y)),
    mid = R[i].top + h / 2 + dy;
  let to = i;
  for (let j = i + 1; j < R.length; j++) if (mid > R[j].top + R[j].height / 2) to = j;
  if (to === i) for (let j = i - 1; j >= 0; j--) if (mid < R[j].top + R[j].height / 2) to = j;
  return { h, dy, to };
};
function mOrdMove(x, y) {
  if (mOrdP && !mOrd && Math.hypot(x - mOrdP.x, y - mOrdP.y) > 10) {
    clearTimeout(mOrdP.tm);
    mOrdP = null;
  }
  if (!mOrd) return;
  const { rows, R, i } = mOrd,
    { h, dy, to } = ordAt(mOrd, y);
  mOrd.to = to;
  rows.forEach((r, j) => {
    if (j === i) r.style.transform = `translateY(${dy}px)`;
    else r.style.transform = j > i && j <= to ? `translateY(${-h}px)` : j < i && j >= to ? `translateY(${h}px)` : '';
  });
}
const M_ORDSEL = '#mevSheet .mevl .mo1'; /* 그날 창 안에서만 */
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') return; /* 손가락은 아래 터치 이벤트로 */
  clearTimeout(mOrdP?.tm);
  mOrdP = null;
  const li = e.isPrimary && e.target.closest(M_ORDSEL);
  if (li) mOrdDown(li, e.clientX, e.clientY);
});
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch') mOrdMove(e.clientX, e.clientY);
});
document.addEventListener(
  'touchstart',
  e => {
    clearTimeout(mOrdP?.tm);
    mOrdP = null;
    const li = e.touches.length === 1 && e.target.closest(M_ORDSEL);
    if (li) mOrdDown(li, e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: true }
);
document.addEventListener(
  'touchmove',
  e => {
    if (!mOrdP && !mOrd) return;
    if (mOrd) e.preventDefault();
    const t = e.touches[0];
    if (t) mOrdMove(t.clientX, t.clientY);
  },
  { passive: false }
);
document.addEventListener('touchend', e => (mOrdP || mOrd) && !e.touches.length && mOrdEnd(true));
document.addEventListener('touchcancel', () => (mOrdP || mOrd) && mOrdEnd(false));
document.addEventListener('contextmenu', e => {
  if (e.target.closest('#mevSheet .mo1')) e.preventDefault();
});
function mOrdEnd(ok) {
  clearTimeout(mOrdP?.tm);
  mOrdP = null;
  if (!mOrd) return;
  const { i, to, k, rows } = mOrd,
    a = mevs[k],
    mOrd0 = mOrd;
  mOrd = null;
  setTimeout(() => (mNoClick = false), 400);
  const li = rows[i];
  li.classList.remove('lift');
  if (!ok || to === i || !a || !a[i]) {
    /* 제자리로 미끄러져 돌아감 */
    rows.forEach(r => (r.style.transform = ''));
    return setTimeout(() => !mOrd && renderMonth(), 160);
  }
  /* 먼저 빈자리로 미끄러져 들어가고, 그다음 새 순서로 다시 그림(같은 자리라 튀지 않음) */
  const R = mOrd0.R;
  li.style.transform = `translateY(${(to > i ? R[to].bottom - R[i].bottom : R[to].top - R[i].top).toFixed(1)}px)`;
  setTimeout(
    () => {
      const before = JSON.stringify({ mevs, mrng, n: syncN }),
        old2 = mSnap();
      a.splice(to, 0, a.splice(i, 1)[0]);
      save();
      renderMonth();
      mFlip(old2);
      if ($('mevSheet')?.open && !$('mevSheet').dataset.ed) drawMev(); /* 그날 창 안에서 바꿨으면 창도 새 순서로 */
      else mUndoShow(before);
    },
    mCalm() ? 0 : 160
  );
}
document.addEventListener('pointerup', e => e.pointerType !== 'touch' && mOrdEnd(true));
document.addEventListener('pointercancel', e => e.pointerType !== 'touch' && mOrdEnd(false));
/* 주간 칸·한달 그날 목록의 할 일 순서 바꾸기: 0.3초 꾹 누르고 위아래로 끌기(그날 창 순서 바꾸기와 같은 느낌).
   주간에서는 다른 날 칸에 놓으면 그날로 옮김(tWk…). 시각은 그대로 두고 순서 값(ord)만 바꿈. 순서 값이 없는 할 일은 시각 순으로 그 밑에 */
function tdOrder(a, b) {
  return (a.ord ?? 1e9) - (b.ord ?? 1e9) || a.start - b.start;
}
const TD_ORDSEL = '#vWeek .wl li[data-tid], #vMonth .mpp:not(.pg2) .m2r[data-tid]';
let tOrdP = null,
  tOrd = null,
  tNoClick = false;
function tOrdDown(li, x, y) {
  clearTimeout(tOrdP?.tm);
  tOrdP = { li, x, y };
  tOrdP.tm = setTimeout(() => {
    if (!tOrdP || mSw?.on) return;
    const rows = [...li.parentNode.querySelectorAll('[data-tid]')];
    tOrdP = null;
    const wk = !!li.closest('#vWeek');
    if (rows.length < 2 && !wk) return;
    mSw = null; /* 한달 옆으로 넘기기와 안 부딪히게 */
    tNoClick = true;
    navigator.vibrate?.(10);
    const R = rows.map(r => r.getBoundingClientRect()),
      i = rows.indexOf(li);
    tOrd = { rows, R, i, to: i, y };
    li.parentNode.classList.add('tdr');
    li.classList.add('lift');
    if (wk) tWkStart(li, x, y);
  }, M_HOLD);
}
function tOrdMove(x, y) {
  if (tOrdP && !tOrd && Math.hypot(x - tOrdP.x, y - tOrdP.y) > 10) {
    clearTimeout(tOrdP.tm);
    tOrdP = null;
  }
  if (!tOrd) return;
  if (tOrd.wk && tWkMove(x, y)) return;
  if (tOrd.wk) y += scrollY - tOrd.wk.sy; /* 끄는 동안 화면이 움직인 만큼 */
  const { rows, R, i } = tOrd,
    { dy, to } = ordAt(tOrd, y);
  tOrd.to = to;
  rows.forEach((r, j) => {
    if (j === i) r.style.transform = tOrd.wk ? tWkAt(x, y) : `translateY(${dy}px)`;
    else r.style.transform = j > i && j <= to ? `translateY(${-R[i].height}px)` : j < i && j >= to ? `translateY(${R[i].height}px)` : '';
  });
}
function tOrdEnd(ok) {
  clearTimeout(tOrdP?.tm);
  tOrdP = null;
  if (!tOrd) return;
  const { i, to, rows, R, wk } = tOrd;
  tOrd = null;
  setTimeout(() => (tNoClick = false), 400);
  const li = rows[i];
  if (wk) {
    tWkMark(null);
    wk.cell.classList.remove('tdsrc');
    if (ok && wk.at && tWkDrop(li, wk)) return;
  }
  li.classList.remove('lift');
  const redraw = () => (view === 'week' ? renderWeekView() : renderMonth());
  if (!ok || to === i || (wk && wk.at !== '')) {
    rows.forEach(r => (r.style.transform = ''));
    return setTimeout(() => !tOrd && redraw(), 160);
  }
  li.style.transform = `translateY(${(to > i ? R[to].bottom - R[i].bottom : R[to].top - R[i].top).toFixed(1)}px)`;
  setTimeout(
    () => {
      const ids = rows.map(r => r.dataset.tid);
      ids.splice(to, 0, ids.splice(i, 1)[0]);
      ids.forEach((id, n) => {
        const it = items.find(t => t.id === id);
        if (it) it.ord = n;
      });
      save();
      redraw();
    },
    mCalm() ? 0 : 160
  );
}
/* 주간: 끄는 할 일이 손가락을 따라오고, 다른 날 칸에 오면 그 칸이 연한 회색 + 들어갈 자리에 검은 줄.
   화면 위아래 끝에 가면 화면이 따라 움직임. wk.at: '' = 제 칸 안(순서 바꾸기), {cell, k, p} = 다른 날 칸의 p번째 자리, null = 놓을 곳 아님 */
function tWkStart(li, x, y) {
  const cell = li.closest('.wd'),
    wk = (tOrd.wk = { cell, x0: x, y0: y, x, y, sy: scrollY, at: '' });
  cell.classList.add('tdsrc');
  const step = () => {
    if (tOrd?.wk !== wk) return;
    const a = (document.querySelector('.hd')?.getBoundingClientRect().bottom || 0) + 40,
      b = (document.querySelector('.dock')?.getBoundingClientRect().top || layH()) - 40,
      d = wk.y < a ? wk.y - a : wk.y > b ? wk.y - b : 0,
      s0 = scrollY;
    if (d) scrollBy({ top: Math.max(-10, Math.min(10, d / 5)), behavior: 'instant' });
    if (scrollY !== s0) tOrdMove(wk.x, wk.y);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const tWkAt = (x, y) => `translate(${(x - tOrd.wk.x0).toFixed(1)}px, ${(y - tOrd.wk.y0).toFixed(1)}px)`;
/* 제 칸 안이면 false(아래 순서 바꾸기로 이어짐) */
function tWkMove(x, y) {
  const wk = tOrd.wk,
    { rows, i } = tOrd;
  wk.x = x;
  wk.y = y;
  const cell = [...document.querySelectorAll('#vWeek .wd:not(.memo)')].find(c => {
    const r = c.getBoundingClientRect();
    return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  });
  if (cell === wk.cell) {
    wk.at = '';
    tWkMark(null);
    return false;
  }
  rows.forEach((r, j) => (r.style.transform = j === i ? tWkAt(x, y + scrollY - wk.sy) : ''));
  tOrd.to = i;
  const L = cell ? [...cell.querySelectorAll('.wl li[data-tid]')] : [],
    p = L.filter(e => {
      const r = e.getBoundingClientRect();
      return y > r.top + r.height / 2;
    }).length;
  wk.at = cell ? { cell, k: cell.querySelector('.go').dataset.go, p } : null;
  tWkMark(cell, L, p);
  return true;
}
function tWkMark(cell, L, p) {
  document.querySelectorAll('#vWeek :is(.tdto, .tdin, .tdin2)').forEach(e => e.classList.remove('tdto', 'tdin', 'tdin2'));
  if (!cell) return;
  cell.classList.add('tdto');
  if (L[p]) L[p].classList.add('tdin');
  else L[p - 1]?.classList.add('tdin2');
}
/* 놓은 날로 옮김: 한달에서 끌어 옮기기(mMoveIt)·고치는 창에서 날짜를 바꿔 저장할 때와 같은 규칙. 날짜와 순서만 바뀜 */
function tWkDrop(li, { at }) {
  const it = items.find(t => t.id === li.dataset.tid),
    un = mvUntil(it);
  if (!it) return false;
  if (un && at.k > un) return mNote(_t('반복 끝나는 날이 시작 날짜보다 빠름')), false; /* 고치는 창에서도 못 하는 것 */
  const day = () => items.filter(t => t.type === 'td' && t.date === at.k).sort(tdOrder),
    before = JSON.stringify({ mevs, mrng, n: syncN, items, series }),
    was = new Map([...document.querySelectorAll('#vWeek .wl li[data-tid]')].map(e => [e.dataset.tid, e.getBoundingClientRect()]));
  mMoveIt(it, at.k);
  /* 놓은 자리가 시각 순 자리와 다르면 그날 순서를 놓은 대로 */
  const L = day(),
    n = L.indexOf(it);
  if (n >= 0 && n !== at.p) {
    L.splice(at.p, 0, L.splice(n, 1)[0]);
    L.forEach((t, j) => (t.ord = j));
  }
  save();
  render();
  document.querySelectorAll('#vWeek .wl li[data-tid]').forEach(e => {
    const a = was.get(e.dataset.tid),
      b = e.getBoundingClientRect();
    if (a) mSlide(e, a.left - b.left, a.top - b.top, 200);
  });
  mUndoShow(before);
  return true;
}
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') return; /* 손가락은 아래 터치 이벤트로 */
  clearTimeout(tOrdP?.tm);
  tOrdP = null;
  const li = e.isPrimary && e.button === 0 && e.target.closest(TD_ORDSEL);
  if (li) tOrdDown(li, e.clientX, e.clientY);
});
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch') tOrdMove(e.clientX, e.clientY);
});
document.addEventListener('pointerup', e => e.pointerType !== 'touch' && tOrdEnd(true));
document.addEventListener('pointercancel', e => e.pointerType !== 'touch' && tOrdEnd(false));
document.addEventListener(
  'touchstart',
  e => {
    clearTimeout(tOrdP?.tm);
    tOrdP = null;
    const li = e.touches.length === 1 && e.target.closest(TD_ORDSEL);
    if (li) tOrdDown(li, e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: true }
);
document.addEventListener(
  'touchmove',
  e => {
    if (!tOrdP && !tOrd) return;
    if (tOrd) e.preventDefault(); /* 끄는 동안 화면이 같이 움직이지 않게 */
    const t = e.touches[0];
    if (t) tOrdMove(t.clientX, t.clientY);
  },
  { passive: false }
);
document.addEventListener('touchend', e => (tOrdP || tOrd) && !e.touches.length && tOrdEnd(true));
document.addEventListener('touchcancel', () => (tOrdP || tOrd) && tOrdEnd(false));
document.addEventListener(
  'click',
  e => {
    if (tNoClick && e.target.closest(TD_ORDSEL)) {
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true
);
document.addEventListener('contextmenu', e => {
  if (e.target.closest(TD_ORDSEL)) e.preventDefault();
});
/* 트랙패드·마우스 가로 굴리기로도 달 넘김. 한 번 밀면 한 달(손을 뗀 뒤 저절로 더 굴러가는 것은 세지 않음) */
let mWhT = 0,
  mWhD = false;
$('vMonth').addEventListener(
  'wheel',
  e => {
    if (!e.target.closest('#mpg') || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    e.preventDefault();
    const t = e.timeStamp;
    if (t - mWhT > 150) mWhD = false;
    mWhT = t;
    if (mWhD || Math.abs(e.deltaX) < 25) return;
    mWhD = true;
    if (mSlT) mSlEnd();
    mTurn(e.deltaX > 0 ? 1 : -1);
  },
  { passive: false }
);
/* 중요 이벤트 적는 창: 수정 창(줄 목록)과 같은 모양. 위 큰 제목, 시작 날·끝나는 날 줄, 맨 아래 글자 "삭제"와 검은 "저장"(새로 적으면 "추가").
   달력에서 적어 둔 이름을 누르면 바로 그 일정 고치기. 그날 적어 둔 것이 있으면 새로 적는 창 위에 목록, 눌러 고치기. 저장 안 하고 닫으면 그대로 */
const mevMd = x => D_.md(pd(x).getMonth(), pd(x).getDate());
/* 한달 일정 지우기. id = 'm:차례:날짜'(하루 일정) 또는 'r:차례'(여러 날 일정, 전체가 지워짐) */
const mevCut = id => {
  const [kind, i, key] = id.split(':');
  if (kind === 'r') mrng.splice(+i, 1);
  else if (mevs[key]) {
    mevs[key].splice(+i, 1);
    if (!mevs[key].length) delete mevs[key];
  }
};
function mevErr(t) {
  const e = $('mevErr');
  e.textContent = t;
  e.hidden = !t;
}
/* 화면(레이아웃) 높이. 아이폰 홈 화면 앱은 자판이 뜨면 innerHeight까지 줄어들어, 화면에 붙박은 빈 칸으로 잼 */
let layP = null;
function layH() {
  if (!layP) {
    layP = document.createElement('div');
    layP.setAttribute('aria-hidden', 'true');
    layP.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(layP);
  }
  return layP.offsetHeight || innerHeight;
}
/* 화면이 확대돼 있는지. 확대되면 보이는 높이도 줄어서 자판으로 잘못 알지 않게, 확대 전 크기로 잼 */
const zoomed = () => (window.visualViewport?.scale || 1) > 1.02,
  vvH = () => (window.visualViewport?.height || 0) * (zoomed() ? visualViewport.scale : 1);
/* 자판이 올라오면 창 밑을 자판 바로 위까지 올림: 창은 화면 밑에 붙은 채 자판에 가리는 만큼(--kbb) 밑 테두리가 늘어남.
   자리가 모자라면 창 안에서 스크롤, 저장 줄은 자판 위에 늘 보임(styles.css .kbup). 자판이 내려가면 원래대로.
   아이폰은 초점이 가는 순간의 칸 자리를 보고 화면을 밀어 올림. 그래서 칸을 누르면 초점을 주기 전에 창을 먼저, 움직임 없이 옮김(kbTap). 나중에 옮기면 두 번 올라감.
   자판 높이는 잡히면 그 높이로, 아직이면 앞서 잡힌 높이나 기기 화면 높이로 어림잡음(kbGuess) */
const KB_SEL = 'input:not([type]), input[type=text], input[type=search], input[type=number], input[type=email], input[type=url], input[type=tel], textarea';
let kbLast = 0;
/* 자판과 그 위 도구 줄 ≈ 화면의 45%. 다른 앱 안(틀 안)에서는 도구 줄이 없고 자판 높이가 끝까지 안 잡힘 */
const kbGuess = () => kbLast || (screen.height || layH()) * (window.top === window ? 0.45 : 0.4);
function kbCover(dg) {
  const H = layH(),
    vh = Math.min(H, vvH() || H);
  if (H - vh > 40) {
    kbLast = H - vh;
    return Math.max(0, H - vvTop() - vh);
  }
  if (window.top === window && performance.now() - dg._kbP > 1000) return 0; /* 화면 자판이 안 뜸(붙여 쓰는 자판) */
  return Math.max(0, Math.min(kbGuess(), H - 236));
}
/* 자판 위 보이는 자리 안으로 창 안쪽을 스크롤 */
function kbShow(el) {
  const dg = el?.closest('dialog.sheet.kbup');
  if (!dg) return;
  const d = dg.getBoundingClientRect(),
    a = el.getBoundingClientRect(),
    z = dg.querySelector('.acts, .qok')?.getBoundingClientRect(),
    lo = d.top + 12,
    hi = z ? z.top - 12 : d.bottom - (parseFloat(dg.style.getPropertyValue('--kbb')) || 0) - 60; /* 자판에 바짝 붙은 칸은 아이폰이 화면을 밀어 올림 */
  if (a.bottom > hi) dg.scrollTop += Math.min(a.bottom - hi, Math.max(0, a.top - lo));
  else if (a.top < lo) dg.scrollTop -= lo - a.top;
}
function kbFit(dg, el) {
  if (!dg?.classList.contains('kbup')) return;
  if (vvTop() > 0.5) vvBack(dg);
  dg.style.setProperty('--kbb', kbCover(dg).toFixed(0) + 'px');
  dg.style.setProperty('--kbm', (layH() - vvTop() - 8).toFixed(0) + 'px');
  if (el) return kbShow(el);
  const ae = document.activeElement;
  if (ae && dg.contains(ae)) requestAnimationFrame(() => kbShow(ae));
}
function kbOff(dg) {
  dg.classList.remove('kbup');
  dg.style.removeProperty('--kbb');
  dg.style.removeProperty('--kbm');
  clearTimeout(dg._unT);
  kbBack = [dg._py ?? scrollY, performance.now()];
  if (Math.abs(scrollY - kbBack[0]) > 1) scrollTo({ top: kbBack[0], behavior: 'instant' });
}
let kbBack = null; /* 자판이 다 내려간 뒤 뒤 화면이 원래 자리인지 한 번 더 확인 */
function kbSet(dg, on, el) {
  if (dg?._kbOn) return dg._kbOn(on); /* 자판 자리를 스스로 맞추는 창(쿼터 캘린더의 말풍선) */
  if (dg && dg.classList.contains('fix')) return; /* 자리 고정 그날 창은 자판이 떠도 안 움직임 */
  if (!dg) return;
  if (dg.classList.contains('kbup') === on) return kbFit(dg, el);
  dg._kbAt = Date.now();
  dg._kbP = performance.now();
  dg._un = on;
  if (on) {
    /* 올라갈 때는 움직임 없이: 움직이는 중에 초점이 가면 아이폰이 옛 자리를 보고 화면을 밂 */
    dg.classList.add('kbup');
    kbFit(dg, el);
    setTimeout(() => kbFit(dg), 1050); /* 그때까지 자판이 안 잡히면 제자리로 */
    return;
  }
  const r0 = dg.getBoundingClientRect();
  kbOff(dg);
  const d = r0.top - dg.getBoundingClientRect().top,
    /* 내려가는 동안 창 밑이 비지 않게 */
    sh = `0 ${Math.abs(d) / 2}px 0 var(--paper), 0 ${Math.abs(d)}px 0 var(--paper)`;
  if (!mCalm() && dg.open) dg.animate?.([{ translate: `0 ${d.toFixed(1)}px`, boxShadow: sh }, { translate: '0 0', boxShadow: sh }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
/* 창이 아닌 화면의 적는 칸: 자판이 뜨면 칸이 든 것만 자판 바로 위로 올라오고 나머지 화면은 안 움직임.
   덤프에 적기 = 맨 아래 줄(.dock, "추가하기"는 숨김), 이번 주 메모 = 주간 표(위 제목 줄 밑으로 들어감). 이날 메모는 위에 있어 자판에 안 가림.
   아이폰은 초점이 간 순간 칸이 자판에 가릴 자리면 화면을 통째로 밂. 그래서 끝 자리에 두고 초점을 준 다음, 화면에 그려지기 전에 제자리로 되돌려 둠.
   그 뒤 자판 높이가 잡히면(자판이 움직이기 시작할 때) 그 높이까지 자판과 같은 빠르기로 한 번에 올림. 내릴 때도 같음 */
const upBox = el => (el?.id === 'dpi' ? document.querySelector('.dock') : el?.id === 'memo' ? $('vWeek') : null);
/* 아이폰 자판이 뜨고 내려가는 움직임(녹화에서 한 장씩 잰 값): 남은 거리의 비율, 1/60초마다 */
const UP_K = Array.from({ length: 25 }, (_, i) => (1 + (22 * i) / 60) * Math.exp((-22 * i) / 60));
let upE = null /* 올라와 있는 것 */,
  upY = 0,
  upAt = 0,
  upT = 0;
const upNow = b => -new DOMMatrixReadOnly(getComputedStyle(b).transform).m42,
  upIn = () => upE && upBox(document.activeElement) === upE;
/* 칸 밑이 자판보다 10 위에 오려면 얼마나 올려야 하는지 */
function upNeed(el) {
  const H = layH(),
    vh = Math.min(H, vvH() || H);
  let c = 0;
  if (H - vh > 40) {
    kbLast = H - vh;
    c = H - vvTop() - vh;
  } else if (window.top !== window || performance.now() - upAt < 1000) c = Math.min(kbGuess(), H - 236);
  /* 자리는 화면에 붙박은 빈 칸(layP)에서부터 잼: 자판이 뜬 채 화면을 밀면 아이폰은 보이는 자리부터, 크롬은 화면 맨 위부터 셈 */
  return Math.max(0, Math.round(el.getBoundingClientRect().bottom - layP.getBoundingClientRect().top + upNow(upE) - (H - c) + 10));
}
/* 지금 자리에서 y만큼 올린 자리로. 작은 화면에서 덤프를 편 채 적으면 위 제목 줄을 덮지 않게 목록을 줄임(그 안에서 스크롤) */
function upTo(y, jump) {
  const b = upE,
    d = upNow(b) - y;
  b.style.removeProperty('--upc');
  if (y && dumpOpen && $('chips')) {
    const over = document.querySelector('.hd').getBoundingClientRect().bottom - layP.getBoundingClientRect().top - (layH() - b.offsetHeight - y);
    if (over > 0) b.style.setProperty('--upc', `${Math.max(34, $('chips').offsetHeight - over)}px`);
  }
  b.getAnimations().forEach(a => a.id === 'up' && a.cancel());
  upY = y;
  b.style.transform = y ? `translateY(${-y}px)` : '';
  if (jump || mCalm() || Math.abs(d) < 1) return;
  b.animate(
    UP_K.map(k => ({ transform: `translateY(${(-y - d * k).toFixed(2)}px)` })),
    { duration: 400, delay: -16, id: 'up' }
  );
}
/* go: 초점을 주는 함수. 끝 자리에 있는 동안 부름 */
function upOn(el, go) {
  const b = upBox(el);
  if (upE && upE !== b) upOff();
  const y0 = upNow(b);
  upE = b;
  kbBack = null; /* 방금 닫은 창이 뒤 화면을 되돌리려고 적어 둔 자리는 버림 */
  upAt = performance.now();
  b._un = true;
  b.classList.add('up');
  upTo(upNeed(el) + 60, true); /* 자판에 바짝 붙은 자리도 밂. 화면에는 안 보이는 순간이라 넉넉히 */
  go?.();
  upTo(y0, true);
  clearTimeout(upT);
  upT = setTimeout(upFit, 250); /* 자판 높이가 안 잡히는 곳(다른 앱의 틀 안)이면 어림한 높이로 */
  setTimeout(upFit, 1050); /* 그때까지 자판이 안 뜨면(붙여 쓰는 자판) 제자리로 */
}
function upOff() {
  const b = upE;
  if (!b) return;
  clearTimeout(b._unT);
  b._un = false;
  b.classList.remove('up');
  upTo(0);
  upE = null;
  const a = b.getAnimations().find(a => a.id === 'up');
  b.classList.toggle('dn', !!a); /* 내려가는 동안만 */
  a?.finished.then(
    () => b.classList.remove('dn'),
    () => {}
  );
}
/* 자판 높이가 잡히거나 바뀔 때, 화면이 밀릴 때 */
function upFit(e) {
  if (!upE) return;
  clearTimeout(upT);
  if (!upIn()) return upOff();
  if (vvTop() > 0.5 && performance.now() - upAt < 700) vvBack(upE); /* 그 뒤에 밀린 것은 손으로 민 것이라 둠 */
  const y = upNeed(document.activeElement);
  if (Math.abs(y - upY) > 0.5) upTo(y, e?.type === 'scroll');
}
/* 초점이 없어지면 자판이 내려가기 시작할 때 같이 내림. 바로 다시 적는 칸으로 오면 그대로 */
function upChk() {
  clearTimeout(upT);
  upT = setTimeout(() => upE && !upIn() && upOff(), 120);
}
document.addEventListener('focusin', e => upBox(e.target) && upBox(e.target) !== upE && matchMedia('(pointer: coarse)').matches && upOn(e.target));
document.addEventListener('focusout', e => upE && upBox(e.target) === upE && upChk());
if (window.visualViewport) {
  visualViewport.addEventListener('resize', upFit);
  visualViewport.addEventListener('scroll', upFit);
}
/* 창 안 적는 칸에 초점: 창을 자판에 안 가릴 자리로 먼저 옮긴 뒤 초점을 줌 */
function kbGo(el) {
  if (upBox(el) && matchMedia('(pointer: coarse)').matches) return upOn(el, () => el.focus({ preventScroll: true }));
  const dg = el?.closest('dialog.sheet[open]');
  if (dg && matchMedia('(pointer: coarse)').matches) {
    if (dg.classList.contains('half')) {
      mevTall(dg, true);
    } else {
      if (!dg.classList.contains('kbup')) dg._py = scrollY;
      kbSet(dg, true, el);
    }
    dg.getBoundingClientRect();
  }
  el?.focus({ preventScroll: true });
}
/* 손가락으로 칸을 톡 누르면 뒤따르는 누름을 막고 kbGo로. 이미 올라온 창에서 칸을 옮겨 다닐 때는 그대로(글자 사이 누르기가 되게) */
let kbTap = null;
document.addEventListener(
  'touchstart',
  e => {
    const el = e.target.closest?.(KB_SEL),
      dg = el?.closest('dialog.sheet[open]'),
      t = e.touches[0];
    kbTap = (dg ? !dg.matches('.kbup, .tall') : upBox(el)) && e.touches.length === 1 && !el.readOnly && el !== document.activeElement ? { el, x: t.clientX, y: t.clientY, at: performance.now() } : null;
  },
  { capture: true, passive: true }
);
document.addEventListener('touchmove', e => kbTap && Math.hypot(e.touches[0].clientX - kbTap.x, e.touches[0].clientY - kbTap.y) > 10 && (kbTap = null), { passive: true });
document.addEventListener('touchcancel', () => (kbTap = null));
document.addEventListener(
  'touchend',
  e => {
    const t = kbTap;
    kbTap = null;
    if (!t || e.touches.length || !e.cancelable || performance.now() - t.at > 500 || !t.el.isConnected) return;
    e.preventDefault();
    kbGo(t.el);
    try {
      t.el.setSelectionRange(t.el.value.length, t.el.value.length);
    } catch (_) {}
  },
  { passive: false }
);
document.addEventListener('focusin', e => {
  const dg = e.target.closest?.('dialog.sheet[open]');
  if (!dg || !e.target.matches(KB_SEL) || !matchMedia('(pointer: coarse)').matches) return;
  clearTimeout(dg._kbT);
  if (!dg.classList.contains('kbup')) dg._py = scrollY;
  /* 누른 손가락의 click이 끝난 뒤 옮김(먼저 옮기면 손가락 밑이 다른 줄이 됨) */
  dg._kbT = setTimeout(() => kbSet(dg, true), 60);
});
document.addEventListener('focusout', e => {
  const dg = e.target.closest?.('dialog.sheet');
  if (!dg?.classList.contains('kbup')) return;
  clearTimeout(dg._kbT);
  dg._kbT = setTimeout(() => {
    const ae = document.activeElement;
    if (!(ae && dg.contains(ae) && ae.matches(KB_SEL)) && dg.classList.contains('kbup')) kbSet(dg, false); /* 자판이 내려가면 제자리로 */
  }, 150);
});
document.addEventListener('close', e => e.target.classList?.contains('kbup') && kbOff(e.target), true);
/* 자판 때문에 늘어난 창 밑을 누른 것은 창 밖 누름이 아님 */
document.addEventListener(
  'click',
  e => {
    const dg = e.target;
    if (dg.matches?.('dialog.sheet.kbup') && e.clientY >= dg.getBoundingClientRect().top) e.stopPropagation();
  },
  true
);
const mevKb = () => {
  document.querySelectorAll('dialog.sheet.kbup[open]').forEach(kbFit);
  if (kbBack && performance.now() - kbBack[1] < 1000 && !document.querySelector('dialog.sheet:is(.kbup, .half)[open]') && Math.abs(scrollY - kbBack[0]) > 1) scrollTo({ top: kbBack[0], behavior: 'instant' });
};
/* 그날 창: 손잡이·제목 줄을 끌면 손가락을 따라 높이가 바뀌고, 놓은 높이에서 멈춤.
   맨 위 가까이(60px 안) 놓거나 빠르게 위로 튕기면 맨 위까지, 절반 높이보다 80px 넘게 아래로 놓거나 빠르게 아래로 튕기면 닫힘.
   놓은 높이는 다른 칸을 눌러도 그대로, 창을 닫으면 다음엔 다시 절반 */
(() => {
  let y0 = null,
    dy = 0,
    h0 = 0,
    tr = [];
  document.addEventListener(
    'touchstart',
    e => {
      const dg = $('mevSheet');
      const t = e.touches[0],
        top = dg?.open && e.touches.length === 1 && dg.contains(e.target) && !e.target.closest('button, input, label') && t.clientY < dg.getBoundingClientRect().top + 56; /* 창 윗부분(손잡이·제목 줄) */
      y0 = top && !dg.scrollTop ? t.clientY : null;
      dy = 0;
      h0 = dg?.offsetHeight || 0;
      tr = y0 == null ? [] : [[e.timeStamp, t.clientY]];
    },
    { passive: true }
  );
  document.addEventListener(
    'touchmove',
    e => {
      if (y0 == null) return;
      const dg = $('mevSheet');
      dy = e.touches[0].clientY - y0;
      tr.push([e.timeStamp, e.touches[0].clientY]);
      if (tr.length > 6) tr.shift();
      dg.style.transition = 'none';
      dg.style.height = `${Math.max(120, Math.min(layH() - 8, h0 - dy))}px`;
      e.preventDefault();
    },
    { passive: false }
  );
  document.addEventListener('touchend', e => {
    if (y0 == null) return;
    const dg = $('mevSheet');
    y0 = null;
    if (Math.abs(dy) < 4) {
      dg.style.transition = '';
      return;
    }
    const [t1, p1] = tr[0] || [e.timeStamp, 0],
      [t2, p2] = tr[tr.length - 1] || [e.timeStamp, 0],
      v = t2 > t1 ? (p2 - p1) / (t2 - t1) : 0 /* px/ms, 아래가 + */,
      full = layH() - 8,
      half = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mh')) || 300;
    let h = Math.max(120, Math.min(layH() - 8, h0 - dy));
    dg.style.transition = '';
    if (v > 0.9 || (dy > 0 && h < half - 80)) return dg.close();
    if (v < -0.9 || h > full - 60) h = layH() - 8;
    dg._uh = Math.round(h);
    dg.style.height = `${dg._uh}px`;
    if (dg.classList.contains('tall')) document.activeElement?.blur?.(); /* 적는 중에 끌면 자판을 내림 */
  });
})();
if (window.visualViewport) {
  visualViewport.addEventListener('resize', mevKb);
  visualViewport.addEventListener('scroll', mevKb);
}
function openMev(k, ke = k, ed) {
  let dg = $('mevSheet');
  if (!dg) {
    dg = document.createElement('dialog');
    dg.className = 'sheet';
    dg.id = 'mevSheet';
    document.body.appendChild(dg);
    /* 절반 창은 닫을 때 밑으로 내려간 뒤 닫힘(0.24초). 움직임 줄이기 설정이면 바로 닫힘 */
    dg.close = function (rv) {
      if (!this.open || this._closing) return;
      if (!this.classList.contains('half') || mCalm() || !this.animate) return HTMLDialogElement.prototype.close.call(this, rv);
      /* 창이 내려가는 동안 달력도 같이 열기 전 자리로(창이 다 닫힌 뒤에 따로 움직이지 않게) */
      if (document.body.classList.contains('mevhalf') && Math.abs(scrollY - (this._y0 ?? 0)) > 1) {
        this._rs = true;
        scrollTo({ top: this._y0 ?? 0, behavior: 'smooth' });
      }
      const a = (this._closing = this.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.7, 1)', fill: 'forwards' }));
      a.onfinish = () => {
        this._closing = null;
        HTMLDialogElement.prototype.close.call(this, rv);
        a.cancel();
      };
    };
    dg.addEventListener('close', () => {
      dg.style.transform = '';
      dg.style.maxHeight = '';
      dg.style.height = '';
      dg.classList.remove('tall');
      dg._uh = 0;
      dg._back = null;
      clearTimeout(dg._unT);
      dg._un = false;
      $('vMonth').style.transform = '';
      /* 절반 창 때문에 올린 달력을 열기 전 자리로 내린 뒤 밑 여백을 뺌(한 번에 빼면 화면이 튐) */
      if (dg._rs) {
        dg._rs = false; /* 내려가는 동안 이미 달력을 내리기 시작함 */
        setTimeout(() => !dg.open && document.body.classList.remove('mevhalf'), 200);
      } else if (document.body.classList.contains('mevhalf')) {
        const y = dg._y0 ?? 0;
        if (Math.abs(scrollY - y) > 1 && !mCalm()) {
          scrollTo({ top: y, behavior: 'smooth' });
          setTimeout(() => !dg.open && document.body.classList.remove('mevhalf'), 360);
        } else {
          scrollTo({ top: y });
          document.body.classList.remove('mevhalf');
        }
      }
    });
    dg.addEventListener('click', e => {
      if ((e.target === dg && Date.now() - (dg._kbAt || 0) > 500) || e.target.closest('#mevClose')) return dg.close(); /* 창이 막 위로 옮겨진 직후의 창 밖 누름은 무시 */
      if (e.target === dg) return;
      if (e.target.closest('#mevBack')) {
        delete dg.dataset.ed;
        drawMev();
        return;
      }
      if (mNoClick && e.target.closest('.mevrw, .mevr')) return; /* 순서 끌기 뒤 따라오는 누르기 */
      const x = e.target.closest('.mevx');
      dg.querySelectorAll('.mevx.armed').forEach(b => b !== x && ((b.textContent = '×'), b.classList.remove('armed')));
      if (x) {
        if (!x.classList.contains('armed')) {
          x.classList.add('armed');
          x.textContent = _t('한 번 더');
          return;
        }
        mevCut(x.dataset.del);
        save();
        renderMonth();
        drawMev();
        return;
      }
      const it = e.target.closest('.mevr[data-it]');
      if (it) {
        const x = items.find(i => i.id === it.dataset.it);
        dg.close();
        if (x) openSheet(x);
        return;
      }
      const ed = e.target.closest('.mevr[data-ed]'); /* 창 자체에도 data-ed가 있어서 목록 줄만(아니면 저장 누름이 여기 걸림) */
      if (ed) {
        dg.dataset.ed = ed.dataset.ed;
        dg.dataset.fromList = '1';
        drawMev();
        return;
      }
      const del = e.target.closest('#mevDel');
      if (del) {
        if (!del.classList.contains('armed')) {
          del.classList.add('armed');
          del.textContent = _t('한 번 더');
          return;
        }
        mevCut(dg.dataset.ed);
        save();
        renderMonth();
        mevDone(dg);
      }
    });
    dg.addEventListener('change', e => {
      const a = $('mevS'),
        b = $('mevE');
      if (e.target === a && b.value < a.value) b.value = a.value; /* 시작을 끝 뒤로 옮기면 끝도 따라감 */
      b.min = a.value;
      $('mevSL').textContent = mevMd(a.value);
      $('mevEL').textContent = mevMd(b.value);
      mevErr('');
    });
    dg.addEventListener('submit', e => {
      e.preventDefault();
      const t = $('mevIn').value.trim().slice(0, 40),
        a = $('mevS').value,
        b = $('mevE').value,
        ed = dg.dataset.ed;
      if (!t) return mevErr(_t('이름 없음')), kbGo($('mevIn'));
      if (!a || !b) return mevErr(_t('날짜 없음'));
      if (b < a) return mevErr(_t('끝나는 날이 시작 날보다 앞'));
      /* 고치기: 원래 것을 빼고 새로 넣음 (같은 자리면 그 자리에) */
      if (ed) {
        const [kind, i, key] = ed.split(':');
        if (kind === 'r' && a < b) mrng[+i] = { ...mrng[+i], s: a, e: b, t }; /* 가져온 일정 열쇠(cal)는 남김 */
        else if (kind === 'm' && a === b && key === a) mevs[key][+i] = t;
        else {
          /* 옮겨 갈 쪽이 꽉 찼으면 원래 것을 빼기 전에 멈춤 */
          if (a === b ? (mevs[a] || []).length >= MEV_MAX : mrng.length >= MRNG_MAX) return mevErr(_t('더 적을 수 없음'));
          if (kind === 'r') mrng.splice(+i, 1);
          else {
            mevs[key].splice(+i, 1);
            if (!mevs[key].length) delete mevs[key];
          }
          if (a < b) mrng.push({ s: a, e: b, t });
          else (mevs[a] = mevs[a] || []).push(t);
        }
        save();
        renderMonth();
        mevDone(dg, true);
        return;
      }
      if (a < b) {
        if (mrng.length >= MRNG_MAX) return mevErr(_t('더 적을 수 없음'));
        mrng.push({ s: a, e: b, t });
      } else {
        if ((mevs[a] || []).length >= MEV_MAX) return mevErr(_t('더 적을 수 없음'));
        (mevs[a] = mevs[a] || []).push(t);
      }
      if (dg.dataset.k !== dg.dataset.e && a < b) [dg.dataset.k, dg.dataset.e] = [a, b]; /* 기간 창은 고친 기간을 따라감 */
      save();
      drawMev();
      const nl = dg.querySelector('.mevl'); /* 방금 적은 줄이 보이게 */
      if (nl) nl.scrollTop = nl.scrollHeight;
      renderMonth();
    });
  }
  if (dg._closing) {
    /* 내려가며 닫히는 중에 다시 열면 닫기를 멈추고 그대로 */
    dg._closing.onfinish = null;
    dg._closing.cancel();
    dg._closing = null;
    dg._rs = false;
  }
  dg.dataset.k = k;
  dg.dataset.e = ke;
  delete dg.dataset.fromList;
  if (ed) dg.dataset.ed = ed;
  else delete dg.dataset.ed;
  drawMev();
  dg.classList.add('half'); /* 그날 창은 아래쪽 절반만 */
  if (!dg.open) {
    dg._y0 = scrollY;
    /* 절반 창 높이: 화면의 49%(창 윗선이 화면 위에서 51%쯤). 작은 화면은 최소 280. 고른 칸은 mevSee가 창 위로 올림 */
    document.documentElement.style.setProperty('--mh', `${Math.round(Math.max(280, layH() * 0.49))}px`);
  }
  if (!dg.open) dg.show(); /* 절반 창은 뒤 달력을 덮지 않음(다른 칸을 누를 수 있게) */
  document.body.classList.add('mevhalf');
  mevMore(dg);
  /* 목록이 있으면 자판을 바로 띄우지 않음(목록이 가려짐). 절반 창은 손가락 기기에서 자판을 바로 띄우지 않음(적는 줄을 누르면 올라옴) */
  if (!ed && !dg.querySelector('.mevl') && !matchMedia('(pointer: coarse)').matches) $('mevIn').focus({ preventScroll: true });
  mevSee(k);
  mevKb();
}
let mTapSel = null; /* 한 번 눌러 고른 칸 */
/* 그날 칸. 앞뒤 달 날짜면 그 빈칸(창이 그 주에 맞춰 자리 잡게) */
const mWkCell = k => document.querySelector(`.mpp:not(.pg2) .mc:is([data-go="${k}"], [data-x="${k}"])`);
function mevHalfClose() {
  const dg = $('mevSheet');
  if (dg?.open && dg.classList.contains('half')) dg.close();
}
/* 절반 창이 뜨면 달력 전체가 창 위에 보이게 올림(가려진 칸도 바로 누를 수 있게). 달력이 남은 자리보다 크면 고른 칸이 보이게 */
function mevSee(k) {
  requestAnimationFrame(() => {
    const dg = $('mevSheet'),
      g = document.querySelector('.mpp:not(.pg2) .mg'),
      c0 = mWkCell(k),
      c = c0?.closest('.mwk') || c0;
    if (!dg?.open || !g || !c || dg._uh) return; /* 손으로 높이를 바꿨으면 달력을 밀지 않음 */
    const top = layH() - dg.offsetHeight - 8,
      hb = document.querySelector('.hd')?.getBoundingClientRect().bottom || 0 /* 위에 붙은 제목·탭 줄 밑 */,
      gr0 = g.getBoundingClientRect(),
      wt = g.previousElementSibling?.getBoundingClientRect().top ?? gr0.top /* 요일 줄까지 보이게 */,
      gr = { top: wt - 4, bottom: gr0.bottom, height: gr0.bottom - wt + 4 },
      r = c.getBoundingClientRect();
    let d = 0;
    if (gr.height <= top - hb) d = gr.bottom > top ? gr.bottom - top : gr.top < hb ? gr.top - hb : 0;
    else if (r.bottom > top) d = r.bottom - top + 8;
    else if (r.top < hb) d = r.top - hb - 8;
    if (Math.abs(d) > 1) scrollBy({ top: d, behavior: mCalm() ? 'auto' : 'smooth' });
  });
}
/* 절반 창: 적는 줄을 누르면 고른 칸의 주를 위 제목 줄 밑까지 올리고, 창은 그 칸 바로 밑부터 화면 끝까지.
   자판은 창 아래쪽만 덮어서 고른 칸과 적는 줄이 둘 다 보이고, 적는 동안 자리 고정. 자판이 내려가면 다시 절반.
   이때 창 위 날짜 줄·손잡이는 숨겨 적는 줄이 창 맨 위(고른 칸이 날짜를 보여 줌). 둘 다 안 들어가면 적는 줄을 먼저 */
function mevTall(dg, on) {
  if (on === dg.classList.contains('tall')) return on ? mevFit(dg) : undefined;
  dg.classList.toggle('tall', on);
  clearTimeout(dg._unT);
  dg._un = on;
  if (!on) {
    dg.style.height = dg._uh ? `${dg._uh}px` : ''; /* 끌어 둔 높이가 있으면 그 높이로 */
    $('vMonth').style.transform = '';
    dg._back = [dg._ty, performance.now()]; /* 아이폰이 화면을 밀어 둔 채 자판을 내렸으면 달력을 적기 전 자리로(mevKeep에서 한 번 더 확인) */
    if (Math.abs(scrollY - dg._ty) > 1) scrollTo({ top: dg._ty, behavior: 'instant' });
    return;
  }
  dg._ty = scrollY;
  const hd = document.querySelector('.hd'),
    c0 = mWkCell(dg.dataset.k),
    c = c0?.closest('.mwk') || c0 /* 칸 글자가 칸 밖으로 넘칠 수 있어 그 주 줄 전체 */,
    r = c?.getBoundingClientRect(),
    at = hd.getBoundingClientRect().bottom + 6 /* 고른 주가 올라갈 자리: 제목 줄 밑 */;
  if (r) $('vMonth').style.transform = `translateY(${(at - r.top).toFixed(1)}px)`;
  dg._top = r ? Math.round(at + r.height + 6) : layH(); /* 보이는 화면 위에서부터 */
  mevFit(dg);
}
/* 아이폰은 자판을 띄우며 보이는 자리를 스스로 아래로 밀 때가 있음(visualViewport.offsetTop, 자판 높이까지). 그러면 창을 보이는 자리에 맞춤.
   자판이 뜨는 동안에는 화면을 스크롤하지 않음: 스크롤한 값은 조금 뒤에야 바뀌어서, 옛 값을 보고 또 스크롤하면 창과 달력이 위아래로 튐.
   그래서 고른 주도 스크롤 대신 달력을 옮겨서(transform) 올림. 스크롤과 초점이 겹치면 아이폰이 칸 자리를 잘못 알고 화면을 밂 */
const vvTop = () => (zoomed() ? 0 : Math.max(0, window.visualViewport?.offsetTop || 0));
/* 밀린 화면 되돌리기: 다 뜨고 0.25초 잠잠해진 뒤, 자판이 뜬 동안 딱 한 번. 안 되돌려지는 곳이면 스크롤만 제자리로 */
function vvBack(dg) {
  if (!dg._un) return;
  clearTimeout(dg._unT);
  dg._unT = setTimeout(() => {
    const y = scrollY,
      t = vvTop();
    if (!dg._un || t < 1) return;
    dg._un = false;
    scrollBy({ top: -t, behavior: 'instant' });
    dg._unT = setTimeout(() => vvTop() > t - 1 && scrollTo({ top: y, behavior: 'instant' }), 300);
  }, 250);
}
function mevFit(dg) {
  if (!dg?.open || !dg.classList.contains('tall')) return;
  const H = layH(),
    vh = Math.min(H, vvH() || H),
    /* 적는 줄 밑(창 위에서 64)이 화면 56% 안, 자판 위에 들게. 자판이 뜨기 전에는 어림보다 55 더 위(자판에 바짝 붙으면 아이폰이 화면을 밂) */
    max = Math.max(0, Math.min(Math.round(H * 0.56), Math.floor(vh < H - 40 ? vh - 4 : H - kbGuess() - 55)) - 64);
  if (vvTop() > 0.5) vvBack(dg);
  dg.style.height = `${H - Math.round(vvTop()) - Math.min(max, dg._top)}px`;
  if (dg.scrollTop) dg.scrollTop = 0; /* 창 안이 밀렸으면 적는 줄이 맨 위로 */
}
/* 보이는 자리가 바뀔 때마다(자판이 뜨고 내려갈 때, 아이폰이 화면을 밀 때) */
function mevKeep() {
  const dg = $('mevSheet');
  if (!dg?.open) return;
  if (dg.classList.contains('tall')) return mevFit(dg);
  if (dg._back && performance.now() - dg._back[1] < 1000 && Math.abs(scrollY - dg._back[0]) > 1) scrollTo({ top: dg._back[0], behavior: 'instant' });
}
if (window.visualViewport) {
  visualViewport.addEventListener('resize', mevKeep);
  visualViewport.addEventListener('scroll', mevKeep);
}
/* 적는 줄을 손가락으로 직접 눌렀을 때만 올림(다시 그리기·고치기로 바뀔 때 저절로 초점이 가도 높이는 그대로) */
document.addEventListener(
  'touchstart',
  e => {
    const dg = $('mevSheet');
    if (!dg?.open) return;
    dg._back = null;
    if (dg.contains(e.target) && e.target.matches?.(KB_SEL)) {
      dg._tapIn = Date.now();
    }
  },
  { capture: true, passive: true }
);
document.addEventListener('focusin', e => {
  const dg = $('mevSheet');
  if (!dg?.open || !dg.classList.contains('half') || !matchMedia('(pointer: coarse)').matches) return;
  if (!dg.contains(e.target) || !e.target.matches?.(KB_SEL) || Date.now() - (dg._tapIn || 0) > 1000) return;
  clearTimeout(dg._tT);
  /* 누른 손가락의 click이 끝난 뒤 옮김(먼저 옮기면 손가락 밑이 다른 줄이 됨) */
  dg._tT = setTimeout(() => document.activeElement === e.target && mevTall(dg, true), 60);
});
document.addEventListener('focusout', e => {
  const dg = $('mevSheet');
  if (!dg?.classList.contains('tall') || !dg.contains(e.target)) return;
  setTimeout(() => {
    const ae = document.activeElement;
    if (!(ae && dg.contains(ae) && ae.matches(KB_SEL))) mevTall(dg, false);
  }, 150);
});
/* 절반 창 밖: 달력 첫 쪽 칸이 아닌 곳을 누르면 닫힘 */
document.addEventListener(
  'click',
  e => {
    const dg = $('mevSheet');
    if (!dg?.open || !dg.classList.contains('half') || dg.contains(e.target)) return;
    if (e.target.closest?.('.mpp:not(.pg2) .mc, .mout, dialog[open]')) return;
    dg.close();
  },
  true
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !dpD.open) mevHalfClose(); /* 날짜 달력이 떠 있으면 그것만 닫힘 */
});
/* 고친 것을 저장하면(end) 바로 닫기. 지운 뒤에는 목록에서 들어왔으면 목록으로, 아니면 닫기 */
function mevDone(dg, end) {
  const back = !end && dg.dataset.fromList;
  delete dg.dataset.ed;
  delete dg.dataset.fromList;
  if (back) drawMev();
  else dg.close();
}
/* 그날 창 : 창은 처음부터 화면 위쪽에서 밑까지, 자판이 떠도 안 움직임.
   위에서부터 날짜 줄 → 적는 줄(+추가) → 시작·끝나는 날 → (고칠 때 삭제) → 그날 목록(밑에서 스크롤) */
const head0 = (ed, one, k, ke) => (ed ? _t('고치기') : one ? D_.full(pd(k)) : `${mevMd(k)} ~ ${mevMd(ke)}`);
/* 목록에 숨은 줄이 있으면 아래가 흐려짐 */
function mevMore(dg) {
  const l = dg.querySelector('.mevl');
  if (!l) return;
  const more = () => l.classList.toggle('more', l.scrollHeight - l.scrollTop - l.clientHeight > 2);
  more();
  l.onscroll = more;
}
function drawMev() {
  const dg = $('mevSheet'),
    k = dg.dataset.k,
    ke = dg.dataset.e,
    ed = dg.dataset.ed,
    one = k === ke,
    L = one ? mevs[k] || [] : [],
    R = mrng.map((r, i) => [r, i]).filter(([r]) => (one ? r.s <= k && r.e >= k : r.s === k && r.e === ke));
  /* 고치는 중이면 그 일정의 이름·날짜로 칸을 채움 */
  let v = { t: '', a: k, b: ke };
  if (ed) {
    const [kind, i, key] = ed.split(':');
    const r = kind === 'r' ? mrng[+i] : null;
    v = r ? { t: r.t, a: r.s, b: r.e } : { t: (mevs[key] || [])[+i] || '', a: key, b: key };
  }
  /* 목록 줄: 이름을 누르면 고치기, 오른쪽 ×를 두 번 누르면 지우기(창 아래 삭제와 같은 방식) */
  const row = (t, sub, edk, wr = '') =>
    `<div class="mevrw${wr}"><button type="button" class="frow mevr" data-ed="${edk}" aria-label="${esc(_t('고치기') + ' ' + t)}"><span class="mevn">${esc(t)}</span>${sub ? `<span class="v"><small>${sub}</small></span>` : ''}</button><button type="button" class="mevx" data-del="${edk}" aria-label="${esc(_t('삭제') + ' ' + t)}">×</button></div>`;
  const dfield = (id, lab, val, min) =>
    `<button type="button" class="frow mevd" data-dpf="${id}"><span class="k">${lab}</span><span class="v"><b id="${id}L">${mevMd(val)}</b><i aria-hidden="true">›</i></span><input type="hidden" id="${id}" value="${val}"${min ? ` min="${min}"` : ''} aria-label="${lab}"></button>`;
  /* 목록: 긴 일정(위, 고정) · 하루 일정(둘 이상이면 꾹 눌러 순서 바꾸기) · 하루 화면에서 "한달에 표시"한 일정(누르면 원래 수정 창) */
  const IT = one ? moIts(k) : [],
    rowI = i => `<button type="button" class="frow mevr" data-it="${esc(i.id)}"><span class="mevn">${esc(i.title + mImp(i))}</span><span class="v"><small>${hm(i.start)}</small><i aria-hidden="true">›</i></span></button>`,
    mo = L.length > 1 ? ' mo1' : '',
    any = R.length + L.length + IT.length;
  dg.classList.add('fix');
  const rows = `${R.map(([r, i]) => row(r.t, `${mevMd(r.s)} ~ ${mevMd(r.e)}`, `r:${i}`)).join('')}${L.map((t, i) => row(t, '', `m:${i}:${k}`, mo ? `${mo}" data-om="m:${i}:${k}` : '')).join('')}${IT.map(rowI).join('')}`;
  const hd = `<div class="grab"></div><div class="sh-head">${ed && dg.dataset.fromList ? `<button type="button" class="lk" id="mevBack">‹ ${_t('목록')}</button>` : ''}<h2 class="mevh" tabindex="-1" autofocus>${head0(ed, one, k, ke)}</h2><button type="button" class="lk" id="mevClose">${_t('닫기')}</button></div>`,
    inp = `<input class="fld" id="mevIn" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(v.t)}" placeholder="${_t('중요한 일 적기')}" aria-label="${_t('중요한 일 적기')}">`,
    sub = `<button type="submit" class="btn pri"><span class="m">${_t(ed ? '저장' : '추가')}</span></button>`,
    dl = `<div class="mevdl">${dfield('mevS', _t('시작'), v.a)}${dfield('mevE', _t('마침'), v.b, v.a)}</div><p class="mever" id="mevErr" role="alert" hidden></p>`;
  dg.innerHTML = `${hd}<form class="mevf2"><div class="trow">${inp}${sub}</div>${dl}${ed ? `<div class="acts"><button type="button" class="btn del" id="mevDel">${_t('삭제')}</button></div>` : ''}</form>${ed ? '' : `<div class="mevl">${any ? rows : `<p class="mev0">${_t('적은 일 없음')}</p>`}</div>`}`;
  mevMore(dg);
  /* 다시 그린 뒤 초점은 제목에(닫기 같은 버튼에 가면 아이폰에서 검은 테두리가 보임) */
  if (dg.open) dg.querySelector('.mevh').focus({ preventScroll: true });
}
const setView = v => {
  mevHalfClose();
  if (v === 'month') mPg = 0;
  view = v;
  saveView();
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
    mInkM.clear();
    mBsM.clear();
    if (view === 'month') (mMid(), mInd());
  });
$('vClock').addEventListener('click', e => {
  if (e.target.closest('[data-slp]')) {
    openSlpSheet('top');
    return;
  }
  tapItem(e);
});
$('vWeek').addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  const ds = t.dataset;
  if (t.id === 'wvb') {
    wevOpen = !wevOpen;
    setPref('daytl.wev', wevOpen ? '1' : '0');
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
