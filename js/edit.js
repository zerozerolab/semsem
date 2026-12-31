/* semsem — 입력 창 · 끌어서 옮기기 · 카테고리
   들어 있는 것: openSheet, 저장/삭제/반복, dragStart/Move/End, 카테고리 편집
   파일 지도·저장 모양·시험하는 법은 DEVELOP.md */
/* 시트 */
let kind = 'ev',
  cat = 'c1',
  editId = null,
  armed = false,
  draftSubs = []; /* draftSubs: 새 일정을 저장하기 전에 적어둔 세부 할 일 */
/* 시각: 돌리는 휠 대신 숫자 입력 (오전·오후 | 시:분). 적는 칸만 12시간이고 저장하는 값(0시부터 몇 분)과 다른 화면의 시각은 24시간 그대로.
   칸(.tin)에 붙는 표시: pm 오후(1)인지 / end 하루의 끝(24:00)인지. 보이는 것은 0시와 같은 "오전 12:00"이라 따로 적어 둠 / own 오전·오후를 손으로 고르고 아직 시를 안 적음 */
const AP = [_t('오전|시각'), _t('오후|시각')];
function setAp(box, pm) {
  const b = box.querySelector('.ap');
  box.dataset.pm = +pm;
  b.textContent = AP[+pm];
  b.setAttribute('aria-label', _t('{0} {1}, 누르면 {2}', _t(box.id === 'fS' ? '시작' : '종료'), AP[+pm], AP[+!pm]));
}
function setT(id, m) {
  const box = $(id),
    [a, b] = box.querySelectorAll('input'),
    h = Math.floor(m / 60);
  a.value = h % 12 || 12;
  b.value = p2(m % 60);
  Object.assign(box.dataset, { end: +(h === 24), own: 0 });
  setAp(box, h % 24 >= 12);
}
function getT(id) {
  const box = $(id),
    [a, b] = box.querySelectorAll('input');
  if (a.value === '') return null;
  let h = +a.value;
  const mi = b.value === '' ? 0 : +b.value;
  if (isNaN(h) || isNaN(mi) || h > 24 || mi > 59) return null;
  if (h > 0 && h <= 12) h = (h % 12) + 12 * +box.dataset.pm;
  if (h === 0 && mi === 0 && +box.dataset.end) h = 24;
  return h * 60 + mi;
}
/* 다 적은 시를 12시간으로 바꿔 둠. 1~11은 지금 오전·오후 그대로. 0·13~24는 24시간으로 읽고, 12는 낮 12시(24시간으로 적던 것과 같게).
   오전·오후를 손으로 고른 바로 뒤에 적은 12만 고른 쪽 그대로 */
function hourIn(box) {
  const a = box.querySelector('input'),
    h = +a.value;
  if (a.value === '' || h > 24) return;
  if (h === 0 || h > 12 || (h === 12 && !+box.dataset.own)) setAp(box, h >= 12 && h < 24);
  Object.assign(box.dataset, { end: +(h === 24), own: 0 });
  a.value = h % 12 || 12;
}
document.querySelectorAll('.tin').forEach(box => {
  const [a, b] = box.querySelectorAll('input'),
    ap = box.querySelector('.ap');
  setAp(box, false);
  /* 시각을 적다가 눌러도 초점과 자판은 그대로 */
  ap.addEventListener('mousedown', e => box.contains(document.activeElement) && e.preventDefault());
  ap.onclick = () => {
    if (a.value === '0') hourIn(box);
    setAp(box, !+box.dataset.pm);
    Object.assign(box.dataset, { end: 0, own: 1 });
    updRows();
  };
  [a, b].forEach(el => {
    el.addEventListener('focus', () => el.select());
    el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '').slice(0, 2);
    });
  });
  a.addEventListener('input', () => {
    if (a.value.length < 2 && +a.value < 2) return; /* 0·1은 한 자리 더 기다림 */
    hourIn(box);
    b.focus();
  });
  b.addEventListener('keydown', e => {
    if (e.key === 'Backspace' && b.value === '') a.focus();
  });
  a.addEventListener('blur', () => {
    if (a.value === '0') hourIn(box);
  });
  b.addEventListener('blur', () => {
    if (b.value.length === 1) b.value = p2(+b.value);
  });
});
/* 할 일의 시각 칸이 비었으면 시간 미정 */
const noTm = () => kind === 'td' && [...$('fS').querySelectorAll('input')].every(x => x.value === '');
function setKind(k) {
  kind = k;
  $('wN').hidden = k !== 'td';
  if (k === 'ev' && getT('fS') == null) {
    /* 시간 없던 할 일을 일정으로: 시각이 있어야 해서 9시부터 한 시간 */
    setT('fS', NT_AT);
    setT('fE', NT_AT + 60);
  }
  setTimeout(syncPar);
  $('kind')
    .querySelectorAll('.chip')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  $('wE').hidden = k !== 'ev';
  $('moW').hidden = k !== 'ev';
  $('lT').textContent = _t(k === 'ev' ? '시작' : '시각');
  updMore();
  if ($('tTx')) updRows();
}
/* 줄 목록 수정 창: 날짜·시간·반복·한달에 표시·세부 할 일이 한 줄씩 늘 보이고 오른쪽에 지금 값.
   반복 줄을 누르면 위에 반복 고르는 팝업이 뜨고, 세부 할 일 줄을 누르면 세부 할 일 목록이 그 밑에 열림. 할 일일 때는 한달에 표시·세부 할 일 줄 없음 */
