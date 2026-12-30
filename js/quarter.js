/* semsem — 쿼터 캘린더: 한 해를 분기로 보는 창. 파일 지도·저장 모양·시험하는 법은 DEVELOP.md
   여는 곳: 한달 화면의 큰 제목 "○년 ○월"(#qcMid). 한달 위로 뜨고, 닫으면 보던 달 그대로
   첫 쪽 = 1~12월 세로 축에 항목마다 세로선(빈 점 = 시작, 꽉 찬 점 = 마감), 옆으로 넘기면 분기 네 쪽
   반복하거나 날짜를 직접 여러 개 고른 항목은 선 대신 점선에 꽉 찬 점 여러 개. 점·선·글씨 모두 검정
   데이터: qcal(js/core.js) = [{ id, n 이름, s 시작, e 마감(없으면 ''), m 메모, r 몇 달마다(반복할 때만), c 색 번호(지금은 안 그림) }]. 해를 넘기면 걸친 해마다 다 보임.
     직접 고른 날짜와 날마다 적은 메모는 딸린 항목으로 저장(js/core.js qcTree). 이 파일에서 g = 그 묶음
     선의 차례 = qcal에서 머리들의 차례(아래 "선의 차례"). 새로 적은 것은 정렬에 맞는 자리에 끼우고, 꾹 눌러 끌면 그 자리로 옮김
     일정·할 일과 따로 저장되고, 하루·주간·한달 달력이나 그 영수증에는 안 나옴. 이 창의 영수증은 js/print.js(rcYear) */
const QC_MAX = 12 /* 한 해에 적을 수 있는 개수(그 해 화면에 보이는 것을 셈. 해를 넘기는 것은 걸친 해마다 하나). 백업을 합쳐 넘친 것은 그대로 보여 주고 더 적기만 막음 */,
  QC_N = 14 /* 이름 글자 수 */,
  QC_DAYS = 24 /* 한 항목에서 한 해에 직접 고를 수 있는 날 */,
  QC_DM = 40 /* 날마다 적는 메모 글자 수 */,
  QC_TOP = 7.6 /* 세로 축: 1월 1일 자리(%) */,
  QC_LEN = 91.4 /* 1월 1일~12월 31일 길이(%) */,
  QC_OUT = 1; /* 앞뒤 해로 이어지는 선이 축 끝을 넘는 길이(%). 위아래 같게 */
let qcY = 0 /* 보는 해 */,
  qcPg = 0 /* 보는 쪽: 0 한 해, 1~4 분기 */,
  qcSel = '' /* 말풍선이 떠 있는 점: 항목|날짜 */,
  qcEd = null; /* 고치는 항목(null이면 새 항목) */
const qcMd = d => `${+d.slice(5, 7)}/${+d.slice(8)}`,
  qcYr = d => +d.slice(0, 4),
  /* 직접 고른 날들(두 날 이상일 때만). 첫 날은 머리의 시작 날 */
  qcPicks = (x, g = qcTree().get(x)) => {
    const L = g?.d.length && !x.r && !x.e ? [...new Set([x.s, ...g.d.map(k => k.s)])].sort() : [];
    return L.length > 1 ? L : null;
  },
  qcMany = (x, g) => !!x.r || !!qcPicks(x, g),
  /* 반복하는 날들: 시작한 날부터 r달마다 마감(없으면 그 해 12월 31일)까지. 없는 날짜(2월 31일)는 그달 마지막 날 */
  qcDots = (x, g) => {
    if (!x.r) return qcPicks(x, g) || [];
    const [y, m, d] = x.s.split('-').map(Number),
      to = x.e || `${y}-12-31`,
      out = [];
    for (let k = m - 1; ; k += x.r) {
      const Y = y + Math.floor(k / 12),
        M = (k % 12) + 1,
        t = `${Y}-${p2(M)}-${p2(Math.min(d, new Date(Y, M, 0).getDate()))}`;
      if (t > to) return out;
      out.push(t);
    }
  },
  /* 그 해에 보일 점들. pre·post = 앞 해에서 이어짐·다음 해로 이어짐(점 없이 선이 축 끝을 조금 넘음) */
  /* 그날에만 적은 메모. 옛 버전에서 고른 날 하나에 따로 적은 메모도 읽음 */
  qcMemo = (x, d, g = qcTree().get(x)) => g?.m.find(k => k.s === d)?.m || g?.d.find(k => k.s === d)?.m || '',
  qcSee = (x, y = qcY, g = qcTree().get(x)) => {
    const all = qcMany(x, g) ? qcDots(x, g) : x.e ? [x.s, x.e] : [x.s];
    return { ds: all.filter(d => qcYr(d) === y), pre: qcYr(all[0]) < y, post: qcYr(all[all.length - 1]) > y };
  },
  qcList = (y = qcY) =>
    [...qcTree()]
      .filter(([x, g]) => {
        const v = qcSee(x, y, g);
        return v.ds.length || (!qcMany(x, g) && v.pre && v.post);
      })
      .map(([x]) => x),
  /* 보는 해가 아닌 날짜에는 해를 붙임 */
  qcMdY = d => (qcYr(d) === qcY ? '' : `${qcYr(d)}/`) + qcMd(d),
  qcEvery = n => (n === 1 ? _t('매달') : _t('{0}달마다', n)),
  /* 말풍선 둘째 줄: 하고 있는 것은 며칠째, 시작 전이거나 끝난 것은 시작 – 마감 */
  qcWhen = (x, d) =>
    qcMany(x)
      ? `${qcMd(d)} · ${x.r ? qcEvery(x.r) : _t('직접')}`
      : !x.e
        ? qcMd(x.s)
        : T >= x.s && T <= x.e
          ? _t('{0} 시작 · {1}일째', qcMdY(x.s), Math.round((pd(T) - pd(x.s)) / 864e5) + 1)
          : `${qcMdY(x.s)} – ${qcMdY(x.e)}`,
  /* 그해 안에서 날짜의 세로 자리(%). 윤년이면 366일로 나눔 */
  qcPos = d => {
    const a = new Date(qcY, 0, 1),
      f = (pd(d) - a) / (new Date(qcY, 11, 31) - a);
    return +(QC_TOP + Math.max(0, Math.min(1, f)) * QC_LEN).toFixed(2);
  },
  /* 세로로 쓰는 이름: 글자마다 한 줄씩 쌓음. 브라우저의 세로쓰기(writing-mode)는 띄어쓰기 길이가 저마다 달라 글자가 겹칠 수 있어 안 씀.
     두 자리까지의 숫자는 한 줄에, 띄어쓰기(여러 개여도)는 정해 둔 빈칸 하나, 긴 소리표·줄표·괄호는 눕혀서, 작은 가나·일본어 쉼표는 오른쪽 위로 */
  qcSeg = window.Intl?.Segmenter ? new Intl.Segmenter() : null,
  qcChars = t => (qcSeg ? [...qcSeg.segment(t)].map(g => g.segment) : Array.from(t)),
  qcTall = t =>
    (
      String(t)
        .trim()
        .match(/\s+|\d+|[^\s\d]+/g) || []
    )
      .flatMap(p => (/^\s/.test(p) ? [' '] : /^\d{1,2}$/.test(p) ? [p] : qcChars(p)))
      .map(c => {
        if (c === ' ') return '<i class="qsp"> </i>';
        const k = /^\d\d$/.test(c)
          ? ' q2'
          : /^[ー〜～~–—―\-…()[\]{}<>（）［］「」『』【】〈〉《》]$/.test(c)
            ? ' qro'
            : /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]$/.test(c)
              ? ' qsk'
              : /^[、。，．]$/.test(c)
                ? ' qpu'
                : /\p{Extended_Pictographic}|\p{RI}/u.test(c)
                  ? ' qem'
                  : '';
        return `<i class="qg${k}">${esc(c)}</i>`;
      })
      .join('');
