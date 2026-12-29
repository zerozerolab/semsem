"""화면·영수증·저장 글이 고치기 전과 똑같은지 비교 (코드 정리처럼 겉모습이 바뀌면 안 되는 일에 씀).
사용:
  python3 tests/golden.py <고치기 전 앱폴더> --save /tmp/before.json
  python3 tests/golden.py <고친 앱폴더> --check /tmp/before.json
시간과 난수를 고정하고 예시 데이터(sample.js)로 채운 뒤 한·영·일 화면과 모든 영수증을 찍어 그림의 지문(해시)을 남김.
컴퓨터마다 글자 그리는 법이 달라서 기준 파일은 저장소에 두지 않음: 같은 컴퓨터에서 앞뒤로 두 번 돌릴 것."""
import base64, functools, hashlib, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

if len(sys.argv) != 4 or sys.argv[2] not in ('--save', '--check'):
    sys.exit(__doc__)
APP, MODE, REF = os.path.abspath(sys.argv[1]), sys.argv[2], sys.argv[3]
SAMPLE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sample.js'), encoding='utf-8').read()
FREEZE = """(()=>{const T0=new Date(2026,10,29,12,0,0).getTime(),R=Date;
 class D extends R{constructor(...a){a.length?super(...a):super(T0)}static now(){return T0}}
 window.Date=D;let s=7;Math.random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646};
 try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','LANG_')}catch(e){}})();"""
STILL = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
MORE = """()=>{fillSample();
 mevs={'2026-11-05':['책 반납'],'2026-11-18':['건강검진','저녁 모임','우체국'],'2026-11-29':['장보기']};
 mrng=[{s:'2026-11-08',e:'2026-11-12',t:'바다 여행'},{s:'2026-11-10',e:'2026-11-20',t:'집 고치기'}];
 dmemos={'2026-11-29':'목도리 챙기기'};memos={'2026-11-23':'천천히'};
 qcal=qcTint([['아침 운동','01-11','04-30'],['방 꾸미기','02-08','03-07'],['캠핑','08-07','08-14'],['일본어 공부','08-02','12-11'],['김장','11-20','']]
  .map(([n,s,e],i)=>({id:'q'+i,n,s:'2026-'+s,e:e&&'2026-'+e,m:i%2?'':'메모 한 줄'})).concat({id:'q9',n:'치과 검진',s:'2026-03-01',e:'',m:'',r:3}));
 const e=items.find(i=>i.type==='ev'&&i.date===T);if(e)e.mo=true;
 save();render()}"""
out, errs = {}, []


def h(b):
    return hashlib.sha1(b).hexdigest()[:12]


