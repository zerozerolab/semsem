/* semsem — 관리 창 · 백업 · 처음 안내 · 인쇄/저장 버튼 · 도장 · 수면 설정
   들어 있는 것: bkShow, bkApply, showIntro, rcPrint, rcSave, DAY OFF 길게 누르기, 수면 창
   파일 지도·저장 모양·시험하는 법은 DEVELOP.md */
/* 백업: 서버 없이 파일로 저장하고 불러오기 */
let bkData = null,
  bkN = 0; /* 몇 번째로 고른 파일인지 */
const bkInfo = () => {
  const n = items.length + inbox.length;
  $('bkInfo').textContent = _t('일정·할 일 {0}개 · 메모 {1}개', n, Object.keys(memos).length);
};
document.addEventListener('click', e => {
  if (e.target.closest('#mgOpen')) bkShow();
});
const slpUI = () => {
  document
    .querySelectorAll('#slpMode [data-sm]')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.sm === slp.mode));
  $('slpBed').value = hm(slp.bed);
  $('slpWake').value = hm(slp.wake);
};
$('slpMode').addEventListener('click', e => {
  const b = e.target.closest('[data-sm]');
  if (!b) return;
  slp.mode = b.dataset.sm;
  saveSlp();
  slpUI();
  render();
});
const tv = v => {
  const [a, b] = (v || '').split(':').map(Number);
  return isNaN(a) ? null : a * 60 + (b || 0);
};
$('slpBed').onchange = e => {
  const m = tv(e.target.value);
  if (m != null) {
    slp.bed = m;
    saveSlp();
    render();
  }
};
$('slpWake').onchange = e => {
  const m = tv(e.target.value);
  if (m != null) {
    slp.wake = m;
    saveSlp();
    render();
  }
};
const bkShow = () => {
  slpUI();
  $('bkSheet').showModal();
};
/* 백업 화면: 관리에서 '백업'을 누르면 열림 */
$('bvOpen').onclick = () => {
  $('bkSheet').close();
  bkInfo();
  $('bkAsk').hidden = true;
  $('bvSheet').showModal();
};
$('bvClose').onclick = () => $('bvSheet').close();
$('bkClose').onclick = () => $('bkSheet').close();
/* 처음 안내: 처음 열 때 한 번. 관리에서 다시 볼 수 있음 */
const isApp = () => {
  try {
    return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  } catch (_) {
    return false;
  }
};
const showIntro = () => {
  $('inHome').classList.toggle('ok', isApp());
  $('inHome').querySelector('b').dataset.ok = _t('지금 홈 화면 앱이에요');
  $('introSheet').showModal();
};
$('inGo').onclick = () => {
  setPref('semsem.intro', '1');
  $('introSheet').close();
};
$('introSheet').addEventListener('close', () => {
  setPref('semsem.intro', '1');
});
$('inAgain').onclick = () => {
  $('bkSheet').close();
  showIntro();
};
/* 파일 내보내기(백업, 캘린더로 보내기): 공유 창이 되면 그쪽으로. 공유했거나 사람이 취소했으면 true, 안 되면 false → downFile로 내려받기 */
const shareFile = async (make, name) => {
  try {
    const f = make();
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: name });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return true;
  }
  return false;
};
const downFile = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
$('bkOut').onclick = async () => {
  const d = new Date(),
    stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const body = JSON.stringify(
    { app: 'daytl', v: 1, qo: 1 /* 쿼터 캘린더 차례가 선 순서임(js/quarter.js) */, exported: d.toISOString(), items, inbox, memos, dmemos, mevs, mrng, qcal, cats, series, rest, slp },
    null,
    1
  );
  const name = `semsem-${_t('백업')}-${stamp}.json`,
    blob = new Blob([body], { type: 'application/json' });
  if (await shareFile(() => new File([blob], name, { type: 'application/json' }), name)) return;
  try {
    downFile(blob, name);
    $('bkInfo').textContent = _t('{0} 저장됨', name);
  } catch (_) {
    $('bkInfo').textContent = _t('이 화면에서는 파일 저장이 막혀 있어요. 배포된 앱에서 다시 해 주세요.');
  }
};
/* 백업에 든 기록 수: 파일 그대로(o)와 정리한 것(cleanAll)에 똑같이 세어서, 줄어든 만큼이 못 읽어 빠지는 개수.
   날짜가 열쇠인 칸의 빈 글·빈 목록은 없는 것과 같고, 분류·수면은 빈 백업에도 늘 들어 있어서 안 셈 */