/* ---------- 선의 차례 ----------
   따로 저장하는 값 없이 qcal의 차례가 곧 선의 차례. 하나를 옮길 때 다른 것끼리의 차례(다른 해 것도)는 그대로 */
const qcEnd = (x, g = qcTree().get(x)) => (qcMany(x, g) ? qcDots(x, g).at(-1) : '') || x.e || x.s,
  /* 기본 정렬: 먼저 시작하는 것이 왼쪽, 같은 날이면 긴 것 먼저 */
  qcCmp = G => {
    const E = new Map([...G].map(([x, g]) => [x, qcEnd(x, g)])),
      c = (a, b) => (a < b ? -1 : +(a > b));
    return (a, b) => c(a.s, b.s) || c(E.get(b), E.get(a));
  };
/* x를 y 바로 앞(after면 뒤)으로 */
function qcMove(x, y, after) {
  if (!y || x === y) return;
  qcal = qcal.filter(k => k !== x);
  qcal.splice(qcal.indexOf(y) + (after ? 1 : 0), 0, x);
}
/* 새로 적었거나 시작 날이 바뀐 항목들을 정렬에 맞는 자리로. 같은 해에 보일 수 있는 것끼리만 견줌.
   끌어서 섞어 둔 차례에서는 앞뒤가 어긋나는 것이 가장 적은 자리(같으면 오른쪽) */
const qcNear = G => {
  const cmp = qcCmp(G),
    Y = new Map([...G].map(([x, g]) => [x, [qcYr(x.s), qcYr(qcEnd(x, g))]]));
  /* 머리 차례 H에서 [x와 같은 해에 보일 수 있는 것들, 그 가운데 x의 자리] */
  return (H, x) => {
    const [a, b] = Y.get(x),
      L = H.filter(k => k !== x && Y.get(k)[0] <= b && Y.get(k)[1] >= a);
    return [L, ordGap(L, k => cmp(k, x))];
  };
};
/* 목록 A에서 번호가 ids인 것들을 제자리에 넣은 새 목록 */
function qcSpot(A, ids) {
  const G = qcTree(A),
    near = qcNear(G),
    H = [...G.keys()].filter(k => !ids.includes(k.id));
  ids.forEach(i => {
    const x = A.find(k => k.id === i);
    if (!G.has(x)) return;
    const [L, at] = near(H, x);
    if (!L.length) return H.push(x);
    const y = L[Math.max(at, 1) - 1],
      put = Q => Q.splice(Q.indexOf(y) + (at > 0 ? 1 : 0), 0, x);
    A = A.filter(k => k !== x);
    put(A);
    put(H);
  });
  return A;
}
const qcPlace = (...xs) => (qcal = qcSpot(qcal, xs.map(x => x.id)));
/* x가 정렬에 맞는 자리에 서 있는지(손으로 옮기지 않았는지) */
const qcFits = (A, x, G = qcTree(A)) => {
  const H = [...G.keys()],
    [L, at] = qcNear(G)(H, x);
  return H.slice(0, H.indexOf(x)).filter(k => L.includes(k)).length === at;
};
/* 모두 정렬대로 */
function qcSortAll() {
  const G = qcTree();
  qcal = [...[...G.keys()].sort(qcCmp(G)), ...qcal.filter(x => !G.has(x))];
}
/* 적은 순서로 두던 때부터 쓰던 기기는 처음 켤 때 한 번만 시작 날짜순으로. 했다는 표시(semsem.qo)를 못 남기면 안 함(켤 때마다 옮긴 순서를 덮지 않게) */
function qcSortOnce() {
  if (getPref('semsem.qo')) return;
  setPref('semsem.qo', '1');
  if (getPref('semsem.qo') !== '1' || qcSorted([...qcTree().keys()])) return;
  qcSortAll();
  if (!save()) setPref('semsem.qo', '');
}
/* 처음 여는 해: 12월에 이번 달을 보다가 열면 다음 해, 그 밖에는 보던 달의 해 (m은 0부터) */
const qcFirst = (y, m) => (m === 11 && T.slice(0, 7) === `${y}-12` ? y + 1 : y);
/* 한달 큰 제목 (js/views.js renderMonth) */
const qcMid = (y, m) =>
  `<button type="button" id="qcMid" aria-haspopup="dialog" aria-label="${D_.ym(y, m)}, ${_t('{0} 쿼터 캘린더 열기', qcFirst(y, m))}">${D_.ym(y, m)}</button>`;