def run(b, url, lang, width):
    pg = b.new_page(viewport={'width': width, 'height': 844}, device_scale_factor=2, locale='ko-KR', timezone_id='Asia/Seoul')
    pg.add_init_script(FREEZE.replace('LANG_', lang))
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url)
    pg.wait_for_timeout(500)
    pg.add_style_tag(content=STILL)
    pg.evaluate(SAMPLE + ';0')
    pg.evaluate(MORE)
    pre = f'{lang}{width} '

    def shot(k, full=False):
        pg.wait_for_timeout(120)
        out[pre + k] = h(pg.screenshot(full_page=full))

    def click(q):
        pg.locator(q).first.click()
        pg.wait_for_timeout(150)

    def esc(keep=''):
        """떠 있는 창을 닫음. keep은 남길 창"""
        pg.evaluate(f"[...document.querySelectorAll('dialog[open]')].reverse().forEach(d=>d.id!=='{keep}'&&d.close())")
        pg.wait_for_timeout(150)

    def receipts(k):
        """열려 있는 인쇄 창에서 모양 × 용지 × 다이어리 크기를 모두 찍음"""
        rows = ['#rfm', '#rmp', '#rwk']
        kinds = [(r, x.get_attribute(a)) for r, a in zip(rows, ['data-f', 'data-p', 'data-w'])
                 for x in pg.locator(f'{r} button:visible').all()] or [None]
        names = {'#rfm': 'data-f', '#rmp': 'data-p', '#rwk': 'data-w'}
        for kd in kinds:
            if kd:
                pg.locator(f'{kd[0]} [{names[kd[0]]}="{kd[1]}"]').first.click()
            for z in [x.get_attribute('data-z') for x in pg.locator('#rsz button:visible').all()]:
                pg.click(f'#rsz [data-z="{z}"]')
                for d in ('a5', 'b6', 'a6') if z in ('a4', 'letter', 'lt') else ('',):
                    if d and pg.locator(f'#rdi [data-d="{d}"]:visible').count():
                        pg.click(f'#rdi [data-d="{d}"]')
                    pg.wait_for_timeout(100)
                    imgs = pg.evaluate("[...document.querySelectorAll('#rcw img')].map(i=>i.src)")
                    prn = pg.evaluate("typeof rcPrn==='undefined'?[]:rcPrn")
                    out[f'{pre}{k} {kd and kd[1]} {z}{d}'] = [h(base64.b64decode(s.split(',')[1])) for s in imgs + prn]
        shot(k + ' 창')
        esc()

    for v in ('day', 'clock', 'week', 'month'):
        click(f'#tabs [data-v={v}]')
        pg.evaluate('scrollTo(0,0)')
        shot('화면 ' + v, True)
        click('section:not([hidden]) .rcb:visible')
        pg.wait_for_timeout(300)
        receipts('영수증 ' + v)
    click('#tabs [data-v=week]')
    if pg.locator('#wvb').count():
        click('#wvb')
        shot('주간 펴기', True)
        click('#wvb')
    click('#tabs [data-v=month]')
    click('.mpp:not(.pg2) .mc[data-go="2026-11-18"]')
    shot('한달 고른 날', True)
    click('.mpp:not(.pg2) .mc[data-go="2026-11-18"]')
    pg.wait_for_timeout(300)
    shot('그날 창')
    pg.locator('#mevSheet .mevr').first.click()
    shot('그날 창 고치기')
    esc()
    click('.mdots button >> nth=1')
    pg.wait_for_timeout(300)
    shot('한달 둘째 쪽', True)
    click('#qcMid')
    pg.wait_for_timeout(200)
    for i in range(5):
        click(f'#qcSheet [data-qp="{i}"]')
        pg.wait_for_timeout(500)
        shot(f'쿼터 {i}')
    click('#qcSheet [data-qp="0"]')
    pg.wait_for_timeout(500)
    pg.locator('.qln .qh').first.click()
    shot('쿼터 말풍선')
    click('#qcAdd')
    shot('쿼터 적기')
    esc('qcSheet')
    if pg.locator('.qhd .rcb').count():
        click('.qhd .rcb')
        pg.wait_for_timeout(300)
        receipts('영수증 한 해')
    esc()
    click('#tabs [data-v=day]')
    click('#vDay [data-id]')
    shot('고치는 창')
    esc()
    click('#add')
    shot('적는 창')
    esc()
    click('.slpb')
    shot('수면 창')
    esc()
    click('#vDay [data-ck]')
    pg.mouse.move(0, 0)
    pg.wait_for_timeout(700)
    shot('체크 뒤', True)
    for q, k in (('#mgOpen', '관리'), ('#bvOpen', '백업')):
        click(q)
        shot(k)
    esc()
    out[pre + '저장'] = h(pg.evaluate('JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))').encode())
    pg.close()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    chrome = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
    b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
    for lang, width in (('ko', 390), ('en', 390), ('ja', 375)):
        run(b, f'http://127.0.0.1:{srv.server_port}/index.html', lang, width)
    b.close()
srv.shutdown()
if errs:
    print('페이지 오류', errs[:5])
if MODE == '--save':
    json.dump(out, open(REF, 'w'), ensure_ascii=False, indent=0)
    print(f'{len(out)}가지 저장')
else:
    old = json.load(open(REF))
    bad = [k for k in {**old, **out} if old.get(k) != out.get(k)]
    print(f'{len(out)}가지 비교: ' + ('모두 같음' if not bad else f'{len(bad)}가지 다름'))
    for k in bad:
        print(' -', k)
sys.exit(1 if errs or (MODE == '--check' and bad) else 0)