function updMore() {
  if (!$('rTx')) return;
  const u = repSel && $('repW').hidden && repTil() /* 팝업이 떠 있으면 거기 보임 */;
  $('rTx').textContent = repLab() + (u ? ' · ' + u : '');
  const ev = kind === 'ev',
    n = (editId ? items.filter(i => i.type === 'td' && i.parent === editId) : draftSubs).length;
  $('sRow').hidden = !ev;
  if (!ev) openPan('subP', false);
  $('sTx').textContent = n ? _t('{0}개', n) : _t('없음');
}
/* 날짜·시간은 한 줄씩. 날짜 줄은 누르면 흰 달력(js/datepick.js), 시간 줄은 누르면 지금 쓰는 시작·종료 칸이 밑에 열림 */
function updRows() {
  const v = $('fD').value;
  $('dTx').textContent = v ? `${D_.md(+v.slice(5, 7) - 1, +v.slice(8))} ${WDS[pd(v).getDay()]}` : '—';
  const s = getT('fS'),
    en = getT('fE');
  $('tTx').textContent = noTm() ? _t('미정') : s == null ? '—' : kind === 'ev' ? `${hm(s)} – ${en == null ? '' : hm(en)}` : hm(s);
}
const openTm = o => {
  $('tmW').hidden = !o;
  $('tRow').setAttribute('aria-expanded', o);
};
$('tRow').onclick = () => openTm($('tmW').hidden);
$('noT').onclick = () => {
  $('fS').querySelectorAll('input').forEach(x => (x.value = ''));
  updRows();
  openTm(false);
};
$('fD').addEventListener('change', updRows);
['fS', 'fE'].forEach(id => $(id).addEventListener('input', updRows));
const PAN = { subP: 'sRow' };
const openPan = (id, o) => {
  $(id).hidden = !o;
  $(PAN[id]).setAttribute('aria-expanded', o);
};
$('sRow').onclick = () => openPan('subP', $('subP').hidden);
$('fMo').onclick = e => {
  const b = e.currentTarget;
  b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
};
function setCat(c) {
  cat = okCat(c);
  $('cats').innerHTML = cats
    .map(
      x =>
        `<button type="button" class="cat" data-c="${esc(x.id)}" aria-pressed="${x.id === cat}"><i class="sw p-${x.p}"></i>${esc(x.name)}</button>`
    )
    .join('');
}
let par = null;
function dayEvents() {
  const d = $('fD').value;
  return items.filter(i => i.type === 'ev' && i.date === d).sort((a, b) => a.start - b.start);
}
function hostAt(date, m, skip) {
  const h = items
    .filter(i => i.type === 'ev' && i.id !== skip && i.date === date && i.start <= m && i.end > m)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  return h ? h.id : null;
}
function syncPar() {
  $('parW').hidden = true;
  const evs = dayEvents();
  if (par && !evs.some(e => e.id === par)) par = null;
  $('pars').innerHTML =
    `<button type="button" class="chip" data-par="" aria-pressed="${!par}">${_t('없음 (시각으로)')}</button>` +
    evs
      .map(
        e =>
          `<button type="button" class="chip" data-par="${esc(e.id)}" aria-pressed="${par === e.id}">${hm(e.start)} ${esc(e.title)}</button>`
      )
      .join('');
  $('lT').textContent = _t(kind === 'ev' ? '시작' : '시각');
  $('subW').hidden = kind !== 'ev';
  if (!$('subW').hidden) renderSubs();
}
function renderSubs() {
  $('subs').innerHTML =
    (editId ? items.filter(i => i.type === 'td' && i.parent === editId) : draftSubs)
      .map(
        t =>
          `<li class="${t.done ? 'done' : ''}"><button type="button" class="ck" data-sck="${esc(t.id)}" aria-label="${T_DONE}">${CHK}</button><span class="t" style="line-height:36px">${esc(t.title)}</span><button type="button" class="x" data-sx="${esc(t.id)}" aria-label="${_t('삭제')}">${_t('삭제')}</button></li>`
      )
      .join(''); /* 하나도 없을 때 "아직 없어요" 줄은 뺌: 네모 있는 새로 적는 줄만 */
  updMore();
}
function openSheet(it, p) {
  editId = it ? it.id : null;
  p = it || p;
  armed = false;
  par = p.parent || null;
  draftSubs = [];
  $('subI').value = '';
  setKind(p.type);
  setCat(okCat(p.cat));
  $('shT').textContent = _t(it ? '수정' : '추가');
  $('fT').value = it ? it.title : '';
  $('fStar').setAttribute('aria-pressed', !!(it && it.star));
  $('fMo').setAttribute('aria-checked', !!(it && it.mo));
  repPop(false);
  openPan('subP', false);
  openTm(false);
  $('fD').value = p.date;
  setT('fS', p.start);
  setT('fE', p.end);
  if (p.nt) $('noT').onclick();
  const sr0 = srOf(it),
    r0 = repOf(it);
  repDays = r0.repDays;
  setRep(r0.repSel);
  $('fRepTo').value = r0.until;
  setRepEnd(r0.until ? 'd' : '');
  $('endRep').hidden = !sr0;
  $('endRep').dataset.a = '';
  $('endRep').textContent = _t('이날부터 반복 끝내기');
  $('del').hidden = !it;
  $('del').classList.remove('armed');
  $('del').textContent = _t('삭제');
  $('err').hidden = true;
  syncPar();
  updMore();
  updRows();
  $('sheet').showModal();
}
const closeSheet = () => $('sheet').close();
let repSel = '';
/* 반복 고르는 팝업(#repW): 반복 줄을 덮고 뜸. 첫 줄은 되풀이할 요일, 둘째 줄은 매일·평일·주말, 셋째 줄은 끝나는 날과 완료(팝업만 닫음. 저장은 밑의 저장).
   요일을 켜고 끄면 매일·평일·주말도 같이 켜지고 꺼짐. 켜진 것을 다시 누르거나 요일을 다 끄면 "안 함".
   저장하는 값은 그대로: repSel(''·d·wd·we·w)과 w일 때의 요일 repDays(0 = 일), 끝나는 날 fRepTo(repEnd가 'd'일 때) */
const WKO = [1, 2, 3, 4, 5, 6, 0],
  REPS = { d: WKO, wd: [1, 2, 3, 4, 5], we: [6, 0] };
let repDays = [],
  repQ = ''; /* 마지막에 고른(또는 전에 저장한) 매일·평일·주말 */
$('repD').innerHTML = WKO.map(d => `<button type="button" data-w="${d}" aria-label="${D_.wdl(new Date(2027, 0, 3 + d))}"><b>${WDS[d]}</b></button>`).join('');
$('fRepToB').insertAdjacentHTML('afterbegin', `<svg viewBox="1 1 12 12" aria-hidden="true">${CAL}</svg>`);
$('rep').querySelectorAll('button').forEach(b => (b.dataset.t = _t(b.textContent))); /* 굵어져도 옆 글자가 안 밀리게(styles.css) */
const repOn = () => REPS[repSel] || (repSel ? repDays : []) /* 켜진 요일 */,
  repIs = () => Object.keys(REPS).find(k => eqJ([...REPS[k]].sort(), [...new Set(repOn())].sort())) || '' /* 켜진 요일이 매일·평일·주말과 같은지 */,
  repLab = () => {
    const q = repIs();
    return !repSel ? _t('안 함') : q ? $('rep').querySelector(`[data-r="${q}"]`).textContent : _t('매주') + ' ' + WKO.filter(d => repDays.includes(d)).map(d => WDS[d]).join(_t('·|요일 사이'));
  },
  /* 끝나는 날: 해가 바뀌고 한 해 가까이 뒤면 해도 */
  repTil = () => {
    const u = repEnd && $('fRepTo').value,
      d = $('fD').value || sel;
    return u ? _t('{0}까지', u.slice(0, 4) !== d.slice(0, 4) && u > addD(d, 330) ? D_.ymd(pd(u)) : D_.md(+u.slice(5, 7) - 1, +u.slice(8))) : '';
  };
function repDraw() {
  const L = repOn(),
    q = repIs();
  [...$('repD').children].forEach(b => b.setAttribute('aria-pressed', L.includes(+b.dataset.w)));
  $('rep')
    .querySelectorAll('button')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.r === q));
  $('reTx').textContent = repTil() || _t('계속');
  $('fRepToB').setAttribute('aria-label', `${_t('반복 끝나는 날')}, ${$('reTx').textContent}`);
  updMore();
}
const setDays = L => {
    repDays = L;
    repDraw();
  },
  setRep = r => {
    repSel = r;
    repQ = REPS[r] ? r : '';
    repDraw();
  };
