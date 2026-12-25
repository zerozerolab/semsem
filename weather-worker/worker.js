/* 셈셈 날씨 중계 서버 (클라우드플레어 워커)
   - 기상청 단기예보(공공데이터포털) 키는 여기 비밀값(KMA_KEY)에만. 앱에는 키 없음
   - 받는 것: 기상청 격자 칸 번호(nx, ny)뿐. 위도·경도·기기 정보는 받지 않음
   - 셈셈 주소(ALLOW)에서 온 요청만 응답. 그 밖의 웹사이트는 403
   - 기록 안 남김: console 출력 없음. 저장하는 건 칸별 공개 예보뿐(KV), IP·위치는 저장 안 함
   - 호출 수 지키기 (2026-12-26 사용자 요청 1·2번):
     1) 같은 칸·같은 발표는 KV에 저장해 두고 재사용 → 기상청에는 칸마다 하루 1~2번만 물음
     2) 횟수 제한: 같은 접속(IP를 해시한 값)당 1분 20번, 기상청으로 새로 묻는 건 지역마다 1분 60번. 넘으면 429
   - 주의: Origin 확인은 다른 웹사이트가 이 서버를 쓰는 것을 막을 뿐, 직접 만든 요청까지 막지는 못함.
     그래도 키는 밖으로 안 나가고, 응답은 누구나 볼 수 있는 공개 예보뿐 */
const ALLOW = ['https://zerozerolab.github.io'];
const API = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
const mem = new Map(); /* 같은 서버 인스턴스 안에서만 잠깐 기억 (KV 앞의 첫 단계) */
const TTL = 26 * 3600; /* 저장 기간(초): 다음 날 발표가 나오면 어차피 새 열쇠 */

/* IP는 그대로 쓰지 않고 해시 앞부분만 횟수 제한 열쇠로 (저장 안 함) */
async function who(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('semsem-wx:' + ip));
  return [...new Uint8Array(h).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
}
/* 횟수 제한: 설정이 없으면(로컬 시험 등) 통과 */
async function allow(rl, key) {
  if (!rl) return true;
  try {
    const { success } = await rl.limit({ key });
    return success;
  } catch (_) {
    return true;
  }
}

const cors = o => ({
  'Access-Control-Allow-Origin': o,
  'Access-Control-Allow-Methods': 'GET',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});
const out = (body, status, o) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors(o),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
const p2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`;

/* 발표 시각: 새벽 2시 발표(2:10 이후 나옴)를 하루 기준으로 씀 → 오늘 최저·최고가 다 들어 있음.
   2:15 전이면 전날 23시 발표 */
function base(now = Date.now()) {
  const k = new Date(now + 9 * 3600e3); /* 한국 시각 */
  if (k.getUTCHours() * 60 + k.getUTCMinutes() < 135)
    return { d: ymd(new Date(k.getTime() - 86400e3)), t: '2300' };
  return { d: ymd(k), t: '0200' };
}

/* 기상청 응답 → 날짜별 { 최저, 최고, 시각별 [기온, 하늘, 강수형태] } 만 남김 */
function pick(items) {
  const days = {};
  for (const it of items) {
    const { category: c, fcstDate: fd, fcstTime: ft, fcstValue: v } = it;
    if (!/^\d{8}$/.test(fd) || !/^\d{4}$/.test(ft)) continue;
    const key = `${fd.slice(0, 4)}-${fd.slice(4, 6)}-${fd.slice(6)}`;
    const d = (days[key] ||= { tmn: null, tmx: null, h: {} });
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    if (c === 'TMN') d.tmn = Math.round(n);
    else if (c === 'TMX') d.tmx = Math.round(n);
    else if (c === 'TMP' || c === 'SKY' || c === 'PTY') {
      const h = (d.h[ft] ||= [null, null, null]);
      h[c === 'TMP' ? 0 : c === 'SKY' ? 1 : 2] = n;
    }
  }
  return days;
}

export default {
  async fetch(req, env, ctx) {
    const o = req.headers.get('Origin') || '';
    const ok = ALLOW.includes(o);
    if (req.method === 'OPTIONS')
      return ok ? new Response(null, { status: 204, headers: cors(o) }) : new Response(null, { status: 403 });
    if (req.method !== 'GET' || !ok) return new Response('forbidden', { status: 403 });

    const u = new URL(req.url);
    if (u.pathname !== '/') return out({ error: 'path' }, 404, o);
    const nx = Number(u.searchParams.get('nx')),
      ny = Number(u.searchParams.get('ny'));
    /* 기상청 격자 범위 밖이면 거절 (기상청까지 안 보냄) */
    if (!Number.isInteger(nx) || !Number.isInteger(ny) || nx < 1 || nx > 149 || ny < 1 || ny > 253)
      return out({ error: 'grid' }, 400, o);
    if (!env.KMA_KEY) return out({ error: 'setup' }, 500, o);
    if (!(await allow(env.RL_IP, await who(req)))) return out({ error: 'busy' }, 429, o);

    const b = base();
    const id = `${b.d}${b.t}-${nx}-${ny}`;
    let days = mem.get(id);
    if (!days && env.WX) days = await env.WX.get(id, 'json').catch(() => null);
    if (!days) {
      /* 기상청으로 새로 묻는 건 지역마다 1분 60번까지 */
      if (!(await allow(env.RL_UP, 'kma'))) return out({ error: 'busy' }, 429, o);
      const q = new URLSearchParams({
        serviceKey: env.KMA_KEY, /* 공공데이터포털 '일반 인증키(Decoding)' */
        pageNo: '1',
        numOfRows: '1000',
        dataType: 'JSON',
        base_date: b.d,
        base_time: b.t,
        nx: String(nx),
        ny: String(ny),
      });
      let j = null;
      try {
        const r = await fetch(`${API}?${q}`);
        if (r.ok) j = await r.json();
      } catch (_) {}
      const items = j && j.response && j.response.body && j.response.body.items && j.response.body.items.item;
      if (!Array.isArray(items)) return out({ error: 'upstream' }, 502, o); /* 키 오류 등은 내용 없이 502만 */
      days = pick(items);
      if (env.WX) ctx.waitUntil(env.WX.put(id, JSON.stringify(days), { expirationTtl: TTL }).catch(() => {}));
    }
    if (mem.size > 300) mem.clear();
    mem.set(id, days);
    return out({ base: `${b.d} ${b.t}`, days }, 200, o);
  },
};
