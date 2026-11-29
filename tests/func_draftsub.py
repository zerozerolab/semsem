# 새 일정을 만들 때 세부 할 일을 같이 적고 저장하면, 일정 아래 할 일로 들어가는지
import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.evaluate("openSheet(null,{type:'ev',date:sel,start:600,end:660,cat:cats[0].id})");pg.wait_for_timeout(200)
    vis=pg.evaluate("!$('subW').hidden")
    pg.fill('#fT','세부 테스트');pg.fill('#subI','하나');pg.press('#subI','Enter');pg.fill('#subI','둘');pg.click('#subB')
    pg.click('#subs [data-sx]')  # 첫 번째(하나) 지우기
    pg.fill('#subI','셋');pg.press('#subI','Enter')
    pg.click('#sheet button[type=submit]');pg.wait_for_timeout(200)
    r=pg.evaluate("(()=>{const e=items.find(i=>i.title==='세부 테스트');return [e.type,items.filter(i=>i.parent===e.id).map(i=>i.title+':'+i.start)]})()")
    print(vis,r,errs)
    assert vis and r==['ev',['둘:600','셋:600']] and not errs
    b.close()
