"""셈셈 배포 전 자동 시험 (깃허브에 올릴 때마다 Actions가 돌림).
사용: python3 tests/ci_check.py [앱폴더]   (기본: 이 저장소)
하나라도 틀리면 끝에 '실패'를 찍고 종료 코드 1 → 깃허브에 빨간 X가 뜸.
앱 화면·동작은 바꾸지 않고, 브라우저로 열어서 확인만 함. 날짜는 2026-11-29 12:00(서울)로 고정."""
import sys, os, json, re, threading, functools, tempfile, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
KEY = 'daytl.v8'
NOW = '2026-11-29T12:00:00+09:00'
TODAY = '2026-11-29'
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
    srcs = re.findall(r'<script src="([^"]+)"', html)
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

    def __init__(self, browser, url, stored=None, extra=None, ctx=None, before=''):
        # ctx를 주면 같은 브라우저의 다른 탭(저장소를 같이 씀). before는 앱보다 먼저 돌릴 코드
        self.ctx = ctx or browser.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR',
                                              timezone_id='Asia/Seoul', accept_downloads=True)
        self.pg = self.ctx.new_page()
        self.errs = []
        self.pg.on('pageerror', lambda e: self.errs.append(str(e)[:200]))
        self.pg.on('dialog', lambda d: d.dismiss())
        self.pg.clock.set_fixed_time(NOW)
        init = "try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko');"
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


def main():
    file_checks()
    srv, url = serve()
    chrome = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
        for t in [t_empty, t_many, t_midnight, t_long, t_bad_backup, t_bad_storage, t_save_fail, t_keep, t_roundtrip,
                  t_tabs, t_tabs_race, t_tabs_open, t_restore_fail, t_clear, t_blocked]:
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