let repEnd = ''; /* '' 계속, 'd' 고른 날짜까지 */
const setRepEnd = v => {
  repEnd = v;
  repDraw();
};
/* 켜진 요일을 L로. 하나도 없으면 안 함(끝나는 날도 없앰). q: 매일·평일·주말을 눌렀으면 그것.
   요일을 하나씩 눌러 다섯이나 일곱이 다 켜지면 화면에는 평일·매일로 보이지만 저장은 전처럼 요일마다(w).
   껐다 켜서 제자리로 돌아오면 전의 매일·평일·주말 그대로: 안 바꾼 반복이 바뀐 것이 되지 않게 */
const repPick = (L, q) => {
  repQ = q || repQ;
  repDays = WKO.filter(d => L.includes(d));
  repSel = !L.length ? '' : repQ && eqJ(REPS[repQ], repDays) ? repQ : 'w';
  if (!repSel) repEnd = $('fRepTo').value = '';
  repDraw();
};
$('repD').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = +b.dataset.w,
    L = repOn();
  repPick(L.includes(d) ? L.filter(x => x !== d) : [...L, d]);
};
$('rep').onclick = e => {
  const b = e.target.closest('button');
  if (b) b.dataset.r === repIs() ? repPick([]) : repPick(REPS[b.dataset.r], b.dataset.r);
};
/* 끝나는 날: 팝업 자리에 흰 달력. 달력 윗줄의 "계속"은 끝나는 날을 없앰 */
$('fRepToB').onclick = () => {
  const d = $('fD').value || sel,
    v = repEnd && $('fRepTo').value;
  dpOpen($('fRepToB'), {
    over: $('repW'),
    v,
    from: addD(d, 29),
    min: d,
    label: _t('반복 끝나는 날'),
    none: _t('계속'),
    on: u => {
      $('fRepTo').value = u;
      setRepEnd(u && 'd');
    }
  });
};
/* 자판이 떠 있으면 내린 뒤에 뜸(날짜 달력과 같음) */
const repPop = o => {
  const p = $('repW');
  if (!o === p.hidden) return;
  if (!o && p.contains(document.activeElement)) $('rRow').focus({ preventScroll: true });
  p.hidden = !o;
  $('rRow').setAttribute('aria-expanded', o);
  p.closest('.reprow').classList.toggle('on', o);
  updMore();
  if (!o) return;
  openTm(false); /* 펼친 시간 칸은 접음(팝업 밑으로 비져 나옴) */
  /* "주말"과 "완료"의 보이는 끝을 가운데 선의 끝에 맞춤: 끝 글자 오른쪽의 빈칸만큼 밖으로 */
  [
    [$('rep').lastElementChild, 500, 700] /* 고르면 굵어져서 가운데로 */,
    [$('repOk'), 700, 700]
  ].forEach(([b, ...W]) => {
    const f = getComputedStyle(b),
      gap = w => (k => k.l - 2 * k.o)(mInk(b.textContent.slice(-1), w, f.fontFamily));
    b.style.marginRight = `${(((gap(W[0]) + gap(W[1])) / -2) * parseFloat(f.fontSize)).toFixed(2)}px`;
  });
  p.scrollIntoView({ block: 'nearest' });
};
$('rRow').onclick = () => ($('repW').hidden ? kbDown($('sheet'), () => repPop(true)) : repPop(false));
$('repOk').onclick = () => repPop(false);
/* 팝업 밖을 누르면 닫음. 누른 것은 그대로 됨(저장도 한 번에). 창 밖을 눌렀을 때만 팝업만 닫고 창은 둠 */
document.addEventListener(
  'click',
  e => {
    if ($('repW').hidden || dpD.open || e.target.closest?.('.repbox, .endrep')) return;
    if (!e.target.isConnected || !$('sheet').open) return;
    repPop(false);
    if (e.target === $('sheet')) e.stopPropagation();
  },
  true
);
$('sheet').addEventListener('focusin', e => !$('repW').hidden && e.target !== $('sheet') && !e.target.closest('.repbox, .endrep') && e.target.matches(':focus-visible') && repPop(false));
$('sheet').addEventListener('cancel', e => {
  if ($('repW').hidden) return;
  e.preventDefault();
  repPop(false);
});
$('sheet').addEventListener('close', () => $('sheet').open || repPop(false));
$('fD').addEventListener('change', repDraw);
$('endRep').onclick = e => {
  const b = e.currentTarget;
  if (b.dataset.a !== '1') {
    b.dataset.a = '1';
    b.textContent = _t('한 번 더 누르면 이날부터 모두 지워요');
    return;
  }
  const it = items.find(i => i.id === editId);
  if (!it) return;
  const mate = x => x.sid && srKey(x.sid) === srKey(it.sid);
  srStopAll(it.sid, addD(it.date, -1));
  items = items.filter(i => !(mate(i) && i.date >= it.date));
  save();
  render();
  closeSheet();
};
$('fStar').onclick = e => {
  const b = e.currentTarget;
  b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
};
function newAt(m, type, parent) {
  m = Math.min(Math.max(0, Math.round(m / 30) * 30), 1410);
  const pe = parent && items.find(i => i.id === parent);
  openSheet(null, {
    type,
    date: sel,
    start: m,
    end: Math.min(m + 60, 1440),
    cat: pe ? pe.cat : cats[0].id,
    parent: parent || null
  });
}
const fail = t => {
  $('err').textContent = t;
  $('err').hidden = false;
  kbShow($('err'));
};
/* 있는 일정·할 일을 새 값으로 바꿈. 고치는 창의 저장과 한달에서 끌어 옮기기(views.js mMoveApply)가 같이 씀 */
function itChange(it0, { kind, title, date, s, en, cat, parent, star, mo, nt }) {
  const tm0 = it0.start !== s || it0.date !== date,
    d0 = it0.date,
    s0 = it0.start,
    e0 = it0.end;
  Object.assign(it0, { type: kind, title, date, start: s, end: en, cat, parent, star });
  if (mo) it0.mo = true;
  else delete it0.mo;
  if (tm0) delete it0.row;
  ntSet(it0, nt);
  if (d0 !== date) delete it0.ord; /* 다른 날로 옮기면 그날 맨 밑(시각 순) */
  /* 반복 중 하루만 날짜를 옮기면 원래 날짜에는 다시 만들지 않음 */
  if (it0.sid && d0 !== date) {
    const sk = series.find(x => x.sid === it0.sid);
    if (sk) (sk.skip = sk.skip || []).push(d0);
  }
  /* 세부 할 일은 일정이 움직인 만큼만 같이 움직임. 새 시간 밖으로 나가면 일정 시작 시각으로 */
  if (kind === 'ev')
    items.forEach(i => {
      if (i.parent === it0.id) {
        i.date = date;
        if (s !== s0 || en !== e0) {
          let m = i.start + s - s0;
          if (m < s || m >= en) m = s;
          i.start = i.end = m;
        }
      }
    });
}
/* 규칙을 그날까지로 끝냄. 이미 더 일찍 끝났으면 그대로 */
const srStop = (x, d) => {
  if (!x.until || x.until > d) x.until = d;
};
/* 묶음 전체를 d까지로 끝냄. 전에 뺀 요일은 하루 더 일찍: 지금 쓰는 요일(srLive)과 섞이지 않게 */
const srStopAll = (sid, d) => {
  const L = srLive(sid);
  series.filter(x => srKey(x.sid) === srKey(sid)).forEach(x => srStop(x, L.includes(x) ? d : addD(d, -1)));
};
/* date부터(date 포함) 그 요일이 처음 오는 날 */
const wdFrom = (date, w) => addD(date, (w - wdOf(date) + 7) % 7);
/* 규칙을 date부터 바꿈: 뒤에 만들어 둔 날은 지우고(이미 한 것은 남김) 새 규칙으로 다시 만들게 함. 새로 쓰는 규칙들을 돌려줌.
   매주의 요일만 더하고 뺄 때 그대로 둔 요일은 건드리지 않음 */
