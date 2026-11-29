import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
# 편집 창 열기 → 취소로 닫기 / 새 일정 추가 → 저장 → 화면에 보이는지
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    pg.click('#add');pg.wait_for_timeout(200);o1=pg.evaluate("document.getElementById('sheet').open")
    pg.click('#cc');pg.wait_for_timeout(200);o2=pg.evaluate("document.getElementById('sheet').open")
    pg.click('#add');pg.wait_for_timeout(200);pg.fill('#fT','테스트 일정');pg.keyboard.press('Enter');pg.wait_for_timeout(300)
    seen=pg.locator('text=테스트 일정').count()
    print('open',o1,'closed',not o2,'saved',seen>0,errs)
    b.close()