const bkCount = o => {
  const list = v => (v == null ? [] : typeof v === 'object' ? Object.values(v) : [v]),
    full = v => v && v.length !== 0;
  return (
    ['items', 'inbox', 'mrng', 'qcal', 'series'].reduce((n, k) => n + list(o[k]).length, 0) +
    ['memos', 'dmemos', 'rest'].reduce((n, k) => n + list(o[k]).filter(full).length, 0) +
    list(o.mevs).reduce((n, v) => n + (Array.isArray(v) ? v.filter(full).length : +!!full(v)), 0)
  );
};
$('bkFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  /* 다른 파일을 고르면 앞 파일과 '한 번 더 누르면' 상태를 바로 거둠. 파일을 읽는 동안 또 고르면 나중 것만 */
  const n = ++bkN;
  bkData = null;
  disarm($('bkReplace'));
  $('bkAsk').hidden = true;
  try {
    const o = JSON.parse(await f.text());
    if (n !== bkN) return;
    if (o.app !== 'daytl' || !Array.isArray(o.items)) throw 0;
    const c = cleanAll(o);
    const all = bkCount(o),
      ok = bkCount(c);
    if (all && !ok) throw 0; /* 들어 있는데 쓸 수 있는 것이 하나도 없으면 망가진 파일. 빈 백업은 괜찮음 */
    bkData = o;
    $('bkAskT').textContent =
      _t('{0} · 일정·할 일 {1}개', f.name, c.items.length + c.inbox.length) +
      (all > ok ? ' · ' + _t('읽을 수 없는 {0}개 빠짐', all - ok) : '');
    $('bkAsk').hidden = false;
  } catch (_) {
    if (n !== bkN) return;
    $('bkInfo').textContent = _t('백업 파일이 아니에요. 백업 저장으로 만든 .json 파일을 골라 주세요.');
  }
};
/* 백업의 쿼터 캘린더 차례가 손으로 정한 선 순서일 수 있는지. 표시(qo)가 없어도 선을 옮길 수 있게 된 날부터 저장된 백업이면
   옛 버전이 열려 있던 탭에서 저장한 것일 수 있어, 물어보지 않고 적힌 차례를 그대로 둠 */
const QO_DAY = '2026-12-31',
  bkQo = () => !!bkData.qo || String(bkData.exported || '') >= QO_DAY;
