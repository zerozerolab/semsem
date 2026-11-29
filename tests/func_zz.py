# 수면 띠를 누르면 펼치지 않고 수면 시간 수정 창이 열리는지
import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)+" | "+(e.stack or "")[:300]))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('.slpb').scrollIntoView({block:'center'})");pg.wait_for_timeout(200)
    bb=pg.locator('.slpb').first.bounding_box();pg.screenshot(path='/tmp/zz1.png',clip={'x':0,'y':bb['y']-40,'width':390,'height':120})
    pg.locator('.slpb .zz').first.click();pg.wait_for_timeout(400)
    op=pg.evaluate("$('slpSheet').open");n=pg.locator('.slps').count()
    print('수면 창 열림',op,'펼친 띠',n,errs);assert op and n==0 and not errs;b.close()
