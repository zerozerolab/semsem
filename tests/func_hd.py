import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/hd1.png',clip={'x':0,'y':0,'width':390,'height':150})
    pg.click('text=한달');pg.wait_for_timeout(200);pg.screenshot(path='/tmp/hd2.png',clip={'x':0,'y':0,'width':390,'height':150})
    pg.click('#wkn [data-sh="1"]');pg.wait_for_timeout(200);print(pg.inner_text('#mon'))
    pg.click('#prev');pg.wait_for_timeout(200);print(pg.inner_text('#mon'))
    pg.click('#mgOpen');pg.wait_for_timeout(200);print(pg.evaluate("document.getElementById('bkSheet').open"))
    print(errs);b.close()
