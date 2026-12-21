import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
import json
from playwright.sync_api import sync_playwright
evil={"app":"daytl","v":1,"items":[
 {"id":"a1","type":"ev","date":"2026-11-28","start":"600px;}</style><img src=x onerror=window.PWN=1>","end":700,"title":"<img src=x onerror=window.PWN=2>"},
 {"id":"a2\"><img src=x onerror=window.PWN=3>","type":"td","date":"2026-11-28","start":610,"end":610,"title":"ok","parent":"a1"},
 {"id":"a3","type":"td","date":"<b>","start":1,"end":1,"title":"bad"}],
 "cats":[{"id":"c1","name":"<b>x</b>","p":"line\"><img src=x onerror=window.PWN=4>"}],
 "rest":{"2026-11-27":True,"<x>":True},"memos":{"2026-11-23":"<i>m</i>"},"inbox":[{"id":"i","title":"<img src=x onerror=window.PWN=5>"}],
 "series":[{"sid":"s","type":"td","title":"rep","start":100,"end":100,"r":"d","from":"2026-11-28"}]}
open('/tmp/evil.json','w').write(json.dumps(evil))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.click('#mgOpen');pg.click('#bvOpen');pg.set_input_files('#bkFile','/tmp/evil.json');pg.wait_for_timeout(300)
    pg.click('#bkMerge');pg.wait_for_timeout(300);pg.keyboard.press('Escape')
    for v in ['day','clock','week','month']:pg.click(f'[data-v={v}]');pg.wait_for_timeout(200)
    print('PWN',pg.evaluate('window.PWN'),errs)
    print(pg.evaluate("JSON.parse(localStorage.getItem('daytl.v8')).items.length"),pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('daytl.v8')).rest)"))
    pg.reload();pg.wait_for_timeout(300);print('after reload',pg.evaluate('window.PWN'),errs)
    b.close()