function srTurn(sr, { kind, title, date, s, en, cat, star, repSel, repDays, nt }) {
  const key = srKey(sr.sid),
    G = series.filter(x => srKey(x.sid) === key),
    keep = repSel === 'w' ? srLive(sr.sid).filter(x => x.r === 'w' && repDays.includes(wdOf(x.from))) : [],
    on = [...keep],
    has = w => on.some(x => wdOf(x.from) === w),
    fresh = [];
  /* 그대로 두는 요일이라도 date보다 뒤에 시작했으면 date 다음부터로 당김. 그 사이에 전 규칙으로 만들어 둔 다른 요일은 지움 */
  keep.forEach(x => {
    const w = wdOf(x.from),
      from = wdFrom(addD(date, 1), w);
    if (x.from <= from) return;
    items = items.filter(i => !(i.sid === x.sid && i.date > date && i.date < x.from && !i.done && wdOf(i.date) !== w));
    x.from = from;
    fresh.push(x);
  });
  if (repSel !== 'w' || (sr.r !== 'w' && repDays.includes(wdOf(date)) && !has(wdOf(date)))) {
    Object.assign(sr, { r: repSel, from: date });
    on.push(sr);
    fresh.push(sr);
  }
  G.forEach(x => on.includes(x) || srStop(x, addD(date, -1)));
  const kept = new Set(keep.map(x => x.sid));
  items = items.filter(i => !(i.sid && srKey(i.sid) === key && !kept.has(i.sid) && i.date > date && !i.done));
  /* 새로 시작하는 요일. date에는 고치고 있는 것이 이미 있으니 그다음부터 */
  if (repSel === 'w')
    repDays
      .filter(w => !has(w))
      .forEach(w => {
        const from = wdFrom(addD(date, 1), w),
          sid = key + '.' + from;
        let x = G.find(q => q.sid === sid);
        if (!x) series.push((x = { sid, type: kind, title, start: s, end: en, cat, star, ...(nt ? { nt } : {}), r: 'w', from, skip: [] }));
        Object.assign(x, { r: 'w', from }); /* 끝나 있던 것을 다시 쓸 때 */
        on.push(x);
        fresh.push(x);
      });
  /* 묶음의 다른 요일이 이미 차지했거나 지운 날에는 또 만들지 않음 */
  fresh.forEach(x => {
    const no = [
      ...items.filter(i => i.sid && i.sid !== x.sid && srKey(i.sid) === key).map(i => i.date),
      ...G.filter(q => q !== x).flatMap(q => q.skip || [])
    ].filter(d => d > date && repOk(x.r, d, x.from));
    if (no.length) x.skip = [...new Set([...(x.skip || []), ...no])].sort();
  });
  return on;
}
/* 바꾼(또는 새로 적은) 것의 반복 규칙을 맞추고 모자란 날을 만듦 */
function itSeries(it0, v) {
  const { kind, title, date, s, en, cat, star, repSel, repDays, until, nt } = v,
    sr = srOf(it0);
  if (sr) {
    const mate = i => i.sid && srKey(i.sid) === srKey(sr.sid);
    if (!repSel) {
      srStopAll(sr.sid, date);
      items = items.filter(i => !(mate(i) && i.date > date));
    } else {
      const old = repOf(it0),
        same = repSel === old.repSel && (repSel !== 'w' || eqJ([...repDays].sort(), [...old.repDays].sort())),
        on = same ? srLive(sr.sid) : srTurn(sr, v);
      series.filter(mate).forEach(x => {
        if (!on.includes(x)) return until && srStop(x, addD(until, -1)); /* 전에 뺀 요일도 새 기간을 안 넘게 */
        Object.assign(x, { type: kind, title, start: s, end: en, star });
        if (nt) x.nt = true;
        else delete x.nt;
        if (until) x.until = until;
        else delete x.until;
      });
      items.forEach(i => {
        if (mate(i) && i.date > date) {
          ntSet(Object.assign(i, { type: kind, title, start: s, end: kind === 'td' ? s : en, star }), nt);
        }
      });
      /* 기간이 줄면 그 뒤 것은 지움(이미 한 것은 남김) */
      if (until) items = items.filter(i => !(mate(i) && i.date > until && !i.done));
    }
  } else if (repSel) {
    const sid = uid();
    it0.sid = sid;
    /* 매주는 요일마다 하나씩, 고른 날짜부터 빨리 오는 순서로. 고른 날짜의 요일을 안 골랐으면 그날은 적은 것 하나만 있음 */
    (repSel === 'w' ? repDays.map(w => wdFrom(date, w)).sort() : [date]).forEach((from, n) =>
      series.push({
        sid: n ? sid + '.' + from : sid,
        type: kind,
        title,
        start: s,
        end: en,
        cat,
        star,
        ...(nt ? { nt } : {}),
        r: repSel,
        from,
        skip: [],
        ...(until ? { until } : {})
      })
    );
  }
  genSeries();
}
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('fT').value.trim(),
    date = $('fD').value;
  let s = getT('fS');
  let en = getT('fE');
  const nt = noTm();
  if (nt) s = NT_AT;
  if (!title) return fail(_t('제목을 입력해 주세요'));
  if (!date || s == null) return openTm(true), fail(_t('날짜와 시각을 정해 주세요'));
  const until = repSel && repEnd ? $('fRepTo').value : '';
  if (repSel && repEnd && (!until || until < date)) return repPop(true), fail(_t('반복 끝나는 날이 시작 날짜보다 빠름'));
  if (kind === 'td') en = s;
  else {
    if (en === 0) en = 1440;
    if (en == null || en <= s) return openTm(true), fail(_t('종료가 시작보다 늦어야 해요'));
  }
  /* 할 일은 시각으로 소속이 정해짐: 그 시각을 품은 일정(가장 짧은 것) 아래로 */
  const op =
    par && items.find(i => i.id === par && i.type === 'ev' && i.date === date && i.start <= s && i.end > s);
  const parent = kind === 'td' && !nt ? (op ? op.id : hostAt(date, s, editId)) : null;
  const star = $('fStar').getAttribute('aria-pressed') === 'true',
    mo = kind === 'ev' && $('fMo').getAttribute('aria-checked') === 'true';
  const v = { kind, title, date, s, en, cat, parent, star, mo, repSel, repDays, until, nt };
  /* 추가를 안 누르고 적어만 둔 세부 할 일도 같이 저장 */
  const sub = kind === 'ev' ? $('subI').value.trim().slice(0, 200) : '';
  if (sub) draftSubs.push({ title: sub, done: false });
  $('subI').value = '';
  let it0 = null;
  if (editId) {
    it0 = items.find(i => i.id === editId);
    itChange(it0, v);
  } else {
    it0 = { id: uid(), type: kind, title, date, start: s, end: en, cat, done: false, parent, star, ...(mo ? { mo } : {}), ...(nt ? { nt } : {}) };
    items.push(it0);
  }
  if (kind === 'ev')
    draftSubs.forEach(d =>
      items.push({
        id: uid(),
        type: 'td',
        title: d.title,
        date,
        start: s,
        end: s,
        cat,
        done: d.done,
        parent: it0.id
      })
    );
  draftSubs = [];
  itSeries(it0, v);
  sel = date;
  save();
  render();
  closeSheet();
});
$('del').onclick = () => {
  if (!armed) {
    armed = true;
    $('del').classList.add('armed');
    $('del').textContent = _t('한 번 더');
    return;
  }
  const dI = items.find(i => i.id === editId),
    dS = dI && dI.sid && series.find(x => x.sid === dI.sid);
  if (dS) (dS.skip = dS.skip || []).push(dI.date);
  items = items.filter(i => i.id !== editId);
  items.forEach(i => {
    if (i.parent === editId) i.parent = null;
  });
  save();
  render();
  closeSheet();
};
$('cc').onclick = closeSheet;
$('pars').addEventListener('click', e => {
  const b = e.target.closest('[data-par]');
  if (!b) return;
  par = b.dataset.par || null;
  const pe = par && items.find(i => i.id === par);
  if (pe) setCat(pe.cat);
  syncPar();
});
$('fD').addEventListener('change', syncPar);
$('subs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (!editId) {
    if (b.dataset.sck) {
      const t = draftSubs.find(i => i.id === b.dataset.sck);
      if (t) t.done = !t.done;
    } else if (b.dataset.sx) draftSubs = draftSubs.filter(i => i.id !== b.dataset.sx);
    renderSubs();
    return;
  }
  if (b.dataset.sck) {
    const t = items.find(i => i.id === b.dataset.sck);
    if (t) t.done = !t.done;
  } else if (b.dataset.sx) items = items.filter(i => i.id !== b.dataset.sx);
  save();
  renderSubs();
  render();
});
/* 아이폰 한글 자판은 마지막 글자를 쥐고 있어서, 칸을 비워도 다음에 적는 글 앞에 그 글자가 다시 붙음.
   보이지 않는 옆 칸(#subK)에 초점을 줬다가 바로 돌아오면 놓음. 자판은 떠 있는 채로 */
