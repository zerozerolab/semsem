"""셈셈 배포 전 자동 시험 (깃허브에 올릴 때마다 Actions가 돌림).
사용: python3 tests/ci_check.py [앱폴더]   (기본: 이 저장소)
하나라도 틀리면 끝에 '실패'를 찍고 종료 코드 1 → 깃허브에 빨간 X가 뜸.
앱 화면·동작은 바꾸지 않고, 브라우저로 열어서 확인만 함. 날짜는 2026-11-29 12:00(서울)로 고정."""
import sys, os, base64, json, re, threading, functools, tempfile, shutil, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
KEY = 'daytl.v8'
NOW = '2026-11-29T12:00:00+09:00'
TODAY = '2026-11-29'
# 글자를 정수 자리로 반올림하지 않게(휴대폰처럼). 숫자 가운데 맞춤을 재는 데 필요
ARGS = ['--font-render-hinting=none', '--enable-font-subpixel-positioning']
SAMPLE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sample.js'), encoding='utf-8').read()  # 예시 데이터
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('  ✓ ' if ok else '  ✗ ') + name + ('' if ok or not detail else f'  ({detail})'), flush=True)


# ---------- 1. 파일 점검 (브라우저 없이) ----------
def file_checks():
    print('[파일]')
    sw = open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()
    files = re.findall(r"'([^']+)'", sw[sw.index('var FILES'):sw.index('];')])
    missing = [f for f in files if f not in ('./',) and not os.path.isfile(os.path.join(ROOT, f))]
    check('오프라인 저장 목록(sw.js)의 파일이 모두 있음', not missing, ', '.join(missing))
    html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    ver = re.search(r"semsem-v(\d+)'", sw)[1]
    vs = re.findall(r'(?:<script src|<link rel="stylesheet" href)="([^"?]+)(?:\?v=(\d+))?"', html)
    check('index.html의 js·css에 붙은 버전이 모두 sw.js의 버전과 같음', len(vs) > 10 and all(v == ver for _, v in vs), f'{ver} {vs}')
    srcs = re.findall(r'<script src="([^"?]+)', html)
    missing = [s for s in srcs if not os.path.isfile(os.path.join(ROOT, s))]
    check('index.html이 불러오는 js 파일이 모두 있음', srcs and not missing, ', '.join(missing))
    notcached = [s for s in srcs if s not in files]
    check('불러오는 js 파일이 모두 오프라인 저장 목록에 있음', not notcached, ', '.join(notcached))


# ---------- 브라우저 도구 ----------
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Quiet, directory=ROOT)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_address[1]}/index.html'


def store(data):
    """저장소(localStorage)에 넣어 둘 값. None이면 빈 기기."""
    return json.dumps(data, ensure_ascii=False) if isinstance(data, (dict, list)) else data


class App:
    """빈 기기(또는 미리 넣은 저장값)로 셈셈을 엶. 페이지 오류를 모아 둠."""

    def __init__(self, browser, url, stored=None, extra=None, ctx=None, before='', first=False):
        # ctx를 주면 같은 브라우저의 다른 탭(저장소를 같이 씀). before는 앱보다 먼저 돌릴 코드.
        # first는 한 해 선 순서를 아직 한 번도 안 맞춘 기기(전 버전에서 막 올라온 것). 보통은 맞춘 뒤로 봄
        self.ctx = ctx or browser.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR',
                                              timezone_id='Asia/Seoul', accept_downloads=True)
        self.pg = self.ctx.new_page()
        self.errs = []
        self.pg.on('pageerror', lambda e: self.errs.append(str(e)[:200]))
        self.pg.on('dialog', lambda d: d.dismiss())
        self.pg.clock.set_fixed_time(NOW)
        init = "try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko');" + ('' if first else "localStorage.setItem('semsem.qo','1');")
        if stored is not None:
            init += f"if(!sessionStorage.getItem('ci.seeded')){{localStorage.setItem({json.dumps(KEY)},{json.dumps(store(stored))});sessionStorage.setItem('ci.seeded','1')}}"
        for k, v in (extra or {}).items():
            init += f"localStorage.setItem({json.dumps(k)},{json.dumps(store(v))});"
        init += "}catch(e){}" + before
        self.pg.add_init_script(init)
        self.pg.goto(url)
        self.pg.wait_for_timeout(400)

    def ev(self, js):
        return self.pg.evaluate(js)

    def saved(self):
        return json.loads(self.ev(f"localStorage.getItem('{KEY}')") or 'null')

    def views(self):
        for v in ['day', 'clock', 'week', 'month']:
            self.pg.click(f'[data-v={v}]')
            self.pg.wait_for_timeout(150)

    def receipts(self):
        """네 화면에서 인쇄 창을 열고 용지·모양을 다 눌러 봄. 그림이 안 나온 경우를 돌려줌."""
        bad = []
        for v in ['day', 'clock', 'week', 'month']:
            self.pg.click(f'[data-v={v}]')
            self.pg.wait_for_timeout(150)
            self.pg.click('section:not([hidden]) .rcb')
            self.pg.wait_for_timeout(300)
            forms = [b.get_attribute('data-f') for b in self.pg.locator('#rfm button:visible').all()] or [None]
            for f in forms:
                if f:
                    self.pg.click(f'#rfm [data-f="{f}"]')
                for z in [b.get_attribute('data-z') for b in self.pg.locator('#rsz button:visible').all()]:
                    self.pg.click(f'#rsz [data-z="{z}"]')
                    self.pg.wait_for_timeout(150)
                    if not self.ev("document.querySelectorAll('#rcw img').length"):
                        bad.append(f'{v}/{f}/{z}')
            self.pg.keyboard.press('Escape')
            self.pg.wait_for_timeout(150)
        return bad

    def open_backup(self):
        self.pg.click('#mgOpen')
        self.pg.wait_for_timeout(150)
        self.pg.click('#bvOpen')
        self.pg.wait_for_timeout(150)

    def load_file(self, path):
        self.pg.set_input_files('#bkFile', path)
        self.pg.wait_for_timeout(250)

    def close(self):
        self.ctx.close()


def item(i, date=TODAY, typ='td', start=600, end=None, title=None, **kw):
    o = {'id': f'ci{i}', 'type': typ, 'date': date, 'start': start, 'end': start if end is None else end,
         'title': title or f'시험 {i}', 'cat': 'c1', 'done': False, 'parent': None}
    o.update(kw)
    return o


def tmpjson(obj, raw=None):
    f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8')
    f.write(raw if raw is not None else json.dumps(obj, ensure_ascii=False))
    f.close()
    return f.name


# ---------- 2. 경계 조건 ----------
def t_empty(b, url):
    print('[경계: 기록 0개]')
    a = App(b, url)
    a.views()
    bad = a.receipts()
    check('빈 기기로 열어 네 화면을 오가도 오류 없음', not a.errs, '; '.join(a.errs))
    check('기록이 없어도 모든 영수증·용지 그림이 나옴', not bad, ', '.join(bad))
    a.close()


def t_many(b, url):
    print('[경계: 기록 많음]')
    its = [item(i, start=(i * 7) % 1440, done=i % 2 == 0) for i in range(300)]  # 하루에 300개
    its += [item(1000 + i, date=f'2026-{1 + i % 12:02d}-{1 + i % 28:02d}', typ='ev', start=540, end=600)
            for i in range(1500)]  # 한 해에 흩어진 1500개
    a = App(b, url, {'items': its, 'view': 'day'})
    a.views()
    bad = a.receipts()
    check('기록 1800개로 열어 네 화면을 오가도 오류 없음', not a.errs, '; '.join(a.errs))
    check('기록이 많아도 모든 영수증·용지 그림이 나옴', not bad, ', '.join(bad))
    check('기록 1800개를 다 읽어 들임', a.ev('items.length') == 1800)
    a.close()


def t_midnight(b, url):
    print('[경계: 자정 근처]')
    its = [item(1, typ='ev', start=1380, end=1440, title='자정까지'),
           item(2, typ='ev', start=0, end=30, title='자정부터'),
           item(3, typ='ev', start=1430, end=600, title='끝이 시작보다 앞'),
           item(4, typ='ev', start=1410, end=1440, title='수면'),
           item(5, start=1439, title='23:59 할 일')]
    a = App(b, url, {'items': its}, extra={'daytl.slp': {'mode': 'fold', 'bed': 1410, 'wake': 420}})
    a.views()
    bad = a.receipts()
    check('자정에 걸친 일정·수면이 있어도 오류 없음', not a.errs, '; '.join(a.errs))
    check('자정에 걸친 일정이 있어도 영수증 그림이 나옴', not bad, ', '.join(bad))
    e3 = a.ev("items.find(i=>i.id==='ci3')")
    check('끝이 시작보다 앞인 일정은 끝=시작으로 정리됨', e3 and e3['end'] == e3['start'] == 1430, str(e3))
    a.close()


def t_ampm(b, url):
    print('[적는 창: 오전·오후]')
    its = [item(1, typ='ev', start=1380, end=1440, title='자정까지'), item(2, typ='ev', start=0, end=30, title='자정부터'),
           item(3, typ='ev', start=690, end=720, title='낮 12시까지'), item(4, typ='ev', start=720, end=780, title='낮 12시부터'),
           item(5, start=1439), item(6, start=0), item(7, start=1440)]
    shown = """[...document.querySelectorAll('#fS,#fE')].map(x=>x.querySelector('.ap').textContent+' '+[...x.querySelectorAll('input')].map(i=>i.value).join(':'))"""
    a = App(b, url, {'items': its})
    r, had = [], a.ev('items.map(i=>[i.id,i.start,i.end])')
    for i in range(1, 8):
        a.ev(f"openSheet(items.find(i=>i.id==='ci{i}'));openTm(true)")
        r.append(a.ev(shown))
        a.pg.click('#sheet button[type=submit]')
    check('밤 12시·낮 12시가 오전 12:00·오후 12:00으로 보임', r[:4] == [['오후 11:00', '오전 12:00'], ['오전 12:00', '오전 12:30'], ['오전 11:30', '오후 12:00'], ['오후 12:00', '오후 1:00']]
          and [x[0] for x in r[4:]] == ['오후 11:59', '오전 12:00', '오전 12:00'], str(r))
    now = a.ev('items.map(i=>[i.id,i.start,i.end])')
    check('열어서 그대로 저장하면 시각이 안 바뀜(0시와 24시도)', now == had, str(now))
    # 자판으로 적기: 시 칸을 누르고 숫자를 이어서. 앞은 처음 시각, 뒤는 저장되는 분
    new = "$('sheet').close();openSheet(null,{type:'td',date:sel,start:%d,end:%d,cat:'c1',parent:null});openTm(true)"
    bad = []
    for m, keys, want in ((540, '9', 540), (540, '1105', 665), (540, '14', 840), (540, '1430', 870), (900, '930', 1290), (900, '0930', 1290), (900, '1405', 845), (900, '11', 1380),
                          (540, '1200', 720), (900, '1200', 720), (900, '0015', 15), (540, '1859', 1139), (1290, '1000', 1320), (540, '2', 120)):
        a.ev(new % (m, m))
        a.pg.locator('#fS input').first.click()
        a.pg.keyboard.type(keys)
        got = a.ev("getT('fS')")
        bad += [[m, keys, want, got]] if got != want + (0 if len(keys) > 2 else m % 60) else []
    check('자판으로 이어 적으면 24시간으로 적은 것도 맞는 오전·오후로', not bad, str(bad))
    a.ev(new % (900, 960))
    ap = a.pg.locator('#fS .ap')
    r = [ap.get_attribute('aria-label')]
    a.pg.locator('#fS input').first.click()
    ap.click()
    r += [a.ev("getT('fS')"), ap.get_attribute('aria-label'), a.ev("document.activeElement===$('fS').querySelector('input')"), a.ev("$('tTx').textContent")]
    a.pg.keyboard.type('12')
    r.append(a.ev("getT('fS')"))
    check('오후를 누르면 오전으로(초점은 그대로), 바로 뒤에 적은 12는 밤 12시', r == ['시작 오후, 누르면 오전', 180, '시작 오전, 누르면 오후', True, '03:00', 0], str(r))
    # 종료가 시작보다 빠르면 저장이 안 되고, 종료 오전 12:00은 그날 끝
    a.ev("$('sheet').close();openSheet(items.find(i=>i.id==='ci3'));openTm(true)")
    ap.click()
    a.pg.click('#sheet button[type=submit]')
    r = [a.ev("$('sheet').open&&!$('err').hidden"), a.ev("items.find(i=>i.id==='ci3').start")]
    a.pg.locator('#fE .ap').click()
    a.pg.click('#sheet button[type=submit]')
    r += [a.ev("$('sheet').open"), a.ev("(i=>[i.start,i.end])(items.find(i=>i.id==='ci3'))")]
    check('종료가 시작보다 빠르면 저장이 막히고 기록은 그대로, 종료 오전 12:00은 그날 끝', r == [True, 690, False, [1410, 1440]] and not a.errs, f'{r} {a.errs}')
    a.close()
    # 자리: 폭과 언어가 달라도 칸 안에 들어가고, 한 자리 시와 두 자리 시의 콜론이 칸 안 같은 자리
    bad = []
    for w in (320, 390, 430):
        for lang in ('ko', 'en', 'ja'):
            ctx = b.new_context(viewport={'width': w, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul')
            a = App(b, url, {'items': its}, ctx=ctx, before=f"localStorage.setItem('semsem.lang','{lang}');")
            a.ev("openSheet(items.find(i=>i.id==='ci1'));setT('fS',1430);setT('fE',545);openTm(true);document.fonts.ready.then(()=>0)")
            a.pg.wait_for_timeout(300)
            r = a.ev("""[...document.querySelectorAll('#fS,#fE')].map(x=>{const g=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()},b=x.getBoundingClientRect(),p=x.querySelector('.ap'),t=g(p),q=p.getBoundingClientRect(),
              i=[...x.querySelectorAll('input')];return[t.left-q.left,q.right-t.right,i.every(e=>e.scrollWidth<=e.clientWidth),b.right-i[1].getBoundingClientRect().right,g(x.querySelector('span')).left-b.left,q.width,q.height,b.right<=innerWidth]})""")
            if any(x[0] < 6 or x[1] < 6 or not x[2] or x[3] < -.1 or x[5] < 44 or x[6] < 44 or not x[7] for x in r) or abs(r[0][4] - r[1][4]) > .5:
                bad.append([w, lang, r])
            a.close()
    check('폭 320·390·430과 세 언어에서 글자가 칸 안에 있고 콜론이 같은 자리', not bad, str(bad))


def t_long(b, url):
    print('[경계: 긴 글]')
    long = '가' * 500
    a = App(b, url, {'items': [item(1, title=long, typ='ev', start=600, end=660)],
                     'memos': {'2026-11-23': long}, 'dmemos': {TODAY: long}})
    a.views()
    bad = a.receipts()
    check('아주 긴 제목·메모가 있어도 오류 없음', not a.errs, '; '.join(a.errs))
    check('긴 글이 있어도 영수증 그림이 나옴', not bad, ', '.join(bad))
    check('제목은 200자, 주간 메모는 80자, 하루 메모는 40자로 잘림',
          a.ev("[items[0].title.length, memos['2026-11-23'].length, dmemos['" + TODAY + "'].length]") == [200, 80, 40])
    a.pg.click('[data-v=day]')
    a.pg.wait_for_timeout(150)
    check('하루 메모(클립) 입력 칸은 40자까지만 받음', a.ev("$('dmemo').maxLength") == 40)
    a.pg.fill('#dmemo', '')
    a.pg.type('#dmemo', '나' * 45)
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(150)
    s = a.saved() or {}
    check('하루 메모를 적으면 40자로 저장됨', len((s.get('dmemos') or {}).get(TODAY, '')) == 40,
          str((s.get('dmemos') or {}).get(TODAY, ''))[:5])
    a.close()


# ---------- 3. 예외 처리 ----------
def t_bad_backup(b, url):
    print('[예외: 깨진 백업 파일]')
    keep = [item(i) for i in range(5)]
    a = App(b, url, {'items': keep})
    a.open_backup()
    a.load_file(tmpjson(None, raw='{"app":"daytl","items":[{"id"'))  # 중간에 끊긴 파일
    info = a.ev("$('bkInfo').textContent")
    check('중간에 끊긴 백업 파일은 "백업 파일이 아니에요"로 거절', '백업 파일이 아니' in info, info)
    a.load_file(tmpjson({'hello': 'world'}))
    check('다른 앱 파일도 거절', '백업 파일이 아니' in a.ev("$('bkInfo').textContent"))
    check('거절한 뒤 묻는 창이 안 뜸', a.ev("$('bkAsk').hidden"))
    check('거절해도 지금 기록 5개 그대로', len(a.saved()['items']) == 5)
    # 모양은 맞지만 안에 이상한 값이 섞인 파일
    junk = {'app': 'daytl', 'v': 1, 'items': [
        item(100), None, 'x', 7, {'id': 'nodate', 'type': 'td'},
        item(101, date='2026-13-99x'), item(102, typ='zz'),
        item(103, title='<img src=x onerror="window.__pwned=1">', start='abc', end=99999),
        item(104, start=-50, end=-10)],
        'inbox': [None, {'id': 'b1', 'title': 3}], 'memos': {'bad': 'x', '2026-11-23': 5},
        'dmemos': {'nope': 'x'}, 'cats': [None, {'id': 'cz', 'name': 'x' * 50, 'p': 'evil'}],
        'series': [{'sid': 's', 'from': 'x', 'r': 'd', 'type': 'td'}], 'rest': 'oops',
        'slp': {'mode': 'zz', 'bed': 'x', 'wake': 99999, 'days': {'bad': 1}}}
    a.load_file(tmpjson(junk))
    check('이상한 값이 섞인 백업은 불러올지 물음', not a.ev("$('bkAsk').hidden"))
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(300)
    ids = sorted(i['id'] for i in a.saved()['items'])
    check('합치기: 멀쩡한 항목만 들어오고 기존 5개는 유지',
          ids == sorted([f'ci{i}' for i in range(5)] + ['ci100', 'ci103', 'ci104']), ','.join(ids))
    x = a.ev("items.find(i=>i.id==='ci103')")
    check('이상한 시각은 0~24시 안으로 정리됨', x and x['start'] == 0 and x['end'] == 1440, str(x))
    a.pg.keyboard.press('Escape')
    a.pg.keyboard.press('Escape')
    a.views()
    a.receipts()
    check('백업 속 글이 코드로 실행되지 않음', not a.ev('window.__pwned'))
    check('이상한 백업을 합친 뒤에도 화면·영수증 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_bad_storage(b, url):
    print('[예외: 저장소 값이 깨짐]')
    a = App(b, url, '{깨진 값')
    a.views()
    check('저장소 값이 깨져 있어도 앱이 열리고 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    a = App(b, url, {'items': 'oops', 'series': {}, 'cats': 'x', 'view': 'nope'},
            extra={'daytl.slp': '{망가짐'})
    a.views()
    check('저장소 모양이 틀려도 앱이 열리고 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_save_fail(b, url):
    print('[예외: 저장 실패]')
    a = App(b, url, {'items': [item(1)]})
    # 저장소를 잠깐 꽉 찬 것처럼 만들고(한 번에 처리해 시험 도구 쪽엔 영향 없게) 새 항목 저장 → 알림 확인 → 원래대로
    r = a.ev("""(()=>{const set=Storage.prototype.setItem,out={};
      Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')};
      try{items.push({id:'n1',type:'td',date:'""" + TODAY + """',start:600,end:600,title:'새 할 일',cat:'c1',done:false,parent:null});save();render();out.thrown=''}
      catch(e){out.thrown=String(e.stack||e)}
      out.warn=!!$('noSave');Storage.prototype.setItem=set;return out})()""")
    check('저장이 안 돼도 앱 코드가 멈추지 않음', not r['thrown'], r['thrown'][:400])
    check('저장이 안 되면 "저장 안 됨" 알림이 뜸', r['warn'])
    check('저장이 안 돼도 화면 오류 없음', not a.errs, '; '.join(a.errs))
    a.ev("save()")
    a.pg.wait_for_timeout(150)
    check('다시 저장되면 알림이 사라짐', a.ev("!$('noSave')"))
    check('다시 저장되면 새 항목까지 저장됨', len(a.saved()['items']) == 2)
    a.close()


# ---------- 4. 데이터 ----------
OLD = {  # 지난 버전들이 남긴 모양: 하루 메모(dmemos) 없음, 옛 수면 모드 'shade', 반복·쉬는 날·분류 있음
    'items': [item(1, typ='ev', start=540, end=600, title='회의', star=True),
              item(2, title='자료 출력', parent='ci1', done=True),
              item(3, date='2026-10-02', title='지난달 할 일'),
              item(4, date='2027-01-05', typ='ev', start=1200, end=1260, title='내년 일정', cat='c2', row=1)],
    'sample': False, 'inbox': [{'id': 'b1', 'title': '덤프 하나', 'done': False}],
    'memos': {'2026-11-23': '이번 주 메모'}, 'view': 'week',
    'cats': [{'id': 'c1', 'name': '기본', 'p': 'line'}, {'id': 'c2', 'name': '일', 'p': 'dots'}],
    'series': [{'sid': 'sr1', 'type': 'td', 'title': '물 마시기', 'start': 600, 'end': 600, 'cat': 'c1',
                'star': False, 'r': 'd', 'from': '2026-11-20', 'skip': ['2026-11-25']}],
    'rest': {'2026-11-28': True}}


def t_keep(b, url):
    print('[데이터: 업데이트 후 기존 기록 유지]')
    a = App(b, url, OLD, extra={'daytl.slp': {'mode': 'shade', 'bed': 1380, 'wake': 450}})
    s = a.saved()
    got = {i['id']: i for i in s['items']}
    lost = [i['id'] for i in OLD['items'] if i['id'] not in got]
    check('지난 버전 기록이 하나도 안 사라짐', not lost, ','.join(lost))
    changed = [i['id'] for i in OLD['items'] if i['id'] in got and any(got[i['id']].get(k) != v for k, v in i.items())]
    check('지난 버전 기록의 내용이 그대로', not changed, ','.join(changed))
    check('덤프·주간 메모·분류·쉬는 날 그대로',
          s['inbox'] == OLD['inbox'] and s['memos'] == OLD['memos'] and s['cats'] == OLD['cats'] and s['rest'] == OLD['rest'])
    rep = sorted(i['date'] for i in s['items'] if i.get('sid') == 'sr1')
    check('반복 할 일이 이어서 만들어지고 지운 날(11/25)은 빠짐',
          rep and rep[0] == '2026-11-20' and '2026-11-25' not in rep and TODAY in rep, f'{len(rep)}개')
    check('마지막에 보던 화면(주간)으로 열림', a.ev('view') == 'week')
    check('옛 수면 모드도 열림', a.ev('slp.mode') == 'fold' and a.ev('slp.bed') == 1380)
    a.views()
    check('지난 버전 기록으로 열어 네 화면 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_roundtrip(b, url):
    print('[데이터: 백업 저장 → 불러오기 왕복]')
    a = App(b, url)
    a.ev(SAMPLE + ';0')
    a.ev("fillSample();dmemos['" + TODAY + "']='클립 메모';memos['2026-11-23']='주간 메모';"
         "series.push({sid:'sr9',type:'ev',title:'요가',start:1170,end:1230,cat:'c1',star:true,r:'w',from:'2026-11-03',skip:[]});"
         "genSeries();save();render();if($('bkSheet').open)$('bkSheet').close()")
    a.ev("slp.days={'2026-11-28':{bed:60,wake:600}};saveSlp()")
    before = a.saved()
    a.open_backup()
    a.ev('navigator.canShare=undefined')
    with a.pg.expect_download() as d:
        a.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    d.value.save_as(path)
    data = json.load(open(path, encoding='utf-8'))
    check('백업 파일이 셈셈 백업 모양으로 저장됨', data.get('app') == 'daytl' and len(data['items']) == len(before['items']))
    a.close()

    # 새 기기에서 불러오기(바꾸기)
    a = App(b, url)
    a.open_backup()
    a.load_file(path)
    a.pg.click('#bkReplace')
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(300)
    after = a.saved() or {}
    def norm(i):  # 빈 값 표기 차이(parent 없음=null, star false=없음)는 같은 것으로 봄
        i = dict(i)
        i['parent'] = i.get('parent') or None
        if not i.get('star'):
            i.pop('star', None)
        return i
    names = {'items': '일정·할 일', 'inbox': '덤프', 'memos': '주간 메모', 'dmemos': '하루 메모',
             'cats': '분류', 'series': '반복', 'rest': '쉬는 날'}
    for k, nm in names.items():
        x = sorted(map(norm, before.get(k)), key=lambda i: i['id']) if k == 'items' else before.get(k)
        y = sorted(map(norm, after.get(k) or []), key=lambda i: i['id']) if k == 'items' else after.get(k)
        check(f'새 기기에 불러오기: {nm} 똑같음', x == y, f'{len(x or [])} vs {len(y or [])}')
    check('수면 시간도 같이 옮겨짐', a.ev("JSON.stringify(slp.days)") == json.dumps({'2026-11-28': {'bed': 60, 'wake': 600}}, separators=(',', ':')))
    n = len(after.get('items') or [])
    a.load_file(path)
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(300)
    check('같은 백업을 한 번 더 합쳐도 두 배가 안 됨', len(a.saved()['items']) == n, f"{n} → {len(a.saved()['items'])}")
    check('백업 왕복 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


# ---------- 5. 여러 탭 ----------
D1, D2 = '2026-12-01', '2026-12-02'


def tabs(b, url, stored=None, extra=None):
    """같은 저장소를 쓰는 두 탭"""
    x = App(b, url, stored, extra)
    return x, App(b, url, ctx=x.ctx)


def memo(a, day, text):
    """그날로 가서 하루 메모 칸에 직접 적음"""
    a.ev(f"sel='{day}';view='day';render()")
    a.pg.click('#dmemo')
    a.pg.fill('#dmemo', text)
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(100)


def t_tabs(b, url):
    print('[여러 탭: 기록이 서로 안 덮임]')
    x, y = tabs(b, url, {'items': [item(1, title='장 보기'), item(2, title='빨래')]})
    memo(x, D1, 'A 메모')
    memo(y, D2, 'B 메모')
    y.pg.wait_for_timeout(300)
    check('두 탭에서 다른 날 메모를 적으면 둘 다 남음', (x.saved().get('dmemos') or {}) == {D1: 'A 메모', D2: 'B 메모'},
          str(x.saved().get('dmemos')))
    x.pg.wait_for_timeout(1200)
    check('다른 탭에서 적은 것이 새로 고침 없이 이 탭에도 보임', x.ev(f"dmemos['{D2}']") == 'B 메모' and y.ev(f"dmemos['{D1}']") == 'A 메모')
    # 지운 것이 되살아나지 않음
    x.ev("items=items.filter(i=>i.id!=='ci1');save();render()")
    y.ev("items.push({id:'n2',type:'td',date:'" + TODAY + "',start:600,end:600,title:'새 일',cat:'c1',done:false,parent:null});save();render()")
    x.pg.wait_for_timeout(900)
    ids = sorted(i['id'] for i in x.saved()['items'])
    check('한 탭에서 지운 할 일이 다른 탭 저장으로 되살아나지 않음', ids == ['ci2', 'n2'], ','.join(ids))
    # 같은 할 일의 다른 칸을 각자 고침
    x.ev("items.find(i=>i.id==='ci2').done=true;save()")
    y.ev("items.find(i=>i.id==='ci2').title='이불 빨래';save()")
    x.pg.wait_for_timeout(900)
    i2 = next(i for i in x.saved()['items'] if i['id'] == 'ci2')
    check('같은 할 일을 한 탭은 체크, 다른 탭은 이름 고침 → 둘 다 남음', i2['done'] and i2['title'] == '이불 빨래', str(i2))
    check('여러 탭 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


def t_tabs_race(b, url):
    print('[여러 탭: 같은 순간 저장]')
    x, y = tabs(b, url, {'items': [item(1)]})
    # y가 x의 저장을 미처 못 본 채 저장하는 상황을 그대로 만듦(읽을 때 옛 글을 돌려줌)
    y.ev(f"window.old=localStorage.getItem('{KEY}')")
    x.ev(f"dmemos['{D1}']='A';save()")
    y.ev("(()=>{const g=Storage.prototype.getItem;Storage.prototype.getItem=()=>window.old;"
         f"dmemos['{D2}']='B';save();Storage.prototype.getItem=g}})()")
    x.pg.wait_for_timeout(1500)
    check('같은 순간에 저장해 덮인 메모도 곧 다시 저장됨', x.saved().get('dmemos') == {D1: 'A', D2: 'B'}, str(x.saved().get('dmemos')))
    y.pg.wait_for_timeout(600)
    check('두 탭이 같은 기록으로 맞춰짐', x.ev('JSON.stringify(dmemos)') == y.ev('JSON.stringify(dmemos)'))
    # 두 탭이 같은 때에 여러 번 저장
    js = """(me)=>new Promise(r=>{const t=Math.ceil(performance.timeOrigin+performance.now())+400;let n=0;
      const f=()=>{inbox.push({id:me+n,title:me+n,done:false});save();++n<15?setTimeout(f,40):r(1)};setTimeout(f,400)})"""
    x.ev(f"window.p=({js})('x');0")
    y.ev(f"window.p=({js})('y');0")
    x.pg.wait_for_timeout(2600)
    n = len(x.saved()['inbox'])
    check('두 탭이 40ms마다 15번씩 저장해도 30개가 다 남음', n == 30, f'{n}개')
    a = x.ev(f"localStorage.getItem('{KEY}')")
    x.pg.wait_for_timeout(1200)
    check('맞춘 뒤에는 두 탭이 서로 저장을 되풀이하지 않음', a == x.ev(f"localStorage.getItem('{KEY}')"))
    # 두 탭이 같은 반복을 각자 만들어도 두 개가 안 됨
    s = "series.push({sid:'sr1',type:'td',title:'물',start:600,end:600,cat:'c1',star:false,r:'d',from:'" + TODAY + "',skip:[]})"
    x.ev(s + ';save()')
    y.pg.wait_for_timeout(900)
    y.ev(f"window.old=localStorage.getItem('{KEY}')")
    x.ev('genSeries();save()')
    y.ev("(()=>{const g=Storage.prototype.getItem;Storage.prototype.getItem=()=>window.old;genSeries();save();Storage.prototype.getItem=g})()")
    x.pg.wait_for_timeout(1500)
    L = [i['date'] for i in x.saved()['items'] if i.get('sid') == 'sr1']
    check('두 탭이 같은 반복 할 일을 만들어도 하루에 하나', len(L) == len(set(L)) == 91, f'{len(L)}개, 날짜 {len(set(L))}개')
    check('같은 순간 저장 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


def t_tabs_open(b, url):
    print('[여러 탭: 창을 열어 둔 채]')
    x, y = tabs(b, url, {'items': [item(1, typ='ev', start=600, end=660, title='회의'), item(2, title='자료', parent='ci1')]})
    x.ev("openSheet(items.find(i=>i.id==='ci1'))")
    x.pg.fill('#fT', '팀 회의')
    y.ev("items=items.filter(i=>i.id!=='ci1');items.forEach(i=>i.parent=null);"
         f"dmemos['{D1}']='B';save();render()")
    x.pg.wait_for_timeout(700)
    check('고치는 중에는 적던 글이 그대로', x.ev("$('sheet').open&&$('fT').value") == '팀 회의')
    x.pg.click('#form button[type=submit]')
    x.pg.wait_for_timeout(900)
    s = x.saved()
    check('다른 탭에서 지운 일정을 고쳐 저장하면 고친 것이 남고 다른 탭 메모도 남음',
          any(i['title'] == '팀 회의' for i in s['items']) and s['dmemos'].get(D1) == 'B', str(s['items'])[:200])
    # 캘린더에서 가져온 것 되돌리기가 다른 탭 기록까지 지우지 않음
    y.pg.wait_for_timeout(900)
    x.ev("cinOpen.onclick&&cinOpen.onclick();$('cinSheet').open||$('cinSheet').showModal();"
         f"$('cinA').value='{TODAY}';$('cinB').value='2026-12-31';cinSet('2026-12-03 10:00 | 2026-12-03 11:00 | 가져온 일정')")
    y.ev("items.push({id:'yy',type:'td',date:'" + TODAY + "',start:700,end:700,title:'다른 탭 것',cat:'c1',done:false,parent:null});save()")
    x.pg.wait_for_timeout(300)
    got = x.ev("!$('cinGo').hidden")
    if got:
        x.ev("$('cinGo').click()")
        n = len([i for i in x.saved()['items'] if i.get('cal')])
        x.ev("$('cinUn').click()")
        ids = [i['id'] for i in x.saved()['items']]
        check('가져온 일정을 되돌려도 다른 탭에서 적은 것은 남음', n == 1 and 'yy' in ids and not [i for i in x.saved()['items'] if i.get('cal')], f'{n} {ids}')
    else:
        check('가져온 일정을 되돌려도 다른 탭에서 적은 것은 남음', False, '붙여넣기 글을 못 읽음: ' + x.ev("$('cinInfo').textContent"))
    x.ev("$('cinSheet').close()")
    # 수면 시간도 날마다 따로 합쳐짐
    x.pg.wait_for_timeout(900)
    x.ev(f"slp.days={{...slp.days,'{D1}':{{bed:60}}}};saveSlp()")
    y.ev(f"slp.days={{...slp.days,'{D2}':{{wake:600}}}};saveSlp()")
    x.pg.wait_for_timeout(300)
    d = json.loads(x.ev("localStorage.getItem('daytl.slp')"))['days']
    check('두 탭에서 다른 날 수면 시간을 고치면 둘 다 남음', d == {D1: {'bed': 60}, D2: {'wake': 600}}, str(d))
    # 저장소 글이 깨지면 빈 기록으로 보지 않음
    y.ev(f"localStorage.setItem('{KEY}','{{깨진')")
    x.pg.wait_for_timeout(900)
    check('저장소 글이 깨져도 열려 있는 탭의 기록은 그대로', x.ev("items.some(i=>i.title==='팀 회의')"))
    y.ev(f"localStorage.setItem('{KEY}','{{}}')")
    x.pg.wait_for_timeout(900)
    check('저장소 글의 모양이 틀려도 빈 기록으로 바뀌지 않음', x.ev("items.some(i=>i.title==='팀 회의')"))
    check('창을 연 채 여러 탭 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


# ---------- 6. 백업 불러오기 실패 ----------
def t_restore_fail(b, url):
    print('[예외: 백업 불러오기 저장 실패]')
    keep = {'items': [item(1, title='지금 기록')], 'dmemos': {TODAY: '지금 메모'}}
    slp0 = {'mode': 'fold', 'bed': 1380, 'wake': 450, 'days': {}}
    bk = tmpjson({'app': 'daytl', 'v': 1, 'items': [item(9, title='백업 기록')], 'dmemos': {D1: '백업 메모'},
                  'slp': {'mode': 'fold', 'bed': 60, 'wake': 600, 'days': {D1: {'bed': 90}}}})
    fail = ("(()=>{const f=Storage.prototype.setItem;window.fix=()=>{Storage.prototype.setItem=f};"
            "Storage.prototype.setItem=function(k,v){if(%s)throw new DOMException('full','QuotaExceededError');return f.call(this,k,v)}})()")
    for nm, cond in [('기록만 저장 실패', "k==='daytl.v8'"), ('수면만 저장 실패', "k==='daytl.slp'"), ('둘 다 저장 실패', 'true')]:
        for btn, how in [('#bkReplace', '바꾸기'), ('#bkMerge', '합치기')]:
            a = App(b, url, keep)
            a.ev(f"localStorage.setItem('daytl.slp',{json.dumps(json.dumps(slp0))})")
            a.pg.reload()
            a.pg.wait_for_timeout(250)
            was = a.ev(f"[localStorage.getItem('{KEY}'),localStorage.getItem('daytl.slp')]")
            a.open_backup()
            a.load_file(bk)
            a.ev(fail % cond)
            a.pg.click(btn)
            if btn == '#bkReplace':
                a.pg.click(btn)
            a.pg.wait_for_timeout(150)
            info = a.ev("$('bkInfo').textContent")
            now = a.ev(f"[localStorage.getItem('{KEY}'),localStorage.getItem('daytl.slp')]")
            mem = a.ev('[items.map(i=>i.title).join(),slp.bed,JSON.stringify(dmemos)]')
            ok = ('바꿨' not in info and '합쳤' not in info and '안 됨' in info)
            check(f'{nm}({how}): 성공했다고 하지 않고 안 됐다고 알림', ok, info)
            check(f'{nm}({how}): 저장돼 있던 기록·수면이 그대로', [json.loads(z) for z in now] == [json.loads(z) for z in was], str(now)[:200])
            check(f'{nm}({how}): 화면의 기록도 그대로', mem == ['지금 기록', 1380, json.dumps({TODAY: '지금 메모'}, ensure_ascii=False, separators=(',', ':'))], str(mem))
            if cond == 'true':
                a.ev('fix()')
                a.pg.click(btn)
                if btn == '#bkReplace':
                    a.pg.click(btn)
                a.pg.wait_for_timeout(150)
                T = sorted(i['title'] for i in a.saved()['items'])
                check(f'자리가 생긴 뒤 다시 누르면 불러와짐({how})', '백업 기록' in T and ('지금 기록' in T) == (how == '합치기'), str(T))
            check(f'{nm}({how}): 오류 없음', not a.errs, '; '.join(a.errs))
            a.close()


# ---------- 7. 모두 지우기 ----------
def t_clear(b, url):
    print('[모두 지우기: 남는 기록 없음]')
    x, y = tabs(b, url)
    x.ev("localStorage.setItem('kirok.v1','다른 앱 기록');localStorage.setItem('daytl.rcz2','58')")
    x.ev("items.push({id:'z1',type:'ev',date:'" + TODAY + "',start:600,end:660,title:'비밀일정',cat:'cz',cal:'zz.1',done:false,parent:null});"
         "inbox.push({id:'z2',title:'비밀덤프',done:false});memos['2026-11-23']='비밀주간';dmemos['" + TODAY + "']='비밀하루';"
         "mevs['" + D1 + "']=['비밀한달'];mrng.push({s:'" + D1 + "',e:'" + D2 + "',t:'비밀기간'});cats.push({id:'cz',name:'비밀분류',p:'dots'});"
         "series.push({sid:'zs',type:'td',title:'비밀반복',start:1,end:1,cat:'c1',star:false,r:'d',from:'" + TODAY + "',skip:[]});genSeries();"
         "rest['" + D2 + "']=true;slp={mode:'off',bed:77,wake:88,days:{'" + D1 + "':{bed:99}}};saveSlp();save();render()")
    x.pg.click('[data-v=week]')
    x.pg.click('section:not([hidden]) .rcb')
    x.pg.wait_for_timeout(300)
    x.pg.keyboard.press('Escape')
    y.pg.wait_for_timeout(900)
    x.pg.click('#mgOpen')
    x.pg.click('.clr')
    x.pg.click('.clr')
    x.pg.wait_for_timeout(300)

    def left(a):
        return a.ev("JSON.stringify(Object.entries(localStorage))+JSON.stringify([items,inbox,memos,dmemos,mevs,mrng,cats,series,rest,slp,cinUndo,bkData])")
    s = left(x)
    check('저장소와 메모리에 적은 글이 하나도 안 남음', '비밀' not in s, s[:300])
    z = json.loads(x.ev("localStorage.getItem('daytl.slp')"))
    check('날짜별·기본 수면 시간이 처음 값으로', z == {'mode': 'off', 'bed': 1410, 'wake': 420} or z == {'mode': 'off', 'bed': 1410, 'wake': 420, 'days': {}}, str(z))
    check('쉬는 날·분류도 처음으로', x.saved()['rest'] == {} and [c['name'] for c in x.saved()['cats']] == ['기본'], str(x.saved()['cats']))
    check('영수증 그림도 화면 뒤에 안 남음', x.ev("document.querySelectorAll('#rcw img,#prt img').length") == 0)
    check('다른 앱의 저장 값과 용지 설정은 그대로', x.ev("[localStorage.getItem('kirok.v1'),localStorage.getItem('daytl.rcz2')]") == ['다른 앱 기록', '58'])
    y.pg.wait_for_timeout(900)
    y.ev(f"dmemos['{D1}']='새 메모';save()")
    s = left(y)
    check('열려 있던 다른 탭이 저장해도 지운 기록이 되살아나지 않음', '비밀' not in s and '새 메모' in s, s[:300])
    x.pg.reload()
    x.pg.wait_for_timeout(300)
    x.open_backup()
    x.ev('navigator.canShare=undefined')
    with x.pg.expect_download() as d:
        x.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    d.value.save_as(path)
    raw = open(path, encoding='utf-8').read()
    check('지운 뒤 만든 백업 파일에도 지운 기록이 없음', '비밀' not in raw and '"bed": 77' not in raw and '"bed": 99' not in raw)
    check('모두 지우기 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


# ---------- 8. 저장소가 막힌 브라우저 ----------
def t_blocked(b, url):
    print('[예외: 저장소가 막힘]')
    deny = "throw new DOMException('denied','SecurityError')"
    for nm, code in [('저장소에 손도 못 댐', f"Object.defineProperty(window,'localStorage',{{get(){{{deny}}}}});"),
                     ('읽기·쓰기가 막힘', f"for(const k of ['getItem','setItem','removeItem'])Storage.prototype[k]=()=>{{{deny}}};"),
                     ('쓰기만 막힘', f"Storage.prototype.setItem=()=>{{{deny}}};")]:
        a = App(b, url, before=code)
        check(f'{nm}: 앱이 열리고 켤 때 오류 없음', not a.errs, '; '.join(a.errs))
        try:
            warn = a.ev("!!$('noSave')")
            a.ev("$('introSheet').open&&$('introSheet').close()")
            memo(a, TODAY, '메모')
            a.views()
            bad = a.receipts()
            a.pg.click('[data-v=day]')
            ok = a.ev(f"dmemos['{TODAY}']") == '메모' and not bad
        except Exception as e:
            warn, ok = False, False
            a.errs.append(str(e).splitlines()[0][:120])
        check(f'{nm}: 켤 때부터 "저장 안 됨" 알림', warn)
        check(f'{nm}: 적기·네 화면·영수증이 됨', ok and not a.errs, '; '.join(a.errs))
        a.close()


# ---------- 9. 쿼터 캘린더 ----------
def qitem(i, n=None, s='2026-03-02', e='', m=''):
    return {'id': f'q{i}', 'n': n or f'항목 {i}', 's': s, 'e': e, 'm': m, 'c': i % 10}


def qopen(a, day=None):
    """한달로 가서 큰 제목을 누름"""
    if a.ev("$('qcSheet').open"):
        a.pg.click('#qcCl')
        a.pg.wait_for_timeout(50)
    if day:
        a.ev(f"sel='{day}'")
    a.ev("view='month';render()")
    a.pg.click('#qcMid')
    a.pg.wait_for_timeout(350)  # 올라오는 움직임이 끝날 때까지


def qform(a, n, s, e='', m=''):
    """적기 창 채우고 저장. 알림 글을 돌려줌(저장됐으면 빈 글)"""
    a.pg.fill('#qcForm [name=n]', n)
    a.pg.evaluate("([s,e])=>{const F=qcD.querySelector('form').elements;F.s.value=s;F.e.value=e;qcDays()}", [s, e])  # 달력으로 고르는 것은 t_datepick에서
    a.pg.fill('#qcForm [name=m]', m)
    a.pg.click('#qcForm [type=submit]')
    a.pg.wait_for_timeout(80)
    return a.ev("$('qcForm').open?document.querySelector('.qer').textContent:''")


def qrep(a, v):
    """적기 창의 반복 고르기: 0 안 함, 1·3·6 달마다, x 직접 고르기"""
    a.pg.click('#qcRp')
    a.pg.click(f'#qcMenu [data-v="{v}"]')
    a.pg.wait_for_timeout(60)


def t_quarter(b, url):
    print('[쿼터 캘린더: 적기·고치기·지우기]')
    a = App(b, url, OLD)
    check('쿼터 캘린더가 없던 기록으로 열어도 빈 목록이고 옛 기록 그대로',
          a.ev('qcal.length') == 0 and {i['id'] for i in OLD['items']} <= {i['id'] for i in a.ev('items')})
    hid = [v for v in ['day', 'clock', 'week'] if a.ev(f"(view='{v}',render(),!!$('qcMid'))")]
    check('쿼터 캘린더를 여는 제목은 한달 화면에만 있음', not hid, ','.join(hid))
    qopen(a)
    check('화살표 줄에는 앞뒤 달만 있음', a.ev("$('wkn').textContent") == '10월12월', a.ev("$('wkn').textContent"))
    check('제목 "2026년 11월"을 누르면 2026 창이 뜸', a.ev("$('qcMid').textContent") == '2026년 11월' and a.ev("[$('qcSheet').open,document.querySelector('.qhd h2').textContent]") == [True, '2026'])
    a.pg.click('#qcAdd')
    errs = [qform(a, '', '2026-03-02'), qform(a, '이름', ''), qform(a, '이름', '2026-03-02', '2026-03-01'),
            qform(a, '이름', '2027-03-02', '2026-12-30')]
    check('이름·시작이 없거나 마감이 앞이면 저장 안 하고 알림',
          errs == ['이름 없음', '시작 없음', '마감이 시작보다 앞', '마감이 시작보다 앞'], str(errs))
    ok = qform(a, '가' * 20, '2026-03-02', '2026-05-10', '나' * 90)
    q = (a.saved().get('qcal') or [{}])[0]
    check('적으면 저장됨(이름 14자, 메모 80자까지)',
          ok == '' and [len(q['n']), q['s'], q['e'], len(q['m'])] == [14, '2026-03-02', '2026-05-10', 80], str(q))
    a.pg.click('#qcAdd')
    qform(a, '하루짜리', '2026-06-01', '2026-06-01')
    check('시작과 마감이 같은 날이면 하루짜리로 저장', a.saved()['qcal'][1]['e'] == '')
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    qopen(a)
    check('다시 열어도 그대로 보임', a.ev("document.querySelectorAll('.qln').length") == 2)
    a.pg.locator('.qln .qh').nth(2).click()
    one = a.ev("[$('qcPop').querySelector('b').textContent,$('qcPop').querySelector('span').textContent,!!$('qcPop').querySelector('p')]")
    a.pg.locator('.qln .qh').nth(2).click()
    two = a.ev("$('qcPop').hidden")
    a.pg.locator('.qln .qh').first.click()
    memo = a.ev("$('qcPop').querySelector('p').textContent")
    check('점을 한 번 누르면 이름·날짜·메모가 같이, 한 번 더 누르면 닫힘(메모가 없으면 줄도 없음)',
          one == ['하루짜리', '6/1', False] and two is True and memo == '나' * 80, f'{one} {two} {memo}')
    a.pg.locator('.qln .qh').nth(2).click()
    a.pg.click('#qcPop')
    qform(a, '고친 이름', '2026-06-02', '2026-06-09', '메모')
    q = a.saved()['qcal'][1]
    check('말풍선을 눌러 고치면 같은 항목이 바뀜', [q['n'], q['s'], q['e'], q['m']] == ['고친 이름', '2026-06-02', '2026-06-09', '메모']
          and len(a.saved()['qcal']) == 2, str(q))
    a.pg.locator('.qln .qh').last.click()
    a.pg.click('#qcPop')
    a.pg.click('#qcDel')
    still = len(a.saved()['qcal'])
    a.pg.click('#qcDel')
    a.pg.wait_for_timeout(100)
    check('삭제는 두 번 눌러야 지워짐', still == 2 and len(a.saved()['qcal']) == 1)
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(100)
    check('닫으면 보던 한달 그대로', not a.ev("$('qcSheet').open") and a.ev('view') == 'month' and a.ev('sel') == TODAY)
    check('쿼터 항목이 일정·할 일·한달 달력에 섞이지 않음', a.ev("JSON.stringify([items,mevs,mrng]).includes('가가가')") is False)
    check('쿼터 캘린더 적기 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


# 날짜 칸 i를 여는 버튼. 반복 끝나는 날은 반복 팝업 안의 버튼
DPF = lambda i: '#fRepToB' if i == 'fRepTo' else f'[data-dpf={i}]'


def dpick(a, i, d):
    """날짜 칸 i를 눌러 흰 달력에서 날짜 d를 고름"""
    a.pg.locator(DPF(i)).tap()
    a.pg.locator('#dpBox[open]').wait_for()
    if a.ev('dpM') != d[:7]:
        a.pg.tap('.dpt')
        for _ in range(abs(int(d[:4]) - int(a.ev('dpM')[:4]))):
            a.pg.tap(f'.dpa[data-n="{12 if d[:4] > a.ev("dpM")[:4] else -12}"]')
        a.pg.tap(f'[data-m="{d[:7]}"]')
    a.pg.tap(f'[data-dd="{d}"]')


def t_datefields(b, url):
    print('[날짜 칸은 모두 흰 달력]')
    src = {f: open(os.path.join(ROOT, f), encoding='utf-8').read() for f in ['index.html', *('js/' + x for x in os.listdir(os.path.join(ROOT, 'js')))]}
    raw = [(f, m) for f, s in src.items() for m in re.findall(r'<input[^>]*type="date"[^>]*>', s) if ' inert' not in m or f'data-dpf="{re.search(r'id="(\w+)"', m)[1]}"' not in s]
    check('기기 기본 달력이 뜨는 날짜 칸이 없음', not raw, str(raw))
    AT = """i=>{const r=e=>{const b=e.getBoundingClientRect();return[b.left,b.top,b.right,b.bottom]},f=r(document.querySelector(i==='fRepTo'?'#fRepToB':`[data-dpf=${i}]`)),c=r(dpD);
      return{open:dpD.open,bg:getComputedStyle(dpD).backgroundColor,in:c[0]>=0&&c[1]>=7.9&&c[2]<=innerWidth&&c[3]<=innerHeight,over:i==='fRepTo'?Math.abs(c[3]-document.getElementById('repW').getBoundingClientRect().bottom)>.6:!(c[3]<=f[1]||c[1]>=f[3]),up:c[3]<=f[1],box:c,f,on:dpD.querySelector('.dpg [aria-pressed]')?.dataset.dd||'',nat:document.activeElement.type==='date'}}"""
    W = [('일정 적는 창 날짜', "openSheet(null,{date:'2026-11-30',start:600,end:660})", ['fD']),
         ('반복 끝나는 날', "openSheet(null,{date:'2026-11-30',start:600,end:660}),repPop(true),setRep('d'),$('fRepTo').value='2026-12-29',setRepEnd('d')", ['fRepTo']),
         ('한달 그날 창', "openMev('2026-11-30')", ['mevS', 'mevE']),
         ('캘린더로 보내기', "$('calOpen').onclick(),document.querySelector('[data-cr=x]').click()", ['calA', 'calB']),
         ('캘린더에서 가져오기', "$('cinOpen').onclick(),cinSet('2026-12-03 10:00 | 2026-12-03 11:00 | 장보기')", ['cinA', 'cinB'])]
    for w, h in [(393, 793), (320, 568)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, {'items': []}, ctx=ctx)
        a.ev("view='month',render()")
        for n, js, F in W:
            a.ev(f"document.querySelectorAll('dialog[open]').forEach(d=>HTMLDialogElement.prototype.close.call(d)),{js}")
            a.pg.wait_for_timeout(450)
            bad = []
            for i in F:
                v = a.ev(f"$('{i}').value")
                a.pg.locator(DPF(i)).tap()
                a.pg.wait_for_timeout(250)
                r = a.pg.evaluate(AT, i)
                if not (r['open'] and r['bg'] == 'rgb(255, 255, 255)' and r['in'] and not r['over'] and r['on'] == v and not r['nat']):
                    bad.append((i, v, r))
                a.pg.keyboard.press('Escape')
                a.pg.wait_for_timeout(80)
                if a.ev(f"[dpD.open,document.querySelector('{DPF(i)}').closest('dialog').open]") != [False, True]:
                    bad.append((i, 'Esc'))
            check(f'{w}: {n}: 누르면 흰 달력이 화면 안에, 누른 칸을 안 가리고 뜸. Esc는 달력만 닫음', not bad, str(bad))
        if w == 320:
            a.close()
            continue
        shut = "document.querySelectorAll('dialog[open]').forEach(d=>HTMLDialogElement.prototype.close.call(d)),"
        a.ev(f"{shut}openSheet(null,{{date:'2026-11-30',start:600,end:660}}),setRep('w'),setDays([3])")
        a.pg.wait_for_timeout(400)
        dpick(a, 'fD', '2026-12-02')
        r = a.ev("[$('dTx').textContent,repDays,$('rTx').textContent]")
        check('날짜를 골라도 고른 요일은 그대로', r == ['12월 2일 수', [3], '매주 수'], str(r))
        a.ev("repPop(true)")
        dpick(a, 'fRepTo', '2027-01-20')
        a.pg.fill('#fT', '수영')
        r = [a.ev("$('rTx').textContent")]
        a.ev("$('form').requestSubmit()")
        L = sorted(i['date'] for i in a.saved()['items'])
        check('반복 끝나는 날은 해를 넘겨도 그날까지만 저장', r == ['매주 수 · 1월 20일까지'] and L[0] == '2026-12-02' and L[-1] == '2027-01-20', f'{r} {L}')
        a.ev(f"{shut}openSheet(null,{{date:'2026-11-30',start:600,end:660}}),repPop(true),setRep('d')")
        a.pg.wait_for_timeout(400)
        a.pg.locator('#fRepToB').tap()
        a.pg.locator('#dpBox[open]').wait_for()
        r = a.pg.evaluate(AT, 'fRepTo')
        check('빈 날짜 칸은 고른 날 없이 뜸', r['open'] and r['on'] == '', str(r))
        a.pg.keyboard.press('Escape')
        a.ev(f"{shut}openMev('2026-11-30')")
        a.pg.wait_for_timeout(450)
        a.pg.locator('[data-dpf=mevE]').tap()
        a.pg.wait_for_timeout(250)
        off = a.ev("[...dpD.querySelectorAll('[data-dd]')].filter(b=>!b.disabled).map(b=>b.dataset.dd)")
        a.pg.touchscreen.tap(30, 20)
        a.pg.wait_for_timeout(100)
        op = a.ev("[dpD.open,$('mevSheet').open]")
        dpick(a, 'mevS', '2026-12-03')
        r = a.ev("[$('mevS').value,$('mevE').value,$('mevE').min,$('mevSL').textContent,$('mevEL').textContent]")
        check('한달 그날 창: 마침은 시작보다 앞을 못 고르고, 밖을 누르면 달력만 닫히고, 시작을 뒤로 옮기면 마침도 따라감',
              [off, op, r] == [['2026-11-30'], [False, True], ['2026-12-03', '2026-12-03', '2026-12-03', '12월 3일', '12월 3일']], f'{off} {op} {r}')
        a.ev(f"{shut}$('calOpen').onclick(),document.querySelector('[data-cr=x]').click()")
        a.pg.wait_for_timeout(400)
        dpick(a, 'calB', '2027-01-05')
        r = [a.ev("$('calInfo').textContent")]
        dpick(a, 'calA', '2027-01-06')
        r.append(a.ev("$('calInfo').textContent"))
        check('보내기 기간을 고르면 안내가 바로 바뀜(시작이 뒤면 확인 안내)', r[0].startswith('11.29–1.5 · ') and r[1] == '시작과 종료 날짜 확인', str(r))
        a.ev(f"""{shut}items.push({{id:'e9',type:'ev',title:'장보기',date:'2026-11-30',start:600,end:660,cat:cats[0].id,done:false}},...[...Array(16)].map((_,i)=>({{id:'q'+i,type:'td',title:'할 일 '+i,date:'2026-11-30',start:600,end:600,parent:'e9',cat:cats[0].id,done:false}}))),
          openSheet(items.find(i=>i.id==='e9')),openPan('subP',true),renderSubs()""")
        a.pg.wait_for_timeout(400)
        a.pg.locator('[data-dpf=fD]').tap()
        a.pg.wait_for_timeout(250)
        r = a.pg.evaluate(AT, 'fD')
        check('창이 길어 날짜 줄이 화면 위쪽이면 달력은 줄 밑에', r['open'] and r['in'] and not r['over'] and not r['up'], str(r))
        a.close()


DP = """()=>{const r=e=>{const b=e.getBoundingClientRect();return[b.left,b.top,b.right,b.bottom]},q=s=>dpD.querySelector(s);return{open:dpD.open,box:r(dpD),row:r(qcD.querySelector('.qfd')),
 bg:getComputedStyle(dpD).backgroundColor,t:q('.dpt')?.textContent,wd:[...dpD.querySelectorAll('.dpw span')].map(e=>e.textContent).join(''),n:dpD.querySelectorAll('.dpg [data-dd]').length,
 first:q('.dpg [data-dd]')&&Math.round((r(q('.dpg [data-dd]'))[0]-r(q('.dpw'))[0])/((r(q('.dpg'))[2]-r(q('.dpg'))[0])/7)),on:q('.dpg [aria-pressed]')?.dataset.dd||'',now:q('.dpg [aria-current]')?.dataset.dd||'',
 off:[...dpD.querySelectorAll('.dpa')].map(b=>b.disabled),v:[...qcD.querySelectorAll('.qfd input[type=hidden]')].map(i=>i.value),tx:[...qcD.querySelectorAll('.qfd .qfb b')].map(e=>e.textContent)}}"""


def t_datepick(b, url):
    print('[쿼터 캘린더: 날짜 고르는 달력, 반복 칸]')
    for W, H in [(393, 793), (375, 647), (320, 568)]:
        ctx = b.new_context(viewport={'width': W, 'height': H}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, {'items': []}, ctx=ctx, before=KB_SIM)
        qopen(a)
        a.pg.tap('#qcAdd')
        a.pg.wait_for_timeout(300)
        a.pg.tap('#qcRp')
        a.pg.wait_for_timeout(300)
        g = a.ev("""()=>{const x=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()},R=e=>e.getBoundingClientRect(),B=[...qcMn.querySelectorAll('button')],m=R(qcMn),k=R($('qcRp'));
          return {tx:B.map(b=>b.textContent),on:B.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.v),left:B.map(b=>x(b.firstChild).left-x($('qcRp').querySelector('b')).left),box:[m.left-k.left,k.top-m.bottom,m.top,m.width],h:B.map(b=>b.offsetHeight),lost:B.some(b=>x(b.firstChild).right>m.right-24)}}""")
        check(f'{W}: 반복 칸을 누르면 "안 함"부터 시작하는 목록이 칸 바로 위에, 글자 앞이 칸의 글자와 한 줄', g['tx'] == ['안 함', '매달', '3달마다', '6달마다', '직접 고르기'] and g['on'] == ['0']
              and all(abs(v) < 1 for v in g['left']) and abs(g['box'][0]) < 0.6 and 0 < g['box'][1] < 12 and g['box'][2] >= 8 and min(g['h']) >= 34 and not g['lost'], str(g))
        a.pg.tap('#qcMenu [data-v="0"]')
        a.pg.tap('[data-dp=s]')
        a.pg.wait_for_timeout(250)
        r = a.ev(DP)
        check(f'{W}: 시작을 누르면 흰 달력이 칸 줄과 같은 폭으로 화면 안에 뜸', r['open'] and r['bg'] == 'rgb(255, 255, 255)' and abs(r['box'][0] - r['row'][0]) < 0.6 and abs(r['box'][2] - r['row'][2]) < 0.6
              and r['box'][1] >= 7.9 and r['box'][3] <= r['row'][1] and r['on'] == '' and r['now'] == TODAY and r['v'] == ['', ''], str(r))
        if W != 393:
            a.close()
            continue
        check('월요일부터, 11월 1일은 일요일 자리, 30일까지', [r['t'], r['wd'], r['first'], r['n']] == ['2026년 11월', '월화수목금토일', 6, 30], str(r))
        a.pg.tap('.dpa[data-n="1"]')
        r1 = a.ev(DP)
        a.pg.tap('.dpa[data-n="1"]')
        r2 = a.ev(DP)
        check('12월에서 다음 달은 다음 해 1월, 달력 높이·자리는 그대로', [r1['t'], r2['t']] == ['2026년 12월', '2027년 1월'] and r1['off'] == [False, False] and r1['box'] == r2['box'] == r['box'], f'{r1} {r2}')
        a.pg.tap('.dpt')
        a.pg.tap('.dpa[data-n="12"]')
        hid = [a.ev(DP)['t']]
        a.pg.tap('.dpa[data-n="-12"]')
        a.pg.tap('.dpa[data-n="-12"]')
        hid.append(a.ev(DP)['t'])
        a.pg.tap('[data-m="2026-08"]')
        r2 = a.ev(DP)
        check('제목을 누르면 달 고르기(화살표는 해 넘기기), 고른 달이 뜸(여섯 줄이어도 높이 같음)', hid == ['2028년 1월', '2026년 1월'] and r2['t'] == '2026년 8월' and r2['n'] == 31 and r2['box'] == r['box'], f'{hid} {r2}')
        a.pg.tap('[data-dd="2026-08-07"]')
        a.pg.wait_for_timeout(60)
        r = a.ev(DP)
        check('날짜를 누르면 정해지고 닫힘', not r['open'] and r['v'] == ['2026-08-07', ''] and r['tx'] == ['8월 7일', '없음'] and a.ev('qcD.open'), str(r))
        a.pg.tap('[data-dp=e]')
        a.pg.wait_for_timeout(250)
        r = a.ev(DP)
        a.pg.tap('[data-dd="2026-08-20"]')
        a.pg.tap('[data-dp=e]')
        a.pg.wait_for_timeout(250)
        r1 = a.ev(DP)
        a.pg.touchscreen.tap(196, 40)
        a.pg.wait_for_timeout(60)
        r2 = a.ev(DP)
        check('마감은 시작한 달부터 보이고, 다시 열면 고른 날에 표시, 밖을 누르면 그대로 닫힘',
              [r['t'], r['on'], r1['on'], r2['open'], r2['v']] == ['2026년 8월', '', '2026-08-20', False, ['2026-08-07', '2026-08-20']] and a.ev('qcD.open&&qcW.open'), f'{r} {r1} {r2}')
        a.pg.tap('#qcNoE')
        r = a.ev(DP)
        check('마감의 ×를 누르면 없음으로', r['v'] == ['2026-08-07', ''] and r['tx'][1] == '없음' and not r['open'] and a.ev("$('qcNoE').hidden"), str(r))
        a.pg.tap('[data-dp=s]')
        a.pg.wait_for_timeout(200)
        a.pg.keyboard.press('ArrowRight')
        k = a.ev('document.activeElement.dataset.dd')
        a.pg.keyboard.press('ArrowDown')
        k = [k, a.ev('document.activeElement.dataset.dd')]
        a.pg.keyboard.press('Escape')
        a.pg.wait_for_timeout(60)
        check('화살표로 옮기고 Esc는 달력만 닫음', k == ['2026-08-07', '2026-08-14'] and a.ev('[dpD.open,qcD.open]') == [False, True], str(k))
        # 이름을 적다가(자판이 뜬 채로) 날짜 칸을 누름
        a.pg.locator('#qcForm .qfi.big').tap()
        a.pg.wait_for_timeout(120)
        a.ev('__kb.up(386,386)')
        a.pg.wait_for_timeout(500)
        a.pg.keyboard.type('수영')
        up = a.ev("qcD.classList.contains('kbup')")
        a.pg.tap('[data-dp=s]')
        a.pg.wait_for_timeout(60)
        a.ev('__kb.down()')
        a.pg.wait_for_timeout(700)
        r = a.ev(DP)
        a.pg.tap('[data-dd="2026-08-10"]')
        a.pg.wait_for_timeout(300)
        k = a.ev("[qcD.classList.contains('kbup'),document.activeElement.matches('input'),qcD.querySelector('[name=n]').value,qcD.querySelector('[name=s]').value]")
        check('자판이 떠 있으면 내려간 뒤 제자리 위에 뜨고, 고른 뒤 자판이 다시 안 뜸', up and r['open'] and 0 <= r['row'][1] - r['box'][3] <= 1 and r['box'][1] >= 8 and k == [False, False, '수영', '2026-08-10'], f'{up} {r} {k}')
        a.pg.tap('#qcForm .qok')
        a.pg.wait_for_timeout(100)
        q = a.saved()['qcal'][0]
        check('저장됨', [q['n'], q['s'], q['e']] == ['수영', '2026-08-10', ''] and not a.errs, f'{q} {a.errs}')
        a.close()
    for lang, t, wd in [('en-US', 'November 2026', 'MonTueWedThuFriSatSun'), ('ja-JP', '2026年11月', '月火水木金土日')]:
        ctx = b.new_context(viewport={'width': 393, 'height': 793}, locale=lang, timezone_id='Asia/Seoul')
        a = App(b, url, {'items': []}, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang[:2]}')}}catch(e){{}}")
        qopen(a)
        a.ev("qcEdit(null);qcD.querySelector('[data-dp=s]').click()")
        a.pg.wait_for_timeout(500)
        r = a.ev(DP)
        ko = a.ev("/[가-힣]/.test(dpD.innerHTML)")
        a.pg.click('.dpt')
        ko = ko or a.ev("/[가-힣]/.test(dpD.innerHTML)")
        check(f'{lang}: 달력 글자가 그 나라 말, 창이 올라오는 중에 눌러도 제자리', [r['t'], r['wd'], ko] == [t, wd, False] and 0 <= r['row'][1] - r['box'][3] <= 1 and not a.errs, str(r))
        a.close()


def t_quarter_cross(b, url):
    print('[쿼터 캘린더: 해를 넘기는 항목]')
    L = [qitem(1, '겨울 수영', '2026-11-10', '2027-02-20', '메모'), {**qitem(2, '필사', '2026-10-05', '2027-04-05'), 'r': 3}, qitem(3, '집 구하기', '2025-12-20', '2028-06-10'),
         {**qitem(4, '점검', '2026-10-05', '2027-02-01'), 'r': 6}, {**qitem(5, '매달', '2026-11-30'), 'r': 1}, qitem(6, '올해만', '2026-03-01', '2026-04-01')]
    a = App(b, url, {'items': [], 'qcal': L})
    check('저장해 둔 마감이 다음 해여도 읽을 때 안 버림', [x['e'] for x in a.ev('qcal')] == [x['e'] for x in L])
    see = """()=>[...qcW.querySelectorAll('.qln')].map(l=>{const p=l.parentNode.getBoundingClientRect(),q=l.querySelector('.qb')?.getBoundingClientRect(),h=p.height;
      return [l.querySelector('.qnv').textContent.replace(/ /g,''),[...l.querySelectorAll('.qd')].map(d=>qcMd(d.dataset.d)+(d.classList.contains('on')?'':'빈')).join(),q?Math.round((q.top-p.top)/h*100):'',q?Math.round((q.bottom-p.top)/h*100):'']})"""
    qopen(a, '2026-06-01')
    r = a.ev(see)
    check('시작한 해: 빈 점에서 시작해 선이 밑 끝까지', r[0][:2] == ['겨울수영', '11/10빈'] and r[0][3] == 100 and r[1][:2] == ['필사', '10/5'] and r[1][3] == 100, str(r))
    check('가운데 해: 점 없이 위에서 밑까지', r[2] == ['집구하기', '', 7, 100], str(r[2]))
    check('마감 없는 반복은 시작한 해 12월까지', r[4][1] == '11/30,12/30', str(r[4]))
    q = a.ev("[...qcW.querySelectorAll('.qpp')].slice(1).map(p=>[...p.querySelectorAll('.qr button:not(.qrh)')].map(t=>t.textContent).join())")
    check('분기: 4분기에 다 보임', q[3] == '겨울 수영,필사,집 구하기,점검,매달' and q[1] == '집 구하기,올해만', str(q))
    a.pg.click('.qnv[data-q=q3]')
    p = a.ev("[qcPop.hidden,qcPop.querySelector('span').textContent]")
    check('점이 없는 해에도 이름을 누르면 말풍선, 다른 해 날짜에는 해가 붙음', p[0] is False and p[1].startswith('2025/12/20 시작'), str(p))
    a.pg.click('#qcPop')
    a.pg.wait_for_timeout(300)
    t = a.ev(DP)['tx']
    check('적는 창의 날짜 칸도 다른 해면 해가 붙음', t == ['2025년 12월 20일', '2028년 6월 10일'], str(t))
    a.pg.click('#qcX')
    a.pg.click('#qcCl')
    qopen(a, '2027-06-01')
    r = a.ev(see)
    o = a.ev("""()=>{const p=qcW.querySelector('.qpl').getBoundingClientRect(),g=getComputedStyle(qcW.querySelector('.qdv'),'::before'),v={top:p.top+parseFloat(g.top),bottom:p.bottom-parseFloat(g.bottom)},l=[...qcW.querySelectorAll('.qln .qb')][2].getBoundingClientRect();return [v.top-l.top,l.bottom-v.bottom]}""")
    check('이어지는 선이 축 위로 넘는 길이와 밑으로 넘는 길이가 같음', abs(o[0] - o[1]) < 0.3 and 3 < o[0] < 12, str(o))
    check('다음 해: 위 끝에서 이어져 마감 점까지, 그 해에 날이 없는 반복과 올해만인 것은 안 보임',
          [x[0] for x in r] == ['겨울수영', '필사', '집구하기'] and r[0][1:3] == ['2/20', 7] and r[1][1:3] == ['1/5,4/5', 7], str(r))
    d = a.ev("[...qcW.querySelectorAll('.qpp')].slice(1).map(p=>[...p.querySelectorAll('.ql time')].map(t=>t.textContent).join())")
    check('다음 해 마감 목록에 나옴', d == ['1/5,2/20', '4/5', '', ''], str(d))
    # 영수증
    a.ev("rcYear=true")
    ls = a.ev("rcLines('year').filter(o=>o.k==='ev'||/~/.test(o.l||'')).map(o=>o.k==='ev'?[o.tm,o.l,o.r]:o.l)")
    y = a.ev("yhLay(qcList(),300,1).rows.map(r=>[r.o.n,r.from===YH.P,r.to===YH.L-YH.P,r.open,r.ds.length])")
    check('다음 해 영수증 목록: 1년이 넘어 헷갈리는 것만 해까지', ls == [['12.20', '집 구하기', '~6.10'], '2025.12.20 ~ 2028.6.10', ['11.10', '겨울 수영', '~2.20'], ['1.5', '필사', '']], str(ls))
    check('다음 해 영수증 그림: 앞 해에서 이어진 선은 왼쪽 끝부터', y == [['겨울 수영', True, False, False, 1], ['필사', True, False, False, 2], ['집 구하기', True, True, False, 0]], str(y))
    a.ev("rcYear=false;$('qcSheet').close()")
    # 다른 해로만 적으면 그 해를 보여 줌, 걸치면 보던 해 그대로
    qopen(a, '2026-12-01')
    a.pg.click('#qcAdd')
    e = qform(a, '내년', '2027-03-02')
    h = [e, a.ev("[qcY,qcW.querySelector('h2').textContent,qcList().some(x=>x.n==='내년')]")]
    a.pg.click('#qcCl')
    h.append(a.ev('[view,sel]'))
    qopen(a, '2026-12-01')
    a.pg.click('#qcAdd')
    h += [qform(a, '걸침', '2026-12-30', '2027-01-02'), a.ev('qcY')]
    check('다른 해로만 적으면 저장한 뒤 그 해, 걸치면 보던 해 그대로', h == ['', [2027, '2027', True], ['month', '2026-12-01'], '', 2026], str(h))
    # 12개: 걸친 해마다 하나로 셈
    a.ev("qcal=[...Array(12)].map((_,i)=>({id:'n'+i,n:'내년'+i,s:'2027-03-0'+(1+i%9),e:'',m:'',c:0}));save();qcRender()")
    a.pg.click('#qcAdd')
    n = [qform(a, '걸침', '2026-12-30', '2027-01-02'), qform(a, '걸침', '2026-12-30', '2026-12-31')]
    a.ev("qcY=2027;qcRender();qcEdit(qcal.find(x=>x.id==='n0'))")
    n.append(qform(a, '내년0', '2026-12-30', '2027-03-01'))
    check('다음 해가 12개면 걸치게는 못 적고, 이미 있던 것은 고칠 수 있음', n == ['2027년은 12개까지', '', ''], str(n))
    # 백업
    a.ev(f"qcal={json.dumps(L)};save();$('qcSheet').close()")
    a.ev('navigator.canShare=undefined')
    a.open_backup()
    with a.pg.expect_download() as dl:
        a.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    dl.value.save_as(path)
    a.load_file(path)
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(200)
    m = a.saved()['qcal']
    a.ev('qcal=[];save()')
    a.load_file(path)
    a.pg.click('#bkReplace')
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(200)
    check('백업에 들어가고, 합치거나 바꿔도 마감이 그대로', m == L == a.saved()['qcal'], str(m))
    check('해를 넘기는 항목 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_quarter_year(b, url):
    print('[쿼터 캘린더: 12개 · 다른 해 · 윤년]')
    L = [qitem(i, s=f'2026-{i:02d}-05', e=f'2026-{i:02d}-25') for i in range(1, 12)] + [
        qitem(20, '윤날', '2028-02-29'), qitem(21, '한 해 내내', '2028-01-01', '2028-12-31')]
    a = App(b, url, {'items': [], 'qcal': L})
    qopen(a, '2027-05-01')
    e = "[...qcW.querySelectorAll('.qrs')].map(r => [r.querySelectorAll('u').length, !!r.querySelector('.qno')])"
    check('빈 분기는 달 세로선 없이 안내 글만', a.ev(e) == [[0, True]] * 4)
    a.pg.click('#qcCl')
    qopen(a, '2026-06-05')
    check('항목 있는 분기는 달 세로선 3개씩', a.ev(e) == [[3, False]] * 4)
    a.pg.click('#qcAdd')
    qform(a, '열두 번째', '2026-12-05')
    a.pg.click('#qcAdd')
    a.pg.wait_for_timeout(100)
    check('12개가 차면 더 안 열리고 "12개까지" 알림',
          a.ev("[qcList().length,$('qcForm').open,$('qcSay').textContent,$('qcSay').hidden]") == [12, False, '12개까지', False])
    qopen(a, '2027-05-01')
    check('다른 해는 따로라 비어 있고 적을 수 있음', a.ev("[document.querySelector('.qhd h2').textContent,document.querySelectorAll('.qln').length]") == ['2027', 0])
    a.pg.click('#qcAdd')
    r = qform(a, '내년 것', '2027-02-28')
    check('다른 해에 적은 것이 그 해에만 들어감', r == '' and a.ev('qcList().length') == 1 and len(a.saved()['qcal']) == 15)
    qopen(a, '2028-02-01')
    p = a.ev("[qcPos('2028-01-01'),qcPos('2028-02-29'),qcPos('2028-03-01'),qcPos('2028-12-31')]")
    check('윤년: 2월 29일이 2월 안에 있고 12월 31일이 맨 끝', p[0] == 7.6 and p[1] < p[2] and p[3] == 99, str(p))
    q1 = a.ev("[...document.querySelectorAll('.qpp')[1].querySelectorAll('.ql time')].map(t=>t.textContent)")
    check('윤년: 1분기 마감에 2/29', q1 == ['2/29'], str(q1))
    n = a.ev("[...document.querySelectorAll('.qpp')].slice(1).map(p=>p.querySelectorAll('.qr').length)")
    check('한 해 내내 가는 항목은 네 분기에 다 나오고 마감은 4분기에만', n == [2, 1, 1, 1] and
          a.ev("[...document.querySelectorAll('.qpp')].slice(1).map(p=>p.querySelectorAll('.ql button').length)") == [1, 0, 0, 1], str(n))
    for i in range(1, 5):
        a.pg.click(f'[data-qp="{i}"]')
        a.pg.wait_for_timeout(500)
    check('밑의 점을 누르면 분기로 넘어감', a.ev('qcPg') == 4)
    check('다른 해·윤년 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_quarter_tap(b, url):
    print('[쿼터 캘린더: 점·이름 누르기]')
    L = [qitem(i, n, s, e, '메모까지 조금 긴 글 ' * 3) for i, (n, s, e) in enumerate([
        ('아침 운동', '2026-01-11', '2026-04-30'), ('방 꾸미기', '2026-01-14', '2026-03-27'), ('주말마다 동네 뒷산 오르기', '2026-01-20', '2026-11-28'),
        ('수영 배우기', '2026-02-02', '2026-06-30'), ('텃밭', '2026-02-10', '2026-10-17'), ('건강검진', '2026-05-18', ''),
        ('캠핑 준비물 하나씩 사 두기', '2026-05-25', '2026-08-14'), ('사진전', '2026-07-10', '2026-07-25'), ('일본어 공부', '2026-07-15', '2026-12-11'),
        ('목도리 뜨기', '2026-09-20', '2026-11-15'), ('김장', '2026-12-28', ''), ('연말 선물 준비', '2026-12-20', '2026-12-31')])]
    a = App(b, url, {'items': [], 'qcal': L})
    # 보이는 점과 이름의 글자 하나하나를 그 자리에서 눌러 어느 항목이 잡히는지, 말풍선이 자기 이름·점을 가리는지
    js = """()=>{const bad=[],cov=[],R=e=>e.getBoundingClientRect();
      const tap=(x,y,id,t)=>{qcHide();const go=()=>document.elementFromPoint(x,y).dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));
        go();if(qcSel.split('|')[0]!==id||qcPop.hidden||!qcPop.querySelector('p'))return bad.push([t,id,qcSel]);
        const p=R(qcPop),ln=[...qcW.querySelectorAll('.qln')].find(l=>l.querySelector('.qnv').dataset.q===id),d=R(ln.querySelector('.qd[data-d="'+qcSel.split('|')[1]+'"]')),r=R(qcRing),
          hit=q=>p.left<q.right&&p.right>q.left&&p.top<q.bottom&&p.bottom>q.top,far=Math.abs((r.left+r.right-d.left-d.right)/2);
        if(hit(R(ln.querySelector('.qnv')))||hit(d)||far<10||far>26||Math.abs(r.top+r.bottom-d.top-d.bottom)>2||p.left<0||p.right>innerWidth||p.top<40||p.bottom>innerHeight)cov.push([t,id,Math.round(p.left),Math.round(p.top),far]);
        qcPop.style.pointerEvents='none';go();if(!qcPop.hidden)bad.push([t,id,'안 닫힘']);qcPop.style.pointerEvents=''};
      qcW.querySelectorAll('.qln').forEach(l=>{const n=l.querySelector('.qnv'),id=n.dataset.q;
        l.querySelectorAll('.qd').forEach(d=>{const r=R(d);[.1,.5,.9].forEach(u=>tap(r.left+r.width*u,r.top+r.height/2,id,'점'))});
        n.querySelectorAll('.qg').forEach(g=>{const r=R(g);[.05,.5,.95].forEach(u=>tap(r.left+r.width*u,r.top+r.height/2,id,'이름'))})});
      return [bad,cov]}"""
    for w, h in [(393, 760), (320, 568)]:
        a.pg.set_viewport_size({'width': w, 'height': h})
        qopen(a, '2026-06-05')
        bad, cov = a.ev(js)
        check(f'{w}px 12개: 점과 이름을 누르면 제 항목이 잡히고 한 번 더 누르면 닫힘', not bad, str(bad[:4]))
        check(f'{w}px 12개: 말풍선이 자기 이름·점을 안 가리고 화면 안에 있고, 동그라미는 점 옆', not cov, str(cov[:4]))
    a.pg.locator('.qnv').nth(2).click(position={'x': 5, 'y': 90})
    a.pg.click('#qcPop')
    check('이름으로 띄운 말풍선을 누르면 그 항목 고치기', a.ev("document.querySelector('#qcForm [name=n]').value") == '주말마다 동네 뒷산 오르기')
    check('누르기 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_quarter_repeat(b, url):
    print('[쿼터 캘린더: 반복 · 검은 점 · 며칠째]')
    a = App(b, url, {'items': [], 'qcal': []})
    qopen(a, '2026-06-05')

    def add(n, s, e='', m='', r=None):
        a.pg.click('#qcAdd')
        if r is not None:
            qrep(a, r)
        return qform(a, n, s, e, m)
    dots = "[...qcW.querySelectorAll('.qln')].map(l=>[...l.querySelectorAll('.qd')].map(d=>qcMd(d.dataset.d)+(d.classList.contains('on')?'':'빈')))"
    add('정기 점검', '2026-03-15', '', '첫 줄\n둘째 줄', 3)
    add('월말 정리', '2026-01-31', '2026-05-31', '', 1)
    add('기간', '2026-02-01', '2026-04-01')
    add('하루', '2026-07-07', '2026-07-07', '', 6)
    check('3달마다: 시작한 날부터 12월까지 꽉 찬 점, 기간은 빈 점과 꽉 찬 점', a.ev(dots)[2] == ['3/15', '6/15', '9/15', '12/15'] and a.ev(dots)[1] == ['2/1빈', '4/1'], str(a.ev(dots)))
    check('매달 31일은 없는 달이면 그달 마지막 날, 마감까지만', a.ev(dots)[0] == ['1/31', '2/28', '3/31', '4/30', '5/31'], str(a.ev(dots)[0]))
    q = a.saved()['qcal']
    check('반복은 저장 칸 r로, 반복 안 하는 항목에는 칸이 없음', [x.get('r') for x in q] == [1, None, 3, None] and 'r' not in q[1] and a.ev(dots)[3] == ['7/7'], str(q))
    check('여러 줄 메모가 그대로 저장됨', q[2]['m'] == '첫 줄\n둘째 줄')
    a.pg.locator('.qln').nth(2).locator('.qh').nth(1).click()
    check('반복 점을 누르면 그 날짜와 몇 달마다인지', a.ev("$('qcPop').querySelector('span').textContent") == '6/15 · 3달마다')
    a.pg.click('#qcPop b')
    on = [a.ev("$('qcRp').querySelector('b').textContent")]
    qrep(a, 0)
    a.pg.click('#qcForm [type=submit]')
    a.pg.wait_for_timeout(80)
    check('고치는 창에 고른 반복이 보이고 "안 함"으로 바꾸면 하루짜리', on == ['3달마다'] and a.ev(dots)[2] == ['3/15'] and 'r' not in a.saved()['qcal'][2], str(on))
    n = a.ev("[...qcW.querySelectorAll('.qpp')].slice(1).map(p=>[...p.querySelectorAll('.ql time')].map(t=>t.textContent))")
    check('분기 화면과 마감 목록에 반복하는 날이 다 나옴', n == [['1/31', '2/28', '3/15', '3/31'], ['4/1', '4/30', '5/31'], ['7/7'], []], str(n))
    a.ev("qcal=[...Array(12)].map((_,i)=>({id:'c'+i,n:'색'+i,s:'2026-03-0'+(1+i%9),e:'2026-08-20',m:'',c:i%10}));save();qcRender()")
    a.ev("qcal[3].r=3;qcal[4].e='';save();qcRender()")
    a.pg.locator('.qln').first.locator('.qh').first.click()
    c = a.ev('''()=>{const g=e=>getComputedStyle(e),bad=[],n={};const put=(k,v)=>{n[k]=(n[k]||0)+1;if(v!=='rgb(0, 0, 0)')bad.push([k,v])};
      qcW.querySelectorAll('.qd').forEach(e=>{put('점',g(e).borderTopColor);if(e.classList.contains('on'))put('꽉 찬 점',g(e).backgroundColor);else if(g(e).backgroundColor!=='rgb(255, 255, 255)')bad.push(['빈 점',g(e).backgroundColor])});
      qcW.querySelectorAll('.qb:not(.rp)').forEach(e=>put('선',g(e).backgroundColor));qcW.querySelectorAll('.qnv,.qr button,.ql span').forEach(e=>put('이름',g(e).color));
      qcW.querySelectorAll('.ql i').forEach(e=>put('목록 점',g(e).backgroundColor));put('누른 표시',qcRing.hidden?'':g(qcRing).borderTopColor);return [bad,Object.keys(n).length]}''')
    check('색 번호가 달라도 점·선·이름·마감 목록·누른 표시가 모두 검정, 빈 점은 속이 흰색', c == [[], 6], str(c))
    a.ev('qcHide()')
    when = a.ev("[['11-26','12-02'],['11-29','12-01'],['11-20','11-27'],['11-30','12-04']].map(([s,e])=>qcWhen({s:'2026-'+s,e:'2026-'+e}))")
    check('하고 있는 것은 며칠째, 시작 전이거나 끝난 것은 시작 – 마감', when == ['11/26 시작 · 4일째', '11/29 시작 · 1일째', '11/20 – 11/27', '11/30 – 12/4'], str(when))
    a.close()
    # 점이 자리에 따라 눌리지 않는지: 화면을 찍어 그려진 점의 가로·세로를 잼(화소 2배·3배, 폭 두 가지)
    seen = []
    for w, k in [(390, 3), (430, 3), (390, 2)]:
        a = App(b, url, {'items': [], 'qcal': [{**qitem(i, f'항목 {i}', f'2026-{i:02d}-{i * 2 + 3:02d}', '' if i % 4 == 1 else f'2026-{min(i + 3, 12):02d}-{i + 9:02d}'), **({'r': 2} if i % 4 == 2 else {})} for i in range(1, 11)]},
                ctx=b.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=k, locale='ko-KR', timezone_id='Asia/Seoul'))
        qopen(a)
        a.pg.add_style_tag(content='.qb,.qtd,.qnv,.qrs u,.qr button,.qr time{visibility:hidden!important}')
        for pg in (0, 3):
            a.ev(f"(()=>{{const g=qcW.querySelector('.qpg');g.scrollLeft={pg}*g.clientWidth}})()")
            a.pg.wait_for_timeout(150)
            shot = base64.b64encode(a.pg.screenshot()).decode()
            seen += a.ev(f"""async()=>{{const k={k},im=new Image();im.src='data:image/png;base64,{shot}';await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
              return [...qcW.querySelectorAll('.qd,.ql i')].map(e=>e.getBoundingClientRect()).filter(r=>r.left>0&&r.right<innerWidth&&r.bottom<innerHeight).map(r=>{{const X=Math.round((r.left-2)*k),Y=Math.round((r.top-2)*k),W=Math.round((r.width+4)*k),d=x.getImageData(X,Y,W,W).data,C=Array(W).fill(0),R=Array(W).fill(0);
                for(let j=0;j<W;j++)for(let i=0;i<W;i++){{const v=1-d[(j*W+i)*4]/255;C[i]=Math.max(C[i],v);R[j]=Math.max(R[j],v)}}const s=q=>q.reduce((m,v)=>m+v,0);return [+s(C).toFixed(1),+s(R).toFixed(1)]}})}}""")
        a.close()
    check('쿼터 화면의 점은 어느 자리에서나 가로·세로가 같은 원', len(seen) > 40 and all(p > 8 and abs(p - q) < 0.5 for p, q in seen), str([v for v in seen if abs(v[0] - v[1]) >= 0.5][:6]))
    # 백업·이상한 값
    mine = [{**qitem(1, '점검', '2026-02-28'), 'r': 6}, qitem(2, '그냥', '2026-03-01')]
    a = App(b, url, {'items': [], 'qcal': mine + [{**qitem(3 + i), 'r': v} for i, v in enumerate([0, -1, 12, 1.5, '3', None, True])]})
    s = a.ev('qcal')
    check('이상한 반복 값은 버리고 항목은 남김', s[0].get('r') == 6 and len(s) == 9 and not any('r' in x for x in s[1:]), str(s))
    a.ev(f"qcal={json.dumps(mine)};save()")
    a.ev('navigator.canShare=undefined')
    a.open_backup()
    with a.pg.expect_download() as d:
        a.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    d.value.save_as(path)
    a.load_file(path)
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(200)
    m = a.saved()['qcal']
    a.load_file(path)
    a.pg.click('#bkReplace')
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(200)
    check('반복이 백업에 들어가고, 합치거나 바꿔도 그대로', m == mine and a.saved()['qcal'] == mine, str(m))
    check('반복 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


# 선 순서 시험에 쓰는 12개. 적은 순서가 날짜순과 다르고, 앞뒤 해로 이어지는 것·반복·직접 고른 날·같은 날 시작이 섞임
ORD = [('a', '기타 배우기', '2027-03-15', '2027-07-31'), ('b', '캠핑', '2027-08-06', '2027-08-09'), ('c', '필터 갈기', '2027-02-10', '', 3), ('d', '건강검진', '2027-05-20', ''),
       ('e', '방 꾸미기', '2027-04-03', '2027-04-25'), ('f', '수영 배우기', '2026-10-05', '2027-03-31'), ('g', '머리 자르기', '2027-01-16', ''), ('g.2027-06-05', '머리 자르기', '2027-06-05', ''),
       ('h', '목도리 뜨기', '2027-09-20', '2028-01-15'), ('i', '텃밭 가꾸기', '2027-04-03', '2027-10-30'), ('j', '벼룩시장', '2027-10-16', ''), ('k', '가계부 정리', '2027-01-31', '', 1), ('l', '뒷산 오르기', '2027-06-14', '2027-07-04')]
ORD = [{'id': i, 'n': n, 's': s, 'e': e, 'm': '', 'c': k % 10, **({'r': r[0]} if r else {})} for k, (i, n, s, e, *r) in enumerate(ORD)]
ORD_BY = 'fgkcaiedlbhj'  # 시작 날짜순, 같은 날(e, i)이면 긴 것 먼저
ORD_NOW = "qcList(2027).map(x=>x.id).join('')"
ORD_SAY = "$('qcSay').hidden?'':[...$('qcSay').children].map(e=>e.textContent).join('|')"


def ord_open(b, url, qcal=ORD, w=393, h=793, **kw):
    a = App(b, url, None if kw.get('ctx') else {'items': [], 'qcal': qcal}, **{'ctx': b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True), **kw})
    a.T = touch(a)
    ord_go(a)
    return a


def ord_go(a):
    a.ev("(view='month',render(),qcGo(2027))")
    a.pg.wait_for_timeout(350)


def ord_at(a, i, q='.qnv .qg'):
    """항목 i의 이름 첫 글자(또는 q) 가운데와 칸 폭"""
    return a.pg.evaluate("([i,q])=>{const l=[...qcW.querySelectorAll('.qln')].find(l=>l.querySelector('.qnv').dataset.q===i),r=l.querySelector(q).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,l.clientWidth]}", [i, q])


def ord_held(a):
    """꾹 누른 것이 잡힐 때까지(느린 컴퓨터에서도 되게 시간 말고 잡힌 것을 봄)"""
    for _ in range(100):
        if a.ev('!!qcO'):
            return
        a.pg.wait_for_timeout(20)


def ord_drag(a, i, n, q='.qnv .qg', end='touchEnd', wait=300):
    """항목 i를 꾹 눌러 n칸 옆으로. 놓기 직전 모습을 돌려줌: [끄는 중인지, 다른 선이 비킨 칸, 놓일 자리 칸]"""
    x, y, w = ord_at(a, i, q)
    a.T('touchStart', x, y)
    ord_held(a)
    for k in range(1, 6):
        a.T('touchMove', x + n * w * k / 5, y + k % 2)
        a.pg.wait_for_timeout(16)
    r = a.ev("qcO&&[!!qcW.querySelector('.qdr .lift'),[...qcW.querySelectorAll('.qln:not(.lift)')].filter(l=>l.style.transform).length,qcO.to-qcO.i]")
    if end:
        a.T(end)
        a.pg.wait_for_timeout(wait)
    return r


def ord_front(a):
    """탭이 둘일 때 이 탭을 앞으로: 뒤에 있는 탭은 크롬이 화면을 안 그려서 누르기·끌기가 안 끝남"""
    a.pg.bring_to_front()
    a.pg.wait_for_timeout(50)


def ord_mv(s, i, n):
    k = s.index(i)
    s = s[:k] + s[k + 1:]
    k = max(0, min(len(s), k + n))
    return s[:k] + i + s[k:]


def t_quarter_order(b, url):
    print('[쿼터 캘린더: 선 순서, 꾹 눌러 옮기기]')
    a = ord_open(b, url, first=True)
    raw = a.saved()
    check('전 버전에서 쓰던 기기는 처음 켤 때 시작 날짜순(같은 날이면 긴 것 먼저)으로 서고 저장됨. 내용은 그대로',
          a.ev(ORD_NOW) == ORD_BY and [x['id'] for x in raw['qcal'] if '.' not in x['id']] == list(ORD_BY) and sorted(raw['qcal'], key=lambda x: x['id']) == sorted(ORD, key=lambda x: x['id']), a.ev(ORD_NOW))
    r = ord_drag(a, 'a', 3)
    want = ord_mv(ORD_BY, 'a', 3)
    check('이름을 꾹 눌러 끌면 다른 선이 비키고, 놓으면 그 자리로', r == [True, 3, 3] and a.ev(ORD_NOW) == want and not a.ev("!!qcW.querySelector('.qto,.lift,.drop')"), f'{r} {a.ev(ORD_NOW)}')
    for i, n, q in (('i', -4, '.qb'), ('d', -30, '.qd'), ('d', 30, '.qnv .qg'), ('k', 1, '.qd')):
        ord_drag(a, i, n, q)
        want = ord_mv(want, i, n)
        check(f'{"선" if q == ".qb" else "점" if q == ".qd" else "이름"}을 잡고 {n}칸(끝을 넘으면 맨 끝까지)', a.ev(ORD_NOW) == want, f'{a.ev(ORD_NOW)} {want}')
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    ord_go(a)
    check('다시 켜도 옮긴 순서 그대로(처음 한 번 맞추기가 또 일어나지 않음)', a.ev(ORD_NOW) == want and a.ev("getPref('semsem.qo')") == '1')
    check('분기 쪽 줄도 같은 순서', a.ev("[...qcW.querySelectorAll('.qpp')[2].querySelectorAll('.qr > button:not(.qrh)')].map(e=>e.dataset.q).join('')") == ''.join(c for c in want if c in 'gkciaedl'), a.ev("[...qcW.querySelectorAll('.qpp')[2].querySelectorAll('.qr > button:not(.qrh)')].map(e=>e.dataset.q).join('')"))
    # 다른 동작과 안 부딪힘
    r = ord_drag(a, 'b', 3, end='touchCancel')
    x, y, w = ord_at(a, 'b')
    a.T('touchStart', x, y)
    ord_held(a)
    a.T('touchEnd')
    a.pg.wait_for_timeout(450)
    hold = a.ev('[qcPop.hidden,!!qcO]')
    a.T('touchStart', x, y)
    a.pg.wait_for_timeout(50)
    a.T('touchEnd')
    a.pg.wait_for_timeout(200)
    tap = a.ev("[qcPop.hidden,qcPop.querySelector('b')?.textContent]")
    check('끌다 끊기거나 꾹 눌렀다 그냥 떼면 그대로, 짧게 누르면 말풍선', r[0] and hold == [True, False] and tap == [False, '캠핑'] and a.ev(ORD_NOW) == want, f'{hold} {tap}')
    a.ev('qcHide()')
    got = []
    for ms in (0, 60, 150):  # 누르고 조금 있다 밀어도 0.3초 전이면 쪽 넘기기
        a.T('touchStart', 330, 400)
        a.pg.wait_for_timeout(ms)
        for k in range(1, 10):
            a.T('touchMove', 330 - k * 28, 400)
            a.pg.wait_for_timeout(12)
        mid = a.ev('!!qcO')
        a.T('touchEnd')
        a.pg.wait_for_timeout(600)
        got.append([mid, a.ev('qcPg')])
        a.ev("(()=>{const p=qcW.querySelector('.qpg');p.scrollLeft=0})()")
        a.pg.wait_for_timeout(250)
    check('그냥 옆으로 밀면 쪽이 넘어가고 선은 안 잡힘', got == [[False, 1]] * 3 and a.ev(ORD_NOW) == want, str(got))
    c = a.ctx.new_cdp_session(a.pg)
    x, y, w = ord_at(a, 'b')
    F = lambda kind, *P: (c.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': p, 'y': q, 'id': i} for i, (p, q) in enumerate(P)]}), a.pg.wait_for_timeout(30))
    F('touchStart', (x, y))
    ord_held(a)
    F('touchMove', (x - 3 * w, y))
    r = a.ev('qcO?.to-qcO?.i')
    F('touchStart', (x - 3 * w, y), (260, 420))
    F('touchEnd')
    a.pg.wait_for_timeout(300)
    check('끄는 중에 손가락이 하나 더 닿으면 그만둠', r == -3 and a.ev(ORD_NOW) == want and not a.ev('!!qcO') and a.ev('qcPg') == 0)
    r = ord_drag(a, 'b', 2, end=None)
    a.ev('qcW.close()')
    a.T('touchEnd')
    a.pg.wait_for_timeout(300)
    ord_go(a)
    check('끄는 중에 창이 닫히면 안 옮기고, 다시 열면 멀쩡함', r[0] and a.ev(ORD_NOW) == want and ord_drag(a, 'b', -1)[0] and a.ev(ORD_NOW) == ord_mv(want, 'b', -1))
    ord_drag(a, 'b', 1, wait=0)
    a.ev('qcW.close()')
    a.pg.wait_for_timeout(250)
    ord_go(a)
    check('놓자마자 창을 닫아도 옮긴 것이 저장됨', a.ev(ORD_NOW) == want and a.saved()['qcal'] == a.ev('qcal'), a.ev(ORD_NOW))
    # 칸이 좁아도 누른 것이 잡힘
    bad = []
    for w, h in ((320, 568), (375, 667), (430, 932)):
        a.pg.set_viewport_size({'width': w, 'height': h})
        a.pg.wait_for_timeout(80)
        bad += a.ev("""(()=>{const B=[];qcW.querySelectorAll('.qln').forEach(l=>{const t=(r,k)=>{const g=qcGrab(r.left+r.width/2,k??r.top+r.height/2);if(g!==l)B.push([innerWidth,l.textContent])};
          l.querySelectorAll('.qnv .qg,.qd').forEach(e=>t(e.getBoundingClientRect()));const q=l.querySelector('.qb')?.getBoundingClientRect();if(q)for(let y=q.top+2;y<q.bottom;y+=9)t(q,y)});return B})()""")
    check('320·375·430px 12개: 이름 글자·점·선 어디를 눌러도 제 선이 잡힘', not bad, str(bad[:4]))
    check('옮기기 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    # 표시를 못 남기는 기기: 켤 때마다 옮긴 순서를 덮지 않게 아예 안 맞춤
    a = App(b, url, {'items': [], 'qcal': ORD}, first=True, before="(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='semsem.qo')throw new DOMException('x','QuotaExceededError');return s.call(this,k,v)}})();")
    check('맞췄다는 표시를 못 남기면 순서를 안 건드림', a.ev('qcal.map(x=>x.id)') == [x['id'] for x in ORD] and not a.errs)
    a.close()


def t_quarter_order_new(b, url):
    print('[쿼터 캘린더: 선 순서, 새로 적은 것의 자리와 여러 해]')
    six = [x for x in ORD if x['id'] in 'acefh']
    a = ord_open(b, url, [six[i] for i in (3, 1, 0, 2, 4)])  # f c a e h = 날짜순
    a.pg.click('#qcAdd')
    qform(a, '사진전', '2027-03-20')
    ids = lambda: a.ev("qcList(2027).map(x=>x.id.length>1?x.n[0]:x.id).join('')")
    r = [ids()]
    ord_drag(a, 'h', -9)  # 9월 것을 맨 왼쪽으로
    a.pg.click('#qcAdd')
    qform(a, '장 담그기', '2027-02-20')
    r.append(ids())
    a.pg.click('#qcAdd')
    qform(a, '연말', '2027-12-30')
    r.append(ids())
    check('새로 적은 것은 시작 날짜에 맞는 자리로. 옮겨 둔 것은 그대로', r == ['fca사eh', 'hfc장a사e', 'hfc장a사e연'], str(r))

    def edit(i, **v):
        a.ev(f"qcEdit(qcal.find(x=>x.id==='{i}'))")
        a.pg.evaluate("v=>{const F=qcD.querySelector('form').elements;Object.entries(v).forEach(([k,x])=>F[k].value=x);qcD.querySelector('form').requestSubmit()}", v)
        a.pg.wait_for_timeout(60)
        return ids()
    r = [edit('h', n='목도리', m='메모', e='2027-12-01'), edit('a', s='2027-06-01'), edit('h', s='2027-09-21')]
    check('이름·메모·마감만 고치면 자리 그대로, 시작 날을 고치면 그 날짜 자리로', r == ['hfc장a사e연', 'hfc장사ea연', 'fc장사eah연'], str(r))
    check('새로 적기 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    # 여러 해: 2026–2028에 걸친 것과 그 해만의 것
    Y = [qitem(1, 'ㄱ', '2026-02-01', '2028-03-01'), qitem(2, 'ㄴ', '2026-05-01', '2026-06-01'), qitem(3, 'ㄷ', '2026-11-01', '2027-02-01'), qitem(4, 'ㄹ', '2027-04-01', ''), qitem(5, 'ㅁ', '2028-02-01', '')]
    a = ord_open(b, url, Y)
    see = lambda: a.ev("[2026,2027,2028].map(y=>qcList(y).map(x=>x.n).join(''))")
    r = [see()]
    ord_drag(a, 'q1', 2)
    r.append(see())
    ord_drag(a, 'q4', -2)
    r.append(see())
    a.pg.click('[data-qo=date]')
    a.pg.wait_for_timeout(80)
    r.append(see())
    a.pg.click('[data-qo=undo]')
    a.pg.wait_for_timeout(80)
    r.append(see())
    check('여러 해에 걸친 선: 한 해에서 옮기면 걸친 해에서도 같은 순서, 안 보이는 것끼리는 그대로',
          r[0] == ['ㄱㄴㄷ', 'ㄱㄷㄹ', 'ㄱㅁ'] and r[1] == ['ㄴㄷㄱ', 'ㄷㄹㄱ', 'ㄱㅁ'] and r[2] == ['ㄴㄷㄱ', 'ㄹㄷㄱ', 'ㄱㅁ'] and r[3][1] == 'ㄱㄷㄹ' and r[4] == r[2], str(r))
    check('여러 해 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_quarter_order_undo(b, url):
    print('[쿼터 캘린더: 선 순서, 되돌리기와 날짜순]')
    srt = [next(x for x in ORD if x['id'] == i) for i in ORD_BY] + [x for x in ORD if '.' in x['id']]
    a = ord_open(b, url, srt)
    say = lambda: a.ev(ORD_SAY)

    def press(k):
        a.pg.locator(f'[data-qo={k}]').tap()
        a.pg.wait_for_timeout(120)
    ord_drag(a, 'a', 3)
    r = [say()]
    # 4초 안에 다른 것을 고치고, 하나는 지우고, 하나는 더함
    a.ev("(()=>{qcal.find(x=>x.id==='b').m='그사이';qcal.find(x=>x.id==='a').n='기타';qcal=qcal.filter(x=>x.id!=='l');qcal.push({id:'z',n:'새것',s:'2027-05-01',e:'',m:'',c:1});qcPlace(qcal.at(-1));items.push({id:'t9',type:'td',date:T,start:0,end:0,title:'할 일',cat:'c1',done:true,parent:null});save()})()")
    press('undo')
    s = a.saved()
    q = {x['id']: x for x in s['qcal']}
    check('되돌리기는 옮긴 것의 자리만. 그사이 고치고 지우고 더한 것은 그대로', r == ['옮김|되돌리기|날짜순'] and a.ev(ORD_NOW).replace('z', '') == ORD_BY.replace('l', '') and q['b']['m'] == '그사이' and q['a']['n'] == '기타' and 'z' in q and 'l' not in q and s['items'][0]['done'] and say() == '', a.ev(ORD_NOW))
    a.ev("(qcal=qcal.filter(x=>x.id!=='z'),save(),qcRender())")
    base = ORD_BY.replace('l', '')
    ord_drag(a, 'b', -5)
    ord_drag(a, 'f', 4)
    mixed = ord_mv(ord_mv(base, 'b', -5), 'f', 4)
    press('date')
    r = [a.ev(ORD_NOW) == base, say()]
    press('undo')
    r += [a.ev(ORD_NOW) == mixed, say()]
    check('날짜순은 그 해 전체를 날짜순으로, 되돌리면 눌러 둔 그 순서로', r == [True, '날짜순|되돌리기', True, ''], str(r))
    ord_drag(a, 'f', -4)
    press('undo')
    r = [a.ev(ORD_NOW) == mixed]
    ord_drag(a, 'f', -4)
    ord_drag(a, 'b', 5)
    check('두 번 옮기면 마지막 것만 되돌림, 손으로 날짜순이 되면 "날짜순"은 안 나옴', r == [True] and a.ev(ORD_NOW) == base and say() == '옮김|되돌리기', f'{a.ev(ORD_NOW)} {say()}')
    a.pg.wait_for_timeout(3000)
    r = [say()]
    a.pg.wait_for_timeout(1300)
    check('4초 뒤 사라짐', r == ['옮김|되돌리기'] and say() == '')
    ord_drag(a, 'b', -2)
    a.pg.click('#qcYb')
    a.pg.click('#qcMenu [data-v="2026"]')
    check('다른 해로 가면 알림도 닫힘', say() == '')
    check('되돌리기 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    # 영수증: 그림은 화면 순서, 목록은 날짜 순서
    a = ord_open(b, url, srt)
    ord_drag(a, 'j', -8)
    r = a.ev("[yhLay(qcList(),375,0).rows.map(r=>r.o.id).join(''),(rcYear=true,rcLines().filter(x=>x.k==='ev').map(x=>x.l[0]).join('')),(rcYear=false,qcal.length)]")
    got = a.ev("(()=>{const f=yhLay,o=[];const P=CanvasRenderingContext2D.prototype,F=P.fillText;P.fillText=function(t,...v){const x=qcal.find(q=>q.n===t);if(x)o.push(x.id);return F.call(this,t,...v)};yearH(375,2,0);P.fillText=F;return o.join('')})()")
    check('한 해 영수증: 그림은 화면의 선 순서, 목록은 날짜 순서', got == ord_mv(ORD_BY, 'j', -8) and r[1] == '수머가필기텃방건뒷캠목벼', f'{got} {r}')
    a.close()


def t_quarter_order_tabs(b, url):
    print('[쿼터 캘린더: 선 순서, 두 탭과 백업]')
    srt = [next(x for x in ORD if x['id'] == i) for i in ORD_BY] + [x for x in ORD if '.' in x['id']]
    mv = "((i,n)=>{const L=qcList(2027),k=L.findIndex(x=>x.id===i),t=Math.max(0,Math.min(L.length-1,k+n));qcMove(L[k],L[t],t>k)})"
    edit = "(qcal.find(x=>x.id==='c').m='고침',qcal=qcal.filter(x=>x.id!=='l'),qcal.push({id:'z',n:'새것',s:'2027-05-01',e:'',m:'',c:1}),qcPlace(qcal.at(-1)))"
    bad = []
    for lag in (0, 1700):  # 바로 뒤이어 / 1.5초가 지난 뒤(여러 탭 합치기의 기준이 달라짐)
        for one in (0, 1):  # 순서를 옮기는 탭이 먼저 저장 / 나중 저장
            x, y = tabs(b, url, {'items': [], 'qcal': srt})
            y.ev("qcGo(2027)" if one else '0')  # 창이 열려 있으면 다른 탭 것을 바로 안 받고 저장할 때 합침
            y.pg.wait_for_timeout(lag + 50)
            (x if one else y).ev(f"({edit},save())" if one else f"({mv}('a',4),save())")
            (y if one else x).ev(f"({mv}('a',4),save())" if one else f"({edit},save())")
            x.pg.wait_for_timeout(900)
            y.ev('qcW.close()')
            y.pg.wait_for_timeout(900)
            s = x.saved()['qcal']
            o = ''.join(q['id'] for q in s if '.' not in q['id'])
            if o.replace('z', '') != ord_mv(ORD_BY, 'a', 4).replace('l', '') or 'z' not in o or next(q for q in s if q['id'] == 'c')['m'] != '고침' or x.ev(ORD_NOW) != o or y.ev(ORD_NOW) != o or x.errs + y.errs:
                bad.append([lag, one, o, x.ev(ORD_NOW), y.ev(ORD_NOW)])
            x.close()
    check('한 탭은 옮기고 한 탭은 고치고 지우고 더함(누가 먼저든): 순서와 내용이 둘 다 남고 두 탭이 같아짐', not bad, str(bad))
    bad = []
    for lag in (0, 1700):
        for one in (0, 1):
            x, y = tabs(b, url, {'items': [], 'qcal': srt})
            p, q = (x, y) if one else (y, x)
            q.ev('qcGo(2027)')
            q.pg.wait_for_timeout(lag + 50)
            p.ev(f"({mv}('a',4),qcal.find(x=>x.id==='c').m='먼저',save())")
            q.ev(f"({mv}('j',-9),qcal.find(x=>x.id==='d').m='나중',save())")
            q.pg.wait_for_timeout(900)
            q.ev('qcW.close()')
            q.pg.wait_for_timeout(900)
            s = x.saved()['qcal']
            o, m = ''.join(k['id'] for k in s if '.' not in k['id']), {k['id']: k['m'] for k in s}
            if o != ord_mv(ord_mv(ORD_BY, 'j', -9), 'a', 4) or [m['c'], m['d']] != ['먼저', '나중'] or x.ev(ORD_NOW) != o or y.ev(ORD_NOW) != o:
                bad.append([lag, one, o, x.ev(ORD_NOW), y.ev(ORD_NOW), m['c'], m['d']])
            x.close()
    check('두 탭이 서로 다른 선을 옮김: 둘 다 옮겨지고 두 탭이 같아짐, 고친 내용도 둘 다 남음', not bad, str(bad))
    # 옮긴 직후 다른 탭이 저장하고, 그다음 되돌림
    a = ord_open(b, url, srt)
    y = App(b, url, ctx=a.ctx)
    ord_front(a)
    ord_drag(a, 'a', 4)
    a.ev('clearTimeout(qcSayT)')  # 느린 컴퓨터에서 4초가 먼저 지나지 않게
    y.pg.wait_for_timeout(500)
    y.ev("(qcal.find(x=>x.id==='c').m='다른 탭',save())")
    a.pg.wait_for_timeout(500)
    a.pg.locator('[data-qo=undo]').tap()
    a.pg.wait_for_timeout(200)
    a.ev('qcW.close()')
    a.pg.wait_for_timeout(1200)
    s = a.saved()['qcal']
    o = ''.join(k['id'] for k in s if '.' not in k['id'])
    check('옮긴 직후 다른 탭이 고쳤어도 되돌리기가 되고 그 내용도 남음', o == ORD_BY == a.ev(ORD_NOW) == y.ev(ORD_NOW) and next(k for k in s if k['id'] == 'c')['m'] == '다른 탭', f'{o} {a.ev(ORD_NOW)} {y.ev(ORD_NOW)}')
    # 순서를 견주지 않던 옛 버전 탭: 저장소 차례를 따르고 새것은 맨 뒤에 붙임
    a.ev(f"({mv}('a',4),save())")
    want = ord_mv(ORD_BY, 'a', 4)
    y.ev(f"(()=>{{const o=JSON.parse(localStorage.getItem('{KEY}'));o.qcal.push({{id:'z',n:'옛 탭',s:'2027-01-02',e:'',m:'',c:1}});o.qcal.find(x=>x.id==='b').m='옛 탭에서';localStorage.setItem('{KEY}',JSON.stringify(o))}})()")
    a.pg.wait_for_timeout(1000)
    a.ev("(qcal.find(x=>x.id==='d').m='새 탭에서',save())")
    s = a.saved()['qcal']
    m = {k['id']: k['m'] for k in s}
    check('옛 버전 탭과 번갈아 저장해도 옮긴 순서와 내용이 그대로, 옛 탭에서 적은 것은 맨 오른쪽', a.ev(ORD_NOW) == want + 'z' and [m['b'], m['d']] == ['옛 탭에서', '새 탭에서'], a.ev(ORD_NOW))
    # 백업
    a.ev("(qcal=qcal.filter(x=>x.id!=='z'),save(),navigator.canShare=undefined)")
    a.open_backup()
    with a.pg.expect_download() as d:
        a.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    d.value.save_as(path)
    new = json.load(open(path, encoding='utf-8'))
    old = {k: v for k, v in new.items() if k != 'qo'} | {'qcal': ORD}  # 옛 버전 백업: 적은 순서, 표시 없음
    late = {k: v for k, v in new.items() if k != 'qo'} | {'exported': '2027-01-02T00:00:00.000Z'}  # 선을 옮길 수 있게 된 뒤, 열려 있던 옛 탭에서 저장한 것
    old_no = {k: v for k, v in new.items() if k not in ('qo', 'qcal')}

    def put(o, btn, have):
        a.ev(f"(qcal=qcTint(cleanAll({{qcal:{json.dumps(have)}}}).qcal),save())")
        a.load_file(tmpjson(o))
        a.pg.click(btn)
        if btn == '#bkReplace':
            a.pg.click(btn)
        a.pg.wait_for_timeout(120)
        got = a.saved()['qcal']
        return ''.join(k['id'] for k in got if '.' not in k['id']), len(got)
    here = [x for x in srt if x['id'] in 'hfai']
    here = [next(x for x in here if x['id'] == i) for i in 'hfai']  # h를 맨 왼쪽으로 옮겨 둔 기기
    r = [put(new, '#bkReplace', here), put(new, '#bkMerge', here), put(new, '#bkMerge', []), put(old, '#bkReplace', here), put(old, '#bkMerge', here), put(old, '#bkMerge', []), put(old_no, '#bkReplace', here), put(new, '#bkMerge', srt), put(late, '#bkReplace', here), put(late, '#bkMerge', [])]
    check('새 백업으로 바꾸거나 빈 기기에 합치면 옮긴 순서까지 그대로', new['qo'] == 1 and r[0] == r[2] == (want, 13), str([r[0], r[2]]))
    check('기록이 있는 기기에 합치면 여기 순서는 그대로, 새것은 날짜 자리에', r[1] == r[4] == ('hfgkcaiedlbj', 13) and r[7] == (ORD_BY, 13), str([r[1], r[4], r[7]]))
    check('옛 버전 백업으로 바꾸거나 빈 기기에 합치면 날짜순, 쿼터 캘린더가 없는 백업이면 지금 것 그대로', r[3] == r[5] == (ORD_BY, 13) and r[6] == ('hfai', 4), str([r[3], r[5], r[6]]))
    check('표시가 없어도 선을 옮길 수 있게 된 뒤에 저장한 백업이면 옮긴 순서 그대로', r[8] == r[9] == (want, 13), str(r[8:]))
    check('두 탭·백업 시험 중 오류 없음', not a.errs + y.errs, '; '.join(a.errs + y.errs))
    # 무작위: 차례를 합쳐도 내용은 전에 합치던 법과 똑같고, 같은 것이 두 번 나오지 않음. 새것 넣기는 다른 것끼리의 차례를 안 바꿈
    n = a.ev("""(()=>{let z=7;const R=n=>(z=(z*1103515245+12345)%2147483648)%n,one=i=>({id:'r'+i,n:'이름'+i,s:`20${26+R(3)}-0${1+R(9)}-1${R(9)}`,e:R(2)?`20${28+R(2)}-0${1+R(9)}-11`:'',m:'',c:R(10),...(R(4)?{}:{r:1+R(6)})}),
      turn=L=>{let A=L.map(x=>({...x}));for(let k=R(4);k--;){const w=R(4);if(w===0&&A.length)A.splice(R(A.length),1);else if(w===1)A.splice(R(A.length+1),0,one(100+R(900)));else if(w===2&&A.length)A[R(A.length)].m='m'+R(9);else if(A.length)A.splice(R(A.length),0,A.splice(R(A.length),1)[0])}
        const s=new Set();return A.filter(x=>!s.has(x.id)&&s.add(x.id))},key=L=>JSON.stringify([...L].sort((a,b)=>a.id<b.id?-1:1));let bad=0;
      for(let t=0;t<600;t++){const b=turn([...Array(R(9))].map((_,i)=>one(i))),m=turn(b),q=turn(b),me=!!R(2),A=mixQ(b,m,q,me),B=mixList('id')(b,m,q,me);if(key(A)!==key(B)||new Set(A.map(x=>x.id)).size!==A.length)bad++;if(JSON.stringify(mixQ(b,A,A,me))!==JSON.stringify(A)||key(mixQ(b,me?q:m,A,false))!==key(A))bad++;
        qcal=turn(b);const x=one(5000);qcal.push(x);const w=qcal.filter(k=>k!==x).map(k=>k.id).join(),c=qcal.length;qcPlace(x);if(qcal.filter(k=>k!==x).map(k=>k.id).join()!==w||qcal.length!==c||!qcal.includes(x))bad++}
      return bad})()""")
    check('무작위 600번: 순서를 합쳐도 내용은 그대로, 새것을 끼워도 나머지 차례 그대로', n == 0, str(n))
    a.close()


def t_quarter_order_merge(b, url):
    print('[쿼터 캘린더: 선 순서, 두 탭이 저마다 바꾼 것이 다 남음]')
    A = [qitem(i, n, d, '') for i, (n, d) in enumerate(zip('ABCD', ('2027-01-05', '2027-02-05', '2027-03-05', '2027-04-05')), 1)]
    see = lambda t: ''.join(k['n'] for k in t.saved()['qcal'])
    mv = lambda t, n, to: t.ev(f"(()=>{{const x=qcal.find(k=>k.n==='{n}'),L=qcal.filter(k=>k!==x),y=L[{to}];y?qcMove(x,y):qcMove(x,L.at(-1),true);save()}})()")
    # 되돌리기는 이 탭이 옮긴 하나만: 그사이 다른 탭이 옮기고, 고치고, 더한 것은 그대로
    bad = []
    for lag in (30, 1700):  # 바로 / 1.5초가 지난 뒤(여러 탭 합치기의 기준이 달라짐)
        for act, want in ((lambda y: mv(y, 'D', 2), 'ABDC'), (lambda y: (mv(y, 'D', 0), mv(y, 'C', 0)), 'CDAB'), (lambda y: y.ev("(qcal.push({id:'z',n:'E',s:'2027-03-20',e:'',m:'',c:1}),qcPlace(qcal.at(-1)),qcal=qcal.filter(k=>k.n!=='A'),save())"), 'BCED')):
            x = ord_open(b, url, A)
            y = App(b, url, ctx=x.ctx)
            ord_front(x)
            ord_drag(x, 'q2', -1)
            x.ev('clearTimeout(qcSayT)')
            y.pg.wait_for_timeout(lag + 350)
            one = see(y)
            act(y)
            x.pg.wait_for_timeout(60)
            x.pg.locator('[data-qo=undo]').tap()
            x.pg.wait_for_timeout(250)
            got = [one, see(x), x.ev("qcList(2027).map(k=>k.n).join('')")]
            x.ev('qcW.close()')
            y.pg.wait_for_timeout(1300)
            got += [see(y), y.ev("qcal.map(k=>k.n).join('')"), x.ev("qcal.map(k=>k.n).join('')")]
            if got != ['BACD'] + [want] * 5 or x.errs + y.errs:
                bad.append([lag, want, got, x.errs + y.errs])
            x.close()
    check('되돌리기: 다른 탭이 그사이 옮기고 더하고 지운 것은 두고 내가 옮긴 하나만', not bad, str(bad))
    x = ord_open(b, url, [A[k] for k in (2, 0, 3, 1)])  # CADB
    y = App(b, url, ctx=x.ctx)
    ord_front(x)
    ord_drag(x, 'q1', 1)  # CDAB
    x.pg.locator('[data-qo=date]').tap()  # ABCD
    x.ev('clearTimeout(qcSayT)')
    y.pg.wait_for_timeout(600)
    r = [see(y)]
    mv(y, 'A', 3)  # BCDA
    x.pg.locator('[data-qo=undo]').tap()
    x.pg.wait_for_timeout(800)  # 두 탭의 순서가 합쳐지는 데 0.1~0.3초
    r.append(see(x))
    check('날짜순을 되돌려도 다른 탭이 그사이 옮긴 것은 그대로', r[0] == 'ABCD' and r[1] == 'CDBA' and not x.errs + y.errs, str(r))
    x.close()

    # 두 탭이 동시에: ms 안에 겹치거나, 창이 열려 있어 늦게 합쳐지는 경우. 누가 나중이든 같은 결과
    def both(fx, fy, base=A):
        out = []
        for late in 'xy':
            x, y = tabs(b, url, {'items': [], 'qcal': base})
            p, q = (y, x) if late == 'x' else (x, y)
            q.ev('qcGo(2027)')
            q.pg.wait_for_timeout(1700)
            (fy if p is y else fx)(p)
            q.pg.wait_for_timeout(60)
            (fy if q is y else fx)(q)
            q.pg.wait_for_timeout(300)
            q.ev('qcW.close()')
            q.pg.wait_for_timeout(1100)
            r = [see(x), x.ev("qcal.map(k=>k.n).join('')"), y.ev("qcal.map(k=>k.n).join('')")]
            out.append(r[0] if len(set(r)) == 1 and not x.errs + y.errs else r + x.errs + y.errs)
            x.close()
        return out
    new = lambda i, n, d: lambda t: t.ev(f"(qcal.push({{id:'{i}',n:'{n}',s:'{d}',e:'',m:'',c:1}}),qcPlace(qcal.at(-1)),save())")
    r = both(new('z1', '가', '2027-02-20'), new('z2', '나', '2027-02-10'))
    check('두 탭이 새것을 하나씩 적으면 둘 다 날짜 자리에', r == ['AB나가CD'] * 2, str(r))
    DA = [A[k] for k in (3, 0, 1, 2)]  # D를 맨 앞으로 옮겨 둔 것
    r = both(new('z1', '가', '2027-02-20'), new('z2', '나', '2027-02-10'), DA)
    check('손으로 옮겨 둔 순서는 두고 새것만 날짜 자리에', r == ['DAB나가C'] * 2, str(r))
    r = both(lambda t: mv(t, 'D', 0), new('z2', '나', '2027-02-10'))
    check('한 탭은 옮기고 한 탭은 새로 적음', r == ['DAB나C'] * 2, str(r))
    r = both(lambda t: (new('z1', '가', '2027-02-20')(t), mv(t, '가', 0)), new('z2', '나', '2027-02-10'))
    check('새로 적고 손으로 옮긴 것은 옮긴 자리 그대로', r == ['가AB나CD'] * 2, str(r))
    day = lambda n, d: lambda t: t.ev(f"(()=>{{const x=qcal.find(k=>k.n==='{n}');x.s='{d}';qcPlace(x);save()}})()")
    r = both(day('A', '2027-02-25'), day('D', '2027-02-15'))
    check('두 탭이 시작 날을 하나씩 고치면 둘 다 고친 날짜 자리에', r == ['BDAC'] * 2, str(r))
    r = both(lambda t: mv(t, 'C', 0), day('D', '2027-01-20'))
    check('한 탭은 옮기고 한 탭은 시작 날을 고침', r == ['CADB'] * 2, str(r))
    six = A + [qitem(5, 'E', '2027-05-05', ''), qitem(6, 'F', '2027-06-05', '')]
    r = both(lambda t: mv(t, 'A', 5), lambda t: mv(t, 'E', 0), six)
    check('두 탭이 다른 선을 하나씩 옮기면 둘 다 옮겨짐', r == ['EBCDFA'] * 2, str(r))


def t_quarter_days(b, url):
    print('[쿼터 캘린더: 직접 고른 날짜, 날마다 다른 메모, 해 고르기]')
    ctx = b.new_context(viewport={'width': 393, 'height': 793}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, {'items': [], 'qcal': [qitem(1, '필터 갈기', '2026-02-10', m='같은 메모')]}, ctx=ctx, before=KB_SIM)
    dots = lambda n: a.ev(f"(x=>x?qcDots(x):null)(qcList().find(x=>x.n==='{n}'))")
    memo = lambda n: a.ev(f"(x=>Object.fromEntries((qcMany(x)?qcDots(x):[]).filter(d=>qcMemo(x,d)).map(d=>[d,qcMemo(x,d)])))(qcal.find(x=>x.n==='{n}'))")
    qopen(a)

    def tap(d, n):
        a.pg.wait_for_timeout(80)
        a.ev('qcHide()')
        r = a.ev(f"(r=>[(r.left+r.right)/2,(r.top+r.bottom)/2])(qcW.querySelector('.qpp .qh[data-d=\"{d}\"][aria-label^=\"{n}\"]').getBoundingClientRect())")
        a.pg.touchscreen.tap(*r)
        a.pg.wait_for_timeout(80)

    def edit(n):
        a.ev(f"qcHide();qcEdit(qcal.find(x=>x.n==='{n}'))")
        a.pg.wait_for_timeout(350)

    def write(t):
        a.pg.locator('.qdm textarea').tap()
        a.pg.wait_for_timeout(80)
        a.ev('__kb.up(340,340)')
        a.pg.wait_for_timeout(80)
        a.pg.locator('.qdm textarea').fill(t)
        r = a.ev("(p=>[p.top,p.bottom,qcUp,p.top-qcRing.getBoundingClientRect().top,qcW.getBoundingClientRect().top])(qcPop.getBoundingClientRect())")
        a.pg.touchscreen.tap(196, 52)  # 밖을 누름
        a.pg.wait_for_timeout(100)
        a.ev('__kb.down()')
        a.pg.wait_for_timeout(350)
        return r
    # 직접 고르기
    a.pg.tap('#qcAdd')
    a.pg.wait_for_timeout(350)
    a.pg.locator('#qcForm [name=n]').fill('머리 자르기')
    a.ev('qcD.focus()')
    a.pg.wait_for_timeout(500)
    qrep(a, 'x')
    a.pg.wait_for_timeout(250)
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(60)
    none = a.ev("[$('qcRp').querySelector('b').textContent,qcPk]")
    qrep(a, 'x')
    a.pg.wait_for_timeout(250)
    for d in ('2026-11-20', '2026-11-05', '2026-11-28', '2026-11-28'):
        a.pg.tap(f'[data-dd="{d}"]')
    a.pg.tap('.dpa[data-n="1"]')
    a.pg.tap('[data-dd="2026-12-24"]')
    r = a.ev("""()=>{const x=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()},q=s=>x(dpD.querySelector(s)),b=dpD.getBoundingClientRect(),k=$('qcRp').getBoundingClientRect();
      return [dpD.open,dpD.querySelector('.dpe span').textContent,[...dpD.querySelectorAll('.dpg [aria-pressed]')].map(b=>b.dataset.dd),Math.abs(q('.dpe span').left-q('.dpw span').left)<1,Math.abs(q('.dpe button').right-q('.dpw span:last-child').right)<1,b.top>=8&&b.bottom<=k.top]}""")
    a.pg.tap('[data-ok]')
    a.pg.wait_for_timeout(80)
    f = a.ev("[dpD.open,$('qcRp').querySelector('b').textContent,...[...qcD.querySelectorAll('.qfd b')].map(e=>e.textContent),$('qcNoE').hidden]")
    a.pg.tap('#qcForm .qok')
    a.pg.wait_for_timeout(100)
    check('직접 고르기: 여러 날을 눌러 고르고 빼며 달을 넘겨도 남음, 하나도 안 고르면 안 함으로', none == ['안 함', None] and r == [True, '3개 고름', ['2026-12-24'], True, True, True]
          and f == [False, '날짜 3개', '11월 5일', '12월 24일', True] and dots('머리 자르기') == ['2026-11-05', '2026-11-20', '2026-12-24'], f'{none} {r} {f}')
    q = [x for x in a.saved()['qcal'] if x['n'] == '머리 자르기']
    check('저장은 전부터 있던 칸만 쓰는 보통 항목으로(옛 버전도 버리지 않음), 화면과 개수는 한 항목으로',
          [x['s'] for x in q] == ['2026-11-05', '2026-11-20', '2026-12-24'] and [x['id'][len(q[0]['id']):] for x in q] == ['', '.2026-11-20', '.2026-12-24'] and all(set(x) == set('idnsemc') - {'d', 'i'} | {'id'} for x in q)
          and a.ev('qcList().length') == 2 and a.ev("qcW.querySelectorAll('.qln').length") == 2, str(q))
    a.ev("qcPk=null;qcEdit(null)")
    a.pg.wait_for_timeout(350)
    a.ev("qcPk=[...Array(24)].map((_,i)=>'2026-03-'+p2(i+1));qcPick()")
    a.pg.wait_for_timeout(250)
    a.pg.tap('[data-dd="2026-03-30"]')
    r = a.ev("[qcPk.length,dpD.querySelector('.dpe span').textContent]")
    a.ev('dpD.close();qcD.close()')
    check('한 해에 24일까지', r == [24, '24개까지'], str(r))
    # 날마다 적는 메모
    edit('필터 갈기')
    qrep(a, 3)
    a.pg.tap('#qcForm .qok')
    a.pg.wait_for_timeout(100)
    tap('2026-11-10', '필터 갈기')
    p0 = a.ev("[$('qcPop').querySelector('p').textContent,qcPop.querySelector('textarea').value,qcPop.querySelector('textarea').placeholder,qcPop.getBoundingClientRect().top-qcRing.getBoundingClientRect().top]")
    r = write('안방 것만\n작은 필터')
    p1 = a.ev("[qcPop.hidden,qcUp,qcPop.querySelector('textarea').value]")
    check('반복 점의 말풍선에서 바로 적음: 항목 메모는 위에 그대로, 자판이 떠도 안 가려지고 점과 말풍선 사이가 그대로, 밖을 누르면 저장되고 말풍선은 남음',
          p0[:3] == ['같은 메모', '', '이날 메모'] and r[1] <= 793 - 340 and r[0] >= 100 and r[2] > 0 and abs(r[3] - p0[3]) < 1 and r[4] == 40 and p1 == [False, 0, '안방 것만 작은 필터'] and memo('필터 갈기') == {'2026-11-10': '안방 것만 작은 필터'}, f'{p0} {r} {p1}')
    tap('2026-05-10', '필터 갈기')
    write('거실 것만')
    L = a.ev("[...qcW.querySelectorAll('.qpp .ql small')].map(e=>e.textContent)")
    rows = a.ev("rcLines('year').filter(x=>x.k==='t'&&!x.c).map(x=>(x.dm||'')+'|'+x.l)")
    check('분기 목록에는 그날 메모(없으면 항목 메모), 목록 영수증에는 날짜와 함께 한 줄씩', L == ['같은 메모', '거실 것만', '같은 메모', '안방 것만 작은 필터'] and '5.10|거실 것만' in rows and '11.10|안방 것만 작은 필터' in rows and '|같은 메모' in rows, f'{L} {rows}')
    tap('2026-05-10', '필터 갈기')
    a.pg.tap('.qdm button')
    a.pg.wait_for_timeout(60)
    gone = memo('필터 갈기')
    write('다시 적음')
    check('×를 누르면 그날 메모만 없어짐', gone == {'2026-11-10': '안방 것만 작은 필터'} and memo('필터 갈기') == {'2026-05-10': '다시 적음', '2026-11-10': '안방 것만 작은 필터'}, str(gone))
    # 날짜·간격을 바꿀 때 메모
    say = lambda: a.ev("$('qcSay').hidden?'':$('qcSay').textContent")

    def change(s=None, r=None):
        a.ev("$('qcSay').hidden=true")
        edit('필터 갈기')
        if r is not None:
            qrep(a, r)
        if s:
            a.ev(f"qcD.querySelector('[name=s]').value='{s}';qcDays()")
        a.pg.tap('#qcForm .qok')
        a.pg.wait_for_timeout(100)
        return [memo('필터 갈기'), say()]
    r = change(s='2026-02-15')
    check('시작 날을 옮기면 메모도 같은 달의 새 점으로', r == [{'2026-05-15': '다시 적음', '2026-11-15': '안방 것만 작은 필터'}, ''], str(r))
    r = [change(r=6), len([x for x in a.saved()['qcal'] if x['m'] and '.m.' in x['id']]), change(r=3)]
    check('간격을 바꿔 점이 없어지면 메모는 가려 두고 알리고, 되돌리면 다시 보임', r == [[{}, '메모 2개 가려짐 · 날짜를 되돌리면 보임'], 2, [{'2026-05-15': '다시 적음', '2026-11-15': '안방 것만 작은 필터'}, '']], str(r))
    mine = sorted(a.saved()['qcal'], key=str)
    a.pg.reload()
    a.pg.wait_for_timeout(400)
    check('다시 열어도 그대로', sorted(json.loads(json.dumps(a.ev('qcal'))), key=str) == mine and memo('필터 갈기') == r[2][0])
    # 백업: 바꾸기·합치기·여러 번 합치기
    a.pg.set_viewport_size({'width': 393, 'height': 793})
    view = "[...qcTree()].map(([x,g])=>[x.n,(qcPicks(x)||[x.s]).join(),g.m.map(k=>k.s+k.m).sort().join()].join('|')).sort()"
    want = a.ev(view)

    def put(L, btn):
        a.ev(f"bkData={json.dumps({'app': 'daytl', 'v': 1, 'items': [], 'qcal': L})};bkApply({'true' if btn == 'm' else 'false'})")
        return a.ev(view)
    a.ev('qcal=[];save()')
    r = [put(mine, 'm') == want, put(mine, 'm') == want and len(a.saved()['qcal']) == len(mine), put(mine, 'r') == want]
    check('백업을 합치거나 바꿔도 날짜와 메모가 그대로, 두 번 합쳐도 안 늘어남', all(r), f'{r} {a.ev(view)}')
    a.ev("qcal=qcal.filter(x=>!x.id.endsWith('.2026-11-20')&&!x.id.endsWith('.m.2026-05-15'));save()")
    r = put(mine, 'm')
    check('합치기: 여기서 뺀 날짜는 안 돌아오고, 여기 없는 그날 메모는 더함', r == [x.replace('2026-11-20,', '') for x in want], str(r))
    other = [{**x, 'id': 'z' + x['id']} for x in mine if '.m.' in x['id'] or '필터' not in x['n']] + [{**x, 'id': 'z' + x['id'], 'n': x['n']} for x in mine if '필터' in x['n'] and '.m.' not in x['id']]
    a.ev(f"qcal={json.dumps([x for x in mine if '.m.' not in x['id']])};save()")
    r = put(other, 'm')
    check('다른 기기에서 똑같이 적은 것은 하나로 합치고 메모만 더함', r == want, str(r))
    a.ev(f"qcal={json.dumps([qitem(7, '머리 자르기', '2026-11-05')])};save()")
    r = put(mine, 'm')
    check('첫 날만 같은 하루짜리와는 섞지 않음', len(r) == 3 and want[0] in r and want[1] in r, str(r))
    # 짝이 안 맞게 남은 것(옛 버전에서 고친 뒤)도 안 숨음
    head = [x for x in mine if x['n'] == '머리 자르기']
    fm = [x for x in mine if '.m.' in x['id']]
    r = a.ev(f"[{json.dumps(head[1:])},{json.dumps([{**head[0], 'r': 3}] + head[1:])},{json.dumps(fm)}].map(L=>(qcal=L,[...qcTree()].map(([x])=>x.s+':'+(qcPicks(x)||[]).length)))")
    check('옛 버전에서 첫 날만 지우거나 반복을 넣어도 나머지 날짜가 다 보임', r == [['2026-11-20:2'], ['2026-11-05:0', '2026-11-20:0', '2026-12-24:0'], [f"{x['s']}:0" for x in fm]], str(r))
    a.ev(f"qcal={json.dumps(mine)};save();qcY=2026;qcW.open||qcW.showModal();qcRender()")
    edit('머리 자르기')
    a.pg.tap('#qcDel')
    a.pg.tap('#qcDel')
    a.pg.wait_for_timeout(80)
    edit('필터 갈기')
    a.pg.tap('#qcDel')
    a.pg.tap('#qcDel')
    a.pg.wait_for_timeout(80)
    check('지우면 딸린 날짜와 메모도 같이 지워짐', a.saved()['qcal'] == [], str(a.saved()['qcal']))
    a.ev(f"qcal=[...Array(11)].map((_,i)=>({{id:'n'+i,n:'일'+i,s:'2026-03-0'+(1+i%9),e:'',m:'',c:0}})).concat({json.dumps(head)});save();qcRender()")
    a.pg.tap('#qcAdd')
    a.pg.wait_for_timeout(80)
    check('여러 날이어도 12개에는 하나로 셈', a.ev("[qcList().length,$('qcForm').open,$('qcSay').textContent]") == [12, False, '12개까지'])
    # 해 고르기
    g = """()=>{const x=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()},b=[...qcMn.querySelectorAll('button')];return [b.map(e=>e.textContent),b.filter(e=>e.getAttribute('aria-pressed')==='true').map(e=>e.textContent),b.every(e=>Math.abs(x(e.firstChild).left-x($('qcYb').firstChild).left)<1&&e.offsetHeight>=34)]}"""
    a.ev("qcal=[];save();qcRender()")
    a.pg.tap('#qcYb')
    a.pg.wait_for_timeout(200)
    r = [a.ev(g)]
    a.pg.tap('#qcMenu [data-v="2028"]')
    a.pg.wait_for_timeout(80)
    r += [a.ev("[qcY,document.querySelector('.qhd h2').textContent,qcMn.open]")]
    a.ev("qcal=[{id:'o',n:'오래전',s:'2022-03-03',e:'',m:'',c:0}];qcY=2026;qcPg=2;qcRender()")
    a.pg.tap('#qcYb')
    a.pg.wait_for_timeout(200)
    r += [a.ev(g)[0]]
    a.ev("qcMn.querySelector('[data-v=\"2022\"]').click()")
    r += [a.ev('[qcY,qcPg,qcList().length]')]
    check('해 숫자를 누르면 다섯 해가 숫자 앞에 맞춰 뜨고, 고르면 그 해로(보던 쪽 그대로). 더 앞 해에 적은 것이 있으면 그 해도 나옴',
          r == [[['2025', '2026', '2027', '2028', '2029'], ['2026'], True], [2028, '2028', False], [str(y) for y in range(2022, 2030)], [2022, 2, 1]], str(r))
    u = a.ev("""()=>{const k=T,o=[];for(const [t,y,m] of [['2026-12-30',2026,11],['2026-12-30',2026,10],['2026-12-30',2025,11],['2027-01-02',2027,0],['2027-01-02',2026,11]]){T=t;o.push(qcFirst(y,m))}T=k;return o}""")
    check('12월에 이번 달을 보다가 열면 다음 해, 그 밖에는 보던 달의 해', u == [2027, 2026, 2025, 2027, 2026], str(u))
    # 맨 윗줄: +·영수증·닫기
    r = a.ev("""()=>{const x=e=>e.getBoundingClientRect(),b=['#qcAdd','.qhd .rcb','#qcCl'].map(s=>qcW.querySelector(s)),t=document.createRange();t.selectNodeContents(b[2]);
      const v=[x(b[0].querySelector('path')),x(b[1].querySelector('path')),t.getBoundingClientRect()];return [b.map(e=>x(e).width>=44&&x(e).height>=44),v[1].left-v[0].right,v[2].left-v[1].right,v[0].width]}""")
    check('맨 윗줄은 +, 영수증, 닫기 순서로 사이가 같고 누르는 자리는 44px 이상', r[0] == [True] * 3 and abs(r[1] - r[2]) < 1.5 and 24 < r[1] < 29 and abs(r[3] - 12.5) < 0.1, str(r))
    check('직접 고르기·메모·해 고르기 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()

    # 두 탭
    x, y = tabs(b, url, {'items': [], 'qcal': mine})
    x.ev("(x=>qcPut(x,{n:x.n,s:'2026-11-05',e:'',m:''},['2026-11-05','2026-11-20','2026-12-24','2026-12-30']))(qcal.find(x=>x.n==='머리 자르기'));save()")
    y.ev("(x=>{qcDm={x,d:'2026-11-20',el:{value:'짧게'}};qcW.showModal();qcDmSave();qcDm=null})(qcal.find(x=>x.n==='머리 자르기'))")
    x.pg.wait_for_timeout(1000)
    r = [t.ev("(x=>[qcPicks(x).join(),qcMemo(x,'2026-11-20')])(qcList(2026).find(x=>x.n==='머리 자르기'))") for t in (x, y)]
    check('두 탭에서 날짜를 더하고 메모를 적으면 둘 다 남음', r[0] == r[1] == ['2026-11-05,2026-11-20,2026-12-24,2026-12-30', '짧게'] and not x.errs + y.errs, f'{r} {x.errs + y.errs}')
    x.close()
    for lang in ('en', 'ja'):
        a = App(b, url, {'items': [], 'qcal': [{**q, 'n': 'Run', 'm': 'ok' if q['m'] else ''} for q in mine]}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        qopen(a)
        t = ''
        for js in ("document.querySelector('.qh').click()", "$('qcYb').click()", "qcMn.close();qcEdit(qcList()[0]);$('qcRp').click()", "qcMn.querySelector('[data-v=x]').click()"):
            a.ev(js + ';0')
            a.pg.wait_for_timeout(80)
            t += a.ev("[qcW,qcMn,qcD,dpD].map(e=>e.innerText+[...e.querySelectorAll('[aria-label],[placeholder]')].map(k=>k.getAttribute('aria-label')+k.getAttribute('placeholder'))).join()+qcMn.getAttribute('aria-label')+dpD.getAttribute('aria-label')")
        check(f'{lang}: 새 말풍선과 칸에 번역 안 된 한국어가 없음', not re.search('[가-힣]', t) and not a.errs, ''.join(re.findall('[가-힣 ]+', t))[:80] + '; '.join(a.errs))
        a.close()


def t_quarter_color(b, url):
    print('[쿼터 캘린더: 색 번호는 항목마다 그대로(화면은 검정)]')
    cs = lambda L: {x['n']: x.get('c') for x in L}
    a = App(b, url, {'items': []})
    qopen(a)
    for i in range(12):
        a.pg.click('#qcAdd')
        qform(a, f'항목 {i}', f'2026-{i + 1:02d}-03')
    got = cs(a.saved()['qcal'])
    check('적을 때 안 쓴 색부터, 열 가지를 다 쓰면 다시 앞에서', [got[f'항목 {i}'] for i in range(12)] == [*range(10), 0, 1], str(got))
    shown = lambda: a.ev("[...new Set([...qcW.querySelectorAll('.qd')].map(d=>getComputedStyle(d).borderTopColor))].join()")
    check('색 번호가 열 가지여도 점은 모두 검정', shown() == 'rgb(0, 0, 0)', shown())

    def edit(name):
        a.pg.click(f'.qh[aria-label^="{name} "]')
        a.pg.wait_for_timeout(60)
        a.pg.click('#qcPop')
        a.pg.wait_for_timeout(120)
    edit('항목 4')
    a.pg.click('#qcDel')
    a.pg.click('#qcDel')
    a.pg.wait_for_timeout(120)
    del got['항목 4']
    check('가운데 것을 지워도 나머지 번호는 그대로', cs(a.saved()['qcal']) == got, str(cs(a.saved()['qcal'])))
    edit('항목 6')
    qrep(a, 3)
    qform(a, '항목 6', '2026-01-20', '2026-11-30', '고침')
    check('날짜·반복·메모를 고쳐도 번호 그대로', cs(a.saved()['qcal']) == got and shown() == 'rgb(0, 0, 0)')
    a.pg.click('#qcAdd')
    qform(a, '새 것', '2026-05-05')
    got['새 것'] = 4
    check('새로 적으면 지워서 남은 색', cs(a.saved()['qcal']) == got, str(cs(a.saved()['qcal'])))
    a.pg.reload()
    a.pg.wait_for_timeout(400)
    check('다시 열어도 그대로', cs(a.ev('qcal')) == got)
    a.ev("sel='2027-02-02'")
    qopen(a, '2027-02-02')
    a.pg.click('#qcAdd')
    qform(a, '다음 해', '2027-02-02')
    check('해마다 첫 색부터', cs(a.saved()['qcal'])['다음 해'] == 0)
    check('색 번호 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()

    # 번호가 없거나 이상한 항목
    bare = lambda i, **k: {**{x: v for x, v in qitem(i).items() if x != 'c'}, **k}
    odd = [bare(0), bare(1, c='3'), bare(2, c=10), bare(3, c=0), bare(4, c=-1), bare(5, c=1.5), bare(6, c=None), bare(7, c='red;background:url(x)'), bare(8, c=5)]
    a = App(b, url, {'items': [], 'qcal': odd})
    first = [x['c'] for x in a.ev('qcal')]
    check('번호가 없거나 이상하면 안 쓴 색으로, 멀쩡한 번호는 그대로', first == [1, 2, 3, 0, 4, 6, 7, 8, 5], str(first))
    a.pg.reload()
    a.pg.wait_for_timeout(400)
    check('저장하지 않고 다시 열어도 같은 색', [x['c'] for x in a.ev('qcal')] == first and 'c' not in a.saved()['qcal'][0])
    a.ev("qcal=qcal.filter(x=>x.id!=='q0');save()")
    a.pg.reload()
    a.pg.wait_for_timeout(400)
    check('앞의 것을 지우고 다시 열어도 같은 색', [x['c'] for x in a.ev('qcal')] == first[1:])

    def put(L, btn):
        a.open_backup()
        a.load_file(tmpjson({'app': 'daytl', 'v': 1, 'items': [], 'qcal': L}))
        for _ in range(2 if btn == '#bkReplace' else 1):
            a.pg.click(btn)
        a.pg.wait_for_timeout(200)
        a.pg.keyboard.press('Escape')
        a.pg.keyboard.press('Escape')
        return cs(a.saved()['qcal'])
    mine = cs(a.saved()['qcal'])
    got = put([{**qitem(50), 'c': 2}, bare(51), {**qitem(2), 'c': 9}], '#bkMerge')
    check('백업 합치기: 지금 것도 들어온 것도 색 그대로, 번호 없는 것은 안 쓴 색', got == {**mine, '항목 50': 2, '항목 51': 1}, str(got))
    got = put([{**qitem(60), 'c': 7}, {**qitem(61), 'c': 7}, bare(62)], '#bkReplace')
    check('백업 바꾸기: 백업의 색 그대로', got == {'항목 60': 7, '항목 61': 7, '항목 62': 0}, str(got))
    check('이상한 번호 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()

    x, y = tabs(b, url, {'items': [], 'qcal': [qitem(1), qitem(2), qitem(3)]})
    x.ev("qcal=qcal.filter(q=>q.id!=='q1');save()")
    y.ev("qcal.find(q=>q.id==='q3').n='고침';save()")
    x.pg.wait_for_timeout(900)
    check('두 탭에서 지우고 고쳐도 색 그대로', cs(x.saved()['qcal']) == {'항목 2': 2, '고침': 3} == cs(x.ev('qcal')) == cs(y.ev('qcal')), str(x.saved()['qcal']))
    # 색 번호를 모르는 탭이 저장한 글
    y.ev(f"(()=>{{const o=JSON.parse(localStorage.getItem('{KEY}'));o.qcal.forEach(q=>delete q.c);o.dmemos={{'{D1}':'옛 탭'}};localStorage.setItem('{KEY}',JSON.stringify(o))}})()")
    x.pg.wait_for_timeout(900)
    x.ev('save()')
    check('다른 탭이 색 번호 없이 저장해도 알던 색 그대로', cs(x.ev('qcal')) == {'항목 2': 2, '고침': 3} == cs(x.saved()['qcal']) and x.saved()['dmemos'] == {D1: '옛 탭'}, str(x.saved()['qcal']))
    check('색 번호 여러 탭 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


def t_focus(b, url):
    print('[창을 열 때 테두리]')
    # 손가락으로 열었는데 첫 버튼에 검은 테두리가 뜬 적이 있음(아이폰). 코드로 열면 크롬도 똑같이 첫 버튼에 테두리를 그림
    y = TODAY[:4]
    a = App(b, url, {'items': [{'id': 'e1', 'type': 'ev', 'title': '장보기', 'date': TODAY, 'start': 600, 'end': 660, 'cat': 'c1', 'done': False}],
                     'qcal': [qitem(1, '아침 운동', f'{y}-03-01', f'{y}-09-20', '메모')]})
    month = "sel='%s';view='month';render();$('qcMid').click()" % TODAY
    dot = month + ";document.querySelector('.qh').click()"
    opens = [
        ('추가', 'sheet', "$('add').click()"), ('영수증', 'rcSheet', "document.querySelector('section:not([hidden]) .rcb').click()"),
        ('카테고리', 'catSheet', "$('catSheet').showModal()"), ('관리', 'bkSheet', "$('mgOpen').click()"),
        ('백업', 'bvSheet', "$('mgOpen').click();$('bvOpen').click()"), ('캘린더로 보내기', 'calSheet', "$('mgOpen').click();$('calOpen').click()"),
        ('캘린더에서 가져오기', 'cinSheet', "$('mgOpen').click();$('cinOpen').click()"), ('사용법', 'howSheet', "$('mgOpen').click();$('howAgain').click()"),
        ('처음 안내', 'introSheet', "$('mgOpen').click();$('inAgain').click()"), ('수면', 'slpSheet', "openSlpSheet('top')"),
        ('그날 창', 'mevSheet', "sel='%s';view='month';render();openMev('%s')" % (TODAY, TODAY)),
        ('한 해 창', 'qcSheet', month), ('말풍선', 'qcSheet', dot),
        ('새로 적는 창', 'qcForm', month + ";$('qcAdd').click()"), ('고치는 창', 'qcForm', dot + ";$('qcPop').click()")]
    ring = """()=>{const e=document.activeElement,c=getComputedStyle(e);
      return [e.id||e.className||e.tagName,!!e.closest('button,input,textarea,select,a'),e!==document.body&&c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0]}"""
    bad, key = [], []
    for name, i, js in opens:
        a.pg.reload()
        a.pg.wait_for_timeout(250)
        a.ev(js + ';0')
        a.pg.wait_for_timeout(380)
        r = a.ev(ring)
        if not a.ev(f"$('{i}').open") or r[1] or r[2]:
            bad.append([name, r])
        a.pg.keyboard.press('Tab')  # 키보드로 옮기면 테두리가 보여야 함
        k = a.ev(ring)
        if not k[1] or not k[2]:
            key.append([name, k])
    check('어느 창을 열어도 버튼에 테두리가 없음', not bad, str(bad))
    check('키보드로 옮기면 테두리가 보임', not key, str(key))
    # 아이폰은 버튼을 눌러도 버튼이 아니라 창이 초점을 받음. 그 위에 뜬 창이 닫히며 초점이 창으로 돌아오면 창 둘레에 파란 선이 남은 적이 있음
    box = "d=>[document.activeElement===d,getComputedStyle(d).outlineStyle]"
    bad, seen = [], set()
    for name, i, js in opens:
        a.pg.reload()
        a.pg.wait_for_timeout(250)
        a.ev(js + ';0')
        a.pg.wait_for_timeout(300)
        d = a.pg.locator('#' + i)
        r = [d.evaluate('d=>(d.focus(),[document.activeElement===d,getComputedStyle(d).outlineStyle])')]
        a.ev("dpD.showModal();dpD.focus();dpD.close()")
        r.append(d.evaluate(box))
        seen.add(i)
        if r != [[True, 'none']] * 2:
            bad.append([name, r])
    check('어느 창이든 초점이 창에 있거나 위에 뜬 창이 닫혀 돌아와도 둘레에 선이 없음', not bad, str(bad))
    ids = set(a.ev("[...document.querySelectorAll('dialog.sheet')].map(d=>d.id)"))
    check('위 시험에 모든 창이 들어 있음', ids <= seen, str(ids - seen))
    a.pg.reload()
    a.pg.wait_for_timeout(250)
    a.ev("openSheet(items[0]);0")
    a.pg.wait_for_timeout(300)
    own, r = "$('sheet').focus();0", []
    end = a.pg.locator('#sheet')
    a.ev(own + ";document.querySelector('[data-dpf=fD]').click()")
    a.pg.locator('#dpBox[open]').wait_for()
    a.ev("dpD.querySelector('[data-dd$=\"-15\"]').click()")
    a.pg.wait_for_timeout(100)
    r.append(['날짜', *end.evaluate(box)])
    a.ev("$('tRow').click();setT('fS',630);" + own)
    r.append(['시간', *end.evaluate(box)])
    a.ev("$('rRow').click();document.querySelector('#repD button').click();" + own)
    r.append(['요일', *end.evaluate(box)])
    a.ev("$('fRepToB').click()")
    a.pg.locator('#dpBox[open]').wait_for()
    a.ev("dpD.querySelector('.dpg button:not([disabled])').click()")
    a.pg.wait_for_timeout(100)
    a.ev("repPop(false);" + own)
    r.append(['반복 끝나는 날', *end.evaluate(box)])
    check('날짜·시간·반복을 고르고 돌아온 수정 창 둘레에 선이 없음', [x[1:] for x in r] == [[True, 'none']] * 4, str(r))
    a.pg.reload()
    a.pg.wait_for_timeout(250)
    # 적는 창을 닫고 돌아왔을 때도
    a.ev(month + ";$('qcAdd').click();0")
    a.pg.wait_for_timeout(200)
    a.ev("$('qcX').click()")
    a.pg.wait_for_timeout(400)
    r = a.ev(ring)
    check('적는 창을 닫고 돌아온 한 해 창에도 테두리가 없음', a.ev("$('qcSheet').open&&!$('qcForm').open") and not r[1] and not r[2], str(r))
    check('테두리 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_quarter_data(b, url):
    print('[쿼터 캘린더: 백업 · 모두 지우기 · 여러 탭]')
    mine = [qitem(1, '지금 것', '2026-04-01', '2026-06-01', '메모')]
    a = App(b, url, {'items': [item(1)], 'qcal': mine})
    a.ev('navigator.canShare=undefined')
    a.open_backup()
    with a.pg.expect_download() as d:
        a.pg.click('#bkOut')
    path = tmpjson(None, raw='')
    d.value.save_as(path)
    check('백업 파일에 들어감', json.load(open(path, encoding='utf-8')).get('qcal') == mine)

    def put(obj, btn):
        a.load_file(obj if isinstance(obj, str) else tmpjson({'app': 'daytl', 'v': 1, **obj}))
        a.pg.click(btn)
        if btn == '#bkReplace':
            a.pg.click(btn)
        a.pg.wait_for_timeout(200)
        return a.saved()['qcal']
    check('같은 백업을 합쳐도 두 배가 안 됨', put(path, '#bkMerge') == mine)
    old = {k: v for k, v in OLD.items() if k != 'view'}
    check('쿼터 캘린더가 없던 옛 백업: 합쳐도 바꿔도 지금 것 그대로', put(old, '#bkMerge') == mine and put(old, '#bkReplace') == mine)
    check('옛 백업의 일정은 그대로 들어옴', {i['id'] for i in OLD['items']} <= {i['id'] for i in a.saved()['items']})
    full = [qitem(100 + i, f'백업 {i}', f'2026-{i:02d}-03') for i in range(1, 13)]
    got = put({'items': [], 'qcal': full}, '#bkMerge')
    check('합쳐서 12개를 넘으면 버리지 않고 다 둠', len(got) == 13)
    junk = [None, 'x', {'id': 'a'}, qitem(200, s='2026-3-1'), qitem(201, ' '), qitem(202, s='2026-05-01', e='2026-04-01'),
            qitem(203, '<img src=x onerror="window.__pwned=1">'), {'id': '"><img src=x onerror="window.__pwned=1">', 'n': '<b>굵게</b>', 's': '2026-07-01', 'm': '<img src=x onerror="window.__pwned=1">'}]
    got = put({'items': [], 'qcal': junk}, '#bkReplace')
    check('이상한 값은 버리고 멀쩡한 것만', [x['s'] for x in got] == ['2026-03-02', '2026-05-01', '2026-07-01'] and got[1]['e'] == '', str(got))
    a.pg.keyboard.press('Escape')
    a.pg.keyboard.press('Escape')
    qopen(a)
    a.pg.locator('.qln .qh').last.click()
    a.pg.wait_for_timeout(200)
    check('이름·메모 속 코드가 실행되지 않고 글자로 보임', not a.ev('window.__pwned') and a.ev("$('qcPop').textContent").startswith('<b>굵게</b>')
          and a.ev("$('qcSheet').querySelectorAll('img').length") == 0)
    a.pg.click('#qcPop')
    check('고치는 창에서도 글자 그대로', a.ev("[document.querySelector('#qcForm [name=n]').value,$('qcForm').querySelectorAll('img').length]") == ['<b>굵게</b>', 0])
    a.pg.keyboard.press('Escape')
    a.pg.keyboard.press('Escape')
    was = a.saved()['qcal']
    a.open_backup()
    a.load_file(tmpjson({'app': 'daytl', 'v': 1, 'items': [], 'qcal': full}))
    a.ev("window.set0=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};0")
    a.pg.click('#bkReplace')
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(150)
    a.ev('Storage.prototype.setItem=window.set0;0')
    check('백업 불러오기가 저장 안 되면 지금 것 그대로', a.ev('qcal') == was and a.saved()['qcal'] == was)
    a.pg.keyboard.press('Escape')
    a.pg.keyboard.press('Escape')
    qopen(a)
    a.pg.click('#qcAdd')
    a.ev("Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};0")
    qform(a, '새 것', '2026-08-01')
    say = a.ev("$('qcSay').hidden?'':$('qcSay').textContent")
    a.ev('Storage.prototype.setItem=window.set0;0')
    check('적은 것이 저장 안 되면 창 안에서 알림', say == '저장 안 됨', say)
    a.pg.click('#qcCl')
    a.pg.click('#mgOpen')
    a.pg.click('.clr')
    a.pg.click('.clr')
    a.pg.wait_for_timeout(200)
    check('모두 지우기: 저장소·메모리·화면 뒤에 안 남음', a.saved()['qcal'] == [] and a.ev('qcal.length') == 0
          and '굵게' not in a.ev("$('qcSheet').innerHTML+$('qcForm').innerHTML"))
    check('백업·지우기 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()

    x, y = tabs(b, url, {'items': [], 'qcal': [qitem(1), {**qitem(2), 'r': 3}]})
    x.ev("qcal.push({id:'xa',n:'A 것',s:'2026-01-02',e:'',m:''});save()")
    y.ev("qcal=qcal.filter(q=>q.id!=='q1');save()")
    x.pg.wait_for_timeout(900)
    check('두 탭에서 하나는 적고 하나는 지우면 둘 다 남음', sorted(q['id'] for q in x.saved()['qcal']) == ['q2', 'xa'], str(x.saved()['qcal']))
    # 이 칸을 모르는 옛 버전 탭이 저장하면 칸이 통째로 없는 글이 됨
    y.ev(f"(()=>{{const o=JSON.parse(localStorage.getItem('{KEY}'));delete o.qcal;o.dmemos={{'{D1}':'옛 탭'}};localStorage.setItem('{KEY}',JSON.stringify(o))}})()")
    x.pg.wait_for_timeout(1500)
    s = x.saved()
    check('옛 버전 탭이 저장해도 안 지워지고 다시 저장됨', sorted(q['id'] for q in s.get('qcal') or []) == ['q2', 'xa'] and [q.get('r') for q in s['qcal'] if q['id'] == 'q2'] == [3] and s['dmemos'] == {D1: '옛 탭'}, str(s)[:200])
    # 고치는 창을 연 채 다른 탭이 적음
    qopen(x)
    x.pg.click('#qcAdd')
    y.pg.wait_for_timeout(600)
    y.ev("qcal.push({id:'yb',n:'B 것',s:'2026-02-02',e:'',m:''});save()")
    x.pg.wait_for_timeout(500)
    qform(x, '창에서 적음', '2026-09-01')
    check('창을 연 채 다른 탭이 적은 것도 저장하면 같이 보임', sorted(x.ev("[...document.querySelectorAll('.qnv')].map(n=>n.textContent)")) == ['A 것', 'B 것', '창에서 적음', '항목 2'],
          x.ev("[...document.querySelectorAll('.qnv')].map(n=>n.textContent).join()"))
    check('쿼터 캘린더 여러 탭 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


def t_quarter_lang(b, url):
    print('[쿼터 캘린더: 언어 · 좁은 폭]')
    L = [qitem(i, '가나다라마바사아자차카타파하', f'2026-{i:02d}-10', f'2026-{i:02d}-20', '메모') for i in range(1, 13)]
    for lang, due in [('en', 'Due this quarter'), ('ja', 'この四半期の締切')]:
        a = App(b, url, {'items': [], 'qcal': []}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.pg.set_viewport_size({'width': 320, 'height': 568})
        qopen(a)
        a.pg.click('#qcAdd')
        t = a.ev("$('qcSheet').innerText+$('qcForm').innerText+[...document.querySelectorAll('#qcSheet [aria-label],#qcForm [aria-label],#qcForm [placeholder]')].map(e=>e.getAttribute('aria-label')+e.getAttribute('placeholder')).join()"
                 "+$('qcMid').getAttribute('aria-label')")
        check(f'{lang}: 창에 번역 안 된 한국어가 없음', due in t and not re.search('[가-힣]', t), ''.join(re.findall('[가-힣 ]+', t))[:80])
        a.close()
    a = App(b, url, {'items': [], 'qcal': L})
    a.pg.set_viewport_size({'width': 320, 'height': 568})
    qopen(a)
    r = a.ev("(()=>{const p=document.querySelector('.qpl').getBoundingClientRect();return [...document.querySelectorAll('.qnv')].filter(n=>{const r=n.getBoundingClientRect();return r.bottom>p.bottom+.5||r.left<p.left||r.right>p.right+.5}).length})()")
    check('320px에서 긴 이름 12개가 화면 밖으로 안 잘림', r == 0, str(r))
    a.close()
    # 세로 이름: 브라우저마다 띄어쓰기 길이가 달라 글자가 겹친 적이 있어, 글자마다 정해진 높이로 쌓이는지 봄
    names = ['아침 운동', '공백  두 개', '공백없는이름', '2027 목표 30', 'Learn to swim', '👨‍👩‍👧 가족', 'コーヒーをいれる', 'A-B 1/2 <b>', '연말 선물 준비']
    a = App(b, url, {'items': [], 'qcal': [qitem(i, n, f'2026-{i + 4:02d}-01', f'2026-{i + 4:02d}-20') for i, n in enumerate(names)]})
    qopen(a)
    L = a.ev("[...document.querySelectorAll('.qnv')].map(n=>[...n.children].map(c=>{const r=c.getBoundingClientRect();return [c.textContent,r.top,r.bottom]}))")
    bad = [''.join(c[0] for c in n) for n in L if any(y[1] < x[2] - 0.6 for x, y in zip(n, n[1:]) if '-' not in (x[0], y[0]) and 'ー' not in (x[0], y[0]))]
    check('세로 이름의 글자가 위아래로 겹치지 않음', not bad, ', '.join(bad))
    gap = [c[2] - c[1] for n in L for c in n if c[0] == ' ']
    check('띄어쓰기는 여러 개여도 같은 빈칸 하나', len(gap) == 12 and min(gap) > 2 and max(gap) - min(gap) < 0.6, str(gap))
    c = [[x[0] for x in n] for n in L]
    check('두 자리 숫자·합친 이모지는 한 글자처럼', c[3][-1] == '30' and c[3][:4] == list('2027') and c[5][0] == '👨‍👩‍👧' and c[7][-3:] == ['<', 'b', '>'], str(c[3]))
    check('읽어 주는 이름은 한 덩어리', a.ev("[document.querySelector('.qh').getAttribute('aria-label'),document.querySelector('.qnv').getAttribute('aria-hidden')]") == ['아침 운동 4월 1일', 'true'])
    # 이름은 자기 선 옆에 붙고, 자기 점에도 옆 점에도 안 닿음
    a.ev("qcal=[...Array(12)].map((_,i)=>({id:'t'+i,n:'긴 이름 열두 개 채움',s:'2026-0'+(1+i%3)+'-0'+(1+i%9),e:'2026-0'+(4+i%5)+'-15',m:''}));qcRender()")
    near = []
    for w, h in [(320, 568), (375, 667), (430, 932)]:
        a.pg.set_viewport_size({'width': w, 'height': h})
        a.pg.wait_for_timeout(150)
        near.append(a.ev("""(()=>{const R=e=>e.getBoundingClientRect(),L=[...document.querySelectorAll('.qln')];let own=99,oth=99;
          L.forEach((l,i)=>{const n=R(l.querySelector('.qnv'));own=Math.min(own,R(l.querySelector('.qd')).left-n.right);if(i)oth=Math.min(oth,n.left-R(L[i-1].querySelector('.qd')).right)});
          return [own,oth,parseFloat(getComputedStyle(document.querySelector('.qnv')).fontSize)]})()"""))
    check('이름은 어느 폭에서나 9.5px, 자기 점·옆 점에 안 닿고 자기 선에 더 가까움', all(0.5 < o < t and f == 9.5 for o, t, f in near), str(near))
    check('세로 이름 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


# ---------- 11. 오래된 탭 · 백업 파일 바꿔 고르기 · 한달 개수 제한 ----------
def t_stale_view(b, url):
    print('[여러 탭: 오래된 탭에서 화면만 바꿈]')
    deaf = "addEventListener('storage',e=>e.stopImmediatePropagation(),true);"  # 다른 탭 소식을 못 듣는 탭(멈춰 있던 탭)
    for nm, code in [('보통 탭', ''), ('소식을 못 들은 탭', deaf)]:
        x = App(b, url, {'items': [item(1, title='옛 기록')], 'dmemos': {D2: '옛 메모'}})
        y = App(b, url, ctx=x.ctx, before=code)
        memo(x, D1, 'A 메모')
        y.pg.click('[data-v=week]')
        y.pg.wait_for_timeout(200)
        check(f'{nm}: 한쪽에서 메모를 적고 다른 쪽에서 주간만 눌러도 메모가 남음', x.saved().get('dmemos', {}).get(D1) == 'A 메모', str(x.saved().get('dmemos')))
        x.pg.click('#mgOpen')
        x.pg.click('.clr')
        x.pg.click('.clr')
        x.pg.wait_for_timeout(200)
        y.pg.click('[data-v=month]')
        y.pg.wait_for_timeout(200)
        y.pg.locator('#vMonth .mc[data-go]').nth(9).click()
        y.pg.wait_for_timeout(200)
        s = json.dumps(x.saved(), ensure_ascii=False)
        check(f'{nm}: 한쪽에서 모두 지운 뒤 다른 쪽에서 한달 화면·칸을 눌러도 안 살아남', '옛 ' not in s and 'A 메모' not in s, s[:200])
        y.pg.reload()
        y.pg.wait_for_timeout(300)
        check(f'{nm}: 보던 화면은 기억함', y.ev('view') == 'month')
        check(f'{nm}: 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
        x.close()
    a = App(b, url, {'items': [item(1)], 'view': 'week'})
    was = a.ev(f"localStorage.getItem('{KEY}')")
    for v in ['clock', 'month', 'day', 'week']:
        a.pg.click(f'[data-v={v}]')
        a.pg.wait_for_timeout(100)
    check('화면만 바꾸면 기록 칸을 다시 쓰지 않음', a.ev(f"localStorage.getItem('{KEY}')") == was)
    a.close()


def t_bk_swap(b, url):
    print('[백업: 파일을 바꿔 고르면 확인을 처음부터]')
    A = tmpjson({'app': 'daytl', 'v': 1, 'items': [item(8, title='백업 A')]})
    B = tmpjson({'app': 'daytl', 'v': 1, 'items': [item(9, title='백업 B')]})
    a = App(b, url, {'items': [item(1, title='지금 기록')]})
    names = lambda: [i['title'] for i in a.saved()['items']]
    a.open_backup()
    lab = a.ev("$('bkReplace').textContent")
    a.load_file(A)
    a.pg.click('#bkReplace')
    a.load_file(B)
    check('A에서 바꾸기를 한 번 누른 뒤 B를 고르면 단추가 처음 글로', a.ev("$('bkReplace').textContent") == lab, a.ev("$('bkReplace').textContent"))
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(150)
    check('B에서 한 번만 눌러서는 안 바뀜', names() == ['지금 기록'], str(names()))
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(150)
    check('B에서 두 번 누르면 B로 바뀜', names() == ['백업 B'], str(names()))
    a.load_file(A)
    a.pg.click('#bkReplace')
    a.load_file(tmpjson(None, raw='{깨진'))
    check('바꾸기를 한 번 누른 뒤 깨진 파일을 고르면 앞 파일도 거둠', a.ev("$('bkAsk').hidden&&$('bkReplace').textContent") == lab)
    a.ev("bkApply(false)")
    check('거둔 파일은 불러와지지 않음', names() == ['백업 B'], str(names()))
    a.load_file(A)
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(3500)
    a.load_file(B)
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(1000)
    a.pg.click('#bkReplace')
    a.pg.wait_for_timeout(150)
    check('앞 파일의 4초 타이머가 새 확인을 건드리지 않음', names() == ['백업 B'] and '바꿨' in a.ev("$('bkInfo').textContent"), a.ev("$('bkInfo').textContent"))
    check('파일 바꿔 고르기 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


def t_month_limit(b, url):
    print('[한달: 개수 제한에서 기록이 안 사라짐]')
    rng = [{'s': '2026-01-01', 'e': '2026-01-02', 't': f'기간 {i}'} for i in range(200)]
    full = {'items': [], 'view': 'month', 'mrng': rng, 'mevs': {TODAY: ['하루 일정'], '2026-11-25': [f'꽉 {i}' for i in range(10)]}}

    def edit(a, name, s, e):
        a.ev(f"view='month';sel='{TODAY}';render();openMev('{TODAY}')")
        a.pg.wait_for_timeout(350)
        if name:
            a.pg.locator('#mevSheet .mevr', has_text=name).click()
            a.pg.wait_for_timeout(120)
        else:
            a.pg.fill('#mevIn', '새 일정')
        a.pg.evaluate("([s,e])=>[['mevS',s],['mevE',e]].forEach(([i,v])=>{$(i).value=v;$(i).dispatchEvent(new Event('change',{bubbles:true}))})", [s, e])
        a.pg.click('#mevSheet button[type=submit]')
        a.pg.wait_for_timeout(200)
        t = a.ev("$('mevErr')&&!$('mevErr').hidden?$('mevErr').textContent:''")
        a.pg.reload()
        a.pg.wait_for_timeout(300)
        z = a.saved()
        return t, len(z['mrng']), z['mevs']
    a = App(b, url, full)
    t, n, m = edit(a, '하루 일정', TODAY, D1)
    check('여러 날 일정이 200개일 때 하루 일정을 여러 날로 바꾸면 알리고 원래 것 그대로', t == '더 적을 수 없음' and n == 200 and m[TODAY] == ['하루 일정'], f'{t} {n} {m.get(TODAY)}')
    t, n, m = edit(a, '', TODAY, D1)
    check('200개일 때 여러 날 일정을 새로 적으면 알리고 안 넣음', t == '더 적을 수 없음' and n == 200, f'{t} {n}')
    t, n, m = edit(a, '하루 일정', '2026-11-25', '2026-11-25')
    check('10개가 찬 날로 옮기면 알리고 원래 것 그대로', t == '더 적을 수 없음' and m[TODAY] == ['하루 일정'] and len(m['2026-11-25']) == 10, f'{t} {m.get(TODAY)}')
    a.close()
    a = App(b, url, {**full, 'mrng': rng[:198] + [{'s': '2026-11-28', 'e': '2026-11-30', 't': '여행'}]})
    t, n, m = edit(a, '하루 일정', TODAY, D1)
    check('199개일 때는 바뀌어 200개', t == '' and n == 200 and TODAY not in m, f'{t} {n}')
    t, n, m = edit(a, '여행', '2026-11-28', D1)
    check('200개여도 원래 여러 날 일정의 날짜는 고쳐짐', t == '' and n == 200 and any(r['t'] == '여행' and r['e'] == D1 for r in a.saved()['mrng']), f'{t} {n}')
    t, n, m = edit(a, '여행', TODAY, TODAY)
    check('200개여도 여러 날을 하루로 바꿀 수 있음', t == '' and n == 199 and m[TODAY] == ['여행'], f'{t} {n} {m.get(TODAY)}')
    a.close()
    # 이미 넘쳐 저장된 것(전 버전, 두 탭, 백업 합치기)도 다시 열 때 안 잘림
    a = App(b, url, {**full, 'mrng': rng + [{'s': TODAY, 'e': D1, 't': '201번째'}]})
    check('201개가 저장돼 있어도 다시 열 때 안 사라짐', a.ev("mrng.length===201&&mrng.some(r=>r.t==='201번째')"), str(a.ev('mrng.length')))
    a.open_backup()
    a.load_file(tmpjson({'app': 'daytl', 'v': 1, 'items': [], 'mrng': [{'s': D1, 'e': D2, 't': '백업 기간'}], 'mevs': {'2026-11-25': ['백업 하루']}}))
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(150)
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    s = a.saved()
    check('백업을 합쳐 제한을 넘어도 양쪽 다 남음', len(s['mrng']) == 202 and '백업 하루' in s['mevs']['2026-11-25'] and len(s['mevs']['2026-11-25']) == 11, f"{len(s['mrng'])} {len(s['mevs']['2026-11-25'])}")
    check('개수 제한 시험 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()


# ---------- 12. 백업 합치기: 반복은 지금 기기를 따름 ----------
def t_merge_repeat(b, url):
    print('[백업 합치기: 반복은 지금 기기를 따름]')
    from datetime import date, timedelta
    F0, END = '2026-11-20', '2026-11-28'

    def ser(sid='s', r='d', until=None, title='물', typ='td', **k):
        return {'sid': sid, 'type': typ, 'title': title, 'start': 600, 'end': 660 if typ == 'ev' else 600, 'cat': 'c1', 'star': False, 'r': r,
                'from': F0, 'skip': [], **({'until': until} if until else {}), **k}

    def its(pre, s, to, done=()):
        """반복 규칙대로 to까지 만든 항목"""
        d, out = date.fromisoformat(s['from']), []
        while str(d) <= to:
            if s['r'] == 'd' or d.weekday() == date.fromisoformat(s['from']).weekday():
                out.append({**item(0, date=str(d), typ=s['type'], start=600, end=s['end'], title=s['title']), 'id': f"{pre}{s['sid']}{d}", 'sid': s['sid'], 'done': str(d) in done})
            d += timedelta(1)
        return out
    FAR = '2027-02-27'  # 앱이 만들어 두는 90일치 끝

    def go(mine, bk, how='#bkMerge'):
        a = App(b, url, mine)
        a.open_backup()
        a.load_file(tmpjson({'app': 'daytl', 'v': 1, **bk}))
        a.pg.click(how)
        if how == '#bkReplace':
            a.pg.click(how)
        a.pg.wait_for_timeout(150)
        a.pg.reload()  # 다시 열 때 앱이 반복을 이어 만드는 것까지
        a.pg.wait_for_timeout(300)
        s = a.saved()
        if a.errs:
            check('합치는 중 오류 없음', False, '; '.join(a.errs))
        a.close()
        return s

    def days(s, sid='s'):
        return sorted(i['date'] for i in s['items'] if i.get('sid') == sid)
    on, off = ser(), ser(until=END)
    s = go({'items': its('m', off, END), 'series': [off]}, {'items': its('b', on, FAR), 'series': [on]})
    check('지금 기기에서만 끝냄: 끝난 채로, 뒤 날짜가 안 돌아옴', days(s)[-1] == END and len(days(s)) == 9 and s['series'][0]['until'] == END, f'{days(s)[-1]} {len(days(s))}')
    s = go({'items': its('m', on, FAR), 'series': [on]}, {'items': its('b', off, END), 'series': [off]})
    check('백업에서만 끝냄: 지금 기기의 반복은 계속', days(s)[-1] == FAR and len(days(s)) == 100 and 'until' not in s['series'][0], f'{days(s)[-1]} {len(days(s))}')
    late = ser(until='2026-12-10')
    s = go({'items': its('m', off, END), 'series': [off]}, {'items': its('b', late, '2026-12-10'), 'series': [late]})
    check('둘 다 끝냄, 지금이 더 이름: 지금 날짜까지', days(s)[-1] == END and s['series'][0]['until'] == END, days(s)[-1])
    s = go({'items': its('m', late, '2026-12-10'), 'series': [late]}, {'items': its('b', off, END), 'series': [off]})
    check('둘 다 끝냄, 지금이 더 늦음: 지금 날짜까지', days(s)[-1] == '2026-12-10' and len(days(s)) == 21 and s['series'][0]['until'] == '2026-12-10', days(s)[-1])
    s = go({'items': its('m', off, END), 'series': [off]}, {'items': its('b', on, FAR, done=('2026-11-30', '2026-12-02')), 'series': [on]})
    check('끝낸 뒤 날짜라도 백업에서 이미 체크한 것은 남음', days(s)[-2:] == ['2026-11-30', '2026-12-02'] and len(days(s)) == 11, str(days(s)[-3:]))
    wk = ser(r='w')
    s = go({'items': its('m', wk, FAR), 'series': [wk]}, {'items': its('b', on, FAR, done=('2026-11-24',)), 'series': [on]})
    fri = [d for d in days(s) if date.fromisoformat(d).weekday() == 4]
    check('매일을 매주로 바꾼 뒤 옛 백업: 매일 것이 안 돌아오고 체크한 것만 남음', len(days(s)) == len(fri) + 1 and '2026-11-24' in days(s) and s['series'][0]['r'] == 'w', f'{len(days(s))} {len(fri)}')
    back = ser(**{'from': '2026-11-27'}, r='w')
    s = go({'items': its('m', back, FAR), 'series': [back]}, {'items': its('b', on, FAR), 'series': [on]})
    check('규칙을 바꾸기 전 날짜의 옛 기록은 들어옴', days(s)[:8] == [f'2026-11-{d}' for d in range(20, 28)] and '2026-11-28' not in days(s), str(days(s)[:9]))
    mv = its('b', wk, FAR)
    mv[1] = {**mv[1], 'date': '2026-11-28'}
    s = go({'items': its('m', wk, FAR), 'series': [wk]}, {'items': mv, 'series': [{**wk, 'skip': ['2026-11-27']}]})
    check('백업에서 하루만 옮긴 반복은 안 빠짐', '2026-11-28' in days(s), str(days(s)[:4]))
    # 이름·시각이 같아도 따로 만든 반복은 다른 것
    p, q = ser('p', until=END), ser('q')
    s = go({'items': its('m', p, END), 'series': [p]}, {'items': its('b', q, FAR) + its('b', ser('z', title='물 마시기'), FAR), 'series': [q, ser('z', title='물 마시기')]})
    check('이름이 같거나 비슷한 다른 반복은 하나도 안 빠짐', [len(days(s, k)) for k in 'pqz'] == [9, 100, 100] and len(s['series']) == 3, str([len(days(s, k)) for k in 'pqz']))
    one = [item(50, date='2026-12-05', title='물')]
    s = go({'items': its('m', off, END), 'series': [off]}, {'items': one, 'series': []})
    check('반복이 아닌 같은 이름 할 일도 안 빠짐', any(i['id'] == 'ci50' for i in s['items']))
    # 끝냈다가 앱에서 다시 이어 간 반복
    a = App(b, url, {'items': its('m', off, END), 'series': [off]})
    a.ev(f"openSheet(items.find(i=>i.sid==='s'&&i.date==='{END}'))")
    a.ev("setRep('d');setRepEnd('');$('form').requestSubmit()")
    a.pg.wait_for_timeout(200)
    a.open_backup()
    a.load_file(tmpjson({'app': 'daytl', 'v': 1, 'items': its('b', off, END), 'series': [off]}))
    a.pg.click('#bkMerge')
    a.pg.wait_for_timeout(150)
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    s = a.saved()
    check('끝냈다가 다시 이어 간 반복: 옛 백업을 합쳐도 앞으로의 일정이 안 사라짐', days(s)[-1] == FAR and len(days(s)) == 100 and 'until' not in s['series'][0] and not a.errs, f"{days(s)[-1]} {len(days(s))} {a.errs}")
    a.close()
    # 세부 할 일이 딸린 반복 일정
    e0, e1 = ser(typ='ev', until=END, title='요가'), ser(typ='ev', title='요가')
    L = its('b', e1, FAR)
    sub = [item(60, title='매트', parent='bs2026-12-01', date='2026-12-01'), item(61, title='물통', parent='bs2026-12-03', date='2026-12-03', done=True), item(62, title='수건', parent='bs2026-11-25', date='2026-11-25')]
    s = go({'items': its('m', e0, END), 'series': [e0]}, {'items': L + sub, 'series': [e1]})
    g = {i['id']: i for i in s['items']}
    check('안 가져온 일정의 세부 할 일은 같이 빠지고, 체크한 세부 할 일은 일정과 같이 남음',
          'ci60' not in g and g.get('ci61', {}).get('parent') == 'bs2026-12-03' and 'bs2026-12-03' in g and len(days(s)) == 10, f"{len(days(s))} {'ci60' in g}")
    check('양쪽에 다 있는 날의 세부 할 일은 지금 기기의 일정 밑으로', g.get('ci62', {}).get('parent') == 'ms2026-11-25', str(g.get('ci62')))
    s = go({'items': its('m', off, END), 'series': [off]}, {'items': its('b', on, FAR), 'series': [on]}, '#bkReplace')
    check('바꾸기는 전처럼 백업 그대로', len(days(s)) == 100 and 'until' not in s['series'][0], str(len(days(s))))
    s = go({'items': []}, {'items': its('b', late, '2026-12-10'), 'series': [late]})
    check('지금 기기에 없는 반복은 백업 그대로 들어옴', len(days(s)) == 21 and s['series'][0]['until'] == '2026-12-10')


# ---------- 13. 되돌리기: 뒤에 새로 적은 것은 안 지움 ----------
def t_undo(b, url):
    print('[되돌리기: 뒤에 새로 적은 것은 안 지움]')
    base = {'view': 'month', 'items': [item(1, title='장 보기')], 'mevs': {TODAY: ['여행 준비', '약속']}, 'mrng': [{'s': '2026-11-10', 'e': '2026-11-12', 't': '출장'}]}
    TO = '2026-11-25'

    def move(a):
        """달력의 이름을 꾹 눌러 다른 날로 끌어 옮김"""
        a.pg.click('[data-v=month]')
        a.pg.wait_for_timeout(150)
        p, q = a.ev("""(to=>{const c=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
          return [c(document.querySelector(`.mpp:not(.pg2) .mbar[data-mv="m:0:%s"]`)),c(document.querySelector(`.mpp:not(.pg2) .gw .mc[data-go="${to}"]`))]})('%s')""" % (TODAY, TO))
        a.pg.mouse.move(*p)
        a.pg.mouse.down()
        a.pg.wait_for_timeout(380)
        a.pg.mouse.move(*q, steps=5)
        a.pg.mouse.up()
        for _ in range(12):
            a.pg.wait_for_timeout(50)
            if shown(a):
                break
        return a.ev(f"mevs['{TO}']")

    def shown(a):
        return a.ev("!!$('mUndo')&&!$('mUndo').hidden&&!!$('mUndo').querySelector('button')")

    def undo(a):
        if shown(a):
            a.ev("$('mUndo').querySelector('button').click()")
        return a.saved()
    a = App(b, url, base)
    ok = move(a) == ['여행 준비'] and shown(a)
    s = undo(a)
    check('옮기고 바로 되돌리면 전처럼 제자리로', ok and s['mevs'] == base['mevs'] and s['mrng'] == base['mrng'] and not shown(a), f"{ok} {s['mevs']}")
    a.close()

    def after(name, do, keep):
        a = App(b, url, base)
        ok = move(a) == ['여행 준비'] and shown(a)
        do(a)
        a.pg.wait_for_timeout(60)
        off = not shown(a)
        s = undo(a)
        check(name, ok and off and keep(s) and s['mevs'].get(TO, [''])[0] == '여행 준비' and not a.errs, f"옮김 {ok}, 거둠 {off}, {s['mevs']} {a.errs}")
        a.close()

    def write(a):
        a.ev(f"openMev('{D1}')")
        a.pg.fill('#mevIn', '새 일정')
        a.pg.click('#mevSheet button[type=submit]')
    after('옮긴 뒤 그날 창에서 새로 적으면 되돌리기가 사라지고 적은 것이 남음', write, lambda s: s['mevs'].get(D1) == ['새 일정'])

    def rename(a):
        a.ev("openMev('2026-11-10','2026-11-12','r:0')")
        a.pg.fill('#mevIn', '긴 출장')
        a.pg.click('#mevSheet button[type=submit]')
    after('옮긴 뒤 다른 일정을 고치면 되돌리기가 사라지고 고친 것이 남음', rename, lambda s: [r['t'] for r in s['mrng']] == ['긴 출장'])

    def remove(a):
        a.ev(f"openMev('{TODAY}')")
        for _ in range(2):
            a.pg.click('#mevSheet .mevx')
    after('옮긴 뒤 다른 일정을 지우면 되돌리기가 사라지고 지운 것이 안 돌아옴', remove, lambda s: TODAY not in s['mevs'])
    after('옮긴 뒤 할 일을 체크해도 되돌리기가 사라짐', lambda a: a.ev("(i=>{i.done=true;save()})(items[0])"), lambda s: s['items'][0]['done'])
    # 저장이 안 되는 때에도 새로 적으면 거둠
    a = App(b, url, base)
    a.ev("Storage.prototype.setItem=()=>{throw new DOMException('x','QuotaExceededError')};0")
    move(a)
    ok = shown(a)
    a.ev(f"mevs['{D1}']=['새 일정'];save()")
    check('저장이 안 되는 때에도 새로 적으면 되돌리기가 사라짐', ok and not shown(a), f'{ok} {shown(a)}')
    a.close()
    # 바뀐 것이 없으면 그대로
    a = App(b, url, base)
    move(a)
    a.ev(f"openMev('{D1}')")
    a.pg.wait_for_timeout(80)
    a.ev("$('mevSheet').close();save()")
    a.pg.wait_for_timeout(300)
    ok = shown(a)
    s = undo(a)
    check('옮긴 뒤 창만 열었다 닫으면 되돌리기는 그대로 되고 제자리로 돌아감', ok and s['mevs'] == base['mevs'], f"{ok} {s['mevs']}")
    a.close()
    # 같은 날 순서 바꾸기도 같은 되돌리기
    a = App(b, url, base)
    a.ev("window.b4=JSON.stringify({mevs,mrng,n:syncN});mevs['%s'].reverse();save();mUndoShow(b4)" % TODAY)
    ok = shown(a)
    a.ev(f"dmemos['{D1}']='메모';save()")
    check('순서 바꾸기의 되돌리기도 새로 적으면 사라짐', ok and not shown(a))
    a.close()
    # 다른 탭
    x, y = tabs(b, url, base)
    move(x)
    y.pg.wait_for_timeout(60)
    y.ev(f"tabPull();mevs['{TO}'].push('다른 탭 것');save()")
    x.pg.wait_for_timeout(150)
    off = not shown(x)
    undo(x)
    x.pg.wait_for_timeout(900)
    s = x.saved()['mevs']
    check('옮긴 뒤 다른 탭에서 적으면 되돌리기가 사라지고 적은 것이 남음', off and s.get(TO) == ['여행 준비', '다른 탭 것'], f'{off} {s}')
    # 한 탭이 그날 마지막 것을 지우는 사이 다른 탭이 그날 적은 것
    y.pg.wait_for_timeout(1600)
    x.ev(f"openMev('{TODAY}')")
    y.ev(f"mevs['{TODAY}'].push('늦게 적음');save()")
    x.pg.wait_for_timeout(200)
    for _ in range(2):
        x.pg.click('#mevSheet .mevx')
    x.pg.wait_for_timeout(300)
    s = x.saved()['mevs']
    check('한 탭이 그날 마지막 일정을 지워도 그 사이 다른 탭이 그날 적은 것은 남음', s.get(TODAY) == ['늦게 적음'], str(s))
    check('다른 탭 되돌리기 시험 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()
    # 캘린더에서 가져오기의 되돌리기
    for late in (False, True):
        a = App(b, url, base)
        a.ev(f"$('cinSheet').showModal();$('cinA').value='{TODAY}';$('cinB').value='2026-12-31';cinSet('2026-12-03 10:00 | 2026-12-03 11:00 | 가져온 일정');$('cinGo').click()")
        ok = len(a.saved()['items']) == 2 and a.ev("!$('cinUn').hidden")
        if late:  # 가져오기 창을 연 채 자정이 지나 반복이 새로 만들어지는 경우처럼, 창 밖에서 기록이 바뀜
            a.ev("inbox.push({id:'nn',title:'새 메모',done:false});save()")
        off = a.ev("$('cinUn').hidden")
        a.ev("$('cinUn').click()")
        s = a.saved()
        if late:
            check('가져온 뒤 기록이 또 바뀌면 가져오기 되돌리기도 사라지고 새 것이 남음', ok and off and [i['id'] for i in s['inbox']] == ['nn'] and len(s['items']) == 2, f"{ok} {off} {s['inbox']}")
        else:
            check('가져오고 바로 되돌리면 전처럼 가져온 것만 빠짐', ok and not off and [i['id'] for i in s['items']] == ['ci1'] and not a.errs, f"{ok} {off} {a.errs}")
        a.close()


# ---------- 14. 인쇄 창 용지 버튼 ----------
def t_paper(b, url):
    print('[인쇄 창 용지 버튼: 53mm · 58mm · 80mm]')
    for lang, want in (('ko', 'A4 53mm 58mm 80mm'), ('en', 'A4 Letter 53mm 58mm 80mm'), ('ja', 'A4 53mm 58mm 80mm')):
        a = App(b, url, {'items': [item(1)]}, before=f"try{{localStorage.setItem('semsem.lang','{lang}');localStorage.getItem('daytl.rcz2')||localStorage.setItem('daytl.rcz2','53')}}catch(e){{}}")
        got, over = [], []
        for w in (320, 360, 390):
            a.pg.set_viewport_size({'width': w, 'height': 844})
            a.pg.click('section:not([hidden]) .rcb')
            a.pg.wait_for_timeout(250)
            got = a.ev("[[...$('rsz').children].filter(x=>!x.hidden).map(x=>x.textContent).join(' '),$('rsz').querySelector('[aria-pressed=true]').dataset.z]")
            over += a.ev("""[...$('rsz').children].filter(x=>!x.hidden).filter(x=>{const r=document.createRange();r.selectNodeContents(x);const t=r.getBoundingClientRect(),q=x.getBoundingClientRect();
              return t.width>q.width-2||t.height>q.height||r.getClientRects().length>1||q.right>innerWidth}).map(x=>innerWidth+' '+x.textContent)""")
            a.pg.keyboard.press('Escape')
            a.pg.wait_for_timeout(100)
        check(f'{lang}: 버튼 이름이 폭 그대로이고 골라 둔 53이 유지됨', got == [want, '53'], str(got))
        check(f'{lang}: 좁은 폭(320·360·390)에서 글자가 버튼을 안 넘침', not over, str(over))
        a.pg.click('section:not([hidden]) .rcb')
        a.pg.wait_for_timeout(200)
        seen = []
        for z in ('58', '80', '53'):
            a.pg.click(f'#rsz [data-z="{z}"]')
            a.pg.wait_for_timeout(120)
            seen.append(a.ev("localStorage.getItem('daytl.rcz2')+' '+$('rcw').querySelectorAll('img').length"))
        check(f'{lang}: 눌러서 고르면 전과 같은 값(58·80·53)으로 저장되고 그림이 나옴', seen == ['58 1', '80 1', '53 1'] and not a.errs, f'{seen} {a.errs}')
        a.close()


# ---------- 14-2-0. 새해 포춘쿠키 ----------
def t_fortune(b, url):
    print('[새해 포춘쿠키: 2026년 12월 31일과 2027년 1월 1일만]')
    fast = "{const si=setInterval;window.setInterval=(f,t)=>si(f,t===20000?150:t)}"  # 20초마다 보는 날짜 바뀜을 빨리
    at = lambda a, t: a.pg.clock.set_fixed_time(t + '+09:00')
    n = "document.querySelectorAll('.fcb').length"
    WAIT = 1050  # 누르고 문구가 다 나올 때까지
    fc = "localStorage.getItem('semsem.fc')"

    # 다른 날에는 흔적도 없음
    a = App(b, url, {'items': [item(1)]}, before=fast)
    a.views()
    a.pg.click('[data-v=day]')
    r = [a.ev(n), a.ev(fc), a.ev("document.querySelector('#dsum .sact').children.length")]
    for d in ('2026-12-30T23:59:50', '2027-01-02T00:00:10', '2027-02-01T09:00:00', '2027-11-01T09:00:00', '2028-01-01T00:00:10', '2029-01-01T09:00:00', '2026-01-01T09:00:00', '2025-12-31T09:00:00', '2027-12-31T09:00:00'):
        at(a, d)
        a.pg.wait_for_timeout(400)
        a.ev("$('today')?.click();sel=T;render()")
        r.append(a.ev(n))
    check('그 이틀이 아니면 단추도 저장한 것도 없음(12/30 밤, 1/2 0시, 2/1, 11/1, 2028·2029·2026년 1/1, 2025·2027년 12/31)', r == [0, None, 1] + [0] * 9 and a.ev(fc) is None, str(r))
    a.close()

    # 켜 둔 채 12/30 → 12/31 → 1/1 → 1/2
    a = App(b, url, {'items': [item(1, '2027-01-01')]}, before=fast + "try{localStorage.getItem('daytl.rcz2')||localStorage.setItem('daytl.rcz2','53')}catch(e){}")
    at(a, '2026-12-30T23:59:59')
    a.pg.wait_for_timeout(400)
    a.ev("sel=T;render()")
    r = [a.ev(n)]
    at(a, '2026-12-31T00:00:00')
    a.pg.wait_for_timeout(400)
    r.append(a.ev(n))  # 아직 12/30을 보고 있음
    a.ev("sel=T;render()")
    r.append(a.ev(n))
    for v in ('clock', 'week', 'month'):
        a.pg.click(f'[data-v={v}]')
        a.pg.wait_for_timeout(100)
        r.append(a.ev("[...document.querySelectorAll('section:not([hidden]) .fcb')].length"))
    a.pg.click('[data-v=day]')
    a.ev("sel='2027-01-01';render()")
    r.append(a.ev(n))
    a.ev("sel=T;render()")
    check('켜 둔 채 12월 31일이 되면 오늘의 하루 화면에만 나옴(12/30·1/1을 볼 때, 시계·주간·한달에는 없음)', r == [0, 0, 1, 0, 0, 0, 0], str(r))
    before = a.ev(f"localStorage.getItem('{KEY}')")
    def crack(a):
        a.pg.click('.fcb')
        a.pg.wait_for_timeout(100)
        a.pg.click('#fcCk', position={'x': 60, 'y': 60})
        a.pg.wait_for_timeout(WAIT)

    def paper(a):
        crack(a)
        a.pg.click('#fcPrint')
        a.pg.wait_for_timeout(300)

    # 켜 둔 채 12/31 → 1/1: 창과 문구가 그대로, 1/1에도 같은 문구
    over = []
    for win in ('fcSheet', 'rcSheet'):
        for k in (0, 1):  # 화면이 새로 그려지기 전(0)과 뒤(1)
            at(a, '2026-12-31T23:59:59')
            a.pg.wait_for_timeout(400)
            a.ev("sel=T;render()")
            (crack if win == 'fcSheet' else paper)(a)
            w0 = a.ev("$('fcSay').textContent")
            at(a, '2027-01-01T00:00:00')
            if k:
                a.pg.wait_for_timeout(400)
            over.append(a.ev(f"[$('{win}').open,$('fcSay').textContent,T]") == [True, w0, '2027-01-01'] if k else a.ev(f"$('{win}').open"))
            if win == 'fcSheet':
                a.pg.click('#fcPrint')
                a.pg.wait_for_timeout(300)
            over.append(a.ev("[$('rcSheet').open,$('rcw').querySelector('img').alt]") == [True, w0 + ' Happy New Year!'])
            a.pg.keyboard.press('Escape')
            a.pg.wait_for_timeout(400)
            a.ev("sel=T;render()")
            crack(a)
            over.append(a.ev("[T,$('fcSay').textContent]") == ['2027-01-01', w0])
            a.pg.keyboard.press('Escape')
    check('12월 31일에서 1월 1일로 넘어가도 켜 둔 창이 안 닫히고, 이어서 인쇄되고, 1월 1일에도 같은 문구', over == [True] * 12 and not a.errs, f'{over} {a.errs}')
    a.ev("localStorage.removeItem(FC_KEY);fcMem=null")
    a.pg.reload()
    a.pg.wait_for_timeout(400)
    a.ev("sel=T;render()")

    a.pg.click('.fcb')
    a.pg.wait_for_timeout(300)
    look = "[$('fcSheet').open,$('fcSay').textContent+'|'+$('fcHi').textContent,getComputedStyle($('fcPrint')).visibility,$('fcCk').getAttribute('aria-label'),+getComputedStyle(document.querySelector('.fcs .w')).opacity,+getComputedStyle(document.querySelector('.fcs .l')).opacity]"
    st = a.ev(look)
    got = [a.ev(fc)]
    a.pg.dblclick('#fcCk', position={'x': 60, 'y': 60})
    a.pg.wait_for_timeout(WAIT)
    s2 = a.ev(look)
    say0 = s2[1].split('|')[0]
    check('버튼을 누르면 온 고리 선만(문구는 아직 안 정함), 그것을 누르면 둘로 깨지고 문구와 인쇄하기가 나옴. 빠르게 두 번 눌러도 안 닫힘',
          st == [True, '|', 'hidden', '포춘쿠키', 1, 0] and got == [None] and s2 == [True, say0 + '|Happy New Year!', 'visible', '닫기', 0, 1] and a.ev("FC_SAY.includes($('fcSay').textContent)") and not a.ev("$('rcSheet').open"), f'{st} {got} {s2}')
    shut = []
    a.pg.mouse.click(195, 420)
    a.pg.wait_for_timeout(100)
    shut.append(a.ev("$('fcSheet').open"))
    a.pg.click('.fcb')
    a.pg.mouse.click(195, 100)  # 깨기 전에 바깥
    a.pg.wait_for_timeout(100)
    shut.append(a.ev("$('fcSheet').open"))
    crack(a)
    a.pg.mouse.click(195, 100)
    a.pg.wait_for_timeout(100)
    shut.append(a.ev("$('fcSheet').open"))
    for broken in (False, True):
        if broken:
            crack(a)
        else:
            a.pg.click('.fcb')
        a.pg.keyboard.press('Escape')
        a.pg.wait_for_timeout(100)
        shut.append(a.ev("$('fcSheet').open"))
    a.pg.focus('.fcb')
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(100)
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(WAIT)
    key = a.ev("$('fcSay').textContent")
    a.pg.keyboard.press('Tab')
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(300)
    check('안이나 바깥을 누르거나 Esc로 닫힘. 키보드로도 열고 깨고 인쇄하기까지 감', shut == [False] * 5 and key == say0 and a.ev("[$('fcSheet').open,$('rcSheet').open]") == [False, True], f'{shut} {key}')
    a.pg.keyboard.press('Escape')
    paper(a)
    st = a.ev("[$('rcT').textContent,[...document.querySelectorAll('#rcSheet .rrow')].filter(x=>!x.hidden).map(x=>x.querySelector('span').textContent).join(),$('rcw').querySelectorAll('img').length,FC_SAY.map(s=>s+' Happy New Year!').includes($('rcw').querySelector('img').alt),FC_SAY.length>=20]")
    check('인쇄하기를 누르면 용지만 고르는 창에 같은 문구의 종이 한 장', st == ['포춘쿠키', '용지', 1, True, True] and a.ev("$('rcw').querySelector('img').alt") == say0 + ' Happy New Year!', str(st))
    say = a.ev("$('rcw').querySelector('img').alt")
    pic = a.ev("$('rcw').querySelector('img').src")
    with a.pg.expect_download() as dl:
        a.pg.click('#rcSave')
    name = dl.value.suggested_filename
    pr = []
    for z in ('53', '58', '80', 'a4'):
        a.pg.click(f'#rsz [data-z="{z}"]')
        a.pg.wait_for_timeout(200)
        pr.append(a.ev("(()=>{window.print=()=>{};$('rcPrint').onclick();const i=$('rcw').querySelector('img');return [i.alt,i.naturalWidth,$('pgsz').textContent.match(/size:[^;]+/)[0],$('rzHint').textContent]})()"))
    want = [[say, 1272, 'size:53mm 54mm', '53mm 용지 폭에 맞춤'], [say, 1152, 'size:58mm 59mm', '58mm 용지 폭에 맞춤'], [say, 1728, 'size:80mm 81mm', '80mm 용지 폭에 맞춤'], [say, 2480, 'size:A4 portrait', '1장 · 점선대로 오리기']]
    check('용지 넷에서 같은 문구로 한 장씩, 저장 이름은 semsem-fortune-2027.png', pr == want and name == 'semsem-fortune-2027.png', f'{pr} {name}')
    a.pg.click('#rsz [data-z="53"]')
    a.pg.keyboard.press('Escape')

    # 원래 영수증은 그대로, 다시 눌러도·새로 열어도 같은 문구
    a.pg.click('#dsum .rcb')
    a.pg.wait_for_timeout(300)
    st = a.ev("[$('rcT').textContent,$('rfmW').hidden,$('rcw').querySelector('img').alt,JSON.stringify(rcLines()).includes('27년은'),rcName([1],0)]")
    check('원래 영수증 창과 내용은 그대로', st == ['영수증', False, '영수증 이미지 1', False, 'semsem-2027-01-01.png'], str(st))
    a.pg.keyboard.press('Escape')
    again = []
    for k in range(6):
        if k == 3:
            a.pg.reload()
            a.pg.wait_for_timeout(400)
        paper(a)
        again.append(a.ev("$('rcw').querySelector('img').src") == pic)
        a.pg.keyboard.press('Escape')
    check('다시 눌러도, 새로 고쳐도 같은 문구', all(again), str(again))
    a.open_backup()
    with a.pg.expect_download() as d:
        a.pg.click('#bkOut')
    bk = open(d.value.path(), encoding='utf-8').read()
    keys = sorted(json.loads(bk))
    for _ in range(2):
        a.pg.keyboard.press('Escape')
        a.pg.wait_for_timeout(100)
    check('기록 저장과 백업 파일의 모양은 그대로이고 문구는 거기에 안 들어감',
          a.ev(f"localStorage.getItem('{KEY}')") == before and '27년은' not in bk and 'semsem.fc' not in bk
          and keys == sorted('app v qo exported items inbox memos dmemos mevs mrng qcal cats series rest slp'.split()), str(keys))

    # 창을 켜 둔 채 1/2: 저절로 닫히고 단추도 없음
    crack(a)
    at(a, '2027-01-02T00:00:00')
    a.pg.wait_for_timeout(500)
    st0 = a.ev("[$('fcSheet').open,document.querySelectorAll('.fcb').length]")
    at(a, '2027-01-01T23:00:00')
    a.pg.wait_for_timeout(400)
    a.ev("sel=T;render()")
    paper(a)
    was = a.ev("$('rcSheet').open")
    at(a, '2027-01-02T00:00:00')
    a.pg.wait_for_timeout(500)
    st = a.ev("[$('rcSheet').open,document.querySelectorAll('.fcb').length]")
    a.ev("sel=T;render()")
    check('문구 창이나 종이 창을 켜 둔 채 1월 2일이 되면 창이 닫히고 단추가 없어짐', st0 == st == [False, 0] and was and a.ev(n) == 0 and not a.errs, f'{st} {a.errs}')
    a.close()

    # 자정 직후 화면이 새로 그려지기 전(최대 20초)에도 못 뽑음
    a = App(b, url, {'items': []})
    at(a, '2027-01-01T23:59:59')
    a.ev("T=ymd(new Date());sel=T;render()")
    paper(a)
    at(a, '2027-01-02T00:00:01')
    a.ev("window.__p=0;window.print=()=>__p++;0")
    a.pg.click('#rcPrint')
    now = "[__p,$('rcSheet').open||$('fcSheet').open,document.querySelectorAll('.fcb').length]"
    st = [a.ev(now)]
    at(a, '2027-01-01T23:59:59')
    a.ev("render()")
    crack(a)
    at(a, '2027-01-02T00:00:01')
    a.pg.click('#fcPrint')
    a.pg.wait_for_timeout(200)
    st.append(a.ev(now))
    at(a, '2027-01-01T23:59:59')
    a.ev("render()")
    at(a, '2027-01-02T00:00:01')
    a.pg.click('.fcb')
    a.pg.wait_for_timeout(200)
    st.append(a.ev(now))
    check('자정이 막 지났으면 인쇄도 새로 뽑기도 안 됨', st == [[0, False, 0]] * 3 and not a.errs, f'{st} {a.errs}')
    a.close()

    # 고르게 나오는지, 망가진 값, 저장이 막힌 브라우저
    a = App(b, url, {'items': []})
    r = a.ev("""(()=>{T='2027-01-01';const c={};for(let i=0;i<FC_SAY.length*300;i++){localStorage.removeItem(FC_KEY);fcMem=null;const s=fcPick();c[s]=(c[s]||0)+1}
      const bad=['',String(FC_SAY.length),'-1','length','x','2027:3','1.5','null'].map(v=>{localStorage.setItem(FC_KEY,v);fcMem=null;const s=fcPick();return FC_SAY.includes(s)&&fcPick()===s});
      Storage.prototype.setItem=()=>{throw 1};Storage.prototype.getItem=()=>{throw 1};fcMem=null;const s=fcPick();return [Object.keys(c).length===FC_SAY.length,Math.min(...Object.values(c))>200,bad.every(Boolean),[...Array(20)].every(()=>fcPick()===s)]})()""")
    check('모든 문구가 고르게 나오고, 저장한 값이 망가졌거나 저장이 막혀도 문구 하나로 정해짐', r == [True, True, True, True], str(r))
    a.close()

    # 소리가 막히거나 없는 브라우저, 움직임 줄이기
    for why, pre in (('소리 기능이 없음', 'delete window.AudioContext;delete window.webkitAudioContext;window.AudioContext=undefined'), ('소리가 막힘', "window.AudioContext=class{constructor(){throw new Error('no')}}"),
                     ('소리를 켜는 것이 거절됨', "window.AudioContext=class{constructor(){this.state='suspended';this.sampleRate=8000}resume(){return Promise.reject(new Error('no'))}createBuffer(a,n){return {getChannelData:()=>new Float32Array(n)}}createBufferSource(){return {connect(){},start(){}}}}")):
        a = App(b, url, {'items': []}, before=pre)
        at(a, '2027-01-01T09:00:00')
        a.ev("T=ymd(new Date());sel=T;render()")
        crack(a)
        r = a.ev("[$('fcSheet').open,FC_SAY.includes($('fcSay').textContent)]")
        check(f'{why}: 그래도 문구는 나오고 오류가 없음', r == [True, True] and not a.errs, f'{r} {a.errs}')
        a.close()
    a = App(b, url, {'items': []}, before="window.__s=0;const AC=window.AudioContext;if(AC){const o=AC.prototype.createBufferSource;AC.prototype.createBufferSource=function(){window.__s++;return o.call(this)}}")
    at(a, '2027-01-01T09:00:00')
    a.pg.emulate_media(reduced_motion='reduce')
    a.ev("T=ymd(new Date());sel=T;render()")
    a.pg.click('.fcb')
    a.pg.wait_for_timeout(100)
    r = [a.ev("[document.getAnimations().length,__s]")]
    a.pg.click('#fcCk', position={'x': 60, 'y': 60})
    r.append(a.ev("[document.getAnimations().length,__s,+getComputedStyle(document.querySelector('.fct')).opacity,document.querySelectorAll('#fcL').length,document.querySelectorAll('#fcR').length]"))
    a.pg.wait_for_timeout(WAIT)
    a.pg.keyboard.press('Escape')
    crack(a)
    r.append(a.ev("[document.querySelectorAll('#fcSheet svg').length,document.querySelectorAll('#fcL').length,__s]"))
    check('움직임 줄이기면 흔들리거나 튀지 않고 바로 나옴. 소리는 깰 때 한 번씩, 다시 열어도 그림이 겹쳐 쌓이지 않음', r == [[0, 0], [0, 1, 1, 1, 1], [1, 1, 2]] and not a.errs, f'{r} {a.errs}')
    a.close()

    # 줄맞춤: 두 단추의 그림 가운데 높이, 종이의 고리 선과 글자 가운데, 위아래 여백
    for lang in ('ko', 'en', 'ja'):
        a = App(b, url, {'items': []}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        at(a, '2027-01-01T09:00:00')
        a.ev("T=ymd(new Date());sel=T;render()")
        r = a.ev("""(async()=>{await fontReady();const w=[],mm=(z,p)=>p*(z==='a4'?25.4/300:53/1272);let out=0;
          for(const [z,W,sc] of [['53',276,1272/276],['80',375,1728/375],['a4',198,543/198]]){paper=z;
            for(let i=0;i<FC_SAY.length;i++){localStorage.setItem(FC_KEY,String(i));const c=drawReceipt(W,sc,'fc'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,row=[];
              for(let y=0;y<c.height;y++){let a=-1,b=-1;for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4]<128){if(a<0)a=x;b=x}row.push([a,b])}
              const ys=row.map((r,y)=>r[0]<0?-1:y).filter(y=>y>=0),cut=ys.findIndex((y,j)=>j&&y-ys[j-1]>c.height*.05),
                mid=q=>{const g=q.map(y=>row[y]);return (Math.min(...g.map(r=>r[0]))+Math.max(...g.map(r=>r[1]))+1)/2-c.width/2},
                g=row.filter(r=>r[0]>=0),side=Math.min(...g.map(r=>r[0]),...g.map(r=>c.width-1-r[1]));
              if(side<c.width*.03)out++;
              const seg=[];ys.forEach((y,j)=>j&&y-ys[j-1]<3?seg[seg.length-1].push(y):seg.push([y]));if(seg.filter(s=>s.length>c.height*.03).length<3)out++;
              w.push([Math.max(Math.abs(mm(z,mid(ys.slice(0,cut)))),...seg.filter(s=>s.length>c.height*.03).map(s=>Math.abs(mm(z,mid(s))))),Math.abs(mm(z,ys[0]-(c.height-1-ys[ys.length-1])))])}}
          const q=s=>document.querySelector(s).getBoundingClientRect(),m=r=>r.top+r.height/2;
          return [Math.max(...w.map(x=>x[0])),Math.max(...w.map(x=>x[1])),out,Math.abs(m(q('.fcb svg'))-m(q('#dsum .rcb svg')))]})()""")
        check(f'{lang}: 고리 선·문구·새해 인사가 종이 가운데(0.1mm 안), 위아래 여백 차이 0.8mm 안, 글자가 종이 안, 두 단추 가운데 높이 같음', r[0] < 0.1 and r[1] < 0.8 and r[2] == 0 and r[3] < 0.1, str(r))
        # 과자 창: 폭 320·375·393·430에서 문구가 창을 안 넘고(한국어 한 줄, 나머지 두 줄), 과자·인쇄하기와 안 겹침
        bad = []
        for w in (320, 375, 393, 430):
            a.pg.set_viewport_size({'width': w, 'height': 700})
            crack(a)
            bad += a.ev("""(()=>{const o=[],p=$('fcSay'),was=p.textContent,q=e=>e.getBoundingClientRect(),D=q($('fcSheet')),ck=Math.max(...[...document.querySelectorAll('.fcs .h path')].map(e=>new DOMPoint(3,112).matrixTransform(e.getScreenCTM()).y));
              const hiOff=()=>{const g=document.createRange();g.selectNodeContents($('fcHi'));const h=q(g);return g.getClientRects().length===1?Math.abs(h.left+h.width/2-D.left-D.width/2):9};if(Math.abs(D.left+D.width/2-innerWidth/2)>.6)o.push('창 가운데');
              for(const s of FC_SAY){p.textContent=_t(s);const r=document.createRange();r.selectNodeContents(p);const L=new Set([...r.getClientRects()].filter(x=>x.width>1).map(x=>Math.round(x.top))).size,t=r.getBoundingClientRect();
                if(L!==(LANG==='ko'?1:2)||t.left<D.left+8||t.right>D.right-8||t.top<ck||q($('fcHi')).top<t.bottom-3||q($('fcHi')).bottom>q($('fcPrint')).top+8||hiOff()>.6||Math.abs(t.left+t.width/2-D.left-D.width/2)>.6)o.push([innerWidth,_t(s),L,t.top-ck,q($('fcPrint')).top-t.bottom,t.width])}
              p.textContent=was;return o})()""")
            a.pg.keyboard.press('Escape')
        check(f'{lang}: 과자 창 폭 320·375·393·430에서 문구가 모두 제 줄 수로 들어가고 과자·새해 인사·인쇄하기와 안 겹침', not bad, str(bad[:4]))
        lab = a.ev("[document.querySelector('.fcb').getAttribute('aria-label'),FC_SAY.every(s=>LANG==='ko'||TR[s])]")
        check(f'{lang}: 화면 읽기용 이름과 번역이 있음', lab == [{'ko': '포춘쿠키', 'en': 'Fortune cookie', 'ja': 'フォーチュンクッキー'}[lang], True], str(lab))
        a.close()


# ---------- 14-2-1. A4 모아 찍기(하루·시계) ----------
def t_a4_days(b, url):
    print('[A4 모아 찍기: 달력으로 여러 날, 세로 A4에 하루 한 줄]')
    L = [item(i, f'2026-11-{d:02d}', title=f'할 일 {i}') for i, d in enumerate([23, 24, 25, 26, 27, 23, 24], 1)]
    a = App(b, url, {'items': L}, before="try{localStorage.setItem('daytl.rcz2','a4')}catch(e){}")
    a.ev("sel='2026-11-25';render()")
    a.pg.click('section:not([hidden]) .rcb')
    a.pg.wait_for_timeout(400)
    st = a.ev("[$('rdpW').hidden,pickDays.join(),$('rdpH').textContent===D_.ym(2026,10),$('rdp').querySelectorAll('button').length,$('rdp').querySelectorAll('i').length]")
    check('A4 하루 창은 달력이 보이고 보던 날 하나로 시작', st == [False, '2026-11-25', True, 30, 6], str(st))

    al = a.ev("""(()=>{const cs=[...$('rdp').querySelectorAll('span')].map(s=>{const r=s.getBoundingClientRect(),b=s.parentNode.getBoundingClientRect();return Math.abs((r.left+r.right)/2-(b.left+b.right)/2)});
      return [Math.max(...cs)<0.5, $('rdp').querySelector('em').style.translate!=='']})()""")
    check('날짜 숫자 자리를 재서 옮김(원은 칸 가운데)', al == [True, True], str(al))

    def at(d):
        return a.ev(f"(()=>{{const r=$('rdp').querySelector('[data-d=\"{d}\"]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}})()")
    for d in ('2026-11-23', '2026-11-24', '2026-11-26', '2026-11-27'):
        x, y = at(d)
        a.pg.mouse.click(x, y)
        a.pg.wait_for_timeout(250)
    got = a.ev("[pickDays.join(),$('rzHint').textContent,$('rcw').querySelectorAll('img').length,a4Orient]")
    check('누를 때마다 그날이 켜지고 날짜 순서로, 한 장에 세 줄씩', got == ['2026-11-23,2026-11-24,2026-11-25,2026-11-26,2026-11-27', '5일 · 2장 · 점선대로 오리기', 2, 'portrait'], str(got))
    x, y = at('2026-11-24')
    a.pg.mouse.click(x, y)
    a.pg.wait_for_timeout(300)
    check('다시 누르면 그날만 꺼짐', a.ev("pickDays.join()") == '2026-11-23,2026-11-25,2026-11-26,2026-11-27', a.ev("pickDays.join()"))
    a.pg.focus('#rdp [data-d="2026-11-26"]')
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(300)
    k1 = a.ev("[pickDays.join(),document.activeElement.dataset.d]")
    a.pg.keyboard.press('Space')
    a.pg.wait_for_timeout(300)
    k2 = a.ev("pickDays.join()")
    a.ev("$('rdp').querySelector('[data-d=\"2026-11-28\"]').click()")
    a.pg.wait_for_timeout(300)
    k3 = a.ev("pickDays.join()")
    check('키보드(Enter·Space)와 화면 낭독기의 누르기도 같음, 초점은 그 칸에 남음',
          k1 == ['2026-11-23,2026-11-25,2026-11-27', '2026-11-26'] and k2 == '2026-11-23,2026-11-25,2026-11-26,2026-11-27' and k3 == '2026-11-23,2026-11-25,2026-11-26,2026-11-27,2026-11-28', f'{k1} {k2} {k3}')
    # 달력 위에서 손가락으로 밀기: 날은 안 바뀌고 창이 스크롤됨
    before = a.ev("[pickDays.join(),$('rcSheet').scrollTop,getComputedStyle($('rdp')).touchAction]")
    x1, y1 = at('2026-11-18')
    x2, y2 = at('2026-11-12')
    a.pg.mouse.move(x1, y1)
    a.pg.mouse.down()
    for i in range(1, 9):
        a.pg.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8)
    a.pg.mouse.up()
    a.pg.wait_for_timeout(300)
    cdp = a.pg.context.new_cdp_session(a.pg)
    cdp.send('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 5})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x1, 'y': y1}]})
    for i in range(1, 13):  # 손가락으로 위로 밀기(창 스크롤)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x1, 'y': y1 - i * 12}]})
        a.pg.wait_for_timeout(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    cdp.send('Emulation.setTouchEmulationEnabled', {'enabled': False})
    a.pg.wait_for_timeout(500)
    after = a.ev("[pickDays.join(),$('rcSheet').scrollTop]")
    check('달력 위에서 밀거나 끌어도 날은 안 바뀌고 창이 스크롤됨', before[0] == after[0] and before[2] != 'none' and after[1] > before[1], f'{before} {after}')
    a.ev("$('rcSheet').scrollTop=0")
    # 많아야 9일: 다 채우면 안 고른 날은 연하게(aria-disabled), 눌러도·Enter로도 안 켜짐, 하나 끄면 다시 고름
    a.ev("pickDays=['2026-11-01','2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-07','2026-11-08'];showReceipt()")
    x, y = at('2026-11-20')
    a.pg.mouse.click(x, y)
    a.pg.wait_for_timeout(300)
    f1 = a.ev("[pickDays.length,$('rdp').querySelectorAll('[aria-disabled=true]').length,$('rdp').querySelectorAll('[aria-pressed=true][aria-disabled]').length,getComputedStyle($('rdp').querySelector('[aria-disabled=true]')).opacity]")
    x, y = at('2026-11-21')
    a.pg.mouse.click(x, y)
    a.pg.focus('#rdp [data-d="2026-11-22"]')
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(300)
    f2 = a.ev("pickDays.length")
    a.ev("pickMo='2026-12-01';renderPick()")
    f3 = a.ev("$('rdp').querySelectorAll('[aria-disabled=true]').length")
    a.ev("pickMo='2026-11-01';renderPick()")
    x, y = at('2026-11-20')
    a.pg.mouse.click(x, y)
    a.pg.wait_for_timeout(300)
    x, y = at('2026-11-22')
    a.pg.mouse.click(x, y)
    a.pg.wait_for_timeout(300)
    f4 = a.ev("[pickDays.includes('2026-11-22'),pickDays.length,$('rdp').querySelectorAll('[aria-disabled]').length]")
    check('9일을 채우면 안 고른 날은 연하게, 누르기·Enter로 안 켜짐(다음 달도), 하나 끄면 다시 고름',
          f1 == [9, 21, 0, '0.3'] and f2 == 9 and f3 == 31 and f4 == [True, 9, 21], f'{f1} {f2} {f3} {f4}')
    a.ev("pickDays=['2026-11-25'];showReceipt()")
    x, y = at('2026-11-25')
    a.pg.mouse.click(x, y)
    a.pg.wait_for_timeout(300)
    check('하나 남은 날은 눌러도 안 꺼짐', a.ev("pickDays.join()") == '2026-11-25', a.ev("pickDays.join()"))
    a.ev("pickDays=['2026-11-23','2026-11-24','2026-11-25'];showReceipt()")
    a.pg.wait_for_timeout(300)
    pages = []
    for f in ('rc', 'flow', 'review'):
        a.pg.click(f'#rfm [data-f="{f}"]')
        a.pg.wait_for_timeout(300)
        pages.append(a.ev("""(()=>{const im=$('rcw').querySelector('img');return [$('rcw').querySelectorAll('img').length,im.naturalWidth,im.naturalHeight]})()"""))
    check('영수증·타임라인·한 일 정리 모두 세 날이 세로 A4 한 장', pages == [[1, 2480, 3508]] * 3, str(pages))
    line = a.ev("""(()=>{const c=document.createElement('canvas'),im=$('rcw').querySelector('img');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');x.drawImage(im,0,0);
      const DPI=300/25.4,w=Math.round(DIARY[diary].w*DPI),G=Math.round(6*DPI),x0=Math.round((2480-(3*w+2*G))/2),L=Math.round(x0-G/2),d=x.getImageData(L-1,0,3,3508).data;let top=1,bot=1,mid=0;
      for(let y=0;y<3508;y++){const k=(y*3+1)*4;if(d[k]<128){if(y<40)top=0;if(y>3468)bot=0;mid++}}return [top,bot,mid>1500]})()""")
    check('자르는 선은 세로 점선만, 종이 위아래 끝까지', line == [0, 0, True], str(line))
    a.pg.click('#rfm [data-f="rc"]')
    a.pg.click('#rsz [data-z="58"]')
    a.pg.wait_for_timeout(300)
    check('감열 용지는 달력이 숨고 보던 날 하나만', a.ev("[$('rdpW').hidden,$('rcw').querySelectorAll('img').length]") == [True, 1], a.ev("[$('rdpW').hidden,$('rcw').querySelectorAll('img').length]"))
    a.pg.click('#rsz [data-z="a4"]')
    a.pg.click('.mcn[data-m="1"]')
    a.pg.wait_for_timeout(200)
    check('‹ › 로 달을 넘겨도 고른 날은 그대로', a.ev("[$('rdpH').textContent===D_.ym(2026,11),pickDays.length]") == [True, 3], str(a.ev("[$('rdpH').textContent,pickDays.length]")))
    many = a.ev("""(()=>{const C=HTMLCanvasElement.prototype,mk=Document.prototype.createElement;let live=new Set(),peak=0;
      document.createElement=function(t,...r){const e=mk.call(this,t,...r);if(String(t).toLowerCase()==='canvas'){live.add(e)}return e};
      pickDays=[...Array(31)].map((_,i)=>addD('2026-11-01',i));showReceipt();document.createElement=mk;
      const big=[...live].filter(c=>c.width*c.height>0).length;return [$('rcw').querySelectorAll('img').length,big,$('rzHint').textContent]})()""")
    check('31일도 한 장씩 만들고 다 쓴 캔버스는 놓아 줌(남는 캔버스 없음)', many == [11, 0, '31일 · 11장 · 점선대로 오리기'] and not a.errs, f'{many} {a.errs}')
    a.ev("pickDays=['2026-11-25'];showReceipt()")
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(150)
    a.ev("setView('week')")
    a.pg.click('section:not([hidden]) .rcb')
    a.pg.wait_for_timeout(300)
    check('주간 창에는 달력이 없음', a.ev("$('rdpW').hidden") is True, '')
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(150)
    a.ev("setView('day')")
    a.pg.click('section:not([hidden]) .rcb')
    a.pg.wait_for_timeout(300)
    check('창을 다시 열면 보던 날 하나로', a.ev("pickDays.join()") == '2026-11-25' and not a.errs, f"{a.ev('pickDays.join()')} {a.errs}")
    a.close()


# ---------- 14-3. 한 해 영수증 ----------
def t_quarter_print(b, url):
    print('[한 해 영수증]')
    L = [qitem(i, '가나다라마바사아자차카타파하', f'2026-{i:02d}-10', f'2026-{min(i + 2, 12):02d}-28') for i in range(1, 13)]
    L[0], L[11] = L[11], L[0]
    L[3].update(r=3, e='', m='메모 한 줄')
    L[5].update(e='')
    a = App(b, url, {'items': [], 'qcal': L, 'mevs': {TODAY: ['약속']}})
    qopen(a)

    def shape():
        return a.ev("[...document.querySelectorAll('#rmp button')].filter(x=>!x.hidden).map(x=>x.textContent+(x.getAttribute('aria-pressed')==='true'?'*':'')).join(' ')")

    def rc(sel='.qhd .rcb'):
        a.pg.click(sel)
        a.pg.wait_for_timeout(300)
    rc()
    check('처음에는 그림이 골라져 있음', shape() == '목록 그림*' and a.ev("$('rmpW').hidden") is False, shape())
    gray = """async()=>{for(const im of document.querySelectorAll('#rcw img')){await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
      const x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let k=0,g=0;
      for(let i=0;i<d.length;i+=4){if(Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>8)return 'color';if(d[i]<40)k++;else if(d[i]<215){const w=c.width*4,m=j=>d[j]>=40&&d[j]<215;if(m(i-8)&&m(i-4)&&m(i+4)&&m(i+8)&&m(i-w)&&m(i+w)&&m(i-2*w)&&m(i+2*w))g++}} /* 글씨 가장자리가 아니라 회색으로 칠한 면만 */
      if(k<2000||g>k*0.02)return k+' '+g}return document.querySelectorAll('#rcw img').length}"""
    bad = []
    for f in ('list', 'pic'):
        a.pg.click(f'#rmp [data-p={f}]')
        for z in ('a4', '53', '58', '80'):
            a.pg.click(f'#rsz [data-z="{z}"]')
            for d in (('a5', 'b6', 'a6') if z == 'a4' else ('',)):
                if d:
                    a.pg.click(f'#rdi [data-d={d}]')
                a.pg.wait_for_timeout(80)
                r = a.ev(gray)
                if r != 1:
                    bad.append(f'{f} {z}{d} {r}')
    check('두 모양 × 모든 용지에서 한 장이 나오고, 색도 연한 회색 면도 없음', not bad, str(bad))
    # 그림: 달 칸 폭이 똑같고 숫자는 그려진 가운데가 칸 가운데, 양 끝 여백이 같음 (실제로 그려진 점으로 잼)
    m = a.ev("""()=>{const W=276,s=8,c=drawYearH([],W,s),y0=(YH.P+YH.mon-6)*s,d=c.getContext('2d').getImageData(0,y0,c.width,12*s),R=[];let a=-1,z=-1;
      for(let x=0;x<=d.width;x++){let k=0;if(x<d.width)for(let y=0;y<d.height;y++)if(d.data[(y*d.width+x)*4]<128){k=1;break}
        if(k){if(a<0)a=x;z=x}else if(a>=0&&(x-z>6*s||x===d.width)){R.push([a/s,(z+1)/s]);a=-1}}return R}""")
    ctr = [(p + q) / 2 for p, q in m]
    gap = [q - p for p, q in zip(ctr, ctr[1:])]
    check('한 해 그림: 월 숫자 12개, 가운데끼리 간격이 모두 같고 양 끝 여백도 같음', len(m) == 12 and max(gap) - min(gap) < 0.4 and abs((m[0][0] - 4) - (521 - 4 - m[-1][1])) < 0.4, str([round(g, 2) for g in gap]))
    # 어느 종이에서도 이름·선·점이 안 겹치고 종이 안. 날짜는 그 달 칸 안, 이름은 시작점이나 끝점에 맞음
    lay = """(its)=>[[250,0],[276,0],[375,0],[675,1]].map(([h,fit])=>{const k=Math.max(1,Math.ceil(its.length/yhCap(h))),per=Math.ceil(its.length/k),B=[];
      for(let q=0;q<k;q++){const {rows,f,r,c,H}=yhLay(its.slice(q*per,(q+1)*per),h,fit);let bot=YH.P+YH.mon+4;rows.forEach(w=>{const s=w.ds[0]-r,e=w.ds[w.ds.length-1]+r;
        if(w.ny-f*.5<bot-.6)B.push('겹침 '+w.o.n);bot=w.y+r;if(bot>H-1||s<YH.P-.01||e>521-YH.P+.01||w.nx<YH.P-.01||w.nx+w.w>521-YH.P+.01)B.push('밖 '+w.o.n);
        if(Math.abs(w.nx-s)>.01&&Math.abs(w.nx+w.w-e)>.01)B.push('이름 자리 '+w.o.n);if(w.range&&w.ds[1]-w.ds[0]<2*r+3.3)B.push('점 '+w.o.n);
        const m=+w.o.s.slice(5,7)-1;if(m<11&&(w.ds[0]<YH.P+m*c-.01||w.ds[0]>YH.P+(m+1)*c+r))B.push('달 '+w.o.n)});
        if(f*.192<1.5)B.push('글자 '+f)}return [k,B]})"""
    mk = "((a)=>a.map(([n,s,e,r],i)=>({id:'l'+i,n,s:'2026-'+s,e:e?'2026-'+e:'',m:'',c:0,...(r?{r}:{})})))"
    cases = {
        '3개': ("[['가나다','01-01','04-30'],['라마','08-07','08-14'],['바사','11-20']]", [1, 1, 1, 1]),
        '긴 이름 12개': ("[...Array(12)].map((_,i)=>['가나다라마바사아자차카타파하',String(i+1).padStart(2,'0')+'-28',''])", [1, 1, 1, 1]),
        '12월에 몰림': ("[['가나 다라','12-01','12-31'],['마바','12-03'],['사아 자차','12-30','12-31'],['카타 파하','12-31'],['다달이','01-31','',1],['바 사아','01-10','',2]]", [1, 1, 1, 1]),
        '13개': ("[...Array(13)].map((_,i)=>['항목 '+i,'0'+(i%9+1)+'-05',''])", [2, 2, 1, 1]),
        '18개': ("[...Array(18)].map((_,i)=>['항목 '+i,'0'+(i%9+1)+'-05','12-2'+i%9])", [2, 2, 1, 1]),
    }
    out = {k: a.ev(f"({lay})({mk}({v}))") for k, (v, _) in cases.items()}
    check('한 해 그림: 3개·긴 이름 12개·연말·13개·18개가 58·53·80mm·낱장 어디서나 안 겹치고 종이 안, 넘치면 나눔',
          all([x[0] for x in out[k]] == n and not any(x[1] for x in out[k]) for k, (_, n) in cases.items()), str(out))
    a.pg.click('#rmp [data-p=pic]')
    a.pg.click('#rsz [data-z="53"]')
    a.pg.wait_for_timeout(200)
    t = a.ev("""async()=>{const im=document.querySelector('#rcw img');await im.decode();const p=new Image();p.src=rcPrn[0];await p.decode();const g=q=>{const c=document.createElement('canvas');c.width=q.naturalWidth;c.height=q.naturalHeight;const x=c.getContext('2d');x.drawImage(q,0,0);return x.getImageData(0,0,c.width,c.height)};
      const A=g(im),B=g(p);let bad=0;for(let y=0;y<A.height;y+=7)for(let x=0;x<A.width;x+=7)if(A.data[(y*A.width+x)*4]!==B.data[(x*B.width+(B.width-1-y))*4])bad++;
      window.__p=[];window.print=()=>__p.push([document.querySelector('#prt img').src===rcPrn[0],$('pgsz').textContent.match(/size:[^;]+/)[0]]);window.File=class{constructor(b,n){window.__s=[b[0].length,n]}};rcFiles([im]);return [[A.width,A.height],[B.width,B.height],bad,window.__s[0]===atob(rcPrn[0].split(',')[1]).length,window.__s[1]]}""")
    a.pg.click('#rcPrint')
    check('감열지: 화면은 눕힌 그림, 저장과 인쇄는 옆으로 돌린 같은 그림(폭 53mm)', t[0][1] == 1272 and t[1] == [1272, t[0][0]] and t[2] == 0 and t[3] and t[4] == 'semsem-2026.png' and a.ev('__p') == [[True, 'size:53mm 103mm']], f"{t} {a.ev('__p')}")
    a.pg.click('#rsz [data-z="a4"]')
    check('낱장은 돌리지 않음', a.ev("[rcPrn.length,$('rcw').classList.contains('wide'),$('rcw').classList.contains('a4')]") == [0, False, True])
    a.pg.click('#rmp [data-p=list]')
    rows = a.ev("rcLines().filter(x=>['ev','t'].includes(x.k)).map(x=>[x.tm||'',x.l,x.r||''].join('|'))")
    ev = [x for x in rows if x[0] != '|']
    check('목록은 시작한 날 순서, 마감과 반복 날짜와 메모가 같이 나옴',
          [x.split('|')[0] for x in ev] == [f'{i}.10' for i in range(1, 13)] and ev[0].endswith('|~3.28') and ev[5].endswith('|')
          and '|7.10 · 10.10|' in rows and '|메모 한 줄|' in rows, str(rows))
    # 날짜 줄맞춤: 실제로 그린 자리를 적어서 봄. 한 자리·두 자리 월과 일을 섞음
    al = a.ev("""()=>{const keep=JSON.stringify(qcal),q=(n,s,e='',r)=>({id:n,n,s:'2026-'+s,e:e&&'2026-'+e,m:'',c:0,...(r?{r}:{})}),R=[],C=CanvasRenderingContext2D.prototype,F=C.fillText,B=C.fillRect;
      qcal=[q('가','01-11','04-30'),q('나나나','02-08','03-07'),q('다다','03-01','',6),q('라','04-05','10-17'),q('마마마마마마마마마마마마마마','09-20','11-05'),q('바','11-01','12-11'),q('사','12-10','12-31')];
      for(const [W,s] of [[276,4.6],[250,4.6],[375,4.6],[Math.round(RW58*46/58),11]]){const dot=[],til=[],lead={},digit=[];
        C.fillText=function(t,x,y){if(/^[0-9.~]$/.test(t)&&/600 11px/.test(this.font)){(t==='.'?dot:t==='~'?til:digit).push([x,Math.round(y),t,this.measureText(t).width])}return F.apply(this,arguments)};
        C.fillRect=function(x,y,w,h){if(w===1.4&&h===1.4)lead[Math.round(y)]=Math.max(lead[Math.round(y)]||0,x);return B.apply(this,arguments)};
        drawReceipt(W,s,'year');C.fillText=F;C.fillRect=B;const u=a=>[...new Set(a.map(v=>v.toFixed(2)))],L=dot.filter(d=>d[0]<W/2),D=dot.filter(d=>d[0]>W/2);
        const far=digit.map(g=>{const d=(g[0]<W/2?L:D).find(d=>d[1]===g[1]);return Math.abs(g[0]-d[0])});
        R.push([L.length,D.length,til.length,u(L.map(d=>d[0])).length,u(D.map(d=>d[0])).length,u(til.map(d=>d[0])).length,u(Object.values(lead)).length,Math.max(...far)<17,digit.every(g=>g[0]>=rollPad()-.01&&g[0]+g[3]<=W-rollPad()+1)])}
      qcal=JSON.parse(keep);return R}""")
    check('목록의 날짜: 53·58·80mm·A6에서 가운데 점과 "~", 점선 끝이 모든 줄에서 한 줄에', al == [[7, 6, 6, 1, 1, 1, 1, True, True]] * 4, str(al))
    n = a.ev("""()=>{const z=paper,d=diary;paper='a4';diary='a6';const keep=JSON.stringify(qcal),W=Math.round(RW58*46/58),s=Math.round(46*300/25.4)/W;
      const one=(qcal.forEach(q=>q.n='여름 캠프 준비'),a4Pages([drawReceipt(W,s)])._n);qcal=JSON.parse(keep);paper=z;diary=d;return one}""")
    check('A6 다이어리에도 12개 목록이 한 조각에 들어감', n == 1, str(n))
    a.pg.click('#rcClose')
    check('인쇄 창을 닫으면 쿼터 캘린더로 돌아옴', a.ev("[$('rcSheet').open,$('qcSheet').open]") == [False, True])
    a.pg.click('#qcCl')
    rc('.mpp:not(.pg2) .rcb')
    m = shape()
    a.pg.click('#rmp [data-p=cal]')
    a.pg.click('#rcClose')
    qopen(a)
    rc()
    check('한달 일정 영수증의 모양과 따로 기억함', m == '목록* 달력' and shape() == '목록* 그림', f'{m} / {shape()}')
    a.pg.click('#rcClose')
    qopen(a, '2030-03-01')
    rc()
    check('빈 해는 다른 영수증처럼 한 줄 안내', a.ev("rcLines().filter(x=>x.k==='t').map(x=>x.l)") == ['2030', '적어 둔 일정 없음'] and a.ev(gray) == 1)
    check('한 해 영수증 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    for lang in ('en', 'ja'):
        a = App(b, url, {'items': [], 'qcal': [qitem(1, 'Run', '2026-03-02', '2026-05-01')]}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        qopen(a)
        rc()
        t = a.ev("$('rcSheet').innerText+JSON.stringify(rcLines())")
        check(f'{lang}: 인쇄 창과 영수증에 번역 안 된 한국어가 없음', not re.search('[가-힣]', t) and not a.errs, ''.join(re.findall('[가-힣 ]+', t))[:80])
        a.close()


# ---------- 14-2. 영수증 공통 틀 ----------
RC_ALL = """[['하루','day','rc'],['타임라인','day','flow'],['한 일 정리','day','review'],['시계','clock','rc'],['주간 목록','week','rc','list'],['주간 막대','week','rc','bar'],
  ['한달 일정 달력','month','rc','cal'],['한달 일정 목록','month','rc','list'],['한달 기록','month','rc']]"""


def t_receipt_frame(b, url):
    print('[영수증 공통 틀]')
    L = '가나다라마바사아자차카타파하' * 3
    I = [item(1, typ='ev', start=540, end=600, title='산책', star=True), item(2, start=540, title='물 챙기기', done=True, parent='ci1'), item(3, start=540, title=L, parent='ci1'),
         item(4, typ='ev', start=840, end=900, title='낱말 여러 개로 된 아주 긴 이름을 여기에 다 적어 두기'), item(5, start=1000, title=L + ' ' + L),
         item(6, date='2026-11-24', typ='ev', start=600, end=660, title='치과'), item(7, date='2026-11-24', title='우표 사기', done=True), item(8, date='2026-11-25', title='달력 주문')]
    st = {'items': I, 'rest': {'2026-11-25': True, '2026-11-27': True}, 'dmemos': {TODAY: '메모 한 줄'}, 'memos': {'2026-11-23': '주간 메모'},
          'mevs': {'2026-11-03': ['약속']}, 'mrng': [{'s': '2026-11-14', 'e': '2026-11-17', 't': '여행'}, {'s': '2026-10-30', 'e': '2026-11-02', 't': '지난달부터'}]}
    spy = "window.TXT=[];(()=>{const P=CanvasRenderingContext2D.prototype,f=P.fillText;P.fillText=function(t,...a){window.TXT.push(t);return f.call(this,t,...a)}})();"
    run = """(o)=>{const R={};for(const [n,v,f,m] of %s){rcPlan=v==='month'&&!!m;if(v==='week')wkMode=m;if(rcPlan)mPlanForm=m;
      const W=Math.round(240*rollMM()/48/PRINT_SCALE);TXT.length=0;const L=rcLines(v,f),c=drawReceipt(W,rollMM()*24/W,v,f);R[n]=o(L,c,TXT.join('\\n'))}rcPlan=false;return R}""" % RC_ALL
    a = App(b, url, st, before=spy)
    a.ev("paper='53'")
    r = a.ev(f"({run})((L,c,t)=>({{k:L.slice(0,4).map(x=>x.k).join(),end:JSON.stringify(L.slice(-1)),bar:L.filter(x=>x.k==='pb'&&x.wide).length,code:/^\\d{{4,8}}(-\\d+)?$/m.test(t)||L.some(x=>x.k==='bar'),dots:/…/.test(t),no:/No\\./.test(t),big:L.filter(x=>x.k==='big').length}}))")
    check('영수증 9가지의 머리와 끝 여백: 날짜 한 줄과 실선, 바로 구역 선이 오는 하루·한 일 정리는 실선 없음', len(r) == 9 and all(x['k'][:8] == ('t,g,sec,' if n in ('하루', '한 일 정리') else 't,hr,g,' + x['k'][7:8]) and x['end'] == '[{"k":"g","h":8}]' for n, x in r.items()), str(r))
    check('메모가 없는 날은 메모 줄 없이 바로 완료율, 손글씨 칸 없음', not a.ev("(()=>{const m=dmemos;dmemos={};const r=['rc','flow','review'].some(f=>rcLines('day',f).some(x=>x.k==='mm'||x.k==='wl'));dmemos=m;return r})()"))
    check('바코드·No.·말줄임이 어디에도 없음', not [n for n, x in r.items() if x['code'] or x['no'] or x['dots']], str(r))
    check('완료율 막대는 하루·시계·주간에만, 한달 영수증 셋에는 완료율 없음',
          [n for n, x in r.items() if x['bar']] == ['하루', '시계', '주간 목록', '주간 막대'] and [n for n, x in r.items() if not x['big']] == ['한달 일정 달력', '한달 일정 목록', '한달 기록'], str(r))
    t = a.ev(f"({run})((L,c,t)=>t.split('\\n'))")
    check('제목은 가운데 날짜 한 줄: 하루 네 가지는 월·일·요일, 주간은 기간, 한달은 연·월',
          [t[k][0] for k in t] == ['11월 29일 일요일'] * 4 + ['11.23 – 11.29'] * 2 + ['2026년 11월'] * 3 and not [x for v in t.values() for x in v if re.search('RECEIPT|PLAN|발행', x)], str([v[0] for v in t.values()]))
    a.ev("(()=>{window.I0=items;items=items.map(i=>({...i,start:i.start+240,end:i.end+240})).filter(i=>i.end<1440)})()")
    check('오후부터 있는 날도 날짜 밑 실선 없이 구역 선, 기록 없는 날은 실선이 있음',
          a.ev("(()=>{const k=()=>rcLines('day','rc').slice(0,3).map(x=>x.k+(x.l||'')).join('/'),p=k();items=[];const q=k();items=I0;return [p,q]})()") == ['t11월 29일 일요일/g/sec오후', 't11월 29일 일요일/hr/g'])
    check('한달 달력: 긴 일정 이름은 처음 나온 주에 한 번만(지난달에 시작한 것은 첫 주에)', t['한달 일정 달력'].count('여행') == 1 and '지난달부터' in ''.join(t['한달 일정 달력']), str(t['한달 일정 달력']))
    check('이름은 끝까지 다 적힘', all(''.join(t[k]).replace(' ', '').count(L) >= 3 for k in ('하루', '타임라인', '시계')) and ''.join(t['한 일 정리']).replace(' ', '').count(L) >= 1)
    y = a.ev("""()=>{const P=CanvasRenderingContext2D.prototype,f=P.fillText,o={};for(const [n,v,fm] of [['하루','day','rc'],['시계','clock','rc'],['타임라인','day','flow'],['한 일 정리','day','review']]){
      const Y=new Set();P.fillText=function(t,x,y){if(y!==0&&!this.getTransform().b&&x>40&&this.textAlign==='left')Y.add(Math.round(y*2)/2);return f.apply(this,arguments)};drawReceipt(276,2,v,fm);P.fillText=f;
      const a=[...Y].sort((p,q)=>p-q),g=a.slice(1).map((v,i)=>v-a[i]).filter(v=>v>1.5&&v<40);o[n]=[Math.min(...g),g.filter(v=>v>g.reduce((p,q)=>Math.min(p,q))+1.5&&v<24).length]}return o}""")
    check('시계·한 일 정리: 구역 안의 줄 간격이 모두 같음(하루·타임라인은 따로 잼)', all(v[0] >= 15.5 and (v[1] <= 1 or n in ('하루', '타임라인')) for n, v in y.items()), str(y))
    h = a.ev("(()=>{rcPlan=true;mPlanForm='cal';const o=rcLines('month').find(x=>x.k==='pcal');mevs={};mrng=[];const W=276,h0=drawReceipt(W,1,'month').height;mevs={'2026-11-03':['가','나']};const h1=drawReceipt(W,1,'month').height;mevs={'2026-11-03':['가','나','다','라']};const h2=drawReceipt(W,1,'month').height;rcPlan=false;return [h0<h1,h2>h1,h1]})()")
    a.ev("(()=>{mevs={'2026-11-03':['가']};rcPlan=true})()")
    h.append(a.ev("drawReceipt(276,1,'month').height"))
    check('한달 달력: 이름이 두 줄 이하인 주는 높이가 같고, 넘는 주만 커짐', h[1] and h[2] == h[3], str(h))
    b10 = a.ev("""()=>{const P=CanvasRenderingContext2D.prototype,f=P.roundRect,o={};P.roundRect=function(x,y,w,h,r){if(r===1.5)o[P.K].add([w,h].join());return f.apply(this,arguments)};
      for(const [w,s] of [[Math.round(RW58*46/58),'A6'],[RW58,'58'],[276,'53'],[RW80,'80']])for(const [n,v,fm,m] of [['하루','day','rc'],['시계','clock','rc'],['타임라인','day','flow'],['한 일 정리','day','review'],['주간 목록','week','rc','list']]){if(m)wkMode=m;o[P.K=n+' '+s]=new Set();drawReceipt(w,1,v,fm)}
      P.roundRect=f;return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,[...v]]))}""")
    check('체크칸은 어느 영수증·용지에서나 크기가 같음', len(b10) == 20 and all(v == ['10,10'] for v in b10.values()), str(b10))
    a.close()
    # 쉬는 날
    a = App(b, url, st, before=spy)
    d = a.ev("(()=>{wkMode='list';const L=rcLines('week'),f=x=>L.filter(o=>(o.lab||o.tm||'').endsWith(x))[0];return [f('27'),f('25'),f('24')]})()")
    check('주간 목록: 할 일 없는 쉬는 날은 요일 옆 DAY OFF만, 할 일이 있으면 개수도', d[0]['k'] == 'dl' and d[0]['l'] == 'DAY OFF' and 'r' not in d[0] and [d[1]['l'], d[1]['r']] == ['DAY OFF', '0/1'] and [d[2]['l'], d[2]['r']] == ['', '1/1'], str(d))
    check('주간 영수증은 목록이 첫 번째이자 기본', a.ev("[wkMode,$('rwk').children[0].dataset.w,$('rwk').children[1].dataset.w]") == ['list', 'list', 'bar'])
    a.close()
    a = App(b, url, st, {'daytl.rwk': 'bar'})
    check('막대를 골라 둔 적이 있으면 그대로 막대', a.ev('wkMode') == 'bar')
    check('영수증 공통 틀 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
    a.close()
    # 종이는 검정만: 채우기·선 색
    a = App(b, url, st, before="""window.COL=new Set();(()=>{const P=CanvasRenderingContext2D.prototype;for(const k of ['fillStyle','strokeStyle']){const d=Object.getOwnPropertyDescriptor(P,k);
      Object.defineProperty(P,k,{get(){return d.get.call(this)},set(v){window.COL.add(v);d.set.call(this,v)}})}})();""" + spy)
    a.ev(f"(({run})(()=>0))")
    check('영수증에 쓰는 색은 검정과 흰색뿐', sorted(a.ev('[...COL]')) == ['#000', '#fff'], str(a.ev('[...COL]')))
    a.close()
    for lang in ('en', 'ja'):
        a = App(b, url, {'items': [item(1, typ='ev', start=540, end=600, title='Walk'), item(2, title='Mail')], 'dmemos': {TODAY: 'x'}}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}" + spy)
        t = a.ev(f"({run})((L,c,t)=>t)")
        ko = [n for n, x in t.items() if re.search('[가-힣]', x)]
        check(f'{lang}: 영수증 9가지에 번역 안 된 한국어가 없음', not ko and not a.errs, str(ko))
        a.close()


def t_day_indent(b, url):
    print('[하루 영수증·타임라인: 할 일은 조금 뒤, 줄 사이를 넓게]')
    L = '가나다라마바사아자차카타파하' * 3
    I = [item(1, typ='ev', start=420, end=480, title='아침 운동'), item(2, typ='ev', start=600, end=660, title='방 정리'), item(3, start=600, title='책상 닦기', parent='ci2'), item(4, start=600, title=L, parent='ci2', done=True),
         item(5, typ='ev', start=720, end=780, title='점심 약속'), item(6, start=780, title='택배 보내기'), item(7, start=840, title='장보기 ' + L), item(8, typ='ev', start=900, end=960, title='낱말 여러 개로 된 아주 긴 이름을 여기에 다 적어 두기 ' + L),
         item(9, typ='ev', start=1020, end=1080, title='산책'), item(10, typ='ev', start=1200, end=1260, title='취침 준비')]
    a = App(b, url, {'items': I})
    a.ev('fontReady()')
    # 그리는 자리를 적음: 글자 [글, x, 줄 가운데, 굵기, 오른쪽 끝], 네모 [x, 가운데], 점 [가운데], 세로선 [위, 아래]
    # 줄 가운데 = 기준선에서 '가' 높이의 반을 뺀 것(drawReceipt의 off와 같음). 글자 높이를 정수로 재는 브라우저에서는 굵기마다 기준선이 1픽셀까지 달라 기준선끼리 견주면 안 됨
    js = """([v,f,W])=>{const P=CanvasRenderingContext2D.prototype,k={t:P.fillText,r:P.roundRect,a:P.arc,l:P.fillRect},o={t:[],b:[],a:[],l:[]};
      P.fillText=function(t,x,y){const g=this.measureText('가');if(this.getTransform().a>.5)o.t.push([t,x,y-(g.actualBoundingBoxAscent-g.actualBoundingBoxDescent)/2,/^bold/.test(this.font)?700:+(this.font.match(/^[1-9]00/)||[400])[0],x+this.measureText(t).width]);return k.t.apply(this,arguments)};
      P.roundRect=function(x,y,w,h,r){if(r===1.5)o.b.push([x,y+h/2]);return k.r.apply(this,arguments)};P.arc=function(x,y){o.a.push(y);return k.a.apply(this,arguments)};
      P.fillRect=function(x,y,w,h){if(w===1.2)o.l.push([y,y+h]);return k.l.apply(this,arguments)};
      try{drawReceipt(W,2,v,f)}finally{P.fillText=k.t;P.roundRect=k.r;P.arc=k.a;P.fillRect=k.l}
      return{...o,P:rollPad(),e:W-rollPad()}}"""
    bad = []
    for pp, W in [('53', 276), ('58', None), ('80', None), ('a4', 'a5'), ('a4', 'b6'), ('a4', 'a6')]:
        a.ev(f"paper='{pp}'")
        if pp == 'a4':
            a.ev(f"diary='{W}'")
            w, wf = a.ev('Math.round(RW58*DIARY[diary].w/58)'), a.ev('Math.round(240*DIARY[diary].w/58/PRINT_SCALE)')
        else:
            w = wf = a.ev('Math.round(240*rollMM()/48/PRINT_SCALE)')
        for v, f, n0, ln in [('day', 'rc', 44, 18), ('day', 'flow', 50, 17)]:
            g = a.pg.evaluate(js, [v, f, w if f == 'rc' else wf])
            nx = g['P'] + n0
            ev = [t for t in g['t'] if t[3] == 700 and abs(t[1] - nx) < .01]
            # 할 일 네모와 이름은 모두 같은 세로줄(타임라인은 옆으로 이어 적은 것이 있어 줄마다 첫 칸)
            first = {}
            for x, y in g['b']:
                first[round(y, 2)] = min(x, first.get(round(y, 2), 999))
            nm = [t for t in g['t'] if t[3] == 400 and abs(t[1] - nx - 4.9 - 15) < .01]
            over = [t[0] for t in ev + nm if t[4] > g['e'] + .5]
            if len(g['b']) != 4 or any(abs(x - nx - 4.9) > .01 for x in first.values()) or len(nm) < 6 or over:
                bad.append(f"{pp} {W} {f} 자리 {g['b']} {len(nm)} {over}")
            # 줄 간격: 할 일 앞은 ln+2.17, 일정 앞은 거기에 0.9 더, 두 줄로 바뀐 이름의 둘째 줄은 ln
            z = {}
            for t in ev + nm:
                z.setdefault(round(t[2], 1), t)
            Y = sorted((t[2], t[3], t[0]) for t in z.values())
            kind = lambda t: 'ev' if t.startswith(('방 정리', '점심', '산책', '취침', '낱말')) else 'td' if t.startswith(('책상', '가나다라', '택배', '장보기')) else ''
            seen = set()
            for p, q in zip(Y, Y[1:]):
                d = q[0] - p[0]
                if d > 26:
                    continue  # 구역 사이
                k = kind(q[2]) if not (q[2].startswith('가') and (q[1] == 700 or p[2].startswith((*L[:14], '장보기')))) else ''
                seen.add(k)
                want = ln + {'ev': 3.07, 'td': 2.17, '': 0}[k]
                if abs(d - want) > .1:
                    bad.append(f'{pp} {W} {f} 간격 {p[2][:6]}→{q[2][:6]} {d:.2f}')
            if seen != {'ev', 'td', ''}:
                bad.append(f'{pp} {W} {f} 못 잰 것 {seen}')
            if f == 'flow':
                # 점은 그 줄 가운데, 세로선은 첫 점에서 마지막 일정 점까지 끊기지 않음
                D, S = g['a'], g['l']
                tm = {t[0]: t[2] for t in g['t'] if t[3] == 500}
                gap = [round(q - p, 2) for p, q in zip(D, list(tm.values()))]
                if len(D) != 7 or max(gap) - min(gap) > .1 or [round(s[0], 2) for s in S] != [round(d, 2) for d in D[:5]] or [round(s[1], 2) for s in S] != [round(d, 2) for d in D[1:6]]:
                    bad.append(f'{pp} {W} 점과 선 {D} {S} {gap}')
    check('할 일 네모와 이름이 모두 한 세로줄, 줄 사이가 정한 만큼(두 줄 이름은 붙여서), 긴 이름도 종이 안(용지 여섯 가지)', not bad and not a.errs, f'{len(bad)}: {bad[:4]} {a.errs}')
    # 시계와 한 일 정리는 그대로
    a.ev("paper='53'")
    g = a.pg.evaluate(js, ['clock', 'rc', 276])
    h = a.pg.evaluate(js, ['day', 'review', 276])
    check('시계 목록과 한 일 정리는 그대로', all(abs(x - 48) < .01 for x, _ in g['b']) and [round(q - p, 2) for p, q in zip(h['a'], h['a'][1:])].count(17) >= 4 and all(abs(p[1] - q) < .01 for p, q in zip(h['l'], h['a'][1:])), f"{g['b']} {h['a']} {h['l']}")
    a.close()


# ---------- 14-3. 줄맞춤: 그려진 점으로 잼 ----------
def t_percent_only(b, url):
    print('[완료율: 이름 없이 퍼센트만]')
    st = {'items': [item(1, title='가', done=True), item(2, title='나', done=True), item(3, title='다'), item(4, typ='ev', end=660, title='라')]}
    # 합계 줄에 숫자만, 보이는 오른쪽 끝이 실선 끝과 같은지(찍힌 점으로 잼)
    js = """(w)=>{const out=[];for(const pp of ['53','58','80'])for(const [v,f] of [['day','rc'],['day','flow'],['day','review'],['clock','rc'],['week','rc']]){paper=pp;const W=Math.round(240*rollMM()/48/PRINT_SCALE),sc=rollMM()*24/W,P=rollPad(),C=CanvasRenderingContext2D.prototype,o=C.fillText,T=[];
      C.fillText=function(t,x,y){T.push([String(t),x,y,this.font]);return o.apply(this,arguments)};const cv=drawReceipt(W,sc,v,f);C.fillText=o;
      const q=T.filter(t=>/^\\d+%$/.test(t[0])),y=q[0]?.[2],d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let r=-1,l=1e9;
      for(let v=Math.round((y-15)*sc);v<(y+1)*sc;v++)for(let u=0;u<cv.width;u++)if(d[(v*cv.width+u)*4]<128){r=Math.max(r,u);l=Math.min(l,u)}
      out.push([pp,v+f,q.length,+((r+1)/sc-(W-P)).toFixed(2),l/sc>W/2,T.some(t=>Math.abs(t[2]-y)<8&&t[0].includes(w))])}return out}"""
    for lang, w in (('ko', '완료율'), ('en', 'Done'), ('ja', '達成率')):
        a = App(b, url, st, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.ev('fontReady()')
        r = a.ev(f"({js})({json.dumps(w)})")
        bad = [x for x in r if x[2] != 1 or abs(x[3]) > 0.5 or not x[4] or x[5]]
        check(f'{lang}: 영수증 합계는 퍼센트 숫자만, 오른쪽 끝이 실선 끝(용지 셋, 다섯 가지)', len(r) == 15 and not bad, str(bad))
        a.close()


def touch(a):
    """손가락 하나로 누르고 끎. path = [(x, y, 다음까지 기다릴 ms), …]"""
    cd = a.ctx.new_cdp_session(a.pg)

    def T(kind, x=0, y=0):
        cd.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind in ('touchEnd', 'touchCancel') else [{'x': x, 'y': y}]})
    return T


def turn_open(b, url, w=393, h=793, lang='ko', extra=None):
    """12월(도장이 많아 밑이 긺)과 1월은 짧게, 11월은 6주. 지어낸 기록"""
    L = [item(100 * i + d, date=f'2026-11-{d:02d}', title=t, done=True) for i, t in enumerate(['산책', '빨래', '독서', '청소', '요리', '운동']) for d in range(1, 9)]
    st = {'items': [*L, item(1, title='물 주기'), {**item(2, date='2026-11-10', typ='ev', end=660, title='점심'), 'mo': True}],
          'mevs': {'2026-11-11': ['전시 보기'], '2026-12-03': ['영화']}, 'mrng': [{'s': '2026-11-24', 'e': '2026-12-08', 't': '방 꾸미기'}], **(extra or {})}
    ctx = b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, st, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
    a.pg.tap('[data-v=month]')
    a.pg.wait_for_timeout(500)
    return a


# [보는 달, 장 수, #mpg에 정해 둔 높이, #mpg 높이 - 보는 장 높이, 화면 전체에서 밑에 남는 자리(다시 그렸을 때와 견줌)]
TURN = """(()=>{const g=$('mpg'),D=document.documentElement,h=D.scrollHeight,o=[sel.slice(0,7),mPg,g.children.length,g.style.height,g.offsetHeight-g.firstElementChild.offsetHeight];renderMonth();return[...o,h-D.scrollHeight]})()"""


def t_month_turn(b, url):
    print('[한달: 옆으로 밀어 달 넘기기]')
    a = turn_open(b, url)
    T = touch(a)
    N, D_, O = '2026-11', '2026-12', '2026-10'

    def swipe(x0, x1, n, back=None, end='touchEnd', y=330, rest=0):
        T('touchStart', x0, y)
        for i in range(1, n + 1):
            T('touchMove', x0 + (x1 - x0) * i / n, y)
            a.pg.wait_for_timeout(16)
        # 미는 동안: 두 달이 나란히(사이 틈 없음), 둘 다 안 잘림
        mid = a.ev("(()=>{const g=$('mpg'),R=[...g.children].map(e=>e.getBoundingClientRect()).sort((p,q)=>p.left-q.left);return[R.length,R.slice(1).every((r,i)=>Math.abs(r.left-R[i].right)<.6),g.offsetHeight>=Math.max(...[...g.children].map(c=>c.offsetHeight))]})()")
        for i in range(1, 9 if back is not None else 0):
            T('touchMove', x1 + (back - x1) * i / 8, y)
            a.pg.wait_for_timeout(16)
        a.pg.wait_for_timeout(rest)
        a.ev("window.HH=[];(function f(){if(!window.HH)return;const g=$('mpg');HH.push([g.offsetHeight,g.firstElementChild.getBoundingClientRect().left]);requestAnimationFrame(f)})();0")
        T(end)
        now = a.ev("[sel.slice(0,7),$('mon').textContent]")  # 놓자마자 제목도 바뀜
        a.pg.wait_for_timeout(500)
        h = a.ev('(()=>{const h=HH;HH=null;return h})()')
        hs, xs = [x[0] for x in h], [abs(x[1]) for x in h]
        while len(xs) > 2 and abs(xs[0] - xs[1]) < .1:  # 손을 떼기 전에 적힌 장면은 뺌(컴퓨터가 느리면 여러 장)
            xs.pop(0)
        return mid, now, hs in (sorted(hs), sorted(hs, reverse=True)), all(p >= q - 0.6 for p, q in zip(xs[1:], xs[2:])), a.ev(TURN)

    for pg, name in ((0, '일정 달력'), (1, '도장 달력')):
        bad = []
        a.ev(f"sel='{TODAY}';render();mGo({pg})")
        for what, arg, to in [('천천히 다음 달', dict(x0=340, x1=60, n=24), D_), ('천천히 지난달', dict(x0=60, x1=340, n=24), N), ('빠르게 다음 달', dict(x0=300, x1=180, n=3), D_), ('빠르게 지난달', dict(x0=100, x1=220, n=3), N),
                              ('한 번 더 지난달', dict(x0=60, x1=340, n=12), O), ('다시 다음 달', dict(x0=340, x1=60, n=12), N), ('밀다 되돌림', dict(x0=340, x1=150, n=12, back=335), N), ('멀리 갔다 되튕김', dict(x0=340, x1=40, n=12, back=200), N),
                              ('조금만 밀고 놓음', dict(x0=340, x1=290, n=14, rest=150), N), ('빨리 밀다 멈추고 놓음', dict(x0=340, x1=280, n=3, rest=200), N), ('밀다 취소', dict(x0=340, x1=150, n=12, end='touchCancel'), N)]:
            g = swipe(**arg)
            if g[0][0] < 2 or g[0][1:] != [True, True] or g[1][0] != to or f"{int(to[5:])}월" not in g[1][1] or not g[2] or not g[3] or g[4] != [to, pg, 1, '', 0, 0]:
                bad.append(f'{what} {g}')
        check(f'{name}: 열한 가지로 밀어도 한 달씩만 넘어가고, 같은 달력 그대로, 높이·움직임은 한 방향, 끝나면 밑에 빈 자리 없음', not bad and not a.errs, f'{bad} {a.errs}')
    a.ev(f"mPg=0;sel='{TODAY}';render()")
    # 잇달아 튕기기: 미끄러지는 중에 또 밀어도 한 번에 한 달
    for i in range(3):
        T('touchStart', 300, 330)
        for x in (260, 210, 150):
            T('touchMove', x, 330)
            a.pg.wait_for_timeout(16)
        T('touchEnd')
        a.pg.wait_for_timeout(60)
    a.pg.wait_for_timeout(500)
    r = a.ev(TURN)
    check('잇달아 세 번 튕기면 세 달(해도 넘어감)', r == ['2027-02', 0, 1, '', 0, 0], str(r))
    # 달 버튼과 같은 결과
    a.ev(f"sel='{TODAY}';render()")
    a.pg.tap('#next')
    q = a.ev("[sel,$('mon').textContent,$('wkn').textContent,$('vMonth').innerHTML]")
    a.ev(f"sel='{TODAY}';render()")
    swipe(340, 60, 8)
    check('밀어서 넘긴 달은 달 버튼으로 넘긴 달과 화면이 똑같음', a.ev("[sel,$('mon').textContent,$('wkn').textContent,$('vMonth').innerHTML]") == q)
    # 손가락이 닿거나 미는 중에 다시 그려져도(다른 탭·글꼴) 이어지고, 밑에 빈 자리가 안 남음
    a.ev(f"sel='{TODAY}';render();scrollTo(0,0)")
    bad = []
    T('touchStart', 200, 500)
    a.ev('render();0')
    for i in range(1, 11):
        T('touchMove', 200, 500 - 30 * i)
        a.pg.wait_for_timeout(16)
    T('touchEnd')
    a.pg.wait_for_timeout(450)
    r = a.ev(TURN)
    if r != [N, 0, 1, '', 0, 0]:
        bad.append(f'위로 {r}')
    a.ev('scrollTo(0,0)')
    T('touchStart', 340, 330)
    for i in range(1, 13):
        T('touchMove', 340 - 20 * i, 330)
        if i == 6:
            a.ev('render();0')
        a.pg.wait_for_timeout(16)
    T('touchEnd')
    a.pg.wait_for_timeout(500)
    a.pg.touchscreen.tap(200, 700)
    r = a.ev(TURN)
    if r[2:] != [1, '', 0, 0]:
        bad.append(f'옆으로 {r}')
    check('손가락이 닿은 채 다시 그려져도 밑에 빈 자리가 안 남음', not bad and not a.errs, f'{bad} {a.errs}')
    # 비스듬히 위로: 달은 그대로, 화면만 움직임
    a.pg.set_viewport_size({'width': 393, 'height': 600})
    a.ev(f"mPg=0;sel='{TODAY}';render();scrollTo(0,0)")
    T('touchStart', 250, 450)
    for i in range(1, 13):
        T('touchMove', 250 - 6 * i, 450 - 20 * i)
        a.pg.wait_for_timeout(16)
    T('touchEnd')
    a.pg.wait_for_timeout(500)
    r = [a.ev('scrollY') > 60, a.ev('sel')]
    check('비스듬히 위로 밀면 달은 안 넘어가고 화면만 움직임', r == [True, TODAY], str(r))
    a.pg.set_viewport_size({'width': 393, 'height': 793})
    a.ev('scrollTo(0,0)')
    # 꾹 누르고 옆으로: 달이 안 넘어가고 기간 적기 / 일정 옮기기
    AT = "(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})"

    def hold(p, q):
        T('touchStart', *p)
        a.pg.wait_for_timeout(420)
        for i in range(1, 13):
            T('touchMove', p[0] + (q[0] - p[0]) * i / 12, p[1] + (q[1] - p[1]) * i / 12)
            a.pg.wait_for_timeout(16)
        n = a.ev("$('mpg').children.length")
        T('touchEnd')
        a.pg.wait_for_timeout(900)
        return n
    p, q = a.ev(AT + "('.gw .mc[data-go=\"2026-11-17\"]')"), a.ev(AT + "('.gw .mc[data-go=\"2026-11-20\"]')")
    n = hold(p, q)
    r = [n, a.ev("[$('mevSheet').open,$('mevSheet').dataset.k,$('mevSheet').dataset.e,sel.slice(0,7)]")]
    check('꾹 누르고 옆으로 끌면 달이 안 넘어가고 그 기간 적는 창', r == [1, [True, '2026-11-17', '2026-11-20', N]] and not a.errs, f'{r} {a.errs}')
    a.ev("$('mevSheet').close()")
    a.pg.wait_for_timeout(600)
    p, q = a.ev(AT + "('.mbar[data-mv=\"m:0:2026-11-11\"]')"), a.ev(AT + "('.gw .mc[data-go=\"2026-11-14\"]')")
    n = hold(p, q)
    r = [n, a.ev("[mevs['2026-11-11'],mevs['2026-11-14'],sel.slice(0,7)]")]
    check('일정을 꾹 눌러 옆으로 옮겨도 달이 안 넘어감', r == [1, [None, ['전시 보기'], N]] and not a.errs, f'{r} {a.errs}')
    # 밀고 난 자리의 칸이 눌리지 않음. 누르면 고르기, 다시 누르면 그날 창. 창이 뜬 채 밀면 창이 닫히고 달이 넘어감
    a.ev(f"sel='{TODAY}';render();mTapSel=null")
    c = a.ev(AT + "('.gw .mc[data-go=\"2026-11-12\"]')")
    r = [swipe(c[0], c[0] - 150, 6, y=c[1])[1][0], a.ev("[sel,!!$('mevSheet')?.open]")]
    a.ev(f"sel='{TODAY}';render()")
    a.pg.wait_for_timeout(400)
    a.pg.touchscreen.tap(*c)
    a.pg.wait_for_timeout(200)
    r.append(a.ev("[sel,!!$('mevSheet')?.open]"))
    a.pg.touchscreen.tap(*a.ev(AT + "('.gw .mc[data-go=\"2026-11-12\"]')"))
    a.pg.wait_for_timeout(600)
    r.append(a.ev("[sel,$('mevSheet').open]"))
    y = a.ev("document.querySelector('.gw .mc[data-go=\"2026-11-12\"]').getBoundingClientRect().top+20")
    swipe(340, 80, 10, y=y)
    a.pg.wait_for_timeout(500)
    r.append(a.ev("[sel,$('mevSheet').open,$('vMonth').getBoundingClientRect().left>=0,$('vMonth').style.transform]"))
    check('민 자리의 칸은 안 눌리고, 칸 누르기·그날 창은 그대로, 창이 뜬 채 밀면 창을 닫고 넘어감', r[:4] == [D_, ['2026-12-01', False], ['2026-11-12', False], ['2026-11-12', True]] and r[4][:3] == ['2026-12-01', False, True] and not r[4][3] and not a.errs, f'{r} {a.errs}')
    # 트랙패드: 한 번 밀 때 한 달(뒤따라 굴러가는 것은 안 셈)
    a.ev(f"sel='{TODAY}';render()")
    a.pg.mouse.move(200, 330)
    for d in (30, 60, 80, 60, 45, 35, 30, 28, 26, 20, 10):
        a.pg.mouse.wheel(d, 0)
        a.pg.wait_for_timeout(60)
    r = [a.ev('sel')]
    a.pg.wait_for_timeout(400)
    a.pg.mouse.wheel(-60, 0)
    a.pg.wait_for_timeout(500)
    r.append(a.ev('sel'))
    check('트랙패드로 한 번 밀면 한 달', r == ['2026-12-01', '2026-11-01'] and not a.errs, f'{r} {a.errs}')
    a.close()


# 도장·영수증 그림의 그려진 자리(px): 왼쪽·위·오른쪽·아래 끝, 칠해진 점의 수. 가는 획도 세게 반쯤 어두운 점까지
INKS = """async ([png,Z])=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const x=cv.getContext('2d');x.drawImage(im,0,0);
return['.mstp svg','.rcp svg'].map(s=>{const r=document.querySelector('#vMonth '+s).getBoundingClientRect(),X=Math.round((r.left-2)*Z),Y=Math.round((r.top-2)*Z),W=Math.round((r.width+4)*Z),H=Math.round((r.height+4)*Z),d=x.getImageData(X,Y,W,H).data,a=[1e9,1e9,-1,-1];let n=0;
for(let i=0;i<W*H;i++)if(d[i*4]<128){const u=i%W,v=i/W|0;n++;a[0]=Math.min(a[0],u);a[1]=Math.min(a[1],v);a[2]=Math.max(a[2],u+1);a[3]=Math.max(a[3],v+1)}return[...a.map((v,i)=>+((v+(i%2?Y:X))/Z).toFixed(2)),Math.round(n/Z/Z)]})}"""


def t_month_stamp(b, url):
    print('[한달: 도장 아이콘]')
    bad, L = [], []
    for w in (320, 375, 393, 430):
        for lang in ('ko', 'en', 'ja'):
            ctx = b.new_context(viewport={'width': w, 'height': 850}, device_scale_factor=6, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
            a = App(b, url, {'items': [item(1, done=True)], 'mevs': {'2026-11-11': ['전시 보기']}}, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
            a.pg.tap('[data-v=month]')
            a.pg.wait_for_timeout(300)
            for pg in (0, 1):
                if pg:
                    a.pg.tap('.mstp')
                    a.pg.wait_for_timeout(300)
                s, r = a.pg.evaluate(INKS, [base64.b64encode(a.pg.screenshot()).decode(), 6])
                e = a.ev("(()=>{const g=document.querySelector('#vMonth :is(.mg,.smg)').getBoundingClientRect();return[g.right,mPg,document.querySelector('.mstp').getAttribute('aria-pressed'),document.documentElement.scrollWidth<=innerWidth]})()")
                g = {'위': round(s[1] - r[1], 2), '밑': round(s[3] - r[3], 2), '오른쪽 끝': round(r[2] - e[0], 2), '사이': round(r[0] - s[2], 2)}
                L.append([w, lang, pg, g, s[4], r[4]])
                # 그림은 누르면 가는 달력: 일정 달력에서는 도장(손잡이가 있음), 도장 달력에서는 달력(점 다섯)
                k = a.ev("(()=>{const s=document.querySelector('.mstp svg'),p=[...s.querySelectorAll('path')].map(p=>p.getAttribute('d'));return[s.querySelectorAll('rect').length,Math.max(...p.map(d=>(d.match(/M/g)||[]).length))]})()")
                if k != [1, 5 if pg else 1]:
                    bad.append(f'{w} {lang} {pg} 그림이 다름 {k}')
                if abs(g['위']) > 0.2 or abs(g['밑']) > 0.2 or abs(g['오른쪽 끝']) > 0.35 or not 17 <= g['사이'] <= 21.5 or e[1:] != [pg, 'true' if pg else 'false', True]:
                    bad.append(f'{w} {lang} {pg} {g} {e}')
            a.close()
    check('폭 네 가지·세 언어: 도장(달력) 그림과 영수증의 위·밑선이 한 줄, 영수증 오른쪽 끝은 달력 끝, 도장 달력에서는 달력 그림으로 바뀜', not bad, '; '.join(bad[:4]) or '')
    print('    잰 값(폭, 언어, 쪽, 차이, 칠한 넓이 도장·영수증):', L[0], L[1])
    a = turn_open(b, url)
    r = [a.ev('[mPg,!!document.querySelector(".mpp.pg2"),document.querySelectorAll("#vMonth .mdots").length]')]
    a.pg.tap('.mstp')
    r.append(a.ev('[mPg,!!document.querySelector(".mpp.pg2"),sel,scrollY]'))
    a.pg.tap('#next')
    r.append(a.ev('[mPg,sel]'))
    a.pg.tap('.mstp')
    r.append(a.ev('[mPg,!!document.querySelector(".mpp.pg2"),sel]'))
    a.pg.tap('.mstp')
    a.pg.tap('.pg2 .smd[data-go="2026-12-03"]')
    r.append(a.ev('[mPg,sel,!!$("mevSheet")?.open]'))
    a.pg.tap('.mstp')
    a.pg.tap('[data-v=week]')
    a.pg.tap('[data-v=month]')
    r.append(a.ev('[mPg]'))
    check('누르면 도장 달력, 다시 누르면 일정 달력. 달을 넘겨도 그대로, 날짜를 누르면 일정 달력의 그날, 한달을 새로 열면 일정 달력',
          r == [[0, False, 0], [1, True, TODAY, 0], [1, '2026-12-01'], [0, False, '2026-12-01'], [0, '2026-12-03', False], [0]] and not a.errs, f'{r} {a.errs}')
    # 영수증은 보고 있는 달력의 것
    r = []
    for i in range(2):
        a.pg.tap('.rcp')
        a.pg.wait_for_timeout(500)
        r.append(a.ev("[rcPlan,document.querySelectorAll('#rcw img').length>0]"))
        a.pg.tap('#rcClose')
        a.pg.wait_for_timeout(300)
        a.pg.tap('.mstp')
    check('영수증은 보고 있는 달력의 것', r == [[True, True], [False, True]] and not a.errs, f'{r} {a.errs}')
    # 그날 창이 뜬 채 도장을 누르면 창이 닫히고 바뀜
    a.ev(f"mPg=0;sel='{TODAY}';render();openMev('2026-11-11')")
    a.pg.wait_for_timeout(600)
    a.ev("document.querySelector('.mstp').click()")
    a.pg.wait_for_timeout(600)
    r = a.ev("[mPg,$('mevSheet').open,$('vMonth').style.transform]")
    check('그날 창이 뜬 채 누르면 창이 닫히고 도장 달력', r == [1, False, ''] and not a.errs, f'{r} {a.errs}')
    # 자판으로: 엔터로 바꿔도 초점이 그 단추에
    a.ev("document.querySelector('.mstp').focus()")
    a.pg.keyboard.press('Enter')
    r = a.ev("[mPg,document.activeElement.className]")
    check('자판으로 눌러도 바뀌고 초점은 그 단추에', r == [0, 'mstp'] and not a.errs, f'{r} {a.errs}')
    a.close()


def t_receipt_align(b, url):
    print('[영수증 줄맞춤]')
    # 한 자리·두 자리 날짜가 모두 있는 달을 그려, 요일·숫자·일정 이름이 실제로 찍힌 자리의 왼쪽 끝(칸 왼쪽에서 4)을 잼. 이름은 바로 위 숫자와의 차이도
    js = """()=>{const P0=CanvasRenderingContext2D.prototype,f=P0.fillText,R=[];
      for(const [pn,pp,dw] of [['53','53'],['58','58'],['80','80'],['A6','a4',46],['A5','a4',58]]){paper=pp;const W=dw?Math.round(RW58*dw/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=dw?Math.round(dw*300/25.4)/W:rollMM()*24/W,P=rollPad(),cw=(W-P*2)/7;
        const at=[],ttl=[],nm=[];P0.fillText=function(t,x,y){const m=this.getTransform();if(/^(500|700|bold) 9px/.test(this.font))nm.push([t,x,y,/^500/.test(this.font)?0:1.8]);if(m.a<sc*.5){(/^\\d+$/.test(t)||WD.includes(t)?at:ttl).push([t,m.e/sc,m.f/sc])}return f.apply(this,arguments)};
        rcPlan=true;mPlanForm='cal';const cv=drawReceipt(W,sc,'month');rcPlan=false;P0.fillText=f;
        const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,ink=(x0,x1,y0,y1)=>{let a=1e9,b=-1;for(let y=Math.round(y0*sc);y<y1*sc;y++)for(let x=Math.max(0,Math.round(x0*sc));x<Math.min(cv.width,x1*sc);x++)if(d[(y*cv.width+x)*4]<128){a=Math.min(a,x);b=Math.max(b,x)}return [a/sc,(b+1)/sc]};
        const L=(x,y0,y1)=>{const i=Math.floor((x-P+2)/cw);return (ink(P+cw*i+2.5,P+cw*i+cw*.85,y0,y1)[0]-P-cw*i-4)},off=at.map(q=>L(q[1],q[2]-3.8,q[2]+3.8)),nx=nm.map(q=>L(q[1],q[2]-7.2+q[3],q[2]+1.2-q[3])),nms=nm.map((q,j)=>{const c=Math.floor((q[1]-P+2)/cw);let k=-1;at.forEach((o,i)=>{if(i>6&&Math.floor((o[1]-P+2)/cw)===c&&o[2]<q[2])k=i});return Math.max(Math.abs(nx[j]),Math.abs(nx[j]-off[k]))});
        const [tp,tq]=ink(P,W-P,ttl[0][2]-8,ttl[0][2]+7);
        R.push([pn,at.length,Math.max(...off.map(Math.abs)),nms.length,Math.max(...nms),Math.abs((tp+tq)/2-W/2)])}
      return R}"""
    st = {'mevs': {'2026-11-02': ['가방'], '2026-11-10': ['책 읽기'], '2026-11-13': ['Apple', '학교'], '2026-11-30': ['집']}, 'mrng': [{'s': '2026-11-05', 'e': '2026-11-11', 't': '여행'}]}
    for lang in ('ko', 'en', 'ja'):
        a = App(b, url, st, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.ev('fontReady()')
        r = a.ev(js)
        check(f'{lang}: 한달 일정 달력의 요일·한 자리·두 자리 숫자·그 밑 이름(하루·긴 일정)의 왼쪽 끝이 한 줄(용지 다섯 가지)', all(x[1] == 37 and x[2] < 0.45 and x[3] >= 6 and x[4] < 0.45 for x in r) and not a.errs, f'{r} {a.errs}')
        check(f'{lang}: 제목은 종이 한가운데', all(x[5] < 0.4 for x in r), str(r))
        a.close()
    # 빈 줄 채우기: 그날 긴 일정이 없으면 첫 줄부터, 있으면 바로 밑. 글자끼리·긴 일정 테두리와 안 겹치고 달력 선·종이 안
    js = """()=>{const P0=CanvasRenderingContext2D.prototype,f=P0.fillText,A=P0.arc,LT=P0.lineTo,R=[];
      for(const [pn,pp,dw] of [['53','53'],['58','58'],['80','80'],['A6','a4',46],['A5','a4',58]]){paper=pp;const W=dw?Math.round(RW58*dw/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=dw?Math.round(dw*300/25.4)/W:rollMM()*24/W,P=rollPad(),cw=(W-P*2)/7;
        const T=[],num=[],arcs=[];P0.fillText=function(t,x,y){const m=this.getTransform(),z=+/([\\d.]+)px/.exec(this.font)[1];if(m.a<sc*.5){if(/^\\d+$/.test(t))num.push([+t,m.e/sc,m.f/sc])}else if(z<=9){const w=this.measureText(t).width;T.push({t,x,y,r:x+w,b:/^(700|bold)/.test(this.font)})}return f.apply(this,arguments)};
        P0.arc=function(x,y,r){if(r<8)arcs.push([x,y,r]);return A.apply(this,arguments)};
        rcPlan=true;mPlanForm='cal';const cv=drawReceipt(W,sc,'month');const weeks=rcLines('month').find(o=>o.k==='pcal').weeks;rcPlan=false;P0.fillText=f;P0.arc=A;
        const row=t=>{const q=T.find(o=>o.t.startsWith(t)),n=num.filter(o=>o[2]<q.y).pop();return +(q.y-n[2]).toFixed(1)};
        const hit=[];T.forEach((a,i)=>T.forEach((c,j)=>{if(j>i&&Math.abs(a.y-c.y)<8&&a.x<c.r-.6&&c.x<a.r-.6)hit.push(a.t+'/'+c.t)}));
        /* 테두리: 왼쪽 둥근 끝(가운데-반지름)이 칸 안, 오른쪽 둥근 끝이 옆 이름과 2.5 넘게 떨어짐 */
        const out=T.filter(o=>o.x<P||o.r>W-P+1.2).map(o=>o.t),al=Math.min(...arcs.map(q=>q[0]-q[2]))-P+.01,gap=Math.min(...arcs.flatMap(([x,y,r])=>T.filter(o=>!o.b&&Math.abs(o.y-y)<r+4&&o.x>x).map(o=>o.x-x-r)));
        const over=arcs.flatMap(([x,y,r])=>T.filter(o=>!o.b&&Math.abs(o.y-y)<r+2.5&&o.x<x+r&&o.r>x-r).map(o=>o.t));
        R.push([pn,['치과','영화','병원','둘째'].map(row),hit,out,+al.toFixed(2),+gap.toFixed(2),over])}
      return R}"""
    st = {'mevs': {'2026-11-03': ['치과'], '2026-11-05': ['둘째 줄'], '2026-11-07': ['영화 보기', '동네 도서관 큰 책장 정리'], '2026-11-13': ['병원'], '2026-11-24': ['가나다라마바사아자차카'], '2026-11-23': ['가', '나', '다', '라']},
          'mrng': [{'s': '2026-11-04', 'e': '2026-11-06', 't': '집 정리'}, {'s': '2026-11-09', 'e': '2026-11-12', 't': '바다 여행'}, {'s': '2026-11-10', 'e': '2026-11-17', 't': '방 꾸미기'}, {'s': '2026-11-21', 'e': '2026-11-22', 't': '아주 긴 이름의 이틀짜리 주말 일정'}, {'s': '2026-11-23', 'e': '2026-11-24', 't': '이틀 종일 걸리는 큰 이사와 청소'}, {'s': '2026-11-25', 'e': '2026-12-02', 't': '전시'}]}
    st['items'] = [item(i, d, 'ev', 600 + i, 660 + i, t, mo=True, star=True) for i, (d, t) in enumerate([('2026-11-19', '이른 약속'), ('2026-11-19', '가나다라마바사아자차카타파하'), ('2026-11-19', '동네 도서관 큰 책장 정리하기'), ('2026-11-11', '긴 일정 밑에 여러 줄'), ('2026-11-23', '마')])]  # "한달에 표시"를 켠 하루 일정
    a = App(b, url, st)
    a.ev('fontReady()')
    r = a.ev(js)
    check('한달 일정 달력: 긴 일정이 없는 날은 첫 줄부터, 있는 날은 바로 밑(용지 다섯 가지)', all(abs(x[1][0] - x[1][1]) < 0.1 and 16 < x[1][0] < 17.5 and all(abs(q - x[1][0] - 13) < 0.1 for q in x[1][2:]) for x in r) and not a.errs, f'{r} {a.errs}')
    check('한달 일정 달력: 이름끼리·긴 일정과 안 겹치고 테두리는 달력 선 안, 옆 이름과 틈', all(not x[2] and not x[3] and x[4] >= 0 and x[5] > 2.5 and not x[6] for x in r), str(r))
    a.close()
    # 주간 목록은 숫자의 왼쪽 끝을 할 일 이름과(영어는 요일이 넓어 숫자끼리만), 막대는 숫자의 가운데를. 한달 목록의 날짜도: 9와 10이 섞인 주, 한 자리·두 자리 월과 일이 섞인 목록
    nm = ('가', '산책', '집', 'Apple', '나무', '토마토', '책 읽기', '운동', '빨래')
    js = """()=>{const NM=%s,P0=CanvasRenderingContext2D.prototype,f=P0.fillText,F0=P0.fillRect,R=[],sp=a=>Math.max(...a)-Math.min(...a);
      for(const [pn,pp,dw] of [['53','53'],['58','58'],['80','80'],['A6','a4',46],['A5','a4',58]]){paper=pp;const W=dw?Math.round(RW58*dw/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=dw?Math.round(dw*300/25.4)/W:rollMM()*24/W,P=rollPad(),r=[pn];
        let dn;for(const wk of ['list','bar']){wkMode=wk;const at=[],nm=[];P0.fillText=function(t,x,y){const m=this.getTransform();if(m.a<sc*.5&&/^\\d+$/.test(t))at.push([t,m.e/sc,m.f/sc]);else if(NM.includes(t)&&x<P+20)nm.push([x,y]);return f.apply(this,arguments)};const cv=drawReceipt(W,sc,'week');P0.fillText=f;
          const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
          /* 숫자의 잉크: 적은 자리에서 막대·점선 앞까지. 요일과 숫자 사이, 숫자와 막대 사이가 비었는지도 봄 */
          const k=at.map(([t,x,y])=>{let a=1e9,b=-1;const col=q=>{for(let v=Math.round((y-4)*sc);v<(y+4)*sc;v++)if(d[(v*cv.width+q)*4]<128)return 1;return 0};for(let q=Math.round((x-.6)*sc);q<(P+43)*sc;q++)if(col(q)){a=Math.min(a,q);b=Math.max(b,q)}let g=0;for(let q=a-1;q>0&&!col(q);q--)g++;return [wk==='list'?a/sc:(a+b+1)/2/sc,g/sc,P+44-(b+1)/sc]});
          if(wk==='list')dn=nm.map(([x,y])=>{for(let q=Math.round((x-1.2)*sc);;q++)for(let v=Math.round((y-7.5)*sc);v<(y+1.5)*sc;v++)if(d[(v*cv.width+q)*4]<128)return +(q/sc-Math.min(...k.map(o=>o[0]))).toFixed(2)});
          r.push(at.map(q=>q[0]).join(),sp(k.map(q=>q[0])),Math.min(...k.map(q=>q[1])),Math.min(...k.map(q=>q[2])))}
        rcPlan=true;mPlanForm='list';const dot=[],til=[],lead={};P0.fillText=function(t,x,y){if(/600 11px/.test(this.font))(t==='.'?dot:t==='~'?til:[]).push(x);return f.apply(this,arguments)};
        P0.fillRect=function(x,y,w,h){if(w===1.4&&h===1.4)lead[y]=Math.max(lead[y]||0,x);return F0.apply(this,arguments)};drawReceipt(W,sc,'month');P0.fillText=f;P0.fillRect=F0;rcPlan=false;
        const L=dot.filter(x=>x<W/2),D=dot.filter(x=>x>W/2);r.push([L.length,D.length,til.length],Math.max(sp(L),sp(D),sp(til),sp(Object.values(lead))),dn);R.push(r)}
      return R}""" % json.dumps(nm)
    st = {'items': [item(i, date=f'2026-11-{d:02d}', title=nm[i]) for i, d in enumerate((4, 8, 9, 10, 11, 12, 13, 14, 15))], 'rest': {'2026-11-12': True},
          'mevs': {'2026-11-03': ['가'], '2026-11-12': ['나'], '2026-11-30': ['다']},
          'mrng': [{'s': '2026-11-05', 'e': '2026-11-09', 't': '라'}, {'s': '2026-10-30', 'e': '2026-11-11', 't': '마'}, {'s': '2026-11-20', 'e': '2027-01-02', 't': '바'}, {'s': '2026-09-08', 'e': '2026-11-02', 't': '사'}]}
    for lang in ('ko', 'en', 'ja'):
        a = App(b, url, st, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.ev('fontReady()')
        a.ev("sel='2026-11-09'")
        r = a.ev(js)
        check(f'{lang}: 주간 목록은 9와 10이 섞여도 숫자의 왼쪽 끝이{"" if lang == "en" else " 할 일 이름과"} 한 줄, 막대는 숫자의 가운데가 한 줄, 요일과 막대에 안 닿음',
              all(x[1] == x[5] == '9,10,11,12,13,14,15' and x[2] < 0.5 and x[6] < 0.5 and min(x[3], x[7]) > 1.5 and min(x[4], x[8]) > 1.5 and len(x[11]) == 7 and (lang == 'en' or max(map(abs, x[11])) < 0.5) for x in r) and not a.errs, f'{r} {a.errs}')
        check(f'{lang}: 한달 목록의 가운데 점·"~"·점선 끝이 모든 줄에서 한 줄', all(x[9] == [7, 4, 4] and x[10] < 0.01 for x in r), str(r))
        a.close()


# ---------- 14-4. 한달 화면에 보이는 일정은 영수증에도 모두 ----------
def t_plan_same(b, url):
    print('[한달 일정 영수증 = 한달 화면]')
    # 세 종류(긴 일정, 한달에 바로 적은 것, "한달에 표시"를 켠 것)를 따로, 또 한 달에 섞어서. 반복 일정은 켠 그날만, 옆 달 것은 안 나옴
    mo = lambda i, d, t, s=600, **kw: item(i, d, 'ev', s, s + 60, t, mo=True, **kw)
    ONE = [mo(1, '2026-11-03', '늦은 산책', 900), mo(2, '2026-11-03', '이른 병원', 540, star=True), mo(3, '2026-11-12', '동네 도서관 큰 책장 정리하기', star=True),
           mo(4, '2026-11-18', '가나다라마바사아자차카타파하', star=True), mo(5, '2026-11-24', '물 주기', sid='sr1'), item(6, '2026-11-25', 'ev', 600, 660, '물 주기', sid='sr1'),
           item(7, '2026-11-26', 'ev', 600, 660, '꺼 둔 일정', star=True), mo(8, '2026-12-02', '다음 달 일정'), mo(9, '2026-10-31', '지난달 일정'), mo(10, '2026-11-30', '말일 약속')]
    SER = [{'sid': 'sr1', 'type': 'ev', 'title': '물 주기', 'start': 600, 'end': 660, 'cat': 'c1', 'star': False, 'r': 'd', 'from': '2026-11-24', 'skip': []}]
    MEV = {'2026-11-03': ['직접 적은 것'], '2026-11-29': ['가방 사기'], '2026-12-01': ['다음 달 것']}
    # 긴 일정: 적은 차례와 화면 차례가 다르게. 같은 날 시작(짧은 것을 먼저 적음), 다음 주로 이어지는 것이 더 늦게 시작
    RNG = [{'s': '2026-11-28', 'e': '2026-12-03', 't': '전시'}, {'s': '2026-11-05', 'e': '2026-11-06', 't': '짧은 정리'}, {'s': '2026-11-05', 'e': '2026-11-07', 't': '긴 정리'}, {'s': '2026-10-28', 'e': '2026-11-01', 't': '지난달부터'},
           {'s': '2026-11-16', 'e': '2026-11-19', 't': '한 주 안'}, {'s': '2026-11-18', 'e': '2026-11-25', 't': '두 주 여행'}]
    MANY = {'items': [mo(20 + i, '2026-11-11', f'표시 {n}', 600 + i, star=i == 1) for i, n in enumerate('가나다')], 'mevs': {'2026-11-11': ['적음 하나', '적음 둘', '적음 셋']}, 'mrng': [{'s': '2026-11-10', 'e': '2026-11-13', 't': '여행'}]}
    js = """()=>{const imp=impC(),R=[],J=JSON.stringify,sq=s=>s.replace(/\\s/g,'');
      /* 화면: 칸에 그려진 이름(좁은 칸에서 줄이기 전)을 그려진 차례대로. 하루짜리는 날짜, 긴 일정은 시작한 날과 함께 */
      const wks=[...document.querySelectorAll('.mpp:not(.pg2) .mwk')].map(w=>{const ds=[...w.querySelectorAll('.mc')].map(e=>e.dataset.go||'');
          return [...w.querySelectorAll('.mbar')].map(e=>e.dataset.mv[0]==='r'?{sp:1,s:mrng[+e.dataset.mv.slice(2)].s,t:e.dataset.t}:{s:ds[+e.dataset.c],t:e.dataset.t+(e.dataset.im||'')})}),
        by=(a,b)=>a.s<b.s?-1:a.s>b.s?1:0,all=[...new Map(wks.flat().map(o=>[o.s+o.t,o])).values()].sort(by),one=all.filter(o=>!o.sp),rg=all.filter(o=>o.sp),
        hid=[...document.querySelectorAll('.mpp:not(.pg2) .mmo')].reduce((n,e)=>n+ +e.textContent.slice(1),0);
      /* "+n"으로 숨은 것까지: 그날 칸의 읽어 주는 이름에는 모두 있음 */
      const said=[...document.querySelectorAll('.mpp:not(.pg2) .mc[data-go]')].filter(e=>one.some(o=>o.s===e.dataset.go)).map(e=>[e.dataset.go,e.getAttribute('aria-label')]);
      const P0=CanvasRenderingContext2D.prototype,f=P0.fillText;
      rcPlan=true;
      for(const m of ['list','cal']){mPlanForm=m;const L=rcLines('month');let got,want,days;
        if(m==='list'){const e=L.filter(o=>o.k==='ev').map(o=>[o.tm.split('.').map(q=>q.padStart(2,'0')).join('-'),o.l]);got=J(e);want=J(all.map(o=>[o.s.slice(5),o.t]));days=e}
        else{const w=(L.find(o=>o.k==='pcal')||{weeks:[]}).weeks;days=w.flatMap(q=>q.days.flatMap((k,i)=>q.per[i].map(t=>[k.slice(5),t])));got=J([days,w.map(q=>q.rs.map(r=>r.t))]);want=J([one.map(o=>[o.s.slice(5),o.t]),wks.slice(0,w.length).map(q=>q.filter(o=>o.sp).map(o=>o.t))])}
        /* 숨은 것이 있으면 읽어 주는 이름과 견줌: 그날 이름이 같은 차례로 이어져 있음 */
        const same=hid?said.every(([k,a])=>a.includes(days.filter(o=>o[0]===k.slice(5)&&!rg.some(r=>r.t===o[1])).map(o=>o[1]).join(', '))):got===want;
        /* 종이에 실제로 찍힌 글자: 이름이 전부 있고, 중요 표시만 따로 떨어진 줄이 없음 */
        const lost=[];
        for(const [pn,pp,dw] of [['53','53'],['58','58'],['80','80'],['A6','a4',46],['A5','a4',58]]){paper=pp;const W=dw?Math.round(RW58*dw/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=dw?Math.round(dw*300/25.4)/W:rollMM()*24/W;
          const T=[];P0.fillText=function(t){T.push(t);return f.apply(this,arguments)};drawReceipt(W,sc,'month');P0.fillText=f;
          const txt=sq(T.join(''));[...days.map(q=>q[1]),...rg.map(o=>o.t)].forEach(t=>txt.includes(sq(t))||lost.push(pn+' '+t));T.forEach(t=>sq(t)===imp&&lost.push(pn+' 표시만'))}
        R.push([m,same,days.length,lost,same?'':got+' / '+want])}
      rcPlan=false;return [one.length,rg.length,hid,R]}"""
    for nm, st, n, rows in (('한달에 표시한 것만', {'items': ONE, 'series': SER}, [6, 0, 0], [6, 6]), ('바로 적은 것만', {'mevs': MEV}, [2, 0, 0], [2, 2]), ('긴 일정만', {'mrng': RNG}, [0, 6, 0], [6, 0]),
                            ('셋이 섞임', {'items': ONE, 'series': SER, 'mevs': MEV, 'mrng': RNG}, [8, 6, 0], [14, 8]), ('칸이 모자라 "+n"으로 숨은 날', MANY, [2, 1, 4], [7, 6])):
        a = App(b, url, st, before="try{localStorage.setItem('semsem.view','month')}catch(e){}")
        a.ev('fontReady()')
        a.ev("sel='2026-11-15';render()")
        r = a.ev(js)
        check(f'{nm}: 화면의 일정이 목록·달력 영수증에 같은 순서로 모두(용지 다섯 가지)', r[:3] == n and [x[2] for x in r[3]] == rows and all(x[1] and not x[3] for x in r[3]) and not a.errs, f'{r} {a.errs}')
        a.close()


# ---------- 14-5. 주간 목록 할 일의 네모 줄 ----------
def t_week_cols(b, url):
    print('[주간 목록 할 일: 고정된 칸]')
    # 짧은 것·긴 것·한 줄보다 긴 것·중요 표시·일정에 딸린 것·할 일이 아주 많은 날을 섞음. 이름은 세 언어로
    NM = {'ko': (['산책', '방 정리', '물 마시기', '우유 사러 가기', '냉장고 청소하기', '도서관 책 반납하러 가기', '신발장 앞에 쌓아 둔 상자 버리기'], '베란다 화분을 모두 큰 화분으로 옮겨 심고 물을 준 다음 바닥까지 깨끗하게 쓸고 닦기'),
          'en': (['Walk', 'Laundry', 'Buy milk', 'Water the plants', 'Clean the fridge', 'Return library books', 'Throw away the boxes by the door'], 'Move every plant on the balcony into a bigger pot and then water them and sweep the floor well'),
          'ja': (['散歩', '洗濯', '牛乳を買う', '部屋の片づけ', '冷蔵庫の掃除', '図書館に本を返しに行く', '玄関に積んである箱を捨てる'], 'ベランダの植木を全部大きい鉢に植え替えて水をやってから床まできれいに掃いて拭いておく')}
    js = """()=>{const P0=CanvasRenderingContext2D.prototype,f=P0.fillText,rr=P0.roundRect,R=[],sq=s=>s.replace(/\\s/g,'');wkMode='list';
      for(const [pn,pp,dw,nc] of [['53','53',0,2],['58','58',0,2],['80','80',0,3],['A6','a4',46,2],['B6','a4',52,2],['A5','a4',58,2]]){paper=pp;const W=dw?Math.round(RW58*dw/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=dw?Math.round(dw*300/25.4)/W:rollMM()*24/W,P=rollPad(),cw=(W-P*2)/nc,bad=[];
        const B=[],T=[];P0.roundRect=function(x,y,w,h){if(w===10&&h===10)B.push([x,y+5]);return rr.apply(this,arguments)};
        P0.fillText=function(t,x,y){const w=this.measureText(t).width;T.push([t,x,y,w]);return f.apply(this,arguments)};
        drawReceipt(W,sc,'week');P0.fillText=f;P0.roundRect=rr;
        /* 네모: 정한 세로줄에만, 개수는 할 일 수와 같음 */
        const td=items.filter(i=>i.type==='td');if(B.length!==td.length)bad.push('개수 '+B.length+'/'+td.length);
        B.forEach(([x])=>{const c=(x-P)/cw;Math.abs(c-Math.round(c))>1e-6&&bad.push('줄 '+x)});
        /* 네모마다 그 옆 글자(다음 줄로 이어진 것까지)를 모아 이름으로. 옆 이름과 사이, 종이 안 */
        const got=[],rows=[];B.forEach(([x,y],i)=>{const me=T.filter(t=>Math.abs(t[1]-x-15)<3&&Math.abs(t[2]-y)<7)[0];if(!me)return bad.push('이름 없음');
          let s=me[0],yy=me[2];for(;;){const n=T.find(t=>Math.abs(t[1]-me[1])<3&&t[2]>yy+8&&t[2]<yy+17&&!B.some(q=>Math.abs(q[1]-t[2])<7));if(!n||x!==P)break;s+=n[0];yy=n[2]}
          got.push(sq(s));const r=me[1]+me[3];if(r>W-P+.5)bad.push('넘침 '+me[0]);
          const nx=B.find(q=>q[1]===y&&q[0]>x);if(nx&&nx[0]-r<11)bad.push('붙음 '+me[0]);
          const L=rows[rows.length-1];/* 폭은 앱과 같은 식으로: 네모 앞에서 이름까지 15.4 */const e=[x,15.4+me[3]];L&&L.y===y?L.e.push(e):rows.push({y,e:[e]})});
        const want=rcLines('week').filter(o=>o.k==='wtd').flatMap(o=>o.its.map(z=>sq(z.l)));
        if([...got].sort().join('|')!==[...want].sort().join('|'))bad.push('다른 이름 '+got.filter(t=>!want.includes(t)));
        /* 줄 끝에 빈 칸이 있으면 그날 뒤에는 거기 들어갈 것이 없음 */
        let k=0;rcLines('week').filter(o=>o.k==='wtd').forEach(o=>{const its=[...o.its].length,day=[];let n=0;while(n<its){day.push(rows[k]);n+=rows[k++].e.length}
          day.forEach((q,i)=>{const l=q.e[q.e.length-1],free=nc-Math.max(Math.round((l[0]-P)/cw)+1,Math.ceil((l[0]-P+l[1]+12)/cw-1e-9));if(free>0)day.slice(i+1).forEach(z=>z.e.forEach(([,w])=>w<=free*cw&&bad.push('빈 칸 '+i)))})});
        R.push([pn,B.length,rows.length,bad])}
      return R}"""
    for lang, (nm, lg) in NM.items():
        d = lambda n: f'2026-11-{n:02d}'
        its = [item(0, d(23), 'ev', 540, 600, nm[0]), item(1, d(25), 'ev', 540, 600, nm[1])]
        k = 2
        for day, names in ((23, [nm[3], nm[0], nm[4], nm[5], nm[2]]), (24, [nm[1]]), (25, [nm[6], nm[0], lg, nm[1], nm[3], nm[2]]), (26, [nm[i % 7] for i in range(24)]), (28, [lg, lg, nm[5], nm[6], nm[4]]), (29, [nm[0], nm[5], nm[1]])):
            for j, t in enumerate(names):
                its.append(item(k, d(day), start=600 + j, title=t, done=j % 3 == 0, star=j % 2 == 0, parent='ci0' if day == 23 and j == 3 else None))
                k += 1
        a = App(b, url, {'items': its}, before=f"try{{localStorage.setItem('semsem.lang','{lang}');localStorage.setItem('semsem.view','week')}}catch(e){{}}")
        a.ev('fontReady()')
        a.ev("sel='2026-11-25';render()")
        r = a.ev(js)
        check(f'{lang}: 네모는 정한 세로줄에만, 할 일은 빠짐없이, 옆 이름과 떨어지고 빈 칸은 당겨 채움(용지 여섯 가지)', len(r) == 6 and all(x[1] == 44 and not x[3] for x in r) and not a.errs, f'{[(x[0], x[1], x[2], x[3][:5]) for x in r]} {a.errs}')
        a.close()


# ---------- 15. 한달 달력의 중요 표시 ----------
def t_month_star(b, url):
    print('[한달 달력의 중요 표시]')
    I = [item(1, '2026-11-03', 'ev', 600, 660, '병원 예약', mo=True, star=True), item(2, '2026-11-04', 'ev', 600, 660, '도서관', mo=True),
         item(3, '2026-11-05', 'ev', 600, 660, '가나다라마바사아자차카타파하', mo=True, star=True), item(4, '2026-11-06', 'ev', 600, 660, '안 보이는 것', star=True),
         *[item(10 + i, '2026-11-12', 'ev', 600 + i * 60, 640 + i * 60, f'{n} 긴 이름', mo=True, star=True) for i, n in enumerate(['하나', '둘', '셋'])]]
    st = {'items': I, 'mevs': {'2026-11-03': ['직접 적은 것']}}
    for imp, mk in (('dot', '•'), ('line', '☆'), ('star', '★')):
        bad = []
        for w in (320, 375, 430):
            a = App(b, url, st, before=f"try{{localStorage.setItem('semsem.imp','{imp}');localStorage.setItem('semsem.view','month')}}catch(e){{}}")
            a.pg.set_viewport_size({'width': w, 'height': 800})
            a.ev('render()')
            a.pg.wait_for_timeout(200)
            r = a.ev("Object.fromEntries([...document.querySelectorAll('.mpp:not(.pg2) .mbar')].map(e=>[e.dataset.mv,[e.textContent,e.scrollWidth<=e.clientWidth+.5&&e.scrollHeight<=e.clientHeight+.5]]))")
            for i in ('ci1', 'ci3', 'ci10', 'ci11', 'ci12'):
                t, fit = r['i:' + i]
                if not t.endswith('\u00a0' + mk) or len(t) < 3 or not fit:
                    bad.append(f'{w} {i} {t} {fit}')
            if r['i:ci2'][0] != '도서관' or r['m:0:2026-11-03'][0].endswith(mk) or 'i:ci4' in r:
                bad.append(f'{w} {r}')
            if w == 375:
                a.ev("openMev('2026-11-03')")
                a.pg.wait_for_timeout(400)
                if a.ev("[...document.querySelectorAll('.mevr .mevn')].map(e=>e.textContent)") != ['직접 적은 것', '병원 예약\u00a0' + mk]:
                    bad.append('그날 창 ' + str(a.ev("[...document.querySelectorAll('.mevr .mevn')].map(e=>e.textContent)")))
                if mk not in a.ev("document.querySelector('.mpp:not(.pg2) .mc[data-go=\"2026-11-03\"]').getAttribute('aria-label')"):
                    bad.append('화면 읽기')
            bad += a.errs
            a.close()
        check(f'중요 표시 {mk}: 달력 칸과 그날 창에 하루와 같은 표시, 긴 이름을 줄여도 남음', not bad, str(bad))


# ---------- 16. 백업: 합친 뒤 잘림 · 없는 날짜 · 망가진 파일 · 지운 날의 세부 할 일 ----------
def bk(a, data, btn='#bkMerge'):
    """백업 화면을 열어 파일을 고르고 합치기(또는 바꾸기)를 누름 → 다시 열었을 때 저장된 기록. 파일이 거절되면 None"""
    a.open_backup()
    a.load_file(tmpjson({'app': 'daytl', 'v': 1, **data}))
    ok = a.ev("!$('bkAsk').hidden")
    if ok:
        for _ in range(2 if btn == '#bkReplace' else 1):
            a.pg.click(btn)
        a.pg.wait_for_timeout(150)
    a.info = a.ev("$('bkInfo').textContent")
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    return a.saved() if ok else None


def month_big(p, mev=0, rng=0, q=0):
    return {'items': [], 'mevs': {TODAY: [f'{p}{i}' for i in range(mev)]} if mev else {},
            'mrng': [{'s': '2026-01-01', 'e': '2026-01-02', 't': f'{p}{i}'} for i in range(rng)],
            'qcal': [{**qitem(i, f'{p}{i}', '2026-01-01'), 'id': f'{p}{i}', 'c': i % 10} for i in range(q)]}


def month_n(s):
    return [len(s['mevs'].get(TODAY, [])), len(s['mrng']), len(s['qcal'])]


def t_bk_limit(b, url):
    print('[백업 합치기: 너무 많으면 합치지 않고, 저장된 것은 안 잘림]')
    for name, m, o, want in (('하루 일정 50개', (30,), (20,), [50, 0, 0]), ('여러 날 일정 1000개', (0, 600), (0, 400), [0, 1000, 0]), ('쿼터 캘린더 600개', (0, 0, 300), (0, 0, 300), [0, 0, 600])):
        a = App(b, url, month_big('가', *m))
        n = month_n(bk(a, month_big('나', *o)))
        check(f'{name}까지는 합쳐지고 다시 열어도 그대로', n == want == a.ev(f"[(mevs['{TODAY}']||[]).length,mrng.length,qcal.length]"), str(n))
        a.close()
    for name, m, o in (('하루 일정 51개', (30,), (21,)), ('여러 날 일정 1001개', (0, 600), (0, 401)), ('쿼터 캘린더 601개', (0, 0, 300), (0, 0, 301)), ('백업만으로 1001개', (1,), (0, 1001))):
        a = App(b, url, month_big('가', *m))
        extra = {'dmemos': {D1: '백업 메모'}, 'memos': {D1: '백업'}, 'rest': {D1: True}, 'items': [item(9)], 'inbox': [{'id': 'nb', 'title': '새 것', 'done': False}], 'slp': {'mode': 'fold', 'bed': 60, 'wake': 600, 'days': {D1: {'bed': 5}}}}
        a.ev('save();saveSlp()')
        was = a.ev(f"localStorage['{KEY}']+localStorage['daytl.slp']")
        s = bk(a, {**month_big('나', *o), **extra})
        now = a.ev(f"localStorage['{KEY}']+localStorage['daytl.slp']")
        check(f'{name}가 되면 합치지 않고 지금 기록 그대로, 까닭을 알림', s and now == was and a.info == '합치기 안 됨 · 기록이 너무 많음', f'{month_n(s)} {a.info}')
        a.close()
    a = App(b, url, month_big('가', 1))
    n = month_n(bk(a, month_big('나', 60, 1100, 700), '#bkReplace'))
    check('바꾸기는 많아도 자르지 않고 백업 그대로', n == [60, 1100, 700], str(n))
    a.pg.click('[data-v=month]')
    a.pg.wait_for_timeout(300)
    a.ev("items.push({id:'z',type:'td',date:'" + TODAY + "',start:1,end:1,title:'z',cat:'c1',done:false,parent:null});save()")
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('많이 저장된 기록은 다시 저장하고 열어도 안 잘림', month_n(a.saved()) == [60, 1100, 700] == a.ev(f"[mevs['{TODAY}'].length,mrng.length,qcal.length]") and not a.errs, f'{month_n(a.saved())} {a.errs}')
    a.close()
    # 두 탭이 같은 때에 각자 백업을 합침
    x, y = tabs(b, url, month_big('가', 5, 5, 5))
    for t, p, n in ((x, '나', (40, 700, 400)), (y, '다', (40, 700, 400))):
        t.open_backup()
        t.load_file(tmpjson({'app': 'daytl', 'v': 1, **month_big(p, *n)}))
    y.ev(f"window.old=localStorage.getItem('{KEY}')")
    x.ev("$('bkMerge').click()")
    y.ev(f"(()=>{{const g=Storage.prototype.getItem;Storage.prototype.getItem=function(k){{return k==='{KEY}'?window.old:g.call(this,k)}};$('bkMerge').click();Storage.prototype.getItem=g;$('bvSheet').close();$('bkSheet').close()}})()")
    x.ev("$('bvSheet').close();$('bkSheet').close()")
    x.pg.wait_for_timeout(1800)
    x.pg.reload()
    x.pg.wait_for_timeout(300)
    n = month_n(x.saved())
    check('두 탭이 같은 때에 각자 합쳐도 양쪽 것이 다시 열 때 안 잘림', n == [85, 1405, 805] == x.ev(f"[mevs['{TODAY}'].length,mrng.length,qcal.length]"), f"{n} {x.ev(f'[mevs[`{TODAY}`].length,mrng.length,qcal.length]')}")
    check('많은 기록 시험 중 오류 없음', not x.errs + y.errs, '; '.join(x.errs + y.errs))
    x.close()


def t_bk_dates(b, url):
    print('[백업: 달력에 없는 날짜]')
    bad = ['2026-13-01', '2027-02-29', '2026-00-10', '2026-04-31', '2026-01-00', '0000-01-01', '2100-02-29']
    good = ['2028-02-29', '2000-02-29', '2026-12-31']
    ds_ = bad + good
    ser = lambda sid, **k: {'sid': sid, 'type': 'td', 'title': sid, 'start': 1, 'end': 1, 'cat': 'c1', 'star': False, 'r': 'd', 'from': '2026-11-20', 'skip': [], **k}
    data = {'items': [{**item(i, date=d), 'id': d} for i, d in enumerate(ds_)], 'memos': {d: 'm' for d in ds_}, 'dmemos': {d: 'm' for d in ds_}, 'mevs': {d: ['x'] for d in ds_}, 'rest': {d: True for d in ds_},
            'mrng': [{'s': '1999-01-01', 'e': d, 't': 'e' + d} for d in ds_] + [{'s': d, 'e': '2999-01-01', 't': 's' + d} for d in ds_],
            'qcal': [{**qitem(i, 's' + d, d), 'id': 's' + d} for i, d in enumerate(ds_)] + [{**qitem(i, 'e' + d, d[:4] + '-01-01', d), 'id': 'e' + d} for i, d in enumerate(ds_)],
            'series': [ser('ok', until='2026-11-21', skip=['2026-11-31', '2026-11-20']), ser('from', **{'from': '2026-11-31'}), ser('until', until='2026-11-31')],
            'slp': {'mode': 'fold', 'bed': 1410, 'wake': 420, 'days': {d: {'bed': 5} for d in ds_}}}
    for btn in ('#bkReplace', '#bkMerge'):
        a = App(b, url, {'items': []})
        s = bk(a, data, btn)
        w = '바꾸기' if btn == '#bkReplace' else '합치기'
        got = {'할 일': [i['id'] for i in s['items'] if not i.get('sid')], **{k: list(s[k]) for k in ('memos', 'dmemos', 'mevs', 'rest')}, '수면': list(json.loads(a.ev("localStorage['daytl.slp']"))['days'])}
        check(f'{w}: 날짜가 열쇠인 칸은 없는 날을 빼고 윤년은 받음', all(sorted(v) == sorted(good) for v in got.values()), str({k: v for k, v in got.items() if sorted(v) != sorted(good)}))
        check(f'{w}: 여러 날 일정은 시작·끝 하나라도 없는 날이면 뺌', sorted(r['t'] for r in s['mrng']) == sorted([p + d for d in good for p in 'es']), str([r['t'] for r in s['mrng']]))
        q = {x['id']: x['e'] for x in s['qcal']}
        check(f'{w}: 쿼터 캘린더는 시작이 없는 날이면 빼고, 마감만 없는 날이면 하루짜리로', sorted(k for k in q if k[0] == 's') == sorted('s' + d for d in good) and all(q['e' + d] == '' for d in bad if d[:4] != '0000') and all(q['e' + d] == d for d in good) and 'e0000-01-01' not in q, str(q))
        r = {x['sid']: x for x in s['series']}
        n = {k: len([i for i in s['items'] if i.get('sid') == k]) for k in ('ok', 'from', 'until')}
        check(f'{w}: 반복은 시작이나 끝이 없는 날이면 규칙을 빼서 끝없이 생기지 않음', list(r) == ['ok'] and r['ok']['skip'] == ['2026-11-20'] and n == {'ok': 1, 'from': 0, 'until': 0}, f'{list(r)} {n}')
        a.views()
        check(f'{w} 날짜 시험 중 오류 없음', not a.errs, '; '.join(a.errs))
        a.close()


def t_bk_broken(b, url):
    print('[백업: 망가진 파일]')
    mine = {'items': [item(1, title='지금')], 'dmemos': {D1: '지금 메모'}}
    broken = {'할 일이 숫자': {'items': [123]}, '할 일이 null': {'items': [None]}, '할 일이 글자·빈 것': {'items': ['x', {}, []]}, '날짜가 다 없는 날': {'items': [item(1, date='2026-13-01')]},
              '덤프만 있는데 망가짐': {'items': [], 'inbox': [1, 2]}, '다른 칸만 있는데 망가짐': {'items': [], 'dmemos': {'x': '글'}, 'mrng': [5]}, '칸 모양이 틀림': {'items': [], 'memos': '글', 'series': 3},
              '분류와 수면만 멀쩡': {'items': [123], 'cats': [{'id': 'c1', 'name': '기본', 'p': 'line'}], 'slp': {'mode': 'fold', 'bed': 1, 'wake': 2, 'days': {}}}}
    bad = []
    for name, d in broken.items():
        a = App(b, url, mine)
        s = bk(a, d, '#bkReplace')
        if s is not None or [i['title'] for i in a.saved()['items']] != ['지금'] or '백업 파일이 아니에요' not in a.info or a.errs:
            bad.append(f'{name}: {a.info} {a.errs}')
        a.close()
    check(f'쓸 수 있는 것이 하나도 없는 파일 {len(broken)}가지는 고를 때 거절하고 지금 기록 그대로', not bad, '; '.join(bad))
    fine = {'빈 백업': ({'items': []}, 0), '칸이 다 있는 빈 백업': ({'items': [], 'inbox': [], 'memos': {}, 'dmemos': {}, 'mevs': {}, 'mrng': [], 'qcal': [], 'series': [], 'rest': {}, 'cats': [{'id': 'c1', 'name': '기본', 'p': 'line'}]}, 0),
            '빈 글·끈 쉬는 날만 남은 백업': ({'items': [], 'memos': {D1: ''}, 'dmemos': {D1: ''}, 'mevs': {D1: []}, 'rest': {D1: False}}, 0),
            '옛 백업(새 칸 없음)': ({'items': [item(5)]}, 1), '칸이 null': ({'items': [item(5)], 'inbox': None, 'mevs': None, 'mrng': None, 'series': None, 'rest': None, 'memos': None}, 1), '메모만 있는 백업': ({'items': [], 'dmemos': {D1: '메모'}}, 0),
            '일부만 망가짐': ({'items': [item(5), 123, None]}, 1)}
    bad = []
    for name, (d, n) in fine.items():
        a = App(b, url, mine)
        s = bk(a, d, '#bkReplace')
        if s is None or len(s['items']) != n or a.errs:
            bad.append(f'{name}: {a.info} {s and len(s["items"])} {a.errs}')
        a.close()
    check(f'빈 백업·옛 백업 등 {len(fine)}가지는 전처럼 읽음', not bad, '; '.join(bad))
    a = App(b, url, mine)
    a.open_backup()
    a.load_file(tmpjson({'app': 'daytl', 'v': 1, 'items': [item(5), 123, None], 'inbox': [{'id': 'b', 'title': 'x', 'done': False}, 7]}))
    t = a.ev("$('bkAskT').textContent")
    check('고른 뒤에는 실제로 쓸 수 있는 개수와 빠지는 개수를 보여 줌', t.endswith('일정·할 일 2개 · 읽을 수 없는 3개 빠짐'), t)
    a.close()
    # 빠지는 개수는 실제로 줄어든 개수와 같고, 빠지는 것이 없으면 안내도 없음
    ser = {'sid': 's', 'type': 'td', 'title': 'x', 'start': 1, 'end': 1, 'cat': 'c1', 'r': 'd', 'from': '2026-01-01', 'until': '2026-01-01', 'skip': []}
    part = {'items': [item(1), 5], 'inbox': [None], 'memos': {D1: 'a', 'x': 'b'}, 'dmemos': {'2026-13-01': 'a', D1: ''}, 'mevs': {D1: ['a', 3, ''], D2: 'b', '2027-02-29': ['a', 'b']}, 'rest': {D1: True, 'x': True, D2: False},
            'mrng': [{'s': D1, 'e': D2, 't': 'a'}, {'s': D2, 'e': D1, 't': 'a'}], 'qcal': [qitem(1), {**qitem(2), 's': '2026-02-30'}], 'series': [ser, {**ser, 'sid': 't', 'until': '2026-02-30'}]}
    lost = {'': (part, 12), '정상': ({'items': [item(1)], 'mevs': {D1: ['a']}, 'memos': {D1: 'a'}, 'qcal': [qitem(1)], 'series': [ser], 'rest': {D1: True, D2: False}, 'dmemos': {D1: ''}}, 0), '빈': ({'items': []}, 0)}
    bad = []
    for name, (d, n) in lost.items():
        a = App(b, url, mine)
        a.open_backup()
        a.load_file(tmpjson({'app': 'daytl', 'v': 1, **d}))
        t = a.ev("$('bkAskT').textContent")
        m = re.search('읽을 수 없는 (\\d+)개 빠짐', t)
        if (int(m[1]) if m else 0) != n or a.errs:
            bad.append(f'{name} {t} {a.errs}')
        a.close()
    check('못 읽어 빠지는 개수가 칸마다 맞고, 없으면 안내도 없음', not bad, '; '.join(bad))
    # 세 언어: 번역이 있고 좁은 폭에서 안 넘침
    for lang, w1, w2 in (('ko', '읽을 수 없는 12345개 빠짐', '합치기 안 됨 · 기록이 너무 많음'), ('en', '12345 unreadable, left out', 'Not merged · Too many entries'), ('ja', '読めない12345件を除外', '統合できません · 記録が多すぎます')):
        a = App(b, url, month_big('가', 0, 600), before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.pg.set_viewport_size({'width': 320, 'height': 640})
        a.open_backup()
        d = month_big('나', 0, 401)
        a.load_file(tmpjson({'app': 'daytl', 'v': 1, **d, 'items': [0] * 12345}))
        t1 = a.ev("$('bkAskT').textContent")
        over = a.ev("[...document.querySelectorAll('#bkAskT,#bkInfo,#bkMerge,#bkReplace')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth).map(e=>e.id)")
        a.pg.click('#bkMerge')
        a.pg.wait_for_timeout(150)
        t2 = a.ev("$('bkInfo').textContent")
        over += a.ev("[...document.querySelectorAll('#bkAskT,#bkInfo,#bvSheet')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth).map(e=>e.id)")
        check(f'{lang}: 두 안내가 그 언어로 나오고 320px에서 안 넘침', t1.endswith(w1) and t2 == w2 and not over and not a.errs, f'{t1} | {t2} | {over} {a.errs}')
        a.pg.screenshot(path=os.environ['SHOT'] + lang + '.png') if os.environ.get('SHOT') else None
        a.close()


def t_bk_subs(b, url):
    print('[백업 합치기: 지금 기기에서 지운 날의 세부 할 일]')
    ser = {'sid': 's', 'type': 'ev', 'title': '요가', 'start': 600, 'end': 660, 'cat': 'c1', 'star': False, 'r': 'd', 'from': '2026-11-20', 'until': '2026-12-03', 'skip': []}
    ev = lambda i, d, **k: {**item(0, date=d, typ='ev', start=600, end=660, title='요가'), 'id': i, 'sid': 's', **k}
    sub = lambda i, p, d, **k: {**item(0, date=d, title=i, parent=p), 'id': i, **k}

    def go(mine, skip, bkit):
        a = App(b, url, {'items': mine, 'series': [{**ser, 'skip': skip}]})
        s = bk(a, {'items': bkit, 'series': [ser]})
        e = a.errs
        a.close()
        return {i['id']: i for i in s['items'] if i['id'] in {x['id'] for x in mine + bkit}}, e
    day = [ev('B1', D1), sub('안 함', 'B1', D1), sub('함', 'B1', D1, done=True)]
    g, e = go([], [D1], day)
    check('지운 날의 일정과 안 한 세부 할 일은 안 들어옴', 'B1' not in g and '안 함' not in g and not e, str(list(g)))
    check('체크한 세부 할 일은 혼자 있는 할 일로 남음', g.get('함', {}).get('done') is True and g['함']['parent'] is None, str(g.get('함')))
    g, e = go([ev('M1', D1)], [], day)
    check('지금 기기에 같은 날 일정이 다른 번호로 있으면 그 밑으로', [g[x]['parent'] for x in ('안 함', '함')] == ['M1', 'M1'] and 'B1' not in g and not e, str(g))
    g, e = go([ev('B1', D2, start=700, end=760)], [D1], day)
    check('지금 기기에서 다른 날로 옮긴 일정이면 옮긴 날 그 일정 밑으로', [(g[x]['parent'], g[x]['date'], g[x]['start']) for x in ('안 함', '함')] == [('B1', D2, 700)] * 2 and g['B1']['date'] == D2 and not e, str(g))
    lone = [sub('짝 없음', 'nowhere', D1), sub('혼자', None, D1)]
    g, e = go([], [D1], lone + [{**ev('B2', D2), 'sid': None}, sub('다른 날', 'B2', D2)])
    check('원래 짝이 없는 할 일·혼자 있는 할 일·다른 날 세부 할 일은 그대로 들어옴', set(g) == {'짝 없음', '혼자', 'B2', '다른 날'} and g['다른 날']['parent'] == 'B2' and not e, str(list(g)))
    g, e = go([], [D1], [ev('B1', D1, done=True), sub('안 함', 'B1', D1)])
    check('지운 날은 백업에서 체크돼 있어도 되살아나지 않음(전과 같음)', not g and not e, str(list(g)))


def t_bk_huge(b, url):
    print('[백업: 아주 크거나 이상한 숫자]')
    H = [1e100, -1e100, 1e308, '1e300', '1e999', -5, 0.5, None, True, [], {}, 'abc']
    d = {'items': [{**item(i, typ='ev' if i % 2 else 'td'), 'start': v, 'end': v, 'row': v, 'ord': v} for i, v in enumerate(H)],
         'qcal': [{**qitem(i), 'r': v, 'c': v} for i, v in enumerate(H)] + [qitem(50, s='9999-01-01', e='9999-12-31')],
         'series': [{'sid': f's{i}', 'type': 'td', 'title': 'x', 'start': v, 'end': v, 'cat': 'c1', 'r': 'd', 'from': f, 'skip': []} for i, (v, f) in enumerate([(1e100, TODAY), (0, '0001-01-01'), (0, '9999-12-31')])],
         'mrng': [{'s': '0001-01-01', 'e': '9999-12-31', 't': '아주 긴 것'}], 'slp': {'mode': 'fold', 'bed': 1e100, 'wake': -1, 'days': {D1: {'bed': 1e100}}}}
    a = App(b, url, {'items': []})
    s = bk(a, d, '#bkReplace')
    n = [v for i in s['items'] for v in (i['start'], i['end'], i.get('row', 0), i.get('ord', 0))]
    a.views()
    qopen(a)
    a.pg.wait_for_timeout(200)
    check('화면이 안 멈추고 숫자는 정해진 범위로', all(isinstance(v, int) and 0 <= v <= 1440 for v in n) and len(s['items']) >= len(H) and a.ev("$('qcSheet').open") and not a.errs, f"{[v for v in n if not isinstance(v, int) or not 0 <= v <= 1440]} {a.errs}")
    a.close()


# 아이폰이 자판을 띄울 때 하는 일을 흉내 냄: 보이는 높이가 자판만큼 줄고, 보이는 자리가 아래로 밀림(visualViewport.offsetTop).
# 스크립트로 스크롤하면 보이는 자리가 먼저 움직이고, 끝에 닿으면 페이지가 따라 움직임(mode 'a', 사파리 방식). mode 'b'는 페이지만 움직임.
# mode 'c'는 진짜 아이폰에 더 가까움: 자판이 떠 있을 때 스크립트로 스크롤하면 두 프레임쯤 뒤에야 움직이고, 그 전에 재면 옛 자리가 나옴.
# K.live(자판 높이)를 켜면 초점이 갈 때 자판이 저절로 뜨고, 칸이 가려질 것 같으면 화면을 밂. 초점과 같은 순간에 스크립트가 한 스크롤은 아직 모르고 셈함.
# K.force = 무조건 그만큼 밂, K.again = 스크립트가 되돌려도 아이폰이 다시 밂(서로 싸우는 경우).
# ih: 자판이 뜨면 innerHeight도 같이 줄어듦(홈 화면 앱). 화면에 붙은 것(position: fixed)의 자리는 그대로임.
KB_SIM = """(()=>{const K=window.__kb={mode:'a',ih:true,vt:0,kb:0,log:[]},V=new EventTarget(),rs=window.scrollTo.bind(window),
 rH=Object.getOwnPropertyDescriptor(window,'innerHeight').get.bind(window),rY=Object.getOwnPropertyDescriptor(window,'scrollY').get.bind(window),H=()=>rH()-K.kb;
Object.defineProperty(window,'innerHeight',{get:()=>K.ih?H():rH(),configurable:true});
Object.defineProperties(V,{height:{get:H},width:{get:()=>innerWidth},offsetTop:{get:()=>K.vt},offsetLeft:{get:()=>0},pageTop:{get:()=>rY()+K.vt},scale:{get:()=>1}});
Object.defineProperty(window,'visualViewport',{value:V,configurable:true});
Object.defineProperty(window,'scrollY',{get:()=>rY()+(K.mode!='b'?K.vt:0),configurable:true});
const ev=n=>V.dispatchEvent(new Event(n));
K.to=p=>{K.n=(K.n||0)+1;if(K.mode=='c')return void setTimeout(()=>{K.go(p);if(K.again)setTimeout(()=>K.kb&&K.vt!=K.p&&(K.vt=K.p,ev('scroll')),K.lag||32)},K.lag||32);K.go(p)};
K.go=p=>{const max=Math.max(0,document.documentElement.scrollHeight-H());p=Math.max(0,Math.min(max,p));let L=rY();const v0=K.vt;
 if(p<L)L=p;else if(p+H()>L+rH())L=p+H()-rH();rs({top:L,behavior:'instant'});K.vt=Math.max(0,Math.min(K.kb,p-rY()));if(K.vt!=v0)setTimeout(()=>ev('scroll'))};
const T=a=>typeof a[0]=='object'?a[0].top||0:a[1]||0;
window.scrollTo=(...a)=>{K.kb&&K.mode!='b'?K.to(T(a)):rs({top:T(a),behavior:'instant'})};
window.scrollBy=(...a)=>{K.kb&&K.mode!='b'?K.to(rY()+K.vt+T(a)):rs({top:rY()+T(a),behavior:'instant'})};
K.up=(kb,pan)=>{K.kb=kb;K.vt=Math.min(kb,pan);ev('resize');ev('scroll')};
let sc=0;const tk=()=>{sc=rY();requestAnimationFrame(tk)};requestAnimationFrame(tk);
K.live=kb=>{addEventListener('focusin',e=>{if(!e.target.matches('input:not([type=date]),textarea')||K.kb)return;let b=e.target.getBoundingClientRect().bottom+rY()-sc,
 pan=Math.max(0,Math.min(kb,b+55-(rH()-kb)));K.first=pan=K.force||pan;K.p=pan;[1,2,3,4,5].forEach(i=>setTimeout(()=>{K.kb=kb;ev('resize');if(pan)K.vt=Math.min(kb,Math.round(pan*i/5)),ev('scroll')},60+i*16))},true);
 addEventListener('focusout',()=>setTimeout(()=>{if(!document.activeElement.matches('input:not([type=date]),textarea'))K.down()},60),true)};
/* 프레임마다 창 윗선·제목 줄 자리를 적음 */
K.rec=()=>{K.log=[];const f=()=>{if(!K.log)return;K.log.push([K.at('#mevSheet').t,K.at('.hd').t,K.at('#mevIn').t]);requestAnimationFrame(f)};requestAnimationFrame(f)};
K.pan=v=>{K.vt=Math.max(0,Math.min(K.kb,v));ev('scroll')};
K.down=()=>{K.kb=0;K.vt=0;ev('resize');ev('scroll')};
/* 지금 보이는 화면 안의 자리(위에서부터). 창이 움직이는 중이면 끝까지 기다린 뒤 부를 것 */
K.at=s=>{const e=typeof s=='string'?document.querySelector(s):s,r=e.getBoundingClientRect();return{t:Math.round(r.top-K.vt),b:Math.round(r.bottom-K.vt)}};
K.see=(...L)=>L.filter(s=>{const r=K.at(s);return r.t<0||r.b>H()}).map(s=>(s.id||s)+JSON.stringify(K.at(s)))})();"""
# 이름, 화면 폭·높이, 자판 높이
KB_PHONES = [('아이폰 홈 화면 앱', 393, 793, 386), ('아이폰 사파리', 393, 659, 342), ('작은 아이폰', 375, 647, 304), ('큰 아이폰', 440, 897, 360)]


def kb_open(b, url, w, h, stored=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, stored or {'mevs': {f'2026-11-{d:02d}': ['가', '나'] for d in (3, 17, 30)}}, ctx=ctx, before=KB_SIM)
    a.pg.tap('[data-v=month]')
    a.pg.wait_for_timeout(200)
    return a


def kb_sheet(a, day):
    a.ev(f"openMev('2026-11-{day:02d}')")
    a.pg.wait_for_timeout(380)


def kb_type(a, kb, pan, late=250):
    """적는 칸을 손가락으로 누르고, 자판이 뜨며 화면이 pan만큼 밀림. late: 창이 자리 잡은(60ms) 뒤에 밀림, 0이면 그 전에"""
    a.pg.tap('#mevIn')
    if late:
        a.pg.wait_for_timeout(late)
    a.ev(f'__kb.up({kb},{pan})')
    a.pg.wait_for_timeout(330)
    return a.ev("__kb.see('#mevIn','#mevSheet .trow .pri')")


def kb_hide(a):
    a.ev('document.activeElement.blur();__kb.down()')
    a.pg.wait_for_timeout(420)


def t_kb_sheet(b, url):
    print('[한달 그날 창: 자판이 뜨며 화면이 밀릴 때]')
    for name, w, h, kb in KB_PHONES:
        a = kb_open(b, url, w, h)
        bad, row = [], []
        for day, pan, late, mode in [(3, 0, 250, 'a'), (3, 160, 0, 'a'), (3, kb, 250, 'a'), (3, kb, 250, 'b'), (30, 0, 250, 'a'), (30, 160, 250, 'a'), (30, kb, 0, 'a'), (30, kb, 250, 'a'), (30, kb, 0, 'b')]:
            a.ev(f"__kb.mode='{mode}'")
            kb_sheet(a, day)
            hy = "[$('mevSheet').offsetHeight,Math.round(scrollY)]"
            g0 = a.ev(hy)
            r = kb_type(a, kb, pan, late)
            k = f'{day}일 밀림{pan} {"나중" if late else "먼저"} {mode}'
            c = a.ev(f"""__kb.at(document.querySelector('.mpp:not(.pg2) .mc[data-go="2026-11-{day:02d}"]').closest('.mwk'))""")
            if mode == 'a' and (c['t'] < 0 or c['b'] > a.ev("__kb.at('#mevSheet').t") + 1):
                row.append(f'{k} {c}')
            kb_hide(a)
            g1 = a.ev(hy)
            r2 = kb_type(a, kb, pan, late)
            if r or r2 or g1[0] != g0[0] or abs(g1[1] - g0[1]) > 2:
                bad.append(f'{k} {r} 내린 뒤 {g0}->{g1} 다시 {r2}')
            kb_hide(a)
            a.ev("$('mevSheet').close()")
            a.pg.wait_for_timeout(650)
        check(f'{name}: 적는 칸·추가가 늘 보이고, 자판을 내리면 제자리, 다시 눌러도 같음', not bad and not a.errs, f'{len(bad)}가지: ' + '; '.join(bad[:3]) + str(a.errs))
        check(f'{name}: 고른 칸도 창 위에 보임', not row, f'{len(row)}가지: ' + '; '.join(row[:3]))
        a.close()


def t_kb_more(b, url):
    print('[자판: 고치기·손으로 바꾼 높이·적고 난 뒤]')
    _, w, h, kb = KB_PHONES[0]
    SEE = "__kb.see('#mevIn','#mevSheet .trow .pri')"
    hy = "[$('mevSheet').offsetHeight,Math.round(scrollY)]"
    a = kb_open(b, url, w, h)
    kb_sheet(a, 30)
    a.pg.tap('.mevr')  # 이름을 눌러 고치기
    a.pg.wait_for_timeout(200)
    g0 = a.ev(hy)
    r = kb_type(a, kb, kb)
    kb_hide(a)
    g1 = a.ev(hy)
    check('고치기 창도 적는 칸·저장이 보이고, 내리면 그 높이로', not r and g0 == g1 and a.ev("$('mevIn').value") == '가', f'{r} {g0} {g1}')
    a.ev("$('mevSheet').close()")
    a.pg.wait_for_timeout(650)
    # 손잡이로 바꾼 높이
    bad = []
    for day, uh in ((3, 600), (30, 200), (30, 513)):
        kb_sheet(a, day)
        a.ev(f"(()=>{{const d=$('mevSheet');d._uh={uh};d.style.height='{uh}px'}})()")
        a.pg.wait_for_timeout(300)
        g0 = a.ev(hy)
        for _ in range(2):
            r = kb_type(a, kb, kb)
            kb_hide(a)
            g1 = a.ev(hy)
            if r or g0 != g1 or g1[0] != uh:
                bad.append(f'{day} {uh} {r} {g0} {g1}')
        a.ev("$('mevSheet').close()")
        a.pg.wait_for_timeout(650)
    check('손으로 바꾼 높이: 적는 칸이 보이고, 내리면 놓은 높이 그대로', not bad, '; '.join(bad))
    # 자판이 뜬 채 한참 뒤에 밀려도, 밀린 것이 풀려도
    kb_sheet(a, 30)
    kb_type(a, kb, 0)
    a.pg.wait_for_timeout(1400)
    bad = []
    for v in (kb, 100, 0):
        a.ev(f'__kb.pan({v})')
        a.pg.wait_for_timeout(300)
        bad += a.ev(SEE)
    check('적는 중 나중에 화면이 밀려도 적는 칸이 보임', not bad, str(bad))
    # 적고 추가: 자판이 내려간 뒤 창이 원래 높이로, 다시 적을 때도 보임
    a.pg.fill('#mevIn', '다')
    a.pg.tap('#mevSheet .trow .pri')
    a.ev('__kb.down()')
    a.pg.wait_for_timeout(700)
    g = a.ev("[$('mevSheet').classList.contains('tall'),$('mevSheet').offsetHeight,mevs['2026-11-30'].length]")
    r = kb_type(a, kb, kb)
    check('추가한 뒤 원래 높이로 돌아오고, 다시 적을 때도 보임', g == [False, round(h * 0.49), 3] and not r and not a.errs, f'{g} {r} {a.errs}')
    a.close()


# 창(선택자), 여는 법, 적는 칸, 저장 줄
KB_SHEETS = [('#qcForm', 'qcEdit()', '.qfi.big', '.qok'), ('#qcForm', 'qcEdit()', 'textarea', '.qok'), ('#sheet', 'openSheet(items[0])', '#fT', '.acts'),
             ('#sheet', "openSheet(items[0]);$('sRow').click()", '#subI', '.acts'), ('#catSheet', "renderCats();$('catSheet').showModal()", 'li:last-child input', ''),
             ('#cinSheet', "$('cinSheet').showModal();$('cinT').hidden=false", '#cinT', '')]
KB_ONE = {'items': [{**item(1, title='가', typ='ev'), 'id': 'z', 'start': 600, 'end': 660}]}


def t_kb_other(b, url):
    print('[자판: 한 해 항목·수정·카테고리·가져오기 창]')
    for name, w, h, kb in KB_PHONES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, KB_ONE, ctx=ctx, before=KB_SIM)
        a.pg.tap('[data-v=month]')
        bad = []
        # mode 'a' = 뒤 화면이 밀렸다가 되돌아감, 'b' = 되돌려지지 않음
        for sel, opn, inp, sv in KB_SHEETS:
            for ih, pan, mode in ((True, min(kb, 289), 'a'), (False, 0, 'a'), (True, kb, 'b')):
                a.ev(f"__kb.ih={str(ih).lower()};__kb.mode='{mode}'")
                if sel == '#qcForm':
                    qopen(a)
                a.ev(opn)
                a.pg.wait_for_timeout(300)
                at = f"""(()=>{{const d=document.querySelector('{sel}'),q=s=>{{const e=s&&d.querySelector(s),r=e&&__kb.at(e);return !r||r.t>=0&&r.b<=visualViewport.height}},r=__kb.at(d);
                  return[r.t,r.b,d.open&&q('{inp}'),q('{sv}'),Math.round(scrollY),visualViewport.height,document.activeElement===d.querySelector('{inp}')]}})()"""
                was = a.ev(at)
                for n in range(2):
                    a.pg.locator(f'{sel} {inp}').first.tap()
                    a.pg.wait_for_timeout(120)
                    a.ev(f'__kb.up({kb},{pan})')
                    a.pg.wait_for_timeout(480)
                    g = a.ev(at)
                    if inp != '#cinT':  # 가져오기 칸은 적으면 창 내용이 바뀜
                        a.pg.keyboard.type('가')
                    g2 = a.ev(at)
                    a.ev('document.activeElement.blur();__kb.down()')
                    a.pg.wait_for_timeout(420)
                    z = a.ev(at)
                    # 창 밑은 자판 윗선까지 이어지고, 위로는 8 이상 안 나가며, 적는 칸·저장이 다 보임. 자판이 내려가면 창·뒤 화면이 그대로
                    if not (g[0] >= 8 and g[1] >= g[5] and g[2] and g[3] and g2[:4] == g[:4] and g[6] and z[:2] == was[:2] and z[4] == was[4]):
                        bad.append(f'{sel} {inp} {ih} {pan} {mode} {n}번째 {was} {g} {g2} {z}')
                    if n == 0 and mode == 'a' and g[4] != was[4]:
                        bad.append(f'{sel} {inp} 뒤 화면 {was[4]}->{g[4]}')
                a.ev(f"document.querySelector('{sel}').close();$('qcSheet').open&&$('qcSheet').close()")
                a.pg.wait_for_timeout(60)
        check(f'{name}: 창이 자판 바로 위까지, 적는 칸·저장이 보이고 내리면 제자리', not bad and not a.errs, f'{len(bad)}가지: ' + '; '.join(bad[:3]) + str(a.errs))
        a.close()


def t_kb_live(b, url):
    print('[자판이 뜬 채로 저장하기, 화면 자판이 안 뜰 때]')
    # 이름 없이 저장하면 알림이 보임, 자판 뒤 창 밑을 눌러도 안 닫힘, 저장하면 바로 들어감
    _, w, h, kb = KB_PHONES[2]
    ctx = b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, KB_ONE, ctx=ctx, before=KB_SIM)
    qopen(a)
    a.ev('qcEdit()')
    a.pg.wait_for_timeout(300)
    a.pg.locator('#qcForm .qfi.big').tap()
    a.pg.wait_for_timeout(120)
    a.ev(f'__kb.up({kb},{kb})')
    a.pg.wait_for_timeout(700)
    a.ev("$('qcForm').querySelector('.qok').click()")
    a.pg.wait_for_timeout(120)
    r = a.ev("(()=>{const p=__kb.at('#qcForm .qer'),s=__kb.at('#qcForm .qok');return[$('qcForm').open,p.b>p.t&&p.t>=8&&p.b<=s.t]})()")
    a.pg.touchscreen.tap(w / 2, h - kb + 6)
    a.pg.wait_for_timeout(80)
    r.append(a.ev("$('qcForm').open"))
    a.pg.locator('#qcForm .qfi.big').fill('여행')
    a.ev("$('qcForm').querySelector('[name=s]').value=qcY+'-05-01'")
    a.pg.locator('#qcForm .qok').tap()
    a.ev('__kb.down()')
    a.pg.wait_for_timeout(300)
    r += a.ev("[$('qcForm').open,qcal.length,$('qcForm').classList.contains('kbup')]")
    check('자판이 뜬 채로도 알림이 보이고, 창 밑을 눌러도 안 닫히고, 저장됨', r == [True, True, True, False, 1, False] and not a.errs, f'{r} {a.errs}')
    # 화면 자판이 안 뜨는 자판(붙여 쓰는 자판)이면 창이 제자리에 머묾
    a.ev('qcEdit()')
    a.pg.wait_for_timeout(300)
    t0 = a.ev("$('qcForm').getBoundingClientRect().top")
    a.pg.locator('#qcForm .qfi.big').tap()
    a.pg.wait_for_timeout(1500)
    d = a.ev("$('qcForm').getBoundingClientRect().top") - t0
    check('화면 자판이 안 뜨면 창이 제자리', 0 <= d <= 12 and not a.errs, f'{d} {a.errs}')
    a.close()


# 앱 안 미리보기처럼 틀 안에서 열렸을 때: 자판 높이가 안 잡히고, 아이폰은 초점이 간 순간 칸 자리를 보고 바깥 화면을 밂.
# 실제 캡처와 맞춘 값: 화면 852 중 틀은 129부터 723, 자판 윗선 551, 칸 밑이 자판보다 55 넘게 위에 있어야 안 밂.
KB_FOCUS = """addEventListener('focusin',e=>{if(!e.target.matches('input:not([type=date]),textarea'))return;const r=e.target.getBoundingClientRect(),v=innerHeight-(window.kbH||301);
 window.kbPan=Math.max(0,r.bottom+55-v);window.kbN=(window.kbN||0)+1},true)"""


def t_kb_first(b, url):
    print('[자판: 초점이 가기 전에 창이 먼저 자리 잡음(아이폰이 화면을 안 밀게)]')
    for name, w, h, kb, frame in [('틀 안', 393, 723, 301, True), *[(n, w, h, kb, False) for n, w, h, kb in KB_PHONES]]:
        ctx = b.new_context(viewport={'width': w, 'height': 852 if frame else h}, screen={'width': w, 'height': 667 if h == 647 else 956 if h == 897 else 852}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        ctx.add_init_script(KB_FOCUS + f';window.kbH={kb}')
        a = App(b, url, {**KB_ONE, 'mevs': {'2026-11-30': ['가']}}, ctx=ctx)
        pg = f = a.pg
        if frame:
            pg.evaluate("""u=>{document.documentElement.innerHTML='<body style="margin:0"><iframe style="position:absolute;top:129px;left:0;width:393px;height:723px;border:0"></iframe></body>';document.querySelector('iframe').src=u}""", pg.url)
            pg.wait_for_timeout(700)
            f = pg.frames[-1]
        f.evaluate("document.querySelector('[data-v=month]').click()")
        bad = []
        for sel, opn, inp, sv in [*KB_SHEETS, ('#mevSheet', "openMev('2026-11-30')", '#mevIn', '.trow .pri')]:
            f.evaluate((f"qcW.open||qcW.showModal();" if sel == '#qcForm' else '') + opn + ';0')
            pg.wait_for_timeout(420)
            f.evaluate('window.kbPan=-1;window.kbN=0')
            f.locator(f'{sel} {inp}').first.tap()
            pg.wait_for_timeout(700)
            r = f.evaluate(f"""(()=>{{const v=innerHeight-kbH,q=s=>{{const e=document.querySelector(s),r=e&&e.getBoundingClientRect();return !e||r.top>=0&&r.bottom<=v+1}};
              return[kbPan,kbN,q('{sel} {inp}'),{f"q('{sel} {sv}')" if sv else 'true'},document.activeElement===document.querySelector('{sel} {inp}')]}})()""")
            if r != [0, 1, True, True, True]:
                bad.append(f'{sel} {inp} {r}')
            f.evaluate(f"document.activeElement.blur();document.querySelector('{sel}').close();qcW.open&&qcW.close()")
            pg.wait_for_timeout(650 if sel == '#mevSheet' else 200)
        check(f'{name}: 칸을 누르면 화면이 안 밀리고 칸·저장이 자판 위에 보임', not bad and not a.errs, f'{bad} {a.errs}')
        a.close()


def t_kb_dump(b, url):
    print('[덤프에 적기·이번 주 메모: 자판이 떠도 위쪽은 안 움직이고 적는 줄만 자판 바로 위로]')
    DATA = {'items': [item(1, typ='ev', start=540, end=600)], 'inbox': [{'id': f'd{i}', 'title': f'덤프 {i}', 'done': False} for i in range(9)]}
    LOG = """()=>{const K=__kb,L=window.__up=[],f=()=>{L.push([K.at('.hd').t,K.at(view=='week'?'.hd':'#tl').t,Math.round(scrollY),K.vt,K.at(view=='week'?'#memo':'#dpi').b,K.kb,performance.now()]);window.__upr=requestAnimationFrame(f)};f()}"""
    for name, w, h, kb in KB_PHONES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': 667 if h == 647 else 956 if h == 897 else 852}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, DATA, ctx=ctx, before=KB_SIM + f"__kb.live({kb});")
        bad = []

        def go(tag, act, end):
            """act 하는 동안 프레임마다 적음: 위쪽·스크롤·밀림이 그대로인지, 적는 줄이 한 방향으로만 움직이는지, 끝 자리(자판 윗선까지의 틈 또는 원래 자리)"""
            a.pg.evaluate(LOG)
            act()
            a.pg.wait_for_timeout(800)
            L = a.pg.evaluate('()=>{cancelAnimationFrame(__upr);return __up}')
            top = {tuple(v[:4]) for v in L}
            y = [v[4] for v in L]
            back = [i for i in range(1, len(y)) if (y[i] - y[i - 1]) * (y[-1] - y[0]) < 0]
            if len(top) != 1 or L[-1][3] or back or abs(y[-1] - end) > 1:
                bad.append(f'{tag} 위쪽 {sorted(top)[:3]} 되돌아감 {len(back)} 끝 {y[-1]}≠{end}')

        up, rest0 = h - kb - 10, a.ev("__kb.at('#dpi').b")
        tap = lambda s: lambda: a.pg.locator(s).first.tap()
        blur = lambda: a.ev('document.activeElement.blur()')
        for n in range(2):  # 첫 번째는 자판 높이를 모를 때, 두 번째는 알 때
            go(f'{n} 누름', tap('#dpi'), up)
            a.pg.keyboard.type(f'새로 {n}')
            go(f'{n} 적기', tap('#dpf button'), up)
            a.pg.keyboard.type(f'또 {n}')
            go(f'{n} 엔터', lambda: a.pg.keyboard.press('Enter'), up)
            see = a.ev("[document.activeElement.id,__kb.see('#dpi','#dpf button','#chips','#dmore'),getComputedStyle($('add')).visibility,[2,30,200].every(d=>document.elementFromPoint(150,$('dpf').getBoundingClientRect().bottom+d)?.closest('.dock'))]")
            if see != ['dpi', [], 'hidden', True]:  # 마지막 것: 줄 밑으로 시간표가 비치지 않음
                bad.append(f'{n} {see}')
            go(f'{n} 내림', blur, rest0)
        if [i['title'] for i in a.saved()['inbox'][-4:]] != ['새로 0', '또 0', '새로 1', '또 1']:
            bad.append(str(a.saved()['inbox'][-4:]))
        # 모두 보기를 편 채로 적어도 위 제목 줄을 안 덮음. 적는 중에 칩을 지우면 자판이 내려가고 제자리
        a.pg.tap('#dmore')
        go('펴고 누름', tap('#dpi'), up)
        r = a.ev("[__kb.at('.dock').t>=__kb.at('.hd').b,inbox.length]")
        go('칩 지움', tap('.cx'), rest0)
        r += a.ev("[inbox.length,getComputedStyle($('add')).visibility,document.querySelector('.dock').style.transform,document.querySelector('.dock').className]")
        if r != [True, 13, 12, 'visible', '', 'dock']:
            bad.append(f'모두 보기 {r}')
        # 창을 열면 그 창의 자판 처리 그대로
        a.pg.tap('#add')
        a.pg.wait_for_timeout(300)
        a.pg.tap('#fT')
        a.pg.wait_for_timeout(700)
        r = a.ev("[$('sheet').classList.contains('kbup'),__kb.see('#fT'),document.querySelector('.dock').style.transform]")
        if r != [True, [], '']:
            bad.append(f'추가 창 {r}')
        a.ev("document.activeElement.blur();$('sheet').close()")
        a.pg.wait_for_timeout(400)
        a.pg.tap('[data-v=week]')
        a.pg.wait_for_timeout(200)
        a.ev("$('memo').scrollIntoView({block:'end'});scrollBy(0,innerHeight)")
        a.pg.wait_for_timeout(200)
        m0 = a.ev("__kb.at('#memo').b")
        go('주간 메모', tap('#memo'), min(m0, up))
        go('주간 메모 내림', blur, m0)
        check(f'{name}: 위쪽·스크롤 그대로, 적는 줄은 한 번에 자판 위로, 이어서 적기, 내리면 제자리', not bad and not a.errs, f'{len(bad)}가지: ' + '; '.join(bad[:4]) + str(a.errs))
        a.close()
    # 화면 자판이 안 뜨는 자판(붙여 쓰는 자판)이면 제자리로 돌아옴. 마우스로 누르면 안 움직임
    _, w, h, kb = KB_PHONES[0]
    for touch in (True, False):
        a = App(b, url, DATA, ctx=b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=touch, is_mobile=touch))
        y0 = a.ev("$('dpi').getBoundingClientRect().top")
        a.pg.locator('#dpi').tap() if touch else a.pg.click('#dpi')
        a.pg.wait_for_timeout(1700 if touch else 400)
        r = a.ev("[$('dpi').getBoundingClientRect().top,document.activeElement.id]")
        check('화면 자판이 안 뜨면 제자리' if touch else '마우스로 누르면 그대로', r == [y0, 'dpi'] and not a.errs, f'{y0} {r} {a.errs}')
        a.close()


def t_kb_steady(b, url):
    print('[한달 그날 창: 자판이 뜰 때 한 번만 움직임]')
    MR = [{'s': '2026-11-23', 'e': '2026-11-26', 't': '여행'}]
    for name, w, h, kb in KB_PHONES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': 667 if h == 647 else 956 if h == 897 else 852}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, {'mevs': {'2026-11-30': ['가'], '2026-11-03': ['나']}, 'mrng': MR}, ctx=ctx, before=KB_SIM + f"__kb.mode='c';__kb.live({kb});")
        a.pg.tap('[data-v=month]')
        bad = []
        for day, how in [(3, '칸'), (30, '칸'), (3, '추가'), (23, '추가'), (30, '추가'), (23, '날짜'), (30, '날짜'), (23, '저장')]:
            kb_sheet(a, day)
            if how == '저장':  # 긴 일정을 고쳐 저장하면 창이 닫힘. 다시 열어 적기
                a.pg.tap('.mevr')
                a.pg.wait_for_timeout(150)
                dpick(a, 'mevE', '2026-11-27')
                a.ev("document.querySelector('#mevSheet .trow .pri').click()")
                a.pg.wait_for_timeout(650)
                if a.ev("$('mevSheet').open"):
                    bad.append('저장 뒤 안 닫힘')
                kb_sheet(a, day)
            if how in ('날짜', '저장'):  # 날짜 고르기를 닫자마자
                dpick(a, 'mevE', '2026-12-02')
            y0 = a.ev('scrollY')
            a.ev('__kb.n=0;__kb.rec()')
            a.pg.tap('#mevIn' if how == '칸' else '#mevSheet .trow .pri')
            a.pg.wait_for_timeout(1900)
            L = a.ev('(()=>{const L=__kb.log;__kb.log=null;return L})()')
            seq = [v for i, v in enumerate(L) if not i or v != L[i - 1]]
            see = a.ev("__kb.see('#mevIn','#mevSheet .trow .pri')")
            row = a.ev(f"""(()=>{{const r=__kb.at(document.querySelector('.mpp:not(.pg2) .mc[data-go="2026-11-{day:02d}"]').closest('.mwk')),t=__kb.at('#mevSheet').t;return r.t>=0&&r.b<=t+1}})()""")
            # 사파리는 자판 높이가 잡히면 고른 주가 가려지지 않게 한 번 더 내려앉을 수 있음
            if len(seq) > (3 if '사파리' in name else 2) or see or not row or min(v[2] for v in L) < 0 or a.ev('__kb.vt') or a.ev('document.activeElement.id') != 'mevIn':
                bad.append(f'{day}일 {how} {len(seq)}자리 {seq[:8]} {see} {row}')
            a.ev('document.activeElement.blur()')
            a.pg.wait_for_timeout(500)
            if abs(a.ev('scrollY') - y0) > 1:
                bad.append(f'{day}일 {how} 내린 뒤 달력 {y0}->{a.ev("scrollY")}')
            a.ev("$('mevSheet').close()")
            a.pg.wait_for_timeout(650)
        check(f'{name}: 적는 칸·추가·날짜 뒤·저장 뒤 모두 창이 한 번에 자리 잡음', not bad and not a.errs, f'{len(bad)}가지: ' + '; '.join(bad[:4]) + str(a.errs))
        # 아이폰이 화면을 밀고, 되돌려도 다시 밀 때: 싸우지 않고 창은 보이는 자리에 그대로
        a.ev('__kb.force=200;__kb.again=true')
        kb_sheet(a, 23)
        a.ev('__kb.n=0;__kb.rec()')
        a.pg.tap('#mevSheet .trow .pri')
        a.pg.wait_for_timeout(2200)
        L = [v[0] for v in a.ev('(()=>{const L=__kb.log;__kb.log=null;return L})()')]
        end = L[-1]
        off = [v for v in L[L.index(min(L)):] if abs(v - end) > 2]
        r = [a.ev('__kb.n'), len(off), a.ev("__kb.see('#mevIn','#mevSheet .trow .pri')")]
        check(f'{name}: 화면이 밀려도 창이 안 튐', r[0] <= 2 and r[1] <= (30 if '사파리' in name else 3) and not r[2] and min(L) >= 0 and not a.errs, f'{r} {off[:10]} {a.errs}')
        a.close()


def t_month_saved(b, url):
    print('[한달 그날 창: 고친 일정을 저장하면 닫힘]')
    MR = [{'s': '2026-11-23', 'e': '2026-11-26', 't': '여행'}]
    SAVE, OPEN = "document.querySelector('#mevSheet .trow .pri').click()", "$('mevSheet').open"
    for name, w, h, kb in KB_PHONES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': 667 if h == 647 else 956 if h == 897 else 852}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, {'mevs': {'2026-11-03': ['가', '나'], '2026-11-30': ['다']}, 'mrng': MR}, ctx=ctx, before=KB_SIM + f"__kb.mode='c';__kb.live({kb});")
        a.pg.tap('[data-v=month]')
        a.pg.wait_for_timeout(200)
        pos = "[Math.round(scrollY),Math.round(document.querySelector('.mpp .mg').getBoundingClientRect().top),$('vMonth').style.transform]"
        bad = []
        # 자판 없이·자판이 뜬 채, 목록에서 들어온 고치기·달력 이름에서 바로 들어온 고치기, 하루·긴 일정
        for day, typ, ed, nm in [(3, 0, '', '가1'), (3, 1, '', '가2'), (23, 1, '', '여행1'), (30, 1, '', '다1'), (30, 0, 'm:0:2026-11-30', '다2'), (30, 1, 'm:0:2026-11-30', '다3')]:
            p0 = a.ev(pos)
            if ed:
                a.ev(f"openMev('2026-11-{day}','2026-11-{day}','{ed}')")
                a.pg.wait_for_timeout(380)
            else:
                kb_sheet(a, day)
                a.pg.tap('.mevr')
                a.pg.wait_for_timeout(150)
            if typ:
                a.pg.tap('#mevIn')
                a.pg.wait_for_timeout(900)
            a.ev(f"$('mevIn').value='{nm}';__kb.n=0;__kb.rec();{SAVE}")
            a.pg.wait_for_timeout(1300)
            L = [v[0] for v in a.ev('(()=>{const L=__kb.log;__kb.log=null;return L})()')]
            L = L[:next((i for i, v in enumerate(L) if i and v == 0), len(L))]  # 닫힌 뒤는 0
            up = [(x, y) for x, y in zip(L, L[1:]) if y < x - 1]
            p1 = a.ev(pos)
            if a.ev(OPEN) or up or len(L) < 5 or p1[2] or abs(p1[0] - p0[0]) > 1 or abs(p1[1] - p0[1]) > 1 or a.ev('__kb.kb') or a.ev("document.body.classList.contains('mevhalf')") or nm not in json.dumps(a.saved(), ensure_ascii=False):
                bad.append(f'{day}일 {typ} {ed} {a.ev(OPEN)} {up[:3]} {len(L)} {p0} {p1}')
        check(f'{name}: 저장하면 창이 내려가며 닫히고 달력은 제자리, 자판이 떠 있어도 안 튐', not bad and not a.errs, f'{bad[:3]} {a.errs}')
        # 추가·삭제·"목록"은 창이 그대로
        kb_sheet(a, 3)
        a.ev(f"$('mevIn').value='새것';{SAVE}")
        a.pg.wait_for_timeout(400)
        r = [a.ev(OPEN), a.ev("document.querySelectorAll('.mevr').length")]
        a.pg.tap('.mevr')
        a.pg.wait_for_timeout(100)
        a.pg.tap('#mevBack')
        a.pg.wait_for_timeout(400)
        r += [a.ev(OPEN), a.ev("!!document.querySelector('.mevr')")]
        a.pg.tap('.mevr')
        a.pg.wait_for_timeout(100)
        a.ev("$('mevDel').click();$('mevDel').click()")
        a.pg.wait_for_timeout(400)
        r += [a.ev(OPEN), a.ev("document.querySelectorAll('.mevr').length")]
        check(f'{name}: 추가·목록으로·삭제 뒤에는 창이 그대로', r == [True, 3, True, True, True, 2] and not a.errs, f'{r} {a.errs}')
        a.close()


def t_month_out(b, url):
    print('[한달: 지난달·다음 달 자리에 걸친 긴 일정 누르기]')
    # 11월 첫 주는 10/26~31이, 마지막 주는 12/1~6이 앞뒤 달 자리
    MR = [{'s': '2026-10-20', 'e': '2026-10-30', 't': '여행'}, {'s': '2026-10-28', 'e': '2026-11-03', 't': '방 정리'},
          {'s': '2026-11-30', 'e': '2026-12-08', 't': '수영'}, {'s': '2026-12-02', 'e': '2026-12-04', 't': '전시'}, {'s': '2026-12-02', 'e': '2026-12-05', 't': '캠핑'}, {'s': '2026-12-03', 'e': '2026-12-04', 't': '김장'}]
    st = {'mevs': {'2026-11-01': ['약속'], '2026-11-30': ['장보기']}, 'mrng': MR}
    # 앞뒤 달 날짜 k의 가로 가운데에서, 그날 보이는 테두리(이름)와 칸 자리
    AT = """(k=>{const V=document.querySelector('.mpp:not(.pg2)'),c=V.querySelector(`.mc[data-x="${k}"]`),w=c.closest('.mwk'),r=c.getBoundingClientRect(),x=r.left+r.width/2,W=w.getBoundingClientRect(),
      m=[...w.querySelectorAll('.mmo')].map(e=>e.getBoundingClientRect()).find(q=>x>=q.left&&x<=q.right);
      return {x,top:W.top,bot:W.bottom,more:m?(m.top+m.bottom)/2:0,L:[...w.querySelectorAll('.mbar.sp')].map(e=>{const q=e.getBoundingClientRect();return {t:e.dataset.t,l:q.left-2,r:q.right+2,a:q.top,b:q.bottom}}).filter(q=>x>=q.l&&x<=q.r)}})('%s')"""
    NOWK = "[sel,document.querySelector('#hTitle,.hd h1')?.textContent,[...document.querySelectorAll('.mpp:not(.pg2) .mc.on')].map(e=>e.dataset.go).join()]"
    WIN = "(()=>{const d=$('mevSheet');return d?.open?[d.dataset.ed||'',$('mevIn')?.value]:null})()"
    for name, w, h, kb in KB_PHONES:
        for lang in ('ko', 'en', 'ja') if name == KB_PHONES[0][0] else ('ko',):
            ctx = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': 667 if h == 647 else 956 if h == 897 else 852}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
            a = App(b, url, st, ctx=ctx, before=KB_SIM + f"__kb.mode='c';__kb.live({kb});" + f"localStorage.setItem('semsem.lang','{lang}');")
            a.pg.tap('[data-v=month]')
            a.pg.wait_for_timeout(250)
            bad, n, was = [], 0, a.ev(NOWK)
            for k in ('2026-10-26', '2026-10-28', '2026-10-31', '2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06'):
                q = a.ev(AT % k)
                ys = [(q['top'] + 2, None), (q['bot'] - 12, None)] + [((v['a'] + v['b']) / 2, v['t']) for v in q['L']] + ([(q['more'], '')] if q['more'] else [])
                for y, want in ys:
                    if want is None:  # 넓힌 자리: 위아래 15px까지 가장 가까운 것, 멀면 아무 일도 없음
                        d = sorted((max(v['a'] - y, y - v['b'], 0), v['t']) for v in q['L'])
                        if d and 13 < d[0][0] < 18 or q['more'] and abs(q['more'] - y) < 7:
                            continue
                        want = d[0][1] if d and d[0][0] <= 15 else ''
                    a.pg.touchscreen.tap(q['x'], y)
                    a.pg.wait_for_timeout(60)
                    got, n = a.ev(WIN), n + 1
                    ok = got is None if not want else got and got[1] == want and MR[int(got[0][2:])]['t'] == want
                    if not ok or a.ev(NOWK) != was:
                        bad.append(f'{k} {y:.0f} {want!r} {got} {a.ev(NOWK)}')
                    if got:
                        a.pg.wait_for_timeout(320)
                        a.ev("$('mevSheet').close()")
                        a.pg.wait_for_timeout(700)
            lab = a.ev("[...document.querySelectorAll('.mout')].map(e=>[e.getAttribute('aria-label'),e.dataset.ed,getComputedStyle(e).backgroundColor,e.closest('.pg2')?1:0])")
            check(f'{name} {lang}: 누른 줄의 일정 고치기 창이 뜨고, 빈 곳은 그대로, 고른 날과 달도 그대로', not bad and n > 20 and not a.errs, f'{n} {bad[:4]} {a.errs}')
            check(f'{name} {lang}: 화면 읽기 이름', len(lab) == 5 and all(MR[int(e[2:])]['t'] in t and len(t) > len(MR[int(e[2:])]['t']) + 8 and c == 'rgba(0, 0, 0, 0)' and not p for t, e, c, p in lab), f'{lab}')
            if lang != 'ko':
                a.close()
                continue
            # 자판·저장: 창은 한 번에 자리 잡고(작은 화면에서 줄이 많은 주는 자판 높이가 잡힐 때 12px 안에서 한 번 더 맞춤), 누른 주는 창 위에 보이고, 저장하면 닫힘
            bad = []
            for k, nm in (('2026-10-26', '여행'), ('2026-12-06', '수영'), ('2026-12-01', '수영')):
                y0 = a.ev('scrollY')
                q = a.ev(AT % k)
                v = next(v for v in q['L'] if v['t'] == nm)
                a.pg.touchscreen.tap(q['x'], (v['a'] + v['b']) / 2)
                a.pg.wait_for_timeout(700)
                row = f"""(()=>{{const r=__kb.at(document.querySelector('.mpp:not(.pg2) .mc[data-x="{k}"]').closest('.mwk')),t=__kb.at('#mevSheet').t;return r.t>=0&&r.b<=t+1}})()"""
                r0 = a.ev(row)
                a.ev('__kb.n=0;__kb.rec()')
                a.pg.tap('#mevIn')
                a.pg.wait_for_timeout(1500)
                L = a.ev('(()=>{const L=__kb.log;__kb.log=null;return L})()')
                seq = [x for i, x in enumerate(L) if not i or x != L[i - 1]]
                r1, see = a.ev(row), a.ev("__kb.see('#mevIn','#mevSheet .trow .pri')")
                a.ev("document.querySelector('#mevSheet .trow .pri').click()")
                a.pg.wait_for_timeout(1300)
                if not r0 or not r1 or see or len(seq) > (3 if '사파리' in name or abs(seq[-1][0] - seq[1][0]) <= 12 else 2) or a.ev("$('mevSheet').open") or abs(a.ev('scrollY') - y0) > 1 or a.ev("$('vMonth').style.transform") or a.ev(NOWK) != was:
                    bad.append(f'{k} {r0} {r1} {see} {seq[:5]} {y0}->{a.ev("scrollY")}')
            check(f'{name}: 자판이 떠도 창은 한 번에 자리 잡고 저장하면 닫힘', not bad and a.saved()['mrng'] == MR and not a.errs, f'{bad} {a.errs}')
            a.close()
    # 마우스·자판: 이번 달 칸은 전처럼, 꾹 눌러 끌기·Enter
    a = App(b, url, st)
    a.pg.click('[data-v=month]')
    a.pg.wait_for_timeout(200)
    q = a.ev(AT % '2026-10-28')
    y = (q['L'][0]['a'] + q['L'][0]['b']) / 2
    r, was = [], a.saved()
    for dx, dy, hold in ((90, 0, 0), (30, 0, 0), (0, 60, 0), (90, 60, 400)):
        a.pg.mouse.move(q['x'], y)
        a.pg.mouse.down()
        a.pg.wait_for_timeout(hold + 20)
        a.pg.mouse.move(q['x'] + dx, y + dy, steps=4)
        a.pg.mouse.up()
        a.pg.wait_for_timeout(120)
        r.append(a.ev(WIN))
    check('앞뒤 달 자리에서 누른 채 움직이면 창이 안 뜨고 일정도 그대로', r == [None] * 4 and a.saved() == was, f'{r}')
    c = a.ev("""(()=>{const r=document.querySelector('.mpp:not(.pg2) .mc[data-go="2026-11-01"]').getBoundingClientRect(),m=[...document.querySelectorAll('.mpp:not(.pg2) .mbar.sp')].find(e=>e.dataset.t==='방 정리').getBoundingClientRect();return [r.left+r.width/2,(m.top+m.bottom)/2]})()""")
    a.pg.mouse.click(*c)
    a.pg.wait_for_timeout(100)
    r = [a.ev(WIN), a.ev('sel')]
    a.pg.mouse.click(*c)
    a.pg.wait_for_timeout(400)
    r += [a.ev("$('mevSheet').open"), a.ev("$('mevSheet').dataset.ed||''")]
    check('이번 달 칸 위의 같은 일정은 전처럼(한 번은 고르기, 한 번 더는 그날 창)', r == [None, '2026-11-01', True, ''], f'{r}')
    a.pg.mouse.click(q['x'], y)  # 그날 창이 떠 있을 때 누르면 그 자리에서 고치기로 바뀜
    a.pg.wait_for_timeout(100)
    r = [a.ev(WIN)]
    a.ev("$('mevSheet').close()")
    a.pg.wait_for_timeout(600)
    a.ev("document.querySelector('.mout').focus()")
    a.pg.keyboard.press('Enter')
    a.pg.wait_for_timeout(400)
    r.append(a.ev(WIN))
    check('창이 떠 있을 때도, 자판 Enter로도 그 일정 고치기', bool(r[0]) and r[0][1] == q['L'][0]['t'] and bool(r[1]) and r[1][1] == '여행' and not a.errs, f'{r} {a.errs}')
    a.ev("$('mevDel').click();$('mevDel').click()")
    a.pg.wait_for_timeout(500)
    check('거기서 지우면 그 일정만 지워지고 창이 닫힘', a.saved()['mrng'] == MR[1:] and not a.ev("$('mevSheet').open"), f"{a.saved()['mrng']}")
    a.close()


def t_no_zoom(b, url):
    print('[화면 확대 막기]')
    st = {'items': [item(i, title=f'일정 {i}', typ='ev') for i in range(1, 9)], 'mevs': {'2026-11-10': ['여행']}}
    SC = 'Math.round(visualViewport.scale*100)/100'
    META = 'maximum-scale=1,user-scalable=no'

    def go(strip):
        """strip: viewport의 확대 금지를 안 따르는 기기처럼 그 글을 빼고 엶"""
        ctx = b.new_context(viewport={'width': 393, 'height': 600}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True, service_workers='block')
        if strip:
            ctx.route('**/*', lambda r: r.continue_() if r.request.resource_type != 'document' else (lambda f: r.fulfill(response=f, body=f.text().replace(',' + META, '')))(r.fetch()))
        a = App(b, url, st, ctx=ctx)
        c = ctx.new_cdp_session(a.pg)

        def pinch(x, y, k):
            for i in range(13):  # 두 손가락을 세로로 벌리거나 오므림
                d = 40 * (1 + (k - 1) * i / 12) if k > 1 else 110 * (1 + (k - 1) * i / 12)
                c.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart', 'touchPoints': [{'x': x, 'y': y - d, 'id': 0}, {'x': x, 'y': y + d, 'id': 1}]})
                a.pg.wait_for_timeout(16)
            c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            a.pg.wait_for_timeout(200)
            return a.ev(SC)

        def slide(x, y, dx, dy):
            for i in range(13):
                c.send('Input.dispatchTouchEvent', {'type': 'touchMove' if i else 'touchStart', 'touchPoints': [{'x': x + dx * i / 12, 'y': y + dy * i / 12, 'id': 0}]})
                a.pg.wait_for_timeout(16)
            c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            a.pg.wait_for_timeout(600)
        return a, c, pinch, slide
    for strip in (0, 1):
        a, c, pinch, slide = go(strip)
        bad = []
        for v, at in (('day', (200, 400)), ('clock', (200, 350)), ('week', (200, 350)), ('month', (200, 350)), ('month', (200, 90))):
            a.ev(f"setView('{v}')")
            a.pg.wait_for_timeout(200)
            r = [pinch(*at, 1.8)]
            a.pg.touchscreen.tap(*at)
            a.pg.touchscreen.tap(*at)
            a.pg.wait_for_timeout(500)
            r.append(a.ev(SC))
            a.ev("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
            a.pg.wait_for_timeout(300)
            if r != [1, 1]:
                bad.append(f'{v} {at} {r}')
        for js in ("setView('month');openMev('2026-11-10')", "$('mevSheet').close();openSheet(items[0])"):
            a.ev(js)
            a.pg.wait_for_timeout(450)
            if pinch(200, 470, 1.8) != 1:
                bad.append(js)
        a.ev("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        a.pg.wait_for_timeout(500)
        check(('확대 금지를 안 따르는 기기: ' if strip else '') + '모든 화면과 창에서 두 손가락·두 번 누르기로 확대 안 됨', not bad and not a.errs, f'{bad} {a.errs}')
        # 스크롤·쪽 넘기기·달 넘기기는 그대로
        a.ev("setView('month');scrollTo(0,0)")
        a.pg.wait_for_timeout(200)
        slide(200, 400, 0, -120)
        r = [a.ev('scrollY') > 30]
        a.ev('scrollTo(0,0)')
        slide(300, 400, -200, 0)
        r.append(a.ev('sel.slice(0,7)'))
        slide(100, 400, 200, 0)
        r.append(a.ev('sel.slice(0,7)'))
        a.ev("setView('day');scrollTo(0,0)")
        slide(200, 450, 0, -200)
        r.append(a.ev('scrollY') > 60)
        check('위아래 스크롤과 옆으로 넘기기는 그대로', r == [True, '2026-12', '2026-11', True] and not a.errs, f'{r} {a.errs}')
        if not strip:
            check('viewport에 확대 금지', a.ev("document.querySelector('meta[name=viewport]').content").endswith(META))
            a.close()
            continue
        # 이미 확대된 채: 달력 위에서도 움직이고 줄일 수 있고, 줄이면 전처럼
        a.ev("setView('month');scrollTo(0,0)")
        a.pg.wait_for_timeout(200)
        G = "['gesturestart','gesturechange'].map(t=>{const e=new Event(t,{bubbles:true,cancelable:true});document.querySelector('.mg').dispatchEvent(e);return e.defaultPrevented})"
        T2 = "[1,2].map(n=>{const el=document.querySelector('.mg'),t=[...Array(n)].map((_,i)=>new Touch({identifier:i,target:el,clientX:100+i*60,clientY:300})),e=new TouchEvent('touchmove',{bubbles:true,cancelable:true,touches:t,targetTouches:t,changedTouches:t});el.dispatchEvent(e);return e.defaultPrevented})"
        r = [a.ev(G), a.ev(T2)]
        c.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1.6})
        a.pg.wait_for_timeout(300)
        r += [a.ev(SC), a.ev(G), a.ev(T2), a.ev("getComputedStyle(document.querySelector('.gw .mc')).touchAction")]
        check('손가락 하나는 안 막고, 확대된 동안에는 두 손가락도 안 막음', r == [[True, True], [False, True], 1.6, [False, False], [False, False], 'auto'], f'{r}')
        x0 = a.ev('visualViewport.offsetLeft')
        slide(300, 400, -150, 0)
        r = [a.ev('visualViewport.offsetLeft') - x0 > 60, a.ev('sel.slice(0,7)'), a.ev("!!$('mevSheet')?.open")]
        a.ev("openMev('2026-11-10')")
        a.pg.wait_for_timeout(500)
        a.pg.evaluate("$('mevIn').focus()")
        a.pg.wait_for_timeout(300)
        r += [a.ev('vvTop()'), a.ev('Math.abs(vvH()-layH())<3')]
        a.ev("document.activeElement.blur();$('mevSheet').close()")
        a.pg.wait_for_timeout(600)
        r += [pinch(200, 400, 0.4), a.ev("document.documentElement.classList.contains('zm')")]
        slide(300, 400, -200, 0)
        r.append(a.ev('sel.slice(0,7)'))
        check('확대된 채 열려도 달력 위에서 움직이고 줄일 수 있음. 줄이면 옆으로 넘기기도 전처럼', r == [True, '2026-11', False, 0, True, 1, False, '2026-12'] and not a.errs, f'{r} {a.errs}')
        a.close()


def t_month_move(b, url):
    print('[한달에서 "한달에 표시" 일정 옮기기]')
    TO = '2026-11-25'
    ev = {**item(1, title='회의', typ='ev'), 'id': 'mt', 'start': 600, 'end': 690, 'cat': 'c2', 'star': True, 'mo': True}
    sub = [{**item(2, title='자료'), 'id': 's1', 'start': 630, 'end': 630, 'parent': 'mt', 'done': True},
           {**item(3, title='메일'), 'id': 's2', 'start': 600, 'end': 600, 'parent': 'mt'}]
    CATS = [{'id': 'c1', 'name': '하나', 'p': 'line'}, {'id': 'c2', 'name': '둘', 'p': 'line'}]

    def ser(until=None):
        return [{'sid': 'S', 'type': 'ev', 'title': '회의', 'start': 600, 'end': 690, 'cat': 'c2', 'star': True, 'r': 'd', 'from': TODAY, 'skip': [], **({'until': until} if until else {})}]
    plain = {'items': [ev, *sub, {**item(4), 'id': 'etc'}], 'cats': CATS, 'mevs': {TO: ['약속']}}
    sets = {'세부 할 일이 딸린 일정': plain,
            '끝없는 반복': {**plain, 'items': [{**ev, 'sid': 'S'}, *sub], 'series': ser()},
            '끝이 있는 반복': {**plain, 'items': [{**ev, 'sid': 'S'}, *sub], 'series': ser('2026-11-30')}}

    def drag(a, to=TO, mv='i:mt'):
        a.pg.click('[data-v=month]')
        a.pg.wait_for_timeout(150)
        p, q = a.ev("""(([to,mv])=>{const c=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
          return [c(document.querySelector(`.mpp:not(.pg2) .mbar[data-mv="${mv}"]`)),c(document.querySelector(`.mpp:not(.pg2) .gw .mc[data-go="${to}"]`))]})(%s)""" % json.dumps([to, mv]))
        a.pg.mouse.move(*p)
        a.pg.mouse.down()
        a.pg.wait_for_timeout(380)
        a.pg.mouse.move(*q, steps=5)
        a.pg.mouse.up()
        a.pg.wait_for_timeout(450)

    def norm(a):
        """저장된 일정·반복. 새로 만들어진 반복 날의 임의 id는 뺌"""
        d = a.saved()
        L = sorted(json.dumps({k: v for k, v in i.items() if k != 'id' or v in ('mt', 's1', 's2', 'etc')}, sort_keys=True, ensure_ascii=False) for i in d['items'])
        return [L, d.get('series'), d.get('mevs'), d.get('mrng')]
    for name, st in sets.items():
        a = App(b, url, st)
        a.ev('genSeries(),save(),render()')
        was = norm(a)
        drag(a)
        got = norm(a)
        m = a.ev("items.find(i=>i.id==='mt')")
        same = [m[k] for k in ('date', 'start', 'end', 'cat', 'star', 'mo', 'title')] == [TO, 600, 690, 'c2', True, True, '회의']
        und = a.ev("!$('mUndo').hidden&&!!$('mUndo').querySelector('button')")
        a.ev("$('mUndo').querySelector('button')?.click()")
        back = norm(a)
        errs = a.errs
        a.close()
        a = App(b, url, st)  # 고치는 창에서 날짜만 바꿔 저장
        a.ev(f"genSeries(),save(),render(),openSheet(items.find(i=>i.id==='mt')),$('fD').value='{TO}',$('form').requestSubmit()")
        a.pg.wait_for_timeout(150)
        ref = norm(a)
        check(f'{name}: 날짜만 바뀌고, 고치는 창에서 날짜를 바꾼 것과 기록이 똑같음', same and got == ref and not errs + a.errs, f'{m} {got == ref} {errs + a.errs}')
        check(f'{name}: 되돌리면 전부 전처럼', und and back == was, f'{und} {back == was}')
        a.close()
    # 놓은 날에서 하루·주간·한달 모두 맞게 보임
    a = App(b, url, plain)
    drag(a)
    see = [a.ev(f"""(()=>{{const w=document.querySelector('.mpp:not(.pg2) .mc[data-go="{TO}"]').closest('.mwk'),n=[...w.querySelectorAll('.mbar')].filter(e=>e.dataset.mv==='i:mt');return n.length===1&&n[0].textContent.startsWith('회의')&&document.querySelectorAll('.mpp:not(.pg2) .mbar[data-mv="i:mt"]').length===1}})()""")]
    a.ev(f"sel='{TO}';setView('day')")
    a.pg.wait_for_timeout(200)
    see.append(a.ev("['회의','자료','메일'].every(t=>$('vDay').textContent.includes(t))"))
    a.ev(f"sel='{TODAY}';render()")
    see.append(a.ev("!$('vDay').textContent.includes('회의')"))
    a.ev("setView('week')")
    a.ev(f"wevOpen=true;sel='{TO}';render()")
    see.append(a.ev("$('vWeek').textContent.includes('회의')"))
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    see.append(a.ev("items.find(i=>i.id==='mt').date") == TO)
    check('놓은 날에서 하루·주간·한달에 다 맞게 보이고, 다시 열어도 그대로', all(see) and not a.errs, f'{see} {a.errs}')
    a.close()
    # 반복 끝나는 날 뒤로는 고치는 창처럼 못 옮김
    a = App(b, url, {**plain, 'items': [{**ev, 'sid': 'S'}], 'series': ser(TODAY)})
    a.ev("sel='2026-11-20'")
    was = norm(a)
    a.pg.click('[data-v=month]')
    drag(a, '2026-11-30')
    t = a.ev("$('mUndo')?.textContent")
    check('반복 끝나는 날 뒤로는 고치는 창처럼 안 옮겨지고 그 까닭이 보임', norm(a) == was and t == '반복 끝나는 날이 시작 날짜보다 빠름' and not a.errs, f'{t} {a.errs}')
    a.close()


# 한달 숫자·요일·일정 이름만 검게 남기고 찍은 그림에서 잰 어긋남(px). 첫 쪽: 그려진 모양의 왼쪽 끝이 칸 왼쪽에서 4.4(긴 일정 이름도), 둘째 쪽: 숫자의 가운데가 요일의 가운데
MID_CSS = """#vMonth *{color:transparent!important;-webkit-text-fill-color:transparent!important;background:none!important;border-color:transparent!important;box-shadow:none!important;text-decoration:none!important}
#vMonth .mh span,#vMonth .mc:not(.x) .md,#vMonth .smd span,#vMonth .mbar.m1,#vMonth .mbar.sp i{color:#000!important;-webkit-text-fill-color:#000!important}#vMonth .mtop::after,#vMonth .mc::before,#vMonth .mc::after{display:none!important}"""
MID_JS = """async ([png,pg,Z])=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;
const x=cv.getContext('2d');x.drawImage(im,0,0);const P=document.querySelector('.mpp');
const ink=(r,a,b)=>{const X=Math.max(0,Math.round((r.left-a)*Z)),w=Math.round((r.right+b)*Z)-X,h=Math.round(r.height*Z),d=x.getImageData(X,Math.round(r.top*Z),w,h).data;let lo=1e9,hi=-1;
for(let i=0;i<w*h;i++)if(d[i*4]<110){const c=i%w;lo=Math.min(lo,c);hi=Math.max(hi,c)}return[(lo+X)/Z,(hi+1+X)/Z]},B=e=>e.getBoundingClientRect(),mid=(e,a,b)=>{const k=ink(B(e),a,b);return(k[0]+k[1])/2};
if(!pg){/* 첫 쪽: 그려진 점으로 잼. 한 자리 = 가운데가 요일 가운데, 두 자리 = 앞이 2~9 앞의 평균, 이름 = 앞이 그날 숫자 앞에서 눈맞춤만큼 왼쪽 */
const at=e=>{const g=document.createRange();g.selectNodeContents(e);return ink(g.getClientRects()[0],1.5,1)},R=[],N={},H=[...P.querySelectorAll('.mh span')].map(at),C=[...P.querySelectorAll('.mwk')[0].children].slice(0,7).map(e=>B(e).left);
H.forEach((h,i)=>R.push(['요일'+i,+(h[0]-C[i]-4.4).toFixed(2)]));
const D=[...P.querySelectorAll('.mc:not(.x)')].map(c=>{const i=parseInt(c.style.gridColumnStart)-1,n=c.querySelector('.md'),k=at(n);N[c.closest('.mwk').offsetTop+'/'+i]=k[0];return{t:n.textContent,k,m:(H[i][0]+H[i][1])/2}});
const W=D.filter(d=>+d.t>1&&+d.t<10),w=W.reduce((a,d)=>a+d.k[1]-d.k[0],0)/W.length;
D.forEach(d=>R.push(['숫자 '+d.t,+(d.t<10?(d.k[0]+d.k[1])/2-d.m:d.k[0]-(d.m-w/2)).toFixed(2)]));
/* 눈맞춤: 첫 글자를 크게 그려 15%·20% 넘게 칠해진 첫 줄까지의 평균 × 0.6 */
const eye=(ch,f)=>{const v=document.createElement('canvas');v.width=v.height=600;const q=v.getContext('2d');q.font=`${f.fontWeight} 300px ${f.fontFamily}`;q.fillText(ch,100,400);const d=q.getImageData(0,0,600,600).data,n=Array(600).fill(0);let a=600,t=600,b=0;for(let i=0;i<360000;i++)if(d[i*4+3]>127){const X=i%600,Y=i/600|0;n[X]++;a=Math.min(a,X);t=Math.min(t,Y);b=Math.max(b,Y)}
const g=u=>Math.min((n.findIndex(c=>c>(b-t+1)*u)-a)/300,.143);return .3*(g(.15)+g(.2))*parseFloat(f.fontSize)};
P.querySelectorAll('.mbar.m1,.mbar.sp i').forEach(e=>{if(!e.textContent)return;const m=e.closest('.mbar'),k=at(e)[0],to=N[m.closest('.mwk').offsetTop+'/'+m.dataset.c];R.push(['이름 '+e.textContent,to==null?+(k-C[+m.dataset.c]-4.4+eye(e.textContent[0],getComputedStyle(e))).toFixed(2):+(k-to+eye([...e.textContent][0],getComputedStyle(e))).toFixed(2)])});return R}
const H=[...P.querySelectorAll('.mh span')].map(e=>mid(e,2,-1));
const D=[...P.querySelectorAll('.smd')],o=parseInt(D[0].style.gridColumnStart)-1;
return D.map((c,i)=>{const n=c.querySelector('span');return[n.textContent,+(mid(n,5,5)-H[(o+i)%7]).toFixed(2)]})}"""


def t_week_move(b, url):
    print('[주간: 할 일을 꾹 눌러 다른 날로 끌기]')
    D = '2026-11-%02d'
    base = [item(1, date=D % 23, title='장보기'), item(2, date=D % 23, title='빨래', start=700, done=True, star=True), item(3, date=D % 23, title='전화', start=800),
            item(4, date=D % 25, title='책 읽기', start=540), item(5, date=D % 25, title='운동', start=900), item(6, date=D % 25, typ='ev', start=690, end=780, title='회의')]
    base = [{'star': False, **i} for i in base]
    RC = """(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.left+20,r.top+r.height/2,r.bottom]})"""

    def grab(a, i):
        x, y, _ = a.ev(f"{RC}('#vWeek [data-tid=ci{i}]')")
        a.pg.mouse.move(x, y)
        a.pg.mouse.down()
        a.pg.wait_for_timeout(380)

    def to(a, sel, dy=0, up=True):
        x, y, _ = a.ev(f"{RC}({json.dumps(sel)})")
        a.pg.mouse.move(x, y + dy, steps=6)
        a.pg.wait_for_timeout(40)
        if up:
            a.pg.mouse.up()
            a.pg.wait_for_timeout(420)

    def cell(d):
        return f'#vWeek .go[data-go="{D % d}"]'

    def ids(a, d):
        return a.ev(f"[...document.querySelector('{cell(d)}').closest('.wd').querySelectorAll('[data-tid]')].map(e=>+e.dataset.tid.slice(2))")

    def get(a, i):
        return next(x for x in a.saved()['items'] if x['id'] == f'ci{i}')
    a = App(b, url, {'items': base})
    a.pg.click('[data-v=week]')
    a.ev('save()')
    was = a.saved()['items']
    # 놓을 자리 표시 → 두 할 일 사이에 놓기 → 되돌리기
    grab(a, 2)
    to(a, '#vWeek [data-tid=ci5]', -6, up=False)
    mark = a.ev("[document.querySelectorAll('#vWeek .tdto').length,document.querySelector('#vWeek .tdto .go').dataset.go,document.querySelector('#vWeek .tdin').dataset.tid]")
    a.pg.mouse.up()
    a.pg.wait_for_timeout(420)
    g = get(a, 2)
    left = a.ev("document.querySelectorAll('#vWeek :is(.tdto,.tdin,.tdin2,.lift,.tdsrc)').length")
    check('끄는 동안 놓일 칸과 자리가 보이고, 놓으면 그 자리로', mark == [1, D % 25, 'ci5'] and ids(a, 25) == [4, 2, 5] and ids(a, 23) == [1, 3] and not left and not a.errs, f'{mark} {ids(a, 25)} {left} {a.errs}')
    check('날짜만 바뀌고 이름·시각·체크·중요 표시·분류는 그대로', {k: v for k, v in g.items() if k not in ('date', 'ord', 'parent')} == {k: v for k, v in base[1].items() if k not in ('date', 'ord', 'parent')} and g['date'] == D % 25, str(g))
    check('옮긴 날 그 시각에 일정이 있으면 그 일정의 할 일로(고치는 창과 같음)', g['parent'] == 'ci6', str(g))
    a.pg.click('#mUndo button')
    a.pg.wait_for_timeout(150)
    check('되돌리기', a.saved()['items'] == was and ids(a, 23) == [1, 2, 3] and a.ev("view") == 'week' and a.ev("$('mUndo').hidden"), str(ids(a, 23)))
    # 빈 날, 하나뿐인 할 일, 다른 날 맨 밑
    grab(a, 1)
    to(a, cell(24), 40)
    r = [ids(a, 24), ids(a, 23)]
    grab(a, 1)
    to(a, cell(28), 20)
    r += [ids(a, 28), ids(a, 24), get(a, 1).get('ord')]
    check('빈 날로도, 하나뿐인 할 일도 옮겨짐', r == [[1], [2, 3], [1], [], None] and not a.errs, str(r))
    # 메모 칸·달력 밖·화면 밖에 놓으면 제자리
    now = a.saved()['items']
    r = []
    for s, dy in (('#memo', 0), ('#tabs', 0), ('#vWeek .sbar', 0)):
        grab(a, 4)
        to(a, s, dy)
        r.append(a.saved()['items'] == now and ids(a, 25) == [4, 5] and not a.ev("document.querySelector('#vWeek .wl li[style*=translate]')"))
    check('메모 칸이나 칸 밖에 놓으면 제자리', all(r) and not a.errs, f'{r} {a.errs}')
    # 다른 칸에 갔다가 제 칸으로 돌아와 순서 바꾸기
    grab(a, 5)
    to(a, cell(28), 20, up=False)
    to(a, '#vWeek [data-tid=ci4]', -8)
    r = [ids(a, 25), get(a, 5)['date'], get(a, 5).get('ord'), get(a, 4).get('ord')]
    check('제 칸 안에서는 전처럼 순서 바꾸기', r == [[5, 4], D % 25, 0, 1] and not a.errs, f'{r} {a.errs}')
    # 꾹 누르지 않은 끌기·짧은 누름, 날짜 길게 누르기, 접힌 일정 줄
    now = a.saved()['items']
    x, y, _ = a.ev(f"{RC}('#vWeek [data-tid=ci4]')")
    a.pg.mouse.move(x, y)
    a.pg.mouse.down()
    to(a, cell(28), 20)
    r = [a.saved()['items'] == now]
    x, y, _ = a.ev(f"{RC}({json.dumps(cell(27))})")
    a.pg.mouse.move(x, y)
    a.pg.mouse.down()
    a.pg.wait_for_timeout(650)
    a.pg.mouse.up()
    a.pg.wait_for_timeout(450)
    r += [a.saved()['rest'], a.saved()['items'] == now, a.ev("document.querySelectorAll('#vWeek .evn[data-tid], #vWeek .evl[data-tid]').length")]
    a.pg.click('#vWeek [data-tid=ci4] .t')
    r.append(a.ev("[$('sheet').open,$('fT').value]"))
    check('안 누르고 끌면 그대로, 날짜 길게 누르면 쉬는 날, 짧게 누르면 고치는 창', r == [True, {D % 27: True}, True, 0, [True, '책 읽기']] and not a.errs, f'{r} {a.errs}')
    a.close()
    # 반복 할 일: 고치는 창에서 날짜만 바꿔 저장한 것과 같음
    def ser(until=None):
        return [{'sid': 'S', 'type': 'td', 'title': '물 주기', 'start': 600, 'end': 600, 'cat': 'c1', 'star': False, 'r': 'w', 'from': D % 23, 'skip': [], **({'until': until} if until else {})}]
    st = {'items': [{**base[0], 'title': '물 주기', 'sid': 'S'}, base[3]], 'series': ser()}

    def norm(a):
        d = a.saved()
        return [sorted(json.dumps({k: v for k, v in i.items() if k != 'id' or v in ('ci1', 'ci4')}, sort_keys=True) for i in d['items']), d['series']]
    a = App(b, url, st)
    a.pg.click('[data-v=week]')
    grab(a, 1)
    to(a, cell(24), 40)
    got = norm(a)
    skip = a.saved()['series'][0]['skip']
    a.close()
    a = App(b, url, st)
    a.pg.click('[data-v=week]')
    a.pg.click('#vWeek [data-tid=ci1] .t')
    a.ev(f"$('fD').value='{D % 24}'")
    a.pg.click('#form .pri')
    a.pg.wait_for_timeout(200)
    check('반복은 끈 하루만 옮겨지고, 고치는 창에서 바꾼 것과 같음', got == norm(a) and skip == [D % 23] and not a.errs, f'{skip} {a.errs}')
    a.close()
    a = App(b, url, {**st, 'series': ser(D % 25)})
    a.pg.click('[data-v=week]')
    now = a.saved()
    grab(a, 1)
    to(a, cell(27), 40)
    r = [a.saved() == now, a.ev("$('mUndo').textContent"), ids(a, 23)]
    check('반복이 끝난 뒤 날짜로는 안 옮겨지고 알림', r == [True, '반복 끝나는 날이 시작 날짜보다 빠름', [1]] and not a.errs, f'{r} {a.errs}')
    a.close()
    # 손가락: 화면 밑 끝으로 끌면 화면이 따라 움직여 아래 날에 놓을 수 있음
    ctx = b.new_context(viewport={'width': 375, 'height': 520}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    many = [item(10 + n, date=D % d, title=f'할 일 {n}', start=600 + n) for d in (23, 25, 27) for n in range(d, d + 6)]
    a = App(b, url, {'items': [base[0], *[{**i, 'id': f'{i["id"]}{i["date"][-2:]}'} for i in many]]}, ctx=ctx)
    a.pg.tap('[data-v=week]')
    a.pg.wait_for_timeout(200)
    cd = ctx.new_cdp_session(a.pg)

    def touch(t, *q):
        cd.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': q[0], 'y': q[1]}] if q else []})
    x, y, _ = a.ev(f"{RC}('#vWeek [data-tid=ci1]')")
    touch('touchStart', x, y)
    a.pg.wait_for_timeout(380)
    bot = a.ev("document.querySelector('.dock').getBoundingClientRect().top") - 12
    for k in range(1, 7):
        touch('touchMove', x, y + (bot - y) * k / 6)
        a.pg.wait_for_timeout(16)
    a.pg.wait_for_timeout(1600)
    sy, mx = a.ev('[scrollY,document.documentElement.scrollHeight-innerHeight]')
    at = a.ev("(()=>{const r=document.querySelector('#vWeek .lift').getBoundingClientRect();return r.top+r.height/2})()")
    q = a.ev(f"{RC}({json.dumps(cell(29))})")
    touch('touchMove', q[0], q[1] + 30)
    a.pg.wait_for_timeout(40)
    touch('touchEnd')
    a.pg.wait_for_timeout(420)
    check('화면 끝으로 끌면 화면이 따라가고, 할 일은 손가락에 붙어 있음', sy > 60 and sy >= mx - 2 and abs(at - bot) < 3 and get(a, 1)['date'] == D % 29 and not a.errs, f'{sy}/{mx} {at} {bot} {get(a, 1)["date"]} {a.errs}')
    a.close()


def t_month_mid(b, url):
    print('[한달: 요일·숫자·일정 이름의 자리, 달력 밑 한 줄]')
    nm = dict(zip((2, 5, 6, 10, 11, 12, 13, 14, 18, 24, 29), ('가방', '치과', '학교 모임', '저녁', '책 반납', '음악회', 'Apple', '1월 계획', '전시 보기', '집', 'lunch')))
    st0 = {'items': [item(1)], 'mevs': {f'2026-11-{d:02d}': [t] for d, t in nm.items()},
           'mrng': [{'s': '2026-11-16', 'e': '2026-11-17', 't': '여행'}, {'s': '2026-11-20', 'e': '2026-11-22', 't': '대청소'}]}
    for lang in ('ko', 'en', 'ja'):
        bad = []
        for w in (320, 375, 393, 430):
            ctx = b.new_context(viewport={'width': w, 'height': 850}, device_scale_factor=6, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
            a = App(b, url, st0, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
            a.pg.tap('[data-v=month]')
            for pg in (0, 1):
                a.ev(f'mGo({pg})')
                a.pg.wait_for_timeout(420)
                st = a.pg.add_style_tag(content=MID_CSS)
                a.pg.wait_for_timeout(120)
                r = a.pg.evaluate(MID_JS, [base64.b64encode(a.pg.screenshot()).decode(), pg, 6])
                st.evaluate('e=>e.remove()')
                off = [x for x in r if not abs(x[1]) <= (0.9 if pg else 0.3)]  # 6배 화면의 한 점은 0.17. 둘째 쪽은 획이 몰린 만큼 눈맞춤이 있음(작은 숫자)
                if off or len(r) != (30 if pg else 7 + 30 + len(nm) + 2):
                    bad.append(f'{w} {pg + 1}쪽 {len(r)} {off[:4]}')
                if not pg:
                    # 긴 일정: 테두리는 달력 왼쪽 선 안, 이름은 테두리에 안 닿고, 오른쪽 끝은 옆 칸 이름·테두리와 떨어짐. 오늘 원도 달력 선 안
                    g = a.ev("""(()=>{const P=document.querySelector('.mpp'),G=P.querySelector('.mg').getBoundingClientRect(),B=e=>e.getBoundingClientRect(),T=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()},S=[...P.querySelectorAll('.mbar.sp')],A=[...P.querySelectorAll('.mbar')];
                      return{n:S.length,l:Math.min(...S.map(e=>B(e).left))-G.left,t:Math.min(...S.map(e=>T(e.querySelector('i')).left-B(e).left)),r:Math.min(...S.flatMap(e=>A.filter(o=>o!==e&&+o.dataset.c===+e.dataset.e+1&&Math.abs(B(o).top-B(e).top)<9).map(o=>(o.classList.contains('sp')?B(o).left:T(o).left)-B(e).right))),o:B(P.querySelector('.mc.today .md')).left-B(P.querySelector('.mc.today')).left}})()""")
                    cut = a.ev("[...document.querySelectorAll('.mpp:not(.pg2) .mbar.m1')].map(e=>e.textContent)")
                    if not set(nm.values()) - {'전시 보기', '학교 모임', '1월 계획'} <= set(cut):
                        bad.append(f'{w} 이름 잘림 {cut}')
                    # 꽉 찬 이름도 그 칸 오른쪽 끝을 안 넘음(요일이 넓은 영어는 숫자와 이름이 안쪽에서 시작)
                    ov = a.ev("""['가나다라마바사','Appointment','Movie night','책 반납하고 오기'].map(t=>{mevs={};for(let d=1;d<31;d++)mevs['2026-11-'+String(d).padStart(2,'0')]=[t];renderMonth();return Math.max(...[...document.querySelectorAll('.mpp:not(.pg2) .mbar.m1')].map(e=>{const g=document.createRange();g.selectNodeContents(e);return Math.max(e.getBoundingClientRect().right,g.getBoundingClientRect().right)-e.closest('.mwk').querySelectorAll('.mc')[+e.dataset.c].getBoundingClientRect().right}))})""")
                    if max(ov) > 0.6:
                        bad.append(f'{w} 넘친 이름 {ov}')
                    if g['n'] != 2 or g['l'] < 0 or g['t'] < 2.5 or g['r'] < 1.9 or g['o'] < -0.05:
                        bad.append(f'{w} 긴 일정 {g}')
            a.close()
        check(f'{lang}: 폭 네 가지, 첫 쪽은 한 자리 숫자가 요일 글자 가운데, 두 자리는 첫 숫자가 한 자리 자리에, 이름은 그날 숫자 앞에, 둘째 쪽은 숫자가 요일 글자 가운데', not bad, '; '.join(bad))
    a = kb_open(b, url, 320, 700, {'items': [{**item(1, date='2026-12-31', typ='ev', end=660), 'mo': True}], 'mevs': {'2026-12-31': list('가나다라'), '2026-05-05': ['소풍']}, 'mrng': [{'s': '2026-12-30', 'e': '2027-01-02', 't': '여행'}]})
    bad, dist = [], set()
    for d, wk in (('2027-02-10', 4), ('2026-12-10', 5), ('2026-08-10', 6)):
        for w in (320, 393, 430):
            a.pg.set_viewport_size({'width': w, 'height': 700})
            for pg in (0, 1):
                a.ev(f"mPg=0;sel='{d}';setView('month');mGo({pg});scrollTo(0,9999)")
                a.pg.wait_for_timeout(420)
                r = a.ev("""(pg=>{const P=document.querySelector('.mpp'),q=s=>P.querySelector(s)?.getBoundingClientRect(),k=[...P.querySelectorAll('.mwk')],g=q('.smg'),z=pg?g.bottom:k.at(-1).getBoundingClientRect().bottom,
                  hit=(s,n)=>[...P.querySelectorAll(s)].every(e=>{const r=e.getBoundingClientRect();return[.1,.5,.9].every(u=>[.1,.5,.9].every(v=>{const x=r.left+r.width*u,y=r.top+r.height*v,t=document.elementFromPoint(x,y);return x>=innerWidth||y>=innerHeight||!t||e.contains(t)}))}),
                  D=q('.mtl svg'),a=q('.mstp'),c=q('.rcp');return{wk:pg?Math.round(g.height/42):k.length,dot:Math.round(D.top+D.height/2-z),day:pg?0:Math.round(q('.mday .mdt b').top-z),rc:[a.width,a.height,c.width,c.height,c.left-a.right].map(v=>Math.round(v*10)/10),hit:hit('.mstp')&&hit('.rcp')&&(pg||hit('.mday .mdt'))}})(%d)""" % pg)
                dist.add((pg, r['dot']))
                if r['wk'] != wk or r['rc'] != [40, 44, 40, 44, 0] or not r['hit'] or r['day'] > 38:
                    bad.append(f'{d} {w} {pg + 1}쪽 {r}')
    check('4·5·6주 달, 폭 세 가지: 도장·영수증·그날 제목이 가깝고 누르는 자리가 안 겹침', not bad, '; '.join(bad[:3]))
    check('도장·영수증은 달력마다 주 수와 상관없이 달력에서 같은 거리(일정 15, 도장 27)', dist == {(0, 15), (1, 27)}, str(dist))
    a.ev("mPg=0;sel='2026-05-05';setView('month')")
    a.pg.wait_for_timeout(200)
    r = a.ev("(()=>{const c=document.querySelector('.mpp .mc[data-go=\"2026-05-05\"]'),n=c.querySelector('.md').getBoundingClientRect(),h=c.querySelector('.mhol').getBoundingClientRect(),m=c.closest('.mwk').querySelector('.mbar.m1').getBoundingClientRect(),C=c.getBoundingClientRect();return[Math.round(h.left-n.right),Math.abs(m.left-C.left-4)<2,c.querySelector('.mhol').scrollWidth<=c.querySelector('.mhol').clientWidth+1]})()")
    check('공휴일 이름은 숫자 옆 같은 틈, 일정 이름은 숫자 밑', r == [3, True, True] and not a.errs, f'{r} {a.errs}')
    # 공휴일 이름이 다 보이고 옆 날짜에 안 닿음(목록의 모든 달). 옆 칸 이름끼리도 안 닿음
    bad = []
    for w in (320, 375, 393):
        a.pg.set_viewport_size({'width': w, 'height': 700})
        bad += a.ev("""(w=>[...new Set(Object.keys(HOL).map(k=>k.slice(0,7)))].flatMap(m=>{sel=m+'-15';mPg=0;setView('month');const P=document.querySelector('.mpp'),G=P.querySelector('.mg').getBoundingClientRect().right;
          return [...P.querySelectorAll('.mhol')].map(h=>{const g=document.createRange();g.selectNodeContents(h);const r=g.getBoundingClientRect().right,n=h.closest('.mc').nextElementSibling,x=n?.matches('.mc:not(.x)')&&n.querySelector('.md').getBoundingClientRect().left;return [w,h.closest('.mc').dataset.go,+((x||G+1)-r).toFixed(1),h.scrollWidth-h.clientWidth]}).filter(v=>v[2]<1||v[3]>0)}))(%d)""" % w)
        for t in ('가나다라마바사', '책 반납하고 오기', 'Appointment'):
            g = a.ev("""(t=>{mevs={};for(let d=1;d<31;d++)mevs['2026-11-'+String(d).padStart(2,'0')]=[t];mrng=[];sel='2026-11-15';renderMonth();const B=[...document.querySelectorAll('.mpp:not(.pg2) .mbar.m1')].map(e=>{const g=document.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect(),b=e.getBoundingClientRect();return[e.closest('.mwk').offsetTop,+e.dataset.c,r.left,Math.min(r.right,b.right),r.right-b.right]}),R=document.querySelector('.mpp .mg').getBoundingClientRect().right;
              return[Math.min(...B.map((x,i)=>B[i+1]&&B[i+1][0]===x[0]?B[i+1][2]-x[3]:9)),R-Math.max(...B.map(x=>x[3])),Math.max(...B.map(x=>x[4]))].map(v=>+v.toFixed(1))})(%s)""" % json.dumps(t))
            if g[0] < 1 or g[1] < -1 or g[2] > 0.6:
                bad.append(f'{w} {t} {g}')
    check('공휴일 이름과 꽉 찬 일정 이름이 안 잘리고 옆 칸에 안 닿음', not bad and not a.errs, f'{len(bad)} {bad[:8]} {a.errs}')
    a.close()


def t_month_ring(b, url):
    print('[한달: 원 안 숫자]')
    ctx = b.new_context(viewport={'width': 393, 'height': 850}, device_scale_factor=3, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, {'items': [item(d, date=f'2026-11-{d:02d}', done=True) for d in range(1, 31)]}, ctx=ctx)
    # 원의 가운데와 그 안 숫자 모양의 가운데가 얼마나 어긋나는지(검은 원에 흰 숫자). 오늘 할 일을 다 했어도 원이 있어야 함
    js = """async ([png,Z])=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const x=cv.getContext('2d');x.drawImage(im,0,0);
      return[...document.querySelector('.mpp').querySelectorAll('.mc.today')].map(c=>{const n=c.querySelector('.md'),r=n.getBoundingClientRect(),R=r.width/2-.7,cx=r.left+r.width/2,cy=r.top+r.height/2,X=Math.round(r.left*Z),Y=Math.round(r.top*Z),W=Math.round(r.width*Z);
      const d=x.getImageData(X,Y,W,W).data,a=[1e9,-1,1e9,-1];let k=0,t=0;for(let i=0;i<W*W;i++){const u=(i%W+.5+X)/Z,v=((i/W|0)+.5+Y)/Z;if((u-cx)**2+(v-cy)**2>R*R)continue;t++;const p=d[i*4];if(p<80)k++;if(p>150)a[0]=Math.min(a[0],u),a[1]=Math.max(a[1],u),a[2]=Math.min(a[2],v),a[3]=Math.max(a[3],v)}
      return[n.textContent,+((a[0]+a[1])/2-cx).toFixed(2),+((a[2]+a[3])/2-cy).toFixed(2),k/t>.5]})}"""
    shot = lambda: a.pg.evaluate(js, [base64.b64encode(a.pg.screenshot()).decode(), 3])
    a.ev("mPg=0;sel='2026-11-04';setView('month')")
    a.pg.wait_for_timeout(300)
    r = shot()
    for d in ('01', '10', '11', '21', '31'):  # 오늘이 다른 날일 때도
        a.ev(f"T='2026-{'12' if d == '31' else '11'}-{d}';sel=T;render();sel=T.slice(0,8)+'05';render()")
        a.pg.wait_for_timeout(200)
        r += shot()
    bad = [x for x in r if abs(x[1]) > .7 or abs(x[2]) > .5 or not x[3]]
    check('첫 쪽 오늘은 할 일을 다 해도 검은 원이 있고, 숫자가 원 가운데', len(r) == 6 and not bad, str(r))
    check('오류 없음', not a.errs, str(a.errs))
    a.close()


# 도장 달력의 그려진 자리(px): 숫자마다 [글자, 가로(요일 가운데에서), 세로(줄 가운데에서)], 오늘 고리 [가로, 세로, 지름, 상자로 잰 가로](이 시험의 크롬은 옮긴 그림을 1px 칸에 맞춰 그려 점으로는 0.5px + 재는 점 하나 0.17까지 어긋남), 큰 숫자 [왼쪽, 위, 밑], 목록 첫 줄 글자 위, 셋째 줄 수 밑, 줄마다 수의 오른쪽 끝
STAMP_JS = """async ([png,Z])=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const x=cv.getContext('2d');x.drawImage(im,0,0);
const P=document.querySelector('.mpp.pg2'),B=e=>e.getBoundingClientRect(),ink=(l,t,r,b,lim=150)=>{const X=Math.round(l*Z),Y=Math.round(t*Z),w=Math.round(r*Z)-X,h=Math.round(b*Z)-Y,d=x.getImageData(X,Y,w,h).data,o=[1e9,1e9,-1,-1];for(let i=0;i<w*h;i++)if(d[i*4]<lim){const u=i%w,v=i/w|0;o[0]=Math.min(o[0],u);o[1]=Math.min(o[1],v);o[2]=Math.max(o[2],u+1);o[3]=Math.max(o[3],v+1)}return o.map((v,i)=>(v+(i%2?Y:X))/Z)},n=v=>+v.toFixed(2);
const H=[...P.querySelectorAll('.mh span')].map(e=>{const r=B(e),k=ink(r.left,r.top,r.right,r.bottom);return(k[0]+k[2])/2}),D=[...P.querySelectorAll('.smd')],o=parseInt(D[0].style.gridColumnStart)-1,g=P.querySelector('.mtd');
const days=D.map((c,i)=>{const r=B(c),m=(r.top+r.bottom)/2,s=B(c.querySelector('span')),k=ink(Math.max(r.left,s.left-1),m-11,Math.min(r.right,s.right+1),m+11,190);return[c.textContent,c.classList.contains('ok'),n((k[0]+k[2])/2-H[(o+i)%7]),n((k[1]+k[3])/2-m)]});
let ring=null;if(g){const c=g.closest('.smd'),r=B(c),k=ink(r.left-1,r.top,r.right+1,r.bottom),i=D.indexOf(c);const v=B(g),h=mHead([...P.querySelectorAll('.mh span')],e=>{const t=document.createRange();t.selectNodeContents(e);return B(t)});ring=[n((k[0]+k[2])/2-H[(o+i)%7]),n((k[1]+k[3])/2-(r.top+r.bottom)/2),n(k[2]-k[0]),n((v.left+v.right)/2-h[(o+i)%7])]}
const R=[...P.querySelectorAll('.smr')].map(e=>{const a=B(e.firstChild),b=B(e.lastChild);return[ink(a.left-1,a.top,a.right,a.bottom,190),ink(b.left-1,b.top,b.right+1,b.bottom,190)]}),b=B(P.querySelector('.smb svg')),k=ink(b.left-1,b.top-3,b.right+2,b.bottom+3),L=B(P.querySelector('.smg'));
return{days,ring,big:[n(k[0]-L.left),n(k[1]),n(k[3])],top:n(R[0][0][1]),low:R[2]?n(R[2][1][3]):null,right:R.map(v=>n(L.right-v[1][2])),row:[...P.querySelectorAll('.smr')].map(e=>n(B(e).height)),wide:document.documentElement.scrollWidth<=innerWidth}}"""


def t_stamp(b, url):
    print('[한달: 도장 달력의 숫자와 목록]')
    long_ = '베란다 화분에 물 주기 그리고 창문 닫기'
    L = [item(100 * i + d, date=f'2026-11-{d:02d}', title=t, done=True) for i, (t, n) in enumerate([(long_, 29), ('산책', 24), ('빨래', 12), ('독서', 9), ('청소', 7), ('요리', 5), ('운동', 4), ('전화', 2)]) for d in range(1, n + 1)]
    bad = []
    for w in (320, 375, 393, 430):
        for lang in ('ko', 'en', 'ja'):
            ctx = b.new_context(viewport={'width': w, 'height': 850}, device_scale_factor=6, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
            a = App(b, url, {'items': L}, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
            a.pg.tap('[data-v=month]')
            a.pg.tap('.mstp')
            a.pg.wait_for_timeout(300)
            r = a.pg.evaluate(STAMP_JS, [base64.b64encode(a.pg.screenshot()).decode(), 6])
            far = [x for x in r['days'] if abs(x[2]) > 1.1 or abs(x[3]) > .35]
            # 큰 숫자 29의 9는 둥근 밑이 밑선보다 0.97 내려감(글꼴 모양). 셋째 줄 24는 밑이 평평함
            if far or r['ring'] is None or abs(r['ring'][0]) > .67 or abs(r['ring'][1]) > .3 or abs(r['ring'][2] - 35) > .4 or abs(r['ring'][3]) > .05 or abs(r['big'][0]) > .4 or abs(r['big'][1] - r['top']) > 2 or abs(r['big'][2] - .97 - r['low']) > .6 or max(r['right']) > 1.5 or set(r['row']) != {29} or len(r['row']) != 7 or not r['wide'] or a.errs:
                bad.append(f'{w} {lang} {far[:4]} {r["ring"]} {r["big"]} {r["top"]} {r["low"]} {max(r["right"])} {r["row"]} {r["wide"]} {a.errs}')
            a.close()
    check('폭 네 가지·세 언어: 숫자는 요일 글자와 줄의 가운데, 오늘 고리도 같은 가운데(지름 35), 큰 숫자의 왼쪽은 달력 끝·위는 첫 줄·밑은 셋째 줄, 수의 오른쪽 끝은 달력 끝, 줄은 29', not bad, '; '.join(bad))
    # 누르기
    a = turn_open(b, url, extra={'items': [*L, *[item(900 + d, date=f'2026-10-{d:02d}', title='산책', done=True) for d in range(1, 5)], item(950, date='2026-11-20', title='편지')], 'rest': {'2026-11-05': True}})
    st = "[document.querySelector('.smr[aria-pressed=true]')?.innerText.replace(/\\s+/g,' '),document.querySelectorAll('.smd.ok').length,document.querySelector('.smb')?.querySelectorAll('path').length]"
    a.pg.tap('.mstp')
    r = [a.ev(st)]
    for t in ('.smr:nth-of-type(3)', '#prev', '#prev', '#next', '#next', '.smr:nth-of-type(5)'):
        a.pg.tap(t)
        a.pg.wait_for_timeout(450)
        r.append(a.ev(st))
    want = [['모두 완료 27', 27, 2], ['산책 24', 24, 2], ['산책 4', 4, 1], ['모두 완료 0', 0, 1], ['산책 4', 4, 1], ['산책 24', 24, 2], ['독서 9', 9, 1]]
    check('목록을 누르면 그것을 한 날이 커지고 큰 숫자도 그 수. 쉬는 날·덜 한 날은 모두 완료로 안 셈. 달을 넘겨도 고른 것 그대로(그 달에 없으면 모두 완료)', r == want and not a.errs, f'{r} {a.errs}')
    a.pg.tap('.mstp')
    a.pg.tap('.mstp')
    r = a.ev(st)
    n = a.ev("[...document.querySelectorAll('.smr>span')].map(e=>e.textContent)")
    check('도장 달력을 새로 열면 모두 완료. 목록은 3일 이상 한 것을 많이 한 순서로 여섯까지', r[0] == '모두 완료 27' and n == ['모두 완료', long_, '산책', '빨래', '독서', '청소', '요리'] and not a.errs, f'{r} {n} {a.errs}')
    a.ev("document.querySelectorAll('.smr')[2].focus()")
    a.pg.keyboard.press('Enter')
    r = a.ev("[document.activeElement.innerText.replace(/\\s+/g,' '),document.activeElement.getAttribute('aria-pressed')]")
    check('자판으로 눌러도 바뀌고 초점은 그 줄에', r == ['산책 24', 'true'] and not a.errs, f'{r} {a.errs}')
    # 글자가 놓이는 높이가 다른 브라우저(아이폰은 숫자가 더 아래)여도 재서 맞춤: 줄 높이를 억지로 밀어 봄
    mid = """()=>['.smd.ok span','.smd:not(.ok) span'].map(q=>{const e=document.querySelector(q),f=getComputedStyle(e),g=document.createRange();g.selectNodeContents(e);const r=e.parentNode.getBoundingClientRect();
      return Math.round((g.getBoundingClientRect().top+mBase(f)-mInk('0',f.fontWeight,f.fontFamily).h*parseFloat(f.fontSize)-(r.top+r.bottom)/2)*100)/100})"""
    r = [a.ev(mid)]
    for sh in ('3px', '-3px'):
        a.ev(f"document.head.insertAdjacentHTML('beforeend','<style id=sh>.smd span{{padding-top:max(0px,{sh});padding-bottom:max(0px,calc(-1*{sh}))}}</style>');renderMonth()")
        r.append(a.ev(mid))
        a.ev("$('sh').remove()")
    check('숫자 높이는 브라우저가 놓은 줄을 재서 맞춤(글자가 밀려도 가운데)', all(abs(v) < .1 for x in r for v in x) and not a.errs, f'{r} {a.errs}')
    a.close()
    # 기록 없는 달
    a = turn_open(b, url, extra={'items': [], 'mevs': {}, 'mrng': []})
    a.pg.tap('.mstp')
    r = [a.ev(st), a.ev("!!document.querySelector('.smn')")]
    check('기록 없는 달은 0과 안내 한 줄', r == [['모두 완료 0', 0, 1], True] and not a.errs, f'{r} {a.errs}')
    a.close()


# 도장 영수증: [화면과 같은지(한 날·목록·고른 줄·큰 숫자), 용지마다 잰 값]. 잰 값은 그려진 점으로(영수증 단위):
# 옆으로 넘친 만큼, 날짜 숫자가 요일 글자·줄의 가운데에서 벗어난 만큼, 큰 숫자의 왼쪽·위(첫 줄 수)·밑(셋째 줄 수), 수의 오른쪽 끝, 말줄임한 이름 수
STAMP_RC = """()=>{const q=s=>[...document.querySelectorAll('.mpp.pg2 '+s)],L=rcLines(),c=L.find(o=>o.k==='cal'),m=L.find(o=>o.k==='sml'),J=JSON.stringify;
const same=[J([...c.on].map(k=>+k.slice(8)).sort((a,b)=>a-b))===J(q('.smd.ok').map(e=>+e.textContent)),J(m.its.map(i=>[i.l,i.n,i.b]))===J(q('.smr').map(e=>[e.firstChild.textContent,+e.lastChild.textContent,e.getAttribute('aria-pressed')==='true'])),m.n===c.on.size,!L.some(o=>o.k==='big')];
const C=CanvasRenderingContext2D.prototype,f=C.fillText,lead=(new Date(c.y,c.m,1).getDay()+6)%7,nd=new Date(c.y,c.m+1,0).getDate(),out=[];
for(const [pp,dd] of [['53'],['58'],['80'],['a4','a5'],['a4','a6']]){paper=pp;if(dd)diary=dd;const a4=isSheet(),W=a4?Math.round(RW58*DIARY[diary].w/58):Math.round(240*rollMM()/48/PRINT_SCALE),sc=2400/W,P=rollPad();let dots=0;
C.fillText=function(t){dots+=/…$/.test(t);return f.apply(this,arguments)};const cv=drawReceipt(W,sc);C.fillText=f;
const w=cv.width,d=cv.getContext('2d').getImageData(0,0,w,cv.height).data,ink=(l,t,r,b)=>{const X=Math.max(0,Math.round(l*sc)),Y=Math.round(t*sc),R=Math.min(w,Math.round(r*sc)),B=Math.min(cv.height,Math.round(b*sc)),o=[1e9,1e9,-1,-1];for(let v=Y;v<B;v++)for(let u=X;u<R;u++)if(d[(v*w+u)*4]<128){o[0]=Math.min(o[0],u);o[1]=Math.min(o[1],v);o[2]=Math.max(o[2],u+1);o[3]=Math.max(o[3],v+1)}return o.map(v=>v/sc)};
const cw=(W-P*2)/7,ch=Math.min(26,cw),y0=P+38.8,all=ink(0,0,W,cv.height/sc),H=[0,1,2,3,4,5,6].map(i=>{const k=ink(P+cw*i,y0,P+cw*(i+1),y0+13);return(k[0]+k[2])/2});let dx=0,dy=0;
for(let i=1;i<=nd;i++){const j=lead+i-1,X=P+cw*(j%7+.5),Y=y0+16+ch*((j/7|0)+.5),t=ymd(new Date(c.y,c.m,i))===T,k=ink(X-(t?8.7:cw/2),Y-(t?6.2:ch/2-.5),X+(t?8.7:cw/2),Y+(t?6.2:ch/2-.5));dx=Math.max(dx,Math.abs((k[0]+k[2])/2-H[j%7]));dy=Math.max(dy,Math.abs((k[1]+k[3])/2-Y))}
const y1=y0+16+ch*Math.ceil((lead+nd)/7)+19.6,n=m.its.map((_,i)=>ink(W-P-17,y1+18*i,W,y1+18*i+18)),b=ink(0,y1-2,P+64,y1+54),v=x=>+x.toFixed(2);
out.push([pp+(dd||''),v(Math.max(P-all[0],all[2]-(W-P))),v(dx),v(dy),v(Math.abs(b[0]-P)),v(Math.abs(b[1]-n[0][1])),n[2]?v(Math.abs(b[3]-n[2][3])):0,v(Math.max(...n.map(k=>Math.abs(k[2]-(W-P))))),dots])}
return[same,out]}"""


def t_stamp_receipt(b, url):
    print('[도장 영수증: 화면 그대로]')
    long_ = '베란다 화분에 물 주기 그리고 창문 닫기'
    L = [item(100 * i + d, date=f'2026-11-{d:02d}', title=t, done=True) for i, (t, n) in enumerate([(long_, 29), ('산책', 24), ('빨래', 12), ('독서', 9), ('청소', 7), ('요리', 5), ('운동', 4), ('전화', 2)]) for d in range(1, n + 1)]
    bad = []
    for lang in ('ko', 'en', 'ja'):
        for name, its in (('일곱 줄·6주', L), ('기록 없음', [])):
            a = turn_open(b, url, lang=lang, extra={'items': its, 'mevs': {}, 'mrng': [], 'rest': {'2026-11-05': True}})
            a.ev('fontReady()')
            a.pg.tap('.mstp')
            for i in ((0, 2, 4) if its else (0,)):
                a.ev(f"document.querySelectorAll('.smr')[{i}].click()")
                same, out = a.ev(STAMP_RC)
                if not all(same) or len(out) != 5 or any(x[1] > .3 or x[2] > 1 or x[3] > .7 or x[4] > .3 or x[5] > .7 or x[6] > .9 or x[7] > .4 or x[8] != (1 if its and x[0] != '80' else 0) for x in out) or a.errs:
                    bad.append(f'{lang} {name} {i} {same} {out} {a.errs}')
            a.close()
    check('세 언어·용지 다섯 가지: 고른 줄·한 날·큰 숫자가 화면과 같고, 숫자는 요일과 줄의 가운데, 큰 숫자는 첫 줄~셋째 줄, 수의 끝은 실선 끝, 긴 이름만 한 줄에 …', not bad, '; '.join(bad[:3]))


def t_week_icon(b, url):
    print('[주간: 일정 펴기·접기 꺾쇠]')
    bad = []
    for lang, open_, close in (('ko', '일정 펴기', '일정 접기'), ('en', 'Show plans', 'Hide plans'), ('ja', '予定を開く', '予定を閉じる')):
        ctx = b.new_context(viewport={'width': 320, 'height': 700}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, {'items': [item(1, typ='ev', end=660), item(2)]}, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.pg.tap('[data-v=week]')
        a.pg.wait_for_timeout(200)
        st = """(()=>{const w=$('wvb'),g=w.querySelector('svg').getBoundingClientRect(),q=document.querySelector('#vWeek .rcb svg').getBoundingClientRect(),h=(x,y)=>w.contains(document.elementFromPoint(x,y)),p=w.querySelector('path').getAttribute('d'),cx=g.left+g.width/2,cy=g.top+g.height/2;
          return{l:w.getAttribute('aria-label'),e:w.getAttribute('aria-expanded'),t:w.textContent,d:p.startsWith('M3.5 5.3')?'아래':'위',size:[g.width,q.width],dy:Math.round(q.top+q.height/2-cy),dx:Math.round(q.left+q.width/2-cx),tap:h(cx+14,cy)&&h(cx-27,cy)&&h(cx,cy-21)&&h(cx,cy+21),over:document.documentElement.scrollWidth>innerWidth,n:document.querySelectorAll('#vWeek .wvx,#vWeek [data-id="ci1"]').length}})()"""
        r = [a.ev(st)]
        for _ in range(2):
            a.pg.tap('#wvb')
            a.pg.wait_for_timeout(150)
            r.append(a.ev(st))
        want = [(open_, 'false', '아래'), (close, 'true', '위'), (open_, 'false', '아래')]
        if [(x['l'], x['e'], x['d']) for x in r] != want or any(x['t'] or x['size'] != [22, 22] or x['dy'] or x['dx'] != 32 or not x['tap'] or x['over'] for x in r) or a.errs:
            bad.append(f'{lang} {r} {a.errs}')
        a.close()
    check('한·영·일: 접힘은 아래, 펼침은 위 꺾쇠. 이름표 그대로, 영수증과 크기·높이가 같고 누르는 자리 44px', not bad, '; '.join(bad))


def t_week_line(b, url):
    print('[상단: 화살표와 날짜 줄의 높이]')
    bad = []
    for lang in ('ko', 'en', 'ja'):
        for w in (320, 393, 820):
            ctx = b.new_context(viewport={'width': w, 'height': 800}, locale='ko-KR', timezone_id='Asia/Seoul')
            a = App(b, url, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
            for v in ('day', 'clock', 'week', 'month'):
                a.pg.click(f'[data-v={v}]')
                a.pg.wait_for_timeout(100)
                r = a.ev("""(()=>{const R=e=>e.getBoundingClientRect(),m=e=>(R(e).top+R(e).bottom)/2,A=['prev','next'].map(i=>m($(i).querySelector('svg'))),
                  h=document.querySelector('.hd'),c=[...document.querySelectorAll($('week').hidden?'#wkn button':'#week .day b')];
                  return{n:c.length,d:Math.max(...c.flatMap(e=>A.map(y=>Math.abs(y-m(e))))),b:R(h).bottom-1-Math.max(...c.map(e=>R(e).bottom))}})()""")
                if v in ('day', 'clock'):
                    ok = r['n'] == 7 and r['d'] <= .5 and abs(r['b'] - 10.5) <= .5
                else:
                    ok = r['n'] == 2 and r['d'] <= .5
                if not ok:
                    bad.append(f'{lang} {w} {v} {r}')
            a.close()
    check('한·영·일, 폭 세 가지: 화살표 가운데가 날짜 숫자(주간·한달은 글자) 가운데, 날짜 동그라미에서 아래 선까지 10.5', not bad, '; '.join(bad))


def t_field_ring(b, url):
    print('[적는 칸의 검은 테두리]')
    ctx = b.new_context(viewport={'width': 393, 'height': 793}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
    a = App(b, url, {'items': [item(1, typ='ev', end=660)]}, ctx=ctx)
    bad, n = [], 0
    for name, js in (('하루', "setView('day')"), ('주간', "setView('week')"), ('일정 창', "setView('day');openSheet(items[0]);openPan('subP',true);openTm(true)"), ('그날 창', "$('sheet').close();setView('month');openMev(sel)"),
                     ('쿼터 항목 창', "$('mevSheet').close();$('mon').querySelector('button').click();setTimeout(()=>qcEdit(null),300)")):
        a.ev(js + ';0')
        a.pg.wait_for_timeout(600)
        r = a.ev("[...document.querySelectorAll('input:not([type]),input[type=text],textarea')].filter(e=>e.checkVisibility()).map(e=>{e.focus();const c=getComputedStyle(e);return[e.id||e.name||e.className,document.activeElement===e&&c.outlineStyle!=='none']})")
        n += len(r)
        bad += [f'{name} {k}' for k, x in r if x]
    a.ev("document.querySelector('.qfi.big').focus()")
    line = a.ev("getComputedStyle(document.querySelector('.qfi.big')).borderBottomWidth")
    a.pg.keyboard.press('Shift+Tab')
    btn = a.ev("[document.activeElement.tagName,getComputedStyle(document.activeElement).outlineStyle]")
    check('글자를 적는 칸은 눌러도 바깥 테두리가 없고 밑줄은 그대로, 단추의 자판 초점 표시는 그대로', n >= 9 and not bad and line == '1px' and btn == ['BUTTON', 'solid'] and not a.errs, f'{n} {bad} {line} {btn} {a.errs}')
    a.close()


def t_sleep_sheet(b, url):
    print('[수면 창]')
    a = App(b, url)

    def put(where, scope, bed, wake=None):
        a.ev(f"openSlpSheet('{where}')")
        a.pg.click(f'#slpScope [data-sc={scope}]')
        a.pg.fill('#slpBed2', bed)
        if wake:
            a.pg.fill('#slpWake2', wake)
        a.pg.click('#slpSave')
        a.pg.wait_for_timeout(150)

    top = "document.querySelector('.slpb .slt').textContent"
    put('top', 'day', '23:00', '08:00')
    r = a.ev(f"[slp.days[addD(sel,-1)],slp.days[sel],{top}]")
    check('위 띠는 어젯밤 취침과 오늘 기상을 고침', r[:2] == [{'bed': 1380}, {'wake': 480}] and r[2].startswith('수면 · 23:00–08:00'), str(r))
    put('bot', 'day', '22:30')
    r = a.ev("[slp.days[sel],document.querySelector('.slpb.end .slt').textContent]")
    a.ev('sel=addD(sel,1);render()')
    nx = a.ev(top)
    check('아래 줄은 오늘 밤 취침을 고치고 다음 날 위 띠에 이어짐', r == [{'wake': 480, 'bed': 1350}, '취침 · 22:30'] and nx.startswith('수면 · 22:30–'), f'{r} {nx}')
    a.ev('sel=addD(sel,-1);render()')
    put('bot', 'all', '23:15')
    r = a.ev('[slp.bed,slp.days[sel]]')
    check('매일로 바꾸면 기본값이 바뀌고 그날 따로 정한 취침은 지워짐', r == [1395, {'wake': 480}] and not a.errs, f'{r} {a.errs}')
    a.close()


def t_new_subs(b, url):
    print('[새 일정에 세부 할 일]')
    a = App(b, url)
    a.ev("openSheet(null,{type:'ev',date:sel,start:600,end:660,cat:cats[0].id})")
    a.pg.fill('#fT', '세부 시험')
    a.pg.click('#sRow')
    a.pg.fill('#subI', '하나')
    a.pg.press('#subI', 'Enter')
    a.pg.fill('#subI', '둘')
    a.pg.click('#subB')
    a.pg.click('#subs [data-sx]')
    a.pg.fill('#subI', '셋')
    a.pg.press('#subI', 'Enter')
    a.pg.click('#sheet button[type=submit]')
    a.pg.wait_for_timeout(200)
    r = a.ev("(()=>{const e=items.find(i=>i.title==='세부 시험');return[e.type,items.filter(i=>i.parent===e.id).map(i=>i.title+':'+i.start)]})()")
    check('저장하기 전에 적고 지운 세부 할 일이 그대로 일정에 딸려 들어감', r == ['ev', ['둘:600', '셋:600']] and not a.errs, f'{r} {a.errs}')
    a.close()


# 아이폰 한글 자판 흉내: 조합 알림 없이 한 글자를 지우고 새로 넣음. 초점이 같은 칸에 있는 동안 마지막 글자를 쥐고 있다가 다음 글자와 같이 다시 넣음
HAN_IOS = """window.__han=(()=>{let el=null,held='';addEventListener('focusin',()=>{el=null;held=''});
 const on=(t,d)=>el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:t,data:d}));
 return s=>{const a=document.activeElement;if(el!==a){el=a;held=''}s.forEach((step,i)=>{const t=i?step:held+step;if(held){a.value=a.value.slice(0,-1);on('deleteContentBackward',null)}a.value+=t;on('insertText',t);held=t.slice(-1)})}})();"""


def t_sub_enter(b, url):
    print('[세부 할 일: 엔터와 저장]')
    one = {'items': [{**item(1, typ='ev', start=600, end=660, title='장보기'), 'id': 'z'}, {**item(2, title='우유', parent='z'), 'id': 'y'}]}
    subs = "items.filter(i=>i.parent===(items.find(e=>e.title==='장보기')||{}).id).map(i=>[i.title,i.date,i.start,i.done].join())"
    row = lambda *L, d=TODAY, m=600: [f'{t},{d},{m},false' for t in L]
    new = "openSheet(null,{type:'ev',date:sel,start:600,end:660,cat:cats[0].id})"

    def opened(js, stored=None, before='', touch=False):
        ctx = b.new_context(viewport={'width': 393, 'height': 659}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True) if touch else None
        a = App(b, url, stored, ctx=ctx, before=before)
        a.ev(js + ';0')
        a.pg.wait_for_timeout(250)
        a.ev("$('subP').hidden&&$('sRow').click()")
        return a

    # 적어만 두고 저장
    for name, js, stored, had in (('새 일정', new, None, []), ('고치는 일정', "openSheet(items.find(i=>i.id==='z'))", one, ['우유'])):
        a = opened(js, stored)
        a.pg.fill('#fT', '장보기')
        a.pg.fill('#subI', '달걀')
        a.pg.press('#subI', 'Enter')
        a.pg.fill('#subI', '  두부 한 모 ')
        a.pg.click('#sheet button[type=submit]')
        a.pg.wait_for_timeout(200)
        r = a.ev(f"[$('sheet').open,$('subI').value,{subs}]")
        kept = [i['title'] for i in a.saved()['items'] if i.get('parent')]
        check(f'{name}: 추가를 안 누르고 저장해도 적은 글이 한 번만 같이 저장됨', r == [False, '', row(*had, '달걀', '두부 한 모')] and kept == [*had, '달걀', '두부 한 모'], f'{r} {kept}')
        a.ev("openSheet(items.find(i=>i.title==='장보기'));$('sRow').click()")
        a.pg.click('#sheet button[type=submit]')
        a.ev("openSheet(items.find(i=>i.title==='장보기'));$('subP').hidden&&$('sRow').click()")
        a.pg.fill('#subI', '   ')
        a.pg.click('#sheet button[type=submit]')
        r = a.ev(subs)
        check(f'{name}: 다시 저장하거나 빈칸만 있으면 더 안 들어감', r == row(*had, '달걀', '두부 한 모') and not a.errs, f'{r} {a.errs}')
        a.close()

    # 제목이 비어 저장이 막히면 적은 글이 남고, 제목을 적고 저장하면 한 번만
    a = opened(new)
    a.pg.fill('#subI', '달걀')
    a.pg.click('#sheet button[type=submit]')
    a.pg.click('#sheet button[type=submit]')
    r = a.ev("[$('sheet').open,$('subI').value,items.length,document.querySelectorAll('#subs li').length]")
    a.pg.fill('#fT', '장보기')
    a.pg.click('#sheet button[type=submit]')
    a.pg.wait_for_timeout(100)
    r2 = a.ev(subs)
    check('제목이 없어 저장이 막히면 적은 글이 그대로 있고, 제목을 적고 저장하면 한 번만', r == [True, '달걀', 0, 0] and r2 == row('달걀') and not a.errs, f'{r} {r2} {a.errs}')
    a.close()

    # 날짜·시각을 바꾸며 저장: 적어 둔 글도 바뀐 날짜·시각으로
    a = opened("openSheet(items.find(i=>i.id==='z'))", one)
    a.pg.fill('#subI', '달걀')
    a.ev("$('fD').value='2026-12-01';setT('fS',720);setT('fE',780)")
    a.pg.click('#sheet button[type=submit]')
    a.pg.wait_for_timeout(100)
    r = a.ev(subs)
    check('날짜·시각을 바꾸며 저장하면 적어 둔 글도 그 날짜·시각으로', r == row('우유', '달걀', d='2026-12-01', m=720) and not a.errs, f'{r} {a.errs}')
    a.close()

    # 할 일에는 세부 할 일 칸이 안 보이니 안 넣음. 저장 안 하고 닫으면 버림
    a = opened("openSheet(items.find(i=>i.id==='y'))", one)
    a.ev("$('subI').value='달걀'")
    a.pg.click('#sheet button[type=submit]')
    a.pg.wait_for_timeout(100)
    r = a.ev('items.map(i=>i.title)')
    a.ev("openSheet(items.find(i=>i.id==='z'));$('subI').value='달걀';closeSheet();openSheet(items.find(i=>i.id==='z'))")
    r2 = a.ev("[$('subI').value,items.length]")
    check('할 일에는 안 들어가고, 저장 안 하고 닫으면 다음 창에 안 남음', r == ['장보기', '우유'] and r2 == ['', 2] and not a.errs, f'{r} {r2} {a.errs}')
    a.close()

    # 아이폰 한글: 엔터·추가 뒤 초점과 자판은 그대로, 다음 글 앞에 앞 글자가 안 붙음
    for how in ('엔터', '추가'):
        a = opened(new, before=HAN_IOS + ";addEventListener('focusout',e=>e.relatedTarget||(window.__lost=(window.__lost||0)+1))", touch=True)
        a.pg.fill('#fT', '장보기')
        a.pg.tap('#subI')
        a.pg.wait_for_timeout(200)
        a.ev('window.__lost=0')
        at = "(r=>[r.x,r.y,r.width])($('subI').getBoundingClientRect())"
        x0 = a.ev(at)
        for w in (['ㄷ', '다', '달', '달ㄱ', '갸', '걀'], ['ㅇ', '우', '우ㅇ', '유']):
            a.ev(f'__han({json.dumps(w)})')
            if how == '엔터':
                a.pg.keyboard.press('Enter')
            else:
                a.ev("$('subB').click()")
            a.pg.wait_for_timeout(300)
        r = a.ev("[draftSubs.map(d=>d.title),$('subI').value,document.activeElement.id,$('sheet').classList.contains('kbup'),$('sheet').open,__lost,$('subK').value]")
        x1 = a.ev(at)
        check(f'아이폰 한글, {how}: 이어 적어도 앞 글자가 안 붙고 칸과 자판이 그대로', r == [['달걀', '우유'], '', 'subI', True, True, 0, ''] and x0[0] == x1[0] and x0[2] == x1[2] and not a.errs, f'{r} {x0} {x1} {a.errs}')
        a.close()

    # 조합 알림이 오는 자판(맥 크롬 등): 조합 중 엔터에도 마지막 글자까지 한 번만. 뒤에 엔터가 한 번 더 오든 안 오든 같음
    for name, again in (('엔터가 한 번', False), ('엔터가 두 번', True)):
        a = opened(new)
        a.pg.fill('#fT', '장보기')
        a.pg.focus('#subI')
        c = a.pg.context.new_cdp_session(a.pg)
        enter = {'key': 'Enter', 'code': 'Enter'}
        for w in ('달걀', '우유'):
            c.send('Input.insertText', {'text': w[0]})
            c.send('Input.imeSetComposition', {'text': w[1], 'selectionStart': 1, 'selectionEnd': 1})
            c.send('Input.dispatchKeyEvent', {'type': 'rawKeyDown', 'windowsVirtualKeyCode': 229, **enter})
            c.send('Input.insertText', {'text': w[1]})
            if again:
                c.send('Input.dispatchKeyEvent', {'type': 'keyDown', 'windowsVirtualKeyCode': 13, 'text': '\r', **enter})
            c.send('Input.dispatchKeyEvent', {'type': 'keyUp', 'windowsVirtualKeyCode': 13, **enter})
            a.pg.wait_for_timeout(120)
        r = a.ev("[draftSubs.map(d=>d.title),$('subI').value,$('sheet').open]")
        check(f'한글 조합 중 엔터({name} 옴): 마지막 글자까지 한 번만', r == [['달걀', '우유'], '', True] and not a.errs, f'{r} {a.errs}')
        a.close()
    # 일본어: 바꿀 글자를 고르는 엔터로는 추가되지 않고, 한 번 더 누르면 추가
    a = opened(new)
    a.pg.focus('#subI')
    c = a.pg.context.new_cdp_session(a.pg)
    c.send('Input.imeSetComposition', {'text': '牛乳', 'selectionStart': 2, 'selectionEnd': 2})
    c.send('Input.dispatchKeyEvent', {'type': 'rawKeyDown', 'windowsVirtualKeyCode': 229, 'key': 'Enter', 'code': 'Enter'})
    c.send('Input.insertText', {'text': '牛乳'})
    a.pg.wait_for_timeout(120)
    r = a.ev("[draftSubs.length,$('subI').value]")
    a.pg.keyboard.press('Enter')
    r2 = a.ev("[draftSubs.map(d=>d.title),$('subI').value]")
    check('일본어: 고르는 엔터로는 안 들어가고 다음 엔터에 들어감', r == [0, '牛乳'] and r2 == [['牛乳'], ''] and not a.errs, f'{r} {r2} {a.errs}')
    a.close()


def t_dump_drag(b, url):
    print('[덤프에서 끌어 넣기]')
    a = App(b, url, {'items': [item(1, typ='ev', start=600, end=660)], 'inbox': [{'id': 'd1', 'title': '덤프 시험', 'done': False}, {'id': 'd2', 'title': '남는 것', 'done': False}]})
    a.ev('dumpOpen=true;render();document.querySelector(".dchip").scrollIntoView({block:"end"})')
    a.pg.wait_for_timeout(200)
    c = a.pg.locator('.dchip').first.bounding_box()
    a.pg.mouse.move(c['x'] + 20, c['y'] + 15)
    a.pg.mouse.down()
    for y in range(int(c['y']), 300, -15):
        a.pg.mouse.move(c['x'] + 220, y)
        a.pg.wait_for_timeout(16)
    a.pg.mouse.up()
    a.pg.wait_for_timeout(200)
    r = a.ev("[inbox.map(x=>x.title),items.filter(i=>i.title==='덤프 시험').map(i=>[i.type,i.date===sel])]")
    check('덤프 글을 시간표로 끌면 그날 할 일이 되고 덤프에서는 빠짐', r == [['남는 것'], [['td', True]]] and not a.errs, f'{r} {a.errs}')
    a.close()


# 덤프 칸 줄 맞춤: 화면 그림에서 글자 점의 끝을 잼. h 머리 글자 앞, e "모두 보기" 끝, c 둥근 칸 [앞, 끝], f 적는 칸 앞·적기 끝, i 칸 안의 앞(첫 칸·둘째 칸·적는 칸), g 틈(머리 글자 밑-둥근 칸, 둥근 칸-적는 칸), n "오늘" 앞, d 덤프 칸 높이
DUMP_JS = """async([png,z])=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);
  const ink=(l,t,r,b,k=140)=>{l=Math.floor(l*z);t=Math.ceil(t*z);const w=Math.floor(r*z)-l,h=Math.floor(b*z)-t,d=x.getImageData(l,t,w,h).data;let a=1e9,e=-1,v=-1;for(let i=0;i<d.length;i+=4)if(d[i]<k){const p=i/4%w;a=Math.min(a,p);e=Math.max(e,p);v=Math.max(v,Math.floor(i/4/w))}return {l:(l+a)/z,r:(l+e+1)/z,b:(t+v+1)/z}};
  const R=q=>(q.nodeType?q:document.querySelector(q)).getBoundingClientRect(),f=v=>Math.round(v*100)/100,D=R('.dh'),on=R('.dt[data-dt=ib]'),nt=R('.dt[data-dt=nt]'),m=R('#dmore'),g=[...document.querySelectorAll('.dg')].slice(0,2).map(R),P=R('#dpi'),B=R('#dpf button');
  const h=ink(on.left-3,D.top,on.left+30,D.bottom,190),e=ink(m.left,D.top,innerWidth,D.bottom),t=ink(nt.left-3,D.top,nt.right,D.bottom,190);
  return {h:f(h.l),e:f(e.r),c:[f(g[0].left),f(g[1].right)],f:[f(P.left),f(B.right)],i:[...g.map(q=>f(ink(q.left+5,q.top+9,q.left+40,q.bottom-9).l-q.left)),f(ink(P.left+4,P.top+4,P.left+40,P.bottom-4,200).l-P.left)],g:[f(g[0].top-h.b),f(P.top-g[1].bottom)],n:f(t.l),d:f(R('#dump').height)}}"""


def t_untimed(b, url):
    print('[하루: 덤프 칸의 오늘(시간 미정 할 일)]')
    nt = lambda i, title, **kw: item(i, title=title, start=540, nt=True, **kw)
    dp = lambda n: [{'id': f'd{i}', 'title': ['우표 사기', '겨울 이불 꺼내기', '사진 인화'][i % 3], 'done': False} for i in range(n)]
    st = "[[...document.querySelectorAll('.dt')].map(e=>e.innerText+(e.getAttribute('aria-pressed')==='true'?'*':'')).join(),[...document.querySelectorAll('#chips .dg')].map(e=>e.querySelector('.dchip').innerText+(e.classList.contains('done')?'(함)':'')).join()]"
    # 줄 맞춤
    bad = []
    for w in (320, 375, 393, 430):
        for lang in ('ko', 'en', 'ja'):
            at = set()
            for n in (5, 12):
                ctx = b.new_context(viewport={'width': w, 'height': 850}, device_scale_factor=4, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
                a = App(b, url, {'items': [nt(i, t) for i, t in enumerate(['택배 보내기', '서류 내기', '건전지 사기'])], 'inbox': dp(n)}, ctx=ctx, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
                for k in ('ib', 'nt'):
                    a.pg.click(f'[data-dt={k}]')
                    a.pg.wait_for_timeout(100)
                    r = a.pg.evaluate(DUMP_JS, [base64.b64encode(a.pg.screenshot()).decode(), 4])
                    at.add((r['n'], r['d']))
                    x = [r['h'] - 16, r['c'][0] - 16, r['f'][0] - 16, r['e'] - w + 16, r['c'][1] - w + 16, r['f'][1] - w + 16] + [v - 13 for v in r['i']]
                    if max(map(abs, x)) > .5 or abs(r['g'][1] - 8) > .3 or (lang == 'ko' and abs(r['g'][0] - 8) > .6) or a.errs:
                        bad.append(f'{w} {lang} {n} {k} {r} {a.errs}')
                a.close()
            if len({v[1] for v in at}) != 1 or max(v[0] for v in at) - min(v[0] for v in at) > .3:
                bad.append(f'{w} {lang} 자리가 밀림 {at}')
    check('폭 네 가지·세 언어: 왼쪽·오른쪽 끝과 칸 안의 앞이 한 줄, 틈이 같음, 눌러 바꾸거나 덤프가 두 자리가 돼도 "오늘"과 높이가 그대로', not bad, '; '.join(bad[:3]))
    # 바꾸기 · 체크 · 적기
    a = App(b, url, {'items': [nt(1, '택배'), nt(2, '서류'), nt(3, '전구')], 'inbox': dp(1)})
    r = [a.ev(st)]
    a.pg.fill('#dpi', '적던 글')
    a.pg.click('[data-dt=nt]')
    r += [a.ev(st), a.ev("[$('dpi').value,$('dpi').placeholder,document.activeElement.id]")]
    a.pg.fill('#dpi', '')
    a.ev('document.activeElement.blur()')
    a.pg.click('#chips .ck')
    r += [a.ev(st)]
    a.pg.wait_for_timeout(1200)
    r += [a.ev(st)]
    a.pg.fill('#dpi', '우유')
    a.pg.click('#dpf button')
    r += [a.ev("items.filter(i=>i.title==='우유').map(i=>[i.type,i.nt,i.start,i.date===T,i.parent])"), a.ev('[inbox.length,document.activeElement.id]')]
    a.pg.click('#next')
    a.pg.wait_for_timeout(200)
    r += [a.ev(st), a.ev("$('dpi').placeholder")]
    want = [['덤프 1*,오늘 3', '우표 사기'], ['덤프 1,오늘 3*', '택배,서류,전구'], ['적던 글', '오늘 할 일 적기', 'dpi'], ['덤프 1,오늘 2*', '택배(함),서류,전구'], ['덤프 1,오늘 2*', '서류,전구,택배(함)'], [['td', True, 540, True, None]], [1, 'dpi'], ['덤프 1,이날 0*', ''], '이날 할 일 적기']
    check('처음은 덤프. 바꿔도 적던 글과 초점 그대로, 체크하면 잠시 뒤 뒤로, 적으면 그날 것, 다른 날은 "이날"', r == want and not a.errs, f'{r} {a.errs}')
    a.close()
    # 끌기: 시간표 오른쪽은 할 일(일정 안이면 그 일정 것), 왼쪽은 일정. 옆 글자에 놓으면 덤프와 그날 사이
    a = App(b, url, {'items': [item(9, typ='ev', start=600, end=660), nt(1, '택배', star=True), nt(2, '서류'), nt(3, '전구', star=True)], 'inbox': dp(1)})

    def pull(x, y):
        c = a.pg.locator('#chips .dchip').first.bounding_box()
        a.pg.mouse.move(c['x'] + 10, c['y'] + 15)
        a.pg.mouse.down()
        for i in range(1, 13):
            a.pg.mouse.move(c['x'] + 10 + (x - c['x'] - 10) * i / 12, c['y'] + 15 + (y - c['y'] - 15) * i / 12)
            a.pg.wait_for_timeout(16)
        see = a.ev("[document.querySelector('.dt.hot')?.dataset.dt||'',getComputedStyle($('dpf')).visibility,getComputedStyle(document.querySelector('.dh')).visibility]")
        a.pg.mouse.up()
        a.pg.wait_for_timeout(500)
        return see

    def to(k):
        q = a.pg.locator(f'[data-dt={k}]').bounding_box()
        return pull(q['x'] + q['width'] / 2, q['y'] + 8)

    a.pg.click('[data-dt=nt]')
    got = []
    for x in (300, 80):
        a.ev('scrollTo(0,0)')
        got.append(pull(x, a.ev("$('tl').getBoundingClientRect().top+yAt(615)")))
    got += [a.ev("items.filter(i=>i.id!=='ci9'&&!i.nt).map(i=>[i.title,i.type,i.start>=600&&i.start<660,i.parent])")]
    check('시간표에 놓으면 시각이 생김: 오른쪽은 그 일정의 할 일, 왼쪽은 일정', got == [['', 'hidden', 'visible']] * 2 + [[['택배', 'td', True, 'ci9'], ['서류', 'ev', True, None]]] and not a.errs, f'{got} {a.errs}')
    r = [to('ib'), a.ev("[inbox.map(i=>i.title).join(),items.filter(i=>i.nt).length,$('mUndo').hidden]")]
    a.pg.click('#mUndo button')
    r += [a.ev("[inbox.length,items.filter(i=>i.nt).map(i=>[i.title,i.star]),$('mUndo').hidden]")]
    a.pg.click('[data-dt=ib]')
    r += [to('nt'), a.ev("[inbox.length,items.filter(i=>i.nt).map(i=>[i.title,i.date===T,i.start])]")]
    want = [['ib', 'hidden', 'visible'], ['우표 사기,전구', 0, False], [1, [['전구', True]], True], ['nt', 'hidden', 'visible'], [0, [['전구', True, 540], ['우표 사기', True, 540]]]]
    check('옆 글자에 놓으면 덤프와 오늘 사이를 옮기고, 되돌리면 중요 표시까지 전대로', r == want and not a.errs, f'{r} {a.errs}')
    a.close()
    # ✕: 양쪽 같은 자리, 되돌리기
    a = App(b, url, {'items': [nt(1, '택배')], 'inbox': dp(2)})
    q = "[inbox.map(i=>i.title).join(),items.filter(i=>i.nt).map(i=>i.title).join(),document.querySelector('#mUndo span')?.textContent]"
    x = "Math.round(document.querySelector('.dg .cx svg').getBoundingClientRect().left*10)/10"
    r, at = [], []
    for k in ('ib', 'nt'):
        a.pg.click(f'[data-dt={k}]')
        at.append(a.ev(x))
        a.pg.click('.dg .cx')
        r.append(a.ev(q))
        a.pg.click('#mUndo button')
        r.append(a.ev(q)[:2])
    want = [['겨울 이불 꺼내기', '택배', '지움'], ['우표 사기,겨울 이불 꺼내기', '택배'], ['우표 사기,겨울 이불 꺼내기', '', '지움'], ['우표 사기,겨울 이불 꺼내기', '택배']]
    check('덤프와 오늘의 ✕는 같은 자리이고, 지운 것은 되돌릴 수 있음', r == want and at[0] == at[1] and not a.errs, f'{r} {at} {a.errs}')
    a.close()
    # 적는 창
    a = App(b, url, {'items': [item(9, typ='ev', start=540, end=660)]})
    a.pg.click('#add')
    r = [a.ev("$('wN').hidden")]
    a.pg.click('[data-k=td]')
    a.pg.fill('#fT', '우표 사기')
    a.pg.click('#tRow')
    a.pg.click('#noT')
    r += [a.ev("[$('tTx').textContent,$('tmW').hidden]")]
    a.pg.click('#form .acts .pri')
    r += [a.ev("items.filter(i=>i.type==='td').map(i=>[i.title,i.nt,i.start,i.parent])")]
    a.pg.click('[data-dt=nt]')
    a.pg.click('#chips .dchip')
    r += [a.ev("$('tTx').textContent")]
    a.pg.click('#tRow')
    a.pg.fill('#fS input', '10')
    a.pg.click('#form .acts .pri')
    r += [a.ev("items.filter(i=>i.type==='td').map(i=>['nt' in i,i.start%720,i.parent])"), a.ev(st)]
    check('적는 창: 할 일에만 "시간 미정", 저장하면 "오늘"에 보이고 시각을 적으면 시간표로', r[:4] == [True, ['미정', True], [['우표 사기', True, 540, None]], '미정'] and r[4][0][:2] == [False, 600] and r[5] == ['덤프 0,오늘 0*', ''] and not a.errs, f'{r} {a.errs}')
    a.close()
    # 저장 · 두 탭 · 영수증 · 가져오기
    a = App(b, url, {'items': [nt(1, '택배'), item(2, title='우유', start=480)], 'inbox': [{'id': 'd1', 'title': '이미 적은 것', 'done': False}]})
    r = a.ev("""(()=>{const A=canonAll(stNow()),B=JSON.parse(JSON.stringify(A)),C=JSON.parse(JSON.stringify(A));delete B.items[0].nt;B.items[0].start=B.items[0].end=840;C.items[0].title='소포';
      const m=[true,false].map(k=>mixAll(A,B,C,k).items[0]).map(i=>[i.title,i.start,'nt' in i]);
      const L=rcLines('day','rc').filter(o=>o.k==='ev').map(o=>[o.l,o.tm]);
      const s=cinSort(cTxt('td|아니요|2026-12-02 00:00|서류\\ntd|아니요|2026-12-02 14:30|전화\\ntd|아니요||메모\\ntd|아니요|2026-12-03 00:00|이미 적은 것','2026-11-29','2026-12-31'));
      return [m,L,s.add.map(e=>[e.type,e.title,e.date,e.start,!!e.nt]),s.old]})()""")
    want = [[['소포', 840, False]] * 2, [['택배', ''], ['우유', '08:00']], [['td', '서류', '2026-12-02', 540, True], ['td', '전화', '2026-12-02', 870, False], ['ib', '메모', '2026-11-29', 0, False]], 1]
    check('두 탭에서 시각과 이름을 따로 고쳐도 둘 다 남음, 영수증 맨 위, 가져오기에서 날짜만 있는 할 일은 그날로', r == want and not a.errs, f'{r} {a.errs}')
    a.close()


OLD_SW = """var CACHE = 'semsem-v1', FILES = ['./', 'index.html', 'styles.css', 'js/main.js', 'js/quarter.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { const req = e.request; e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; }).catch(() => caches.open(CACHE).then(c => c.match(req)))); });"""  # v44까지 쓰던 방식


def t_update(b, url):
    print('[새 버전을 올린 직후 10분: 쓰던 기기에서 새 파일과 옛 파일이 안 섞임]')
    sw = open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()
    n = int(re.search(r"semsem-v(\d+)'", sw)[1])
    tmp = tempfile.mkdtemp()
    for k in (1, 2, 3):  # 1 = 옛 방식(버전 안 붙음), 2 = 지금, 3 = 그다음
        d = os.path.join(tmp, str(k))
        shutil.copytree(ROOT, d, ignore=shutil.ignore_patterns('.git*', 'tests', '__pycache__'))
        put = lambda f, fn: (lambda p, t: open(p, 'w', encoding='utf-8').write(fn(t)))(os.path.join(d, f), open(os.path.join(d, f), encoding='utf-8').read())
        put('index.html', lambda t: re.sub(r'\?v=\d+', '' if k == 1 else f'?v={n + k - 2}', t).replace('<title>', f'<meta name="pv" content="{k}"><title>'))
        put('sw.js', lambda t: OLD_SW if k == 1 else t.replace(f'semsem-v{n}', f'semsem-v{n + k - 2}'))
        put('styles.css', lambda t: t + f'\n:root {{ --pv: {k}; }}\n')
        for f in ('main', 'quarter'):
            put(f'js/{f}.js', lambda t: t + f'\nwindow.pv_{f} = {k};\n')
        for r, _, fs in os.walk(d):  # 올린 때를 다르게(바뀌었는지 이 때로 앎)
            for f in fs:
                os.utime(os.path.join(r, f), (1.7e9 + k * 1000,) * 2)

    class H(Quiet):
        root, age = '', None

        def translate_path(self, p):
            self.directory = H.root
            return super().translate_path(p)

        def end_headers(self):
            self.send_header('Cache-Control', f'max-age={H.age(self.path.split("?")[0])}')
            super().end_headers()

    see = """()=>[+document.querySelector('meta[name=pv]').content,+getComputedStyle(document.documentElement).getPropertyValue('--pv'),pv_main,pv_quarter]"""
    reg = "navigator.serviceWorker.register('sw.js').then(r=>r.update()).then(r=>new Promise(f=>{const w=r.installing||r.waiting;if(!w)return f();w.onstatechange=()=>w.state==='activated'&&f()})).then(()=>1)"
    # 기기가 들고 있는 파일 가운데 무엇이 먼저 낡는지 두 가지로(제목 파일은 늘 먼저 받아 먼저 낡음)
    for nm, keep in [('화면 모양 파일이 옛것으로 남아 있을 때', '.css'), ('js 파일이 옛것으로 남아 있을 때', '.js')]:
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
        s.daemon_threads = True
        threading.Thread(target=s.serve_forever, daemon=True).start()
        u = f'http://127.0.0.1:{s.server_address[1]}/'
        H.root, H.age = os.path.join(tmp, '1'), staticmethod(lambda p: 600 if p.endswith(keep) else 0)
        ctx = b.new_context(locale='ko-KR')
        ctx.add_init_script("try{localStorage.setItem('semsem.intro','1')}catch(e){}")

        def visit(up=True):
            pg = ctx.new_page()
            pg.goto(u)
            pg.wait_for_timeout(150)
            r = pg.evaluate(see)
            if up:
                pg.evaluate(reg)
            pg.close()
            return r
        got = [visit(), visit()]
        H.root, H.age = os.path.join(tmp, '2'), staticmethod(lambda p: 600)
        got += [visit(), visit()]
        H.root = os.path.join(tmp, '3')
        got += [visit(), visit()]
        s.shutdown()
        s.server_close()
        got.append(visit(False))
        check(f'{nm}: 옛 방식 → 지금 → 다음 버전으로 열 때마다 한 버전만, 오프라인도', got == [[k] * 4 for k in (1, 1, 2, 2, 3, 3, 3)], str(got))
        ctx.close()
    shutil.rmtree(tmp)


# ---------- 반복 고르는 팝업 ----------
def t_repeat_pop(b, url):
    print('[반복 고르는 팝업]')
    NEW = "openSheet(null,{type:'%s',date:'2026-12-02',start:600,end:660,cat:'c1',parent:null})"
    up = "!$('repW').hidden"
    tx = "$('rTx').textContent"
    on = "[...document.querySelectorAll('#repD [aria-pressed=true]')].map(b=>b.textContent).join('')"
    qk = "[...document.querySelectorAll('#rep [aria-pressed=true]')].map(b=>b.textContent).join('')"
    day = lambda *k: [a.pg.click(f'#repD [data-w="{x}"]') for x in k]
    a = App(b, url)
    a.ev(NEW % 'td')
    a.pg.wait_for_timeout(300)
    h = a.ev("$('sheet').offsetHeight")
    r = [a.ev(up)]
    a.pg.click('#rRow')
    r += [a.ev(up), a.ev(on), a.ev(qk), a.ev(tx), a.ev("$('reTx').textContent"), a.ev("$('repD').textContent"), a.ev("$('sheet').offsetHeight") == h]
    check('반복 줄을 누르면 팝업이 뜨고 창 높이는 그대로. 처음에는 아무것도 안 켜짐', r == [False, True, '', '', '안 함', '계속', '월화수목금토일', True], str(r))
    r = []
    for k in ((1, 3), (3, 1), (1, 2, 3, 4, 5), (6, 0), (6,), (0,), (1, 2, 3, 4, 5, 6, 0)):
        day(*k)
        r.append([a.ev(on), a.ev(qk), a.ev(tx)])
    check('요일을 켜고 끄면 매일·평일·주말도 같이 켜지고, 다 끄면 안 함', r == [['월수', '', '매주 월·수'], ['', '', '안 함'], ['월화수목금', '평일', '평일'], ['월화수목금토일', '매일', '매일'],
          ['월화수목금일', '', '매주 월·화·수·목·금·일'], ['월화수목금', '평일', '평일'], ['토일', '주말', '주말']], str(r))
    r = []
    for q in ('we', 'd', 'wd', 'wd'):
        a.pg.click(f'#rep [data-r="{q}"]')
        r.append([a.ev(on), a.ev(tx)])
    check('켜진 매일·평일·주말을 다시 누르면 안 함', r == [['', '안 함'], ['월화수목금토일', '매일'], ['월화수목금', '평일'], ['', '안 함']], str(r))
    a.ev('repPop(false)')
    a.pg.click('#tRow')
    a.pg.locator('#fS input').first.fill('08')
    a.pg.click('#rRow')
    r = a.ev(f"[{up},$('tmW').hidden,$('tTx').textContent]")
    check('펼친 시간 칸은 접히고 적은 시각은 그대로', r == [True, True, '08:00'], str(r))
    # 저장하는 규칙: 요일을 하나씩 다 켜도 요일마다(w), 매일·평일·주말을 누르면 그것. 껐다 켜서 돌아오면 전 그대로
    r = []
    for js in ("repPick([1,2,3,4,5])", "document.querySelector('#rep [data-r=wd]').click()", "repDraw()"):
        a.ev("repPick([]);repQ='';" + js)
        r.append(a.ev('repSel'))
        day(5)
        r.append(a.ev('repSel'))
        day(5)
        r.append(a.ev('repSel'))
        a.ev("repPick([])")
    check('요일을 하나씩 다 켠 것과 평일을 누른 것이 전처럼 저장되고, 껐다 켜면 전 그대로', r == ['w', 'w', 'w', 'wd', 'w', 'wd', '', 'w', ''], str(r))
    # 끝나는 날
    day(1, 3)
    a.pg.click('#fRepToB')
    a.pg.wait_for_timeout(250)
    D = "[dpD.open,dpM,dpD.querySelector('.dpn').getAttribute('aria-pressed'),dpD.querySelector('.dpg [aria-pressed]')?.dataset.dd||'',dpD.querySelector('[data-dd]:not([disabled])')?.dataset.dd]"
    r = [a.ev(D)]
    a.pg.click('.dpa[data-n="-1"]') if a.ev('dpM') == '2027-01' else None
    r.append(a.ev(D))
    a.pg.click('[data-dd="2026-12-23"]')
    r.append([a.ev('dpD.open'), a.ev(up), a.ev("$('reTx').textContent"), a.ev(tx)])
    a.pg.click('#fRepToB')
    r.append(a.ev(D))
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(100)
    r.append(a.ev(f"[dpD.open,{up},$('sheet').open]"))
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(100)
    r.append(a.ev(f"[{up},$('sheet').open,{tx},document.activeElement.id]"))
    check('끝나는 날: 시작 날짜 전은 못 고르고, 고르면 팝업으로 돌아와 "…까지". esc는 달력, 팝업 차례로 닫음', r == [[True, '2026-12', 'true', '', '2026-12-02'], [True, '2026-12', 'true', '', '2026-12-02'],
          [False, True, '12월 23일까지', '매주 월·수'], [True, '2026-12', 'false', '2026-12-23', '2026-12-02'], [False, True, True], [False, True, '매주 월·수 · 12월 23일까지', 'rRow']], str(r))
    a.pg.click('#rRow')
    a.pg.click('#fRepToB')
    a.pg.click('.dpn')
    r = [a.ev(f"[dpD.open,{up},$('reTx').textContent,repEnd,$('fRepTo').value]")]
    a.ev("$('fRepTo').value='2028-01-05';setRepEnd('d')")
    r.append(a.ev("$('reTx').textContent"))
    a.ev("$('fRepTo').value='2027-03-05';setRepEnd('d')")
    r.append(a.ev("$('reTx').textContent"))
    day(1, 3)
    r.append(a.ev(f"[{tx},repEnd,$('reTx').textContent]"))
    check('계속을 누르면 끝나는 날이 없어지고, 해가 바뀌는 먼 날은 해도 보임. 요일을 다 끄면 끝나는 날도 없어짐', r == [[False, True, '계속', '', ''], '2028년 1월 5일까지', '3월 5일까지', ['안 함', '', '계속']], str(r))
    # 달력 높이
    a.pg.click('#fRepToB')
    a.pg.wait_for_timeout(250)
    H = set()
    for _ in range(14):
        H.add(tuple(a.ev("(()=>{const r=dpD.getBoundingClientRect();return[r.top,r.height]})()")))
        a.pg.click('.dpa[data-n="1"]')
    check('달을 넘겨도(여섯 줄인 달 포함) 달력 높이와 자리가 그대로', len(H) == 1, str(H))
    a.pg.keyboard.press('Escape')
    # 닫기
    r = []
    for do in (lambda: a.pg.mouse.click(200, 5), lambda: a.pg.keyboard.press('Escape'), lambda: a.pg.click('#fT'), lambda: a.pg.click('#repOk'), lambda: a.pg.click('.grab')):
        a.ev('repPop(true)')
        do()
        a.pg.wait_for_timeout(100)
        r.append(a.ev(f"[{up},$('sheet').open]"))
    check('창 밖·esc·적는 칸·완료·빈 곳을 누르면 팝업만 닫힘', r == [[False, True]] * 5, str(r))
    a.ev('repPop(true)')
    day(3)
    a.pg.fill('#fT', '수영')
    a.ev('repPop(true)')
    a.pg.click('#form .pri')
    a.pg.wait_for_timeout(150)
    s = a.saved()['series']
    check('팝업이 떠 있어도 한 번에 저장됨. 저장 모양은 전과 같음', not a.ev("$('sheet').open") and [(x['r'], x['from']) for x in s] == [('w', '2026-12-02')] and set(s[0]) <= {'sid', 'type', 'title', 'start', 'end', 'cat', 'star', 'r', 'from', 'skip', 'until'}, str(s))
    a.ev(NEW % 'td')
    a.pg.fill('#fT', '걷기')
    a.ev("repPop(true);repPick([1]);$('fRepTo').value='2026-11-30';setRepEnd('d');repPop(false);$('form').requestSubmit()")
    r = a.ev(f"[{up},$('sheet').open,$('err').hidden]")
    a.ev('closeSheet()')
    a.ev(NEW % 'td')
    r += a.ev(f"[{up},{tx},$('fRepTo').value]")
    check('끝나는 날이 시작보다 빠르면 팝업을 열어 알림. 닫았다 열면 처음 상태', r == [True, True, False, False, '안 함', ''] and not a.errs, f'{r} {a.errs}')
    a.ev('closeSheet()')
    # 고치는 창
    a.ev("openSheet(items.find(i=>i.title==='수영'&&i.date==='2026-12-09'))")
    a.pg.wait_for_timeout(300)
    vis = "$('endRep').offsetHeight>0"
    r = [a.ev(vis)]
    a.pg.click('#rRow')
    r += [a.ev(vis), a.ev(on)]
    a.pg.click('#endRep')
    r += [a.ev(up), a.ev("$('endRep').textContent")]
    a.pg.click('#endRep')
    a.pg.wait_for_timeout(150)
    check('고치는 창: 반복을 열면 "이날부터 반복 끝내기"가 있고 두 번 눌러 끝냄', r == [False, True, '수', True, '한 번 더 누르면 이날부터 모두 지워요'] and [i['date'] for i in a.saved()['items']] == ['2026-12-02'] and not a.errs, f"{r} {a.errs}")
    a.close()
    # 자판만으로, 화면 낭독기
    a = App(b, url)
    a.ev(NEW % 'td')
    a.pg.wait_for_timeout(300)
    ae = "(e=>e.id||e.dataset.w||e.dataset.r)(document.activeElement)"
    a.ev("$('rRow').focus()")
    a.pg.keyboard.press('Enter')
    L = []
    for _ in range(12):
        a.pg.keyboard.press('Tab')
        L.append(a.ev(ae))
    a.pg.keyboard.press('Shift+Tab')
    a.pg.keyboard.press('Enter')
    a.pg.locator('#dpBox[open]').wait_for()
    a.pg.keyboard.press('Escape')
    a.pg.wait_for_timeout(100)
    r = [L, a.ev(ae)]
    for _ in range(3):
        a.pg.keyboard.press('Shift+Tab')
    a.pg.keyboard.press('Space')
    r += [a.ev(on), a.ev("getComputedStyle(document.activeElement).outlineStyle") != 'none']
    for _ in range(5):
        a.pg.keyboard.press('Tab')
    r += [a.ev(up)]
    a.ev("repPop(true);$('repOk').focus()")
    a.pg.keyboard.press('Enter')
    r += [a.ev(up), a.ev(ae), a.ev("$('sheet').open")]
    check('자판만으로 열고, 옮기고, 고르고, 지나가거나 완료를 누르면 닫힘', r == [['1', '2', '3', '4', '5', '6', '0', 'd', 'wd', 'we', 'fRepToB', 'repOk'], 'fRepToB', '월화수목금토일', True, False, False, 'rRow', True], str(r))
    a.ev("setRepEnd('')")
    r = a.ev("""[$('rRow').getAttribute('aria-expanded'),(repPop(true),$('rRow').getAttribute('aria-expanded')),$('rRow').getAttribute('aria-controls'),$('repW').getAttribute('role'),$('repW').getAttribute('aria-label'),
      $('repD').getAttribute('aria-label'),$('repD').firstChild.getAttribute('aria-label'),$('repD').firstChild.getAttribute('aria-pressed'),$('fRepToB').getAttribute('aria-label'),$('shT').textContent,$('sheet').getAttribute('aria-labelledby')]""")
    check('화면 낭독기에 이름과 켜짐이 읽힘. 창 이름은 안 보여도 남아 있음', r == ['false', 'true', 'repW', 'group', '반복', '반복할 요일', '월요일', 'true', '반복 끝나는 날, 계속', '추가', 'shT'] and not a.errs, f'{r} {a.errs}')
    a.close()
    # 줄 맞춤
    BOX = """(()=>{const g=e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom]},t=e=>{const r=document.createRange();r.selectNodeContents(e);return g(r)},q=s=>document.querySelector(s),
      ink=e=>{const f=getComputedStyle(e),k=mInk(e.textContent.slice(-1),f.fontWeight,f.fontFamily);return t(e.firstChild)[2]-(k.l-2*k.o)*parseFloat(f.fontSize)}; /* 보이는 글자의 오른쪽 끝 */
      return{form:g($('form')),pop:g($('repW')),row:g($('rRow')),box:g($('repD')),ti:t($('kind').firstChild)[1],title:g($('fT')),ends:[ink($('rep').lastElementChild),ink($('repOk'))],line:g(q('.rpe')),ico:g(q('#fRepToB rect')),end:g($('fRepToB')),ok:g($('repOk')),
       c:[...document.querySelectorAll('#repD b')].map(e=>[g(e),t(e)]),q:[...$('rep').children].map(g),star:g(q('#fStar path')),chev:['dRow','tRow','rRow','sRow'].map(i=>g($(i).querySelector('i'))[2]),
       ov:$('sheet').scrollWidth-$('sheet').clientWidth,tab:g($('kind').firstChild),cc:g($('cc'))}})()"""
    near = lambda x, y, d=.6: abs(x - y) <= d
    for lang in ('ko', 'en', 'ja'):
        bad = {}
        for W in (320, 375, 393, 430):
            ctx = b.new_context(viewport={'width': W, 'height': 700}, locale='ko-KR', timezone_id='Asia/Seoul', device_scale_factor=3)
            a = App(b, url, ctx=ctx, before=f"localStorage.setItem('semsem.lang','{lang}');")
            a.ev(NEW % 'ev')
            a.pg.wait_for_timeout(350)
            a.pg.click('#rRow')
            a.pg.wait_for_timeout(250)
            q0 = a.ev(BOX)['q']
            for name, u in (('계속', ''), ('날짜', '2026-12-28'), ('해까지', '2028-12-28')):
                a.ev(f"setRep('wd');$('fRepTo').value='{u}';setRepEnd('{'d' if u else ''}')")
                z = a.ev(BOX)
                c = [x[0] for x in z['c']]
                gap = [c[i + 1][0] - c[i][2] for i in range(6)]
                ok = {'폭': near(z['pop'][0], z['form'][0]) and near(z['pop'][2], z['form'][2]), '줄 바닥에서 4': near(z['row'][3] - z['pop'][3], 4), '선은 8 안': near(z['line'][0] - z['box'][0], 8, .1) and near(z['box'][2] - z['line'][2], 8, .1), '제목 안 가림': z['pop'][1] > (z['title'][1] + z['title'][3]) / 2 + 13,
                      '주말과 완료의 끝': all(near(x, z['line'][2], .5) for x in z['ends']), '달력 그림의 앞': near(z['ico'][0] - .5, z['line'][0], .7), '원 사이': max(gap) - min(gap) < .1 and min(gap) > .9,
                      '원 둘레': near(c[0][0] - z['box'][0], z['box'][2] - c[6][2]) and near(c[0][1] - z['box'][1], z['box'][3] - c[0][3]), '글자 가운데': all(near(x[0] + x[2], y[0] + y[2], 1) for x, y in z['c']),
                      '안 겹침': z['q'][0][0] >= z['line'][0] and z['end'][2] <= z['ok'][0] - 12, '안 밀림': all(near(x, y, .1) for m, n in zip(q0, z['q']) for x, y in zip(m, n)),
                      '별': near(z['star'][2], z['form'][2], 1), '화살표': all(near(x, z['form'][2], .8) for x in z['chev']), '탭과 닫기': near(z['tab'][0], z['form'][0]) and near(sum(z['tab'][1::2]), sum(z['cc'][1::2]), 1), '안 넘침': z['ov'] <= 0}
                if not all(ok.values()):
                    bad[W, name] = [k for k, v in ok.items() if not v]
            a.pg.click('#fRepToB')
            a.pg.wait_for_timeout(250)
            z = a.ev("(()=>{const g=e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom]},h=dpD.querySelector('.dph');return{h:h.scrollWidth-h.clientWidth,t:g(dpD.querySelector('.dpt')),n:g(dpD.querySelector('.dpn')),a:g(dpD.querySelector('.dpa')),d:g(dpD),f:g($('form')),p:g($('repW'))}})()")
            if not (z['h'] <= 0 and z['t'][2] <= z['n'][0] and z['n'][2] <= z['a'][0] + 1 and z['t'][3] - z['t'][1] < 45 and near(sum(z['n'][1::2]), sum(z['a'][1::2]), 1) and near(z['d'][0], z['f'][0]) and near(z['d'][2], z['f'][2]) and near(z['p'][3], z['d'][3], .6) and z['d'][1] <= z['p'][1]):
                bad[W, '달력'] = z
            if a.errs:
                bad[W, '오류'] = a.errs
            a.close()
        check(f'{lang}: 폭 네 가지에서 주말과 완료의 끝·달력 그림의 앞·별·화살표가 줄에 맞고 아무것도 안 겹침', not bad, str(bad))
    # 자판이 떠 있을 때
    for W, H, K in ((393, 723, 301), (320, 568, 253)):
        ctx = b.new_context(viewport={'width': W, 'height': H}, locale='ko-KR', timezone_id='Asia/Seoul', has_touch=True, is_mobile=True)
        a = App(b, url, ctx=ctx)
        a.ev(NEW % 'ev')
        a.pg.wait_for_timeout(400)
        a.ev(f"window.zK={K};Object.defineProperty(visualViewport,'height',{{get:()=>innerHeight-zK}});document.addEventListener('focusout',()=>{{zK=0;setTimeout(()=>visualViewport.dispatchEvent(new Event('resize')),120)}});0")
        a.pg.tap('#fT')
        a.ev("visualViewport.dispatchEvent(new Event('resize'))")
        a.pg.wait_for_timeout(600)
        was = a.ev("$('sheet').className")
        a.pg.evaluate("$('rRow').click()")
        a.pg.wait_for_timeout(1300)
        r = a.ev(f"(()=>{{const d=$('repW').getBoundingClientRect(),s=$('sheet').getBoundingClientRect(),r=$('rRow').getBoundingClientRect();return[{up},document.activeElement.id,d.top>=s.top&&d.top>=0,r.bottom<=innerHeight,$('sheet').className]}})()")
        check(f'{W}×{H}: 자판이 떠 있을 때 누르면 자판이 내려간 뒤 팝업이 다 보임', 'kbup' in was and r[:4] == [True, 'sheet', True, True] and 'kbup' not in r[4] and not a.errs, f'{was} {r} {a.errs}')
        a.close()


# ---------- 반복: 요일 여러 개 고르기 ----------
def t_weekdays(b, url):
    print('[반복: 요일 여러 개 고르기]')
    from datetime import date, timedelta
    END90 = '2027-02-27'  # 오늘(2026-11-29 일요일)부터 90일

    def new(a, day, keys=(), title='수영', until=None, typ='td'):
        """추가 창에서 그날의 요일과 keys(1 = 월 … 0 = 일)를 차례로 누른 뒤 저장"""
        a.ev(f"openSheet(null,{{type:'{typ}',date:'{day}',start:600,end:660,cat:'c1',parent:null}})")
        a.pg.fill('#fT', title)
        a.pg.click('#rRow')
        for k in (date.fromisoformat(day).isoweekday() % 7, *keys):
            a.pg.click(f'#repD [data-w="{k}"]')
        if until:
            a.ev(f"$('fRepTo').value='{until}';setRepEnd('d')")
        save(a)

    def save(a):
        a.pg.click('#form .pri')
        a.pg.wait_for_timeout(150)

    def edit(a, day, *js, title=None):
        """그날 것을 열어 js를 차례로 돌리고 저장"""
        a.ev(f"openSheet(items.find(i=>i.date==='{day}'&&i.sid{f'&&i.title==={json.dumps(title)}' if title else ''}))")
        for j in js:
            a.ev(j)
        save(a)

    def days(a, **k):
        return sorted(i['date'] for i in a.saved()['items'] if i.get('sid') and all(i.get(x) == v for x, v in k.items()))

    def every(wd, lo, hi=END90):
        """lo부터 hi까지 그 요일(월 = 0 … 일 = 6)인 날"""
        n = (date.fromisoformat(hi) - date.fromisoformat(lo)).days
        return [str(d) for d in (date.fromisoformat(lo) + timedelta(x) for x in range(n + 1)) if d.weekday() in wd]
    tap = lambda *w: ';'.join(f"document.querySelector('#repD [data-w=\"{x}\"]').click()" for x in w)
    on = "[...document.querySelectorAll('#repD [aria-pressed=true]')].map(b=>b.textContent).join('')"

    # 새로 적기
    a = App(b, url)
    new(a, '2026-12-02', (1, 5))  # 수요일에 월·금을 더함
    s = a.saved()
    want = every({0, 2, 4}, '2026-12-02')
    check('월·수·금: 고른 요일마다 만들어짐', days(a) == want, f'{len(days(a))} {len(want)}')
    check('저장 모양은 전과 같은 매주 반복 세 개(같은 묶음)', [(x['r'], x['from']) for x in s['series']] == [('w', '2026-12-02'), ('w', '2026-12-04'), ('w', '2026-12-07')]
          and len({x['sid'].split('.')[0] for x in s['series']}) == 1 and all(set(x) <= {'sid', 'type', 'title', 'start', 'end', 'cat', 'star', 'r', 'from', 'skip', 'until'} for x in s['series']), str(s['series']))
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('다시 열어도 그대로(더 안 생김)', days(a) == want and a.saved()['series'] == s['series'] and not a.errs)
    a.ev("openSheet(items.find(i=>i.date==='2026-12-11'))")
    check('고치는 창에 고른 요일이 보임', a.ev(f"[$('rTx').textContent,{on}]") == ['매주 월·수·금', '월수금'])
    a.ev('closeSheet()')
    # 고치기: 이름·시각은 그날 뒤 모든 요일에
    edit(a, '2026-12-09', "$('fT').value='저녁 수영';setT('fS',1140)")
    r = [days(a, title='수영'), days(a, title='저녁 수영', start=1140)]
    check('이름·시각을 고치면 그날부터 모든 요일이 바뀌고 지난 날은 그대로', r == [every({0, 2, 4}, '2026-12-02', '2026-12-08'), every({0, 2, 4}, '2026-12-09')], str([len(x) for x in r]))
    # 하루 지우기·옮기기
    a.ev("openSheet(items.find(i=>i.date==='2026-12-14'));$('del').click();$('del').click()")
    edit(a, '2026-12-18', "$('fD').value='2026-12-19'")
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    want = sorted(set(every({0, 2, 4}, '2026-12-02')) - {'2026-12-14', '2026-12-18'} | {'2026-12-19'})
    check('하루만 지우거나 옮기면 그날만 바뀌고 다시 안 생김', days(a) == want, str(sorted(set(days(a)) ^ set(want))))
    # 요일 빼기·더하기
    ids = lambda: {i['id'] for i in a.saved()['items'] if i.get('sid') and i['date'] > '2026-12-21' and date.fromisoformat(i['date']).weekday() in (0, 4)}
    was = ids()
    edit(a, '2026-12-21', tap(3, 4))  # 수를 빼고 목을 더함
    want = [d for d in want if d <= '2026-12-21'] + every({0, 3, 4}, '2026-12-22')
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('요일을 빼고 더하면 그날 뒤로만 바뀌고, 그대로 둔 요일은 안 건드림', days(a) == want and ids() == was, str(sorted(set(days(a)) ^ set(want))))
    a.ev("openSheet(items.find(i=>i.date==='2026-12-09'))")
    check('지난 날을 열어도 지금 쓰는 요일이 보임', a.ev(on) == '월목금', a.ev(on))
    a.ev('closeSheet()')
    # 매일로, 다시 요일로
    edit(a, '2026-12-28', "setRep('d')")
    w2 = [d for d in want if d <= '2026-12-28'] + every(range(7), '2026-12-29')
    r = days(a) == w2
    edit(a, '2027-01-05', tap(0, 1, 3, 4, 5))  # 매일에서 화·토만 남기고 끔
    want = [d for d in w2 if d <= '2027-01-05'] + every({1, 5}, '2027-01-06')
    check('요일 → 매일 → 다른 요일로 바꿔도 빈 날 없이 하나씩만', r and days(a) == want and not a.errs, f'{r} {sorted(set(days(a)) ^ set(want))}')
    a.close()
    # 끝나는 날과 끝내기
    a = App(b, url)
    new(a, '2026-11-30', (4,), until='2026-12-17')
    r = [days(a), {x.get('until') for x in a.saved()['series']}]
    check('반복 기간은 모든 요일에', r == [every({0, 3}, '2026-11-30', '2026-12-17'), {'2026-12-17'}], str(r))
    edit(a, '2026-12-03', "setRepEnd('')")
    r = [days(a) == every({0, 3}, '2026-11-30'), {x.get('until') for x in a.saved()['series']}]
    edit(a, '2026-12-07', "setRepEnd('d');$('fRepTo').value='2026-12-10'")
    check('기간을 늘리고 줄이는 것도 모든 요일에', r == [True, {None}] and days(a) == every({0, 3}, '2026-11-30', '2026-12-10'), str(r))
    a.ev("openSheet(items.find(i=>i.date==='2026-12-07'));$('endRep').click();$('endRep').click()")
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('이날부터 반복 끝내기는 모든 요일을 끝냄', days(a) == ['2026-11-30', '2026-12-03'], str(days(a)))
    a.close()
    a = App(b, url)
    new(a, '2026-11-30', (3,))
    edit(a, '2026-12-02', "setRep('')")
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('반복을 안 함으로 바꾸면 모든 요일이 그날까지만', days(a) == ['2026-11-30', '2026-12-02'], str(days(a)))
    # 규칙을 바꾼 날보다 앞날에서 끝냈다가 다시 이어 가도, 앞날에서 요일을 또 바꿔도 겹치거나 비지 않음
    new(a, '2026-12-01', (4,), title='책')  # 화·목
    edit(a, '2026-12-22', tap(4, 6), title='책')  # 화·토
    a.ev("openSheet(items.find(i=>i.title==='책'&&i.date==='2026-12-15'));$('endRep').click();$('endRep').click()")
    r = [days(a, title='책') == every({1, 3}, '2026-12-01', '2026-12-14')]
    edit(a, '2026-12-08', "setRepEnd('')", title='책')
    r += [days(a, title='책') == sorted(every({1, 3}, '2026-12-01', '2026-12-14') + every({1}, '2026-12-15') + every({5}, '2026-12-22'))]
    edit(a, '2026-12-10', tap(3), title='책')
    r += [days(a, title='책') == sorted(every({1, 3}, '2026-12-01', '2026-12-10') + every({1, 2, 5}, '2026-12-11'))]
    check('규칙을 바꾼 날보다 앞날에서 끝내거나 또 바꿔도 겹치거나 비지 않음', all(r), f"{r} {days(a, title='책')[:9]}")
    # 고른 날짜의 요일이 없을 때
    new(a, '2026-12-05', (1, 3, 6), title='산책')  # 토요일을 끄고 월·수만
    r = days(a, title='산책')
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    check('고른 날짜의 요일을 끄면 그날 것은 적은 대로 남고, 고른 요일로 되풀이', r == ['2026-12-05'] + every({0, 2}, '2026-12-06') and days(a, title='산책') == r and [x['from'] for x in a.saved()['series'] if x['title'] == '산책'] == ['2026-12-07', '2026-12-09'], str(r[:4]))
    edit(a, '2026-12-05', "$('fT').value='긴 산책'", title='산책')
    check('그날 것을 고쳐도 뒤 요일이 같이 바뀜', days(a, title='긴 산책') == r and not a.errs, f"{len(days(a, title='긴 산책'))} {a.errs}")
    a.close()

    # 전에 적은 반복
    olds = [{'sid': f'o{r}', 'type': 'td', 'title': r, 'start': 600 + n, 'end': 600 + n, 'cat': 'c1', 'star': False, 'r': r, 'from': '2026-11-10', 'skip': ['2026-12-01']} for n, r in enumerate(['d', 'wd', 'we', 'w'])]
    a = App(b, url, {'items': [], 'series': olds})
    skip = lambda L: [d for d in L if d != '2026-12-01']
    r = [days(a, title=t) == skip(every(w, '2026-11-10')) for t, w in [('d', range(7)), ('wd', range(5)), ('we', (5, 6)), ('w', (1,))]]
    check('전에 적은 매일·평일·주말·매주는 규칙도 날짜도 그대로', all(r) and a.saved()['series'] == olds, str(r))
    a.ev("openSheet(items.find(i=>i.title==='w'))")
    r = [a.ev("$('rTx').textContent")]
    a.ev("$('form').requestSubmit()")
    a.pg.wait_for_timeout(150)
    check('전에 적은 매주를 열어 그냥 저장하면 아무것도 안 바뀜', r == ['매주 화'] and a.saved()['series'] == olds, str(r))
    edit(a, '2026-12-08', tap(5), title='w')
    check('전에 적은 매주에 요일을 더함', days(a, title='w') == sorted(skip(every({1}, '2026-11-10')) + every({4}, '2026-12-09')), str(len(days(a, title='w'))))
    # 매일 → 요일: 이미 한 날은 남고, 그날에 또 안 생김
    a.ev("items.find(i=>i.title==='d'&&i.date==='2026-12-16').done=true;items.find(i=>i.title==='d'&&i.date==='2026-12-17').done=true;save()")
    edit(a, '2026-12-10', tap(0, 1, 2, 4, 5, 6), title='d')  # 수만 남기고 끔
    a.pg.reload()
    a.pg.wait_for_timeout(300)
    want = skip(every(range(7), '2026-11-10', '2026-12-10')) + sorted(every({2}, '2026-12-11') + ['2026-12-17'])
    check('매일을 요일로 바꾸면 이미 한 날은 하나씩 남고 겹쳐 생기지 않음', days(a, title='d') == want and not a.errs, f"{sorted(set(days(a, title='d')) ^ set(want))} {len(days(a, title='d'))} {len(want)} {a.errs}")
    a.close()

    # 백업 왕복·합치기
    a = App(b, url)
    new(a, '2026-11-30', (3,), typ='ev', title='요가')
    s0 = a.saved()
    bk = {'app': 'daytl', 'v': 1, **s0}
    edit(a, '2026-12-02', tap(3))  # 수요일을 뺌
    cut = days(a)
    s1 = a.saved()

    def bring(a, data, how='#bkMerge'):
        a.open_backup()
        a.load_file(tmpjson(data))
        a.pg.click(how)
        if how == '#bkReplace':
            a.pg.click(how)
        a.pg.wait_for_timeout(150)
        a.pg.reload()
        a.pg.wait_for_timeout(300)
    bring(a, bk)
    check('여기서 뺀 요일은 옛 백업을 합쳐도 안 돌아옴', days(a) == cut and cut == ['2026-11-30', '2026-12-02'] + every({0}, '2026-12-03') and a.saved()['series'] == s1['series'], str(sorted(set(days(a)) ^ set(cut))))
    bring(a, bk, '#bkReplace')
    check('바꾸기는 백업의 요일 그대로', days(a) == every({0, 2}, '2026-11-30') and a.saved()['series'] == s0['series'] and not a.errs)
    a.close()
    a = App(b, url)
    bring(a, bk)
    check('빈 기기에 합쳐도 요일 그대로', days(a) == every({0, 2}, '2026-11-30') and a.saved()['series'] == s0['series'])
    a.close()
    # 백업에만 요일이 더 있음: 지금 기기의 요일을 따름. 체크한 것은 가져옴
    one = {**s0, 'series': s0['series'][:1], 'items': [{**i, 'id': 'm' + i['id']} for i in s0['items'] if i['sid'] == s0['series'][0]['sid']]}
    done = {**bk, 'items': [{**i, 'done': i['date'] == '2026-12-09'} for i in s0['items']]}
    for t, mine, want in [('매주 월', one, every({0}, '2026-11-30') + ['2026-12-09']),
                          ('매일', {**one, 'series': [{**one['series'][0], 'r': 'd'}]}, every(range(7), '2026-11-30'))]:
        a = App(b, url, mine)
        bring(a, done)
        check(f'지금 기기는 {t}, 백업에는 월·수: 지금 기기를 따르고 겹치지 않음', days(a) == sorted(want) and len(a.saved()['series']) == 1 and not a.errs, f'{sorted(set(days(a)) ^ set(want))} {len(days(a))} {len(want)}')
        a.close()

    # 여러 탭
    x = App(b, url)
    y = App(b, url, ctx=x.ctx)
    new(x, '2026-11-30', (3, 5))
    y.pg.wait_for_timeout(500)
    edit(y, '2026-12-04', "$('fT').value='탭 수영'", tap(5))
    x.pg.wait_for_timeout(700)
    want = every({0, 2}, '2026-11-30') + ['2026-12-04']
    x.ev('save()')
    r = [days(x) == sorted(want), x.ev('items.filter(i=>i.sid).length') == len(want), len(days(y, title='탭 수영')) == len(every({0, 2}, '2026-12-05')) + 1]
    check('한 탭에서 요일을 바꾸면 다른 탭도 같아지고, 저장해도 안 돌아옴', all(r) and not x.errs and not y.errs, f'{r} {x.errs} {y.errs}')
    x.ctx.close()

    # 한달·주간에서 끌어 옮기기가 쓰는 길: 그날만 옮겨지고 요일은 그대로
    a = App(b, url)
    new(a, '2026-11-30', (4,), typ='ev', title='요가')
    s0 = a.saved()['series']
    a.ev("mMoveIt(items.find(i=>i.date==='2026-12-10'),'2026-12-12');save()")
    s1 = a.saved()['series']
    check('끌어 옮기면 그날만 옮겨지고 고른 요일은 그대로', days(a) == sorted(set(every({0, 3}, '2026-11-30')) - {'2026-12-10'} | {'2026-12-12'}) and [{**x, 'skip': []} for x in s1] == s0 and sum((x['skip'] for x in s1), []) == ['2026-12-10'], str(s1))
    a.views()
    bad = a.receipts()
    check('네 화면과 모든 영수증 오류 없음', not bad and not a.errs, f'{bad} {a.errs}')
    a.close()


# 시계 목록 재기: 이름 칸과 할 일 칸의 세로줄, 줄 간격, 첫 줄 가운데, 이름 앞 세로선, 누르는 자리
LOG_BAD = """()=>{const R=e=>e.getBoundingClientRect(),B=[],near=(a,b)=>Math.abs(a-b)<.1,N=innerWidth<351?72:100,all=[...document.querySelectorAll('.log .ln,.log .cc .t')];
  const X=k=>[...new Set([...document.querySelectorAll(k)].map(e=>Math.round(R(e).left*10)/10))].join(),x=[X('.log .ln'),X('.log .ck'),X('.log .cc .t')];
  [108,128+N,150+N].forEach((v,i)=>x[i]&&x[i]!==String(v)&&B.push('세로줄 '+x));
  document.querySelectorAll('.log li').forEach((l,i)=>{const n=l.querySelector('.ln'),C=[...l.querySelectorAll('.cc')],nm=l.textContent.slice(0,16),T=R(l).top,s=getComputedStyle(l,'::before');
    if((s.content!=='none')!==(i>0)||i&&(s.left!=='92px'||s.height!=='1px'))B.push('연한 선 '+nm);
    if(n){const b=getComputedStyle(n,'::before');if(b.left!=='-9px'||b.width!=='2px'||!near(parseFloat(b.height),R(n).height-4)||b.backgroundColor!=='rgb(0, 0, 0)')B.push('세로선 '+nm);
      if(C.length?!near(R(n).width,N):R(n).right>R(l).right+.1)B.push('이름 칸 '+nm);if(!near(R(n).top+8-T,12))B.push('이름 첫 줄 '+nm)}
    let y=T+1;C.forEach(c=>{const t=R(c.querySelector('.t')),k=R(c.querySelector('.ck'));if(!near(t.top+8,y+11)||!near(k.top+7,y+11))B.push('첫 줄 '+c.textContent);y+=t.height+8;if(t.right>R(l).right+.1)B.push('칸 넘침 '+c.textContent)});
    if(!near(R(l).height,Math.max(n?R(n).height+8:0,C.length?y-T-1:0)))B.push('줄 간격 '+nm+' '+R(l).height)});
  all.forEach(e=>{const id=e.dataset.id,r=R(e),k=e.matches('.t')&&e.parentElement.querySelector('.ck');if(!near(r.height%16,0))B.push('줄 높이 '+e.textContent);
    for(let v=r.top-3;v<r.bottom+2.9;v+=.8)for(const [x,w] of [[r.left+4,'id'],...(k&&v<r.top+19?[[R(k).left-9,'ck'],[R(k).left+7,'ck']]:[])]){const q=document.elementFromPoint(x,v)?.closest('[data-ck],[data-id]');if(!q||q.dataset[w]!==id)B.push('누름 '+e.textContent.slice(0,8)+' '+w+' '+(v-r.top).toFixed(1))}});
  return B}"""


def t_clock_list(b, url):
    print('[시계 목록: 이름 옆 할 일 칸]')
    D = {'ko': [('방 정리', ['책상 닦기', '안 읽는 책 골라서 중고 서점에 가져가기', '바닥 쓸기']), ('시립미술관 사진 전시 보기와 카페 들르기', ['표 확인']), ('띄어쓰기없이길게이어적은일정이름하나', ['띄어쓰기없이길게이어서적은할일하나', '짧게']), ('할 일이 없는 일정인데 이름이 아주 길어서 오른쪽 끝까지 가고도 한 줄이 넘는 것', [])],
         'en': [('Clean up', ['Wipe the desk', 'Take the books I no longer read to the secondhand shop', 'Sweep']), ('City museum photo exhibition and a coffee', ['Tickets']), ('Supercalifragilisticexpialidocious', ['averyveryverylongwordwithoutspaces', 'Short']), ('An event without any tasks whose name is long enough to reach the right edge and wrap', [])],
         'ja': [('かたづけ', ['机をふく', 'もう読まない本をえらんで古本屋に持っていく', '床をはく']), ('市立美術館の写真展とカフェに寄り道', ['チケット確認']), ('とてもとても長い名前をくぎりなしで書いた予定', ['くぎりなしで長く続けて書いたやること', '短い']), ('やることのない予定だけれど名前がとても長くて右の端まで行ってもまだ続くもの', [])]}
    for lang, rows in D.items():
        day = []
        for i, (t, subs) in enumerate(rows):
            day.append(item(f'e{i}', typ='ev', start=480 + i * 120, end=570 + i * 120, title=t, star=i == 1))
            day += [item(f'e{i}s{j}', start=480 + i * 120, title=x, parent=f'cie{i}', done=j == 0, star=j == 1) for j, x in enumerate(subs)]
        day.append(item('z', start=700, title=rows[0][1][1]))
        a = App(b, url, {'items': day, 'view': 'clock'}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.ev("setView('clock')")
        bad, two = [], 0
        for w in (320, 350, 360, 375, 393, 430):
            a.pg.set_viewport_size({'width': w, 'height': 1600})
            a.pg.wait_for_timeout(80)
            bad += [(w, x) for x in a.ev(LOG_BAD)] + ([(w, '옆으로 넘침')] if a.ev('document.documentElement.scrollWidth>innerWidth') else [])
            two += a.ev("[...document.querySelectorAll('.log .ln,.log .cc .t')].filter(e=>e.offsetHeight>20).length")
        check(f'{lang}: 폭 여섯 가지에서 이름·네모·할 일이 세로줄마다 한 줄, 줄 간격 24(두 줄은 16), 세로선은 이름 높이만큼, 제자리만 눌림(두 줄 이상 {two}개)', not bad and two >= 16 and not a.errs, f'{len(bad)}: {bad[:5]} {a.errs}')
        a.close()


def t_clock(b, url):
    print('[시계 화면과 영수증 시계]')
    ev = lambda i, s, e, t, **k: item(i, typ='ev', start=s, end=e, title=t, **k)
    T, day = TODAY, [
        ev('a', 390, 450, '아침 운동'), ev('b', 450, 480, '도시락'), item('b1', start=450, title='달걀 삶기', parent='cib'), item('b2', start=450, title='과일 씻기와 물병 채우고 가방에 넣어 현관 앞에 미리 내놓기', parent='cib'),
        item('c', start=510, title='화분 물 주기'), ev('d', 540, 660, '회의'), ev('e', 600, 690, '자료 정리'), ev('f', 735, 745, '전화'),
        ev('g', 840, 900, '친구 생일 선물 사러 가기'), item('h', start=930, title='우유 사기'), ev('i', 900, 1080, '산책', star=True), ev('j', 1290, 1320, '일기'), ev('k', 1320, 1440, '늦은 정리')]
    a = App(b, url, {'items': day, 'view': 'clock'})  # 지금은 12:00
    a.ev("setView('clock')")
    q = lambda: a.ev("""()=>{const S=document.querySelector('.clk'),k=S.getBoundingClientRect().width/364,n=e=>+e.getAttribute('font-size')*k,A=[...S.querySelectorAll('text')];
      return {w:S.getBoundingClientRect().width,over:document.documentElement.scrollWidth-innerWidth,num:A.filter(e=>!e.classList.contains('el')&&/^\\d+$/.test(e.textContent)).map(e=>+e.textContent),
       el:[...S.querySelectorAll('.el')].map(e=>({t:e.textContent,c:e.getAttribute('fill'),f:+n(e).toFixed(2),id:e.dataset.id||'잠'})),
       ln:[...S.querySelectorAll('line')].map(e=>[e.getAttribute('stroke'),e.getAttribute('stroke-width'),e.getAttribute('stroke-dasharray')].join()),
       cell:S.querySelectorAll('.arc').length,fill:[...new Set([...S.querySelectorAll('.arc')].map(e=>getComputedStyle(e).fill+getComputedStyle(e).stroke))]}}""")
    r = q()
    nm = {e['id']: e for e in r['el']}
    check('바깥에는 0~23 숫자만 있고 눈금·점선이 없음', r['num'] == list(range(24)) and all(l.endswith(',') for l in r['ln']), str(r['num']))
    # 경계: 390 450 480 540 690 735 745 840 900 1080 1290 1320 0(자정)
    check('일정 선은 자리마다 하나, 모두 같은 회색. 검은 선은 지금 하나', sorted(set(r['ln'])) == ['#000,1.25,', '#b4b4b4,0.75,'] and r['ln'].count('#000,1.25,') == 1 and len(r['ln']) == 14, str(r['ln']))
    check('칸은 칠하지 않음', r['fill'] == ['rgba(0, 0, 0, 0)none'], str(r['fill']))
    check('지난 일정은 이름만 흐리고, 남은 일정은 검정', nm['cia']['c'] == '#767676' and nm['cid']['c'] == '#767676' and nm['cig']['c'] == '#000' and nm['cik']['c'] == '#000', str(nm))
    check('이름 크기는 8.3~8.8px로 거의 같음', all(8.29 <= e['f'] <= 8.81 for e in r['el']), str([e['f'] for e in r['el']]))
    check('겹친 일정은 가장 긴 것 하나에 "외 1", 중요는 별', nm['cid']['t'].replace('\u00a0', ' ') == '회의 외 1' and 'cie' not in nm and nm['cii']['t'].startswith('산책 ') and len(nm['cii']['t']) == 4, str(nm))
    check('긴 이름은 낱말에서 끊고 "…"이 없음', nm['cig']['t'] in ('친구 생일 선물', '친구 생일 선물 사러') and not any('…' in e['t'] for e in r['el']), nm['cig']['t'])
    check('10분짜리 칸은 이름을 비움', 'cif' not in nm)
    inside = """()=>{const S=document.querySelector('.clk'),bad=[];S.querySelectorAll('.el').forEach(e=>{const g=e.dataset.id&&items.find(i=>i.id===e.dataset.id),B=e.getBBox(),M=e.transform.baseVal.consolidate().matrix,f=+e.getAttribute('font-size'),cy=+e.getAttribute('y')-f*.37;
      if(!g)return;let s=g.start,z=Math.max(...items.filter(i=>i.type==='ev'&&i.date===g.date&&i.start<g.end&&i.end>g.start).map(i=>i.end));
      for(const x of [B.x,B.x+B.width])for(const y of [cy-f*.4,cy+f*.4]){const X=M.a*x+M.c*y+M.e-C,Y=M.b*x+M.d*y+M.f-C,q=Math.hypot(X,Y);let m=((Math.atan2(Y,X)+Math.PI/2)/(2*Math.PI))*1440;if(m<0)m+=1440;if(q>RO-3||q<30/PX+2||m<s||m>z)bad.push(e.textContent+' '+Math.round(q)+' '+Math.round(m))}});return bad}"""
    bad = []
    for w in (320, 375, 393, 430):
        a.pg.set_viewport_size({'width': w, 'height': 1200})
        a.pg.wait_for_timeout(80)
        z = q()
        if abs(z['w'] - 262.08) > .1 or z['over'] > 0:
            bad.append((w, z['w'], z['over']))
        bad += [(w, x) for x in a.ev(inside)]
        L = a.ev(LOG_BAD)
        bad += [(w, x) for x in L]
    check('폭 320~430: 시계 크기가 같고 옆으로 안 넘침, 이름은 제 칸 안, 목록 줄맞춤, 옆 줄이 안 눌림', not bad, str(bad[:6]))
    a.pg.set_viewport_size({'width': 390, 'height': 844})
    for m, t in ((615, '회의'), (740, '전화'), (420, '아침 운동')):
        x, y = a.ev(f"(()=>{{const r=document.querySelector('.clk').getBoundingClientRect(),k=r.width/364,[x,y]=pt(130,{m});return [r.left+(+x+2)*k,r.top+(+y+2)*k]}})()")
        a.pg.mouse.click(x, y)
        a.pg.wait_for_timeout(200)
        got = a.ev("(document.querySelector('dialog[open] input[type=text],dialog[open] input:not([type]),dialog[open] textarea')||{}).value")
        check(f'시계 칸을 누르면 그 일정이 열림: {t}', got == t, str(got))
        a.pg.keyboard.press('Escape')
        a.pg.wait_for_timeout(150)
    # 다른 날, 빈 날, 할 일만 있는 날, 자정을 넘는 수면
    a.ev("sel='2026-11-28';items.forEach(i=>i.date=sel);render()")
    r = q()
    check('지난 날은 모두 흐리고 지금 선이 없음', {e['c'] for e in r['el']} == {'#767676'} and '#000,1.25,' not in r['ln'], str(r['ln'][-1:]))
    a.ev("sel='2026-11-30';items.forEach(i=>i.date=sel);render()")
    r = q()
    check('앞날은 모두 진함', {e['c'] for e in r['el']} == {'#000'} and '#000,1.25,' not in r['ln'])
    a.ev("sel=T;items=[];render()")
    r = q()
    check('빈 날: 선은 지금 하나, 이름은 zzZ뿐, 목록 자리에 안내', r['ln'] == ['#000,1.25,'] and [e['t'] for e in r['el']] == ['zzZ'] and a.ev("!!document.querySelector('#vClock .empty')"), str(r['el']))
    a.ev("items=[{id:'q',type:'td',date:T,start:600,end:600,title:'장보기',cat:'c1',done:false,parent:null}];render()")
    check('할 일만 있는 날: 네모 자리가 같고 연한 선이 없음', a.ev("document.querySelector('.log .ck').getBoundingClientRect().left") == 228 and a.ev("getComputedStyle(document.querySelector('.log li'),'::before').content") == 'none')
    a.ev("items=[{id:'s',type:'ev',date:T,start:1380,end:1440,title:'수면',cat:'c1',done:false,parent:null}];render()")
    r = q()
    a.ev("document.querySelector('.clk .el[data-slp]').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
    a.pg.wait_for_timeout(200)
    check('자정을 넘는 수면: 한 칸에 zzZ 하나, 선이 없고, 누르면 창이 열림', [e['t'] for e in r['el']] == ['zzZ'] and r['cell'] == 1 and len(r['ln']) == 1 and a.ev("!!document.querySelector('dialog[open]')"), str(r))
    a.pg.keyboard.press('Escape')
    # 영수증 시계: 눈금(직선)이 없고 숫자는 3시간마다, 짧은 이름은 12로, 글자가 선에 안 닿음
    a.ev("""()=>{sel=T;items=[['밥',420,450],['은행',450,480,1],['도시락',480,510],['약국',510,540],['우체국',540,570,1],['커피',630,675],['빨래하기',720,750],['세탁소',800,830],['독서',1140,1170,1],['공부',1260,1290]].map(([t,s,e,st],i)=>({id:'r'+i,type:'ev',date:T,start:s,end:e,title:t,cat:'c1',done:false,parent:null,star:!!st}))}""")
    js = """(pp)=>{const old=paper;paper=pp;const W=Math.round(240*rollMM()/48/PRINT_SCALE),P=rollPad(),S=(W-P*2)/372,k=rollMM()*24/W,go=h=>{const c=document.createElement('canvas');c.width=c.height=Math.round((W-P*2)*k);const x=c.getContext('2d',{willReadFrequently:true}),F=x.fillText.bind(x),L=x.lineTo.bind(x);x.scale(k,k);x.fillStyle='#fff';x.fillRect(0,0,W,W);let line=0;const T=[];
       x.lineTo=(...a)=>{line++;L(...a)};if(h==='t')x.stroke=()=>{};x.fillText=(t,u,v)=>{T.push([t,Math.round(parseFloat(x.font.match(/([\\d.]+)px/)[1])/S*10)/10]);if(h!=='l')F(t,u,v)};drawClockC(x,0,0,S);return {d:x.getImageData(0,0,c.width,c.height).data,line,T}};
      const t=go('t'),l=go('l');let hit=0;for(let i=0;i<t.d.length;i+=4)if(t.d[i]<150&&l.d[i]<150)hit++;paper=old;return {line:t.line,T:t.T,hit}}"""
    bad = []
    for pp in ('53', '58', '80'):
        r = a.pg.evaluate(js, pp)
        f = dict((x[0].split(' ')[0], x[1]) for x in r['T'])
        if r['line'] or r['hit'] or [x[0] for x in r['T'] if x[0].isdigit()] != [str(h) for h in range(0, 24, 3)] or any(f.get(n) != 12 for n in ('밥', '은행', '도시락', '약국', '세탁소', '독서', '공부')) or f.get('빨래하기', 0) >= 12:
            bad.append((pp, r['line'], r['hit'], f))
    check('영수증 시계(53·58·80mm): 눈금 없음, 3시간마다 숫자, 30분 칸 짧은 이름은 크게, 선에 안 닿음', not bad, str(bad))
    check('페이지 오류 없음', not a.errs, str(a.errs))
    a.close()
    for lang in ('en', 'ja'):
        a = App(b, url, {'items': day, 'view': 'clock'}, before=f"try{{localStorage.setItem('semsem.lang','{lang}')}}catch(e){{}}")
        a.ev("setView('clock')")
        bad = []
        for i in range(7):  # 일주일 요일이 모두 가운데 원 안에
            bad += a.ev(f"""(()=>{{const x=pd(T);x.setDate(x.getDate()+{i});sel=ymd(x);render();const S=document.querySelector('.clk'),r=S.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;return [...S.querySelectorAll('text:not(.el)')].slice(-2).filter(e=>{{const b=e.getBoundingClientRect(),y=Math.abs((b.top+b.bottom)/2-cy)+3;return Math.hypot(b.width/2,y)>29}}).map(e=>e.textContent)}})()""")
        a.ev("sel=T;render()")
        check(f'{lang}: 요일이 가운데 원 안에 들어가고 겹친 일정 글이 바뀜', not bad and a.ev("[...document.querySelectorAll('.clk .el')].some(e=>/^회의 .*1$/.test(e.textContent)&&!e.textContent.includes('외'))") and not a.errs, f'{bad} {a.errs}')
        a.close()


def main():
    i, n = map(int, os.environ.get('PART', '1/1').split('/'))  # PART=2/4: 넷으로 나눈 것 가운데 둘째만
    if i == 1:
        file_checks()
    srv, url = serve()
    k = 0
    chrome = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome, args=ARGS) if chrome else p.chromium.launch(args=ARGS)
        for t in [t_empty, t_many, t_midnight, t_ampm, t_long, t_bad_backup, t_bad_storage, t_save_fail, t_keep, t_roundtrip, t_week_line,
                  t_tabs, t_tabs_race, t_tabs_open, t_restore_fail, t_clear, t_blocked, t_quarter, t_datepick, t_datefields, t_quarter_cross, t_quarter_year, t_quarter_tap, t_quarter_repeat, t_quarter_order, t_quarter_order_new, t_quarter_order_undo, t_quarter_order_tabs, t_quarter_order_merge, t_quarter_days, t_quarter_color, t_focus, t_quarter_data, t_quarter_lang,
                  t_stale_view, t_bk_swap, t_month_limit, t_merge_repeat, t_undo, t_paper, t_fortune, t_a4_days, t_receipt_frame, t_day_indent, t_percent_only, t_month_turn, t_month_stamp, t_receipt_align, t_plan_same, t_week_cols, t_quarter_print, t_month_star, t_bk_limit, t_bk_dates, t_bk_broken, t_bk_subs, t_bk_huge, t_kb_sheet, t_kb_more, t_kb_other, t_kb_live, t_kb_first, t_kb_dump, t_kb_steady, t_month_saved, t_month_out, t_no_zoom, t_month_move, t_month_mid, t_month_ring, t_stamp, t_stamp_receipt, t_week_icon, t_field_ring, t_week_move, t_sleep_sheet, t_new_subs, t_sub_enter, t_dump_drag, t_untimed, t_update, t_repeat_pop, t_weekdays, t_clock, t_clock_list]:
            k += 1
            if k % n != i % n:
                continue
            try:
                t(b, url)
            except Exception as e:
                check(f'{t.__name__} 시험이 끝까지 돌아감', False, str(e).splitlines()[0][:300])
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} 통과')
    if bad:
        print('실패:\n' + '\n'.join(f'  - {n}  {d}' for n, _, d in bad))
        sys.exit(1)


if __name__ == '__main__':
    main()
