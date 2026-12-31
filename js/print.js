/* semsem — 인쇄 출력
   들어 있는 것: 영수증 전부(내용 rcLines · 그리기 drawReceipt), 눕힌 한 해 그림(yearH), A4 배치(packA4·a4Pages·a4Days), 영수증 창(showReceipt)
   파일 지도·저장 모양·시험하는 법은 DEVELOP.md */
/* 영수증: 지금 보는 화면(하루/주간/한달)을 영수증 이미지로 */
/* 공통 틀: 어느 영수증이든 머리(날짜 한 줄 · 실선) → 본문 → 메모(점선 아래) → 합계(완료율 숫자, 이름 없음) → 끝 여백.
   막대와 개수 줄은 하루·시계·주간에만, 타임라인·한 일 정리는 완료율 숫자 한 줄만. 한달 기록은 완료율 대신 도장 화면과 같은 큰 숫자와 목록.
   실선은 머리·본문·합계 사이와 구역 이름(오전·오후·저녁) 옆, 본문 안을 나누는 선은 점선. 한 것은 어디서나 네모 체크. 이름은 자르지 않고 줄을 바꿈(한달 기록의 목록만 화면처럼 한 줄에 …) */
function rcLines(vv, fm = 'rc') {
  /* 줄 종류: t 글자 / sec 구역 머리 / ev 일정(시각 칸) / td 체크 / fl 타임라인 점 / pb 막대 / nl 이름 이어 쓰기 / dl 요일과 이름
     mm 메모 / cnt 개수 한 줄 / hr 구분선 / g 여백. fm: 하루의 모양(rc 영수증 · flow 타임라인 · review 한 일 정리) */
  const L = [],
    d = pd(sel);
  const md = k => `${+k.slice(5, 7)}.${+k.slice(8)}`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0),
    push = o => L.push(o),
    G = h => push({ k: 'g', h });
  /* 머리: 가운데 날짜 한 줄과 실선 */
  const head = (when, sp) => {
    push({ k: 't', l: when, c: 1, b: 1, big: 1, sp });
    push({ k: 'hr', c: '_' });
    G(6);
  };
  let SUM = null;
  /* 합계: rows = [이름, 값]들을 막대 밑 한 줄에. rows가 없으면 완료율 숫자 한 줄만 */
  const summary = (rows, done, total) => {
    SUM = () => {
      push({ k: 'big', r: `${pct(done, total)}%` });
      if (!rows) return;
      push({ k: 'pb', p: pct(done, total), wide: 1 });
      G(4);
      push({ k: 'cnt', its: rows });
    };
  };
  const memoL = t => {
    push({ k: 'hr', c: '-' });
    push({ k: 'mm', l: _t('메모'), t });
  };
  const v = vv || (rcFc ? 'fc' : rcYear ? 'year' : view);
  if (v === 'fc') return [{ k: 'fc', ls: _t(fcPick()).split('\n'), hi: FC_HI }]; /* 새해 첫날 포춘쿠키(fortune.js): 고리 선과 문구, 새해 인사뿐 */
  if (v === 'year') {
    /* 한 해(쿼터 캘린더) 목록: 시작한 날 순서로 날짜·이름·~마감, 반복은 다음 날짜들, 메모는 이름 밑. 그림은 yearH */
    const all = qcList(),
      tight = isSheet() && diary === 'a6'; /* A6 다이어리: 12개가 한 조각(12cm)에 들어가게 촘촘히 */
    head(String(qcY), 1);
    if (!all.length) push({ k: 't', l: _t('적어 둔 일정 없음'), c: 1, sm: 1 });
    const on = o => (qcMany(o) ? qcSee(o).ds[0] : o.s); /* 앞 해부터 되풀이하는 것은 올해 첫 날로 */
    all
      .sort((a, b) => (on(a) < on(b) ? -1 : +(on(a) > on(b))))
      .forEach(o => {
        const many = qcMany(o),
          ks = many ? qcSee(o).ds : [o.s],
          ds = ks.map(md);
        push({ k: 'ev', tm: ds[0], l: o.n, r: !many && o.e ? '~' + md(o.e) : '', dt: 1 });
        if (ds[1]) push({ k: 't', l: ds.slice(1).join(' · '), sm: 1, ind: 44, sep: ' · ' });
        /* 1년이 넘어 월·일만으로는 헷갈리면 해까지 적음 */
        if (!o.r && o.e && qcYr(o.e) - qcYr(o.s) >= (o.e.slice(5) >= o.s.slice(5) ? 1 : 2)) push({ k: 't', l: `${qcYr(o.s)}.${md(o.s)} ~ ${qcYr(o.e)}.${md(o.e)}`, sm: 1, ind: 44 });
        if (o.m) push({ k: 't', l: o.m, sm: 1, ind: 44 });
        /* 날마다 적은 메모: 날짜는 이름 앞선에, 글은 그다음 한 줄에 */
        if (many) ks.forEach(d => qcMemo(o, d) && push({ k: 't', l: qcMemo(o, d), sm: 1, ind: 78, dm: md(d) }));
        G(tight ? 1 : 5);
      });
  } else if (v === 'day' || v === 'clock') {
    const day = items.filter(i => i.date === sel),
      evs = day.filter(i => i.type === 'ev').sort((a, b) => a.start - b.start),
      tds = day.filter(i => i.type === 'td').sort((a, b) => !!b.nt - !!a.nt),
      em = new Set(evs.map(e => e.id));
    const dn = tds.filter(t => t.done).length,
      dd = fm === 'rc' ? null : dayData();
    head(D_.full(d));
    summary(
      dd ? null : [
        [_t('일정'), String(evs.length)],
        [_t('할 일'), `${dn}/${tds.length}`],
        ...(slp.mode !== 'off'
          ? (() => {
              /* 수면 = 어젯밤 잠(어제 취침 → 오늘 기상)의 길이 */ const pv = addD(sel, -1),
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
              return [[_t('수면'), durTxt(W - B)]];
            })()
          : [])
      ],
      dn,
      tds.length
    );
    if (v === 'clock' && !dd) {
      push({ k: 'clk' });
      G(10);
    }
    const rows = [
      ...evs.map(e => ({ a: e.start, e })),
      ...tds.filter(t => !t.parent || !em.has(t.parent)).map(t => ({ a: t.nt ? -1 : t.start, t }))
    ].sort((x, y) => x.a - y.a);
    /* 시간 미정 할 일: 날짜 밑 맨 위에, 시각 칸은 비움 */
    const un = fm === 'rc' ? tds.filter(t => t.nt) : [];
    un.forEach((t, i) => push({ k: 'ev', tm: '', l: nm(t), box: t.done, lite: 1, in: v === 'day', up: v === 'day' && i > 0 }));
    if (un.length) G(9);
    const secs = [
      [_t('오전'), 0, 720],
      [_t('오후'), 720, 1080],
      [_t('저녁|구간'), 1080, 1440]
    ];
    if (fm === 'flow') {
      /* 타임라인: 세로선에 일정 점, 밑에 딸린 할 일. 안 붙은 할 일은 맨 아래 빈 점 */
      const N = dd.evs.map(e => ({ tm: hm(e.start), l: nm(e), on: 1, its: dd.tds.filter(t => t.parent === e.id) }));
      if (dd.loose.length) N.push({ tm: _t('할 일'), l: '', its: dd.loose });
      N.forEach((n, i) =>
        push({ k: 'fl', ...n, its: n.its.map(t => ({ l: nm(t), done: t.done })), nx: !!(N[i + 1] && N[i + 1].on), up: i > 0 })
      );
      if (!dd.evs.length && !dd.loose.length) push({ k: 't', l: _t('기록 없음'), c: 1, sm: 1 });
    } else if (fm === 'review') {
      /* 한 일 정리: 일정 목록 → 한 일 | 못 한 일 두 단 */
      push({ k: 'sec', l: _t('일정 {0}', dd.evs.length) });
      if (dd.evs.length) push({ k: 'rve', its: dd.evs.map(e => ({ tm: hm(e.start), l: nm(e) })) });
      else push({ k: 't', l: _t('기록 없음'), c: 1, sm: 1 });
      push({ k: 'hr', c: '-' });
      push({ k: 'rvt', its: [dd.tds.filter(t => t.done), dd.tds.filter(t => !t.done)].map(a => a.map(t => nm(t))) });
    } else secs.forEach(([sn, a, b]) => {
      const rs = rows.filter(r => r.a >= a && r.a < b);
      if (!rs.length) return;
      push({ k: 'sec', l: sn });
      G(4);
      /* 하루 영수증: 할 일은 일정 이름보다 조금 뒤로(in), 구역 첫 줄이 아닌 줄은 앞을 벌림(up) */
      const day1 = v === 'day';
      rs.forEach((r, i) => {
        if (r.e) {
          const ch = tds.filter(t => t.parent === r.e.id),
            cd = ch.filter(t => t.done).length;
          push({ k: 'ev', tm: hm(r.e.start), l: nm(r.e), r: ch.length ? `${cd}/${ch.length}` : '', up: day1 && i > 0 });
          ch.forEach(t => push({ k: 'td', l: nm(t), done: t.done, in: day1, up: day1 }));
        } else push({ k: 'ev', tm: hm(r.t.start), l: nm(r.t), box: r.t.done, lite: 1, in: day1, up: day1 && i > 0 });
      });
      G(9); /* 구역 안의 줄 간격은 LN(하루 영수증은 upOf만큼 더), 구역 사이만 띄움 */
    });
    if (fm === 'rc' && !rows.length) {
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
    head([st, en].map(x => (LANG === 'ko' ? md(ymd(x)) : D_.md(x.getMonth(), x.getDate()))).join(' – '));
    summary(
      [
        [_t('일정'), String(E)],
        [_t('할 일'), `${A}/${B}`]
      ],
      A,
      B
    );
    /* 요일별 보기: 목록(기본) 또는 막대 — 영수증 창에서 고름 */
    if (wkMode === 'list') {
      /* 요일마다: 요일 줄(점선 · 한 개수/전체) → 쉬는 날 → 일정 네모 칸(시간 순서로 › 이어 쓰기) → 그날 할 일 전부(칸 맞춤).
     기록 없는 날도 요일 줄은 남김 */
      per.forEach(q => {
        const k = ymd(q.x),
          t = items.filter(z => z.date === k && z.type === 'td'),
          em = new Set(q.ev.map(e => e.id));
        /* 쉬는 날은 요일 옆 이름 자리에 DAY OFF. 할 일이 없는 쉬는 날은 점선과 개수 없이 */
        const lab = `${WD[q.x.getDay()]} ${q.x.getDate()}`,
          now = k === T,
          l = rest[k] ? 'DAY OFF' : '';
        if (l && !q.n) push({ k: 'dl', lab, now, l, its: [], keep: 1 });
        else push({ k: 'ev', tm: lab, l, z: 11, r: `${q.dn}/${q.n}`, now, keep: 1 });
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
      /* 막대: 요일 줄(완료 막대 · 한 개수/전체) → 일정 이름 전부. 할 일 없는 날은 막대 없이 이름만 */
      per.forEach(q => {
        const lab = `${WD[q.x.getDay()]} ${q.x.getDate()}`,
          now = ymd(q.x) === T,
          off = rest[ymd(q.x)],
          names = q.ev.map(e => nm(e));
        if (q.n) {
          push({ k: 'pb', lab, p: pct(q.dn, q.n), r: `${q.dn}/${q.n}`, b: now, lw: 44 });
          if (off) push({ k: 't', l: 'DAY OFF', sm: 1, b: 1, ind: 44 });
          if (names.length) push({ k: 'nl', its: names });
        } else {
          push({ k: 'dl', lab, now, l: off ? 'DAY OFF' : '', its: off ? [] : names });
          if (off && names.length) push({ k: 'nl', its: names });
        }
        G(6);
      });
    }
    if (memos[ymd(st)]) memoL(memos[ymd(st)]);
  } else if (rcPlan) {
    /* 한달 첫 쪽 영수증: 달력 화면에 나오는 일정 전부. 목록(날짜순) 또는 달력(화면과 같은 모양). 합계 없음 */
    const y = d.getFullYear(),
      m = d.getMonth(),
      pre = `${y}-${p2(m + 1)}-`,
      nd = new Date(y, m + 1, 0).getDate(),
      ms = pre + '01',
      me = pre + p2(nd);
    head(D_.ym(y, m));
    /* 하루짜리: 한달에 바로 적은 것, 그다음 하루·주간 일정 중 "한달에 표시"를 켠 것(시각 순서). 화면(renderMonth)과 같은 것을 같은 순서로 */
    const dayT = k => [...(mevs[k] || []), ...moIts(k).map(i => i.title + mImp(i))],
      one = [...Array(nd)].flatMap((_, i) => dayT(pre + p2(i + 1)).map(t => ({ s: pre + p2(i + 1), e: pre + p2(i + 1), t }))),
      rg = mrng.filter(r => r.s <= me && r.e >= ms),
      /* 같은 날 시작하면 긴 것부터, 하루짜리는 그 뒤에(화면과 같은 순서) */
      byDay = (a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : b.e.localeCompare(a.e)),
      all = [...rg, ...one].sort(byDay);
    if (!all.length) push({ k: 't', l: _t('적어 둔 일정 없음'), c: 1, sm: 1 });
    else if (mPlanForm === 'cal') {
      const lead = (new Date(y, m, 1).getDay() + 6) % 7,
        weeks = [];
      for (let w = 0; w < Math.ceil((lead + nd) / 7); w++) {
        const days = [...Array(7)].map((_, i) => {
          const dd = w * 7 + i - lead + 1;
          return dd >= 1 && dd <= nd ? pre + p2(dd) : null;
        });
        const ws = days.find(Boolean),
          we = days.filter(Boolean).pop(),
          wk = i => ymd(new Date(y, m, w * 7 - lead + 1 + i)),
          /* 화면처럼 앞뒤 주로 이어지는 긴 일정을 위 줄에 */
          thru = r => +(r.s < wk(0) || r.e > wk(6)),
          lanes = [];
        const rs = rg
          .filter(r => r.s <= we && r.e >= ws)
          .sort((a, b) => thru(b) - thru(a) || byDay(a, b))
          .map(r => {
            const o = { a: days.indexOf(r.s < ws ? ws : r.s), b: days.indexOf(r.e > we ? we : r.e), t: r.t, cl: r.s < ws, cr: r.e > we, un: r.s < ws && !(w === 0 && r.s < ms) /* 이름은 처음 나온 주에만 */ };
            let l = 0;
            while ((lanes[l] || []).some(q => q.a <= o.b && o.a <= q.b)) l++;
            (lanes[l] = lanes[l] || []).push(o);
            o.l = l;
            return o;
          });
        weeks.push({ days, rs, nl: lanes.length, per: days.map(k => (k ? dayT(k) : [])) });
      }
      push({ k: 'pcal', weeks });
    } else all.forEach(o => push({ k: 'ev', tm: md(o.s), l: o.t, r: o.e > o.s ? '~' + md(o.e) : '', dt: 1 }));
  } else {
    /* 한달 기록: 도장 화면에 보이는 그대로(고른 것을 한 날이 큰 숫자, 밑에 큰 숫자와 목록). 회색 대신 크기와 굵기로 */
    const y = d.getFullYear(),
      m = d.getMonth(),
      rows = stampRows(y, m),
      cur = stampCur(rows);
    head(D_.ym(y, m));
    push({ k: 'cal', y, m, on: cur[1] });
    G(4);
    SUM = () => {
      G(8);
      push({ k: 'sml', n: cur[1].size, its: rows.map(r => ({ l: stampName(r[0]), n: r[1].size, b: r === cur })) });
      G(4);
    };
  }
  const daily = v === 'day' || v === 'clock';
  if (daily && fm !== 'rc') G(5);
  if (daily && dmemos[sel]) {
    memoL(dmemos[sel]);
    G(2);
  }
  if (SUM) {
    push({ k: 'hr', c: '_' });
    SUM();
  }
  if (daily && rest[sel]) {
    G(6);
    push({ k: 'stp' });
  }
  G(8);
  /* 날짜 바로 밑이 구역 선(오전 ——)이면 실선이 겹쳐 보이므로 머리의 실선을 뺌 */
  if (L[3].k === 'sec') L.splice(1, 2, { k: 'g', h: 8 });
  return L;
}
/* ---------- 영수증 시계 ---------- */
const RI = 70; /* 안쪽 원. 바깥 원 RO와 가운데 C는 화면 시계와 같이 씀(views.js) */
/* 영수증 시계 칸 안 이름: 낱말들을 한 줄 n글자까지 이어 쓴 줄들. 긴 낱말은 쪼갬 */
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
/* 영수증용 원형 시계를 캔버스에 직접 그림 (372단위 정사각형). 종이는 검정만 찍히고 글자가 커야 읽혀서 화면 시계와 모양이 다름: 안쪽 원이 넓고, 숫자는 3시간마다, 칸 테두리는 검정 */
function drawClockC(x, X0, Y0, S) {
  const C = 186,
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
  for (let h = 0; h < 24; h += 3) {
    const big = h % 6 === 0;
    x.font = `${big ? 800 : 600} ${(big ? 17 : 14) * S}px ${F}`;
    ink(String(h), ...P(RO + 18, h * 60));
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
    const put = ttl => {
      let done = false; /* 화면 시계와 같게: 단어를 쪼개기 전에 눕혀 봄. 안 들어가면 글씨를 조금씩 줄임 */
      for (const fs of [14, 12, 10.5, 9.5]) {
        if (done) break;
        x.font = `700 ${fs * S}px ${F}`;
        const lie = x.measureText(ttl).width / S <= band - 8 && fs * 1.15 <= len - 3,
          lo = LANG !== 'ja' && lie ? Math.max(2, ...ttl.split(/ +/).map(w => w.length)) : 2;
        for (let n = ttl.length; n >= lo && !done; n--) {
          const ln = clkWrap(ttl.split(/ +/), n),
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
    /* 한 줄로 안 들어가는 긴 이름: 눕혀서 여러 줄. 그래도 안 되면 들어가는 낱말까지만(전체 이름은 밑의 목록에) */
    const lay = (ttl, zs, cut) => {
      for (const fs of zs) {
        x.font = `700 ${fs * S}px ${F}`;
        const max = band - 9;
        for (let n = cut ? 2 : Math.max(...ttl.split(/ +/).map(w => w.length)), pv = 0; n <= ttl.length; n++) {
          const ln = clkWrap(ttl.split(/ +/), n);
          if (ln.length === pv) continue;
          pv = ln.length;
          if (Math.max(...ln.map(l => x.measureText(l).width / S)) > max) break;
          if (ln.length * fs * 1.15 > len * 0.8 - 2) continue;
          const a = (mm / 1440) * 360 - 90;
          x.save();
          x.translate(lx, ly);
          x.rotate(((a > 90 && a < 270 ? a - 180 : a) * Math.PI) / 180);
          inkL(ln, 0, 0, fs * 1.15 * S);
          x.restore();
          return true;
        }
      }
      return false;
    };
    /* 좁은 칸(30분쯤)의 두세 글자 이름: 가운데에서 12로 안 들어가면, 칸이 넓은 바깥쪽으로 옮겨 12로. 그래도 안 들어가면 밑에서 줄여 적음 */
    const outer = ttl => {
      const fs = 12,
        half = ((g.end - g.start) / 1440) * Math.PI;
      if (fs * 1.15 <= len - 3 || g.end - g.start < 20) return false;
      x.font = `700 ${fs * S}px ${F}`;
      const w = x.measureText(ttl).width / S / 2,
        /* 이름 안쪽 끝이 양옆 선에서 q만큼 떨어지는 자리. 자리가 있으면 2.8(58mm 프린터에서 두 점쯤), 없으면 1.7까지 */
        at = q => Math.max(rm, (fs * 0.46 + q) / Math.tan(half) + w),
        max = RO - 4 - w;
      if (at(1.7) > max) return false;
      const a = (mm / 1440) * 360 - 90;
      x.save();
      x.translate(...P(Math.min(max, at(2.8)), mm));
      x.rotate(((a > 90 && a < 270 ? a - 180 : a) * Math.PI) / 180);
      ink(ttl, 0, 0);
      x.restore();
      return true;
    };
    if (outer(g.title)) return;
    const small = [9.5, 8.5, 7.5];
    if (!put(g.title) && !lay(g.title, [12, 10.5, ...small]) && !lay(g.title, small, 1)) {
      const ws = g.name.split(/ +/);
      let ok = false;
      for (let k = ws.length - 1; k >= 1 && !ok; k--) {
        const t = g.mk(ws.slice(0, k).join(' '));
        ok = put(t) || lay(t, small);
      }
      for (let k = Math.min(40, g.name.length - 1); k >= 2 && !ok; k--) ok = lay(g.mk(g.name.slice(0, k).trimEnd()), [8.5, 7.5], 1);
    }
  });
  /* 가운데 날짜 */
  x.font = `800 ${26 * S}px ${F}`;
  ink(`${d.getMonth() + 1}.${d.getDate()}`, cx, cy - 6 * S);
  x.font = `600 ${15 * S}px ${F}`;
  ink(D_.wdl(d), cx, cy + 18 * S);
  x.restore();
}
/* ---------- 한 해(쿼터 캘린더) 그림 ----------
   눕힌 그림: 달은 왼쪽에서 오른쪽, 항목마다 한 줄, 이름은 선 위에 시작점부터. 빈 점 = 시작, 꽉 찬 점 = 마감·하루짜리·반복하는 날(점선).
   오늘 줄·메모는 없음. 감열지에는 옆으로 돌려 찍음(turn90). 길이 단위는 영수증과 같음 */
const YH = {
  L: 521 /* 긴 쪽(감열 약 100mm) */,
  P: 4,
  title: 10,
  rule: 22,
  mon: 33,
  top: 43 /* 첫 항목 줄 */,
  max: 25 /* 줄 높이 */,
  min: 16.2 /* 이보다 좁아지면 나눔 */
};
const yhRoom = h => h - YH.top - YH.P * 2 - 4,
  /* 한 장에 들어가는 항목 수. 좁은 감열지(53·58mm)는 한 해 한도까지만 */
  yhCap = h => Math.max(1, Math.min(Math.floor(yhRoom(h) / YH.min), h < 300 ? QC_MAX : 99)),
  yhCtx = document.createElement('canvas').getContext('2d');
/* 그려진 모양의 왼쪽 자리와 폭. 숫자는 브라우저가 작은 글씨 폭을 정수로 재기도 해서 크게 재고 나눔(k).
   이름은 그릴 크기 그대로 재야(k = 1) 글자마다 반올림된 폭까지 맞음 */
const yhInk = (t, z, wt, k = 20) => {
  yhCtx.font = `${wt} ${z * k}px ${PF}`;
  const m = yhCtx.measureText(t);
  return { l: -m.actualBoundingBoxLeft / k, w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / k };
};
/* 달 칸 열둘은 폭이 똑같고, 숫자는 그려진 모양의 가운데를 칸 가운데에. 1과 12의 폭 차이만큼 칸을 조금 줄여 양 끝 여백도 같게 */
function yhMonths(w) {
  const n = [...Array(12)].map((_, i) => yhInk(String(i + 1), 9.5, 700)),
    c = (w - (n[11].w - n[0].w) / 2) / 12;
  return { c, tx: n.map((q, i) => c * (i + 0.5) - q.w / 2 - q.l) };
}
/* 자리 계산. h = 종이 폭(감열) 또는 가장 큰 높이, fit이면 항목 수만큼만 씀 */
function yhLay(its, h, fit) {
  const { P, L } = YH,
    w = L - P * 2,
    n = Math.max(its.length, 1),
    rh = Math.min(YH.max, yhRoom(h) / n),
    f = Math.min(11, rh * 0.49),
    r = Math.min(2.8, rh * 0.128),
    { c, tx } = yhMonths(w),
    X = (d, end) => {
      const [y, m, q] = d.split('-').map(Number),
        k = m - 1 + (q - (end ? 0 : 1)) / new Date(y, m, 0).getDate();
      return Math.min(L - P - r, Math.max(P + r, P + k * c));
    };
  const rows = its.map((o, i) => {
    const range = !qcMany(o) && o.e && o.e !== o.s,
      { ds: dd, pre, post } = qcSee(o) /* 앞뒤 해로 이어지면 선이 끝까지 감 */,
      ds = dd.map(d => X(d, range && d === o.e)),
      ny = P + YH.top + rh * i + f * 0.55,
      y = ny + f * 0.5 + rh * 0.115 + r,
      ink = yhInk(o.n, f, 600, 1);
    /* 짧은 기간도 두 점이 안 겹치게 */
    if (range && ds.length > 1 && ds[1] - ds[0] < r * 2 + 3.4) {
      ds[1] = Math.min(L - P - r, ds[0] + r * 2 + 3.4);
      ds[0] = ds[1] - r * 2 - 3.4;
    }
    /* 이름이 오른쪽으로 넘치면 끝점에 오른쪽을 맞춤 */
    const a = pre ? P : ds[0] - r,
      b = post ? L - P : ds[ds.length - 1] + r,
      nx = a + ink.w > L - P ? Math.max(P, b - ink.w) : a;
    return { o, ds, from: pre ? P : ds[0], to: post ? L - P : ds[ds.length - 1], open: range && !pre, y, ny, nx, l: ink.l, w: ink.w };
  });
  return { rows, rh, f, r, c, tx, H: fit ? YH.top + P * 2 + 4 + rh * n : h };
}
function drawYearH(its, h, sc, fit) {
  const { P, L } = YH,
    { rows, f, r, tx, H } = yhLay(its, h, fit),
    cv = document.createElement('canvas'),
    x = cv.getContext('2d'),
    txt = (t, X, Y, wt, z) => {
      x.font = `${wt} ${z}px ${PF}`;
      const m = x.measureText(/[0-9]/.test(t[0]) ? '0' : '가');
      x.fillText(t, X, Y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    };
  cv.width = Math.round(L * sc);
  cv.height = Math.round(H * sc);
  x.scale(sc, sc);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, L, H);
  x.fillStyle = '#000';
  x.strokeStyle = '#000';
  x.textAlign = 'left';
  const y4 = String(qcY),
    ty = yhInk(y4, 16, 800);
  x.letterSpacing = '1.5px';
  txt(y4, L / 2 - (ty.w + 1.5 * (y4.length - 1)) / 2 - ty.l, P + YH.title, 800, 16);
  x.letterSpacing = '0px';
  x.fillRect(P, P + YH.rule - 0.5, L - P * 2, 1);
  tx.forEach((X, i) => txt(String(i + 1), P + X, P + YH.mon, 700, 9.5));
  if (!rows.length) {
    const t = _t('적어 둔 일정 없음');
    txt(t, L / 2 - yhInk(t, 11, 400, 1).w / 2, P + YH.top + YH.max / 2, 400, 11);
  }
  rows.forEach(({ o, ds, from, to, open: op, y, ny, nx, l }) => {
    x.lineWidth = 1.2;
    x.setLineDash(qcMany(o) ? [1.4, 2.6] : []);
    x.beginPath();
    x.moveTo(from, y);
    x.lineTo(to, y);
    x.stroke();
    x.setLineDash([]);
    ds.forEach((X, j) => {
      const open = op && !j;
      x.beginPath();
      x.arc(X, y, open ? r - 0.6 : r, 0, Math.PI * 2);
      x.fillStyle = open ? '#fff' : '#000';
      x.fill();
      if (open) x.stroke();
      x.fillStyle = '#000';
    });
    txt(o.n, nx - l, ny, 600, f);
  });
  return cv;
}
/* 화면의 선 순서대로 그리고, 줄이 넘치면 고르게 나눠 여러 장 */
function yearH(h, sc, fit) {
  const all = qcList(),
    k = Math.max(1, Math.ceil(all.length / yhCap(h))),
    per = Math.ceil(all.length / k);
  return [...Array(k)].map((_, i) => drawYearH(all.slice(i * per, (i + 1) * per), h, sc, fit));
}
function turn90(c) {
  const o = document.createElement('canvas'),
    x = o.getContext('2d');
  o.width = c.height;
  o.height = c.width;
  x.translate(o.width, 0);
  x.rotate(Math.PI / 2);
  x.drawImage(c, 0, 0);
  return o;
}
function drawReceipt(W = 240, sc = 1.6, vv, fm) {
  /* W = 논리 폭. 실제 점 수 = W*sc. 58mm 감열(384점)은 240×1.6 → 본문 글씨가 약 2.6mm로 실제 영수증 글씨 크기 */
  const L = rcLines(vv, fm),
    P = rollPad(),
    F = PF,
    TC = 44,
    NX = P + 50 /* 타임라인 이름 자리 */,
    LN = 18 /* 하루 목록 줄 간격: 일정·딸린 할 일·일정 없는 할 일·줄바꿈한 이름까지 모두 같게. 하루 영수증만 줄 앞에 upOf를 더함 */,
    LF = 17 /* 타임라인·한 일 정리 줄 간격 */,
    NW = W < RW58 * 0.85,
    TZ = NW ? 10 : 11,
    BX = 10,
    BT = 15 /* 체크칸 크기와, 칸 왼쪽 끝에서 이름까지. 모든 영수증·용지에서 같게 */,
    IN = 4.9 /* 하루 영수증·타임라인: 할 일 칸이 일정 이름 앞에서 물러나는 만큼 */,
    GR = 2.17 /* 하루 영수증·타임라인: 줄마다 앞에 더 벌리는 만큼(구역 첫 줄 말고). 두 줄로 바뀐 이름의 둘째 줄은 안 벌려 한 이름으로 보이게 */,
    UP = 0.9 /* 거기에 더해 일정 줄 앞에만 더 벌리는 만큼 */,
    upOf = o => (o.up ? GR + (o.k === 'td' || o.lite || (o.k === 'fl' && !o.on) ? 0 : UP) : 0),
    flY = o => {
      /* 타임라인 한 묶음: 할 일 줄마다의 자리(첫 줄 가운데에서부터)와 전체 높이. 맨 밑 "할 일"은 첫 할 일 줄이 곧 첫 줄 */
      let q = o.ln.length * LF;
      const at = o.sub.map((c, i) => {
        if ((i || o.ln.length) && !c[0].no) q += GR;
        q += LF;
        return q - LF;
      });
      return { at, h: Math.max(q, LF) };
    },
    BN = 0.4 /* 주간 목록: 할 일 이름의 보이는 왼쪽 끝은 BT에서 이만큼 */,
    EZ = TZ,
    EL = NW
      ? 13.5
      : 14.5; /* EZ·EL: 일정 칸 글씨·줄 높이, TZ: 주간 할 일 글씨(좁은 A6 조각은 작게) */ /* EZ·EL: 주간 목록 일정 칸 글씨 크기·줄 높이 */
  const cv = document.createElement('canvas'),
    x = cv.getContext('2d');
  const fnt = (w, z) => `${w} ${z}px ${F}`;
  const CS = (W - P * 2) / 372,
    CW = Math.min(26, (W - P * 2) / 7) /* 한달 달력 한 줄 높이 */,
    SL = 18,
    SZ = 12 /* 한달 기록 목록의 줄 사이와 글씨 */,
    FK = W / 424 /* 포춘쿠키: 어느 용지에서나 종이 폭에 비례 */,
    DH = 0.707 /* 숫자의 높이(글자 크기의 비율, BIG_D와 같음) */,
    BN_Z = SZ + (SL * 2) / DH /* 큰 숫자의 글자 크기: 위는 목록 첫 줄 숫자의 위, 밑은 셋째 줄 숫자의 밑 */;
  const calLead = o => (new Date(o.y, o.m, 1).getDay() + 6) % 7,
    calDays = o => new Date(o.y, o.m + 1, 0).getDate();
  const H = {
    clk: () => Math.round(372 * CS),
    cal: o => 16 + Math.ceil((calLead(o) + calDays(o)) / 7) * CW,
    sml: o => Math.max(o.its.length, 3) * SL,
    t: o => (o.big ? 24 : o.sm ? 15 : 17),
    big: () => 26,
    sec: () => 19,
    ev: o => LN + upOf(o),
    evc: () => LN,
    td: o => LN + upOf(o),
    tdc: () => LN,
    wb: o => o.lines.length * EL + 9,
    wr: () => (NW ? 14 : 16),
    wc: () => (NW ? 13 : 14.5),
    pb: o => (o.wide ? 12 : 16),
    hr: () => 10,
    mm: () => 16,
    cnt: () => 17,
    nl: () => 14.5,
    dl: () => 16,
    fl: o => flY(o).h + upOf(o),
    rv2: o => o.h,
    rth: () => 17,
    rtr: () => LF,
    g: o => o.h * 0.8,
    stp: () => 64,
    pcal: o => o.h,
    fc: o => FK * (189.3 + 36 * (o.ls.length - 1)) - P * 2
  };
  /* 긴 글자는 자르지 않고 다음 줄로 */
  const split = (t, max, w, z) => {
    x.font = fnt(w, z);
    const seg = [];
    let line = '';
    /* 이름 끝의 중요 표시(붙는 빈칸 뒤)는 앞 글자와 한 덩어리로: 표시만 다음 줄로 가지 않게 */
    for (const ch of t.match(/[^]\u00a0[^]$|[^]/gu) || []) {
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
  /* 한달 일정 달력: 이름은 칸 폭에서 줄을 바꿔 다 씀(자르지 않음) */
  const PZ = 9,
    PL = 11.5,
    PD = 15,
    PB = 13,
    PN = 4 /* 요일·숫자·이름(긴 일정도)의 왼쪽 끝 */,
    PX = 0.3 /* 긴 일정 테두리 왼쪽 끝 */,
    PR = 2.5 /* 긴 일정 테두리 오른쪽 끝과 칸 사이 */,
    PW = 4.6 /* 이름 줄이 못 쓰는 폭: 옆 칸 테두리에 안 닿게 */,
    PMIN = 2;
  L.forEach(o => {
    if (o.k !== 'pcal') return;
    const cw = (W - P * 2) / 7;
    o.h = 16;
    o.weeks.forEach(w => {
      /* 띄어쓰기에서 먼저 나눔(화면과 같게). 칸보다 긴 낱말은 글자 단위로. 줄 수 제한 없음 */
      const cell = w.per.map(a =>
        a.map(t => {
          let z = PZ;
          const long = () => ((x.font = fnt(500, z)), t.split(/ +/).some(q => x.measureText(q).width > cw - PW));
          while (z > 7.5 && long()) z -= 0.5;
          if (long()) z = PZ;
          return wrapW(t, cw - PW, 500, z).map(l => ({ l, z }));
        })
      );
      /* 긴 일정 이름: 띠 안에 다 들어가면 안에. 이름은 처음 나온 주에만, 이어지는 주는 선만.
         시작하는 띠가 좁으면 같은 줄 오른쪽이 비어 있을 때 띠 바로 뒤에, 아니면 시작 날 글자 줄에 씀 */
      x.font = fnt(700, PZ);
      const busy = [...Array(7)].map(() => []); /* 그날 긴 일정(또는 바로 뒤에 쓴 이름)이 쓰는 줄 */
      w.rs.forEach(r => {
        const X1 = P + cw * (r.b + 1) - (r.cr ? 0 : PR),
          N1 = P + cw * (r.b + 1) + PN /* 바로 뒤에 쓸 때: 다음 날 숫자와 같은 자리 */,
          tw = x.measureText(r.t).width;
        if (r.un) r.nm = '';
        else if (tw <= X1 - P - cw * r.a - PN - 2.5) r.nm = 'in';
        else {
          const nx = w.rs.filter(q => q !== r && q.l === r.l && q.a > r.b).reduce((m, q) => Math.min(m, q.a), 7),
            room = P + cw * nx - N1 - 1;
          if (tw <= room) r.nm = 'out';
          else {
            r.nm = '';
            cell[r.a].unshift(Object.assign(wrapW(r.t, cw - PW, 700, PZ).map(l => ({ l, b: 1 })), { y: (r.l + 1) * PB }));
          }
        }
        const to = r.nm === 'out' ? N1 + tw - 1 : 0;
        busy.forEach((q, i) => (i >= r.a && (i <= r.b || P + cw * i < to)) && q.push(r.l * PB));
      });
      /* 하루 일정은 그날 비어 있는 맨 윗줄부터(화면과 같게). 여러 줄로 바뀐 이름은 긴 일정에 겹치지 않는 자리에 통째로 */
      w.lines = cell.map((a, i) => {
        let y = 0;
        return a.flatMap(ls => {
          const h = ls.length * PL;
          y = Math.max(y, ls.y || 0);
          busy[i].sort((p, q) => p - q).forEach(b => b < y + h && y < b + PB && (y = b + PB));
          y += h;
          return ls.map((l, j) => ({ ...l, y: y - h + j * PL }));
        });
      });
      /* 일정 없는 주도 이름 두 줄 높이는 지킴(화면의 '최소 세 줄'과 같은 생각). 많은 주만 더 커짐 */
      w.h = PD + Math.max(w.nl * PB, ...w.lines.map(l => (l.length ? l[l.length - 1].y + PL : 0)), PMIN * PL) + 6;
      o.h += w.h;
    });
  });
  L.forEach(o => {
    /* 이름 이어 쓰기: 이름 사이에서 먼저 줄을 바꾸고, 다 적음 */
    if (o.k === 'nl' || o.k === 'dl') {
      const dl = o.k === 'dl',
        ln = o.its.length ? wrapW(o.its.join(' · '), W - P * 2 - TC - (dl ? 0 : 38), 400, 11, ' · ') : [];
      if (dl) out.push({ ...o, l: o.l || ln.shift() || '', off: !!o.l });
      ln.forEach(l => out.push({ k: 'nl', l }));
      return;
    }
    /* 개수: 한 줄에 고르게. 좁아서 이름과 값이 붙어 보이면 한 줄에 하나씩 */
    if (o.k === 'cnt') {
      const ws = o.its.map(([l, v]) => ((x.font = fnt(400, 11.5)), x.measureText(l).width) + 5 + ((x.font = fnt(700, 11.5)), x.measureText(v).width)),
        gap = (W - P * 2 - ws.reduce((p, q) => p + q, 0)) / Math.max(1, ws.length - 1);
      if (gap >= 12) out.push({ ...o, ws, gap });
      else o.its.forEach(q => out.push({ k: 'cnt', its: [q], ws: [0], gap: 0, one: 1 }));
      return;
    }
    if (o.k === 'mm') {
      x.font = fnt(700, 11.5);
      const lw = Math.max(TC, x.measureText(o.l).width + 10);
      wrapW(o.t, W - P * 2 - lw, 400, 12).forEach((l, i) => out.push({ k: 'mm', l: i ? '' : o.l, t: l, lw }));
      return;
    }
    if (o.k === 'fl') {
      /* 딸린 할 일: 체크 칸과 이름을 옆으로 이어 적음. 한 줄보다 긴 것은 다음 줄로 */
      const mx = W - P - NX,
        sx = mx - IN,
        sub = [];
      let c = null,
        X = 0;
      x.font = fnt(400, 11);
      o.its.forEach(t => {
        x.font = fnt(400, 11);
        const w = BT + x.measureText(t.l).width;
        if (c && X + w <= sx) c.push({ ...t, x: X });
        else if (w <= sx) sub.push((c = [{ ...t, x: (X = 0) }]));
        else {
          wrapW(t.l, sx - BT, 400, 11).forEach((l, i) => sub.push([{ l, done: t.done, x: 0, no: i > 0 }]));
          c = null;
          return;
        }
        X += w + 10;
      });
      out.push({ ...o, ln: o.l ? wrapW(o.l, mx, 700, 12.5) : [], sub });
      return;
    }
    if (o.k === 'rve') {
      /* 한 일 정리의 일정: 58mm까지는 한 단, 넓은 용지(80mm)는 두 단(왼쪽 위에서 아래로, 이어서 오른쪽) */
      if (W < 280) {
        o.its.forEach((e, i) => out.push({ k: 'fl', tm: e.tm, ln: wrapW(e.l, W - P - NX, 700, 12.5), sub: [], on: 1, nx: i < o.its.length - 1 }));
        return;
      }
      const cw = (W - P * 2 - 12) / 2,
        ev = o.its.map(e => ({ tm: e.tm, ln: wrapW(e.l, cw - (NX - P), 700, 12.5) })),
        hf = Math.ceil(ev.length / 2),
        cols = [ev.slice(0, hf), ev.slice(hf)];
      out.push({ k: 'rv2', cols, cw, h: Math.max(...cols.map(c => c.reduce((q, e) => q + e.ln.length * LF, 0))) });
      return;
    }
    if (o.k === 'rvt') {
      /* 한 일 | 못 한 일: 같은 높이 줄로 나눠서 길어도 줄 사이에서 자를 수 있게 */
      const cw = (W - P * 2 - 12) / 2,
        c = o.its.map(a => (a.length ? a.flatMap(t => wrapW(t, cw - BT, 400, 11.5).map((l, i) => ({ l, box: !i }))) : [{ l: '-' }]));
      out.push({ k: 'rth', n: o.its.map(a => a.length), cw });
      for (let i = 0; i < Math.max(c[0].length, c[1].length); i++) out.push({ k: 'rtr', c: [c[0][i], c[1][i]], cw });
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
    /* 주간 목록 할 일: 칸 수를 고정해(80mm는 세 칸, 나머지는 두 칸) 네모가 모든 요일에서 같은 세로줄에만 섬. 긴 할 일은 옆 칸까지 차지함.
     적은 순서대로 놓되 줄 끝에 빈 칸이 남으면 거기 들어가는 뒤의 것을 당겨 채우고, 한 줄보다 긴 것만 다음 줄로(자르지 않음) */
    if (o.k === 'wtd') {
      const off = o.off,
        avail = W - P * 2 - off,
        nc = W >= RW80 ? 3 : 2,
        cw = avail / nc,
        left = [...o.its];
      x.font = fnt(400, TZ);
      /* 차지하는 칸 수: 옆 이름과 12는 떨어지게. 줄 끝까지 가는 것은 옆 이름이 없으니 사이를 안 둠. 줄에 남은 칸보다 길면 0 */
      const cells = (it, free) => {
        const w = BT + BN + x.measureText(it.l).width;
        return w > free * cw ? 0 : Math.min(free, Math.ceil((w + 12) / cw));
      };
      while (left.length) {
        if (!cells(left[0], nc)) {
          const it = left.shift(),
            ln = wrapW(it.l, avail - BT - BN, 400, TZ);
          out.push({ k: 'wr', off, row: [{ ...it, l: ln[0], x: 0 }] });
          ln.slice(1).forEach(l => out.push({ k: 'wc', off, l }));
          continue;
        }
        const row = [];
        let c = 0;
        for (let i = 0; i < left.length && c < nc;) {
          const n = cells(left[i], nc - c);
          if (!n) i++;
          else {
            row.push({ ...left.splice(i, 1)[0], x: c * cw });
            c += n;
          }
        }
        out.push({ k: 'wr', off, row });
      }
      return;
    }
    if (o.k === 't' && !o.c) {
      wrapW(
        o.l,
        W - P * 2 - (o.ind || 0) - (o.rw || 0),
        o.b ? 700 : 400,
        o.sm ? 11 : 12.5,
        o.sep || ' '
      ).forEach((l, i) => out.push({ ...o, l, dm: i ? '' : o.dm }));
    } else if (o.k === 'ev') {
      const lite = o.lite,
        max = W - P * 2 - TC - (lite ? BT + (o.in ? IN : 0) : o.r ? (o.dt ? 46 : 38) : 0),
        ln = wrapW(o.l, max, lite ? 400 : 700, lite ? 12 : 13.5);
      out.push({ ...o, l: ln[0] });
      ln.slice(1).forEach(l => out.push({ k: 'evc', l, lite, in: o.in }));
    } else if (o.k === 'td') {
      const ln = wrapW(o.l, W - P * 2 - TC - BT - (o.in ? IN : 0), 400, 12);
      out.push({ ...o, l: ln[0] });
      ln.slice(1).forEach(l => out.push({ k: 'tdc', l, in: o.in }));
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
  /* 보이는 부분의 가운데를 X에. 스무 배로 그려 줄임: 작은 글씨 폭을 정수로 재는 브라우저에서도 글자 사이가 안 벌어지고 가운데가 맞게 */
  const mid0 = (t, X, Y, w, z, left) => {
    const k = yhInk(t, z, w);
    x.save();
    x.translate(X - (left ? 0 : k.w / 2) - k.l, Y);
    x.scale(0.05, 0.05);
    txt(t, 0, 0, 'left', w, z * 20);
    x.restore();
  };
  /* 숫자를 밑선 B에. 보이는 부분의 왼쪽 끝(al 0)·가운데(0.5)·오른쪽 끝(1)을 X에. mid0처럼 스무 배로 그려 줄임 */
  const numAt = (t, X, B, w, z, al) => {
    const k = yhInk(t, z, w);
    x.save();
    x.translate(X - k.w * al - k.l, B);
    x.scale(0.05, 0.05);
    x.font = fnt(w, z * 20);
    x.textAlign = 'left';
    x.fillText(t, 0, 0);
    x.restore();
  };
  /* 폭을 넘는 이름은 끝을 …로 */
  const cutW = (t, max, w, z) => {
    x.font = fnt(w, z);
    if (x.measureText(t).width <= max) return t;
    const c = [...t];
    while (c.length > 1 && x.measureText(c.join('').trimEnd() + '…').width > max) c.pop();
    return c.join('').trimEnd() + '…';
  };
  /* 보이는 부분의 왼쪽 끝을 X에(글자마다 다른 왼쪽 빈 자리를 뺌) */
  const txL = (t, X, Y, w, z) => txt(t, X - yhInk(t, z, w).l, Y, 'left', w, z);
  /* 날짜를 세로로 맞춘 목록(dt): 월은 점 왼쪽, 일은 점 오른쪽에 붙여 가운데 점과 "~", 점선 끝이 모든 줄에서 한 줄에 옴.
     숫자는 모두 0의 폭 칸 가운데에 하나씩. 폭은 크게 재서 나눔(작은 글씨 폭을 정수로 재는 브라우저에서도 사이가 안 벌어지게) */
  const adv = t => {
      x.font = fnt(600, 220);
      return x.measureText(t).width / 20;
    },
    dts = out.filter(o => o.dt),
    dw = dts.length ? adv('0') : 0,
    dot = dts.length ? adv('.') : 0,
    len = (k, i) => Math.max(0, ...dts.filter(o => o[k]).map(o => o[k].replace('~', '').split('.')[i].length)),
    DL = P + len('tm', 0) * dw /* 왼쪽 날짜의 점 자리 */,
    DR = W - P - len('r', 1) * dw - dot /* 오른쪽 날짜의 점 자리 */,
    DW = DR - len('r', 0) * dw - (dts.length ? adv('~') : 0) /* "~" 자리 */,
    date = (t, X, Y) => {
      const [m, d] = t.split('.'),
        put = (s, a) => [...s].forEach((c, i) => txt(c, a + dw * (i + 0.5) - adv(c) / 2, Y, 'left', 600, 11));
      put(m, X - m.length * dw);
      txt('.', X, Y, 'left', 600, 11);
      put(d, X + dot);
    };
  const box = (X, Y, on) => {
    const b = BX,
      bx = X,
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
  /* 타임라인 한 줄: 점(꽉 참 = 일정, 빔 = 안 붙은 할 일)과 다음 점까지 세로선(h = 다음 점까지) */
  const flow = (o, X, Y, h) => {
    const LX = X + 5,
      TX = X + NX - P;
    if (o.nx) x.fillRect(LX - 0.6, Y + LF / 2, 1.2, h);
    x.beginPath();
    x.arc(LX, Y + LF / 2, o.on ? 3.2 : 2.8, 0, Math.PI * 2);
    if (o.on) x.fill();
    else x.stroke();
    let tz = 10.5;
    while (tz > 8 && ((x.font = fnt(500, tz)), x.measureText(o.tm).width > NX - P - 18)) tz -= 0.5;
    txt(o.tm, X + 15, Y + LF / 2, 'left', 500, tz);
    o.ln.forEach((l, i) => txt(l, TX, Y + LF / 2 + i * LF, 'left', 700, 12.5));
    const at = flY(o).at;
    o.sub.forEach((c, i) =>
      c.forEach(t => {
        const cy = Y + LF / 2 + at[i];
        if (!t.no) box(TX + IN + t.x, cy, t.done);
        txt(t.l, TX + IN + t.x + BT, cy, 'left', 400, 11);
      })
    );
  };
  /* 주간의 요일 이름표: 요일은 왼쪽 끝, 날짜 숫자는 모든 줄에서 같은 자리(LX)에. 한 자리도 두 자리도 같음.
     목록(keep)은 숫자의 왼쪽 끝을 그 밑 할 일 이름의 왼쪽 끝에. 요일이 넓어(영어) 숫자가 못 들어가면 요일 뒤로 비켜 숫자끼리만 한 줄.
     막대는 숫자의 가운데를 */
  const labs = out.filter(o => o.lab || o.keep).map(o => (o.lab || o.tm).split(' ')),
    labL = out.some(o => o.keep),
    labW = labs.length ? Math.max(...labs.map(q => yhInk(q[0], 11.5, 800).w)) + 3.5 : 0,
    LX = P + (labL ? Math.max(BT + BN, labW) : labW + yhInk('28', 11.5, 600).w / 2);
  const dayLab = (t, Y, w, z) => {
    const [wd, n] = t.split(' ');
    txt(wd, P, Y, 'left', w, z);
    mid0(n, LX, Y, w, z, labL);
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
      up = upOf(o),
      sh = o.in ? IN : 0,
      cy = y + (h + up) / 2;
    /* 요일 줄 바로 다음에서는 자르지 않음(요일만 따로 남지 않게) */ const cut =
      (['ev', 'sec', 'hr', 'big', 'clk', 'cal', 'sml', 'wb', 'wr', 'fl', 'rth', 'rtr', 'dl'].includes(o.k) ||
        (o.k === 'pb' && !o.wide) ||
        (o.k === 't' && o.c)) &&
      !(hold && ['wb', 'wr'].includes(o.k)) &&
      !sec;
    if (o.k === 'sec' || o.k === 'rth') sec = 1;
    else if (o.k !== 'g') sec = 0;
    if (cut) brk.push(Math.floor((y - 2) * sc));
    if (o.keep || o.k === 'wb') hold = 1;
    else if (o.k === 'wr') hold = 0; /* 요일 줄·일정 칸은 바로 밑 줄과 같이 */
    if (o.k === 't') {
      if (o.big && !o.sp) mid0(o.l, W / 2, cy, 800, 16);
      else if (o.c) {
        x.letterSpacing = o.sp ? '1.5px' : '0px'; /* 한 해 숫자만 자간을 벌림 */
        txt(o.l, W / 2, cy, 'center', o.b ? 800 : 400, o.big ? 16 : o.sm ? 11 : 12.5);
        x.letterSpacing = '0px';
      } else {
        if (o.dm) txt(o.dm, P + TC - yhInk(o.dm, 11, 400).l + 0.6, cy, 'left', 400, 11);
        txt(o.l, P + (o.ind || 0), cy, 'left', o.b ? 700 : 400, o.sm ? 11 : 12.5);
      }
    } else if (o.k === 'mm') {
      txt(o.l, P, cy, 'left', 700, 11.5);
      txt(o.t, P + o.lw, cy, 'left', 400, 12);
    } else if (o.k === 'cnt') {
      let X = P;
      o.its.forEach(([l, v], i) => {
        txt(l, X, cy, 'left', 400, 11.5);
        if (o.one) txt(v, W - P, cy, 'right', 700, 11.5);
        else txt(v, X + o.ws[i], cy, 'right', 700, 11.5);
        X += o.ws[i] + o.gap;
      });
    } else if (o.k === 'nl') {
      txt(o.l, P + TC, cy, 'left', 400, 11);
    } else if (o.k === 'dl') {
      dayLab(o.lab, cy, o.now ? 800 : 500, 11.5);
      txt(o.l, P + TC, cy, 'left', o.off ? 700 : 400, 11);
    } else if (o.k === 'fl') {
      flow(o, P, y + up, h - up + (o.up === undefined ? 0 : GR + UP)); /* 한 일 정리의 일정(up 없음)은 벌리지 않음 */
    } else if (o.k === 'rv2') {
      o.cols.forEach((c, j) => {
        let yy = y;
        c.forEach((e, i) => {
          const eh = e.ln.length * LF;
          flow({ ...e, sub: [], on: 1, nx: i < c.length - 1 }, P + j * (o.cw + 12), yy, eh);
          yy += eh;
        });
      });
    } else if (o.k === 'rth' || o.k === 'rtr') {
      const X2 = P + o.cw + 12;
      x.fillRect(P + o.cw + 5.5, y, 1, h);
      if (o.k === 'rth') {
        const hd = [_t('한 일 {0}', o.n[0]), _t('못 한 일 {0}', o.n[1])];
        let z = 11.5; /* 좁은 조각에서 긴 말(일본어)은 칸에 맞게 줄임 */
        while (z > 8 && ((x.font = fnt(800, z)), Math.max(...hd.map(t => x.measureText(t).width)) > o.cw)) z -= 0.5;
        hd.forEach((t, j) => txt(t, j ? X2 : P, cy, 'left', 800, z));
      } else
        o.c.forEach((q, j) => {
          if (!q) return;
          const X = j ? X2 : P;
          if (q.box) box(X, cy, !j);
          txt(q.l, X + (q.box === undefined ? 0 : BT), cy, 'left', 400, 11.5);
        });
    } else if (o.k === 'big') {
      /* 완료율은 이름 없이 숫자만. 보이는 오른쪽 끝을 막대·실선의 끝에 */
      const k = yhInk(o.r, 21, 800);
      txt(o.r, W - P - k.l - k.w, cy, 'left', 800, 21);
    } else if (o.k === 'sec') {
      txt(o.l, P, cy, 'left', 800, 11.5);
      x.font = fnt(800, 11.5);
      const lw = x.measureText(o.l).width;
      hl(P + lw + 7, W - P, cy);
    } else if (o.dt) {
      date(o.tm, DL, cy);
      txt(o.l, P + TC, cy, 'left', 700, 13.5);
      if (o.r) {
        const from = P + TC + x.measureText(o.l).width + 6;
        txt('~', DW, cy, 'left', 600, 11);
        date(o.r.slice(1), DR, cy);
        for (let dx = DW - 6; dx >= from; dx -= 4) x.fillRect(dx - 0.7, cy - 0.7, 1.4, 1.4);
      }
    } else if (o.k === 'ev') {
      if (o.keep) dayLab(o.tm, cy, o.now ? 800 : 600, 11);
      else txt(o.tm, P, cy, 'left', o.now ? 800 : 600, 11);
      if (o.lite) {
        box(P + TC + sh, cy, o.box);
        txt(o.l, P + TC + sh + BT, cy, 'left', 400, 12);
      } else {
        txt(o.l, P + TC, cy, 'left', 700, o.z || 13.5);
        if (o.r) {
          const tw = o.l ? x.measureText(o.l).width + 6 : 0;
          txt(o.r, W - P, cy, 'right', 600, 11);
          const rw = x.measureText(o.r).width;
          for (let dx = P + TC + tw; dx <= W - P - rw - 6; dx += 4)
            x.fillRect(dx - 0.7, cy - 0.7, 1.4, 1.4);
        }
      }
    } else if (o.k === 'evc') {
      txt(o.l, P + TC + (o.lite ? sh + BT : 0), cy, 'left', o.lite ? 400 : 700, o.lite ? 12 : 13.5);
    } else if (o.k === 'td') {
      box(P + TC + sh, cy, o.done);
      txt(o.l, P + TC + sh + BT, cy, 'left', 400, 12);
    } else if (o.k === 'tdc') {
      txt(o.l, P + TC + sh + BT, cy, 'left', 400, 12);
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
        box(X, cy, it.done);
        txL(it.l, X + BT + BN, cy, 400, TZ);
      });
    } else if (o.k === 'wc') {
      txL(o.l, P + o.off + BT + BN, cy, 400, TZ);
    } else if (o.k === 'pb') {
      if (o.wide) {
        bar(P, y + 2, W - P * 2, 7, o.p);
      } else {
        const lw = o.lw || 40;
        dayLab(o.lab, cy, o.b ? 800 : 500, 11.5);
        txt(o.r, W - P, cy, 'right', 600, 11);
        bar(P + lw, cy - 3.5, W - P * 2 - lw - 38, 7, o.p);
      }
    } else if (o.k === 'hr') {
      x.save();
      x.setLineDash(o.c === '-' ? [3, 2.5] : []);
      /* '-' 점선, '_' 실선 한 줄, '=' 겹줄 */ hl(P, W - P, o.c === '=' ? cy - 1.5 : cy);
      if (o.c === '=') hl(P, W - P, cy + 1.5);
      x.restore();
    } else if (o.k === 'clk') drawClockC(x, P, y, CS);
    else if (o.k === 'cal') {
      /* 한달 기록 달력(월요일 시작): 한 날은 크게, 나머지는 작게, 오늘은 테두리 동그라미. 가운데는 화면(mStamp)처럼 획이 몰린 만큼 시각 보정 */
      const cw = (W - P * 2) / 7,
        lead = calLead(o),
        big = Math.min(16, cw * 0.6);
      [1, 2, 3, 4, 5, 6, 0].forEach((w, i) => mid0(WD[w], P + cw * i + cw / 2, y + 6, 600, 9.5));
      for (let dd = 1; dd <= calDays(o); dd++) {
        const j = lead + dd - 1,
          X = P + cw * (j % 7) + cw / 2,
          Y = y + 16 + CW * Math.floor(j / 7) + CW / 2,
          k = ymd(new Date(o.y, o.m, dd)),
          z = o.on.has(k) ? big : 8.5,
          t = String(dd);
        numAt(t, X - mInk(t, 500, F).g * M_MASS * z, Y + (DH * z) / 2, 500, z, 0.5);
        if (k !== T) continue;
        x.beginPath();
        x.arc(X, Y, Math.min(12.3, cw / 2 - 0.8), 0, Math.PI * 2);
        x.stroke();
      }
    } else if (o.k === 'sml') {
      /* 왼쪽 큰 숫자(화면과 같은 모양), 오른쪽 목록. 고른 줄만 굵게. 목록 앞은 가장 넓은 30을 기준으로 늘 같은 자리 */
      const q = BN_Z / 1000,
        lx = P + bigLay(30).w * q + (W - P * 2) * 0.09,
        b0 = y + (SL + DH * SZ) / 2,
        nw = yhInk('30', SZ, 800).w + 8;
      x.save();
      x.translate(P, b0 + SL * 2);
      x.scale(q, q);
      let at = 0;
      bigLay(o.n).p.forEach(([X, d]) => {
        x.translate(X - at, 0);
        at = X;
        x.fill(new Path2D(d));
      });
      x.restore();
      o.its.forEach((r, i) => {
        const w = r.b ? 800 : 500,
          l = cutW(r.l, W - P - lx - nw, w, SZ);
        x.font = fnt(w, SZ);
        x.textAlign = 'left';
        x.fillText(l, lx - yhInk(l, SZ, w).l, b0 + SL * i);
        numAt(String(r.n), W - P, b0 + SL * i, w, SZ, 1);
      });
    }
    else if (o.k === 'pcal') {
      /* 요일·날짜 숫자·일정 이름(하루·긴 일정)은 보이는 부분의 왼쪽 끝을 같은 자리(칸 왼쪽에서 PN)에. 한 자리도 두 자리도 같음 */
      const cw = (W - P * 2) / 7,
        mark = (q, i, Y, w) => mid0(q, P + cw * i + PN, Y, w, 9.5, 1);
      [1, 2, 3, 4, 5, 6, 0].forEach((w, i) => mark(WD[w], i, y + 6, 600));
      let yy = y + 16;
      o.weeks.forEach((wk, wi) => {
        /* 감열은 검정만 찍힘: 주 사이 선은 회색 대신 검정 점선, 2점 굵기(0.25mm)쯤. 긴 일정 테두리(실선)와 헷갈리지 않게 */
        x.save();
        x.lineWidth = 1.3;
        if (wi) x.setLineDash([2, 2.5]); /* 요일 밑은 실선, 주 사이는 점선 */
        hl(P, W - P, yy);
        x.restore();
        wk.days.forEach((k, i) => k && mark(String(+k.slice(8)), i, yy + 7.5, k === T ? 900 : 700));
        wk.rs.forEach(r => {
          /* 긴 일정 테두리 : 감열 점 1개 굵기. 점 사이에 걸치면 흐려져 감열에서 끊기므로
             선은 점 한가운데에 맞추고, 둥근 끝은 조금 굵게(1.5점) 그려 끊기지 않게 */
          const nd = sc > 2 ? 2 : 1 /* 감열(약 8점/mm)은 1점, A4(300dpi)는 2점 = 둘 다 0.12~0.17mm */,
            d1 = nd / sc,
            sn = v => (Math.floor(v * sc) + (nd % 2 ? 0.5 : 0)) / sc,
            X0 = sn(P + cw * r.a + (r.cl ? 0 : PX)),
            X1 = sn(P + cw * (r.b + 1) - (r.cr ? 0 : PR)),
            Y = sn(yy + PD + r.l * PB + 0.5),
            hh = sn(yy + PD + r.l * PB + 0.5 + PB - 2.5) - Y,
            rr = hh / 2;
          x.save();
          x.lineWidth = d1;
          x.beginPath();
          x.moveTo(X0 + (r.cl ? 0 : rr), Y);
          x.lineTo(X1 - (r.cr ? 0 : rr), Y);
          x.moveTo(X0 + (r.cl ? 0 : rr), Y + hh);
          x.lineTo(X1 - (r.cr ? 0 : rr), Y + hh);
          if (r.cr) (x.moveTo(X1, Y), x.lineTo(X1, Y)); /* 이어지는 쪽은 열어 둠 */
          x.stroke();
          x.lineWidth = d1 * 1.5;
          x.beginPath();
          if (!r.cr) x.arc(X1 - rr, Y + rr, rr, -Math.PI / 2, Math.PI / 2);
          if (!r.cl) (x.moveTo(X0 + rr, Y + hh), x.arc(X0 + rr, Y + rr, rr, Math.PI / 2, Math.PI * 1.5));
          x.stroke();
          x.restore();
          if (r.nm === 'in') txL(r.t, P + cw * r.a + PN, Y + hh / 2, 700, PZ);
          else if (r.nm === 'out') txL(r.t, P + cw * (r.b + 1) + PN, Y + hh / 2, 700, PZ);
        });
        wk.lines.forEach((ls, i) => ls.forEach(l => txL(l.l, P + cw * i + PN, yy + PD + l.y + PL / 2, l.b ? 700 : 500, l.z || PZ)));
        yy += wk.h;
      });
    }
    else if (o.k === 'fc') {
      /* 고리 선과 글자는 보이는 부분의 가운데를 종이 가운데에. 종이 위에서 선까지와 새해 인사에서 종이 밑까지(36)를 같게 */
      const q = FK * 0.2607;
      x.save();
      x.translate(W / 2, FK * 53.9);
      x.scale(q, q);
      x.translate(0, -41.5);
      x.lineWidth = 18.69;
      x.lineCap = x.lineJoin = 'round';
      x.stroke(new Path2D(FC_LINE));
      x.restore();
      o.ls.forEach((l, i) => mid0(l, W / 2, FK * (108.3 + 36 * i), 700, FK * 26));
      mid0(o.hi, W / 2, FK * (108.3 + 36 * o.ls.length), 500, FK * 20);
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
    }
    y += h;
  });
  cv._brk = brk;
  /* 색은 검정·흰색만 사용. 이미지는 고해상도로 만들어 프린터 앱이 줄여도 글자가 매끈함 */
  return cv;
}
/* 타임라인·한 일 정리에 쓸 그날 기록(수면으로 적은 일정은 뺌) */
function dayData() {
  const evs = items
    .filter(i => i.date === sel && i.type === 'ev' && !(slp.mode !== 'off' && isSleepEv(i)))
    .sort((a, b) => a.start - b.start);
  const tds = items.filter(i => i.date === sel && i.type === 'td').sort(tdTime),
    ids = new Set(evs.map(e => e.id));
  return { evs, tds, loose: tds.filter(t => !t.parent || !ids.has(t.parent)) };
}
/* 출력 규격: 53mm · 58mm(384점) · 80mm(576점) 감열 / A4는 300dpi에 58mm 폭으로 잘라 여러 단 배치 */
/* 감열 용지별 실제 찍히는 폭(mm). 58·80은 일반 감열 프린터 기준(48mm·72mm).
   53은 53mm 라벨 프린터(300dpi 기기 기준 전체 폭. 실물로 재면 고칠 값) */
const ROLL = { 53: 53, 58: 48, 80: 72 };
const rollMM = () => ROLL[paper] || 48;
/* 그림 안쪽 양옆 여백(논리 px). 53mm 라벨 프린터는 앱이 여백을 따로 두므로 거의 없앰(약 0.8mm). 나머지는 12 */
const rollPad = () => (paper === '53' ? 4 : 12);
const DEF_PAPER = LANG === 'en' ? 'letter' : 'a4';
let paper = getPref('daytl.rcz2') || DEF_PAPER;
const isSheet = () => paper === 'a4' || paper === 'letter'; /* 낱장 용지(A4·US Letter): 오려 붙이는 방식 */
let wkMode = getPref('daytl.rwk') === 'bar' ? 'bar' : 'list'; /* 처음은 목록, 막대를 고른 적이 있으면 그대로 */
/* 한달 첫 쪽 영수증: rcPlan = 첫 쪽 단추로 열었을 때, 모양은 목록(처음)·달력, 고른 것은 기억 */
let rcPlan = false,
  mPlanForm = getPref('daytl.rmp') === 'cal' ? 'cal' : 'list';
/* 한 해 영수증: rcYear = 쿼터 캘린더 창의 단추로 열었을 때, 모양은 그림(처음)·목록, 고른 것은 기억.
   rcPrn = 화면에 보이는 그림 대신 저장·인쇄할 그림(감열지에 맞게 돌린 것) */
let rcYear = false,
  yrForm = getPref('daytl.ryf') === 'list' ? 'list' : 'pic',
  rcPrn = [];
let printForm = ['flow', 'review'].includes(getPref('daytl.rcf')) ? getPref('daytl.rcf') : 'rc';
/* 다이어리 크기: 띠 한 줄의 최대 길이(mm). 페이지 세로(A5 210·B6 182·A6 148)에서 위아래 여백·제본·모서리를 빼고 약 3cm 짧게 */
/* w: 띠 폭(mm). 페이지 가로(A5 148·B6 128·A6 105)에 비례. 글씨 크기는 그대로, 폭만 좁아져 줄바꿈이 늘어남 */
const DIARY = {
  a5: { h: 180, w: 58, n: 'A5' },
  b6: { h: 155, w: 52, n: 'B6' },
  a6: { h: 120, w: 46, n: 'A6' }
};
let diary = DIARY[getPref('daytl.rdi')] ? getPref('daytl.rdi') : 'a5';
/* 인쇄 글씨 크기: 실제 종이 폭은 그대로 두고 논리 폭을 넓혀 그려서 글씨·간격을 PRINT_SCALE 배로 */
const PRINT_SCALE = 0.96; /* 인쇄 글씨 배율(1 = 원래 크기). 글씨 크기를 바꾸려면 여기 */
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
/* A4 모아 찍기: 영수증 창에서 고른 날들(하루·시계 화면, 세 모양 모두, 낱장 용지). 창을 열 때마다 보던 날 하나로 시작.
   그리는 동안만 sel을 바꿨다 되돌림 */
let pickDays = [sel],
  pickMo = sel.slice(0, 8) + '01';
const PICK_MAX = 9; /* 한 번에 고르는 날은 모두 합쳐 9일까지(A5 폭이면 A4 세 장) */
const forDates = (ds, fn) => {
  const keep = sel,
    out = [];
  try {
    ds.forEach(d => {
      sel = d;
      out.push(fn());
    });
  } finally {
    sel = keep;
  }
  return out;
};
/* 하루 한 줄: 날마다 세로 한 줄, 원래 크기. 낱장 세로에 들어가는 만큼(보통 3줄)씩 한 장.
   줄은 종이 끝까지 이어지고(아래는 빈칸) 세로로만 자름. 종이 세로보다 긴 날만 그 날을 줄임. 한 장에 날이 적으면 가운데로.
   날이 많아도 메모리가 넘치지 않게 한 장씩: 그 장의 날만 그리고(draw), 장을 PNG 글(data URL)로 바꾼 뒤 캔버스를 바로 놓아 줌.
   돌려주는 것은 장마다의 data URL(캔버스 아님) */
function a4Days(ds, draw) {
  const DPI = 300 / 25.4,
    colW = Math.round(DIARY[diary].w * DPI),
    M = Math.round(10 * DPI),
    G = Math.round(6 * DPI),
    [PW, PH] = paper === 'letter' ? [2550, 3300] : [2480, 3508],
    per = Math.max(1, Math.floor((PW - 2 * M + G) / (colW + G))),
    out = [],
    free = c => ((c.width = 0), (c.height = 0)); /* 아이폰 사파리는 크기를 0으로 해야 캔버스 메모리를 바로 돌려받음 */
  let minS = 1;
  const pg = document.createElement('canvas');
  pg.width = PW;
  pg.height = PH;
  const x = pg.getContext('2d');
  for (let i = 0; i < ds.length; i += per) {
    const grp = forDates(ds.slice(i, i + per), draw);
    x.fillStyle = '#fff';
    x.fillRect(0, 0, PW, PH);
    const x0 = Math.round((PW - (grp.length * colW + (grp.length - 1) * G)) / 2);
    grp.forEach((c, j) => {
      const s = Math.min(1, (PH - 2 * M) / c.height),
        w = Math.round(colW * s),
        ho = Math.round(c.height * s),
        X = x0 + j * (colW + G) + Math.round((colW - w) / 2);
      minS = Math.min(minS, s);
      x.drawImage(c, X, M, w, ho);
      free(c);
    });
    /* 자르는 선: 줄 사이 세로 점선만, 종이 위에서 아래 끝까지. 띠 아래는 빈칸으로 이어짐 */
    x.save();
    x.strokeStyle = '#000';
    x.lineWidth = 2;
    x.setLineDash([14, 10]);
    for (let j = 0; j <= grp.length; j++) {
      const L = Math.round(x0 + j * (colW + G) - G / 2);
      x.beginPath();
      x.moveTo(L, 0);
      x.lineTo(L, PH);
      x.stroke();
    }
    x.restore();
    out.push(pg.toDataURL('image/png'));
  }
  free(pg);
  out._o = 'portrait';
  out._s = minS;
  return out;
}
const dayHint = cvs =>
  cvs._s < 0.995
    ? _t('{0}장 · {1} · 점선대로 오리기', cvs.length, _t('{0}%까지 줄임', Math.floor(cvs._s * 100)))
    : _t('{0}장 · 점선대로 오리기', cvs.length);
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
/* A4 방향 안내: 인쇄 창이 방향 설정을 무시하는 폰도 있어서 눈에 띄게 */
const oriNote = () => {
  const o = $('rzOri');
  o.title = _t('인쇄 창에서 이 방향을 고르세요');
  o.hidden = !isSheet();
  if (isSheet()) o.textContent = _t(a4Orient === 'portrait' ? '세로로 인쇄' : '가로로 인쇄');
};
function showReceipt() {
  const dayish = !rcFc && (view === 'day' || view === 'clock'),
    fm = dayish ? printForm : 'rc',
    a4 = isSheet(),
    multi = dayish && a4,
    ds = multi ? pickDays : [sel];
  $('rfmW').hidden = !dayish;
  $('rwkW').hidden = view !== 'week';
  $('rdpW').hidden = !multi;
  if (multi) renderPick();
  $('rdiW').hidden = !a4;
  const plan = view === 'month' && rcPlan;
  $('rmpW').hidden = !plan && !rcYear;
  document.querySelectorAll('#rmp button').forEach(b => {
    b.hidden = b.dataset.p === (rcYear ? 'cal' : 'pic');
    b.setAttribute('aria-pressed', b.dataset.p === (rcYear ? yrForm : mPlanForm));
  });
  const pr = (id, k, v) =>
    document
      .querySelectorAll(`#${id} button`)
      .forEach(b => b.setAttribute('aria-pressed', b.dataset[k] === String(v)));
  pr('rfm', 'f', fm);
  pr('rwk', 'w', wkMode);
  pr('rsz', 'z', paper);
  pr('rdi', 'd', diary);
  $('rcT').textContent = _t(rcFc ? '포춘쿠키' : fm === 'flow' ? '타임라인' : fm === 'review' ? '한 일 정리' : '영수증');
  const days = ds.length > 1 ? _t('{0}일 · ', ds.length) : '';
  const wide = rcYear && yrForm === 'pic';
  $('rcw').innerHTML = ''; /* 그리다 멈추면(메모리 부족 등) 앞의 그림이 인쇄·저장되지 않게 먼저 비움 */
  let cvs;
  rcPrn = [];
  if (wide && a4) {
    /* 한 해 그림: 낱장에는 돌리지 않고 다이어리 조각 두 배 폭(116·104·92mm)으로 */
    const w = Math.round((DIARY[diary].w * 2 * 300) / 25.4),
      H = Math.round((DIARY[diary].h * 300) / 25.4),
      cs = yearH((H / w) * YH.L, w / YH.L, true);
    cvs = packA4(
      cs.map(c => ({ src: c, off: 0, h: c.height, w, ho: c.height })),
      Math.round((10 * 300) / 25.4),
      Math.round((6 * 300) / 25.4)
    );
    a4Orient = cvs._o;
    $('rzHint').textContent = _t('{0}장 · {1} · 점선대로 오리기', cvs.length, _t('그대로'));
  } else if (wide) {
    const W = Math.round((240 * rollMM()) / 48 / PRINT_SCALE);
    cvs = yearH(W, (rollMM() * 24) / W);
    rcPrn = cvs.map(c => turn90(c).toDataURL('image/png'));
    $('rzHint').textContent = _t('{0}mm 용지 폭에 맞춤', paper);
  } else if (fm !== 'rc') {
    /* 실제 인쇄 폭: A4는 영수증과 같은 5.8cm(300dpi), 감열은 찍히는 폭 1mm당 24px(58→1152px, 53→1272px, 80→1728px). 글씨는 PRINT_SCALE 배 */
    const dw = DIARY[diary].w,
      PW = Math.round((a4 ? (240 * dw) / 58 : (240 * rollMM()) / 48) / PRINT_SCALE),
      OUT = a4 ? Math.round((dw * 300) / 25.4) : rollMM() * 24;
    const draw = () => drawReceipt(PW, OUT / PW, null, fm);
    if (a4) {
      cvs = a4Days(ds, draw);
      a4Orient = cvs._o;
      $('rzHint').textContent = days + dayHint(cvs);
    } else {
      cvs = forDates(ds, draw);
      $('rzHint').textContent = days + _t('{0}mm 용지 폭에 맞춤', paper);
    }
  } else {
    const dw = DIARY[diary].w,
      W = a4 ? Math.round((RW58 * dw) / 58) : Math.round((240 * rollMM()) / 48 / PRINT_SCALE),
      sc = a4 ? Math.round((dw * 300) / 25.4) / W : (rollMM() * 24) / W;
    const draw = () => drawReceipt(W, sc);
    if (multi) {
      cvs = a4Days(ds, draw);
      a4Orient = cvs._o;
      $('rzHint').textContent = days + dayHint(cvs);
    } else if (a4) {
      cvs = a4Pages(forDates(ds, draw));
      a4Orient = cvs._o;
      $('rzHint').textContent = rcFc
        ? dayHint(cvs)
        : days + _t('{0}장 · {1}cm씩 나눔 · 점선대로 오리기', cvs.length, DIARY[diary].h / 10);
    } else {
      cvs = forDates(ds, draw);
      $('rzHint').textContent = days + _t('{0}mm 용지 폭에 맞춤', paper);
    }
  }
  $('rcw').classList.toggle('a4', a4);
  $('rcw').classList.toggle('wide', wide && !a4);
  $('rcw').innerHTML = cvs
    .map(
      (c, i) =>
        `<img src="${typeof c === 'string' ? c : c.toDataURL('image/png')}" alt="${rcFc ? `${_t(fcPick()).replace('\n', ' ')} ${FC_HI}` : _t('{0} 이미지 {1}', $('rcT').textContent, i + 1)}">`
    )
    .join('');
  oriNote();
}
/* 날짜 고르기(작은 월 달력): 한 번 누르면 그날이 켜지고 다시 누르면 꺼짐(보통 버튼 click이라 키보드·화면 낭독기도 같음). 적어도 하루, 많아야 9일(PICK_MAX).
   끌어서 고르기는 뺌(아이폰에서 창을 스크롤하려다 날이 골라져서). 달력 위에서도 창이 그대로 스크롤됨 */
function renderPick() {
  const m0 = pd(pickMo),
    lead = (m0.getDay() + 6) % 7,
    last = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
  $('rdpH').textContent = D_.ym(m0.getFullYear(), m0.getMonth()); /* 흰 달력과 같은 표기 */
  $('rdpWd').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => `<b>${WDS[i]}</b>`).join('');
  let h = '<i></i>'.repeat(lead);
  const full = pickDays.length >= PICK_MAX; /* 다 채우면 안 고른 날은 연하게, 눌러도 안 켜짐(켜진 날을 끄면 다시 고를 수 있음) */
  for (let d = 1; d <= last; d++) {
    const k = pickMo.slice(0, 8) + String(d).padStart(2, '0'),
      on = pickDays.includes(k);
    h += `<button type="button" data-d="${k}" aria-pressed="${on}"${full && !on ? ' aria-disabled="true"' : ''}><span><em>${d}</em></span></button>`;
  }
  $('rdp').innerHTML = h;
  pickAlign();
}
/* 숫자 자리 맞춤(한달 도장 달력과 같은 방법): 숫자의 그려진 모양을 재서(mInk) 가로는 그 칸 요일 글자의 가운데, 세로는 원 한가운데에.
   원도 요일 글자 가운데로 옮김. 달 이름 앞은 첫 요일 글자 앞에(흰 달력과 같음). 창이 안 보일 때는 잴 수 없어 그냥 둠 */
function pickAlign() {
  const hs = [...$('rdpWd').children],
    es = [...$('rdp').querySelectorAll('em')];
  if (!hs.length || !es.length || !$('rdp').getClientRects().length) return;
  const rg = document.createRange(),
    box = e => (rg.selectNodeContents(e), rg.getBoundingClientRect()),
    hf = getComputedStyle(hs[0]),
    hz = parseFloat(hf.fontSize),
    hk = e => mInk(e.textContent, hf.fontWeight, hf.fontFamily);
  /* 요일 글자의 그려진 모양을 칸 가운데로. 숫자·원도 같은 칸 가운데로 */
  hs.forEach(e => (e.style.translate = ''));
  const cx = hs.map(e => {
      const r = e.getBoundingClientRect();
      return (r.left + r.right) / 2;
    }),
    tt = $('rdpH'),
    tf = getComputedStyle(tt);
  tt.parentNode.style.setProperty('--ti', '0px');
  /* 달 이름의 그려진 앞을 첫 요일 글자의 그려진 앞에 */
  const hl = box(hs[0]).left + (hk(hs[0]).l - hk(hs[0]).o) * hz,
    tl = box(tt).left + mInk(tt.textContent, tf.fontWeight, tf.fontFamily).l * parseFloat(tf.fontSize);
  tt.parentNode.style.setProperty('--ti', `${(hl - tl).toFixed(2)}px`);
  hs.forEach(e => (e.style.translate = `${(-hk(e).o * hz).toFixed(2)}px 0`));
  const f = getComputedStyle(es[0]),
    z = parseFloat(f.fontSize),
    lead = $('rdp').querySelectorAll('i').length;
  es.forEach(e => ((e.style.translate = ''), (e.parentNode.style.translate = '')));
  const t0 = box(es[0]).top,
    up = mBase(f) - mInk('0', f.fontWeight, f.fontFamily).h * z,
    c0 = es[0].parentNode.getBoundingClientRect(),
    dy = (c0.top + c0.bottom) / 2 - (t0 + up); /* 숫자 가운데를 원 가운데로(모든 날 같음) */
  es.forEach((e, i) => {
    const s = e.parentNode,
      c = s.getBoundingClientRect(),
      dx = cx[(lead + i) % 7] - (c.left + c.right) / 2,
      r = box(e),
      o = (r.left + r.right) / 2 + mInk(e.textContent, f.fontWeight, f.fontFamily).o * z - (c.left + c.right) / 2;
    s.style.translate = `${dx.toFixed(2)}px 0`;
    e.style.translate = `${(-o).toFixed(2)}px ${dy.toFixed(2)}px`;
  });
}
$('rdp').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  const d = b.dataset.d;
  if (pickDays.includes(d)) {
    if (pickDays.length > 1) pickDays = pickDays.filter(k => k !== d);
  } else if (pickDays.length < PICK_MAX) pickDays = [...pickDays, d].sort();
  else return;
  showReceipt();
  $('rdp').querySelector(`[data-d="${d}"]`)?.focus(); /* 다시 그려도 누른 칸에 초점 */
});
$('rdpW').addEventListener('click', e => {
  const b = e.target.closest('.mcn');
  if (!b) return;
  const d = pd(pickMo);
  d.setMonth(d.getMonth() + +b.dataset.m);
  pickMo = ymd(d);
  renderPick();
});
$('rwk').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  wkMode = b.dataset.w;
  setPref('daytl.rwk', wkMode);
  showReceipt();
});
$('rfm').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  printForm = b.dataset.f;
  setPref('daytl.rcf', printForm);
  showReceipt();
});
$('rmp').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (rcYear) yrForm = b.dataset.p === 'pic' ? 'pic' : 'list';
  else mPlanForm = b.dataset.p === 'cal' ? 'cal' : 'list';
  setPref(rcYear ? 'daytl.ryf' : 'daytl.rmp', rcYear ? yrForm : mPlanForm);
  showReceipt();
});
$('rdi').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  diary = b.dataset.d;
  setPref('daytl.rdi', diary);
  showReceipt();
});
$('rsz').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  paper = b.dataset.z;
  setPref('daytl.rcz2', paper);
  showReceipt();
});
/* 영수증 창 열기 */
const rcOpen = () => {
  $('rcSheet').showModal();
  fontReady().then(showReceipt);
};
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
    const rb = e.target.closest('.rcb');
    rcFc = false;
    rcPlan = view === 'month' && rb.dataset.rk === 'plan'; /* 한달 첫 쪽 단추만 중요 일정 영수증 */
    rcYear = rb.dataset.rk === 'year';
    pickDays = [sel];
    pickMo = sel.slice(0, 8) + '01';
    rcOpen();
  }
});
$('rcClose').onclick = () => $('rcSheet').close();