const bkApply = merge => {
  if (!bkData) return;
  const o = cleanAll(bkData),
    os = cleanSlp(bkData.slp);
  /* 다른 탭에서 바뀐 것까지 놓고 시작. before: 저장이 안 되면 되돌릴 지금 기록 */
  try {
    tabIn(KEY);
    tabIn(SKEY);
  } catch (_) {}
  const before = JSON.stringify([stNow(), slp]);
  if (merge) {
    /* 지금 기록에 없는 것만 더함. 같은 것이 있으면 지금 기록을 그대로 둠 */
    const by = (a, b, k) => {
      const s = new Set(a.map(i => i[k]));
      return [...a, ...b.filter(i => !s.has(i[k]))];
    };
    /* 반복으로 만든 항목은 기기마다 id가 달라서 '같은 반복 · 같은 날'이면 같은 것으로 봄 */
    const rk = i => i.sid + '|' + i.date,
      own = new Map(items.filter(i => i.sid).map(i => [rk(i), i.id])),
      cut = new Set(series.flatMap(x => (x.skip || []).map(d => x.sid + '|' + d))),
      re = {};
    /* 양쪽에 다 있는 반복은 지금 기기를 따름: 여기서 끝낸 날 뒤의 것과, 여기서 바꾼 규칙(매일→매주 등)에 안 맞는 것은 안 가져옴.
       이미 체크한 것(세부 할 일 하나라도)은 가져옴. 백업에서 하루만 옮긴 것은 규칙으로 만든 것이 아니라서 가져옴 */
    const kept = new Set(o.items.filter(i => i.done).flatMap(i => [i.id, i.parent])),
      here = new Map(items.map(i => [i.id, i])),
      off = new Set() /* 안 가져온 일정 */,
      cutd = new Set() /* 그중 지금 기기에서 지우거나 옮긴 날의 것 */,
      /* 요일을 여러 개 고른 반복에서 지금 기기에는 없는 요일: 규칙은 안 가져오고, 그 요일의 항목은 여기 규칙들과 견줌 */
      had = new Set(series.map(x => x.sid)),
      mates = x => (had.has(x.sid) ? [] : srLive(x.sid)),
      same = i => mates(i).length && items.find(x => x.sid && x.date === i.date && srKey(x.sid) === srKey(i.sid)),
      gone = i => {
        const L = mates(i);
        if (L.length)
          return (
            !kept.has(i.id) &&
            ((!!L[0].until && i.date > L[0].until) ||
              (L.some(x => i.date > x.from) && !L.some(x => repOk(x.r, i.date, x.from))))
          );
        const m = series.find(x => x.sid === i.sid),
          s = o.series.find(x => x.sid === i.sid);
        return (
          !!m &&
          !kept.has(i.id) &&
          ((!!m.until && i.date > m.until) ||
            (i.date > m.from && !repOk(m.r, i.date, m.from) && !!s && repOk(s.r, i.date, s.from)))
        );
      };
    const add = o.items
      .filter(i => {
        if (!i.sid) return true;
        if (own.has(rk(i)) || same(i)) {
          re[i.id] = own.get(rk(i)) || same(i).id;
          return false;
        }
        if (gone(i)) {
          off.add(i.id);
          return false;
        }
        if (cut.has(rk(i)) || mates(i).some(x => (x.skip || []).includes(i.date))) {
          off.add(i.id);
          cutd.add(i.id);
          return false;
        }
        return true;
      })
      /* 안 가져온 일정의 세부 할 일도 같이 뺌. 그 일정이 여기 있거나(다른 날로 옮김) 이미 체크한 것은 가져옴.
         짝이 원래 없는 할 일은 건드리지 않음 */
      .filter(i => !off.has(i.parent) || here.has(i.parent) || (cutd.has(i.parent) && i.done));
    add.forEach(i => {
      if (!i.parent) return;
      if (re[i.parent]) i.parent = re[i.parent];
      else if (off.has(i.parent)) {
        const p = here.get(i.parent);
        if (!p) i.parent = null; /* 일정을 지웠을 때처럼 혼자 있는 할 일로 */
        else if (p.date !== i.date) Object.assign(i, { date: p.date, start: p.start, end: p.start });
      }
    });
    items = by(items, add, 'id');
    inbox = by(inbox, o.inbox, 'id');
    series = by(series, o.series.filter(x => !mates(x).length), 'sid');
    rest = { ...rest, ...o.rest };
    Object.entries(o.memos).forEach(([k, v]) => {
      if (!memos[k]) memos[k] = v;
    });
    Object.entries(o.dmemos).forEach(([k, v]) => {
      if (!dmemos[k]) dmemos[k] = v;
    });
    Object.entries(o.mevs).forEach(([k, v]) => {
      mevs[k] = [...new Set([...(mevs[k] || []), ...v])];
    });
    o.mrng.forEach(r => {
      if (!mrng.some(x => x.s === r.s && x.e === r.e && x.t === r.t)) mrng.push(r);
    });
    /* 쿼터 캘린더는 묶음(항목 + 직접 고른 날들 + 날마다 적은 메모)끼리 견줌. 같은 묶음이 여기 있으면 날짜는 지금 기기를 따르고,
       그날 메모가 여기 없는 것만 더함. id가 달라도 이름·날짜·반복이 다 같으면 같은 것 */
    const mine = qcTree(),
      days = (x, g) => [x.s, ...g.d.map(k => k.s)].sort().join(),
      sameQ = (x, g) =>
        [...mine].find(([, q]) => q.k === g.k) ||
        [...mine].find(([y, q]) => y.n === x.n && y.s === x.s && y.e === x.e && y.r === x.r && days(y, q) === days(x, g));
    const more = [];
    qcTree(o.qcal).forEach((g, x) => {
      const to = sameQ(x, g);
      if (!to) {
        qcal = by(qcal, [x, ...g.d, ...g.m], 'id');
        return more.push(x);
      }
      const has = d => [...to[1].m, ...to[1].d].some(k => k.s === d && k.m);
      [...g.m, ...g.d].forEach(k => {
        if (!k.m || has(k.s)) return;
        const m = { ...k, id: `${to[1].k}.m.${k.s}`, n: to[0].n };
        qcal.push(m);
        to[1].m.push(m);
      });
    });
    /* 선의 차례: 여기 것은 그대로 두고 새로 들어온 것만 날짜에 맞는 자리에. 여기가 비어 있었으면 백업 차례 그대로 */
    if (mine.size) qcPlace(...more);
    else if (!bkQo()) qcSortAll();
    qcTint(qcal);
    o.cats.forEach(c => {
      if (!cats.some(k => k.id === c.id)) cats.push(c);
    });
    if (os)
      slp.days = {
        ...os.days,
        ...slp.days
      }; /* 합치기: 날마다 고친 수면만 더하고, 기본 시각은 지금 것 유지 */
  } else {
    items = o.items;
    series = o.series;
    inbox = o.inbox;
    memos = o.memos;
    dmemos = o.dmemos;
    mevs = o.mevs;
    mrng = o.mrng;
    if (Array.isArray(bkData.qcal)) {
      /* 쿼터 캘린더가 없던 때의 백업이면 지금 것을 그대로 둠 */
      qcal = qcTint(o.qcal);
      if (!bkQo()) qcSortAll(); /* 선을 끌어 옮길 수 없던 때의 백업은 시작 날짜순으로 */
    }
    rest = o.rest;
    if (o.cats.length) cats = o.cats;
    if (os) slp = os;
  }
  sample = false;
  const full = merge && tooMany({ mevs, mrng, qcal });
  if (full || !saveBoth(!merge)) {
    /* 너무 많아서 안 합치거나 저장이 안 됐으면 지금 기록을 그대로 두고, 고른 파일도 남겨 다시 누를 수 있게 */
    const [st, sl] = JSON.parse(before);
    ({ items, sample, inbox, memos, dmemos, mevs, mrng, qcal, cats, series, rest } = st);
    slp = sl;
    render();
    $('bkInfo').textContent = _t(
      full ? '합치기 안 됨 · 기록이 너무 많음' : '불러오기 안 됨 · 저장 공간이 찼거나 막힘. 지금 기록은 그대로'
    );
    return;
  }
  bkData = null;
  slpUI();
  render();
  $('bkAsk').hidden = true;
  bkInfo();
  $('bkInfo').textContent += _t(merge ? ' · 합쳤어요' : ' · 바꿨어요');
};
$('bkMerge').onclick = () => bkApply(true);
$('bkReplace').onclick = e => {
  if (arm(e.currentTarget, _t('한 번 더 누르면 바꿔요'))) bkApply(false);
};
/* 인쇄: 지금 고른 규격의 이미지를 인쇄 전용 영역에 넣고 브라우저 인쇄 창을 엶 */
const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* 영수증 이미지(data URL)를 PNG 파일로. fetch(data:)는 CSP connect-src에 막히고 사용자 동작도 끊기므로 바로 변환 */
const rcSrc = (im, i) => rcPrn[i] || im.src /* 눕힌 그림은 종이에 맞게 돌린 것을 내보냄 */,
  rcName = (imgs, i) => `semsem-${rcFc ? 'fortune-2027' : rcYear ? qcY : sel}${imgs.length > 1 ? '-' + (i + 1) : ''}.png`;
