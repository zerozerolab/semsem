import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:d.accept())
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/e0.png',clip={'x':0,'y':560,'width':390,'height':284})
    c=pg.locator('.dchip').first.bounding_box()
    pg.mouse.move(c['x']+20,c['y']+15);pg.mouse.down()
    for y in range(int(c['y']),420,-15):pg.mouse.move(c['x']+220,y);pg.wait_for_timeout(16)
    pg.wait_for_timeout(100);pg.screenshot(path='/tmp/e1.png')
    pg.mouse.up();pg.wait_for_timeout(200);print(pg.locator('.dchip').count(),errs);b.close()