const subNext = () => {
  if (document.activeElement === $('subI')) $('subK').focus({ preventScroll: true });
  kbGo($('subI'));
};
const addSub = () => {
  const v = $('subI').value.trim();
  if (!v) return;
  if (!editId) {
    draftSubs.push({ id: uid(), title: v.slice(0, 200), done: false });
    $('subI').value = '';
    renderSubs();
    subNext();
    return;
  }
  const ev = items.find(i => i.id === editId);
  items.push({
    id: uid(),
    type: 'td',
    title: v,
    date: ev.date,
    start: ev.start,
    end: ev.start,
    cat: ev.cat,
    done: false,
    parent: ev.id
  });
  $('subI').value = '';
  save();
  renderSubs();
  render();
  subNext();
};
$('subB').onclick = addSub;
/* 엔터 = 추가. 글자를 만드는 중에 누른 엔터는 글자가 다 들어간 뒤에 추가(마지막 글자가 빠지거나 한 번 더 들어가지 않게).
   일본어처럼 바꿀 글자를 고르는 엔터는 고르기만 하고, 한 번 더 누르면 추가 */
let subEnt = false,
  subCe = -1e6;
$('subI').addEventListener('keydown', e => {
  subEnt = e.key === 'Enter' && e.isComposing;
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.keyCode === 229 && performance.now() - subCe < 100) return; /* 사파리는 고르는 엔터를 다 고른 뒤에 알림 */
  e.preventDefault();
  addSub();
});
$('subI').addEventListener('compositionend', e => {
  if (subEnt && /[ㄱ-ㆎ가-힣]$/.test(e.data)) setTimeout(addSub);
  subEnt = false;
  subCe = performance.now();
});
$('sheet').addEventListener('click', e => {
  if (e.target === $('sheet') && Date.now() - ($('sheet')._kbAt || 0) > 500) closeSheet(); /* 자판 때문에 창이 막 위로 옮겨진 직후의 창 밖 누름은 무시 */
});
$('kind').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (b) setKind(b.dataset.k);
});
$('cats').addEventListener('click', e => {
  const b = e.target.closest('.cat');
  if (b) setCat(b.dataset.c);
});
$('add').onclick = () => newAt(sel === T ? nowMin() : 540, 'ev');

$('week').addEventListener('click', e => {
  const b = e.target.closest('.day');
  if (b) {
    sel = b.dataset.d;
    render();
  }
});
const shift = n => {
  const d = pd(sel);
  if (view === 'month') {
    sel = ymd(new Date(d.getFullYear(), d.getMonth() + Math.sign(n), 1));
  } else {
    d.setDate(d.getDate() + n);
    sel = ymd(d);
  }
  render();
};
/* 하루·시계에서 주를 넘기면 그 주 월요일로 */
const goWeek = n => {
  sel = addD(ymd(weekStart(sel)), n);
  render();
};
/* 한달 화면에서는 화살표도 한 달씩 */
$('prev').onclick = () => (view === 'month' ? shift(-1) : goWeek(-7));
$('next').onclick = () => (view === 'month' ? shift(1) : goWeek(7));
$('wkn').onclick = e => {
  const b = e.target.closest('[data-sh]');
  if (b) shift(+b.dataset.sh * 7);
};
$('goT').onclick = () => {
  sel = T;
  render();
  if (view === 'day') scrollToTime(nowMin());
};
/* 미리보기 화면에서는 확인 창(confirm)이 막혀 있어서, 버튼을 한 번 더 누르는 방식으로 확인 */
const disarm = btn => {
  if (btn.dataset.armed !== '1') return false;
  btn.dataset.armed = '';
  clearTimeout(btn._t);
  btn.classList.remove('armed');
  if (btn._lab != null) btn.innerHTML = btn._lab;
  return true;
};
const arm = (btn, msg) => {
  if (disarm(btn)) return true;
  btn._lab = btn.innerHTML;
  btn.dataset.armed = '1';
  btn.classList.add('armed');
  btn.innerHTML = msg;
  clearTimeout(btn._t);
  btn._t = setTimeout(() => disarm(btn), 4000);
  return false;
};
document.addEventListener('click', e => {
  const cb = e.target.closest('.clr');
  if (cb) {
    if (!arm(cb, _t('한 번 더 누르면 모두 지워져요<small>되돌릴 수 없어요</small>'))) return;
    if ($('bkSheet').open) $('bkSheet').close();
    items = [];
    series = [];
    rest = {};
    inbox = [];
    memos = {};
    dmemos = {};
    mevs = {};
    mrng = [];
    qcal = [];
    sample = false;
    /* 직접 만든 분류 이름과 수면 시간(날짜별·기본)도 기록이라 처음 상태로. 수면 띠 표시/끄기는 화면 설정이라 그대로 */
    cats = [{ id: 'c1', name: _t('기본'), p: 'line' }];
    slp = { ...SLP0, mode: slp.mode };
    /* 화면 뒤에 남아 있던 것: 가져온 캘린더 글·되돌리기, 고른 백업, 적다 만 글, 영수증 그림 */
    cinSrc = cinNow = cinUndo = bkData = null;
    editId = null;
    draftSubs = [];
    ['fT', 'subI', 'cinT', 'dpi'].forEach(id => $(id) && ($(id).value = ''));
    ['cinL', 'subs', 'rcw', 'prt', 'mevSheet', 'bkAskT'].forEach(id => $(id) && ($(id).innerHTML = ''));
    $('mUndo')?.remove();
    /* 통째로 바꿔 저장. 안 되면 저장돼 있던 글을 먼저 지우고 한 번 더 */
    if (!saveBoth(true)) {
      try {
        [KEY, SKEY].forEach(k => localStorage.removeItem(k));
      } catch (_) {}
      saveSlp(true);
      save(true);
    }
    render();
  }
});
/* 끌기: 길게 눌러(마우스는 바로) 위아래로 끌면
   빈 곳 → 그 범위로 새 일정 / 일정 이름 → 일정(과 세부 할 일) 시간 이동 / 할 일 → 시각 이동(소속 자동) */
