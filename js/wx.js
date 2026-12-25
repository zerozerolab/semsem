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
