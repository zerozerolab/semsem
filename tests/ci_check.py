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

    def __init__(self, browser, url, stored=None, extra=None):
        self.ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR',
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
        init += "}catch(e){}"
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
    # 2026-12-26: 관리에서 하루 메모·날씨 켜고 끄기
    a.ev("$('bkSheet').showModal()")
    a.pg.click('#dbMemo [data-db="0"]')
    a.pg.wait_for_timeout(100)
    check('관리에서 하루 메모를 끄면 입력 칸이 사라지고 메모는 남음',
          a.ev("!$('dmemo')") and len((a.saved().get('dmemos') or {}).get(TODAY, '')) == 40)
    a.pg.click('#dbMemo [data-db="1"]')
    a.pg.click('#dbWx [data-db="1"]')
    a.pg.wait_for_timeout(100)
    check('메모·날씨를 둘 다 켜도 오류 없음', a.ev("!!$('dmemo')") and not a.errs, '; '.join(a.errs))
    a.ev("$('bkSheet').close()")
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


def main():
    file_checks()
    srv, url = serve()
    chrome = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
        for t in [t_empty, t_many, t_midnight, t_long, t_bad_backup, t_bad_storage, t_save_fail, t_keep, t_roundtrip]:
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
