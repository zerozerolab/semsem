/* semsem — 인쇄 출력
   들어 있는 것: 영수증(rcLines·drawReceipt), 타임라인(drawFlow), 한 일 정리(drawReview), A4 배치(packA4·a4Pages·a4Fit), 영수증 창(showReceipt)
   (js/ 파일들은 index.html에서 i18n → core → views → edit → print → manage → ics → calin → main 순서로 불러옴. 같은 전역 공간을 같이 씀) */
/* 영수증: 지금 보는 화면(하루/주간/한달)을 영수증 이미지로 */
function rcLines(vv) {
  /* 줄 종류: t 글자 / kv 좌우 / sec 구역 머리 / ev 일정(시각 칸) / td 체크 / pb 막대 / hr 구분선 / g 여백 / bar 바코드 */
  const L = [],
    d = pd(sel),
    now = new Date(),
    fdt = x => `${x.getFullYear()}.${p2(x.getMonth() + 1)}.${p2(x.getDate())}`;
  const WE = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0),
    push = o => L.push(o),
    G = h => push({ k: 'g', h });
  const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const head = (title, sub) => {
    push({ k: 't', l: title, c: 1, b: 1, big: 1 });
    push({ k: 't', l: sub, c: 1, sm: 1 });
    G(10);
    push({ k: 'hr', c: '-' });
    G(2);
    push({
      k: 'meta',
      l: `No. ${String(doy).padStart(4, '0')}`,
      r: _t('발행 {0}', hm(now.getHours() * 60 + now.getMinutes()))
    });
    G(2);
    push({ k: 'hr', c: '-' });
    G(10);
  };
  let SUM = null;
  const summary = (rows, done, total) => {
    SUM = () => {
      push({ k: 'hr', c: '_' });
      G(4);
      push({ k: 'big', l: _t('완료율'), r: `${pct(done, total)}%` });
      push({ k: 'pb', p: pct(done, total), wide: 1 });
      G(6);
      rows.forEach(([l, r]) => push({ k: 'kv', l, r }));
      G(4);
      push({ k: 'hr', c: '_' });
      G(10);
    };
  };
  const v = vv || view;
  if (v === 'day' || v === 'clock') {
    const day = items.filter(i => i.date === sel),
      evs = day.filter(i => i.type === 'ev').sort((a, b) => a.start - b.start),
      tds = day.filter(i => i.type === 'td'),
      em = new Set(evs.map(e => e.id));
    const dn = tds.filter(t => t.done).length;
    head(v === 'clock' ? 'CLOCK RECEIPT' : 'DAILY RECEIPT', `${fdt(d)} ${D_.wdl(d)}`);
    summary(
      [
        [_t('일정'), _t('{0}건', evs.length)],
        [_t('할 일'), `${dn} / ${tds.length}`],
        ...(slp.mode !== 'off'
          ? (() => {
              /* 수면 = 어젯밤 잠(어제 취침 → 오늘 기상) */ const pv = addD(sel, -1),
                isS = isSleepEv;
              let B = slpOf(pv).bed,
                W = slpOf(sel).wake;
              if (B < 720) B += 1440;
              items
                .filter(i => i.date === pv && isS(i) && i.start >= 720)
                .forEach(e => {
                  B = Math.min(B, e.start);
                });
              items
                .filter(i => i.date === sel && isS(i) && i.start < 720)
                .forEach(e => {
                  W = Math.max(W, Math.min(e.end, 720));
                });
              return [[_t('수면'), `${hm(B)}–${hm(W)} · ${durTxt(W - B)}`]];
            })()
          : [])
      ],
      dn,
      tds.length
    );
    if (v === 'clock') {
      push({ k: 'clk' });
      G(10);
    }
    const rows = [
      ...evs.map(e => ({ a: e.start, e })),
      ...tds.filter(t => !t.parent || !em.has(t.parent)).map(t => ({ a: t.start, t }))
    ].sort((x, y) => x.a - y.a);
    const secs = [
      [_t('오전'), 0, 720],
      [_t('오후'), 720, 1080],
      [_t('저녁|구간'), 1080, 1440]
    ];
    secs.forEach(([sn, a, b]) => {
      const rs = rows.filter(r => r.a >= a && r.a < b);
      if (!rs.length) return;
      push({ k: 'sec', l: sn });
      G(4);
      rs.forEach(r => {
        if (r.e) {
          const ch = tds.filter(t => t.parent === r.e.id),
            cd = ch.filter(t => t.done).length;
          push({ k: 'ev', tm: hm(r.e.start), l: nm(r.e), r: ch.length ? `${cd}/${ch.length}` : '' });
          ch.forEach(t => push({ k: 'td', l: nm(t), done: t.done }));
          G(7);
        } else {
          push({ k: 'ev', tm: hm(r.t.start), l: nm(r.t), box: r.t.done, lite: 1 });
          G(7);
        }
      });
      G(2);
    });
    if (!rows.length) {
      push({ k: 't', l: _t('기록 없음'), c: 1, sm: 1 });
      G(8);
    }
  } else if (v === 'week') {
    const st = weekStart(sel),
      en = new Date(st);
    en.setDate(st.getDate() + 6);
    let A = 0,
      B = 0,
      E = 0;
    const per = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(st);
      x.setDate(st.getDate() + i);
      const k = ymd(x),
        its = items.filter(t => t.date === k),
        t = its.filter(q => q.type === 'td'),
        dn = t.filter(q => q.done).length,
        ev = its.filter(q => q.type === 'ev').sort((a, b) => a.start - b.start);
      A += dn;
      B += t.length;
      E += ev.length;
      per.push({ x, dn, n: t.length, ev });
    }
    head('WEEKLY RECEIPT', `${fdt(st)} - ${fdt(en)}`);
    summary(
      [
        [_t('일정'), _t('{0}건', E)],
        [_t('할 일'), `${A} / ${B}`]
      ],
      A,
      B
    );
    push({ k: 'sec', l: _t('요일별') });
    G(4);
    /* 요일별 보기: 막대(기본) 또는 목록 — 영수증 창에서 고름 */
    if (wkMode === 'list') {
      /* 요일마다: 요일 줄(점선 · 한 개수/전체) → 쉬는 날 → 일정 네모 칸(시간 순서로 › 이어 쓰기) → 그날 할 일 전부(칸 맞춤).
     기록 없는 날도 요일 줄은 남김 */
      per.forEach(q => {
        const k = ymd(q.x),
          t = items.filter(z => z.date === k && z.type === 'td'),
          em = new Set(q.ev.map(e => e.id));
        push({
          k: 'ev',
          tm: `${WD[q.x.getDay()]} ${q.x.getDate()}`,
          l: '',
          r: `${q.dn}/${q.n}`,
          now: k === T,
          keep: 1
        });
        if (rest[k]) push({ k: 't', l: '◎ DAY OFF', sm: 1, b: 1 });
        if (q.ev.length) {
          push({ k: 'wevj', l: q.ev.map(e => nm(e)).join(' › ') });
          G(5);
        }
        const ord = [
          ...q.ev.flatMap(e => t.filter(z => z.parent === e.id)),
          ...t.filter(z => !z.parent || !em.has(z.parent))
        ]; /* 일정에 딸린 할 일 먼저, 나머지 뒤 */
        if (ord.length) push({ k: 'wtd', its: ord.map(z => ({ l: nm(z), done: z.done })), off: 0 });
        G(8);
      });
    } else {
      per.forEach(q => {
        push({
          k: 'pb',
          lab: `${WD[q.x.getDay()]} ${q.x.getDate()}`,
          p: pct(q.dn, q.n),
          r: `${q.dn}/${q.n}`,
          b: ymd(q.x) === T,
          lw: 60
        });
        if (rest[ymd(q.x)]) push({ k: 't', l: '◎ DAY OFF', sm: 1, b: 1, ind: 60 });
        if (q.ev.length) push({ k: 't', list: q.ev.map(e => nm(e)), l: '', sm: 1, ind: 60, rw: 40 });
        G(6);
      });
    }
    const memo = memos[ymd(st)];
    if (memo) {
      G(2);
      push({ k: 'sec', l: _t('이번 주 메모') });
      G(4);
      push({ k: 't', l: `“${memo}”`, c: 1, b: 1 });
      G(8);
    }
  } else if (moAlt !== 'now') {
    moLines(d, { push, G, head, summary, pct });
  } else {
    const y = d.getFullYear(),
      m = d.getMonth(),
      nd = new Date(y, m + 1, 0).getDate(),
      pre = `${y}-${p2(m + 1)}-`,
      mi = items.filter(i => i.date.startsWith(pre)),
      tds = mi.filter(i => i.type === 'td'),
      dn = tds.filter(t => t.done).length;
    head('MONTHLY RECEIPT', D_.ym(y, m));
    summary(
      [
        [_t('일정'), _t('{0}건', mi.length - tds.length)],
        [_t('할 일'), `${dn} / ${tds.length}`]
      ],
      dn,
      tds.length
    );
    push({ k: 'sec', l: _t('주별') });
    G(4);
    for (let w = 1, i = 1; w <= nd; w += 7, i++) {
      const ks = [];
      for (let dd = w; dd < Math.min(w + 7, nd + 1); dd++) ks.push(pre + p2(dd));
      const t = tds.filter(q => ks.includes(q.date)),
        c = t.filter(q => q.done).length;
      push({ k: 'pb', lab: _t('{0}주', i), lw: 60, p: pct(c, t.length), r: `${c}/${t.length}` });
      G(5);
    }
    const cnt = {};
    tds.forEach(t => {
      cnt[t.title] = cnt[t.title] || [0, 0];
      cnt[t.title][1]++;
      if (t.done) cnt[t.title][0]++;
    });
    const rep = Object.entries(cnt)
      .filter(([, c]) => c[1] >= 3)
      .sort((a, b) => b[1][1] - a[1][1])
      .slice(0, 6);
    if (rep.length) {
      G(4);
      push({ k: 'sec', l: _t('반복 할 일') });
      G(4);
      rep.forEach(([k, c]) => {
        push({ k: 'pb', lab: k, p: pct(c[0], c[1]), r: `${c[0]}/${c[1]}`, lw: 88 });
        G(5);
      });
    }
  }
  /* 하루 영수증: 이날 메모는 목록 끝 점선 아래, 완료율 위 (2026-12-25) */
  if (v === 'day' && dmemos[sel]) {
    G(4);
    push({ k: 'hr', c: '-' });
    G(6);
    push({ k: 't', l: _t('메모') + ' ' + dmemos[sel] });
    G(10);
  }
  G(4);
  if (SUM) SUM();
  if ((v === 'day' || v === 'clock') && rest[sel]) {
    G(6);
    push({ k: 'stp' });
    G(6);
  }
  G(4);
  push({ k: 'bar', n: sel.replace(/-/g, '') });
  G(6);
  return L;
}
/* 한달 영수증 시안 비교용(미리보기): 'now' 지금 / 'a' 달력 / 'b' 날마다 한 줄 / 'c' 주별 돌아보기 */
let moAlt = 'now',
  moStar = 'tr' /* 중요 표시 자리: tr 오른쪽 위 / tc 위 가운데 / no 없음 (비교용) */,
  moLeg = 0 /* 달력 밑 범례 (비교용) */,
  moRing = 'r0'; /* 고리 모양 (비교용): r0 처음 / r1 굵은 고리만 / r2 다 해도 고리 / r3 바깥 가는 고리 / r4 점선 바탕 + 굵은 고리 */