let drag = null,
  dragJustEnded = false;
const snap = m => Math.max(0, Math.min(1440, Math.round(m / 15) * 15));
let hitRows = [];
function tlY(cy) {
  return cy - $('tl').getBoundingClientRect().top;
}
const hostHit = y => {
  const h = hitRows.filter(r => y >= r.top && y < r.bot);
  return h.length ? h[h.length - 1] : null;
};
const hostY = y => {
  const h = hostHit(y);
  return h ? h.id : null;
};
const rowY = y => {
  const h = hostHit(y),
    R = H / 2;
  return h ? Math.max(0, Math.floor((y - h.top) / R)) : null;
};
function ghost(top, h, txt, left, right) {
  let g = $('ghost');
  if (!g) {
    g = document.createElement('div');
    g.id = 'ghost';
    g.className = 'ghost';
    $('tl').appendChild(g);
  }
  Object.assign(g.style, { top: top + 'px', height: h + 'px', left, right });
  g.textContent = txt;
}
function dragStart() {
  drag.on = true;
  lastCY = drag.y0;
  lastCX = drag.x0;
  $('tl').classList.add('dragging');
  const lifted = drag.chip || drag.el;
  if (lifted) {
    lifted.classList.add('lift');
    document.body.classList.add('ibdrag');
    if (drag.chip) document.body.classList.add('dtdrag');
    let a = $('dav');
    if (!a) {
      a = document.createElement('div');
      a.id = 'dav';
      document.body.appendChild(a);
    }
    a.textContent = drag.it.title;
    a.hidden = false;
    moveAv(drag.x0, drag.y0);
  }
  requestAnimationFrame(autoScroll);
}
/* 손가락은 ms만큼 누르고 있으면 들림(짧게 떨림). 마우스는 움직이면 바로 */
const holdDrag = (e, ms) => {
  if (!drag.touch) return;
  drag.timer = setTimeout(() => {
    if (!drag) return;
    if (navigator.vibrate)
      try {
        navigator.vibrate(10);
      } catch (_) {}
    dragStart();
    dragMove(e.clientY);
  }, ms);
};
$('tl').addEventListener('pointerdown', e => {
  if (e.button > 0 || e.target.closest('[data-ck]') || e.target.closest('[data-slp]')) return;
  const r = $('tl').getBoundingClientRect(),
    x = e.clientX - r.left;
  if (x < 24) return;
  const et = e.target.closest('.et'),
    td = e.target.closest('.td [data-id]');
  const m0 = mAt(e.clientY - r.top);
  drag = { x0: e.clientX, y0: e.clientY, m0, on: false, touch: e.pointerType !== 'mouse' };
  if (et) {
    drag.mode = 'ev';
    drag.it = items.find(i => i.id === et.dataset.id);
    drag.el = et;
  } else if (td) {
    drag.mode = 'td';
    drag.it = items.find(i => i.id === td.dataset.id);
    drag.el = td.closest('.td');
  } else if (x < r.width * 0.48) drag.mode = 'new';
  else {
    drag = null;
    return;
  }
  holdDrag(e, drag.el ? 250 : 320);
});
/* 할 일이 놓일 자리 미리보기: 일정 칸 안이면 그 줄, 빈 곳이면 그 시각 */
function tdGhost(d, m) {
  const a = Math.min(1425, snap(m)),
    hh = hostHit(d.y),
    gy = hh ? hh.top + rowY(d.y) * (H / 2) : yAt(a);
  d.a = a;
  ghost(gy, H / 2, hh ? d.it.title : `${d.it.title} ${hm(a)}`, 'calc(48% + 6px)', '0');
}
function dragMove(cy) {
  const m = mAt(tlY(cy)),
    d = drag;
  d.y = tlY(cy);
  if (d.mode === 'new') {
    const a = snap(Math.min(d.m0, m)),
      b = Math.max(a + 15, snap(Math.max(d.m0, m)));
    d.a = a;
    d.b = b;
    ghost(yAt(a), yAt(b) - yAt(a), _t('새 일정 {0}–{1}', hm(a), hm(b)), '24px', 'calc(52% + 4px)');
  } else if (
    d.mode === 'ev' &&
    (d.sw = lastCX - $('tl').getBoundingClientRect().left > $('tl').getBoundingClientRect().width * 0.48)
  ) {
    const a = Math.min(1425, snap(m));
    d.a = a;
    ghost(yAt(a), 20, _t('할 일로 · {0} {1}', d.it.title, hm(a)), 'calc(48% + 6px)', '0');
  } else if (d.mode === 'ev') {
    const len = d.it.end - d.it.start;
    let a = snap(d.it.start + (m - d.m0));
    a = Math.min(a, 1440 - len);
    d.a = a;
    d.b = a + len;
    ghost(
      yAt(a),
      Math.max(yAt(a + len) - yAt(a), 18),
      `${d.it.title} ${hm(a)}–${hm(a + len)}`,
      '24px',
      'calc(52% + 4px)'
    );
  } else if (d.mode === 'ib' || d.mode === 'nt') {
    /* 들기만 하고 안 옮기면 놓아도 그대로 */ if (!d.mv) {
      if (Math.hypot(lastCX - d.x0, cy - d.y0) < 16) {
        d.a = null;
        return;
      }
      d.mv = true;
    }
    /* 옆 글자("덤프"/"오늘") 위: 그쪽으로 옮길 자리. 글자가 작아서 둘레까지 넉넉히 받음 */
    const tg = document.querySelector('#dump .dt[aria-pressed="false"]'),
      tr = tg.getBoundingClientRect();
    d.to = lastCX > tr.left - 14 && lastCX < tr.right + 24 && cy > tr.top - 16 && cy < tr.bottom + 16;
    tg.classList.toggle('hot', d.to);
    $('dav').textContent = d.to ? _t((d.mode === 'nt' ? '덤프' : ntDay()) + '로 · {0}', d.it.title) : d.it.title;
    moveAv(lastCX, cy);
    if (d.to) {
      d.a = null;
      $('ghost')?.remove();
      return;
    }
    const hb = $('week').getBoundingClientRect().bottom;
    if (cy < hb) {
      d.a = null;
      const g = $('ghost');
      if (g) g.remove();
      return;
    }
    const r = $('tl').getBoundingClientRect();
    d.ev = lastCX - r.left < r.width * 0.48;
    if (d.ev) {
      const a = Math.min(1380, snap(m));
      d.a = a;
      d.b = a + 60;
      ghost(yAt(a), yAt(a + 60) - yAt(a), `${d.it.title} ${hm(a)}–`, '24px', 'calc(52% + 4px)');
    } else {
      tdGhost(d, m);
    }
  } else if (
    d.mode === 'td' &&
    (d.sw = lastCX - $('tl').getBoundingClientRect().left < $('tl').getBoundingClientRect().width * 0.48)
  ) {
    const a = Math.min(1380, snap(m));
    d.a = a;
    d.b = a + 60;
    ghost(
      yAt(a),
      yAt(a + 60) - yAt(a),
      _t('일정으로 · {0} {1}–', d.it.title, hm(a)),
      '24px',
      'calc(52% + 4px)'
    );
  } else {
    tdGhost(d, m);
  }
}
/* 끌 때 화면 끝에 가까우면 자동 스크롤 */
let lastCY = 0,
  lastCX = 0;
