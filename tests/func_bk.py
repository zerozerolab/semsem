import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,accept_downloads=True)
    pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.click('#mgOpen');pg.click('#bvOpen');pg.wait_for_timeout(200);pg.screenshot(path='/tmp/bk1.png')
    pg.evaluate("navigator.canShare=undefined")
    with pg.expect_download() as d: pg.click('#bkOut')
    path=d.value.path();data=json.load(open(path));print(d.value.suggested_filename,len(data['items']))
    data['items'].append({'id':'zz1','type':'td','date':'2026-11-26','start':600,'end':600,'title':'맥북에서 추가','done':False,'cat':'c1'})
    json.dump(data,open('/tmp/in.json','w'),ensure_ascii=False)
    pg.set_input_files('#bkFile','/tmp/in.json');pg.wait_for_timeout(200);pg.screenshot(path='/tmp/bk2.png')
    pg.click('#bkMerge');pg.wait_for_timeout(200)
    print(pg.evaluate("JSON.parse(localStorage.getItem('daytl.v8')).items.length"),pg.inner_text('#bkInfo'),errs)
    b.close()
