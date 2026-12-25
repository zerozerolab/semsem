/* semsem — 날씨 (미리보기, 아직 화면에 안 붙임)
   위도·경도는 기기 안에서 기상청 격자 칸(약 5km)으로 바꾸고, 중계 서버에는 칸 번호만 보냄.
   받은 날씨는 날짜별로 기기에 저장 → 지난 날도 그날 받은 날씨가 남음 */
const WX_URL = ''; /* 중계 서버 주소 (클라우드플레어 워커 만든 뒤 채움) */
const WX_KEY = 'semsem.wx';

/* 위도·경도 → 기상청 격자 (기상청 단기예보 활용가이드의 람베르트 정각원추도법) */
function wxGrid(lat, lon) {
  const RE = 6371.00877 / 5.0,
    D = Math.PI / 180,
    s1 = 30 * D,
    s2 = 60 * D,
    olon = 126 * D,
    olat = 38 * D;
  let sn = Math.log(Math.cos(s1) / Math.cos(s2)) / Math.log(Math.tan(Math.PI / 4 + s2 / 2) / Math.tan(Math.PI / 4 + s1 / 2));
  let sf = (Math.pow(Math.tan(Math.PI / 4 + s1 / 2), sn) * Math.cos(s1)) / sn;
  let ro = (RE * sf) / Math.pow(Math.tan(Math.PI / 4 + olat / 2), sn);
  let ra = (RE * sf) / Math.pow(Math.tan(Math.PI / 4 + lat * D / 2), sn);
  let th = lon * D - olon;
  if (th > Math.PI) th -= 2 * Math.PI;
  if (th < -Math.PI) th += 2 * Math.PI;
  th *= sn;
  return { nx: Math.floor(ra * Math.sin(th) + 43 + 0.5), ny: Math.floor(ro - ra * Math.cos(th) + 136 + 0.5) };
}

/* 하루 대표 날씨: 6~21시에 비·눈이 있으면 그것, 없으면 12시(오늘은 지금 시각)의 하늘 */
function wxDay(d, hhmm) {
  if (!d) return null;
  const hs = Object.keys(d.h || {}).sort();
  const at = hhmm || '1200';
  const cur = hs.filter(h => h <= at).pop() || hs[0];
  const pty = hs.filter(h => h >= '0600' && h <= '2100').map(h => d.h[h][2]).find(p => p > 0) || 0;
  const now = cur ? d.h[cur] : [null, null, 0];
  /* 하늘 1 맑음 3 구름많음 4 흐림 / 강수 1 비 2 비·눈 3 눈 4 소나기 */
  const k = pty === 3 ? 'snow' : pty === 2 ? 'sleet' : pty ? 'rain' : now[1] === 1 ? 'sun' : now[1] === 3 ? 'cloud' : now[1] === 4 ? 'overcast' : null;
  return { k, t: now[0], tmn: d.tmn, tmx: d.tmx };
}

function wxLoad() {
  try {
    return JSON.parse(localStorage.getItem(WX_KEY)) || {};
  } catch (_) {
    return {};
  }
}

/* 하루 한 번만 서버에 물음. 실패하면 조용히 빈칸 */
async function wxFetch(nx, ny) {
  if (!WX_URL) return null;
  const st = wxLoad(),
    today = new Date().toLocaleDateString('sv-SE');
  if (st.on === today && st.nx === nx && st.ny === ny) return st;
  try {
    const r = await fetch(`${WX_URL}?nx=${nx}&ny=${ny}`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!r.ok) return st;
    const j = await r.json();
    const days = { ...(st.days || {}) };
    Object.entries(j.days || {}).forEach(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && (days[k] = v));
    /* 오래된 날씨는 400일까지만 */
    Object.keys(days).sort().slice(0, -400).forEach(k => delete days[k]);
    const nx2 = { on: today, nx, ny, days };
    localStorage.setItem(WX_KEY, JSON.stringify(nx2));
    return nx2;
  } catch (_) {
    return st;
  }
}

/* ── 하루 윗줄 날씨 (2026-12-26, 사용자 고른 ③: 그림 + 지금 기온 + 최저·최고) ──
   클립 메모 자리. 오늘은 지금 시각 기온, 다른 날은 낮 12시 예보 기온.
   위치는 처음 한 번 '날씨 켜기'를 눌렀을 때만 물음. 다시 누르면 위치 다시 확인 */
