# 위 수면 띠 = 어젯밤 취침·오늘 기상, 아래 취침 줄 = 오늘 밤 취침을 고치는지
import os
URL=os.environ.get('SEMSEM_URL','http://localhost:8765/index.html')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':390,'height':844})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('semsem.intro','1');localStorage.setItem('semsem.lang','ko');localStorage.removeItem('daytl.slp')}catch(e){}");pg.goto(URL);pg.wait_for_timeout(300)
    # 위 띠: 이날만, 어젯밤 23:00 · 오늘 08:00
    pg.evaluate("openSlpSheet('top')");wk=pg.evaluate("!$('slpWakeR').hidden");lb=pg.evaluate("$('slpBedL').textContent")
    pg.click('#slpScope [data-sc=day]');pg.fill('#slpBed2','23:00');pg.fill('#slpWake2','08:00');pg.click('#slpSave');pg.wait_for_timeout(200)
    r1=pg.evaluate("[slp.days[addD(sel,-1)],slp.days[sel],document.querySelector('.slpb .slt').textContent]")
    # 아래 줄: 이날만, 오늘 밤 01:00 → 다음날 위 띠 시작은? (오늘 밤 22:30)
    pg.evaluate("openSlpSheet('bot')");wk2=pg.evaluate("$('slpWake2').offsetParent===null");lb2=pg.evaluate("$('slpBedL').textContent")
    pg.click('#slpScope [data-sc=day]');pg.fill('#slpBed2','22:30');pg.click('#slpSave');pg.wait_for_timeout(200)
    r2=pg.evaluate("[slp.days[sel],document.querySelector('.slpb.end .slt').textContent]")
    pg.evaluate("sel=addD(sel,1);render()");pg.wait_for_timeout(200);r3=pg.evaluate("document.querySelector('.slpb .slt').textContent")
    # 매일로 바꾸면 기본값이 바뀌고 그날 덮어쓴 값은 지워짐
    pg.evaluate("sel=addD(sel,-1);render();openSlpSheet('bot')");pg.click('#slpScope [data-sc=all]');pg.fill('#slpBed2','23:15');pg.click('#slpSave');pg.wait_for_timeout(200)
    r4=pg.evaluate("[slp.bed,slp.days[sel]||null]")
    print(wk,lb,r1,'|',wk2,lb2,r2,'|',r3,'|',r4,errs)
    assert wk and lb=='취침' and r1[0]=={'bed':1380} and r1[1]=={'wake':480} and r1[2].startswith('수면 · 23:00–08:00')
    assert wk2 and lb2=='취침' and r2[0]=={'wake':480,'bed':1350} and r2[1]=='취침 · 22:30'
    assert r3.startswith('수면 · 22:30–') and r4==[1395,{'wake':480}] and not errs
    b.close()