function qcYear(L) {
  const G = qcTree(),
    ax = [...Array(12)]
      .map((_, m) => `<span style="top:${qcPos(`${qcY}-${p2(m + 1)}-01`)}%">${m + 1}</span>`)
      .join(''),
    hit = (x, d) =>
      `<button type="button" class="qh" data-q="${esc(x.id)}" data-d="${d}" style="top:${qcPos(d)}%" aria-label="${esc(x.n)} ${mevMd(d)}"></button>`,
    dot = (d, c) => `<i class="qd${c}" data-d="${d}" style="top:${qcPos(d)}%"></i>`,
    ln = x => {
      const { ds, pre, post } = qcSee(x, qcY, G.get(x)),
        many = qcMany(x, G.get(x)),
        a = pre ? QC_TOP - QC_OUT : qcPos(ds[0]),
        b = post ? QC_TOP + QC_LEN + QC_OUT : qcPos(ds[ds.length - 1]),
        s = ds[0] || x.s /* 이름을 누르면 말풍선이 뜰 점 */;
      return `<div class="qln">${
        b > a ? `<i class="qb${many ? ' rp' : ''}" style="top:${a}%;height:${(b - a).toFixed(2)}%"></i>` : ''
      }${ds.map(d => dot(d, many ? ' on rp' : x.e && d === x.s ? '' : ' on')).join('')}<span class="qnv" data-q="${esc(x.id)}" data-d="${s}" aria-hidden="true" style="top:calc(${pre ? QC_TOP : a}% + 3px)">${qcTall(x.n)}</span>${ds.map(d => hit(x, d)).join('')}</div>`;
    };
  return `<div class="qpl" style="--n:${Math.max(L.length, 1)}"><div class="qax" aria-hidden="true">${ax}</div><div class="qdv"></div>${
    T.slice(0, 4) === String(qcY) ? `<div class="qtd" style="top:${qcPos(T)}%"></div>` : ''
  }${L.map(ln).join('')}</div>${L.length ? '' : `<p class="q0">${_t('+ 눌러 첫 항목 추가')}</p>`}`;
}
function qcQuarter(q, L) {
  const ms = [1, 2, 3].map(i => q * 3 + i),
    qs = `${qcY}-${p2(ms[0])}-01`,
    qe = `${qcY}-${p2(ms[2])}-${new Date(qcY, ms[2], 0).getDate()}`,
    d0 = pd(qs),
    len = pd(qe) - d0,
    X = d =>
      +(7.6 + ((pd(d) - d0) / len) * 80.4).toFixed(
        2
      ) /* 왼쪽 7.6%는 앞 분기에서 이어진 선, 오른쪽 12%는 마감 날짜 글씨 자리 */,
    end = x => x.e || x.s,
    G = qcTree(),
    many = x => qcMany(x, G.get(x));
  const inQ = d => d >= qs && d <= qe,
    dates = x => (many(x) ? qcDots(x, G.get(x)) : [end(x)]).filter(inQ); /* 이 분기에 끝나는 날. 반복이면 이 분기의 날 모두 */
  const rows = L.filter(x => (many(x) ? dates(x).length : end(x) >= qs && x.s <= qe)) /* 이 분기에 없는 항목은 줄을 안 씀 */
    .map(x => {
      const ds = dates(x),
        rp = many(x),
        a = rp ? X(ds[0]) : x.s >= qs ? X(x.s) : 0,
        b = ds.length ? X(ds[ds.length - 1]) : 100,
        /* 이름은 시작 점에서 시작하고, 오른쪽이 모자랄 때만(가장 좁은 폭 284px 기준) 끝에 맞춤 */
        at =
          a + [...x.n].reduce((n, c) => n + (c > '\u2e80' ? 11 : 7.5), 0) / 2.84 > 100
            ? 'right:0;text-align:right'
            : `left:${a}%`;
      return `<div class="qr">${
        rp || !x.e ? '' : `<i class="qb" style="left:${a}%;width:${(b - a).toFixed(2)}%"></i>`
      }${!rp && x.e && x.s >= qs ? `<i class="qd" style="left:${a}%"></i>` : ''}${ds
        .map(
          d =>
            `<i class="qd on${rp ? ' rp' : ''}" style="left:${X(d)}%"></i><time style="left:calc(${X(d)}% + 8px)">${qcMd(d)}</time>`
        )
        .join(
          ''
        )}<button type="button" data-q="${esc(x.id)}" data-d="${rp ? ds[0] : x.s}" data-w="r" style="${at}">${esc(x.n)}</button>${
        rp
          ? ds
              .map(
                d =>
                  `<button type="button" class="qrh" data-q="${esc(x.id)}" data-d="${d}" data-w="r" style="left:${X(d)}%" aria-label="${esc(x.n)} ${mevMd(d)}"></button>`
              )
              .join('')
          : ''
      }</div>`;
    })
    .join('');
  const due = L.flatMap(x => dates(x).map(d => [d, x]))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([d, x]) => {
      /* 반복은 그날 말풍선(그날 메모를 적는 곳)을, 그 밖에는 고치는 창을 엶. 메모는 그날 것이 먼저 */
      const m = qcMemo(x, d, G.get(x)) || x.m;
      return `<button type="button" ${many(x) ? `data-q="${esc(x.id)}" data-d="${d}" data-w="r"` : `data-qe="${esc(x.id)}"`}><i></i><time>${qcMd(d)}</time><span>${esc(x.n)}${m ? `<small>${esc(m)}</small>` : ''}</span></button>`;
    })
    .join('');
  const at = m => X(`${qcY}-${p2(m)}-01`);
  return `<div class="qm" aria-hidden="true">${ms.map(m => `<span style="left:${at(m)}%">${D_.mon(m - 1)}</span>`).join('')}</div><div class="qrs">${
    /* 빈 분기는 안내 글이 선에 걸리지 않게 달 세로선을 안 그림 */
    rows ? ms.map(m => `<u style="left:${at(m)}%"></u>`).join('') + rows : `<p class="qno">${_t('이 분기에 없음')}</p>`
  }</div><div class="ql"><h3>${_t('이번 분기 마감')}</h3>${due || `<p>${_t('없음')}</p>`}</div>`;
}

/* ---------- 뜨는 창: 큰 해 숫자, +, 닫기 / 다섯 쪽 / 밑에 점 ---------- */
const qcW = document.createElement('dialog');
qcW.id = 'qcSheet';
qcW.className = 'sheet qw';
qcW.tabIndex = -1; /* 열리면 버튼이 아니라 창 자체가 포커스를 받음(버튼에 테두리가 뜨지 않게) */
qcW.innerHTML =
  '<div class="qgb"><div class="grab"></div></div><div id="qcIn"></div><div class="qpop" id="qcPop" hidden></div><i class="qring" id="qcRing" hidden></i><div class="mundo" id="qcSay" role="status" hidden></div>';
document.body.appendChild(qcW);
const qcPop = $('qcPop'),
  qcRing = $('qcRing');
/* 세로 이름은 9.5px. 항목이 많거나 화면이 좁아 칸이 모자랄 때만 줄고, 선은 칸 왼쪽에서 20px(좁으면 그만큼 왼쪽).
   축 밑으로 나가면 그만큼만 위로. 점과 선은 그대로 */
const qcFit = () => {
  const pl = qcW.querySelector('.qpl'),
    w = pl?.querySelector('.qln')?.clientWidth;
  if (!w) return;
  const f = Math.max(8, Math.min(9.5, (w - 11.3) / 0.92));
  pl.style.setProperty('--f', `${f.toFixed(1)}px`);
  pl.style.setProperty('--x', `${Math.max(f + 6.1, Math.min(20, w - 4.5)).toFixed(1)}px`);
  pl.querySelectorAll('.qnv').forEach(s => {
    s.style.marginTop = '';
    const o = s.getBoundingClientRect().bottom - pl.getBoundingClientRect().bottom;
    if (o > 0) s.style.marginTop = `${-Math.ceil(o + 1)}px`;
  });
};
addEventListener('resize', () => {
  if (!qcW.open) return;
  qcHide();
  qcFit();
  const pg = qcW.querySelector('.qpg');
  pg.scrollLeft = qcPg * pg.clientWidth; /* 화면을 돌려도 보던 쪽 그대로 */
});
document.fonts?.ready.then(qcFit);
function qcRender() {
  const L = qcList(),
    nms = [_t('한 해'), ...[1, 2, 3, 4].map(n => _t('{0}분기', n))];
  qcHide();
  qcW.setAttribute('aria-label', _t('{0} 쿼터 캘린더', qcY));
  $('qcIn').innerHTML =
    `<div class="qhd"><h2><button type="button" id="qcYb" aria-haspopup="dialog" aria-label="${qcY}, ${_t('해 고르기')}">${qcY}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button></h2><span><button type="button" id="qcAdd" aria-label="${_t('추가')}"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.75v12.5M3.75 10h12.5"/></svg></button>${RCB().replace('class="rcb"', 'class="rcb" data-rk="year"')}<button type="button" class="lk" id="qcCl">${_t('닫기')}</button></span></div><div class="qpg">${[
      qcYear(L),
      ...[0, 1, 2, 3].map(q => qcQuarter(q, L))
    ]
      .map((h, i) => `<div class="qpp" aria-label="${nms[i]}">${h}</div>`)
      .join('')}</div><div class="mdots" role="tablist">${nms
      .map(
        (t, i) =>
          `<button type="button" role="tab" data-qp="${i}" aria-label="${t}" aria-selected="${qcPg === i}"></button>`
      )
      .join('')}</div>`;
  qcFit();
  const pg = qcW.querySelector('.qpg');
  pg.scrollLeft = qcPg * pg.clientWidth;
  pg.addEventListener(
    'scroll',
    () => {
      qcHide();
      clearTimeout(qcOp?.tm); /* 쪽이 밀리는 중이면 꾹 누르기 아님 */
      qcOp = null;
      const i = Math.round(pg.scrollLeft / pg.clientWidth);
      if (i === qcPg || !qcW.open) return;
      qcPg = i;
      qcW.querySelectorAll('[data-qp]').forEach(b => b.setAttribute('aria-selected', +b.dataset.qp === i));
    },
    { passive: true }
  );
}
function qcGo(y) {
  mevHalfClose(); /* 그날 창이 떠 있으면 먼저 닫음 */
  qcY = y;
  qcPg = 0;
  qcW.style.transform = '';
  qcW.showModal();
  qcRender();
  qcW.focus({ preventScroll: true });
}
$('mon').addEventListener('click', e => e.target.closest('#qcMid') && qcGo(qcFirst(pd(sel).getFullYear(), pd(sel).getMonth())));
/* 닫으면 그려 둔 글도 비움(모두 지우기 뒤에 화면 뒤에 남지 않게) */
qcW.addEventListener('close', () => {
  if (qcW.open) return;
  qcHide();
  qcOrdEnd(false);
  $('qcIn').innerHTML = '';
  $('qcSay').hidden = true;
});
/* 손잡이나 맨 윗줄을 끌어내리면 닫힘 */
{
  let y0 = null,
    d = 0;
  qcW.addEventListener(
    'touchstart',
    e => {
      if (!e.target.closest('.qgb, .qhd') || e.target.closest('button')) return;
      y0 = e.touches[0].clientY;
      d = 0;
    },
    { passive: true }
  );
  qcW.addEventListener(
    'touchmove',
    e => {
      if (y0 == null) return;
      d = Math.max(0, e.touches[0].clientY - y0);
      qcHide();
      qcW.style.transition = 'none';
      qcW.style.transform = `translateY(${d}px)`;
      e.preventDefault();
    },
    { passive: false }
  );
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    const t = mCalm() ? 0 : 200;
    qcW.style.transition = `transform ${t}ms ease-out`;
    qcW.style.transform = d < 90 ? '' : 'translateY(100%)';
    if (d >= 90)
      setTimeout(() => {
        qcW.close();
        qcW.style.transition = qcW.style.transform = '';
      }, t);
  };
  qcW.addEventListener('touchend', end);
  qcW.addEventListener('touchcancel', end);
}
let qcSayT = 0;
function qcSay(t, B = []) {
  $('qcSay').innerHTML = `<span>${esc(t)}</span>${B.map(([k, n]) => `<button type="button" data-qo="${k}">${n}</button>`).join('')}`;
  $('qcSay').hidden = false;
  clearTimeout(qcSayT);
  qcSayT = setTimeout(() => ($('qcSay').hidden = true), B.length ? 4000 : 2500);
}

