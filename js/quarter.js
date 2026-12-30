/* semsem — 쿼터 캘린더: 한 해를 분기로 보는 창. 파일 지도·저장 모양·시험하는 법은 DEVELOP.md
   여는 곳: 한달 화면의 큰 제목 "○년 ○월"(#qcMid). 한달 위로 뜨고, 닫으면 보던 달 그대로
   첫 쪽 = 1~12월 세로 축에 항목마다 세로선(빈 점 = 시작, 꽉 찬 점 = 마감), 옆으로 넘기면 분기 네 쪽
   반복하는 항목은 선 대신 점선에 꽉 찬 점 여러 개. 점·선·글씨 모두 검정
   데이터: qcal(js/core.js) = [{ id, n 이름, s 시작, e 마감(없으면 ''), m 메모, r 몇 달마다(반복할 때만), c 색 번호(지금은 안 그림) }]. 해를 넘기면 걸친 해마다 다 보임.
     일정·할 일과 따로 저장되고, 하루·주간·한달 달력이나 그 영수증에는 안 나옴. 이 창의 영수증은 js/print.js(rcYear) */
const QC_MAX = 12 /* 한 해에 적을 수 있는 개수(그 해 화면에 보이는 것을 셈. 해를 넘기는 것은 걸친 해마다 하나). 백업을 합쳐 넘친 것은 그대로 보여 주고 더 적기만 막음 */,
  QC_N = 14 /* 이름 글자 수 */,
  QC_TOP = 7.6 /* 세로 축: 1월 1일 자리(%) */,
  QC_LEN = 91.4 /* 1월 1일~12월 31일 길이(%) */,
  QC_OUT = 1; /* 앞뒤 해로 이어지는 선이 축 끝을 넘는 길이(%). 위아래 같게 */
let qcY = 0 /* 보는 해 */,
  qcPg = 0 /* 보는 쪽: 0 한 해, 1~4 분기 */,
  qcSel = '' /* 말풍선이 떠 있는 점: 항목|날짜 */,
  qcEd = null; /* 고치는 항목(null이면 새 항목) */
