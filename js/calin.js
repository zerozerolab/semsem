/* semsem — 캘린더에서 가져오기: 붙여넣은 글(단축어) 또는 .ics 파일을 읽어 일정으로 넣음. 서버·로그인 없음.
   글 한 줄 = 2026-12-21 10:00 | 2026-12-21 11:30 | 제목
   cal = '열쇠.지문'. 열쇠가 같으면 같은 일정, 지문까지 같으면 캘린더에서 안 바뀐 것이라 그대로 둠(셈셈에서 고친 것도 유지). */
const cHash = s => {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
const cYmd = (y, m, d) => `${String(y).padStart(4, '0')}-${p2(m)}-${p2(d)}`;
/* 다른 시간대의 시각을 이 기기 시각으로. 모르는 시간대면 적힌 시각 그대로 */
const cZone = (y, mo, d, h, mi, tz) => {
  try {
    const u = Date.UTC(y, mo - 1, d, h, mi),
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric'
      });
    const off = t => {
      const p = {};
      f.formatToParts(new Date(t)).forEach(x => (p[x.type] = +x.value));
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
    };
    let t = u - off(u);
    t = u - off(t);
    return new Date(t);
  } catch (_) {
    return new Date(y, mo - 1, d, h, mi);
  }
};
const cWhen = (v, par) => {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d{0,2}(Z?))?$/.exec((v || '').trim());
  if (!m) return null;
  if (m[4] == null)
    return { day: true, w: cYmd(+m[1], +m[2], +m[3]), at: d => pd(d), d: new Date(+m[1], m[2] - 1, +m[3]) };
  const n = m.slice(1, 6).map(Number),
    tz = (/TZID="?([^";:]+)/i.exec(par) || [])[1];
  /* w = 원래 시간대의 날짜, at = 그 날짜의 같은 시각. 반복은 원래 시간대 기준으로 펼쳐야 요일이 안 밀림 */
  const at = d => {
      const [y, o, k] = d.split('-').map(Number);
      return m[6]
        ? new Date(Date.UTC(y, o - 1, k, n[3], n[4]))
        : tz
          ? cZone(y, o, k, n[3], n[4], tz)
          : new Date(y, o - 1, k, n[3], n[4]);
    },
    w = cYmd(n[0], n[1], n[2]);
  return { w, at, d: at(w) };
};
const cUn = s => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c));
/* 반복 규칙 중 흔한 것만: 매일·매주·매월·매년, 간격, 요일, 날짜, 횟수, 끝나는 날 */
const cDays = (s0, rule, a, b) => {
  const R = {};
  rule.split(';').forEach(x => {
    const [k, v] = x.split('=');
    R[(k || '').toUpperCase()] = v || '';
  });
  const iv = Math.max(1, +R.INTERVAL || 1),
    W = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'],
    by = (R.BYDAY || '')
      .split(',')
      .map(x => /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x.trim()))
      .filter(Boolean)
      .map(m => ({ n: +m[1] || 0, w: W.indexOf(m[2]) })),
    md = (R.BYMONTHDAY || '').split(',').map(Number).filter(Boolean);
  let end = b;
  if (R.UNTIL) {
    const u = cWhen(R.UNTIL, '');
    if (u && addD(u.w, 1) < end) end = addD(u.w, 1);
  }
  const cnt = +R.COUNT || 0,
    DAY = 864e5,
    U = s => Date.UTC(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8)),
    z = U(s0),
    o = new Date(z),
    ws = Math.max(0, R.WKST ? W.indexOf(R.WKST.trim().toUpperCase()) : 1),
    mon = t => Math.floor((t / DAY + 4 - ws) / 7);
  const hit = t => {
    const d = new Date(t),
      w = d.getUTCDay(),
      dd = d.getUTCDate(),
      last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(),
      months = (d.getUTCFullYear() - o.getUTCFullYear()) * 12 + d.getUTCMonth() - o.getUTCMonth();
    switch (R.FREQ) {
      case 'DAILY':
        return Math.round((t - z) / DAY) % iv === 0 && (!by.length || by.some(x => x.w === w));
      case 'WEEKLY':
        return (mon(t) - mon(z)) % iv === 0 && (by.length ? by.some(x => x.w === w) : w === o.getUTCDay());
      case 'MONTHLY':
        if (months % iv) return false;
        if (md.length) return md.some(n => (n > 0 ? n === dd : last + n + 1 === dd));
        if (by.length)
          return by.some(
            x =>
              x.w === w &&
              (!x.n || (x.n > 0 ? Math.ceil(dd / 7) === x.n : Math.ceil((last - dd + 1) / 7) === -x.n))
          );
        return dd === o.getUTCDate();
      case 'YEARLY':
        return months % 12 === 0 && (months / 12) % iv === 0 && dd === o.getUTCDate();
    }
    return t === z;
  };
  const out = [];
  let n = 0;
  for (let t = cnt ? z : Math.max(z, U(a)), e = U(end), g = 0; t <= e && g < 40000; t += DAY, g++) {
    if (!hit(t)) continue;
    n++;
    if (cnt && n > cnt) break;
    const s = new Date(t).toISOString().slice(0, 10);
    if (s >= a) out.push(s);
  }
  return out;
};
/* 시작·끝(Date) → 하루 단위 칸. 자정을 넘으면 둘로 나눔. 24시간 이상은 종일로 보고 뺌 */
const cPut = (L, k, s, e, title) => {
  let ms = e - s;
  if (!(ms > 0)) ms = 18e5;
  if (ms >= 864e5 - 6e4) {
    if (!L.a || (ymd(s) >= L.a && ymd(s) <= L.b)) L.allday++;
    return;
  }
  const e2 = new Date(+s + ms),
    a = ymd(s),
    b = ymd(e2),
    m1 = s.getHours() * 60 + s.getMinutes(),
    m2 = e2.getHours() * 60 + e2.getMinutes(),
    t = title.trim().slice(0, 200) || _t('제목 없음');
  const add = (d, x, y, n) => {
    if (y > x) L.list.push({ k: cHash(k + n), date: d, start: x, end: y, title: t });
  };
  if (a === b) add(a, m1, m2, '');
  else {
    add(a, m1, 1440, '');
    add(b, 0, m2, '+');
  }
};
const cIcs = (txt, a, b) => {
  const L = { list: [], allday: 0, own: 0 },
    ev = [];
  let c = null,
    deep = 0;
  txt
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
    .forEach(l => {
      if (/^BEGIN:VEVENT/i.test(l)) {
        c = { ex: [] };
        deep = 0;
        return;
      }
      if (!c) return;
      if (/^BEGIN:/i.test(l)) {
        deep++;
        return;
      }
      if (/^END:VEVENT/i.test(l)) {
        ev.push(c);
        c = null;
        return;
      }
      if (/^END:/i.test(l)) {
        deep--;
        return;
      }
      if (deep) return;
      const m = /^([A-Za-z-]+)((?:;(?:[^":]|"[^"]*")*)?):(.*)$/.exec(l);
      if (!m) return;
      const k = m[1].toUpperCase(),
        v = m[3];
      if (k === 'DTSTART') c.s = cWhen(v, m[2]);
      else if (k === 'DTEND') c.e = cWhen(v, m[2]);
      else if (k === 'SUMMARY') c.t = cUn(v);
      else if (k === 'UID') c.u = v.trim();
      else if (k === 'RRULE') c.r = v;
      else if (k === 'STATUS') c.x = /CANCELLED/i.test(v);
      else if (k === 'RECURRENCE-ID') c.rid = cWhen(v, m[2]);
      else if (k === 'EXDATE')
        v.split(',').forEach(x => {
          const w = cWhen(x, m[2]);
          if (w) c.ex.push(+w.d);
        });
      else if (k === 'DURATION') {
        const d = /P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v);
        if (d) c.du = ((+d[1] || 0) * 10080 + (+d[2] || 0) * 1440 + (+d[3] || 0) * 60 + (+d[4] || 0)) * 6e4;
      }
    });
  const moved = new Set(ev.filter(x => x.rid && x.u).map(x => x.u + '|' + +x.rid.d));
  ev.forEach(x => {
    if (!x.s || x.x) return;
    const u = x.u || (x.t || '') + +x.s.d,
      rep = x.r && !x.rid,
      un = rep && /UNTIL=([^;]+)/i.exec(x.r),
      last = un && cWhen(un[1], ''),
      top = last ? (last.day ? +pd(addD(last.w, 1)) - 1 : +last.d) : Infinity,
      ex = new Set(x.ex);
    const at = (
      rep
        ? cDays(x.s.w, x.r, addD(a, -2), addD(b, 2))
            .map(d => x.s.at(d))
            .filter(t => +t <= top && !ex.has(+t) && !moved.has(u + '|' + +t))
        : [x.s.d]
    ).filter(t => {
      const d = ymd(t);
      return d >= addD(a, -1) && d <= b;
    });
    if (!at.length) return;
    const on = at.filter(t => ymd(t) >= a).length;
    if (/@semsem$/.test(u)) {
      L.own += on;
      return;
    }
    if (x.s.day) {
      L.allday += on;
      return;
    }
    const du = x.e ? x.e.d - x.s.d : x.du || 0;
    at.forEach(t =>
      cPut(L, x.rid ? u + '|' + ymd(x.rid.d) : x.r ? u + '|' + ymd(t) : u, t, new Date(+t + du), x.t || '')
    );
  });
  L.list = L.list.filter(i => i.date >= a && i.date <= b);
  return L;
};
const C1 = String.raw`(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?[ T]+(\d{1,2}):(\d\d)(?::\d\d)?`,
  CLN = new RegExp(`^\\s*${C1}\\s*[|\\t~]\\s*(?:${C1}|(\\d{1,2}):(\\d\\d))\\s*[|\\t]\\s*(.*)$`);
/* 아이폰을 12시간제로 쓰면 '오후 6:30', '6:30 PM'처럼 올 수 있어 24시간으로 바꿈. 제목은 안 건드림 */
const c24 = l => {
  const p = l.split('|');
  (p[0].trim() === 'td' ? [2] : [0, 1]).forEach(i => {
    if (p[i] != null)
      p[i] = p[i].replace(
        /(?:(오전|오후|午前|午後|AM|PM)\s*)?(\d{1,2}):(\d\d)(?::\d\d)?(?:\s*(AM|PM|오전|오후|午前|午後))?/i,
        (m, x, h, n, y) => {
          const k = x || y;
          return k ? `${(+h % 12) + (/오후|午後|PM/i.test(k) ? 12 : 0)}:${n}` : m;
        }
      );
  });
  return p.join('|');
};
/* 미리 알림 한 줄 = td|완료 여부|날짜 시각(없으면 빈칸)|제목. 시각이 있으면 시간표에, 날짜만 있으면(0시 0분으로 옴) 그날 시간 미정 할 일로, 날짜도 없으면 덤프에 */
const TLN = new RegExp(`^\\s*td\\|([^|]*)\\|\\s*(?:${C1})?\\s*\\|\\s*(.*\\S)\\s*$`),
  DONE = /^\s*(1|yes|true|예|네|참|はい)\s*$/i;
const cTxt = (txt, a, b) => {
  const L = { list: [], allday: 0, own: 0, any: false, a, b };
  txt.split(/\r\n?|\n/).forEach(l => {
    l = c24(l);
    const t = TLN.exec(l);
    if (t) {
      L.any = true;
      if (DONE.test(t[1])) return;
      const title = t[7].slice(0, 200),
        d = t[2] && cYmd(+t[2], +t[3], +t[4]),
        at = t[2] ? +t[5] * 60 + +t[6] : 0;
      L.list.push(
        d
          ? { k: cHash(['td', d, at, title].join('|')), type: 'td', date: d, start: at || NT_AT, end: at || NT_AT, title, ...(at ? {} : { nt: true }) }
          : { k: cHash('ib|' + title), type: 'ib', date: a, start: 0, end: 0, title }
      );
      return;
    }
    const m = CLN.exec(l);
    if (!m) return;
    const n = m.slice(1, 13).map(Number),
      s = new Date(n[0], n[1] - 1, n[2], n[3], n[4]),
      e =
        m[6] != null
          ? new Date(n[5], n[6] - 1, n[7], n[8], n[9])
          : new Date(n[0], n[1] - 1, n[2], n[10], n[11]);
    if (isNaN(s) || isNaN(e)) return;
    L.any = true;
    cPut(L, [ymd(s), n[3], n[4], m[13].trim()].join('|'), s, e, m[13]);
  });
  L.list = L.list.filter(i => i.date >= a && i.date <= b);
  return L;
};
let cinSrc = null,
  cinNow = null,
  cinUndo = null;
const cinRng = () => [$('cinA').value, $('cinB').value];
/* 새것 · 캘린더에서 바뀐 것 · 이미 있는 것으로 나눔 */
const cinSort = L => {
  const by = new Map(items.filter(i => typeof i.cal === 'string').map(i => [i.cal.split('.')[0], i])),
    same = new Set(items.filter(i => i.type === 'ev').map(i => [i.date, i.start, i.title.trim()].join('|'))),
    todo = new Set([
      ...items.filter(i => i.type === 'td').map(i => [i.date, i.start, i.title.trim()].join('|'))
    ]),
    some = new Set([...inbox, ...items.filter(i => i.type === 'td')].map(i => i.title.trim())),
    add = [],
    upd = [];
  let old = L.own,
    seen = new Set();
  L.list.forEach(e => {
    if (seen.has(e.k)) return;
    seen.add(e.k);
    if (e.type && (e.type === 'ib' ? some.has(e.title) : todo.has([e.date, e.start, e.title].join('|')) || (e.nt && inbox.some(i => i.title.trim() === e.title)))) {
      old++;
      return;
    }
    e.cal = e.k + '.' + cHash([e.date, e.start, e.end, e.title].join('|'));
    const h = by.get(e.k);
    if (h) {
      if (h.cal === e.cal) old++;
      else upd.push([h, e]);
    } else if (same.has([e.date, e.start, e.title.replace(/ ★$/, '')].join('|'))) old++;
    else add.push(e);
  });
  const o = (x, y) =>
    (x.type === 'ib') - (y.type === 'ib') || x.date.localeCompare(y.date) || x.start - y.start;
  return { add: add.sort(o), upd, old, allday: L.allday };
};
const cinUI = () => {
  const on = cinSrc != null,
    ics = on && /BEGIN:VCALENDAR/i.test(cinSrc);
  $('cinOut').hidden = !on;
  $('cinSheet').classList.remove('got');
  $('cinUn').hidden = true;
  if (!on) return;
  $('cinDay').hidden = false;
  const md = d => {
    const x = pd(d);
    return x.getMonth() + 1 + '.' + x.getDate();
  };
  cinNow = null;
  $('cinL').innerHTML = '';
  $('cinGo').hidden = $('cinAll').hidden = true;
  const [a, b] = cinRng();
  if (!a || !b || a > b) {
    $('cinInfo').textContent = _t('시작과 종료 날짜 확인');
    return;
  }
  const L = ics ? cIcs(cinSrc, a, b) : cTxt(cinSrc, a, b);
  if (!ics && !L.any) {
    $('cinDay').hidden = true;
    $('cinInfo').textContent = _t('읽을 수 있는 일정 없음. 단축어로 복사했는지 확인');
    return;
  }
  const r = (cinNow = cinSort(L)),
    all = [...r.add, ...r.upd.map(x => x[1])];
  $('cinInfo').textContent = [
    _t('새 일정 {0}개', r.add.filter(e => !e.type).length),
    r.add.some(e => e.type) && _t('할 일 {0}개', r.add.filter(e => e.type).length),
    r.upd.length && _t('바뀐 일정 {0}개', r.upd.length),
    r.old && _t('이미 있음 {0}개', r.old),
    r.allday && _t('종일 {0}개 제외', r.allday)
  ]
    .filter(Boolean)
    .join(' · ');
  $('cinL').innerHTML = all
    .map(
      (e, i) =>
        `<li><label><input type="checkbox" data-i="${i}" checked><span>${e.type === 'ib' ? _t('덤프') : md(e.date) + (e.nt ? '' : ' ' + hm(e.start))}</span>${e.type ? '<i aria-label="' + _t('할 일') + '"></i>' : ''}<b>${esc(e.title)}</b></label></li>`
    )
    .join('');
  $('cinL').scrollTop = 0;
  $('cinGo').hidden = $('cinAll').hidden = !all.length;
  $('cinSheet').classList.toggle('got', !!all.length);
  cinCnt();
};
/* 목록에서 체크한 것만 넣음 */
const cinBox = () => [...$('cinL').querySelectorAll('input')],
  cinCnt = () => {
    const B = cinBox(),
      n = B.filter(x => x.checked).length;
    $('cinGoT').textContent = _t('{0}개 넣기', n);
    $('cinGo').disabled = !n;
    $('cinAll').textContent = _t(n === B.length ? '모두 빼기' : '모두 고르기');
  };
$('cinL').onchange = cinCnt;
$('cinAll').onclick = () => {
  const B = cinBox(),
    v = !B.every(x => x.checked);
  B.forEach(x => (x.checked = v));
  cinCnt();
};
const cinSet = t => {
  cinSrc = String(t || '').slice(0, 2e7);
  cinUI();
};
$('cinOpen').onclick = () => {
  $('bkSheet').close();
  cinSrc = null;
  $('cinT').value = '';
  $('cinT').hidden = true;
  if (!$('cinA').value) {
    const t = ymd(new Date());
    $('cinA').value = t;
    $('cinB').value = addD(t, 30);
  }
  cinUI();
  cinStep(scOK() ? 1 : 0);
  $('cinG').hidden = !hasSC;
  $('cinSheet').showModal();
};
/* 준비(단축어 받기)를 한 사람에게는 접어 둠. 단축어가 없는 기기(안드로이드·윈도우)는 파일로만 */
const scOK = () => !!getPref('semsem.sc'),
  scSet = () => setPref('semsem.sc', '1'),
  hasSC = isIOS() || /Mac/.test(navigator.platform || '');
/* 다음에 누를 버튼만 검게 */
const cinStep = n =>
  [$('scGet'), $('cinRun'), $('cinPaste')].forEach((e, i) => e.classList.toggle('on', i === n));
/* 아이폰은 서버가 알려주는 파일 종류를 보고 '.html'을 붙여 버리기도 함. 그래서 받은 내용을 '그냥 파일'로 다시 감싸서 내려받게 함 */
$('scGet').addEventListener('click', async e => {
  scSet();
  cinStep(1);
  const a = e.currentTarget;
  if (a.dataset.raw) return;
  e.preventDefault();
  try {
    const r = await fetch(a.getAttribute('href'));
    if (!r.ok) throw 0;
    const u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/octet-stream' })),
      t = document.createElement('a');
    t.href = u;
    t.download = a.getAttribute('download');
    document.body.append(t);
    t.click();
    t.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  } catch (_) {
    a.dataset.raw = '1';
    a.click();
    delete a.dataset.raw;
  }
});
$('cinRun').addEventListener('click', () => {
  scSet();
  cinStep(2);
});
$('cinClose').onclick = () => $('cinSheet').close();
/* 붙여넣기가 막힌 브라우저에서는 직접 붙여넣는 칸을 보여줌 */
$('cinPaste').onclick = async () => {
  try {
    const t = await navigator.clipboard.readText();
    $('cinT').hidden = true;
    cinSet(t);
  } catch (_) {
    $('cinT').hidden = false;
    kbGo($('cinT'));
  }
};
$('cinT').oninput = e => {
  if (e.target.value.trim()) cinSet(e.target.value);
  else {
    cinSrc = null;
    cinUI();
  }
};
$('cinFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  $('cinT').hidden = true;
  const t = f.size > 2e7 ? '' : await f.text();
  if (!/BEGIN:VCALENDAR/i.test(t)) {
    cinSrc = null;
    cinUI();
    $('cinOut').hidden = false;
    $('cinDay').hidden = $('cinGo').hidden = $('cinAll').hidden = true;
    $('cinL').innerHTML = '';
    $('cinInfo').textContent = _t('캘린더 파일(.ics) 아님');
    return;
  }
  cinSet(t);
};
$('cinA').onchange = $('cinB').onchange = cinUI;
$('cinGo').onclick = () => {
  if (!cinNow) return;
  const on = cinBox().map(x => x.checked),
    k = cinNow.add.length,
    r = { add: cinNow.add.filter((_, i) => on[i]), upd: cinNow.upd.filter((_, i) => on[k + i]) };
  if (!r.add.length && !r.upd.length) return;
  try {
    tabIn(KEY); /* 다른 탭에서 바뀐 것을 먼저 합쳐야 되돌릴 때 같이 사라지지 않음 */
  } catch (_) {}
  const before = JSON.stringify([items, inbox]),
    n = syncN;
  r.add.forEach(e =>
    e.type === 'ib'
      ? inbox.push({ id: uid(), title: e.title, done: false })
      : items.push({
          id: uid(),
          type: e.type || 'ev',
          date: e.date,
          start: e.start,
          end: e.end,
          title: e.title,
          cat: okCat(),
          done: false,
          parent: null,
          ...(e.nt ? { nt: true } : {}),
          cal: e.cal
        })
  );
  r.upd.forEach(([h, e]) => {
    items.forEach(i => {
      if (i.parent === h.id) {
        i.start = i.end = Math.max(e.start, Math.min(e.end - 1, i.start + e.start - h.start));
        i.date = e.date;
      }
    });
    Object.assign(h, { date: e.date, start: e.start, end: e.end, title: e.title, cal: e.cal });
  });
  save();
  render();
  $('cinL').innerHTML = '';
  $('cinGo').hidden = $('cinAll').hidden = true;
  $('cinDay').hidden = true;
  $('cinInfo').textContent = _t('{0}개 넣음', r.add.length + r.upd.length);
  if (n === syncN) {
    cinUndo = before; /* 저장하면서 다른 탭 것이 섞였으면 되돌리기 없음 */
    $('cinUn').hidden = false;
  }
  cinNow = null;
};
$('cinUn').onclick = () => {
  if (!cinUndo) return;
  [items, inbox] = JSON.parse(cinUndo);
  cinUndo = null;
  save();
  render();
  cinUI();
};
