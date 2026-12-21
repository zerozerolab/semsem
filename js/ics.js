/* semsem — 캘린더로 보내기: 고른 기간의 일정을 .ics 파일로 만듦. 서버·로그인 없음.
   할 일은 빼고 일정만. 캘린더에서 가져온 일정(cal)은 다시 보내지 않음. */
const icsEsc = s =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[;,]/g, '\\$&');
/* 한 줄 75바이트 제한: 글자 중간을 자르지 않고 접음 */
const icsFold = l => {
  const te = new TextEncoder();
  let out = '',
    n = 0;
  for (const c of l) {
    const b = te.encode(c).length;
    if (n + b > 75) {
      out += '\r\n ';
      n = 1;
    }
    out += c;
    n += b;
  }
  return out;
};
const icsAt = (date, m) => {
  const d = pd(date);
  d.setHours(0, m, 0, 0);
  return d.toISOString().replace(/[-:]|\.\d+/g, '');
};
const icsText = L => {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//zerozerolab//semsem//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...L.flatMap(i => [
      'BEGIN:VEVENT',
      `UID:${i.id}@semsem`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsAt(i.date, i.start)}`,
      ...(i.end > i.start ? [`DTEND:${icsAt(i.date, i.end)}`] : []),
      `SUMMARY:${icsEsc(nm(i))}`,
      'END:VEVENT'
    ]),
    'END:VCALENDAR',
    ''
  ]
    .map(icsFold)
    .join('\r\n');
};
let calR = 'w'; /* w 이번 주 · n 다음 주 · m 이번 달 · x 직접 고른 날짜 */
const calPick = () => {
  const t = ymd(new Date());
  let a, b;
  if (calR === 'x') {
    a = $('calA').value;
    b = $('calB').value;
  } else if (calR === 'm') {
    const d = pd(t);
    a = ymd(new Date(d.getFullYear(), d.getMonth(), 1));
    b = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  } else {
    a = addD(ymd(weekStart(t)), calR === 'n' ? 7 : 0);
    b = addD(a, 6);
  }
  if (!a || !b || a > b) return { a, b, bad: true, list: [], skip: 0 };
  const all = items.filter(i => i.type === 'ev' && i.date >= a && i.date <= b);
  return {
    a,
    b,
    list: all.filter(i => !i.cal).sort((x, y) => x.date.localeCompare(y.date) || x.start - y.start),
    skip: all.filter(i => i.cal).length
  };
};
const calUI = () => {
  document
    .querySelectorAll('#calRange [data-cr]')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.cr === calR));
  $('calDay').hidden = calR !== 'x';
  const p = calPick(),
    md = d => {
      const x = pd(d);
      return x.getMonth() + 1 + '.' + x.getDate();
    };
  $('calInfo').textContent = p.bad
    ? _t('시작과 종료 날짜 확인')
    : `${md(p.a)}–${md(p.b)} · ` +
      (p.list.length ? _t('일정 {0}개', p.list.length) : _t('보낼 일정 없음')) +
      (p.skip ? _t(' · 캘린더에서 가져온 {0}개 제외', p.skip) : '');
};
/* 처음 열 때 '직접'은 오늘부터 7일 */
$('calOpen').onclick = () => {
  $('bkSheet').close();
  if (!$('calA').value) {
    const t = ymd(new Date());
    $('calA').value = t;
    $('calB').value = addD(t, 6);
  }
  calUI();
  $('calSheet').showModal();
};
$('calClose').onclick = () => $('calSheet').close();
$('calRange').onclick = e => {
  const b = e.target.closest('[data-cr]');
  if (b) {
    calR = b.dataset.cr;
    calUI();
  }
};
$('calA').onchange = $('calB').onchange = calUI;
$('calMake').onclick = async () => {
  const p = calPick();
  if (!p.list.length) return calUI();
  const name = `semsem-${p.a.replace(/-/g, '')}-${p.b.replace(/-/g, '')}.ics`,
    f = new File([icsText(p.list)], name, { type: 'text/calendar' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: name });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('calInfo').textContent = _t('{0} 저장됨', name);
};
/* 애플·구글 안내. 고른 쪽 순서만 보임. 단축어 파일은 semsem-calendar.shortcut */
let calSrc = 'a';
const calSrcUI = () => {
  document
    .querySelectorAll('[data-cs]')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.cs === calSrc));
  document.querySelectorAll('[data-cg]').forEach(e => (e.hidden = e.dataset.cg !== calSrc));
};
document.querySelectorAll('.calSrc').forEach(
  d =>
    (d.onclick = e => {
      const b = e.target.closest('[data-cs]');
      if (b) {
        calSrc = b.dataset.cs;
        calSrcUI();
      }
    })
);
calSrcUI();