const qcMd = d => `${+d.slice(5, 7)}/${+d.slice(8)}`,
  qcYr = d => +d.slice(0, 4),
  /* 반복하는 날들: 시작한 날부터 r달마다 마감(없으면 그 해 12월 31일)까지. 없는 날짜(2월 31일)는 그달 마지막 날 */
  qcDots = x => {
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
  qcSee = (x, y = qcY) => {
    const all = x.r ? qcDots(x) : x.e ? [x.s, x.e] : [x.s];
    return { ds: all.filter(d => qcYr(d) === y), pre: qcYr(all[0]) < y, post: qcYr(all[all.length - 1]) > y };
  },
  qcList = (y = qcY) =>
    qcal.filter(x => {
      const v = qcSee(x, y);
      return v.ds.length || (!x.r && v.pre && v.post);
    }),
  /* 보는 해가 아닌 날짜에는 해를 붙임 */
  qcMdY = d => (qcYr(d) === qcY ? '' : `${qcYr(d)}/`) + qcMd(d),
  qcEvery = n => (n === 1 ? _t('매달') : _t('{0}달마다', n)),
  /* 말풍선 둘째 줄: 하고 있는 것은 며칠째, 시작 전이거나 끝난 것은 시작 – 마감 */
  qcWhen = (x, d) =>
    x.r
      ? `${qcMd(d)} · ${qcEvery(x.r)}`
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
/* 한달 큰 제목 (js/views.js renderMonth) */
const qcMid = (y, m) =>
  `<button type="button" id="qcMid" aria-haspopup="dialog" aria-label="${D_.ym(y, m)}, ${_t('{0} 쿼터 캘린더 열기', y)}">${D_.ym(y, m)}</button>`;
function qcYear(L) {
  const ax = [...Array(12)]
      .map((_, m) => `<span style="top:${qcPos(`${qcY}-${p2(m + 1)}-01`)}%">${m + 1}</span>`)
      .join(''),
    hit = (x, d) =>
      `<button type="button" class="qh" data-q="${esc(x.id)}" data-d="${d}" style="top:${qcPos(d)}%" aria-label="${esc(x.n)} ${mevMd(d)}"></button>`,
    dot = (d, c) => `<i class="qd${c}" data-d="${d}" style="top:${qcPos(d)}%"></i>`,
    ln = x => {
      const { ds, pre, post } = qcSee(x),
        a = pre ? QC_TOP - QC_OUT : qcPos(ds[0]),
        b = post ? QC_TOP + QC_LEN + QC_OUT : qcPos(ds[ds.length - 1]),
        s = ds[0] || x.s /* 이름을 누르면 말풍선이 뜰 점 */;
      return `<div class="qln">${
        b > a ? `<i class="qb${x.r ? ' rp' : ''}" style="top:${a}%;height:${(b - a).toFixed(2)}%"></i>` : ''
      }${ds.map(d => dot(d, x.r ? ' on rp' : x.e && d === x.s ? '' : ' on')).join('')}<span class="qnv" data-q="${esc(x.id)}" data-d="${s}" aria-hidden="true" style="top:calc(${pre ? QC_TOP : a}% + 3px)">${qcTall(x.n)}</span>${ds.map(d => hit(x, d)).join('')}</div>`;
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
    end = x => x.e || x.s;
  const inQ = d => d >= qs && d <= qe,
    dates = x => (x.r ? qcDots(x) : [end(x)]).filter(inQ); /* 이 분기에 끝나는 날. 반복이면 이 분기의 날 모두 */
  const rows = L.filter(x => (x.r ? dates(x).length : end(x) >= qs && x.s <= qe)) /* 이 분기에 없는 항목은 줄을 안 씀 */
    .map(x => {
      const ds = dates(x),
        a = x.r ? X(ds[0]) : x.s >= qs ? X(x.s) : 0,
        b = ds.length ? X(ds[ds.length - 1]) : 100,
        /* 이름은 시작 점에서 시작하고, 오른쪽이 모자랄 때만(가장 좁은 폭 284px 기준) 끝에 맞춤 */
        at =
          a + [...x.n].reduce((n, c) => n + (c > '\u2e80' ? 11 : 7.5), 0) / 2.84 > 100
            ? 'right:0;text-align:right'
            : `left:${a}%`;
      return `<div class="qr">${
        x.r || !x.e ? '' : `<i class="qb" style="left:${a}%;width:${(b - a).toFixed(2)}%"></i>`
      }${!x.r && x.e && x.s >= qs ? `<i class="qd" style="left:${a}%"></i>` : ''}${ds
        .map(
          d =>
            `<i class="qd on${x.r ? ' rp' : ''}" style="left:${X(d)}%"></i><time style="left:calc(${X(d)}% + 8px)">${qcMd(d)}</time>`
        )
        .join(
          ''
        )}<button type="button" data-q="${esc(x.id)}" data-d="${x.r ? ds[0] : x.s}" data-w="r" style="${at}">${esc(x.n)}</button></div>`;
    })
    .join('');
  const due = L.flatMap(x => dates(x).map(d => [d, x]))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(
      ([d, x]) =>
        `<button type="button" data-qe="${esc(x.id)}"><i></i><time>${qcMd(d)}</time><span>${esc(x.n)}${x.m ? `<small>${esc(x.m)}</small>` : ''}</span></button>`
    )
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
    `<div class="qhd"><h2>${qcY}</h2><span>${RCB().replace('class="rcb"', 'class="rcb" data-rk="year"')}<button type="button" id="qcAdd" aria-label="${_t('추가')}"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14"/></svg></button><button type="button" class="lk" id="qcCl">${_t('닫기')}</button></span></div><div class="qpg">${[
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
$('mon').addEventListener('click', e => e.target.closest('#qcMid') && qcGo(pd(sel).getFullYear()));
/* 닫으면 그려 둔 글도 비움(모두 지우기 뒤에 화면 뒤에 남지 않게) */
qcW.addEventListener('close', () => {
  if (qcW.open) return;
  qcHide();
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
function qcSay(t) {
  $('qcSay').innerHTML = `<span>${esc(t)}</span>`;
  $('qcSay').hidden = false;
  clearTimeout(qcSayT);
  qcSayT = setTimeout(() => ($('qcSay').hidden = true), 2500);
}

/* ---------- 점이나 세로 이름을 누르면 이름·날짜·메모, 한 번 더 누르면 닫힘, 말풍선을 누르면 고치기 ---------- */
function qcHide() {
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
  qcRing.hidden = row;
  /* 누른 표시: 점 옆, 말풍선 쪽에 동그라미. 왼쪽이면 이름을 비켜서 */
  qcRing.style.left = `${cx + (side > 0 ? 11 : -29)}px`;
  qcRing.style.top = `${cy - 6}px`;
}
/* 손가락이 닿은 자리. 칸이 좁으면 브라우저가 옆 항목의 점으로 끌어다 누르기도 해서, 닿은 자리의 항목을 씀 */
let qcAt = null;
qcW.addEventListener('pointerdown', e => (qcAt = [e.clientX, e.clientY]), true);
qcW.addEventListener('click', e => {
  const by = id => qcal.find(x => x.id === id);
  if (e.target === qcW || e.target.closest('#qcCl')) return qcW.close();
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

/* ---------- 적기·고치기 창 ---------- */
const qcD = document.createElement('dialog');
qcD.id = 'qcForm';
qcD.className = 'sheet qsh';
qcD.tabIndex = -1; /* 위와 같음. 자판도 바로 안 올라옴 */
document.body.appendChild(qcD);
function qcEdit(x) {
  qcEd = x ? x.id : null;
  const day = (k, l, v, clr) =>
    `<div class="qfc"><button type="button" class="qfb" data-dp="${k}" aria-haspopup="dialog"><span>${l}</span><b></b></button><input type="hidden" name="${k}" value="${v}">${
      clr ? `<button type="button" id="qcNoE" aria-label="${_t('마감 비우기')}">×</button>` : ''
    }</div>`;
  qcD.setAttribute('aria-label', _t(x ? '항목' : '새 항목'));
  qcD.innerHTML = `<div class="grab"></div><form novalidate><div class="sh-head">${
    x ? `<button type="button" class="lk" id="qcDel">${_t('삭제')}</button>` : '<span></span>'
  }<button type="button" class="lk" id="qcX">${_t('닫기')}</button></div><input class="qfi big" name="n" maxlength="${QC_N}" autocomplete="off" placeholder="${_t('항목 이름')}" aria-label="${_t('항목 이름')}" value="${esc(x ? x.n : '')}"><div class="qfd">${day('s', _t('시작'), x ? x.s : '')}${day('e', _t('마감'), x ? x.e : '', true)}</div><div class="qfr" role="group" aria-label="${_t('반복')}"><span>${_t('반복')}</span>${[
    0, 1, 3, 6
  ]
    .concat(x && x.r && ![1, 3, 6].includes(x.r) ? x.r : [])
    .map(
      n =>
        `<button type="button" data-r="${n}" aria-pressed="${n === ((x && x.r) || 0)}">${n ? qcEvery(n) : _t('안 함')}</button>`
    )
    .join(
      ''
    )}</div><textarea class="qfi" name="m" rows="2" maxlength="80" placeholder="${_t('메모')}" aria-label="${_t('메모')}">${esc(x ? x.m : '')}</textarea><p class="qer" role="alert" hidden></p><button type="submit" class="btn pri qok">${_t('저장')}</button></form>`;
  qcDays();
  qcD.showModal();
  qcD.focus({ preventScroll: true });
}
function qcDays() {
  const F = qcD.querySelector('form').elements;
  [F.s, F.e].forEach(i => {
    const b = i.previousElementSibling.querySelector('b');
    b.textContent = !i.value ? _t('없음') : qcYr(i.value) === qcY ? mevMd(i.value) : D_.ymd(pd(i.value)); /* 다른 해면 해도 보임 */
    b.classList.toggle('no', !i.value);
    b.classList.toggle('yr', !!i.value && qcYr(i.value) !== qcY);
  });
  $('qcNoE').hidden = !F.e.value;
}
/* 저장하면 다른 탭에서 바뀐 것까지 합쳐진 뒤 다시 그림. 저장이 안 되면 창 안에서도 알림 */
function qcDone(x) {
  const ok = save();
  qcD.close();
  /* 다른 해로만 적었으면 그 해를 보여 줌 */
  if (x && !qcList().some(q => q.id === x.id)) {
    qcY = qcYr(x.s);
    qcPg = 0;
  }
  qcRender();
  if (!ok) qcSay(_t('저장 안 됨'));
}
qcD.addEventListener('close', () => qcD.open || (qcD.innerHTML = ''));
qcD.addEventListener('click', e => {
  if (e.target.closest('#qcX') || (e.target === qcD && Date.now() - (qcD._kbAt || 0) > 500)) return qcD.close();
  if (e.target.closest('#qcNoE')) {
    qcD.querySelector('[name=e]').value = '';
    return qcDays();
  }
  const dp = e.target.closest('[data-dp]');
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
  const rp = e.target.closest('[data-r]');
  if (rp) return qcD.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-pressed', b === rp));
  const d = e.target.closest('#qcDel');
  if (!d) return;
  if (!d.classList.contains('armed')) {
    d.classList.add('armed');
    d.textContent = _t('한 번 더');
    return;
  }
  qcal = qcal.filter(x => x.id !== qcEd);
  qcDone();
});
qcD.addEventListener('submit', e => {
  e.preventDefault();
  const F = e.target.elements,
    n = F.n.value.trim(),
    s = F.s.value,
    end = F.e.value === s ? '' : F.e.value /* 시작과 같은 날이면 하루짜리 */,
    rp = +qcD.querySelector('[data-r][aria-pressed=true]').dataset.r,
    x = qcal.find(q => q.id === qcEd),
    v = { n, s, e: end, m: F.m.value.trim(), ...(rp && F.e.value !== s ? { r: rp } : {}) } /* 시작과 마감이 같은 날이면 하루짜리라 반복 없음 */,
    full = () => {
      /* 새로 보이게 될 해 가운데 12개가 찬 해 */
      for (let y = qcYr(s); y <= qcYr(end || s); y++) {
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
  const it = x || { id: uid() };
  delete it.r;
  Object.assign(it, v);
  if (!x) {
    qcal.push(it);
    qcTint(qcal);
  }
  qcDone(it);
});