const WX_IC = {
  sun: '<circle cx="6" cy="6" r="2.3"/><path d="M6 .8v1.4M6 9.8v1.4M.8 6h1.4M9.8 6h1.4M2.3 2.3l1 1M8.7 8.7l1 1M2.3 9.7l1-1M8.7 3.3l1-1"/>',
  cloud: '<path d="M3.4 9.5h5.4a2.1 2.1 0 0 0 .2-4.2 3 3 0 0 0-5.7-.6 1.9 1.9 0 0 0 .1 4.8z"/>',
  overcast: '<path d="M3.4 9.5h5.4a2.1 2.1 0 0 0 .2-4.2 3 3 0 0 0-5.7-.6 1.9 1.9 0 0 0 .1 4.8zM4 7.4h4"/>',
  rain: '<path d="M3.4 7h5.4a2.1 2.1 0 0 0 .2-4.2 3 3 0 0 0-5.7-.6 1.9 1.9 0 0 0 .1 4.8zM4 9l-.6 1.6M6.3 9l-.6 1.6M8.6 9 8 10.6"/>',
  sleet: '<path d="M3.4 7h5.4a2.1 2.1 0 0 0 .2-4.2 3 3 0 0 0-5.7-.6 1.9 1.9 0 0 0 .1 4.8zM4 9l-.6 1.6M8.6 9 8 10.6"/><circle cx="6" cy="10" r=".5"/>',
  snow: '<path d="M6 1v10M1.7 3.5l8.6 5M1.7 8.5l8.6-5"/>',
};
const wxIcon = k =>
  `<svg class="clip" viewBox="0 0 12 12" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">${WX_IC[k] || WX_IC.cloud}</g></svg>`;
const WX_NAME = { sun: '맑음', cloud: '구름 많음', overcast: '흐림', rain: '비', sleet: '비·눈', snow: '눈' };
const deg = n => (n == null ? '–' : `${n}°`);

function wxBar(date, short) {
  if (!WX_URL) return '<span class="wxw"></span>';
  const st = wxLoad();
  if (st.nx == null)
    return `<button class="wxw wxon" type="button">${wxIcon('sun')}<span class="wxs">${_t('날씨 켜기')}</span></button>`;
  const now = new Date(),
    today = now.toLocaleDateString('sv-SE');
  const w = wxDay(st.days && st.days[date], date === today ? `${String(now.getHours()).padStart(2, '0')}00` : '1200');
  if (!w || !w.k) return `<button class="wxw" type="button" aria-label="${_t('날씨')}"></button>`;
  const t = w.t == null ? '' : `${Math.round(w.t)}°`;
  return `<button class="wxw" type="button" aria-label="${_t(WX_NAME[w.k])} ${t}">${wxIcon(w.k)}<span class="wxt">${t}</span>${short ? '' : `<span class="wxs">${_t('최저')} ${deg(w.tmn)} ${_t('최고')} ${deg(w.tmx)}</span>`}</button>`;
}

/* 위치 → 격자 칸 저장 → 날씨 받기. 위도·경도는 저장도 전송도 안 함 */
function wxLocate() {
  if (!WX_URL || !navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    async p => {
      const g = wxGrid(p.coords.latitude, p.coords.longitude);
      const st = wxLoad();
      if (st.nx !== g.nx || st.ny !== g.ny) {
        st.nx = g.nx;
        st.ny = g.ny;
        st.on = '';
        try {
          localStorage.setItem(WX_KEY, JSON.stringify(st));
        } catch (_) {}
      }
      await wxFetch(g.nx, g.ny);
      if (typeof renderSum === 'function') renderSum();
    },
    () => {},
    { enableHighAccuracy: false, maximumAge: 3600e3, timeout: 15000 }
  );
}
/* 앱 열 때: 위치 허용한 적 있으면 저장된 칸으로 하루 한 번만 받기 (위치는 다시 안 물음) */
async function wxRefresh() {
  const st = wxLoad();
  if (!WX_URL || st.nx == null || !dbarOn.wx) return;
  const before = st.on;
  const n = await wxFetch(st.nx, st.ny);
  if (n && n.on !== before && typeof renderSum === 'function') renderSum();
}
document.addEventListener('click', e => {
  if (e.target.closest('#dsum .wxw')) wxLocate();
});