function autoScroll() {
  if (!drag || !drag.on) return;
  const dk = document.body.classList.contains('ibdrag')
      ? innerHeight
      : document.querySelector('.dock').getBoundingClientRect().top,
    top = $('week').getBoundingClientRect().bottom;
  let v = 0;
  if (lastCY < top + 40) v = -Math.min(14, (top + 40 - lastCY) / 3);
  else if (lastCY > dk - 40 && lastCY < dk) v = Math.min(14, (lastCY - dk + 40) / 3);
  if (v) {
    scrollBy(0, v);
    dragMove(lastCY);
  }
  requestAnimationFrame(autoScroll);
}
/* 덤프 → 보고 있는 날(시간 미정) / 그날 → 덤프. 덤프에는 글만 남으므로 날짜·중요 표시·분류는 빠지고, 반복은 그날 것만 뺌. 4초 동안 되돌리기 */
function ntMove(it, day) {
  const before = JSON.stringify({ mevs, mrng, n: syncN, items, series, inbox });
  if (day) {
    inbox = inbox.filter(i => i.id !== it.id);
    items.push(ntSet({ id: uid(), type: 'td', date: sel, title: it.title, cat: cats[0].id, done: false }, true));
  } else {
    const s = it.sid && series.find(x => x.sid === it.sid);
    if (s) (s.skip = s.skip || []).push(it.date);
    items = items.filter(i => i.id !== it.id);
    inbox.push({ id: uid(), title: it.title, done: false });
  }
  save();
  render();
  mUndoShow(before);
}
$('dump').addEventListener('pointerdown', e => {
  const c = e.target.closest('.dchip');
  if (!c || e.button > 0 || e.target.closest('.cx')) return;
  const nt = dumpTab === 'nt',
    it = nt ? items.find(i => i.id === c.dataset.id) : inbox.find(i => i.id === c.dataset.dp);
  if (!it) return;
  drag = {
    x0: e.clientX,
    y0: e.clientY,
    m0: 0,
    on: false,
    touch: e.pointerType !== 'mouse',
    mode: nt ? 'nt' : 'ib',
    it,
    chip: c
  };
  holdDrag(e, 250);
});
$('dump').addEventListener(
  'touchmove',
  e => {
    if (drag && drag.on) e.preventDefault();
  },
  { passive: false }
);
$('dump').addEventListener('click', e => {
  if (dragJustEnded) return (dragJustEnded = false);
  const dt = e.target.closest('[data-dt]');
  if (dt) {
    if (dt.dataset.dt === dumpTab) return;
    const on = document.activeElement === $('dpi');
    dumpTab = dt.dataset.dt;
    dumpFull = null;
    if ($('chips')) $('chips').scrollTop = 0;
    renderDump();
    if (on) $('dpi').focus({ preventScroll: true });
    return;
  }
  if (e.target.closest('[data-ck]')) ntHold();
  if (tapItem(e)) return;
  if (e.target.closest('#dmore')) {
    dumpOpen = !dumpOpen;
    dumpFull = null;
    renderDump();
    return;
  }
  /* 잘린 글을 누르면 그 글만 펼침. 접혀 있으면 목록도 같이 폄 */
  const ct = e.target.closest('.dg.cut .dchip');
  if (ct) {
    const id = ct.dataset.dp;
    dumpFull = dumpFull === id ? null : id;
    if (dumpFull) dumpOpen = true;
    renderDump();
    const n = document.querySelector('#chips .dg.o');
    if (n) n.scrollIntoView({ block: 'nearest' });
    return;
  }
  const x = e.target.closest('[data-dpx]');
  if (x) {
    const before = JSON.stringify({ mevs, mrng, n: syncN, items, series, inbox });
    if (dumpTab === 'nt') {
      /* 반복이면 이날 것만 */
      const it = items.find(i => i.id === x.dataset.dpx),
        s = it?.sid && series.find(q => q.sid === it.sid);
      if (s) (s.skip = s.skip || []).push(it.date);
      items = items.filter(i => i !== it);
    } else inbox = inbox.filter(i => i.id !== x.dataset.dpx);
    save();
    render();
    mUndoShow(before, '지움');
  }
});
$('dump').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('dpi').value.trim();
  if (!v) return;
  $('dpi').value = '';
  if (dumpTab === 'nt') items.push(ntSet({ id: uid(), type: 'td', date: sel, title: v, cat: cats[0].id, done: false }, true));
  else inbox.push({ id: uid(), title: v, done: false });
  save();
  render();
  if (dumpOpen) $('chips').scrollTop = 1e5;
  $('dpi').focus({ preventScroll: true });
});
/* 적기를 눌러도 적는 칸의 초점이 그대로: 자판이 내려갔다 다시 뜨지 않게 */
$('dump').addEventListener('mousedown', e => e.target.closest('[type=submit],[data-dt]') && document.activeElement === $('dpi') && e.preventDefault());
window.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x0,
    dy = e.clientY - drag.y0;
  if (!drag.on) {
    if (drag.touch) {
      if (Math.hypot(dx, dy) > (drag.chip || drag.el ? 14 : 8)) {
        clearTimeout(drag.timer);
        drag = null;
      }
      return;
    }
    if (Math.hypot(dx, dy) > 4) dragStart();
    else return;
  }
  lastCY = e.clientY;
  lastCX = e.clientX;
  if (drag.chip || drag.el) moveAv(e.clientX, e.clientY);
  dragMove(e.clientY);
});
$('tl').addEventListener(
  'touchmove',
  e => {
    if (drag && drag.on) e.preventDefault();
  },
  { passive: false }
);
function moveAv(x, y) {
  const a = $('dav');
  if (!a) return;
  const w = a.offsetWidth,
    l = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2));
  a.style.transform = `translate(${Math.round(l)}px,${Math.round(y - a.offsetHeight - 28)}px)`;
}
function dragEnd(cancel) {
  if (!drag) return;
  clearTimeout(drag.timer);
  const d = drag;
  drag = null;
  if (d.chip || d.el) {
    (d.chip || d.el).classList.remove('lift');
    document.body.classList.remove('ibdrag', 'dtdrag');
    document.querySelector('#dump .dt.hot')?.classList.remove('hot');
    const a = $('dav');
    if (a) a.hidden = true;
  }
  const g = $('ghost');
  if (g) g.remove();
  $('tl').classList.remove('dragging');
  if (d.on && d.chip) {
    dragJustEnded = true;
    setTimeout(() => (dragJustEnded = false), 400);
  }
  if (d.on && !cancel && d.to) return ntMove(d.it, d.mode === 'ib');
  if (!d.on || cancel || d.a == null) return;
  dragJustEnded = true;
  setTimeout(() => (dragJustEnded = false), 400);
  if (d.mode === 'new') {
    openSheet(null, { type: 'ev', date: sel, start: d.a, end: d.b, cat: cats[0].id });
  } else if (d.mode === 'ev' && d.sw) {
    const id = d.it.id;
    items.forEach(i => {
      if (i.parent === id) i.parent = null;
    });
    Object.assign(d.it, { type: 'td', start: d.a, end: d.a, done: false, parent: hostAt(sel, d.a, id) });
    save();
    render();
  } else if (d.mode === 'td' && d.sw) {
    Object.assign(d.it, { type: 'ev', start: d.a, end: d.b, parent: null });
    save();
    render();
  } else if (d.mode === 'ev') {
    const dl = d.a - d.it.start;
    d.it.start = d.a;
    d.it.end = d.b;
    items.forEach(i => {
      if (i.parent === d.it.id) {
        i.start += dl;
        i.end = i.start;
      }
    });
    save();
    render();
  } else if (d.mode === 'nt') {
    ntSet(d.it, false);
    if (d.ev) Object.assign(d.it, { type: 'ev', start: d.a, end: d.b, parent: null });
    else Object.assign(d.it, { start: d.a, end: d.a, parent: hostY(d.y) || hostAt(sel, d.a, null), row: rowY(d.y) });
    save();
    render();
  } else if (d.mode === 'ib') {
    inbox = inbox.filter(i => i.id !== d.it.id);
    if (d.ev)
      items.push({
        id: uid(),
        type: 'ev',
        date: sel,
        start: d.a,
        end: d.b,
        title: d.it.title,
        cat: cats[0].id,
        done: false
      });
    else
      items.push({
        id: uid(),
        type: 'td',
        date: sel,
        start: d.a,
        end: d.a,
        title: d.it.title,
        cat: cats[0].id,
        done: false,
        row: rowY(d.y),
        parent: hostY(d.y) || hostAt(sel, d.a, null)
      });
    save();
    render();
  } else {
    d.it.start = d.it.end = d.a;
    d.it.parent = hostY(d.y) || hostAt(sel, d.a, null);
    d.it.row = rowY(d.y);
    save();
    render();
  }
}
window.addEventListener('pointerup', () => dragEnd(false));
window.addEventListener('pointercancel', () => dragEnd(true));
$('tl').addEventListener('click', e => {
  if (dragJustEnded) {
    dragJustEnded = false;
    return;
  }
  {
    const sb = e.target.closest('[data-slp]');
    if (sb) {
      openSlpSheet(sb.dataset.slp);
      return;
    }
  } /* 수면 띠를 누르면 수면 시간 수정 창: 위 띠=어젯밤 취침·오늘 기상, 아래 줄=오늘 밤 취침 */
  if (tapItem(e)) return;
  const r = $('tl').getBoundingClientRect(),
    x = e.clientX - r.left;
  if (x < 24) return;
  const m = mAt(e.clientY - r.top);
  if (x > r.width * 0.48) newAt(Math.floor(m / 15) * 15, 'td', hostAt(sel, m));
  else newAt(m, 'ev');
});
/* 카테고리 편집 */
let delArm = null;
function renderCats() {
  $('catList').innerHTML = cats
    .map(
      c =>
        `<li><button type="button" class="swb" data-pat="${esc(c.id)}" aria-label="${esc(_t('{0} 무늬 바꾸기', c.name))}"><i class="sw p-${c.p}"></i></button><input class="fld" data-name="${esc(c.id)}" value="${esc(c.name)}" maxlength="10" aria-label="${_t('이름')}"><button type="button" class="x${delArm === c.id ? ' armed' : ''}" data-cdel="${esc(c.id)}"${cats.length < 2 ? ' disabled' : ''}>${_t(delArm === c.id ? '한 번 더' : '삭제')}</button></li>`
    )
    .join('');
}
function syncSheetCats() {
  if ($('sheet').open) setCat(cat);
}

