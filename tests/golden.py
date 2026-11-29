"""semsem 회귀 테스트: 시간·난수를 고정하고 화면과 인쇄 이미지를 찍어 해시로 비교.
사용: python3 tests/golden.py <앱폴더 또는 URL> [--save 기준.json | --check 기준.json]
코드 정리처럼 '겉모습이 바뀌면 안 되는' 작업 전후에 돌려서 똑같은지 확인한다."""
import sys, json, hashlib, base64, os
from playwright.sync_api import sync_playwright
src=sys.argv[1]; mode=sys.argv[2] if len(sys.argv)>2 else '--print'; ref=sys.argv[3] if len(sys.argv)>3 else None
url=src if src.startswith('http') else 'file://'+os.path.abspath(src)+'/index.html'
FREEZE="""(()=>{const T0=new Date(2026,10,29,12,0,0).getTime();const R=Date;
 class D extends R{constructor(...a){a.length?super(...a):super(T0)}static now(){return T0}}
 window.Date=D;let s=7;Math.random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646};
 try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}})();"""
H=lambda b:hashlib.sha1(b).hexdigest()[:12]
out={};errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1)
    pg.add_init_script(FREEZE);pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(url);pg.wait_for_timeout(600)
    pg.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}')
    pg.click('#mgOpen');pg.wait_for_timeout(150);out['manage']=H(pg.screenshot())
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300);pg.keyboard.press('Escape');pg.wait_for_timeout(150)
    def shot(k):pg.evaluate("scrollTo(0,0)");pg.wait_for_timeout(120);out[k]=H(pg.screenshot(full_page=True))
    for v in ['day','clock','week','month']:
        pg.click(f'[data-v={v}]');pg.wait_for_timeout(250);shot('view_'+v)
    pg.click('[data-v=day]');pg.wait_for_timeout(200)
    pg.locator('.slpb').first.click();pg.wait_for_timeout(200);shot('day_sleep_open');pg.evaluate("$('slpSheet').close()");pg.wait_for_timeout(200)  # 수면 띠를 누르면 수면 시간 창
    def imgs():return [H(base64.b64decode(s.split(',')[1])) for s in pg.evaluate("[...document.querySelectorAll('#rcw img')].map(i=>i.src)")]
    for v in ['day','clock','week','month']:
        pg.click(f'[data-v={v}]');pg.wait_for_timeout(200);pg.click('section:not([hidden]) .rcb');pg.wait_for_timeout(500)
        forms=['rc','flow','review'] if v in('day','clock') else ['rc']
        for f in forms:
            if v in('day','clock'):pg.click(f'#rfm [data-f="{f}"]')
            for z in ['a4','58','80']:
                pg.click(f'#rsz [data-z="{z}"]')
                for n in (['1','3'] if v in('day','clock') else ['1']):
                    if v in('day','clock'):pg.click(f'#rdn [data-n="{n}"]')
                    for d in (['a5','b6','a6'] if z=='a4' else ['a5']):
                        if z=='a4':pg.click(f'#rdi [data-d="{d}"]')
                        pg.wait_for_timeout(120)
                        out[f'rc_{v}_{f}_{z}_{n}_{d}']=imgs()+[pg.inner_text('#rzHint'),pg.inner_text('#rzOri')]
        out['sheet_'+v]=H(pg.screenshot());pg.keyboard.press('Escape');pg.wait_for_timeout(150)
    # 편집 창, 할 일 체크, 길게 눌러 도장
    pg.click('[data-v=day]');pg.wait_for_timeout(200)
    pg.locator('#vDay [data-id]').first.click();pg.wait_for_timeout(250);out['edit']=H(pg.screenshot());pg.keyboard.press('Escape');pg.wait_for_timeout(150)
    pg.locator('#vDay [data-ck]').first.click();pg.mouse.move(0,0);pg.wait_for_timeout(900);shot('after_check')
    out['storage']=H(pg.evaluate("JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))").encode())
    b.close()
out['_errors']=errs
if mode=='--save':json.dump(out,open(ref,'w'),ensure_ascii=False,indent=0);print('saved',len(out),'checks; errors',errs)
elif mode=='--check':
    base=json.load(open(ref));diff=[k for k in base if base.get(k)!=out.get(k)]+[k for k in out if k not in base]
    print('DIFF' if diff else 'SAME',len(base),'checks');[print(' -',k,base.get(k),'→',out.get(k)) for k in diff[:30]]
else:print(json.dumps(out,ensure_ascii=False)[:2000])
