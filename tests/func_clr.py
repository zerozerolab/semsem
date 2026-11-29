import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('dialog',lambda d:d.dismiss())
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300);print('items',pg.evaluate("JSON.parse(localStorage.getItem('daytl.v8')).items.length"))
    pg.click('#mgOpen');pg.wait_for_timeout(200);pg.click('.mgRow.clr');pg.wait_for_timeout(100);pg.screenshot(path='/tmp/cl.png',clip={'x':0,'y':560,'width':390,'height':284})
    pg.click('.mgRow.clr');pg.wait_for_timeout(200)
    print('after',pg.evaluate("JSON.parse(localStorage.getItem('daytl.v8')).items.length"),errs);b.close()
