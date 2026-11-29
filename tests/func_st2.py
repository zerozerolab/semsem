import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("fillSample();save();render();if($('bkSheet').open)$('bkSheet').close()");pg.wait_for_timeout(300)
    pg.click('[data-v=week]');pg.wait_for_timeout(200)
    bb=pg.locator('#vWeek .go').nth(2).bounding_box();pg.mouse.move(bb['x']+10,bb['y']+10);pg.mouse.down();pg.wait_for_timeout(700);pg.mouse.up();pg.wait_for_timeout(200)
    pg.evaluate("scrollTo(0,0)");pg.screenshot(path='/tmp/w_st.png')
    pg.wait_for_timeout(700);pg.click('[data-v=month]');pg.wait_for_timeout(300);pg.screenshot(path='/tmp/m_st.png')
    print(pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('daytl.v8')).rest)"),errs);b.close()