/* ---------- 점이나 세로 이름을 누르면 이름·날짜·메모, 한 번 더 누르면 닫힘, 말풍선을 누르면 고치기 ---------- */
function qcHide() {
  qcDmEnd();
  qcPop.hidden = qcRing.hidden = true;
  qcPop.innerHTML = '';
  qcSel = '';
}
function qcTap(x, el) {
  if (!x) return;
  const d = el.dataset.d,
    key = `${x.id}|${d}`;
  if (qcSel === key) return qcHide();
  qcSel = key;
  qcPop.innerHTML = `<div><b>${esc(x.n)}</b><span>${qcWhen(x, d)}</span></div>${x.m ? `<p>${esc(x.m)}</p>` : ''}`;
  qcPop.classList.toggle('dm', qcMany(x));
  if (qcMany(x)) qcDmIn(x, d);
  qcPop.hidden = false;
  qcPop.style.left = qcPop.style.top = 0; /* 먼저 있던 자리에 눌려 폭이 좁게 재어지지 않게 */
  const row = el.dataset.w === 'r',
    ln = el.closest('.qln'),
    r = (row ? el : ln.querySelector(`.qd[data-d="${d}"]`) || ln.querySelector('.qnv')).getBoundingClientRect(),
    cx = row ? r.left : r.left + r.width / 2,
    cy = r.top + r.height / 2,
    w = qcPop.offsetWidth,
    h = qcPop.offsetHeight,
    cl = (v, a, b) => Math.max(a, Math.min(b, v));
  let side = 1,
    left = cx,
    top = r.bottom + 14 + h > innerHeight - 10 ? r.top - h - 8 : r.bottom + 14;
  if (!row) {
    /* 점 오른쪽 → 왼쪽 → 위 → 아래 → 이름 위 중 화면에 들어가고 자기 점·이름을 안 가리는 첫 자리 */
    const n = ln.querySelector('.qnv').getBoundingClientRect(),
      y = cl(cy - h / 2, 60, innerHeight - h - 44),
      mid = cl(cx - w / 2, 10, innerWidth - w - 10),
      over = (a, b, q) => a < q.right && a + w > q.left && b < q.bottom && b + h > q.top,
      at = [
        [cx + 36, y],
        [cx - 36 - w, y],
        [mid, cy - 14 - h],
        [mid, Math.max(n.bottom, cy) + 14],
        [mid, Math.min(n.top, cy) - 14 - h]
      ],
      i = at.findIndex(
        ([a, b]) =>
          a >= 10 &&
          a + w <= innerWidth - 10 &&
          b >= 60 &&
          b + h <= innerHeight - 10 &&
          !over(a, b, n) &&
          !over(a, b, r)
      );
    [left, top] = at[Math.max(0, i)];
    if (i === 1 || cx + 24 > innerWidth) side = -1;
  }
  qcPop.style.left = `${cl(left, 10, innerWidth - w - 10)}px`;
  qcPop.style.top = `${top}px`;
  if (qcDm && !row && top + h < cy) qcDm.b = top + h; /* 점 위에 뜬 말풍선은 글이 늘면 위로 자람(점을 안 가리게) */
  qcRing.hidden = row;
  /* 누른 표시: 점 옆, 말풍선 쪽에 동그라미. 왼쪽이면 이름을 비켜서 */
  qcRing.style.left = `${cx + (side > 0 ? 11 : -29)}px`;
  qcRing.style.top = `${cy - 6}px`;
}
/* 손가락이 닿은 자리. 칸이 좁으면 브라우저가 옆 항목의 점으로 끌어다 누르기도 해서, 닿은 자리의 항목을 씀 */
let qcAt = null;
qcW.addEventListener(
  'pointerdown',
  e => {
    qcAt = [e.clientX, e.clientY];
    qcNoTap = false; /* 끌고 난 뒤의 누르기만 삼킴. 새로 누른 것은 바로 됨 */
  },
  true
);
qcW.addEventListener('click', e => {
  const by = id => qcal.find(x => x.id === id);
  if (e.target === qcW || e.target.closest('#qcCl')) return qcW.close();
  if (e.target.closest('.qdm')) return;
  const qo = e.target.closest('[data-qo]');
  if (qo) return qcOrdTo(qo.dataset.qo);
  if (e.target.closest('#qcYb')) return qcYears(e.target.closest('#qcYb'));
  if (e.target.closest('#qcPop')) {
    const x = by(qcSel.split('|')[0]);
    qcHide();
    return x && qcEdit(x);
  }
  const dp = e.target.closest('[data-qp]');
  if (dp) {
    const pg = qcW.querySelector('.qpg');
    return pg.scrollTo({ left: +dp.dataset.qp * pg.clientWidth, behavior: mCalm() ? 'auto' : 'smooth' });
  }
  const at = e.detail && qcAt && document.elementFromPoint(...qcAt)?.closest('[data-q]'),
    b = at || e.target.closest('[data-q]');
  if (b) return qcTap(by(b.dataset.q), b);
  qcHide();
  const l = e.target.closest('[data-qe]');
  if (l) return qcEdit(by(l.dataset.qe));
  if (e.target.closest('#qcAdd')) return qcList().length >= QC_MAX ? qcSay(_t('{0}개까지', QC_MAX)) : qcEdit(null);
});

/* ---------- 차례 바꾸기: 이름이나 선을 0.3초 꾹 누르고 옆으로 끌기 ----------
   끄는 선은 손가락을 따라오고, 나머지는 옅어지며 비켜 줌. 놓일 자리는 연한 회색 칸. 그냥 옆으로 밀면 쪽 넘기기, 짧게 누르면 말풍선 그대로 */