/* 한 달 모아 보기: 날마다 할 일·일정·중요·메모·쉬는 날, 많이 한 것, 평균 수면 */
function moStats(d) {
  const y = d.getFullYear(),
    m = d.getMonth(),
    nd = new Date(y, m + 1, 0).getDate(),
    pre = `${y}-${p2(m + 1)}-`,
    mi = items.filter(i => i.date.startsWith(pre)),
    nowM = nowMin(),
    days = [];
  for (let dd = 1; dd <= nd; dd++) {
    const k = pre + p2(dd),
      its = mi.filter(i => i.date === k),
      t = its.filter(i => i.type === 'td'),
      ev = its.filter(i => i.type === 'ev' && !isSleepEv(i)).sort((a, b) => a.start - b.start);
    days.push({
      k,
      dd,
      x: new Date(y, m, dd),
      n: t.length,
      dn: t.filter(i => i.done).length,
      ev,
      star: its.filter(i => i.star).sort((a, b) => a.start - b.start),
      rest: !!rest[k],
      memo: dmemos[k] || '',
      any: its.length > 0
    });
  }
  const tds = mi.filter(i => i.type === 'td'),
    dn = tds.filter(i => i.done).length,
    evn = mi.filter(i => i.type === 'ev' && !isSleepEv(i)).length;
  /* 많이 한 것: 한달 화면 트래커와 같은 셈(할 일은 체크한 날, 일정은 지나간 날, 이름 같아야 같은 것) */
  const st = {};
  mi.forEach(i => {
    if (isSleepEv(i)) return;
    const o = (st[i.title] = st[i.title] || {}),
      q = (o[i.date] = o[i.date] || { n: 0, ok: 0 });
    q.n++;
    if (i.type === 'td' ? i.done : i.date < T || (i.date === T && i.end <= nowM)) q.ok++;
  });
  const top = Object.entries(st)
    .map(([n, o]) => [n, Object.values(o).filter(q => q.ok === q.n).length])
    .filter(x => x[1] >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  /* 평균 수면: 오늘까지 지난 밤들(어제 취침 → 그날 기상), 하루 영수증과 같은 셈 */
  let sl = null;
  if (slp.mode !== 'off') {
    const ns = days
      .filter(q => q.k <= T)
      .map(q => {
        const pv = addD(q.k, -1);
        let B = slpOf(pv).bed,
          W = slpOf(q.k).wake;
        if (B < 720) B += 1440;
        items
          .filter(i => i.date === pv && isSleepEv(i) && i.start >= 720)
          .forEach(e => (B = Math.min(B, e.start)));
        items
          .filter(i => i.date === q.k && isSleepEv(i) && i.start < 720)
          .forEach(e => (W = Math.max(W, Math.min(e.end, 720))));
        return W + 1440 - B;
      });
    if (ns.length) sl = Math.round(ns.reduce((a, b) => a + b, 0) / ns.length);
  }
  return {
    y,
    m,
    nd,
    days,
    tds: tds.length,
    dn,
    evn,
    top,
    sl,
    full: days.filter(q => q.n && q.dn === q.n).length,
    off: days.filter(q => q.rest).length
  };
}
function moLines(d, { push, G, head, summary, pct }) {
  const S = moStats(d),
    md = q => `${S.m + 1}.${q.dd}`,
    rows = [
      [_t('일정'), _t('{0}건', S.evn)],
      [_t('할 일'), `${S.dn} / ${S.tds}`],
      [_t('다 한 날'), D_.day(S.full)],
      ...(S.off ? [[_t('쉬는 날'), D_.day(S.off)]] : []),
      ...(S.sl != null ? [[_t('평균 수면'), durTxt(S.sl)]] : [])
    ];
  head('MONTHLY RECEIPT', D_.ym(S.y, S.m));
  if (moAlt[0] !== 's') summary(rows, S.dn, S.tds);
  const topL = () => {
    if (!S.top.length) return;
    push({ k: 'sec', l: _t('많이 한 것') });
    G(4);
    S.top.forEach(([n, c]) => push({ k: 'kv', l: n, r: D_.day(c) }));
    G(10);
  };
  const starL = () => {
    const st = S.days.flatMap(q => q.star.map(i => [q, i]));
    if (!st.length) return;
    push({ k: 'sec', l: _t('중요') + ' ' + impC() });
    G(4);
    st.forEach(([q, i]) => push({ k: 'ev', tm: md(q), l: i.title, lite: i.type === 'td', box: i.done }));
    G(10);
  };
  const memoL = () => {
    const ms = S.days.filter(q => q.memo);
    if (!ms.length) return;
    push({ k: 'sec', l: _t('하루 메모') });
    G(4);
    ms.forEach(q => push({ k: 'ev', tm: md(q), l: q.memo, lite: 1, nb: 1 }));
    G(10);
  };
  if (moAlt[0] === 's') {
    /* 칸마다 신호 하나, 범례 없음, 밖은 완료율 한 줄 */
    push({ k: 'cal', days: S.days, v: moAlt });
    G(10);
    push({ k: 'hr', c: '_' });
    G(4);
    push({ k: 'big', l: _t('완료율'), r: `${pct(S.dn, S.tds)}%` });
    G(4);
    push({ k: 'hr', c: '_' });
    G(10);
    return;
  }
  if (moAlt[0] === 'k') {
    /* 달력 안에서만: 칸에 정보를 담고 밖은 범례·합계만 */
    const lg = {
      k1: _t('● 다 함  고리 굵게 = 한 만큼  ◎ 쉬는 날  {0} 중요', impC()),
      k2: _t('막대 한 만큼  OFF 쉬는 날  {0} 중요', impC()),
      k3: _t('● 한 일  ○ 남은 일  ◎ 쉬는 날  {0} 중요', impC())
    }[moAlt];
    summary([[_t('할 일'), `${S.dn} / ${S.tds}`], [_t('다 한 날'), D_.day(S.full)]], S.dn, S.tds);
    push({ k: 'cal', days: S.days, v: moAlt });
    G(moLeg ? 4 : 10);
    if (moLeg) {
      push({ k: 't', l: lg, c: 1, sm: 1 });
      G(10);
    }
    return;
  }
  if (moAlt === 'a') {
    /* A 달력: 한달 화면과 같은 동그라미 달력 + 중요 + 많이 한 것 */
    push({ k: 'cal', days: S.days });
    G(4);
    push({ k: 't', l: _t('● 다 함  ○ 남음  ◎ 쉬는 날  {0} 중요', impC()), c: 1, sm: 1 });
    G(12);
    starL();
    topL();
  } else if (moAlt === 'b') {
    /* B 날마다 한 줄: 날짜 · 완료 막대 · 개수, 밑에 중요·메모 한 줄 */
    push({ k: 'sec', l: _t('날짜별') });
    G(4);
    S.days.forEach(q => {
      const lab = `${q.dd} ${WD[q.x.getDay()]}`;
      if (q.rest) push({ k: 't', l: `${lab}   ◎ DAY OFF`, sm: 1, b: q.k === T });
      else if (!q.n && !q.ev.length) push({ k: 't', l: `${lab}   ·`, sm: 1, b: q.k === T });
      else push({ k: 'pb', lab, p: pct(q.dn, q.n), r: q.n ? `${q.dn}/${q.n}` : '–', b: q.k === T, lw: 40 });
      const sub = [...q.star.map(i => impC() + ' ' + i.title), ...(q.memo ? [`“${q.memo}”`] : [])];
      if (sub.length) push({ k: 't', l: sub.join(' · '), sm: 1, ind: 40, sep: ' · ' });
      G(2);
    });
    G(10);
    topL();
  } else {
    /* C 주별 돌아보기: 월~일 한 주씩 막대, 밑에 중요 일정·주간 메모. 끝에 하루 메모 모아 보기 */
    push({ k: 'sec', l: _t('주별') });
    G(4);
    let wk = [];
    const flush = () => {
      if (!wk.length) return;
      const a = wk[0],
        z = wk[wk.length - 1],
        n = wk.reduce((s, q) => s + q.n, 0),
        c = wk.reduce((s, q) => s + q.dn, 0);
      push({
        k: 'pb',
        lab: a.dd === z.dd ? `${S.m + 1}.${a.dd}` : `${S.m + 1}.${a.dd}–${z.dd}`,
        p: pct(c, n),
        r: `${c}/${n}`,
        b: wk.some(q => q.k === T),
        lw: 62
      });
      const st = wk.flatMap(q => q.star.map(i => impC() + ' ' + i.title)),
        off = wk.filter(q => q.rest).length,
        mo = memos[ymd(weekStart(a.k))];
      if (st.length) push({ k: 't', l: st.join(' · '), sm: 1, ind: 62, sep: ' · ' });
      if (off) push({ k: 't', l: _t('쉬는 날 {0}', D_.day(off)), sm: 1, ind: 62 });
      if (mo) push({ k: 't', l: `“${mo}”`, sm: 1, b: 1, ind: 62 });
      G(6);
      wk = [];
    };
    S.days.forEach(q => {
      if (wk.length && q.x.getDay() === 1) flush();
      wk.push(q);
    });
    flush();
    G(6);
    memoL();
    topL();
  }
}
/* 영수증용 원형 시계: 화면 시계와 같은 모양을 캔버스에 직접 그림 (372단위 정사각형) */
function drawClockC(x, X0, Y0, S) {
  const C = 186,
    RO = 150,
    RI = 70,
    F = PF,
    d = pd(sel);
  const P = (r, m) => {
    const a = (m / 1440) * 2 * Math.PI - Math.PI / 2;
    return [X0 + (C + r * Math.cos(a)) * S, Y0 + (C + r * Math.sin(a)) * S];
  };
  const A = m => (m / 1440) * 2 * Math.PI - Math.PI / 2;
  x.save();
  x.lineWidth = 1;
  x.strokeStyle = '#000';
  x.fillStyle = '#000';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const cx = X0 + C * S,
    cy = Y0 + C * S;
  /* 글자의 보이는 부분 한가운데를 (px,py)에 */
  const ink = (t, px, py) => {
    x.textBaseline = 'alphabetic';
    const m = x.measureText(t);
    x.fillText(
      t,
      px + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
      py + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    );
  };
  const inkL = (ln, px, py, LH) => {
    x.textBaseline = 'alphabetic';
    const M = ln.map(l => x.measureText(l)),
      n = ln.length - 1,
      top =
        py -
        (M[0].actualBoundingBoxAscent + n * LH + M[n].actualBoundingBoxDescent) / 2 +
        M[0].actualBoundingBoxAscent;
    ln.forEach((l, i) =>
      x.fillText(l, px + (M[i].actualBoundingBoxLeft - M[i].actualBoundingBoxRight) / 2, top + i * LH)
    );
  };
  /* 넓은 칸은 화면 시계와 같은 자리(보이는 모양의 가운데) */
  const mid = (a, b, f = midOf) => {
    const [u, v] = f(a, b);
    return [X0 + (C + (+u - 180)) * S, Y0 + (C + (+v - 180)) * S];
  };
  /* 일정 칸: 겹치면 한 칸으로 묶음 */
  const all = items.filter(i => i.date === sel && i.type === 'ev'),
    { slE, slP } = slpSlots(all),
    evs = all.filter(e => !slE.includes(e)).sort((a, b) => a.start - b.start),
    gs = [];
  let g = null;
  /* 수면 칸 */
  slP.forEach(([a, b]) => {
    x.beginPath();
    x.arc(cx, cy, RO * S, A(a), A(b));
    x.arc(cx, cy, RI * S, A(b), A(a), true);
    x.closePath();
    x.fillStyle = '#fff';
    x.fill();
    x.stroke();
  });
  evs.forEach(e => {
    if (g && e.start < g.end) {
      g.list.push(e);
      g.end = Math.max(g.end, e.end);
    } else {
      g = { start: e.start, end: Math.max(e.end, e.start + 5), list: [e] };
      gs.push(g);
    }
  });
  gs.forEach(g => {
    const m = g.list.slice().sort((p, q) => q.end - q.start - (p.end - p.start))[0];
    g.name = m.title;
    g.mk = t =>
      (g.list.length > 1 ? _t('{0} 외 {1}', t, g.list.length - 1) : t) +
      (g.list.some(i => i.star) ? ' ' + impC() : '');
    g.title = g.mk(m.title);
    x.beginPath();
    x.arc(cx, cy, RO * S, A(g.start), A(g.end));
    x.arc(cx, cy, RI * S, A(g.end), A(g.start), true);
    x.closePath();
    x.fillStyle = '#fff';
    x.fill();
    x.stroke();
  });
  x.beginPath();
  x.arc(cx, cy, RO * S, 0, Math.PI * 2);
  x.stroke();
  x.beginPath();
  x.arc(cx, cy, RI * S, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = '#000';
  for (let h = 0; h < 24; h++) {
    const m = h * 60,
      big = h % 6 === 0,
      [a, b] = P(RO, m),
      [c, e] = P(RO + (big ? 8 : 4), m),
      [tx, ty] = P(RO + 22, m);
    x.beginPath();
    x.moveTo(a, b);
    x.lineTo(c, e);
    x.stroke();
    if (big || h % 3 === 0) {
      x.font = `${big ? 800 : 600} ${(big ? 17 : 14) * S}px ${F}`;
      ink(String(h), tx, ty);
    }
  }
  /* zzZ: 가장 긴 수면 칸(1시간 이상)에만. 글자 무게 가운데를 칸 가운데에 */
  const slM = slP.reduce((m, v) => (!m || v[1] - v[0] > m[1] - m[0] ? v : m), null);
  if (slM && slM[1] - slM[0] >= 60) {
    const [zx, zy] = mid(slM[0], slM[1], zzOf),
      Z = [
        [9, 'z', 0],
        [12, 'z', -2],
        [15, 'Z', -4]
      ];
    x.textBaseline = 'alphabetic';
    x.textAlign = 'left';
    const w = Z.map(([z, t]) => {
      x.font = `800 ${z * S}px ${F}`;
      return x.measureText(t).width;
    });
    let px = zx - 1.8 * S - (w[0] + w[1] + w[2] + 2 * S) / 2;
    Z.forEach(([z, t, dy], i) => {
      x.font = `800 ${z * S}px ${F}`;
      x.fillText(t, px, zy + (7.2 + dy) * S);
      px += w[i] + S;
    });
    x.textAlign = 'center';
  }
  /* 이름: 칸 안에 가로로, 안 들어가면 칸 방향으로 눕힘 */
  const band = RO - RI;
  gs.forEach(g => {
    const mm = (g.start + g.end) / 2,
      rm = (RO + RI) / 2,
      [lx, ly] = g.end - g.start >= 240 ? mid(g.start, g.end) : P(rm, mm),
      len = ((rm * (g.end - g.start)) / 1440) * 2 * Math.PI;
    const inside = (px, py) => {
      const dx = (px - cx) / S,
        dy = (py - cy) / S,
        r = Math.hypot(dx, dy);
      if (r < RI + 2.5 || r > RO - 2.5) return false;
      let m = ((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) * 1440;
      if (m < 0) m += 1440;
      const pad = (1.5 / (r * 2 * Math.PI)) * 1440;
      return m >= g.start + pad && m <= g.end - pad;
    };
    const wrap = (ttl, n) => {
      const ln = [];
      ttl.split(/ +/).forEach(w => {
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
    const put = ttl => {
      let done = false; /* 화면 시계와 같게: 단어를 쪼개기 전에 눕혀 봄. 안 들어가면 글씨를 조금씩 줄임 */
      for (const fs of [14, 12, 10.5, 9.5]) {
        if (done) break;
        x.font = `700 ${fs * S}px ${F}`;
        const lie = x.measureText(ttl).width / S <= band - 8 && fs * 1.15 <= len - 3,
          lo = LANG !== 'ja' && lie ? Math.max(2, ...ttl.split(/ +/).map(w => w.length)) : 2;
        for (let n = ttl.length; n >= lo && !done; n--) {
          const ln = wrap(ttl, n),
            w = Math.max(...ln.map(l => x.measureText(l).width)),
            hh = ln.length * fs * 1.2 * S,
            x0 = lx - w / 2,
            y0 = ly - hh / 2;
          let ok = true;
          for (let i = 0; i <= 4 && ok; i++)
            for (let j = 0; j <= 2; j++) {
              if (j === 1 && i > 0 && i < 4) continue;
              if (!inside(x0 + (w * i) / 4, y0 + (hh * j) / 2)) {
                ok = false;
                break;
              }
            }
          if (ok) {
            inkL(ln, lx, ly, fs * 1.2 * S);
            done = true;
          }
        }
        if (!done) {
          const w = x.measureText(ttl).width / S;
          if (w <= band - 8 && fs * 1.15 <= len - 3) {
            let a = (mm / 1440) * 360 - 90;
            const rot = a > 90 && a < 270 ? a - 180 : a;
            x.save();
            x.translate(lx, ly);
            x.rotate((rot * Math.PI) / 180);
            ink(ttl, 0, 0);
            x.restore();
            done = true;
          }
        }
      }
      return done;
    };
    /* 긴 이름은 들어가는 만큼만 앞부분을 적고 … */
    if (!put(g.title))
      for (let k = Math.min(24, g.name.length - 1); k >= 2; k--)
        if (put(g.mk(g.name.slice(0, k).trimEnd() + '…'))) break;
  });
  /* 가운데 날짜 */
  x.font = `800 ${26 * S}px ${F}`;
  ink(`${d.getMonth() + 1}.${d.getDate()}`, cx, cy - 6 * S);
  x.font = `600 ${15 * S}px ${F}`;
  ink(D_.wdl(d), cx, cy + 18 * S);
  x.restore();
}
function drawReceipt(W = 240, sc = 1.6, vv) {
  /* W = 논리 폭. 실제 점 수 = W*sc. 58mm 감열(384점)은 240×1.6 → 본문 글씨가 약 2.6mm로 실제 영수증 글씨 크기 */
  const L = rcLines(vv),
    P = rollPad(),
    F = PF,
    TC = 44,
    NW = W < RW58 * 0.85,
    TZ = NW ? 10 : 11,
    TB = NW ? 8 : 9,
    EZ = TZ,
    EL = NW
      ? 13.5
      : 14.5; /* EZ·EL: 일정 칸 글씨·줄 높이, TZ·TB: 주간 할 일 글씨·체크칸(좁은 A6 조각은 작게) */ /* EZ·EL: 주간 목록 일정 칸 글씨 크기·줄 높이 */
  const cv = document.createElement('canvas'),
    x = cv.getContext('2d');
  const fnt = (w, z) => `${w} ${z}px ${F}`;
  const CS = (W - P * 2) / 372,
    CW = Math.min(26, (W - P * 2) / 7); /* 한달 달력 한 칸 높이 */
  const H = {
    clk: () => Math.round(372 * CS),
    cal: o =>
      16 + Math.ceil((((o.days[0].x.getDay() + 6) % 7) + o.days.length) / 7) * (CW + (o.v === 'k2' ? 8 : o.v === 'k3' ? 9 : 0)),
    t: o => (o.big ? 24 : o.sm ? 15 : 17),
    kv: () => 17,
    big: () => 28,
    sec: () => 18,
    ev: () => 18,
    evc: () => 15,
    td: () => 16,
    tdc: () => 14.5,
    wb: o => o.lines.length * EL + 9,
    wr: () => (NW ? 14 : 16),
    wc: () => (NW ? 13 : 14.5),
    pb: o => (o.wide ? 12 : 16),
    hr: () => 10,
    g: o => o.h * 0.8,
    bar: () => 50,
    meta: () => 14,
    stp: () => 64
  };
  /* 긴 글자는 자르지 않고 다음 줄로 */
  const split = (t, max, w, z) => {
    x.font = fnt(w, z);
    const seg = [];
    let line = '';
    for (const ch of [...t]) {
      if (x.measureText(line + ch).width > max && line) {
        seg.push(line);
        line = ch;
      } else line += ch;
    }
    seg.push(line);
    /* 띄어쓰기 기준으로 다시 맞추기 */
    return seg;
  };
  const wrapW = (t, max, w, z, sp = ' ') => {
    x.font = fnt(w, z);
    const ln = [];
    t.split(sp === ' ' ? / +/ : sp).forEach(wd => {
      const cur = ln.length ? ln[ln.length - 1] : null;
      if (cur !== null && x.measureText(cur + sp + wd).width <= max) ln[ln.length - 1] = cur + sp + wd;
      else if (x.measureText(wd).width <= max) ln.push(wd);
      else (sp === ' ' ? split(wd, max, w, z) : wrapW(wd, max, w, z, ' ')).forEach(q => ln.push(q));
    });
    return ln.length ? ln : [''];
  }; /* ' · '로 이어 쓴 목록은 한 항목이 길면 띄어쓰기에서 먼저 나눔 */
  const out = [];
  L.forEach(o => {
    /* 목록은 한 줄에 들어가는 만큼만, 나머지는 '외 n' */
    if (o.list) {
      const max = W - P * 2 - (o.ind || 0) - (o.rw || 0);
      x.font = fnt(400, 11);
      const n = o.list.length;
      let l = o.list.join(' · ');
      for (let k = Math.min(n, 3); k >= 1; k--) {
        const t =
          n > k ? _t('{0} 외 {1}', o.list.slice(0, k).join(' · '), n - k) : o.list.slice(0, k).join(' · ');
        l = t;
        if (x.measureText(t).width <= max) break;
      }
      out.push({ ...o, l });
      return;
    }
    /* 주간 목록 일정 칸: 글자 단위로 줄 끝까지 채움 */
    if (o.k === 'wevj') {
      const mx = W - P * 2 - 14;
      x.font = fnt(700, EZ);
      const lines = [];
      let c = '';
      for (const ch of [...o.l]) {
        if (x.measureText(c + ch).width > mx) {
          lines.push(c);
          c = ch.trimStart();
        } else c += ch;
      }
      if (c) lines.push(c);
      out.push({ k: 'wb', lines });
      return;
    } /* 일정 칸 글씨: 좁은 폭(A6 조각)에서는 작게 */
    /* 주간 목록 할 일: 칸 폭 고정(80mm 4칸, 58mm·A4 조각 3칸)으로 모든 요일 세로줄을 맞춤.
     짧은 할 일부터 채우고 긴 할 일(칸 여러 개)은 뒤로. 앞 줄에 빈 칸이 남으면 당겨 채움. 한 줄을 넘으면 자르지 않고 다음 줄로 */
    /* 주간 목록 할 일: 짧은 것은 칸 많은 줄(80mm 4칸, 58mm·A4 조각 3칸, A6 조각 2칸)부터 채우고,
     그 칸에 안 들어가는 것만 남으면 칸 수를 줄여(3칸 → 2칸) 이어서 채움. 한 줄 넘는 할 일은 맨 뒤, 자르지 않고 다음 줄로 */
    if (o.k === 'wtd') {
      const off = o.off,
        avail = W - P * 2 - off,
        top = W >= RW80 ? 4 : NW ? 2 : 3;
      x.font = fnt(400, TZ);
      const wd = it => TB + 6 + x.measureText(it.l).width + 12,
        tiers = [];
      for (let n = top; n >= 2; n--) tiers.push(n);
      const left = [...o.its];
      tiers.forEach(nc => {
        const cw = avail / nc,
          g = left.filter(it => wd(it) <= cw);
        g.forEach(it => left.splice(left.indexOf(it), 1));
        for (let i = 0; i < g.length; i += nc) {
          const row = g.slice(i, i + nc).map((it, j) => ({ ...it, x: j * cw }));
          /* 덜 찬 마지막 줄: 남은 폭에 들어가는 긴 할 일을 당겨 채움 */
          if (row.length < nc) {
            let u = row.length * cw;
            for (let k = 0; k < left.length;) {
              const it = left[k];
              if (wd(it) <= avail - u) {
                row.push({ ...it, x: u });
                u += Math.ceil(wd(it) / cw) * cw;
                left.splice(k, 1);
              } else k++;
            }
          }
          out.push({ k: 'wr', off, row });
        }
      });
      left.forEach(it => {
        const ln = wrapW(it.l, avail - TB - 6, 400, TZ);
        out.push({ k: 'wr', off, row: [{ ...it, l: ln[0], x: 0 }] });
        ln.slice(1).forEach(l => out.push({ k: 'wc', off, l }));
      });
      return;
    }
    if (o.k === 't' && !o.c) {
      wrapW(
        o.l,
        W - P * 2 - (o.ind || 0) - (o.rw || 0),
        o.b ? 700 : 400,
        o.sm ? 11 : 12.5,
        o.sep || ' '
      ).forEach(l => out.push({ ...o, l }));
    } else if (o.k === 'ev') {
      const lite = o.lite,
        max = W - P * 2 - TC - (lite ? 15 : o.r ? 38 : 0),
        ln = wrapW(o.l, max, lite ? 400 : 700, lite ? 12.5 : 13.5);
      out.push({ ...o, l: ln[0] });
      ln.slice(1).forEach(l => out.push({ k: 'evc', l, lite }));
    } else if (o.k === 'td') {
      const ln = wrapW(o.l, W - P * 2 - TC - 15, 400, 12);
      out.push({ ...o, l: ln[0] });
      ln.slice(1).forEach(l => out.push({ k: 'tdc', l }));
    } else out.push(o);
  });
  let Hh = P;
  out.forEach(o => (Hh += H[o.k](o)));
  Hh += P;
  cv.width = Math.round(W * sc);
  cv.height = Math.ceil(Hh * sc);
  x.scale(sc, sc);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, Hh);
  x.fillStyle = '#000';
  x.strokeStyle = '#000';
  x.lineWidth = 1;
  x.textBaseline = 'alphabetic';
  /* 글자 세로 가운데: 한글 '가' 높이 기준으로 줄마다 같은 기준선 */
  const mid = {};
  const off = (w, z) => {
    const k = w + '/' + z;
    if (mid[k] == null) {
      x.font = fnt(w, z);
      const m = x.measureText('가');
      mid[k] = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    }
    return mid[k];
  };
  const txt = (t, X, Y, al, w, z) => {
    x.font = fnt(w, z);
    x.textAlign = al;
    x.fillText(t, X, Y + off(w, z));
  };
  const box = (X, Y, b, on) => {
    const bx = X,
      by = Y - b / 2;
    x.beginPath();
    x.roundRect ? x.roundRect(bx, by, b, b, 1.5) : x.rect(bx, by, b, b);
    x.stroke();
    if (on) {
      x.fill();
      x.strokeStyle = '#fff';
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(bx + b * 0.22, by + b * 0.52);
      x.lineTo(bx + b * 0.42, by + b * 0.72);
      x.lineTo(bx + b * 0.78, by + b * 0.3);
      x.stroke();
      x.strokeStyle = '#000';
      x.lineWidth = 1;
    }
  };
  const bar = (X, Y, w, h, p) => {
    x.strokeRect(X, Y, w, h);
    x.fillRect(X, Y, (w * p) / 100, h);
  };
  const hl = (x1, x2, yy) => {
    x.beginPath();
    x.moveTo(x1, yy);
    x.lineTo(x2, yy);
    x.stroke();
  };
  let y = P,
    hold = 0,
    sec = 0;
  /* sec: 구역 제목 바로 다음에서는 자르지 않음(제목만 앞 조각에 남지 않게) */ const brk = [];
  out.forEach(o => {
    const h = H[o.k](o),
      cy = y + h / 2;
    /* 요일 줄 바로 다음에서는 자르지 않음(요일만 따로 남지 않게) */ const cut =
      (['ev', 'sec', 'hr', 'big', 'bar', 'clk', 'cal', 'meta', 'wb', 'wr'].includes(o.k) ||
        (o.k === 'pb' && !o.wide) ||
        (o.k === 't' && o.c)) &&
      !(hold && ['wb', 'wr'].includes(o.k)) &&
      !sec;
    if (o.k === 'sec') sec = 1;
    else if (o.k !== 'g') sec = 0;
    if (cut) brk.push(Math.floor((y - 2) * sc));
    if (o.keep || o.k === 'wb') hold = 1;
    else if (o.k === 'wr') hold = 0; /* 요일 줄·일정 칸은 바로 밑 줄과 같이 */
    if (o.k === 't') {
      if (o.c) {
        x.letterSpacing = o.big ? '1.5px' : '0px';
        txt(o.l, W / 2, cy, 'center', o.b ? 800 : 400, o.big ? 16 : o.sm ? 11 : 12.5);
        x.letterSpacing = '0px';
      } else txt(o.l, P + (o.ind || 0), cy, 'left', o.b ? 700 : 400, o.sm ? 11 : 12.5);
    } else if (o.k === 'meta') {
      txt(o.l, P, cy, 'left', 600, 11);
      txt(o.r, W - P, cy, 'right', 600, 11);
    } else if (o.k === 'kv') {
      txt(o.l, P, cy, 'left', 400, 12.5);
      txt(o.r, W - P, cy, 'right', 700, 12.5);
    } else if (o.k === 'big') {
      txt(o.l, P, cy, 'left', 700, 14);
      txt(o.r, W - P, cy, 'right', 800, 22);
    } else if (o.k === 'sec') {
      txt(o.l, P, cy, 'left', 800, 11.5);
      x.font = fnt(800, 11.5);
      const lw = x.measureText(o.l).width;
      hl(P + lw + 6, W - P, cy);
    } else if (o.k === 'ev') {
      txt(o.tm, P, cy, 'left', o.now ? 800 : 600, 11);
      if (o.lite) {
        if (!o.nb) box(P + TC, cy, 10, o.box);
        txt(o.l, P + TC + 15, cy, 'left', 400, 12.5);
      } else {
        txt(o.l, P + TC, cy, 'left', 700, 13.5);
        if (o.r) {
          const tw = x.measureText(o.l).width;
          txt(o.r, W - P, cy, 'right', 600, 11);
          const rw = x.measureText(o.r).width;
          for (let dx = P + TC + tw + 6; dx <= W - P - rw - 6; dx += 4)
            x.fillRect(dx - 0.7, cy - 0.7, 1.4, 1.4);
        }
      }
    } else if (o.k === 'evc') {
      txt(o.l, P + TC + (o.lite ? 15 : 0), cy, 'left', o.lite ? 400 : 700, o.lite ? 12.5 : 13.5);
    } else if (o.k === 'td') {
      box(P + TC, cy, 9, o.done);
      txt(o.l, P + TC + 15, cy, 'left', 400, 12);
    } else if (o.k === 'tdc') {
      txt(o.l, P + TC + 15, cy, 'left', 400, 12);
    } else if (o.k === 'wb') {
      x.save();
      x.lineWidth = 0.6;
      x.beginPath();
      const bx = P,
        bw = W - P * 2,
        by = y + 1.5,
        bh = h - 3;
      x.roundRect ? x.roundRect(bx, by, bw, bh, 4) : x.rect(bx, by, bw, bh);
      x.stroke();
      x.restore();
      const ty = by + (bh - o.lines.length * EL) / 2 + EL / 2,
        tw = bw - 14;
      o.lines.forEach((l, i) => {
        if (i === o.lines.length - 1) {
          txt(l, bx + 7, ty + i * EL, 'left', 700, EZ);
          return;
        }
        x.font = fnt(700, EZ);
        const ch = [...l],
          ws = ch.map(c => x.measureText(c).width),
          gap = (tw - ws.reduce((a, b) => a + b, 0)) / Math.max(1, ch.length - 1);
        let X = bx + 7;
        ch.forEach((c, j) => {
          txt(c, X, ty + i * EL, 'left', 700, EZ);
          X += ws[j] + gap;
        });
      });
    } /* 일정 칸: 가는 선 네모(모서리 살짝 둥글게), 글자 묶음은 칸 위아래 가운데, 줄은 양쪽 맞춤(마지막 줄은 왼쪽) */
    else if (o.k === 'wr') {
      o.row.forEach(it => {
        const X = P + o.off + it.x;
        box(X, cy, TB, it.done);
        txt(it.l, X + TB + 6, cy, 'left', 400, TZ);
      });
    } else if (o.k === 'wc') {
      txt(o.l, P + o.off + TB + 6, cy, 'left', 400, TZ);
    } else if (o.k === 'pb') {
      if (o.wide) {
        bar(P, y + 3, W - P * 2, 8, o.p);
      } else {
        const lw = o.lw || 40;
        txt(o.lab, P, cy, 'left', o.b ? 800 : 500, 11.5);
        txt(o.r, W - P, cy, 'right', 600, 11);
        bar(P + lw, cy - 4, W - P * 2 - lw - 40, 8, o.p);
      }
    } else if (o.k === 'hr') {
      x.save();
      x.setLineDash(o.c === '-' ? [3, 2.5] : []);
      /* '-' 점선, '_' 실선 한 줄, '=' 겹줄 */ hl(P, W - P, o.c === '=' ? cy - 1.5 : cy);
      if (o.c === '=') hl(P, W - P, cy + 1.5);
      x.restore();
    } else if (o.k === 'clk') drawClockC(x, P, y, CS);
    else if (o.k === 'cal') {
      /* 한달 달력(월요일 시작). v 없음·A: 검정 동그라미 = 다 함, 실선 = 남음, 이중선 = 쉬는 날, 점선 = 앞으로.
         k1 한 만큼 고리 / k2 칸 막대 / k3 날짜 밑 점. 중요 표시는 오른쪽 위, 오늘은 밑줄 */
      const v = o.v || 'a',
        cw = (W - P * 2) / 7,
        RH = CW + (v === 'k2' ? 8 : v === 'k3' ? 9 : 0),
        lead = (o.days[0].x.getDay() + 6) % 7,
        r = Math.min(9.5, cw / 2 - 3),
        circ = (X, Y, R) => {
          x.beginPath();
          x.arc(X, Y, R, 0, Math.PI * 2);
        };
      [1, 2, 3, 4, 5, 6, 0].forEach((w, i) => txt(WD[w], P + cw * i + cw / 2, y + 6, 'center', 600, 9.5));
      o.days.forEach((q, i) => {
        const j = lead + i,
          X = P + cw * (j % 7) + cw / 2,
          top = y + 16 + RH * Math.floor(j / 7),
          Y = top + CW / 2,
          fut = q.k > T,
          p = q.n ? q.dn / q.n : 0,
          cs = q.rest ? 'rest' : !q.n ? '' : q.n === q.dn ? 'all' : fut ? 'fut' : 'part';
        let white = 0;
        if (v[0] === 's') {
          /* s1 한 만큼 고리 / s2 한 만큼 아래부터 채움 / s3 다 한 날만 검정. 다른 표시 없음 */
          x.save();
          let fillH = 0;
          const R = moRing,
            arcR = R === 'r3' ? r + 0.6 : r - 1,
            arcW = R === 'r3' ? 1.4 : R === 'r0' ? 2.4 : 2.8;
          if (v === 's1' && R !== 'r0' && q.n && !fut && !(p === 1 && R !== 'r2')) {
            if (R === 'r4') {
              x.lineWidth = 0.7;
              x.setLineDash([1, 1.8]);
              circ(X, Y, arcR);
              x.stroke();
              x.setLineDash([]);
            }
            if (p > 0) {
              x.lineWidth = arcW;
              x.lineCap = R === 'r3' ? 'butt' : 'round';
              x.beginPath();
              x.arc(X, Y, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
              x.stroke();
            }
          } else if (v === 's3' || p === 1) {
            if (q.n && p === 1) {
              circ(X, Y, r);
              x.fill();
              white = 1;
            }
          } else if (q.n && !fut && v === 's1') {
            x.lineWidth = 0.6;
            circ(X, Y, r - 0.5);
            x.stroke();
            if (p > 0) {
              x.lineWidth = 2.4;
              x.beginPath();
              x.arc(X, Y, r - 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
              x.stroke();
            }
          } else if (q.n && !fut && v === 's2') {
            x.lineWidth = 0.8;
            circ(X, Y, r - 0.4);
            x.stroke();
            circ(X, Y, r);
            x.clip();
            fillH = 2 * r * p;
            x.fillRect(X - r, Y + r - fillH, 2 * r, fillH);
          }
          x.restore();
          x.fillStyle = white ? '#fff' : '#000';
          txt(String(q.dd), X, Y, 'center', q.k === T ? 800 : 700, 9.5);
          if (fillH) {
            /* 채운 부분에 걸친 글자: 흰 테두리 위에 검정 글자 */
            x.save();
            x.font = fnt(q.k === T ? 800 : 700, 9.5);
            x.textAlign = 'center';
            x.lineJoin = 'round';
            x.lineWidth = 2.6;
            x.strokeStyle = '#fff';
            x.strokeText(String(q.dd), X, Y + off(q.k === T ? 800 : 700, 9.5));
            x.restore();
            x.fillStyle = '#000';
            txt(String(q.dd), X, Y, 'center', q.k === T ? 800 : 700, 9.5);
          }
          x.fillStyle = '#000';
          if (q.star.length && moStar !== 'no') txt(impC(), X + r + 1.5, Y - r + 1, 'center', 700, 7);
          if (q.k === T) x.fillRect(X - 5, Y + r + 1.5, 10, 1.2);
          return;
        }
        x.save();
        if (v === 'k2') {
          /* 칸: 가는 네모, 날짜 위, 아래 작은 막대(한 만큼) */
          const bx = X - cw / 2 + 1.5,
            bw = cw - 3,
            by = top + 1,
            bh = RH - 2;
          x.lineWidth = q.k === T ? 1.6 : 0.5;
          if (fut) x.setLineDash([1.6, 1.6]);
          x.strokeRect(bx, by, bw, bh);
          x.setLineDash([]);
          x.restore();
          txt(String(q.dd), bx + 3, by + 7, 'left', q.k === T ? 800 : 700, 9);
          if (q.star.length && moStar !== 'no')
            moStar === 'tc' ? txt(impC(), bx + bw / 2 + 3, by + 7, 'center', 700, 7) : txt(impC(), bx + bw - 3, by + 7, 'right', 700, 7);
          if (q.rest) txt('OFF', X, by + bh - 9, 'center', 800, 8);
          else if (q.n) {
            x.lineWidth = 0.8;
            const mw = bw - 8,
              mx = bx + 4,
              my = by + bh - 12;
            x.strokeRect(mx, my, mw, 4.5);
            x.fillRect(mx, my, mw * p, 4.5);
            txt(`${q.dn}/${q.n}`, X, by + bh - 4, 'center', 600, 6.5);
          }
          return;
        }
        if (v === 'k1') {
          /* 한 만큼 고리: 다 하면 검정 동그라미, 아니면 가는 고리 위에 한 만큼 굵게 */
          if (cs === 'all') {
            circ(X, Y, r);
            x.fill();
            white = 1;
          } else if (cs === 'rest') {
            x.lineWidth = 0.8;
            circ(X, Y, r - 2);
            x.stroke();
            circ(X, Y, r + 0.5);
            x.stroke();
          } else if (q.n) {
            x.lineWidth = 0.6;
            if (fut) x.setLineDash([1.6, 1.6]);
            circ(X, Y, r - 0.5);
            x.stroke();
            x.setLineDash([]);
            if (p > 0) {
              x.lineWidth = 2.4;
              x.beginPath();
              x.arc(X, Y, r - 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
              x.stroke();
            }
          }
        } else {
          if (cs === 'all') {
            circ(X, Y, r);
            x.fill();
            white = 1;
          } else if (cs === 'part' || cs === 'fut') {
            if (cs === 'fut') x.setLineDash([1.6, 1.6]);
            x.lineWidth = cs === 'part' ? 1.3 : 0.8;
            circ(X, Y, r - 0.5);
            x.stroke();
          } else if (cs === 'rest') {
            x.lineWidth = 0.8;
            circ(X, Y, r - 2);
            x.stroke();
            circ(X, Y, r + 0.5);
            x.stroke();
          }
          if (v === 'k3' && q.n && !q.rest) {
            /* 날짜 밑 점: 한 일 검정, 남은 일 빈 점. 6개 넘으면 6개까지 */
            const k = Math.min(q.n, 6),
              d = Math.min(4.2, (cw - 6) / k),
              sx = X - ((k - 1) * d) / 2,
              sy = top + CW + 3;
            x.setLineDash([]);
            x.lineWidth = 0.7;
            for (let t = 0; t < k; t++) {
              circ(sx + t * d, sy, 1.4);
              if (t < Math.round((q.dn / q.n) * k)) x.fill();
              else x.stroke();
            }
          }
        }
        x.restore();
        x.fillStyle = white ? '#fff' : '#000';
        txt(String(q.dd), X, Y, 'center', q.k === T ? 800 : 700, 9.5);
        x.fillStyle = '#000';
        if (q.star.length && (v === 'a' || moStar !== 'no'))
          moStar === 'tc' && v !== 'a'
            ? txt(impC(), X, Y - r - 2.5, 'center', 700, 6.5)
            : txt(impC(), X + r + 1.5, Y - r + 1, 'center', 700, 7);
        if (q.k === T) x.fillRect(X - 5, v === 'k3' ? top + CW + 6.5 : Y + r + 1.5, 10, 1.2);
      });
    }
    else if (o.k === 'stp') {
      x.save();
      x.translate(W / 2, cy);
      x.lineWidth = 1.6;
      x.beginPath();
      x.arc(0, 0, 27, 0, Math.PI * 2);
      x.stroke();
      x.lineWidth = 1;
      x.beginPath();
      x.arc(0, 0, 23, 0, Math.PI * 2);
      x.stroke();
      x.font = fnt(900, 11);
      x.textAlign = 'center';
      x.fillText('DAY', 0, off(900, 11) - 6.5);
      x.fillText('OFF', 0, off(900, 11) + 6.5);
      x.restore();
    } else if (o.k === 'bar') {
      const bw = W - P * 2 - 40;
      let bx = P + 20;
      let r = sel.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      while (bx < P + 20 + bw) {
        r = (r * 1103515245 + 12345) >>> 0;
        const w = 1 + ((r >>> 28) % 3);
        if (bx + w > P + 20 + bw) break;
        x.fillRect(bx, y, w, 32);
        bx += w + 1 + ((r >>> 24) % 3);
      }
      if (o.n) {
        x.letterSpacing = '3px';
        txt(o.n, W / 2 + 1.5, y + 44, 'center', 500, 10.5);
        x.letterSpacing = '0px';
      }
    }
    y += h;
  });
  cv._brk = brk;
  /* 색은 검정·흰색만 사용. 이미지는 고해상도로 만들어 프린터 앱이 줄여도 글자가 매끈함 */
  return cv;
}
/* 하루 정리 출력 공통: 글꼴 · 캔버스 도구(글씨 쓰기, 줄바꿈, 가로선) */
function pfCtx(W, H, sc) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * sc);
  cv.height = Math.ceil(H * sc);
  const x = cv.getContext('2d');
  x.scale(sc, sc);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#000';
  x.strokeStyle = '#000';
  x.lineWidth = 1;
  x.textBaseline = 'alphabetic';
  const mid = {},
    fnt = (w, z) => `${w} ${z}px ${PF}`;
  const off = (w, z) => {
    const k = w + '/' + z;
    if (mid[k] == null) {
      x.font = fnt(w, z);
      const m = x.measureText('가');
      mid[k] = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    }
    return mid[k];
  };
  const txt = (t, X, Y, al, w, z) => {
    x.font = fnt(w, z);
    x.textAlign = al;
    x.fillText(t, X, Y + off(w, z));
    return x.measureText(t).width;
  };
  const wrap = (t, max, w, z) => {
    x.font = fnt(w, z);
    const ln = [];
    let cur = '';
    /* 영어는 단어 단위로 줄바꿈(한국어·일본어는 글자 단위) */
    if (LANG === 'en') {
      for (const wd of t.split(/ +/)) {
        const c = cur ? cur + ' ' + wd : wd;
        if (cur && x.measureText(c).width > max) {
          ln.push(cur);
          cur = wd;
        } else cur = c;
        while (x.measureText(cur).width > max && cur.length > 1) {
          let k = cur.length;
          while (k > 1 && x.measureText(cur.slice(0, k)).width > max) k--;
          ln.push(cur.slice(0, k));
          cur = cur.slice(k);
        }
      }
      if (cur) ln.push(cur);
      return ln;
    }
    for (const ch of [...t]) {
      if (cur && x.measureText(cur + ch).width > max) {
        ln.push(cur.trimEnd());
        cur = ch.trimStart();
      } else cur += ch;
    }
    if (cur) ln.push(cur);
    return ln;
  };
  const hl = (a, b, yy, dash) => {
    x.save();
    if (dash) x.setLineDash(dash);
    x.beginPath();
    x.moveTo(a, yy);
    x.lineTo(b, yy);
    x.stroke();
    x.restore();
  };
  return { cv, x, txt, wrap, hl, fnt };
}
/* 하루 정리 출력 두 가지 (영수증과 같은 폭 5.8cm)
   타임라인: 세로선에 일정을 점으로, 그 밑에 딸린 할 일을 작게 이어 적음
   한 일 정리: 일정은 두 칸 목록으로, 할 일은 한 일 / 못 한 일 두 단으로 */
function dayData() {
  const evs = items
    .filter(i => i.date === sel && i.type === 'ev' && !(slp.mode !== 'off' && isSleepEv(i)))
    .sort((a, b) => a.start - b.start);
  const tds = items.filter(i => i.date === sel && i.type === 'td').sort((a, b) => a.start - b.start),
    ids = new Set(evs.map(e => e.id));
  return { evs, tds, loose: tds.filter(t => !t.parent || !ids.has(t.parent)) };
}
const nmS = i => i.title + (i.star ? ' ★' : '');
function pfHead(o, W, P) {
  const { x, txt, hl } = o,
    d = pd(sel);
  let y = P;
  const dw = txt(`${d.getMonth() + 1}.${d.getDate()}`, P, y + 10, 'left', 800, 22);
  txt(D_.wdl(d), P + dw + 7, y + 12, 'left', 600, 11);
  if (rest[sel]) {
    x.save();
    x.translate(W - P - 14, y + 10);
    x.lineWidth = 1.2;
    x.beginPath();
    x.arc(0, 0, 13, 0, Math.PI * 2);
    x.stroke();
    x.lineWidth = 0.8;
    x.beginPath();
    x.arc(0, 0, 11, 0, Math.PI * 2);
    x.stroke();
    txt('DAY', 0, -3.8, 'center', 900, 6);
    txt('OFF', 0, 3.8, 'center', 900, 6);
    x.restore();
  }
  y += 27;
  hl(P, W - P, y);
  return y;
}
function pfFoot(o, W, P, y) {
  const { txt, hl } = o;
  y += 8;
  hl(P, W - P, y, [3, 3]);
  y += 13;
  txt(_t('오늘 한 줄'), P, y, 'left', 700, 10.5);
  for (let i = 0; i < 2; i++) {
    y += 22;
    hl(P, W - P, y);
  }
}
const FOOT = 8 + 13 + 44 + 4;
/* 타임라인 */
function drawFlow(W, sc) {
  const { evs, tds, loose } = dayData(),
    P = rollPad(),
    LX = P + 5,
    TX = P + 16,
    NX = P + 50,
    FZ = 10.5,
    SZ = 9.5,
    LH = 13.5,
    SL = 12;
  const m = pfCtx(10, 10, 1);
  /* 할 일 줄: 이름을 ' · '로 이어 쓰되 폭 넘으면 다음 줄, 한 건 취소선 */
  const subLines = (list, X) => {
    const lines = [];
    let cur = [],
      w = 0;
    const max = W - P - X;
    m.x.font = m.fnt(400, SZ);
    const sp = m.x.measureText(' · ').width;
    list.forEach(t => {
      const s = nmS(t),
        tw = m.x.measureText(s).width;
      if (cur.length && w + sp + tw > max) {
        lines.push(cur);
        cur = [];
        w = 0;
      }
      if (tw > max) {
        m.wrap(s, max, 400, SZ).forEach(l => lines.push([{ t, s: l }]));
        return;
      }
      cur.push({ t, s });
      w += (cur.length > 1 ? sp : 0) + tw;
    });
    if (cur.length) lines.push(cur);
    return lines;
  };
  const nodes = evs.map(e => {
    const ln = m.wrap(nmS(e), W - P - NX, 600, FZ),
      sub = subLines(
        tds.filter(t => t.parent === e.id),
        NX
      );
    return { e, ln, sub, h: ln.length * LH + sub.length * SL + 7 };
  });
  const ls = loose.length ? subLines(loose, NX) : [];
  const H =
    P +
    30 +
    (nodes.length ? nodes.reduce((s, n) => s + n.h, 0) : 18) +
    (ls.length ? LH + ls.length * SL + 7 : 0) +
    FOOT +
    P;
  const o = pfCtx(W, H, sc),
    { x, txt } = o;
  let y = pfHead(o, W, P) + 8;
  const drawSub = (lines, yy) => {
    lines.forEach((ln, i) => {
      let px = NX;
      const cy = yy + i * SL + SL / 2;
      ln.forEach((c, j) => {
        if (j) {
          px += txt(' · ', px, cy, 'left', 400, SZ);
        }
        const w = txt(c.s, px, cy, 'left', 400, SZ);
        if (c.t.done) x.fillRect(px, cy - 0.4, w, 0.8);
        px += w;
      });
    });
  };
  const y0 = y;
  let lastY = y;
  const brk = [];
  if (!nodes.length) {
    txt(_t('적은 일정이 없어요'), TX, y + 8, 'left', 500, 11);
    y += 18;
  }
  nodes.forEach(n => {
    brk.push(Math.floor((y - 2) * sc));
    const cy = y + LH / 2;
    x.beginPath();
    x.arc(LX, cy, 3, 0, Math.PI * 2);
    x.fill();
    lastY = cy;
    txt(hm(n.e.start), TX, cy, 'left', 500, 9.5);
    n.ln.forEach((l, i) => txt(l, NX, cy + i * LH, 'left', 600, FZ));
    drawSub(n.sub, y + n.ln.length * LH);
    y += n.h;
  });
  if (nodes.length > 1) x.fillRect(LX - 0.6, y0 + LH / 2, 1.2, lastY - (y0 + LH / 2));
  if (ls.length) {
    brk.push(Math.floor((y - 2) * sc));
    const cy = y + LH / 2;
    x.beginPath();
    x.arc(LX, cy, 3.4, 0, Math.PI * 2);
    x.stroke();
    txt(_t('할 일'), TX, cy, 'left', 600, 9.5);
    drawSub(ls, y + 3);
    y += Math.max(LH, ls.length * SL + 3) + 4;
  }
  brk.push(Math.floor(y * sc));
  pfFoot(o, W, P, y);
  o.cv._brk = brk;
  return o.cv;
}
/* 한 일 정리 */
function drawReview(W, sc) {
  const { evs, tds } = dayData(),
    P = rollPad(),
    G = 10,
    CW = (W - P * 2 - G) / 2,
    FZ = 10.5,
    LH = 13.5,
    TL = 13;
  const m = pfCtx(10, 10, 1);
  /* 일정: 두 칸, 시각 + 이름 */
  /* 일정: 시간 순서대로 왼쪽 단을 위에서 아래로, 이어서 오른쪽 단. 각 단은 점과 세로선으로 흐름을 보여줌 */
  /* 좁은 감열지(58mm)에서는 일정을 한 단으로 */
  const one = W < 280,
    SW = one ? W - P * 2 : CW,
    ev = evs.map(e => ({ e, ln: m.wrap(nmS(e), SW - 42, 600, FZ) })),
    half = one ? ev.length : Math.ceil(ev.length / 2),
    cols = [ev.slice(0, half), ev.slice(half)];
  const cH = c => c.reduce((s, q) => s + q.ln.length * LH + 3, 0);
  const done = tds.filter(t => t.done),
    todo = tds.filter(t => !t.done);
  const col = list => list.map(t => ({ t, ln: m.wrap(nmS(t), CW - 14, 400, FZ) }));
  const L = col(done),
    R = col(todo);
  const colH = c => c.reduce((s, q) => s + q.ln.length * TL + 2, 0);
  const evH = ev.length ? Math.max(cH(cols[0]), cH(cols[1])) : LH,
    tdH = Math.max(colH(L), colH(R), TL);
  const H = P + 30 + 8 + 14 + evH + 10 + 14 + tdH + FOOT + P;
  const o = pfCtx(W, H, sc),
    { x, txt, hl } = o;
  let y = pfHead(o, W, P) + 8;
  txt(_t('일정 {0}', evs.length), P, y + 5, 'left', 800, 10);
  y += 14;
  if (!ev.length) {
    txt(_t('적은 일정이 없어요'), P, y + 7, 'left', 500, 11);
    y += LH;
  } else {
    cols.forEach((c, j) => {
      const X = P + j * (CW + G),
        DX = X + 3.5;
      let yy = y,
        first = null,
        last = null;
      c.forEach(q => {
        const cy = yy + LH / 2;
        x.beginPath();
        x.arc(DX, cy, 2.6, 0, Math.PI * 2);
        x.fill();
        if (first == null) first = cy;
        last = cy;
        txt(hm(q.e.start), X + 11, cy, 'left', 500, 9);
        q.ln.forEach((l, i) => txt(l, X + 42, cy + i * LH, 'left', 600, FZ));
        yy += q.ln.length * LH + 3;
      });
      if (c.length > 1) x.fillRect(DX - 0.5, first, 1, last - first);
      /* 왼쪽 단 끝에서 오른쪽 단으로 이어진다는 표시 */
      if (j === 0 && cols[1].length) {
        x.save();
        x.setLineDash([2, 2]);
        x.beginPath();
        x.moveTo(DX, last);
        x.lineTo(DX, last + 7);
        x.stroke();
        x.restore();
      }
    });
    y += evH;
  }
  const brk = [];
  y += 4;
  brk.push(Math.floor(y * sc));
  hl(P, W - P, y);
  y += 6;
  const box = (X, Y, on) => {
    const b = 8.5;
    x.strokeRect(X + 0.5, Y - b / 2, b, b);
    if (on) {
      x.fillRect(X + 0.5, Y - b / 2, b, b);
      x.save();
      x.strokeStyle = '#fff';
      x.lineWidth = 1.3;
      x.beginPath();
      x.moveTo(X + 2.4, Y);
      x.lineTo(X + 4.2, Y + 1.9);
      x.lineTo(X + 7.6, Y - 2.2);
      x.stroke();
      x.restore();
    }
  };
  txt(_t('한 일 {0}', done.length), P, y + 5, 'left', 800, 10);
  txt(_t('못 한 일 {0}', todo.length), P + CW + G, y + 5, 'left', 800, 10);
  y += 14;
  x.fillRect(P + CW + G / 2 - 0.4, y - 14, 0.8, tdH + 14);
  [
    [L, P, true],
    [R, P + CW + G, false]
  ].forEach(([c, X, on]) => {
    let yy = y;
    if (!c.length) txt('-', X, yy + TL / 2, 'left', 500, FZ);
    c.forEach(q => {
      box(X, yy + TL / 2, on);
      q.ln.forEach((l, i) => txt(l, X + 14, yy + TL / 2 + i * TL, 'left', 400, FZ));
      yy += q.ln.length * TL + 2;
    });
  });
  y += tdH;
  brk.push(Math.floor(y * sc));
  pfFoot(o, W, P, y);
  o.cv._brk = brk;
  return o.cv;
}
/* 출력 규격: 53mm · 58mm(384점) · 80mm(576점) 감열 / A4는 300dpi에 58mm 폭으로 잘라 여러 단 배치 */
/* 감열 용지별 실제 찍히는 폭(mm). 58·80은 일반 감열 프린터 기준(48mm·72mm).
   53은 샌디마로 등 53mm 라벨 프린터. 실물 측정 전 임시로 53mm 전체 폭(300dpi 기기 기준) */
const ROLL = { 53: 53, 58: 48, 80: 72 };
const rollMM = () => ROLL[paper] || 48;
/* 그림 안쪽 양옆 여백(논리 px). 53mm 라벨 프린터는 앱이 여백을 따로 두므로 거의 없앰(약 0.8mm). 나머지는 12 */
const rollPad = () => (paper === '53' ? 4 : 12);
const DEF_PAPER = LANG === 'en' ? 'letter' : 'a4';
let paper = DEF_PAPER;
try {
  paper = localStorage.getItem('daytl.rcz2') || DEF_PAPER;
} catch (_) {}
const isSheet = () => paper === 'a4' || paper === 'letter'; /* 낱장 용지(A4·US Letter): 오려 붙이는 방식 */
let wkMode = 'bar';
try {
  wkMode = localStorage.getItem('daytl.rwk') === 'list' ? 'list' : 'bar';
} catch (_) {}
let printForm = 'rc';
try {
  printForm = ['flow', 'review'].includes(localStorage.getItem('daytl.rcf'))
    ? localStorage.getItem('daytl.rcf')
    : 'rc';
} catch (_) {}
/* 다이어리 크기: 띠 한 줄의 최대 길이(mm). 페이지 세로(A5 210·B6 182·A6 148)에서 위아래 여백·제본·모서리를 빼고 약 3cm 짧게 */
/* w: 띠 폭(mm). 페이지 가로(A5 148·B6 128·A6 105)에 비례. 글씨 크기는 그대로, 폭만 좁아져 줄바꿈이 늘어남 */
const DIARY = {
  a5: { h: 180, w: 58, n: 'A5' },
  b6: { h: 155, w: 52, n: 'B6' },
  a6: { h: 120, w: 46, n: 'A6' }
};
let diary = 'a5';
try {
  diary = DIARY[localStorage.getItem('daytl.rdi')] ? localStorage.getItem('daytl.rdi') : 'a5';
} catch (_) {}
/* 인쇄 글씨 크기: 실제 종이 폭은 그대로 두고 논리 폭을 넓혀 그려서 글씨·간격을 PRINT_SCALE 배로 */
const PRINT_SCALE = 0.96; /* 인쇄 글씨 배율(1 = 원래 크기). 나중에 크기 조절 기능 붙일 자리 */
const RW58 = Math.round(240 / PRINT_SCALE),
  RW80 = Math.round(360 / PRINT_SCALE);
/* A4에 조각들을 놓기: 칸(세로줄)마다 위에서 아래로 쌓고, 칸이 차면 오른쪽 칸, 장이 차면 다음 장.
   날마다 길이가 달라도 짧은 조각은 같은 칸 아래 빈 곳에 들어감. 가로·세로 둘 다 놓아 보고 장 수가 적은 쪽(같으면 세로: 보통 프린터 기본 방향)
   조각 = {src, off, h(원본 px), w(출력 px), ho(출력 px)} */
let a4Orient = 'landscape';
function packA4(pieces, M, G) {
  const plan = (PW, PH) => {
    const pgs = [];
    let cur = null,
      cx = 0,
      cy = 0,
      colW = 0;
    pieces.forEach(p => {
      if (cur && cy + p.ho <= PH - M && cx + Math.max(colW, p.w) <= PW - M) {
      } else if (cur && cx + colW + G + p.w <= PW - M) {
        cx += colW + G;
        cy = M;
        colW = 0;
      } else {
        cur = [];
        pgs.push(cur);
        cx = M;
        cy = M;
        colW = 0;
      }
      cur.push({ p, x: cx, y: cy });
      cy += p.ho + G;
      colW = Math.max(colW, p.w);
    });
    return pgs;
  };
  const [SW, SH] = paper === 'letter' ? [2550, 3300] : [2480, 3508];
  const L = plan(SH, SW),
    P = plan(SW, SH),
    port = P.length <= L.length,
    use = port ? P : L,
    PW = port ? SW : SH,
    PH = port ? SH : SW;
  const out = use.map(items => {
    const pg = document.createElement('canvas');
    pg.width = PW;
    pg.height = PH;
    const x = pg.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, PW, PH);
    const maxX = Math.max(...items.map(i => i.x + i.p.w)),
      dx = Math.round((PW - M - maxX) / 2);
    items.forEach(({ p, x: X, y: Y }) => {
      x.drawImage(p.src, 0, p.off, p.src.width, p.h, X + dx, Y, p.w, p.ho);
      x.save();
      x.strokeStyle = '#000';
      x.lineWidth = 2;
      x.setLineDash([14, 10]);
      x.strokeRect(X + dx - 6, Y - 6, p.w + 12, p.ho + 12);
      x.restore();
    });
    return pg;
  });
  out._o = port ? 'portrait' : 'landscape';
  return out;
}
/* 며칠치: 고른 날에서 거꾸로 n일(예: 29일·이틀 → 28, 29일). 그리는 동안만 sel을 바꿨다 되돌림 */
/* 며칠 고르기는 잠시 숨김: 늘 하루치. 되살리려면 저장값 읽기와 rdnW 표시를 되돌림 */
let printDays = 1;
const forDays = (n, fn) => {
  const keep = sel,
    out = [];
  try {
    for (let i = n - 1; i >= 0; i--) {
      sel = addD(keep, -i);
      out.push(fn());
    }
  } finally {
    sel = keep;
  }
  return out;
};
/* 영수증 띠: 다이어리 높이에 맞춰 줄 사이에서 자름 */
function a4Pages(srcs) {
  const DPI = 300 / 25.4,
    colW = Math.round(DIARY[diary].w * DPI),
    M = Math.round(10 * DPI),
    G = Math.round(6 * DPI),
    CH = Math.round(DIARY[diary].h * DPI),
    pieces = [];
  srcs.forEach(src => {
    const bk = src._brk || [];
    let off = 0;
    while (off < src.height) {
      let end = Math.min(src.height, off + CH);
      if (end < src.height) {
        const c = bk.filter(b => b > off + CH * 0.3 && b <= end).pop();
        if (c) end = c;
      }
      pieces.push({ src, off, h: end - off, w: colW, ho: end - off });
      off = end;
    }
  });
  const pages = packA4(pieces, M, G);
  pages._n = pieces.length;
  return pages;
}
/* 타임라인·한 일 정리: 다이어리보다 길면 80%까지 줄이고, 더 길면 일정 경계에서 자름 */
function a4Fit(cs, mmW) {
  const DPI = 300 / 25.4,
    M = Math.round(12 * DPI),
    G = Math.round(8 * DPI),
    TH = Math.round(DIARY[diary].h * DPI),
    w0 = Math.round(mmW * DPI),
    pieces = [];
  let split = 0,
    minS = 1;
  cs.forEach(c => {
    const k = w0 / c.width,
      full = c.height * k;
    if (full <= TH) pieces.push({ src: c, off: 0, h: c.height, w: w0, ho: Math.round(full) });
    else if (TH / full >= 0.8) {
      const s = TH / full;
      minS = Math.min(minS, s);
      pieces.push({ src: c, off: 0, h: c.height, w: Math.round(w0 * s), ho: Math.round(full * s) });
    } else {
      split++;
      const bk = (c._brk || []).filter(b => b > 0 && b < c.height),
        lim = TH / k;
      let off = 0;
      while (off < c.height) {
        let end = Math.min(c.height, off + lim);
        if (end < c.height) {
          const cut = bk.filter(b => b > off + lim * 0.3 && b <= end).pop();
          if (cut) end = cut;
        }
        pieces.push({ src: c, off, h: end - off, w: w0, ho: Math.round((end - off) * k) });
        off = end;
      }
    }
  });
  const pages = packA4(pieces, M, G);
  pages._split = split;
  pages._s = minS;
  return pages;
}
/* A4 방향 안내: 인쇄 창이 방향 설정을 무시하는 폰도 있어서 눈에 띄게 */
const oriNote = () => {
  const o = $('rzOri');
  o.title = _t('인쇄 창에서 이 방향을 고르세요');
  o.hidden = !isSheet();
  if (isSheet()) o.textContent = _t(a4Orient === 'portrait' ? '세로로 인쇄' : '가로로 인쇄');
};
function showReceipt() {
  const dayish = view === 'day' || view === 'clock',
    fm = dayish ? printForm : 'rc',
    n = dayish ? printDays : 1,
    a4 = isSheet();
  $('rfmW').hidden = !dayish;
  $('rwkW').hidden = view !== 'week';
  $('rdnW').hidden = true;
  $('rdiW').hidden = !a4;
  const pr = (id, k, v) =>
    document
      .querySelectorAll(`#${id} button`)
      .forEach(b => b.setAttribute('aria-pressed', b.dataset[k] === String(v)));
  pr('rfm', 'f', fm);
  pr('rwk', 'w', wkMode);
  pr('rdn', 'n', n);
  pr('rsz', 'z', paper);
  pr('rdi', 'd', diary);
  $('rcT').textContent = _t(fm === 'flow' ? '타임라인' : fm === 'review' ? '한 일 정리' : '영수증');
  const days = n > 1 ? _t('{0}일 · ', n) : '';
  let cvs;
  if (fm !== 'rc') {
    /* 실제 인쇄 폭: A4는 영수증과 같은 5.8cm(300dpi), 감열은 찍히는 폭 1mm당 24px(58→1152px, 53→1272px, 80→1728px). 글씨는 PRINT_SCALE 배 */
    const dw = DIARY[diary].w,
      PW = Math.round((a4 ? (240 * dw) / 58 : (240 * rollMM()) / 48) / PRINT_SCALE),
      OUT = a4 ? Math.round((dw * 300) / 25.4) : rollMM() * 24;
    const cs = forDays(n, () => (fm === 'flow' ? drawFlow : drawReview)(PW, OUT / PW));
    if (a4) {
      cvs = a4Fit(cs, dw);
      a4Orient = cvs._o;
      const fit = cvs._split
        ? _t('긴 날은 나눔')
        : cvs._s < 0.995
          ? _t('{0}%까지 줄임', Math.floor(cvs._s * 100))
          : _t('그대로');
      $('rzHint').textContent = days + _t('{0}장 · {1} · 점선대로 오리기', cvs.length, fit);
    } else {
      cvs = cs;
      $('rzHint').textContent = days + _t('{0}mm 용지 폭에 맞춤', paper);
    }
  } else {
    const dw = DIARY[diary].w,
      W = a4 ? Math.round((RW58 * dw) / 58) : Math.round((240 * rollMM()) / 48 / PRINT_SCALE),
      sc = a4 ? Math.round((dw * 300) / 25.4) / W : (rollMM() * 24) / W;
    const cs = forDays(n, () => drawReceipt(W, sc));
    if (a4) {
      cvs = a4Pages(cs);
      a4Orient = cvs._o;
      $('rzHint').textContent =
        days + _t('{0}장 · {1}cm씩 나눔 · 점선대로 오리기', cvs.length, DIARY[diary].h / 10);
    } else {
      cvs = cs;
      $('rzHint').textContent = days + _t('{0}mm 용지 폭에 맞춤', paper);
    }
  }
  $('rcw').classList.toggle('a4', a4);
  $('rcw').innerHTML = cvs
    .map(
      (c, i) =>
        `<img src="${c.toDataURL('image/png')}" alt="${_t('{0} 이미지 {1}', $('rcT').textContent, i + 1)}">`
    )
    .join('');
  oriNote();
}
$('rdn').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  printDays = +b.dataset.n;
  try {
    localStorage.setItem('daytl.rdn', printDays);
  } catch (_) {}
  showReceipt();
});
$('rwk').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  wkMode = b.dataset.w;
  try {
    localStorage.setItem('daytl.rwk', wkMode);
  } catch (_) {}
  showReceipt();
});
$('rfm').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  printForm = b.dataset.f;
  try {
    localStorage.setItem('daytl.rcf', printForm);
  } catch (_) {}
  showReceipt();
});
$('rdi').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  diary = b.dataset.d;
  try {
    localStorage.setItem('daytl.rdi', diary);
  } catch (_) {}
  showReceipt();
});
$('rsz').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  paper = b.dataset.z;
  try {
    localStorage.setItem('daytl.rcz2', paper);
  } catch (_) {}
  showReceipt();
});
/* 영수증은 캔버스라 글꼴이 다 받아진 뒤에 그림 */
const fontReady = () => {
  try {
    return Promise.all(
      ['400', '700', '800', '900'].map(w => document.fonts.load(`${w} 16px "Pretendard Variable"`, '가A1'))
    ).catch(() => {});
  } catch (_) {
    return Promise.resolve();
  }
};
document.addEventListener('click', e => {
  if (e.target.closest('.rcb')) {
    $('rcSheet').showModal();
    fontReady().then(showReceipt);
  }
});
$('rcClose').onclick = () => $('rcSheet').close();
