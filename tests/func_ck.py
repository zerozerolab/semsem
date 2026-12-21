import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300)
    pg.click('[data-v=clock]');pg.wait_for_timeout(300)
    n0=pg.locator('#vClock .cc.done').count();pg.locator('#vClock .cc:not(.done) .ck').first.click();pg.wait_for_timeout(200)
    print(n0,pg.locator('#vClock .cc.done').count(),errs)
    pg.evaluate("document.querySelector('.log').scrollIntoView()");pg.screenshot(path='/tmp/ck2.png',full_page=True)
    b.close()