let qcOp = null /* 누르고 기다리는 중 { x, y, tm } */,
  qcO = null /* 끄는 중 { ls 줄들, i 잡은 줄, to 놓일 차례, x 잡은 곳, w 한 칸 폭, bar 놓일 자리 } */,
  qcNoTap = false;
/* 손가락에서 가장 가까운 이름이나 선(16px 안) */
function qcGrab(x, y) {
  let on = null,
    min = 16;
  qcW.querySelectorAll('.qln').forEach(l => {
    const n = l.querySelector('.qnv').getBoundingClientRect(),
      R = [...l.querySelectorAll('.qb, .qd')].map(e => e.getBoundingClientRect()),
      far = (r, k) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - k - y, 0, y - r.bottom - k)),
      d = Math.min(far(n, 6), ...R.map(r => far(r, 6)));
    if (d < min) [on, min] = [l, d];
  });
  return on;
}
function qcOrdDown(e, x, y) {
  clearTimeout(qcOp?.tm);
  qcOp = null;
  if (qcO || qcPg || qcDm?.on || !e.target.closest('.qpl')) return;
  const l = qcGrab(x, y);
  if (!l) return;
  qcOp = { x, y };
  qcOp.tm = setTimeout(() => {
    const ls = [...qcW.querySelectorAll('.qln')],
      i = ls.indexOf(l);
    qcOp = null;
    if (i < 0 || ls.length < 2 || !qcW.open) return;
    qcHide();
    qcNoTap = true;
    navigator.vibrate?.(10);
    const bar = document.createElement('i');
    bar.className = 'qto';
    bar.style.gridColumn = i + 3;
    l.parentNode.prepend(bar);
    l.parentNode.classList.add('qdr');
    l.classList.add('lift');
    qcO = { ls, i, to: i, x, w: l.getBoundingClientRect().width, bar };
  }, M_HOLD);
}
function qcOrdMove(x, y) {
  if (qcOp && Math.hypot(x - qcOp.x, y - qcOp.y) > 10) {
    clearTimeout(qcOp.tm);
    qcOp = null;
  }
  if (!qcO) return;
  const { ls, i, w } = qcO,
    dx = Math.max(-(i + 0.4) * w, Math.min((ls.length - 0.6 - i) * w, x - qcO.x)),
    to = Math.max(0, Math.min(ls.length - 1, Math.round(i + dx / w)));
  qcO.to = to;
  qcO.bar.style.transform = `translateX(${(to - i) * w}px)`;
  ls.forEach((l, j) => {
    l.style.transform = j === i ? `translateX(${dx.toFixed(1)}px)` : j > i && j <= to ? `translateX(${-w}px)` : j < i && j >= to ? `translateX(${w}px)` : '';
  });
}
function qcOrdEnd(ok) {
  clearTimeout(qcOp?.tm);
  qcOp = null;
  if (!qcO) return;
  const { ls, i, to, w, bar } = qcO,
    id = l => l.querySelector('.qnv').dataset.q,
    pl = bar.parentNode,
    go = ok && to !== i,
    by = l => qcal.find(k => k.id === id(l));
  qcO = null;
  setTimeout(() => (qcNoTap = false), 400);
  /* 차례는 바로 저장하고, 그림은 빈자리로 미끄러져 들어간 다음 새로 그림(같은 자리라 튀지 않음) */
  ls[i].classList.add('drop');
  if (go) ls[i].style.transform = `translateX(${(to - i) * w}px)`;
  else ls.forEach(l => (l.style.transform = ''));
  pl.classList.remove('qdr');
  if (go) {
    tabGet();
    const x = by(ls[i]),
      y = by(ls[to]),
      was = qcal.map(k => k.id);
    if (x && y) {
      qcMove(x, y, to > i);
      /* 되돌리기: 이 하나만, 이번에 넘어온 것들만 다시 넘어감. 다른 것과의 앞뒤는 되돌리는 때의 것 그대로 */
      const k = x.id,
        a = ordRel(was, k),
        b = ordRel(qcal.map(x => x.id), k);
      qcOrdDone(_t('옮김'), now => {
        const c = ordRel(now, k);
        return now.includes(k) ? ordPut(now, k, x => (a(x) * b(x) < 0 ? a(x) : c(x))) : now;
      });
    }
  }
  setTimeout(() => qcW.open && pl.isConnected && qcRender(), mCalm() ? 0 : 180);
}
/* 차례를 바꾼 뒤 4초 동안 밑에: 되돌리기는 여기서 옮긴 것만 전 자리로(그사이 적은 것과 다른 탭이 옮긴 것은 그대로), 날짜순은 보는 해를 시작 날짜순으로.
   back = 지금 차례(id 목록)를 받아 되돌린 차례를 돌려주는 것 */