const rcFiles = imgs =>
  imgs.map((im, i) => {
    const b = atob(rcSrc(im, i).split(',')[1]),
      u = new Uint8Array(b.length);
    for (let j = 0; j < b.length; j++) u[j] = b.charCodeAt(j);
    return new File([u], rcName(imgs, i), { type: 'image/png' });
  });
$('rcPrint').onclick = async () => {
  /* 아이폰·아이패드: window.print()가 반응 없는 경우가 있어 공유 시트(프린트 포함)로 넘김 */
  if (isIOS()) {
    const imgs = [...document.querySelectorAll('#rcw img')];
    if (imgs.length) {
      try {
        const files = rcFiles(imgs);
        if (navigator.canShare && navigator.canShare({ files })) {
          await navigator.share({ files });
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
  }
  let p = $('prt');
  if (!p) {
    p = document.createElement('div');
    p.id = 'prt';
    document.body.appendChild(p);
  }
  let ps = $('pgsz');
  if (!ps) {
    ps = document.createElement('style');
    ps.id = 'pgsz';
    document.head.appendChild(ps);
  }
  p.className = isSheet() ? '' : 'roll';
  p.innerHTML = $('rcw').innerHTML;
  p.querySelectorAll('img').forEach((im, i) => rcPrn[i] && (im.src = rcPrn[i]));
  if (isSheet()) {
    const land = a4Orient === 'landscape',
      [w, h] = paper === 'letter' ? [215.9, 279.4] : [210, 297];
    ps.textContent = `@page{size:${paper === 'letter' ? 'letter' : 'A4'} ${land ? 'landscape' : 'portrait'};margin:0}@media print{#prt img{width:${land ? h : w}mm;height:${land ? w : h}mm}}`;
  } else {
    /* 감열: 용지 폭(53/58/80mm) 페이지, 그림은 실제 찍히는 폭(53/48/72mm)으로 가운데 */
    const pw = +paper,
      iw = rollMM(),
      ims = [...document.querySelectorAll('#rcw img')],
      h = Math.max(...ims.map((q, i) => (rcPrn[i] ? q.naturalWidth / q.naturalHeight : q.naturalHeight / q.naturalWidth))) * iw;
    /* 포춘쿠키는 폭보다 짧은 종이라, 프린터가 가로 종이로 보고 돌려 찍지 않게 세로를 폭보다 1mm 길게 */
    ps.textContent = `@page{size:${pw}mm ${Math.max(Math.ceil(h) + 2, rcFc ? pw + 1 : 0)}mm;margin:0}@media print{#prt.roll img{width:${iw}mm;height:auto;max-width:none;margin:0 auto;break-after:page}}`;
  }
  try {
    window.print();
  } catch (_) {}
};
$('rcSheet').addEventListener('click', e => {
  if (e.target === $('rcSheet')) $('rcSheet').close();
});
/* 이미지 저장: 공유 시트(사진에 저장·프린트)가 되면 그걸로, 안 되면 파일로 내려받기 */
$('rcSave').onclick = async () => {
  const imgs = [...document.querySelectorAll('#rcw img')];
  if (!imgs.length) return;
  try {
    const files = rcFiles(imgs);
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({ files });
      return;
    }
    files.forEach(f => {
      const u = URL.createObjectURL(f),
        a = document.createElement('a');
      a.href = u;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
    });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    imgs.forEach((im, i) => {
      const a = document.createElement('a');
      a.href = rcSrc(im, i);
      a.download = rcName(imgs, i);
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }
};
/* 쉬는 날 도장: 주간의 날짜를 길게 누르면 'DAY OFF' 찍기/지우기, 하루는 찍힌 도장을 길게 눌러 지우기 */
let rpT = null,
  rpXY = null,
  rpDone = false;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('#vWeek [data-go],#dsum .stamp'); /* 한달은 꾹 누르면 끌기만, 쉬는 날은 주간에서 */
  if (!g) return;
  rpXY = [e.clientX, e.clientY];
  clearTimeout(rpT);
  rpT = setTimeout(() => {
    const k = g.dataset.go || sel;
    if (rest[k]) delete rest[k];
    else rest[k] = true;
    rpDone = true;
    if (navigator.vibrate)
      try {
        navigator.vibrate(12);
      } catch (_) {}
    save();
    render();
  }, 500);
});
['pointerup', 'pointercancel'].forEach(t =>
  document.addEventListener(t, () => {
    clearTimeout(rpT);
    /* 손을 뗄 때까지 화면 이동을 막고, 떼고 나면 풂 */ if (rpDone)
      setTimeout(() => {
        rpDone = false;
      }, 400);
  })
);
document.addEventListener('pointermove', e => {
  if (rpXY && Math.hypot(e.clientX - rpXY[0], e.clientY - rpXY[1]) > 10) clearTimeout(rpT);
});
document.addEventListener(
  'click',
  e => {
    if (rpDone) {
      rpDone = false;
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);
document.addEventListener('contextmenu', e => {
  if (e.target.closest('#vWeek [data-go],#vMonth [data-go]')) e.preventDefault();
});
/* 수면 시간 수정 창 (수면 띠를 누르면 열림) */
/* 수면 시간 수정 창. part='top'(위 수면 띠): 어젯밤 취침 + 오늘 기상 / part='bot'(아래 취침 줄): 오늘 밤 취침
   하루 설정은 그날 {아침 기상, 밤 취침}. 어젯밤 취침은 어제 날짜에 들어 있음 */
let slpPart = 'top';
const slpOwn = (d, k) => !!(slp.days && slp.days[d] && slp.days[d][k] != null);
function openSlpSheet(part) {
  slpPart = part === 'bot' ? 'bot' : 'top';
  const prev = addD(sel, -1),
    top = slpPart === 'top';
  $('slpBedL').textContent = _t('취침');
  $('slpWakeL').textContent = _t('기상');
  $('slpWakeR').hidden = !top;
  $('slpBed2').value = hm(slpOf(top ? prev : sel).bed);
  $('slpWake2').value = hm(slpOf(sel).wake);
  slpSc = (top ? slpOwn(prev, 'bed') || slpOwn(sel, 'wake') : slpOwn(sel, 'bed')) ? 'day' : 'all';
  slpScUI();
  $('slpSheet').showModal();
}
$('slpClose').onclick = () => $('slpSheet').close();
$('slpSheet').addEventListener('click', e => {
  if (e.target === $('slpSheet')) $('slpSheet').close();
});
let slpSc = 'all';
const slpScUI = () => {
  document
    .querySelectorAll('#slpScope [data-sc]')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.sc === slpSc));
  const d = pd(sel),
    p = pd(addD(sel, -1)),
    md = x => D_.md(x.getMonth(), x.getDate());
  $('slpDayT').textContent =
    slpSc === 'day'
      ? slpPart === 'top'
        ? _t('{0} 밤 ~ {1} 아침만 바뀌어요. 다른 날은 그대로예요.', md(p), md(d))
        : _t('{0} 밤만 바뀌어요. 다른 날은 그대로예요.', md(d))
      : _t('매일 기본으로 쓰는 시간이에요.');
};
$('slpScope').addEventListener('click', e => {
  const b = e.target.closest('[data-sc]');
  if (b) {
    slpSc = b.dataset.sc;
    slpScUI();
  }
});
$('slpSave').onclick = () => {
  const b = tv($('slpBed2').value),
    w = tv($('slpWake2').value);
  const prev = addD(sel, -1),
    top = slpPart === 'top',
    bd = top ? prev : sel;
  slp.days = slp.days || {};
  const setD = (d, k, v) => {
    const o = { ...(slp.days[d] || {}) };
    if (v == null) delete o[k];
    else o[k] = v;
    if (Object.keys(o).length) slp.days[d] = o;
    else delete slp.days[d];
  };
  if (slpSc === 'day') {
    if (b != null) setD(bd, 'bed', b);
    if (top && w != null) setD(sel, 'wake', w);
  } else {
    if (b != null) {
      slp.bed = b;
      setD(bd, 'bed', null);
    }
    if (top && w != null) {
      slp.wake = w;
      setD(sel, 'wake', null);
    }
  }
  saveSlp();
  $('slpSheet').close();
  render();
};
let rz;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    if (view === 'day') {
      renderTL();
    }
  }, 150);
});
/* 중요 표시 모양: 관리에서 고름 */
const impUI = () => {
  document.querySelectorAll('#impMode [data-im]').forEach(b => b.setAttribute('aria-pressed', b.dataset.im === impMk));
};
impUI();
$('impMode').addEventListener('click', e => {
  const b = e.target.closest('[data-im]');
  if (!b) return;
  impMk = b.dataset.im;
  setPref('semsem.imp', impMk);
  impUI();
  render();
});
/* 언어: 처음 안내와 관리에서 고름. 바꾸면 새로 고침 */
document.querySelectorAll('.lgSeg [data-lang]').forEach(b => {
  b.setAttribute('aria-pressed', b.dataset.lang === LANG);
  b.onclick = () => setLang(b.dataset.lang);
});
if (LANG === 'en') {
  const b = document.querySelector('#rsz [data-z=letter]');
  if (b) b.hidden = false;
}
/* 사용법 그림: 처음 안내·관리에서 열기. 고른 언어의 그림 4장을 옆으로 넘겨 봄 */
const showHow = () => {
  const w = $('hwr');
  if (!w.children.length) {
    w.innerHTML = [1, 2, 3, 4]
      .map(
        i =>
          `<img src="howto/${LANG}-${i}.webp" alt="${esc(_t('사용법 {0}', i))}" width="810" height="1012" loading="lazy" decoding="async">`
      )
      .join('');
    $('hdots').innerHTML = '<i></i>'.repeat(4);
    w.addEventListener(
      'scroll',
      () => {
        const k = Math.round(w.scrollLeft / ((w.firstElementChild.offsetWidth || 1) + 12));
        [...$('hdots').children].forEach((d, i) => d.classList.toggle('on', i === k));
      },
      { passive: true }
    );
  }
  w.scrollLeft = 0;
  [...$('hdots').children].forEach((d, i) => d.classList.toggle('on', i === 0));
  $('howSheet').showModal();
};
$('inHow').onclick = showHow;
$('howAgain').onclick = () => {
  $('bkSheet').close();
  showHow();
};
$('howClose').onclick = () => $('howSheet').close();
$('howSheet').addEventListener('click', e => {
  if (e.target === $('howSheet')) $('howSheet').close();
});
