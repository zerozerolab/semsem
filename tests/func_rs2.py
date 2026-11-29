import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
import base64
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300)
    pg.click('#week button >> nth=6');pg.wait_for_timeout(300);pg.screenshot(path='/tmp/dstamp.png',clip={'x':0,'y':0,'width':390,'height':300})
    pg.click('section:not([hidden]) .rcb');pg.wait_for_timeout(400);pg.click('#rsz [data-z="58"]');pg.wait_for_timeout(500)
    src=pg.evaluate("document.querySelector('#rcw img').src");open('/tmp/r29.png','wb').write(base64.b64decode(src.split(',')[1]))
    print(errs);b.close()