let qcBack = null;
const qcSorted = (L = qcList(), cmp = qcCmp(qcTree())) => L.every((x, i) => !i || cmp(L[i - 1], x) <= 0);
function qcOrdDone(t, back) {
  if (!save()) return qcSay(_t('저장 안 됨'));
  qcBack = back;
  qcSay(t, [['undo', _t('되돌리기')], ...(qcSorted() ? [] : [['date', _t('날짜순')]])]);
}
function qcOrdTo(k) {
  tabGet();
  const now = qcal.map(x => x.id),
    old = new Map([...qcW.querySelectorAll('.qln')].map(l => [l.querySelector('.qnv').dataset.q, l.offsetLeft]));
  $('qcSay').hidden = true;
  if (k === 'date') {
    /* 보는 해의 항목이 있던 자리 안에서만 바꿈 */
    const L = qcList(),
      S = [...L].sort(qcCmp(qcTree()));
    qcal = qcal.map(x => (L.includes(x) ? S.shift() : x));
    const set = qcal.map(x => x.id);
    qcOrdDone(_t('날짜순'), cur => ordMix(set, set, now, cur, true)[0]);
  } else {
    const R = new Map(qcBack(now).map((i, n) => [i, n]));
    qcal = [...qcal].sort((a, b) => R.get(a.id) - R.get(b.id));
    if (!save()) qcSay(_t('저장 안 됨'));
  }
  qcRender();
  if (!mCalm())
    qcW.querySelectorAll('.qln').forEach(l => {
      const d = old.get(l.querySelector('.qnv').dataset.q) - l.offsetLeft;
      if (d) l.animate?.([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
    });
}
/* 아이폰: 손가락은 터치 이벤트로 받음(포인터는 화면이 밀리기 시작하면 끊김) */
qcW.addEventListener('pointerdown', e => e.pointerType !== 'touch' && e.isPrimary && e.button === 0 && qcOrdDown(e, e.clientX, e.clientY));
document.addEventListener('pointermove', e => e.pointerType !== 'touch' && qcOrdMove(e.clientX, e.clientY));
document.addEventListener('pointerup', e => e.pointerType !== 'touch' && qcOrdEnd(true));
document.addEventListener('pointercancel', e => e.pointerType !== 'touch' && qcOrdEnd(false));
qcW.addEventListener(
  'touchstart',
  e => {
    const t = e.touches[0];
    if (e.touches.length > 1) return qcOrdEnd(false);
    qcOrdDown(e, t.clientX, t.clientY);
  },
  { passive: true }
);
qcW.addEventListener(
  'touchmove',
  e => {
    if (qcO && e.cancelable) e.preventDefault(); /* 끄는 동안 쪽이 안 넘어가게 */
    if (qcOp || qcO) qcOrdMove(e.touches[0].clientX, e.touches[0].clientY);
  },
  { passive: false }
);
qcW.addEventListener('touchend', () => qcOrdEnd(true));
qcW.addEventListener('touchcancel', () => qcOrdEnd(false));
qcW.addEventListener('contextmenu', e => e.target.closest('.qpl') && e.preventDefault());
qcW.addEventListener(
  'click',
  e => {
    if (!qcNoTap || e.target.closest('#qcSay')) return;
    e.stopPropagation();
    e.preventDefault();
  },
  true
);
addEventListener('resize', () => qcOrdEnd(false));

/* ---------- 날마다 적는 메모: 반복하는 점의 말풍선 맨 밑이 적는 칸 ----------
   칸 밖을 누르거나 자판을 내리면 저장. 글을 다 지우거나 ×를 누르면 그날 메모가 없어짐
   자판이 뜨면 그래프·말풍선·누른 표시가 같은 만큼 함께 올라가서 점과 말풍선 사이가 그대로임(창은 안 움직임) */
let qcDm = null /* { x 항목, d 날짜, el 적는 칸, on 적는 중, b 밑을 붙잡아 둘 자리 } */,
  qcUp = 0; /* 자판 때문에 올라간 길이 */
function qcDmMove(n, ease) {
  qcUp = n;
  [qcW.querySelector('.qpg'), qcPop, qcRing].forEach(e => {
    if (!e) return;
    e.style.transition = ease && !mCalm() ? 'translate 220ms cubic-bezier(.2,.8,.3,1)' : 'none';
    e.style.translate = n ? `0 ${-n}px` : '';
  });
}
function qcDmIn(x, d) {
  qcPop.firstElementChild.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>');
  qcPop.insertAdjacentHTML(
    'beforeend',
    `<label class="qdm"><textarea rows="1" maxlength="${QC_DM}" enterkeyhint="done" autocomplete="off" placeholder="${_t('이날 메모')}" aria-label="${_t('이날 메모')}">${esc(qcMemo(x, d))}</textarea><button type="button" aria-label="${_t('이날 메모 지우기')}">×</button></label>`
  );
  const el = qcPop.querySelector('textarea'),
    fit = () => {
      el.style.height = 'auto';
      const h = el.scrollHeight;
      el.style.height = `${h}px`;
      el.style.marginBottom = `${-h * 0.25}px`; /* 0.75배로 그린 만큼(styles.css .qdm) */
      el.nextElementSibling.hidden = !el.value;
      if (qcDm?.b) qcPop.style.top = `${qcDm.b - qcPop.offsetHeight}px`;
    };
  qcDm = { x, d, el };
  qcPop.hidden = false; /* 높이를 재려고 먼저 보임 */
  fit();
  el.addEventListener('input', () => {
    if (el.value.includes('\n')) el.value = el.value.replace(/\s*\n\s*/g, ' ');
    fit();
    if (qcUp) qcDmFit();
  });
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    el.blur();
  });
  el.addEventListener('focus', () => qcDm && (qcDm.on = true));
  el.addEventListener('blur', () => {
    if (qcDm?.el !== el) return;
    qcDm.on = false;
    qcDmSave();
    setTimeout(() => qcDm?.on || (qcUp && qcDmMove(0, true)), 60);
  });
  el.nextElementSibling.addEventListener('click', e => {
    e.preventDefault();
    el.value = '';
    fit();
    if (document.activeElement !== el) qcDmSave();
  });
}
function qcDmSave() {
  const { d, el } = qcDm,
    x = qcal.find(q => q.id === qcDm.x.id),
    g = x && qcTree().get(x),
    t = el.value.trim();
  if (!g || t === qcMemo(x, d, g)) return;
  const m = g.m.filter(k => k.s === d);
  g.d.forEach(k => k.s === d && (k.m = ''));
  if (t && m[0]) m.shift().m = t;
  else if (t) qcal.push({ id: `${g.k}.m.${d}`, n: x.n, s: d, e: '', m: t, c: x.c });
  if (m.length) qcal = qcal.filter(k => !m.includes(k));
  if (!save()) qcSay(_t('저장 안 됨'));
  /* 분기 쪽 밑 목록만 새로 그림(말풍선은 그대로) */
  const L = qcList(),
    b = document.createElement('div');
  qcW.querySelectorAll('.qpp .ql').forEach((q, i) => {
    b.innerHTML = qcQuarter(i, L);
    q.replaceWith(b.querySelector('.ql'));
  });
}
function qcDmEnd() {
  if (!qcDm) return;
  if (qcDm.on) qcDm.el.blur();
  qcDmSave();
  qcDm = null;
  if (qcUp) qcDmMove(0);
}
/* 말풍선 밑이 자판 위로 오게(글이 세 줄까지 늘 자리까지). 한 번 올라가면 적는 동안 안 내려감 */
function qcDmFit() {
  if (!qcDm?.el.isConnected) return;
  if (vvTop() > 0.5) vvBack(qcW);
  const H = layH(),
    vh = Math.min(H, vvH() || H),
    top = H - vh > 40 ? vvTop() + vh : H - Math.min(kbGuess(), H - 236),
    more = qcDm.b ? 0 : Math.max(0, 3 - Math.round(qcDm.el.offsetHeight / 24)) * 18,
    n = qcPop.getBoundingClientRect().bottom + more - (top - 12);
  if (H - vh > 40) kbLast = H - vh;
  if (n > 0.5) qcDmMove(Math.round(qcUp + n));
}
/* 초점이 가기 전에 js/views.js의 kbSet이 부름 */
qcW._kbOn = on => {
  if (!on || !qcDm) return;
  if (!qcDm.on) qcW._un = true;
  qcDmFit();
  clearTimeout(qcW._dmT);
  /* 화면 자판이 안 뜨면(붙여 쓰는 자판) 제자리로 */
  if (window.top === window) qcW._dmT = setTimeout(() => qcUp && layH() - vvH() <= 40 && qcDmMove(0, true), 1050);
};
window.visualViewport?.addEventListener('resize', () => qcDm?.on && qcDmFit());
{
  /* 적는 중에 밖을 누르면 적기만 끝냄: 말풍선이 남아 적힌 것이 보임. 맨 윗줄 버튼은 바로 됨 */
  let was = false;
  qcW.addEventListener('pointerdown', e => (was = !!qcDm?.on && !e.target.closest('.qdm, .qhd button')), true);
  qcW.addEventListener(
    'click',
    e => {
      if (!was) return;
      was = false;
      e.stopPropagation();
      e.preventDefault();
      if (qcDm?.on) qcDm.el.blur();
    },
    true
  );
}