$('catList').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.pat) {
    const c = cats.find(x => x.id === b.dataset.pat);
    c.p = PATS[(PATS.indexOf(c.p) + 1) % PATS.length];
    delArm = null;
  } else if (b.dataset.cdel) {
    const id = b.dataset.cdel;
    if (cats.length < 2) return;
    if (delArm !== id) {
      delArm = id;
    } else {
      cats = cats.filter(x => x.id !== id);
      items.forEach(i => {
        if (i.cat === id) i.cat = cats[0].id;
      });
      delArm = null;
    }
  }
  save();
  renderCats();
  render();
  syncSheetCats();
});
$('catList').addEventListener('input', e => {
  const id = e.target.dataset.name;
  if (!id) return;
  const c = cats.find(x => x.id === id);
  c.name = e.target.value.trim() || _t('이름 없음');
  save();
});
$('catAdd').onclick = () => {
  const used = cats.map(c => c.p),
    p = PATS.find(x => !used.includes(x)) || 'line';
  cats.push({ id: uid(), name: _t('새 카테고리'), p });
  delArm = null;
  save();
  renderCats();
  render();
  syncSheetCats();
  const ins = $('catList').querySelectorAll('input');
  const last = ins[ins.length - 1];
  kbGo(last);
  last.select();
};
$('catClose').onclick = () => $('catSheet').close();
$('catSheet').addEventListener('close', () => {
  render();
  syncSheetCats();
});
$('catSheet').addEventListener('click', e => {
  if (e.target === $('catSheet')) $('catSheet').close();
});