/* ---------- 고르는 목록 말풍선: 해 고르기와 적는 창의 반복 ---------- */
const qcMn = document.createElement('dialog');
qcMn.id = 'qcMenu';
qcMn.className = 'dpk menu';
qcMn.tabIndex = -1;
document.body.appendChild(qcMn);
let qcMo = null; /* { at 누른 곳, on 고르면 부를 것, put 자리 잡기 } */
/* L = [[값, 글, 위에 선]], cur 지금 값. up이면 누른 곳 밑에(꼬리가 위), 아니면 위에 */
function qcMenu(at, L, cur, on, label, up) {
  qcMn.innerHTML = `<div>${L.map(
    ([v, t, ln]) =>
      `<button type="button" data-v="${v}" aria-pressed="${v === cur}"${ln ? ' class="ln"' : ''}>${t}${v === cur ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>`
  ).join('')}</div>`;
  qcMn.classList.toggle('up', !!up);
  qcMn.setAttribute('aria-label', label);
  at.setAttribute('aria-expanded', 'true');
  qcMn.showModal();
  qcMn.focus({ preventScroll: true });
  const put = () => {
    const r = at.getBoundingClientRect(),
      q = document.createRange();
    if (!qcMn.open) return;
    if (up) {
      /* 글자 앞을 누른 글자 앞에 맞춤 */
      q.selectNodeContents(at.firstChild);
      const n = q.getBoundingClientRect();
      qcMn.style.left = `${n.left - 12}px`;
      qcMn.style.top = `${r.bottom + 2}px`;
      qcMn.style.setProperty('--tx', `${n.width / 2 + 12}px`);
    } else {
      qcMn.style.left = `${r.left}px`;
      qcMn.style.top = `${Math.max(8, r.top - 9 - qcMn.offsetHeight)}px`;
      qcMn.style.setProperty('--tx', '24px');
    }
  };
  qcMo = { at, on, put };
  /* 창이 올라오거나 자판이 내려가며 움직이는 동안 따라감 */
  const t0 = performance.now(),
    go = () => {
      if (!qcMn.open || qcMo?.at !== at) return;
      put();
      if (performance.now() - t0 < 700) requestAnimationFrame(go);
    };
  go();
  if (!mCalm()) qcMn.animate?.([{ opacity: 0, translate: `0 ${up ? -6 : 6}px` }, { opacity: 1, translate: '0 0' }], { duration: 160, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
addEventListener('resize', () => qcMo?.put());
qcMn.addEventListener('close', () => {
  if (qcMn.open) return; /* 닫자마자 다시 열었으면 새 것을 비우지 않음 */
  qcMo?.at.removeAttribute('aria-expanded');
  qcMo = null;
  qcMn.innerHTML = '';
});
qcMn.addEventListener('click', e => {
  const b = e.target.closest('[data-v]');
  if (!b) return e.target === qcMn && qcMn.close();
  const on = qcMo.on;
  qcMn.close();
  on(b.dataset.v);
});
qcMn.addEventListener('keydown', e => {
  const n = { ArrowUp: -1, ArrowDown: 1 }[e.key],
    L = [...qcMn.querySelectorAll('button')],
    i = L.indexOf(document.activeElement);
  if (!n) return;
  e.preventDefault();
  (i < 0 ? qcMn.querySelector('[aria-pressed=true]') || L[0] : L[i + n])?.focus();
});
/* 해 고르기: 오늘 처음 열리는 해의 한 해 전부터 다섯 해. 그 밖의 해에 적어 둔 것이 있거나 그 해를 보고 있으면
   그 해까지 줄이 늘고, 상자는 다섯 줄 반 높이에서 안쪽이 넘겨짐 */
function qcYears(at) {
  qcHide();
  const a = qcFirst(qcYr(T), +T.slice(5, 7) - 1) - 1,
    ys = [...qcTree()].flatMap(([x, g]) => (qcMany(x, g) ? qcDots(x, g) : [x.s, x.e || x.s]).map(qcYr)),
    lo = Math.max(2000, ys.reduce((m, y) => Math.min(m, y), Math.min(a, qcY))),
    hi = Math.min(2099, ys.reduce((m, y) => Math.max(m, y), Math.max(a + 4, qcY)));
  qcMenu(
    at,
    [...Array(hi - lo + 1)].map((_, i) => [String(lo + i), lo + i]),
    String(qcY),
    y => {
      if (+y === qcY) return;
      qcY = +y;
      $('qcSay').hidden = true;
      qcRender(); /* 보던 쪽은 그대로 */
    },
    _t('해 고르기'),
    true
  );
  const L = qcMn.firstChild,
    on = L.querySelector('[aria-pressed=true]');
  L.scrollTop = qcY >= a && qcY <= a + 4 ? (a - lo) * on.offsetHeight : on.offsetTop - on.offsetHeight * 2;
}

/* ---------- 적기·고치기 창 ---------- */
const qcD = document.createElement('dialog');
qcD.id = 'qcForm';
qcD.className = 'sheet qsh';
qcD.tabIndex = -1; /* 위와 같음. 자판도 바로 안 올라옴 */
document.body.appendChild(qcD);
let qcPk = null /* 직접 고른 날들(다른 반복이면 null) */,
  qcE0 = ''; /* 직접 고르기 전의 마감: 다른 반복으로 돌아가면 되살림 */
function qcEdit(x) {
  qcEd = x ? x.id : null;
  qcPk = x && !x.r ? qcPicks(x) : null;
  qcE0 = '';
  const day = (k, l, v, clr) =>
    `<div class="qfc"><button type="button" class="qfb" data-dp="${k}" aria-haspopup="dialog"><span>${l}</span><b></b></button><input type="hidden" name="${k}" value="${v}">${
      clr ? `<button type="button" id="qcNoE" aria-label="${_t('마감 비우기')}">×</button>` : ''
    }</div>`;
  qcD.setAttribute('aria-label', _t(x ? '항목' : '새 항목'));
  qcD.innerHTML = `<div class="grab"></div><form novalidate><div class="sh-head">${
    x ? `<button type="button" class="lk" id="qcDel">${_t('삭제')}</button>` : '<span></span>'
  }<button type="button" class="lk" id="qcX">${_t('닫기')}</button></div><input class="qfi big" name="n" maxlength="${QC_N}" autocomplete="off" placeholder="${_t('항목 이름')}" aria-label="${_t('항목 이름')}" value="${esc(x ? x.n : '')}"><div class="qfd">${day('s', _t('시작'), x ? x.s : '')}${day('e', _t('마감'), x ? x.e : '', true)}</div><div class="qfc"><button type="button" class="qfb" id="qcRp" aria-haspopup="dialog"><span>${_t('반복')}</span><b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button><input type="hidden" name="r" value="${(x && x.r) || 0}"></div><textarea class="qfi" name="m" rows="2" maxlength="80" placeholder="${_t('메모')}" aria-label="${_t('메모')}">${esc(x ? x.m : '')}</textarea><p class="qer" role="alert" hidden></p><button type="submit" class="btn pri qok">${_t('저장')}</button></form>`;
  qcDays();
  qcD.showModal();
  qcD.focus({ preventScroll: true });
}
/* 시작·마감·반복 칸에 고른 것을 보임. 직접 고르면 시작·마감은 첫 날과 끝 날 */
function qcDays() {
  const F = qcD.querySelector('form').elements,
    rb = $('qcRp').querySelector('b');
  if (qcPk) {
    F.s.value = qcPk[0] || '';
    F.e.value = qcPk.length > 1 ? qcPk[qcPk.length - 1] : '';
  }
  rb.textContent = qcPk ? (qcPk.length === 1 ? _t('날짜 1개') : _t('날짜 {0}개', qcPk.length)) : +F.r.value ? qcEvery(+F.r.value) : _t('안 함');
  rb.classList.toggle('no', !qcPk && !+F.r.value);
  [F.s, F.e].forEach(i => {
    const b = i.previousElementSibling.querySelector('b');
    b.textContent = !i.value ? _t('없음') : qcYr(i.value) === qcY ? mevMd(i.value) : D_.ymd(pd(i.value)); /* 다른 해면 해도 보임 */
    b.classList.toggle('no', !i.value);
    b.classList.toggle('yr', !!i.value && qcYr(i.value) !== qcY);
  });
  $('qcNoE').hidden = !F.e.value || !!qcPk;
}
/* 반복 칸: 안 함·매달·3달마다·6달마다(다른 간격이던 항목은 그 간격도)·직접 고르기 */
function qcRepeat(at) {
  const F = qcD.querySelector('form').elements,
    r = +F.r.value,
    was = +(qcal.find(q => q.id === qcEd)?.r || 0);
  qcMenu(
    at,
    [0, 1, 3, 6]
      .concat([1, 3, 6, 0].includes(was) ? [] : was)
      .map(n => [String(n), n ? qcEvery(n) : _t('안 함')])
      .concat([['x', _t('직접 고르기'), 1]]),
    qcPk ? 'x' : String(r),
    v => {
      if (v === 'x') {
        if (!qcPk) {
          qcE0 = F.e.value;
          qcPk = F.s.value ? [F.s.value] : [];
        }
        qcDays();
        return qcPick();
      }
      if (qcPk) F.e.value = qcE0;
      qcPk = null;
      F.r.value = v;
      qcDays();
    },
    _t('반복')
  );
}
/* 직접 고르기: 같은 흰 달력에서 여러 날. 하나도 안 고르고 닫으면 전의 반복으로 */
function qcPick() {
  const F = qcD.querySelector('form').elements;
  dpOpen($('qcRp'), {
    many: qcPk,
    top: QC_DAYS,
    from: qcYr(T) === qcY ? T : `${qcY}-01-01`,
    min: '2000-01-01',
    max: '2099-12-31',
    label: _t('직접 고르기'),
    on: L => {
      qcPk = L;
      qcDays();
    },
    end: () => {
      if (!qcD.open || !qcPk || qcPk.length) return;
      qcPk = null;
      F.e.value = qcE0;
      qcDays();
    }
  });
}
/* 고친 것을 항목과 딸린 것에 넣음. picks = 직접 고른 날들(아니면 null). 가려진 메모 수를 돌려줌 */
function qcPut(it, v, picks) {
  const g = qcTree().get(it) || { k: it.id, d: [], m: [] },
    was = new Set(qcal.includes(it) ? qcDots(it, g) : []);
  /* 머리 노릇을 하던 날이면 묶음의 id로. 짝 없이 남아 있던 것이면 새 id로(다른 묶음에 끼지 않게) */
  if (it.id !== g.k) it.id = g.k;
  else if (QSUB.test(it.id)) it.id = uid();
  delete it.r;
  Object.assign(it, v);
  const rest = (picks || []).slice(1),
    sub = (id, s, m) => ({ id: `${it.id}.${id}${s}`, n: it.n, s, e: '', m, c: it.c }),
    texts = new Map([...g.d, ...g.m].filter(k => k.m).map(k => [k.s, k.m])),
    dots = picks && rest.length ? picks : it.r ? qcDots(it) : [],
    had = new Map(texts);
  let lost = 0;
  had.forEach((m, d) => {
    if (dots.includes(d) || !was.has(d)) return;
    /* 메모가 있던 점이 없어짐: 같은 달에 새로 생긴 점이 있으면 그리로, 없으면 그대로 둠(그날이 되살아나면 다시 보임) */
    const to = dots.find(k => k.slice(0, 7) === d.slice(0, 7) && !was.has(k) && !texts.has(k));
    if (!to) return lost++;
    texts.delete(d);
    texts.set(to, m);
  });
  const old = new Map([...g.d, ...g.m].map(k => [k.id, k])),
    L = [...rest.map(d => sub('', d, '')), ...[...texts].map(([d, m]) => sub('m.', d, m))].map(k => (old.has(k.id) ? Object.assign(old.get(k.id), k) : k)),
    now = new Set(L);
  qcal = qcal.filter(k => !old.has(k.id) || now.has(k));
  if (!qcal.includes(it)) qcal.push(it);
  qcTint(qcal);
  L.forEach(k => {
    k.c = it.c;
    if (!qcal.includes(k)) qcal.push(k);
  });
  return lost;
}
/* 저장하면 다른 탭에서 바뀐 것까지 합쳐진 뒤 다시 그림. 저장이 안 되면 창 안에서도 알림 */
function qcDone(x, lost) {
  const ok = save();
  qcD.close();
  /* 다른 해로만 적었으면 그 해를 보여 줌 */
  if (x && !qcList().some(q => q.id === x.id)) {
    qcY = qcYr(x.s);
    qcPg = 0;
  }
  qcRender();
  if (!ok) qcSay(_t('저장 안 됨'));
  else if (lost) qcSay(_t('메모 {0}개 가려짐 · 날짜를 되돌리면 보임', lost));
}
qcD.addEventListener('close', () => qcD.open || (qcD.innerHTML = ''));
qcD.addEventListener('click', e => {
  if (e.target.closest('#qcX') || (e.target === qcD && Date.now() - (qcD._kbAt || 0) > 500)) return qcD.close();
  if (e.target.closest('#qcNoE')) {
    qcD.querySelector('[name=e]').value = '';
    return qcDays();
  }
  const rp = e.target.closest('#qcRp');
  if (rp) return kbDown(qcD, () => qcRepeat(rp));
  const dp = e.target.closest('[data-dp]');
  if (dp && qcPk) return qcPick();
  if (dp) {
    const F = qcD.querySelector('form').elements,
      i = F[dp.dataset.dp];
    return dpOpen(dp, {
      v: i.value,
      from: F.s.value || (qcYr(T) === qcY ? T : `${qcY}-01-01`) /* 마감이 비어 있으면 시작한 달부터 보임 */,
      min: '2000-01-01',
      max: '2099-12-31',
      label: dp.querySelector('span').textContent,
      on: d => {
        i.value = d;
        qcDays();
      }
    });
  }
  const d = e.target.closest('#qcDel');
  if (!d) return;
  if (!d.classList.contains('armed')) {
    d.classList.add('armed');
    d.textContent = _t('한 번 더');
    return;
  }
  const x = qcal.find(q => q.id === qcEd),
    g = qcTree().get(x);
  qcal = qcal.filter(k => k !== x && !g?.d.includes(k) && !g?.m.includes(k)); /* 딸린 날짜와 메모도 같이 */
  qcDone();
});
qcD.addEventListener('submit', e => {
  e.preventDefault();
  const F = e.target.elements,
    n = F.n.value.trim(),
    s = F.s.value,
    pk = qcPk?.length > 1 ? qcPk : null,
    end = pk || F.e.value === s ? '' : F.e.value /* 시작과 같은 날이면 하루짜리 */,
    rp = qcPk ? 0 : +F.r.value,
    x = qcal.find(q => q.id === qcEd),
    v = { n, s, e: end, m: F.m.value.trim(), ...(rp && F.e.value !== s ? { r: rp } : {}) } /* 시작과 마감이 같은 날이면 하루짜리라 반복 없음 */,
    full = () => {
      /* 새로 보이게 될 해 가운데 12개가 찬 해 */
      const ys = pk ? [...new Set(pk.map(qcYr))] : [...Array(Math.max(0, qcYr(end || s) - qcYr(s)) + 1)].map((_, i) => qcYr(s) + i);
      for (const y of ys) {
        const L = qcList(y);
        if (!L.includes(x) && L.length >= QC_MAX) return y;
      }
    },
    bad = !n
      ? _t('이름 없음|알림')
      : !s
        ? _t('시작 없음')
        : end && end < s
          ? _t('마감이 시작보다 앞')
          : full()
            ? _t('{0}년은 {1}개까지', full(), QC_MAX)
            : '';
  if (bad) {
    const p = qcD.querySelector('.qer');
    p.textContent = bad;
    p.hidden = false;
    kbShow(p);
    return;
  }
  const it = x || { id: uid() },
    s0 = it.s,
    lost = qcPut(it, v, pk);
  if (it.s !== s0) qcPlace(it); /* 시작 날이 그대로면 끌어 둔 자리도 그대로 */
  qcDone(it, lost);
});
