/* =========================================================
   semsem — 동작(JS)
   저장: 이 기기 브라우저(localStorage)에만. 서버·외부 연결 없음.
     daytl.v8   일정·할 일·덤프·메모·반복 규칙
     daytl.slp  수면 설정        daytl.rcz2  영수증 용지 크기

   목차 (찾을 때 아래 제목으로 검색)
     · 데이터/저장/반복          genSeries, fillSample, seed
     · 하루 시간표 그리기        renderTL  (줄 배치, 수면 띠, 세로선)
     · 시계                      renderClock
     · 주간                      renderWeekView
     · 덤프                      renderDump
     · 한달 + 많이 한 것 트래커  renderMonth
     · 입력 창(시트)             openSheet, 저장/삭제/반복
     · 끌어서 옮기기             dragStart, dragMove, dragEnd
     · 영수증                    rcLines, drawReceipt, a4Pages
     · 백업 · 관리 창 · 수면 설정
   ========================================================= */
{
let H=60;const KEY='daytl.v8',WD=['일','월','화','수','목','금','토'];
const PATS=['line','dash','hatch','fill','double','dots','cross'];
let cats=[{id:'c1',name:'기본',p:'line'}];
const $=id=>document.getElementById(id);
const nm=i=>i.title+(i.star?' ★':'');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
/* 반복: 규칙(series)으로 앞으로 90일치를 실제 항목으로 만들어 둠. 이미 있거나 지운 날은 건너뜀 */
const repOk=(r,date,from)=>{const w=pd(date).getDay();return r==='d'||(r==='wd'&&w>0&&w<6)||(r==='we'&&(w===0||w===6))||(r==='w'&&w===pd(from).getDay())};
function genSeries(){if(!series.length)return false;const T0=ymd(new Date()),end=addD(T0,90),have=new Set(items.filter(i=>i.sid).map(i=>i.sid+'|'+i.date));let ch=false;
 series.forEach(sr=>{let d=sr.from,n=0;while(d<=end&&n<500){n++;if((!sr.until||d<=sr.until)&&repOk(sr.r,d,sr.from)&&!have.has(sr.sid+'|'+d)&&!(sr.skip||[]).includes(d)){items.push({id:Math.random().toString(36).slice(2,10)+Date.now().toString(36),sid:sr.sid,type:sr.type,title:sr.title,date:d,start:sr.start,end:sr.end,cat:sr.cat,star:sr.star,done:false,parent:null});have.add(sr.sid+'|'+d);ch=true}d=addD(d,1)}});return ch}
const p2=n=>String(n).padStart(2,'0');
const hm=m=>`${p2(Math.floor(m/60)%24)}:${p2(m%60)}`;
const frT=s=>{if(!s)return null;const [h,m]=s.split(':').map(Number);return h*60+m};
const nowMin=()=>{const d=new Date();return d.getHours()*60+d.getMinutes()};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const catOf=c=>cats.find(x=>x.id===c)||cats[0];const okCat=c=>catOf(c).id;const kc=c=>'p-line';
const legend=()=>cats.map(c=>`<span><i class="sw p-${c.p}"></i>${esc(c.name)}</span>`).join('');
let T=ymd(new Date());

let items=[],sample=false,series=[],rest={};
function fillSample(){items=seed();series=[];rest={};{const s0=weekStart(T);const sun=new Date(s0);sun.setDate(s0.getDate()+6);rest[ymd(sun)]=true}inbox=[{id:uid(),title:'프린터 잉크 주문',done:false},{id:uid(),title:'사진 정리',done:false},{id:uid(),title:'겨울 옷 꺼내기',done:true},{id:uid(),title:'구독 해지 확인',done:false}];memos={};const mo=pd(T);mo.setDate(mo.getDate()-(mo.getDay()+6)%7);memos[ymd(mo)]='천천히, 꾸준히'}
function seed(){
 sample=true;const L=[];
 const td0=pd(T),mon=new Date(td0);mon.setDate(td0.getDate()-(td0.getDay()+6)%7);
 const dOff=n=>{const x=new Date(mon);x.setDate(mon.getDate()+n);return ymd(x)};
 const past=k=>k<T;let seq=0;
 const ev=(date,t,st,en,subs)=>{const id=uid();L.push({id,type:'ev',date,start:st,end:en,title:t,cat:'c1',done:false});
  (subs||[]).forEach(([x,d])=>L.push({id:uid(),type:'td',date,start:st,end:st,title:x,cat:'c1',done:d===undefined?(past(date)&&(seq++%4!==3)):!!d,parent:id}))};
 const one=(date,t,st,d)=>L.push({id:uid(),type:'td',date,start:st,end:st,title:t,cat:'c1',done:d,parent:null});
 /* 이번 주 */
 const W=[
  [['오전 정리',600,660,[['메일 확인'],['할 일 정리']]],['외출',840,960,[['은행 업무'],['문구점']]],['운동',1140,1200,[['스트레칭 20분']]]],
  [['장보기',660,720,[['장보기 목록'],['영수증 정리']]],['집안 정리',840,1080,[['세탁소 맡기기'],['화분 물 주기'],['사진 백업']]],['저녁',1110,1170]],
  [['산책',540,600],['운동',780,900,[['스트레칭'],['러닝 30분']]],['친구 약속',1140,1260,[['선물 챙기기']]]],
  [['오전 업무',570,690,[['메일 정리'],['자료 찾기']]],['점심',720,780],['독서',1200,1260,[['책 읽기']]]],
  [['시내 볼일',600,780,[['택배 보내기'],['안경 맞추기'],['꽃 사기']]],['대청소',900,1020,[['빨래'],['분리수거'],['욕실 청소']]]],
  [['브런치',660,750],['영화',900,1050,[['예매 확인']]]],
  [['주간 회고',1200,1260,[['이번 주 돌아보기'],['다음 주 일정 보기']]]]
 ];
 W.forEach((day,i)=>{const k=dOff(i);if(k===T){
   ev(T,'기상·준비',420,450,[['물 한 잔',1],['환기',1]]);
   ev(T,'운동',450,510,[['가벼운 달리기'],['폼롤러']]);
   ev(T,'집안일',540,720,[['빨래 돌리기',1],['설거지'],['화분 물 주기'],['냉장고 정리']]);
   ev(T,'화상 통화',600,630,[['안건 공유']]);
   ev(T,'점심',720,780,[['식당 예약 확인']]);
   ev(T,'외출',780,1020,[['은행 들르기',1],['장보기 목록 확인'],['우체국 택배']]);
   ev(T,'통화 회의',840,960,[['안건 정리'],['메모 공유']]);
   ev(T,'자료 검토',870,930,[['체크리스트']]);
   ev(T,'택배 수령',900,930);
   ev(T,'산책',1050,1080);
   ev(T,'저녁',1080,1140,[['장 본 것 정리']]);
   ev(T,'정리 시간',1140,1260,[['이번 주 돌아보기'],['다음 주 일정 보기'],['책 4장 읽기']]);
   ev(T,'휴식',1260,1320,[['영화 한 편']]);
   ev(T,'취침 준비',1350,1380,[['내일 할 일 보기'],['알람 맞추기']]);
  }else (day||[]).forEach(([t,a,b,sub])=>ev(k,t,a,b,sub))});
 /* 이번 달 반복 할 일 (트래커용) */
 const y=td0.getFullYear(),m=td0.getMonth(),nd=new Date(y,m+1,0).getDate();
 for(let dd=1;dd<=nd;dd++){const k=`${y}-${p2(m+1)}-${p2(dd)}`,ps=k<T,isT=k===T;
  one(k,'스트레칭',480,ps?dd%5!==2:isT);
  one(k,'책 읽기',1320,ps?dd%3!==0:false);
  if(new Date(y,m,dd).getDay()%6)one(k,'물 2L 마시기',1380,ps?dd%4!==1:false);
  if(ps&&!(k>=dOff(0))&&dd%6===0)ev(k,'집안일',780,900,[['정리정돈',1]]);
 }
 L.forEach(i=>{if(i.date===T&&['통화 회의','우체국 택배'].includes(i.title))i.star=true});
 return L;
}
/* 불러온 데이터 정리: 백업 파일이나 저장소에서 읽은 값을 정해진 모양으로만 받음(이상한 값이 화면 코드에 들어가지 않게) */
const DRE=/^\d{4}-\d\d-\d\d$/,S=(v,n=200)=>typeof v==='string'?v.slice(0,n):'',M=v=>{v=+v;return Number.isFinite(v)?Math.max(0,Math.min(1440,Math.round(v))):0};
const cleanItem=i=>{if(!i||typeof i!=='object'||!S(i.id)||!DRE.test(i.date)||(i.type!=='ev'&&i.type!=='td'))return null;
 const o={id:S(i.id,40),type:i.type,date:i.date,start:M(i.start),end:M(i.end),title:S(i.title),cat:S(i.cat,20)||'c1',done:!!i.done,parent:i.parent?S(i.parent,40):null};
 if(o.end<o.start)o.end=o.start;if(i.star)o.star=true;if(i.sid)o.sid=S(i.sid,40);if(Number.isFinite(+i.row)&&i.row!=null)o.row=Math.max(0,Math.min(50,Math.round(+i.row)));return o};
const cleanAll=o=>{o=o&&typeof o==='object'?o:{};const arr=a=>Array.isArray(a)?a:[];
 const R=['d','wd','we','w'];
 return{items:arr(o.items).map(cleanItem).filter(Boolean),
  inbox:arr(o.inbox).filter(x=>x&&S(x.id)).map(x=>({id:S(x.id,40),title:S(x.title),done:!!x.done})),
  memos:Object.fromEntries(Object.entries(o.memos&&typeof o.memos==='object'?o.memos:{}).filter(([k])=>DRE.test(k)).map(([k,v])=>[k,S(v,80)])),
  cats:arr(o.cats).filter(c=>c&&S(c.id)).map(c=>({id:S(c.id,20),name:S(c.name,10)||'분류',p:PATS.includes(c.p)?c.p:'line'})),
  series:arr(o.series).filter(x=>x&&S(x.sid)&&DRE.test(x.from)&&R.includes(x.r)&&(x.type==='ev'||x.type==='td')).map(x=>({sid:S(x.sid,40),type:x.type,title:S(x.title),start:M(x.start),end:M(x.end),cat:S(x.cat,20)||'c1',star:!!x.star,r:x.r,from:x.from,until:DRE.test(x.until)?x.until:undefined,skip:arr(x.skip).filter(d=>DRE.test(d))})),
  rest:Object.fromEntries(Object.keys(o.rest&&typeof o.rest==='object'?o.rest:{}).filter(k=>DRE.test(k)&&o.rest[k]).map(k=>[k,true]))}};
let inbox=[],memos={},view='day',dumpOpen=false,slpOpen=false;
let slp={mode:'fold',bed:1410,wake:420};try{const o=JSON.parse(localStorage.getItem('daytl.slp')||'null');if(o)slp={...slp,...o}}catch(_){}if(slp.mode==='shade')slp.mode='fold';
const slpOf=d=>{const o=(slp.days||{})[d];return{bed:o&&o.bed!=null?o.bed:slp.bed,wake:o&&o.wake!=null?o.wake:slp.wake,own:!!o}};
const saveSlp=()=>{try{localStorage.setItem('daytl.slp',JSON.stringify(slp))}catch(_){}};
try{const raw=localStorage.getItem(KEY);if(raw){const o=JSON.parse(raw),c=cleanAll(o);items=c.items;series=c.series;rest=c.rest;sample=!!o.sample;inbox=c.inbox;memos=c.memos;if(c.cats.length)cats=c.cats;view=['day','clock','week','month'].includes(o.view)?o.view:'day'}}catch(_){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({items,sample,inbox,memos,view,cats,series,rest}))}catch(_){}};
let sel=T;
const weekStart=s=>{const d=pd(s);d.setDate(d.getDate()-(d.getDay()+6)%7);return d};


function renderTop(){}
function renderWeek(){
 const d=pd(sel),st=weekStart(sel);
 $('mon').textContent=`${d.getMonth()+1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`;
 const has=new Set(items.map(i=>i.date));let h='';
 for(let i=0;i<7;i++){const x=new Date(st);x.setDate(st.getDate()+i);const k=ymd(x);
  h+=`<button class="day${k===sel?' on':''}${k===T?' today':''}${has.has(k)?' has':''}" data-d="${k}" aria-label="${x.getMonth()+1}월 ${x.getDate()}일" aria-pressed="${k===sel}"><small>${WD[x.getDay()]}</small><b>${x.getDate()}</b><i></i></button>`}
 $('week').innerHTML=h;
}
/* 네 화면 공통 요약 줄: 왼쪽 '항목 값 · 항목 값', 오른쪽 끝 예시 비우기 */
function sumBar(parts,lead){return `<div class="sbar"><span class="sv">${lead?`<span>${lead}</span>`:''}${parts.map(([k,v])=>`<span>${k} <strong>${v}</strong></span>`).join('')}</span><span class="sact"><button class="rcb">영수증</button></span></div>`}
const STAMP=(cls="")=>`<span class="stamp ${cls}" aria-label="쉬는 날"><i>DAY<br>OFF</i></span>`;
function renderSum(){
 const d=pd(sel),day=items.filter(i=>i.date===sel),td=day.filter(i=>i.type==='td'),ev=day.length-td.length;
 $('dsum').innerHTML=sumBar([['일정',ev],['할 일',`${td.filter(i=>i.done).length}/${td.length}`]])+(rest[sel]?STAMP('sday'):'');
}
function layoutEv(evs){
 evs.sort((a,b)=>a.start-b.start||b.end-a.end);
 let grp=[],gEnd=-1;const out=[];
 const flush=()=>{const cols=[];grp.forEach(e=>{let c=cols.findIndex(en=>en<=e.start);if(c<0){c=cols.length;cols.push(0)}cols[c]=e.end;e._c=c});grp.forEach(e=>e._n=cols.length);out.push(...grp);grp=[]};
 evs.forEach(e=>{if(grp.length&&e.start>=gEnd)flush();grp.push(e);gEnd=Math.max(gEnd,e.end)});
 if(grp.length)flush();return out;
}
const CHK='<svg viewBox="0 0 14 14"><path d="M2.5 7.2 5.6 10 11.5 3.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function fitH(){
 const tl=$('tl'),top=tl.getBoundingClientRect().top+scrollY,dock=document.querySelector('.dock').offsetHeight;
 H=44;
}
let Y=[];
const hs=m=>m%60?hm(m):String(Math.floor(m/60)%24);
const yAt=m=>{m=Math.max(0,Math.min(1440,m));const sl=Math.min(47,Math.floor(m/30));return Y[sl]+(m-sl*30)/30*(Y[sl+1]-Y[sl])};
const mAt=y=>{let sl=0;while(sl<47&&Y[sl+1]<=y)sl++;return sl*30+Math.min(1,Math.max(0,(y-Y[sl])/(Y[sl+1]-Y[sl])))*30};
function renderTL(){
 /* '수면·잠·취침'으로 적은 일정은 수면 띠와 합침 */
 const dayAll=items.filter(i=>i.date===sel),isSl=i=>i.type==='ev'&&/^(수면|잠|취침|숙면)$|^수면\s/.test(i.title.trim());
 const slE=slp.mode==='off'?[]:dayAll.filter(isSl);const sd=slpOf(sel);let B0=sd.bed,W0=sd.wake;
 slE.forEach(e=>{if(e.start>=720)B0=Math.min(B0,e.start);else W0=Math.max(W0,Math.min(e.end,720))});
 const day=slpOpen?dayAll:dayAll.filter(i=>!slE.includes(i));let h='';
 const R=H/2;
 $('tl').style.setProperty('--R',R+'px');
 /* 한 줄 = 30분 칸. 일정 하나 = [일정 이름 | 세부 할 일들] 묶음. 넘치면 그 칸만 늘어남 */
 const evs=layoutEv(day.filter(i=>i.type==='ev')),em=Object.fromEntries(evs.map(e=>[e.id,e]));
 const groups=[];
 evs.forEach(e=>groups.push({a:Math.min(47,Math.floor(e.start/30)),e,list:[]}));
 const gm=Object.fromEntries(groups.map(g=>[g.e.id,g])),loose={};
 day.filter(i=>i.type==='td').forEach(t=>{const hid=t.parent&&gm[t.parent]?t.parent:hostAt(sel,t.start);const p=hid&&gm[hid];if(p)p.list.push(t);else{const a=Math.min(47,Math.floor(t.start/30));(loose[a]=loose[a]||{a,e:null,list:[]}).list.push(t)}});
 groups.push(...Object.values(loose));
 /* 같은 칸 안에서는 실제 시각 순서대로 */
 const gt=g=>g.e?g.e.start:Math.min(...g.list.map(t=>t.start));
 groups.sort((x,y)=>x.a-y.a||gt(x)-gt(y)||(x.e?0:1)-(y.e?0:1));
 /* 일정 안 할 일은 자기 시각에 맞는 줄에 (놓은 자리 그대로) */
 groups.forEach(g=>{g.list.sort((p,q)=>p.start-q.start);let k=0;g.pos=g.list.map(t=>{const want=g.e?(t.row!=null?t.row:Math.max(0,Math.floor((t.start-g.e.start)/30))):0;const v=Math.max(k,want);k=v+1;return v});g.rn=g.list.length?g.pos[g.pos.length-1]+1:0});
 const sh=Array(48).fill(R);const mkY=()=>{Y=[0];for(let i=0;i<48;i++)Y.push(Y[i]+sh[i])};mkY();
 const BH=22,ws=Math.floor(W0/30),bs=Math.ceil(B0/30),firstA=groups.length?Math.min(...groups.map(g=>g.a)):48,lastA=groups.length?Math.max(...groups.map(g=>g.e?Math.ceil(g.e.end/30)-1:g.a)):-1;
 const fm=slp.mode==='fold'&&!slpOpen,f1=fm?Math.min(ws,firstA):0,f2=fm?Math.max(bs,lastA+1):48;
 if(fm){if(f1>0){for(let i=0;i<f1;i++)sh[i]=0;sh[0]=BH}if(f2<48){for(let i=f2+1;i<48;i++)sh[i]=0;sh[f2]=BH}mkY()}
 let last=fm&&f1>0?BH:0;const rows=[];
 groups.forEach((g,gi)=>{
  const nextA=gi+1<groups.length?groups[gi+1].a:48,n=Math.max(g.e?2:1,g.rn);
  let u=g.e?Math.ceil(g.e.end/30):g.a-g.a%2+2;u=Math.min(48,Math.max(g.a+1,Math.min(u,Math.max(nextA,g.a+1))));
  const top=Math.max(Y[g.a],last);if(top+n*R>Y[u]){sh[u-1]+=top+n*R-Y[u];mkY()}
  rows.push({g,top});last=top+n*R;
 });
 /* 수면: 접기 = 빈 새벽·밤 칸을 띠 하나로, 흐리게 = 칸은 두고 색만 */
 for(let i=0;i<=24;i++){const a=i*2;if(fm&&((a>0&&a<f1)||(a>f2&&a<48)))continue;h+=`<div class="hr" style="top:${Y[a]}px"><span>${i<24&&!(fm&&((a===0&&f1>0)||(a===f2&&f2<48)))?p2(i):''}</span></div>`;if(i<24&&!(fm&&(a+1<f1||a+1>=f2)))h+=`<div class="hr half" style="top:${Y[a+1]}px"></div>`}
 const ZZ=`<span class="zz"><i>z</i><i>z</i><i>Z</i></span>`;
 const slTxt=(a,b)=>`수면 · ${hm(a)}–${b>=1440?'24:00':hm(b)}`;
 if(fm){if(f1>0)h+=`<div class="slpb" data-slp style="top:${Y[0]}px;height:${BH-1}px"><span class="slt">${slTxt(0,f1*30)}</span>${ZZ}</div>`;if(f2<48)h+=`<div class="slpb" data-slp style="top:${Y[f2]}px;height:${BH-1}px"><span class="slt">${slTxt(f2*30,1440)}</span>${ZZ}</div>`}
 /* 실제로 잔 구간 = 설정한 수면 시간 중 그날 기록이 없는 부분 */
 const dayMin=day.length?Math.min(...day.map(i=>i.start)):1440,dayMax=day.length?Math.max(...day.map(i=>i.type==='ev'?i.end:i.start+30)):0;
 const sw=Math.min(W0,dayMin),sb=Math.max(B0,dayMax);
 if(slp.mode==='fold'&&slpOpen){
  if(sw>0)h+=`<div class="slps" style="top:0;height:${yAt(sw)}px"><span class="slbl">수면 · 00:00–${hm(sw)}</span>${yAt(sw)>60?ZZ:''}${slpOpen?'<button class="slfold" data-slp>접기</button>':''}</div>`;
  if(sb<1440)h+=`<div class="slps" style="top:${yAt(sb)}px;height:${Y[48]-yAt(sb)}px"><span class="slbl">수면 · ${hm(sb)}–24:00</span>${Y[48]-yAt(sb)>60?ZZ:''}${slpOpen&&sw<=0?'<button class="slfold" data-slp>접기</button>':''}</div>`}
 const TOT=Y[48],lanes=evs.reduce((m,e)=>Math.max(m,e._c+1),1),LW=3,TX=30+LW+8;
 $('tl').style.setProperty('--tx',TX+'px');
 /* 세로 막대 = 일정 시간 범위. 겹치면 막대가 옆 칸으로 */
 /* 선은 일정 이름이 놓인 줄에서 시작 — 칸이 늘어나도 이름과 어긋나지 않게 */
 const rt={};rows.forEach(({g,top})=>{if(g.e)rt[g.e.id]=[top,top+Math.max(2,g.rn)*R]});
 h+=`<i class="spine" style="top:0;height:${Y[48]}px"></i>`;
 evs.forEach(e=>{const [t0,t1]=rt[e.id]||[yAt(e.start),yAt(e.end)],bot=Math.max(yAt(e.end),t1);h+=`<i class="lane" style="left:30px;top:${t0+2}px;height:${Math.max(bot-t0-4,6)}px"></i>`});
 /* 끌어다 놓을 때 '보이는 자리'로 소속 일정을 정하려고 줄 위치 기억 */
 hitRows=rows.map(({g,top},ri)=>{if(!g.e)return null;const nx=ri+1<rows.length?rows[ri+1].top:TOT;return{id:g.e.id,top,bot:Math.max(top+Math.max(2,g.rn)*R,Math.min(nx,yAt(g.e.end)))}}).filter(Boolean);
 rows.forEach(({g,top},ri)=>{
  if(g.e){const nx=ri+1<rows.length?rows[ri+1].top:TOT,two=true,eh=Math.max(2*R,Math.min(nx,Math.max(yAt(g.e.end),top+Math.max(2,g.rn)*R))-top);
   h+=`<button class="et${two?' two':''}" data-id="${esc(g.e.id)}" style="top:${top}px;height:${eh}px"><b>${esc(nm(g.e))}</b><small>${hm(g.e.start)}–${hm(g.e.end)}</small></button>`}
  g.list.forEach((t,i)=>{h+=`<div class="td${t.done?' done':''}${g.e?'':' loose'}" style="top:${top+g.pos[i]*R}px"><button class="ck" data-ck="${esc(t.id)}" aria-label="${t.done?'완료 취소':'완료'}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button>${g.e?'':`<span class="ltm2">${hm(t.start)}</span>`}</div>`});
 });
 if(sel===T)h+=`<div class="nowl" id="nowl" style="top:${yAt(nowMin())}px"><b>${hm(nowMin())}</b></div>`;
 /* 빈 날 안내: 지금 시각 아래, 자기 전이 가까우면 아침 쪽에 (수면 띠와 겹치지 않게) */
 $('tl').innerHTML=h;$('tl').style.height=TOT+'px';
}
/* 시계 */
const C=180,RO=150,RI=70;
const ang=m=>m/1440*2*Math.PI-Math.PI/2;
const pt=(r,m)=>[(C+r*Math.cos(ang(m))).toFixed(2),(C+r*Math.sin(ang(m))).toFixed(2)];
function seg(s,e,ro,ri){const L=e-s>720?1:0,[a,b]=pt(ro,s),[c,d]=pt(ro,e),[f,g]=pt(ri,e),[h,k]=pt(ri,s);
 return `M${a} ${b}A${ro} ${ro} 0 ${L} 1 ${c} ${d}L${f} ${g}A${ri} ${ri} 0 ${L} 0 ${h} ${k}Z`}
function renderClock(){
 const day=items.filter(i=>i.date===sel),evs=layoutEv(day.filter(i=>i.type==='ev')),tds=day.filter(i=>i.type==='td').sort((a,b)=>a.start-b.start),d=pd(sel);
 const ctd=tds.length,cdn=tds.filter(t=>t.done).length;
 let bar=sumBar([['일정',evs.length],['할 일',`${cdn}/${ctd}`]]);
 let s=bar+`<svg class="clk" viewBox="-6 -6 372 372" role="img" aria-label="24시간 원형 일정">`;
 const boxes=[],late=[];
 /* 겹치면 칸을 쪼개지 않고 긴 일정 위에 짧은 일정을 겹쳐 그림 */
 /* 겹치는 일정은 시계에서 한 칸으로 묶음: 가장 긴 일정 이름 + '외 n' */
 const order=[];{const so=evs.slice().sort((p,q)=>p.start-q.start);let g=null;
  so.forEach(e=>{if(g&&e.start<g.end){g.list.push(e);g.end=Math.max(g.end,e.end)}else{g={start:e.start,end:e.end,list:[e]};order.push(g)}});
  order.forEach(g=>{const m=g.list.slice().sort((p,q)=>(q.end-q.start)-(p.end-p.start))[0];g.id=m.id;g.title=m.title+(g.list.length>1?` 외\u00A0${g.list.length-1}`:'')+(g.list.some(i=>i.star)?' ★':'')})}
 s+=`<circle cx="${C}" cy="${C}" r="${RO}" fill="none" stroke="#000" stroke-width="1"/><circle cx="${C}" cy="${C}" r="${RI}" fill="none" stroke="#000" stroke-width="1"/>`;
 for(let h=0;h<24;h++){const m=h*60,big=h%6===0,[x1,y1]=pt(RO,m),[x2,y2]=pt(RO+(big?8:4),m),[tx,ty]=pt(RO+20,m);
  s+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1"/><text x="${tx}" y="${ty}" font-size="${big?13:10.5}" font-weight="${big?800:500}" text-anchor="middle" dominant-baseline="central">${h}</text>`}
 const deg=m=>m/1440*360-90,cut=(t,n)=>t.length>n?t.slice(0,n-1)+'…':t;
 const rtext=(m,r,txt,cls,id)=>{let a=deg(m);const [x,y]=pt(r,m);const flip=a>90&&a<270;const rot=flip?a-180:a;
  return `<text class="${cls}" ${id?`data-id="${esc(id)}"`:''} x="${x}" y="${y}" transform="rotate(${rot.toFixed(1)} ${x} ${y})" text-anchor="${flip?'start':'end'}" dominant-baseline="central">${esc(txt)}</text>`};
 order.forEach((e,oi)=>{const ro=RO,ri=RI;e._n=1;
  s+=`<path class="arc a-line" data-id="${esc(e.id)}" d="${seg(e.start,Math.max(e.end,e.start+5),ro,ri)}"><title>${esc(e.title)}</title></path>`;
  {/* 겹치면 다른 일정과 안 겹치는 구간 가운데에 이름 */
   let sa=e.start,sb=e.end;{const oth=[].sort((p,q)=>p.start-q.start);let cur=e.start,best=[0,0];
    oth.forEach(o=>{if(o.start>cur&&o.start-cur>best[1]-best[0])best=[cur,Math.min(o.start,e.end)];cur=Math.max(cur,o.end)});if(e.end-cur>best[1]-best[0])best=[cur,e.end];if(oth.length){sa=best[0];sb=best[1]}}
   const mm=(sa+sb)/2,rm0=(ro+ri)/2,rm=rm0,[x,y]=pt(rm,mm),th=ang(mm),band=ro-ri,len=rm0*(sb-sa)/1440*2*Math.PI;
   const ca=Math.max(.05,Math.abs(Math.cos(th))),sa2=Math.max(.05,Math.abs(Math.sin(th)));
   const hA=Math.min(band/ca,len/sa2)-6,vA=Math.min(band/sa2,len/ca)-4;
   const wrap=n=>{const ln=[];e.title.split(/ +/).filter(Boolean).forEach(w=>{while(w.length>n){ln.push(w.slice(0,n));w=w.slice(n)}const l=ln.length?ln[ln.length-1]:null;if(l!==null&&(l+' '+w).length<=n)ln[ln.length-1]=l+' '+w;else ln.push(w)});return ln};
   /* 글자 상자의 테두리 점들이 모두 칸(부채꼴) 안에 들어오는 가장 큰 글자 크기·줄바꿈을 고름 */
   const inside=(px,py)=>{const dx=px-C,dy=py-C,r=Math.hypot(dx,dy);if(r<ri+2.5||r>ro-2.5)return false;let m=(Math.atan2(dy,dx)+Math.PI/2)/(2*Math.PI)*1440;if(m<0)m+=1440;const pad=1.5/(r*2*Math.PI)*1440;return m>=e.start+pad&&m<=e.end-pad};
   const ok=(w,hh)=>{const x0=+x-w/2,y0=+y-hh/2;for(let i=0;i<=4;i++)for(let j=0;j<=2;j++){if((j===1)&&(i>0&&i<4))continue;if(!inside(x0+w*i/4,y0+hh*j/2))return false}return true};
   let fit=null;
   outer:for(const fs of [9.5]){const LH=fs*1.2,cw=fs*1.05;for(let n=Math.max(...e.title.split(/ +/).map(w=>w.length),e.title.length);n>=2;n--){const ln=wrap(n),w=Math.max(...ln.map(l=>l.length))*cw,hh=ln.length*LH;if(ok(w,hh)){fit={fs,LH,ln,w,h:hh};break outer}}}
   if(fit){const bx=[+x-fit.w/2,+y-fit.h/2,+x+fit.w/2,+y+fit.h/2];
    if(!boxes.some(b=>bx[0]<b[2]&&bx[2]>b[0]&&bx[1]<b[3]&&bx[3]>b[1])){boxes.push(bx);
     s+=`<text class="el" data-id="${esc(e.id)}" x="${x}" y="${y-(fit.ln.length-1)*fit.LH/2}" font-size="${fit.fs}" text-anchor="middle" dominant-baseline="central">${fit.ln.map((l,i)=>`<tspan x="${x}" dy="${i?fit.LH:0}">${esc(l)}</tspan>`).join('')}</text>`;fit.ok=1}}
   if(!fit||!fit.ok){/* 가로로 안 들어가는 얇은 칸: 칸 방향(반지름)으로 눕혀 가운데 */
    const arcW=len-3;for(const fs of [9.5,8.5,7.5]){const w=e.title.length*fs*1.05;if(w<=band-8&&fs*1.15<=arcW){let a=deg(mm);const rot=(a>90&&a<270)?a-180:a;
     s+=`<text class="el" data-id="${esc(e.id)}" x="${x}" y="${y}" font-size="${fs}" transform="rotate(${rot.toFixed(1)} ${x} ${y})" text-anchor="middle" dominant-baseline="central">${esc(e.title)}</text>`;break}}}}});
 const nums={};
 s+=`<text x="${C}" y="${C-4}" font-size="20" font-weight="800" text-anchor="middle">${d.getMonth()+1}.${d.getDate()}</text><text x="${C}" y="${C+14}" font-size="11" font-weight="600" text-anchor="middle">${WD[d.getDay()]}요일${sel===T?' · 오늘':''}</text>`;
 if(sel===T){const n=nowMin(),[x0,y0]=pt(RI,n),[x,y]=pt(RO+4,n);s+=`<line x1="${x0}" y1="${y0}" x2="${x}" y2="${y}" stroke="#000" stroke-width="1" stroke-dasharray="2 3"/><circle cx="${x}" cy="${y}" r="6" fill="#000" stroke="#fff" stroke-width="2.5"/>`}
 s+=`</svg>`;
 /* 아래 목록: 일정마다 그 할 일을 칩으로 묶음 */
 const chip=t=>`<span class="cc${t.done?' done':''}"><button class="ck" data-ck="${esc(t.id)}" aria-label="${t.done?'완료 취소':'완료'}">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button></span>`;
 const evIds=new Set(evs.map(e=>e.id)),rows=[...evs.map(e=>({e,s:e.start})),...tds.filter(t=>!t.parent||!evIds.has(t.parent)).map(t=>({t,s:t.start}))].sort((a,b)=>a.s-b.s||(a.e?-1:1));
 s+=rows.length?`<ul class="log">${rows.map(r=>{if(r.t)return `<li class="lo"><span class="lt">${hm(r.t.start)}</span><div class="cs">${chip(r.t)}</div></li>`;
  const e=r.e,sub=tds.filter(t=>t.parent===e.id);
  return `<li><span class="lt">${hm(e.start)}–${hm(e.end)}</span><div class="lb2">${nums[e.id]?`<b class="nb3">${nums[e.id]}</b>`:''}<button class="ln" data-id="${esc(e.id)}">${esc(nm(e))}</button>${sub.length?`<div class="cs">${sub.map(chip).join('')}</div>`:''}</div></li>`}).join('')}</ul>`:'<p class="empty">비어 있는 하루</p>';
 $('vClock').innerHTML=s;
}
/* 주간 */
function renderWeekView(){
 const st=weekStart(sel),wk=ymd(st),days=[];
 for(let i=0;i<7;i++){const x=new Date(st);x.setDate(st.getDate()+i);days.push(x)}
 const keys=days.map(ymd),wt=items.filter(i=>i.type==='td'&&keys.includes(i.date));
 const rem=items.filter(i=>i.type==='td'&&i.date===T&&!i.done).length;
 const wev=items.filter(i=>i.type==='ev'&&keys.includes(i.date)).length;
 let h=sumBar([['일정',wev],['할 일',`${wt.filter(i=>i.done).length}/${wt.length}`],...(keys.includes(T)?[['오늘 남음',rem]]:[])])+`<div class="wg">`;
 days.forEach((x,i)=>{const k=keys[i],its=items.filter(t=>t.date===k),tds=its.filter(t=>t.type==='td').sort((a,b)=>a.start-b.start),ev=its.length-tds.length;
  h+=`<div class="wd${k===T?' today':''}">${rest[k]?STAMP('swk'):''}<div class="wh"><button class="go" data-go="${k}"><b>${x.getDate()}</b><small>${WD[x.getDay()]}</small></button><button class="pl" data-addd="${k}" aria-label="${x.getDate()}일 할 일 추가"><svg width="11" height="11" viewBox="0 0 11 11"><path d="M5.5 1v9M1 5.5h9" stroke="currentColor" stroke-width="1.5"/></svg></button></div>
  <ul class="wl">${tds.map(t=>`<li class="${t.done?'done':''}"><button class="ck" data-ck="${esc(t.id)}" aria-label="완료">${CHK}</button><button class="t" data-id="${esc(t.id)}">${esc(nm(t))}</button></li>`).join('')}</ul>
  ${ev?`<button class="evn" data-go="${k}">일정 ${ev}개</button>`:''}</div>`});
 h+=`<div class="wd memo"><label class="lbl" for="memo">이번 주 메모</label><input class="fld" id="memo" maxlength="80" placeholder="이번 주에 남길 말" value="${esc(memos[wk]||'')}"></div></div>`;
 $('vWeek').innerHTML=h;
}
function renderDump(){const d=$('dump'),on=view==='day';d.hidden=!on;document.body.classList.toggle('dd',on);if(!on)return;
 const L=inbox.filter(i=>!i.done);
 d.innerHTML=`<div class="dh">덤프 ${L.length}<small>왼쪽 일정 · 오른쪽 할 일</small><button class="dmore" id="dmore" hidden></button></div>${L.length?`<div class="chips${dumpOpen?' open':''}" id="chips">${L.map(t=>`<span class="dg"><span class="dchip" data-dp="${esc(t.id)}">${esc(t.title)}</span><button class="cx" data-dpx="${esc(t.id)}" aria-label="${esc(t.title)} 삭제">✕</button></span>`).join('')}</div>`:'<div class="em">생각나는 할 일을 일단 적어 두세요</div>'}<form id="dpf"><input class="fld" id="dpi" placeholder="덤프에 적기" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit">적기</button></form>`;
 setTimeout(()=>{const ch=$('chips'),mo=$('dmore');if(ch&&mo){const over=ch.scrollHeight>ch.clientHeight+2;mo.hidden=!(over||dumpOpen);mo.textContent=dumpOpen?'접기':'모두 보기'}});}
function render(){renderDump();
 renderTop();
 $('tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
 $('vDay').hidden=view!=='day';$('vClock').hidden=view!=='clock';$('vWeek').hidden=view!=='week';$('vMonth').hidden=view!=='month';$('week').hidden=view==='week'||view==='month';{const wm=view==='week'||view==='month',w=$('wkn');w.hidden=!wm;if(wm){const d=pd(sel);let L='지난 주',R='다음 주';if(view==='month'){L=`${(d.getMonth()+11)%12+1}월`;R=`${(d.getMonth()+1)%12+1}월`}w.innerHTML=`<button data-sh="-1">${L}</button><button data-sh="1">${R}</button>`}$('prev').setAttribute('aria-label',view==='month'?'이전 달':'이전 주');$('next').setAttribute('aria-label',view==='month'?'다음 달':'다음 주')}
 renderWeek();
 if(view==='day'){renderSum();fitH();renderTL()}else if(view==='clock')renderClock();else if(view==='month')renderMonth();else{renderWeekView();const s=weekStart(sel),e=new Date(s);e.setDate(s.getDate()+6);$('mon').textContent=`${s.getMonth()+1}월 ${s.getDate()}일 – ${e.getMonth()+1}월 ${e.getDate()}일`}
}
/* 한달: 달력 + 트래커 */
function renderMonth(){
 const d=pd(sel),y=d.getFullYear(),m=d.getMonth(),first=new Date(y,m,1),lead=(first.getDay()+6)%7,nd=new Date(y,m+1,0).getDate();
 const pre=`${y}-${p2(m+1)}-`,mi=items.filter(i=>i.date.startsWith(pre));
 const tds=mi.filter(i=>i.type==='td'),done=tds.filter(i=>i.done).length,evn=mi.length-tds.length;
 $('mon').textContent=`${y}년 ${m+1}월`;
 const st=k=>{const t=tds.filter(i=>i.date===k);return{n:t.length,d:t.filter(i=>i.done).length,e:mi.filter(i=>i.date===k&&i.type==='ev').length}};
 let h=sumBar([['일정',evn],['할 일',`${done}/${tds.length}`],['완료율',`${tds.length?Math.round(done/tds.length*100):0}%`]]);
 h+=`<div class="mh">${['월','화','수','목','금','토','일'].map(w=>`<span>${w}</span>`).join('')}</div><div class="mg">`;
 for(let i=0;i<lead;i++)h+='<span class="mc x"></span>';
 for(let dd=1;dd<=nd;dd++){const k=pre+p2(dd),q=st(k),pc=q.n?Math.round(q.d/q.n*100):0;
  const cs=rest[k]?'rest':!q.n?'':q.d===q.n?'all':k>T?'fut':'part';
  h+=`<button class="mc${k===T?' today':''}${k===sel?' on':''}" data-go="${k}" aria-label="${m+1}월 ${dd}일${rest[k]?' 쉬는 날':` 할 일 ${q.d}/${q.n}`}"><span class="md ${cs}">${dd}</span></button>`}
 const tail=(7-(lead+nd)%7)%7;for(let i=0;i<tail;i++)h+='<span class="mc x"></span>';
 h+='</div><div class="mlg"><span><i class="md all"></i>다 함</span><span><i class="md part"></i>남음</span><span><i class="md fut"></i>예정</span><span><i class="md rest"></i>쉬는 날</span></div>';
 /* 이번 달에 가장 많이 한 것 순서 (할 일은 체크한 날, 일정은 지나간 날) */
 const pre2=pre,mon=items.filter(i=>i.date.startsWith(pre2)),nowM=nowMin(),stat={};
 mon.forEach(i=>{const o=stat[i.title]=stat[i.title]||{};const d=o[i.date]=o[i.date]||{n:0,ok:0};d.n++;
  if(i.type==='td'?i.done:(i.date<T||(i.date===T&&i.end<=nowM)))d.ok++});
 const dayState=(name,k)=>{const d=(stat[name]||{})[k];if(!d)return'';if(d.ok===d.n)return'all';return k>T?'fut':'none'};
 const doneDays=name=>Object.values(stat[name]).filter(d=>d.ok===d.n).length;
 const rep=Object.keys(stat).map(n=>[n,doneDays(n),Object.keys(stat[n]).length]).filter(x=>x[1]>=3).sort((x,y)=>y[1]-x[1]||y[2]-x[2]).slice(0,6).map(x=>x[0]);
 h+=`<div class="trk"><div class="tk-h"><span class="lbl">이번 달 많이 한 것</span><span class="tk-l"><i class="q all"></i>함<i class="q none"></i>안 함<i class="q fut"></i>예정</span></div><div class="tkg">`;
 rep.forEach(name=>{let dn=0,past=0,cells='';
  for(let i=0;i<lead;i++)cells+='<i></i>';
  for(let dd=1;dd<=nd;dd++){const k=pre+p2(dd),c=dayState(name,k);
   if(c==='all'){dn++;past++}else if(c==='none')past++;
   cells+=`<button class="q ${c}${k===T?' tday':''}" data-go="${k}" aria-label="${dd}일 ${esc(name)} ${c==='all'?'함':c==='none'?'안 함':c==='fut'?'예정':'없음'}">${dd}</button>`}
  const pc=past?Math.round(dn/past*100):0;
  h+=`<div class="tkc"><div class="tkc-h"><b>${esc(name)}</b><span>${dn}/${past} · ${pc}%</span></div><div class="tkw">${['월','화','수','목','금','토','일'].map(w=>`<span>${w}</span>`).join('')}</div><div class="tkd">${cells}</div></div>`});
 h+='</div>';
 if(!rep.length)h+='<p class="tk-note">이번 달에 두 번 이상 한 일정·할 일이 많이 한 순서로 여기 생겨요</p>';
 h+='</div>';
 $('vMonth').innerHTML=h;
}
$('vMonth').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b){sel=b.dataset.go;setView('day')}});
const setView=v=>{view=v;save();scrollTo({top:0});render();if(v==='day')scrollToTime(sel===T?nowMin():540)};
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setView(b.dataset.v)});
$('vClock').addEventListener('click',e=>{const ck=e.target.closest('[data-ck]');if(ck){const it=items.find(i=>i.id===ck.dataset.ck);if(it){it.done=!it.done;save();render()}return}const o=e.target.closest('[data-id]');if(o){const it=items.find(i=>i.id===o.dataset.id);if(it)openSheet(it)}});
$('vWeek').addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;const ds=t.dataset;
 if(ds.ck){const it=items.find(i=>i.id===ds.ck);if(it){it.done=!it.done;save();render()}}
 else if(ds.id){const it=items.find(i=>i.id===ds.id);if(it)openSheet(it)}
 else if(ds.go){sel=ds.go;setView('day')}
 else if(ds.addd)openSheet(null,{type:'td',date:ds.addd,start:540,end:540,cat:cats[0].id});
 else if(ds.ib){const it=inbox.find(i=>i.id===ds.ib);if(it){it.done=!it.done;save();render()}}
 else if(ds.ibx){inbox=inbox.filter(i=>i.id!==ds.ibx);save();render()}
});
$('vWeek').addEventListener('input',e=>{if(e.target.id==='memo'){memos[ymd(weekStart(sel))]=e.target.value;save()}});
$('vWeek').addEventListener('submit',e=>{if(e.target.id!=='ibf')return;e.preventDefault();const v=$('ibi').value.trim();if(!v)return;inbox.push({id:uid(),title:v,done:false});save();render();$('ibi').focus()});
const scrollToTime=m=>{const y=$('tl').getBoundingClientRect().top+scrollY+yAt(m)-120;scrollTo({top:Math.max(0,y)})};

/* 시트 */
let kind='ev',cat='c1',editId=null,armed=false;
/* 시각: 돌리는 휠 대신 숫자 입력 (시:분, 24시간) */
function setT(id,m){const [a,b]=$(id).querySelectorAll('input');a.value=p2(Math.floor(m/60)%24===0&&m>=1440?24:Math.floor(m/60));b.value=p2(m%60)}
function getT(id){const [a,b]=$(id).querySelectorAll('input');if(a.value==='')return null;const h=+a.value,mi=b.value===''?0:+b.value;if(isNaN(h)||isNaN(mi)||h>24||mi>59||(h===24&&mi>0))return null;return h*60+mi}
document.querySelectorAll('.tin').forEach(box=>{const [a,b]=box.querySelectorAll('input');
 [a,b].forEach(el=>{el.addEventListener('focus',()=>el.select());el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,2)})});
 a.addEventListener('input',()=>{if(a.value.length===2||+a.value>2)b.focus()});
 b.addEventListener('keydown',e=>{if(e.key==='Backspace'&&b.value==='')a.focus()});
 a.addEventListener('blur',()=>{if(a.value.length===1)a.value=p2(+a.value)});b.addEventListener('blur',()=>{if(b.value.length===1)b.value=p2(+b.value)});
});
function setKind(k){kind=k;setTimeout(syncPar);$('kind').querySelectorAll('.chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===k));$('fE').hidden=k!=='ev';$('lT').textContent=k==='ev'?'날짜 · 시작 · 종료':'날짜 · 시각'}
function setCat(c){cat=okCat(c);$('cats').innerHTML=cats.map(x=>`<button type="button" class="cat" data-c="${esc(x.id)}" aria-pressed="${x.id===cat}"><i class="sw p-${x.p}"></i>${esc(x.name)}</button>`).join('')}
let par=null;
function dayEvents(){const d=$('fD').value;return items.filter(i=>i.type==='ev'&&i.date===d).sort((a,b)=>a.start-b.start)}
function hostAt(date,m,skip){const h=items.filter(i=>i.type==='ev'&&i.id!==skip&&i.date===date&&i.start<=m&&i.end>m).sort((a,b)=>(a.end-a.start)-(b.end-b.start))[0];return h?h.id:null}
function syncPar(){
 const td=kind==='td';$('parW').hidden=true;
 const evs=dayEvents();if(par&&!evs.some(e=>e.id===par))par=null;
 $('pars').innerHTML=`<button type="button" class="chip" data-par="" aria-pressed="${!par}">없음 (시각으로)</button>`+evs.map(e=>`<button type="button" class="chip" data-par="${esc(e.id)}" aria-pressed="${par===e.id}">${hm(e.start)} ${esc(e.title)}</button>`).join('');
 $('fS').hidden=false;$('lT').textContent=kind==='ev'?'날짜 · 시작 · 종료':'날짜 · 시각';
 $('subW').hidden=!(kind==='ev'&&editId);if(!$('subW').hidden)renderSubs();
}
function renderSubs(){$('subs').innerHTML=items.filter(i=>i.type==='td'&&i.parent===editId).map(t=>`<li class="${t.done?'done':''}"><button type="button" class="ck" data-sck="${esc(t.id)}" aria-label="완료">${CHK}</button><span class="t" style="line-height:36px">${esc(t.title)}</span><button type="button" class="x" data-sx="${esc(t.id)}" aria-label="삭제">삭제</button></li>`).join('')||'<li style="font-size:13px">아직 없어요</li>'}
function openSheet(it,p){
 editId=it?it.id:null;p=it||p;armed=false;par=p.parent||null;
 setKind(p.type);setCat(okCat(p.cat));
 $('shT').textContent=it?'수정':'추가';
 $('fT').value=it?it.title:'';$('fStar').setAttribute('aria-pressed',!!(it&&it.star));$('fD').value=p.date;setT('fS',p.start);setT('fE',p.end);
 const sr0=it&&it.sid&&series.find(x=>x.sid===it.sid);setRep(sr0?sr0.r:'');$('endRep').hidden=!sr0;$('endRep').dataset.a='';$('endRep').textContent='이날부터 반복 끝내기';
 $('del').hidden=!it;$('del').classList.remove('armed');$('del').textContent='삭제';$('err').hidden=true;
 syncPar();
 $('sheet').showModal();
}
const close=()=>$('sheet').close();
let repSel='';const setRep=r=>{repSel=r;$('rep').querySelectorAll('.chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.r===r))};
$('rep').addEventListener('click',e=>{const b=e.target.closest('.chip');if(b)setRep(b.dataset.r)});
$('endRep').onclick=e=>{const b=e.currentTarget;if(b.dataset.a!=='1'){b.dataset.a='1';b.textContent='한 번 더 누르면 이날부터 모두 지워요';return}
 const it=items.find(i=>i.id===editId);if(!it)return;const sr=series.find(x=>x.sid===it.sid);if(sr)sr.until=addD(it.date,-1);
 items=items.filter(i=>!(i.sid===it.sid&&i.date>=it.date));save();render();close()};
$('fStar').onclick=e=>{const b=e.currentTarget;b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')};
function newAt(m,type,parent){m=Math.min(Math.max(0,Math.round(m/30)*30),1410);const pe=parent&&items.find(i=>i.id===parent);openSheet(null,{type,date:sel,start:m,end:Math.min(m+60,1440),cat:pe?pe.cat:cats[0].id,parent:parent||null})}
const fail=t=>{$('err').textContent=t;$('err').hidden=false};
$('form').addEventListener('submit',e=>{
 e.preventDefault();
 const title=$('fT').value.trim(),date=$('fD').value;let s=getT('fS');let en=getT('fE');
 if(!title)return fail('제목을 입력해 주세요');
 if(!date||s==null)return fail('날짜와 시각을 정해 주세요');
 if(kind==='td')en=s;else{if(en===0)en=1440;if(en==null||en<=s)return fail('종료가 시작보다 늦어야 해요')}
 /* 할 일은 시각으로 소속이 정해짐: 그 시각을 품은 일정(가장 짧은 것) 아래로 */
 const op=par&&items.find(i=>i.id===par&&i.type==='ev'&&i.date===date&&i.start<=s&&i.end>s);
 const parent=kind==='td'?(op?op.id:hostAt(date,s,editId)):null;
 const star=$('fStar').getAttribute('aria-pressed')==='true';
 let it0=null;
 if(editId){it0=items.find(i=>i.id===editId);const tm0=it0.start!==s||it0.date!==date;Object.assign(it0,{type:kind,title,date,start:s,end:en,cat,parent,star});if(tm0)delete it0.row;
  if(kind==='ev')items.forEach(i=>{if(i.parent===editId){i.date=date;i.start=i.end=s}})}
 else{it0={id:uid(),type:kind,title,date,start:s,end:en,cat,done:false,parent,star};items.push(it0)}
 /* 반복 */
 const sr=it0.sid&&series.find(x=>x.sid===it0.sid);
 if(sr){ if(!repSel){sr.until=date;items=items.filter(i=>!(i.sid===sr.sid&&i.date>date))}
  else{const ruleCh=repSel!==sr.r;Object.assign(sr,{type:kind,title,start:s,end:en,star,r:repSel});
   if(ruleCh){items=items.filter(i=>!(i.sid===sr.sid&&i.date>date&&!i.done));sr.from=date}
   items.forEach(i=>{if(i.sid===sr.sid&&i.date>date){Object.assign(i,{type:kind,title,start:s,end:kind==='td'?s:en,star})}})}}
 else if(repSel){const sid=uid();it0.sid=sid;series.push({sid,type:kind,title,start:s,end:en,cat,star,r:repSel,from:date,skip:[]})}
 genSeries();
 sel=date;save();render();close();
});
$('del').onclick=()=>{if(!armed){armed=true;$('del').classList.add('armed');$('del').textContent='한 번 더';return}
 const dI=items.find(i=>i.id===editId),dS=dI&&dI.sid&&series.find(x=>x.sid===dI.sid);if(dS)(dS.skip=dS.skip||[]).push(dI.date);
 items=items.filter(i=>i.id!==editId);items.forEach(i=>{if(i.parent===editId)i.parent=null});save();render();close()};
$('cc').onclick=close;
$('pars').addEventListener('click',e=>{const b=e.target.closest('[data-par]');if(!b)return;par=b.dataset.par||null;const pe=par&&items.find(i=>i.id===par);if(pe)setCat(pe.cat);syncPar()});
$('fD').addEventListener('change',syncPar);
$('subs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.sck){const t=items.find(i=>i.id===b.dataset.sck);if(t)t.done=!t.done}
 else if(b.dataset.sx)items=items.filter(i=>i.id!==b.dataset.sx);
 save();renderSubs();render()});
const addSub=()=>{const v=$('subI').value.trim();if(!v||!editId)return;const ev=items.find(i=>i.id===editId);
 items.push({id:uid(),type:'td',title:v,date:ev.date,start:ev.start,end:ev.start,cat:ev.cat,done:false,parent:ev.id});$('subI').value='';save();renderSubs();render();$('subI').focus()};
$('subB').onclick=addSub;$('subI').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addSub()}});
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet'))close()});
$('kind').addEventListener('click',e=>{const b=e.target.closest('.chip');if(b)setKind(b.dataset.k)});
$('cats').addEventListener('click',e=>{const b=e.target.closest('.cat');if(b)setCat(b.dataset.c)});
$('add').onclick=()=>newAt(sel===T?nowMin():540,'ev');

$('week').addEventListener('click',e=>{const b=e.target.closest('.day');if(b){sel=b.dataset.d;render()}});
const shift=n=>{const d=pd(sel);if(view==='month'){sel=ymd(new Date(d.getFullYear(),d.getMonth()+Math.sign(n),1))}else{d.setDate(d.getDate()+n);sel=ymd(d)}render()};
$('prev').onclick=()=>shift(-7);$('next').onclick=()=>shift(7);$('wkn').onclick=e=>{const b=e.target.closest('[data-sh]');if(b)shift(+b.dataset.sh*7)};
$('goT').onclick=()=>{sel=T;render();if(view==='day')scrollToTime(nowMin())};
/* 미리보기 화면에서는 확인 창(confirm)이 막혀 있어서, 버튼을 한 번 더 누르는 방식으로 확인 */
const arm=(btn,msg)=>{if(btn.dataset.armed==='1'){btn.dataset.armed='';clearTimeout(btn._t);btn.classList.remove('armed');if(btn._lab!=null)btn.innerHTML=btn._lab;return true}
 btn._lab=btn.innerHTML;btn.dataset.armed='1';btn.classList.add('armed');btn.innerHTML=msg;clearTimeout(btn._t);btn._t=setTimeout(()=>{btn.dataset.armed='';btn.classList.remove('armed');btn.innerHTML=btn._lab},4000);return false};
document.addEventListener('click',e=>{const cb=e.target.closest('.clr');if(cb){if(!arm(cb,'한 번 더 누르면 모두 지워져요<small>되돌릴 수 없어요</small>'))return;if($('bkSheet').open)$('bkSheet').close();items=[];series=[];rest={};inbox=[];memos={};sample=false;save();render()}});
document.addEventListener('click',e=>{const fb=e.target.closest('.fil');if(fb){if(items.length&&!sample&&!arm(fb,'한 번 더 누르면 예시로 바뀌어요<small>지금 기록은 지워져요</small>'))return;if($('bkSheet').open)$('bkSheet').close();fillSample();save();render();if(view==='day')scrollToTime(sel===T?nowMin():540)}});
/* 끌기: 길게 눌러(마우스는 바로) 위아래로 끌면
   빈 곳 → 그 범위로 새 일정 / 일정 이름 → 일정(과 세부 할 일) 시간 이동 / 할 일 → 시각 이동(소속 자동) */
let drag=null,dragJustEnded=false;
const snap=m=>Math.max(0,Math.min(1440,Math.round(m/15)*15));
let hitRows=[];
function tlY(cy){return cy-$('tl').getBoundingClientRect().top}
const hostHit=y=>{const h=hitRows.filter(r=>y>=r.top&&y<r.bot);return h.length?h[h.length-1]:null};const hostY=y=>{const h=hostHit(y);return h?h.id:null};
const rowY=y=>{const h=hostHit(y),R=H/2;return h?Math.max(0,Math.floor((y-h.top)/R)):null};
function ghost(top,h,txt,left,right){let g=$('ghost');if(!g){g=document.createElement('div');g.id='ghost';g.className='ghost';$('tl').appendChild(g)}
 Object.assign(g.style,{top:top+'px',height:h+'px',left,right});g.textContent=txt}
function dragStart(){drag.on=true;lastCY=drag.y0;lastCX=drag.x0;$('tl').classList.add('dragging');const lifted=drag.chip||drag.el;if(lifted){lifted.classList.add('lift');document.body.classList.add('ibdrag');let a=$('dav');if(!a){a=document.createElement('div');a.id='dav';document.body.appendChild(a)}a.textContent=drag.it.title;a.hidden=false;moveAv(drag.x0,drag.y0)}requestAnimationFrame(autoScroll)}
$('tl').addEventListener('pointerdown',e=>{
 if(e.button>0||e.target.closest('[data-ck]')||e.target.closest('[data-slp],.slbl,.slps'))return;
 const r=$('tl').getBoundingClientRect(),x=e.clientX-r.left;if(x<24)return;
 const et=e.target.closest('.et'),td=e.target.closest('.td [data-id]');
 const m0=mAt(e.clientY-r.top);
 drag={x0:e.clientX,y0:e.clientY,m0,on:false,touch:e.pointerType!=='mouse'};
 if(et){drag.mode='ev';drag.it=items.find(i=>i.id===et.dataset.id);drag.el=et}
 else if(td){drag.mode='td';drag.it=items.find(i=>i.id===td.dataset.id);drag.el=td.closest('.td')}
 else if(x<r.width*.48)drag.mode='new';
 else{drag=null;return}
 if(drag.touch)drag.timer=setTimeout(()=>{if(drag){if(navigator.vibrate)try{navigator.vibrate(10)}catch(_){}dragStart();dragMove(e.clientY)}},drag.el?250:320);
});
function dragMove(cy){
 const m=mAt(tlY(cy)),d=drag;d.y=tlY(cy);
 if(d.mode==='new'){const a=snap(Math.min(d.m0,m)),b=Math.max(a+15,snap(Math.max(d.m0,m)));d.a=a;d.b=b;ghost(yAt(a),yAt(b)-yAt(a),`새 일정 ${hm(a)}–${hm(b)}`,'24px','calc(52% + 4px)')}
 else if(d.mode==='ev'&&(d.sw=lastCX-$('tl').getBoundingClientRect().left>$('tl').getBoundingClientRect().width*.48)){const a=Math.min(1425,snap(m));d.a=a;ghost(yAt(a),20,`할 일로 · ${d.it.title} ${hm(a)}`,'calc(48% + 6px)','0')}
 else if(d.mode==='ev'){const len=d.it.end-d.it.start;let a=snap(d.it.start+(m-d.m0));a=Math.min(a,1440-len);d.a=a;d.b=a+len;ghost(yAt(a),Math.max(yAt(a+len)-yAt(a),18),`${d.it.title} ${hm(a)}–${hm(a+len)}`,'24px','calc(52% + 4px)')}
 else if(d.mode==='ib'){const hb=$('week').getBoundingClientRect().bottom;if(cy<hb){d.a=null;const g=$('ghost');if(g)g.remove();return}
  const r=$('tl').getBoundingClientRect();d.ev=lastCX-r.left<r.width*.48;
  if(d.ev){const a=Math.min(1380,snap(m));d.a=a;d.b=a+60;ghost(yAt(a),yAt(a+60)-yAt(a),`${d.it.title} ${hm(a)}–`,'24px','calc(52% + 4px)')}
  else{const a=Math.min(1425,snap(m));d.a=a;{const hh=hostHit(d.y),gy=hh?hh.top+rowY(d.y)*(H/2):yAt(a);ghost(gy,H/2,hh?d.it.title:`${d.it.title} ${hm(a)}`,'calc(48% + 6px)','0')}}}
 else if(d.mode==='td'&&(d.sw=lastCX-$('tl').getBoundingClientRect().left<$('tl').getBoundingClientRect().width*.48)){const a=Math.min(1380,snap(m));d.a=a;d.b=a+60;ghost(yAt(a),yAt(a+60)-yAt(a),`일정으로 · ${d.it.title} ${hm(a)}–`,'24px','calc(52% + 4px)')}
 else{const a=Math.min(1425,snap(m));d.a=a;{const hh=hostHit(d.y),gy=hh?hh.top+rowY(d.y)*(H/2):yAt(a);ghost(gy,H/2,hh?d.it.title:`${d.it.title} ${hm(a)}`,'calc(48% + 6px)','0')}}
}
/* 끌 때 화면 끝에 가까우면 자동 스크롤 */
let lastCY=0,lastCX=0;function autoScroll(){if(!drag||!drag.on)return;const dk=document.body.classList.contains('ibdrag')?innerHeight:document.querySelector('.dock').getBoundingClientRect().top,top=$('week').getBoundingClientRect().bottom;let v=0;
 if(lastCY<top+40)v=-Math.min(14,(top+40-lastCY)/3);else if(lastCY>dk-40&&lastCY<dk)v=Math.min(14,(lastCY-dk+40)/3);
 if(v){scrollBy(0,v);dragMove(lastCY)}requestAnimationFrame(autoScroll)}
$('dump').addEventListener('pointerdown',e=>{
 const c=e.target.closest('.dchip');if(!c||e.button>0||e.target.closest('.cx'))return;
 const it=inbox.find(i=>i.id===c.dataset.dp);if(!it)return;
 drag={x0:e.clientX,y0:e.clientY,m0:0,on:false,touch:e.pointerType!=='mouse',mode:'ib',it,chip:c};
 if(drag.touch)drag.timer=setTimeout(()=>{if(drag){if(navigator.vibrate)try{navigator.vibrate(10)}catch(_){}dragStart();dragMove(e.clientY)}},250);
});
$('dump').addEventListener('touchmove',e=>{if(drag&&drag.on)e.preventDefault()},{passive:false});
$('dump').addEventListener('click',e=>{if(e.target.closest('#dmore')){dumpOpen=!dumpOpen;renderDump();return}const x=e.target.closest('[data-dpx]');if(x){inbox=inbox.filter(i=>i.id!==x.dataset.dpx);save();render()}});
$('dump').addEventListener('submit',e=>{e.preventDefault();const v=$('dpi').value.trim();if(!v)return;inbox.push({id:uid(),title:v,done:false});save();render();$('dpi').focus()});
window.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x0,dy=e.clientY-drag.y0;
 if(!drag.on){if(drag.touch){if(Math.hypot(dx,dy)>(drag.mode==='ib'||drag.el?14:8)){clearTimeout(drag.timer);drag=null}return}if(Math.hypot(dx,dy)>4)dragStart();else return}
 lastCY=e.clientY;lastCX=e.clientX;if(drag.chip||drag.el)moveAv(e.clientX,e.clientY);dragMove(e.clientY)});
$('tl').addEventListener('touchmove',e=>{if(drag&&drag.on)e.preventDefault()},{passive:false});
function moveAv(x,y){const a=$('dav');if(!a)return;const w=a.offsetWidth,l=Math.max(8,Math.min(innerWidth-w-8,x-w/2));a.style.transform=`translate(${Math.round(l)}px,${Math.round(y-a.offsetHeight-28)}px)`}
function dragEnd(cancel){if(!drag)return;clearTimeout(drag.timer);const d=drag;drag=null;if(d.chip||d.el){(d.chip||d.el).classList.remove('lift');document.body.classList.remove('ibdrag');const a=$('dav');if(a)a.hidden=true}const g=$('ghost');if(g)g.remove();$('tl').classList.remove('dragging');
 if(!d.on||cancel||d.a==null)return;dragJustEnded=true;setTimeout(()=>dragJustEnded=false,400);
 if(d.mode==='new'){openSheet(null,{type:'ev',date:sel,start:d.a,end:d.b,cat:cats[0].id})}
 else if(d.mode==='ev'&&d.sw){const id=d.it.id;items.forEach(i=>{if(i.parent===id)i.parent=null});Object.assign(d.it,{type:'td',start:d.a,end:d.a,done:false,parent:hostAt(sel,d.a,id)});save();render()}
 else if(d.mode==='td'&&d.sw){Object.assign(d.it,{type:'ev',start:d.a,end:d.b,parent:null});save();render()}
 else if(d.mode==='ev'){const dl=d.a-d.it.start;d.it.start=d.a;d.it.end=d.b;items.forEach(i=>{if(i.parent===d.it.id){i.start+=dl;i.end=i.start}});save();render()}
 else if(d.mode==='ib'){inbox=inbox.filter(i=>i.id!==d.it.id);if(d.ev)items.push({id:uid(),type:'ev',date:sel,start:d.a,end:d.b,title:d.it.title,cat:cats[0].id,done:false});else items.push({id:uid(),type:'td',date:sel,start:d.a,end:d.a,title:d.it.title,cat:cats[0].id,done:false,row:rowY(d.y),parent:hostY(d.y)||hostAt(sel,d.a,null)});save();render()}
 else{d.it.start=d.it.end=d.a;d.it.parent=hostY(d.y)||hostAt(sel,d.a,null);d.it.row=rowY(d.y);save();render()}}
window.addEventListener('pointerup',()=>dragEnd(false));
window.addEventListener('pointercancel',()=>dragEnd(true));
$('tl').addEventListener('click',e=>{
 if(dragJustEnded){dragJustEnded=false;return}
 if(e.target.closest('[data-slp]')){if(slpLP){slpLP=false;return}slpOpen=!slpOpen;renderTL();return}
 const ck=e.target.closest('[data-ck]');
 if(ck){const it=items.find(i=>i.id===ck.dataset.ck);if(it){it.done=!it.done;save();render()}return}
 const o=e.target.closest('[data-id]');
 if(o){const it=items.find(i=>i.id===o.dataset.id);if(it)openSheet(it);return}
 const r=$('tl').getBoundingClientRect(),x=e.clientX-r.left;
 if(x<24)return;
 const m=mAt(e.clientY-r.top);
 if(x>r.width*.48)newAt(Math.floor(m/15)*15,'td',hostAt(sel,m));
 else newAt(m,'ev');
});
setInterval(()=>{const t=ymd(new Date());if(t!==T){T=t;if(genSeries())save();render();return}renderTop();if(view==='clock'&&sel===T)renderClock();const n=$('nowl');if(n){n.style.top=yAt(nowMin())+'px';n.firstChild.textContent=hm(nowMin())}},20000);

if(genSeries())save();
render();
if(view==='day')scrollToTime(sel===T?nowMin():540);
/* 카테고리 편집 */
let delArm=null;
function renderCats(){
 $('catList').innerHTML=cats.map(c=>`<li><button type="button" class="swb" data-pat="${esc(c.id)}" aria-label="${esc(c.name)} 무늬 바꾸기"><i class="sw p-${c.p}"></i></button><input class="fld" data-name="${esc(c.id)}" value="${esc(c.name)}" maxlength="10" aria-label="이름"><button type="button" class="x${delArm===c.id?' armed':''}" data-cdel="${esc(c.id)}"${cats.length<2?' disabled':''}>${delArm===c.id?'한 번 더':'삭제'}</button></li>`).join('');
}
function syncSheetCats(){if($('sheet').open)setCat(cat)}

$('catList').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.pat){const c=cats.find(x=>x.id===b.dataset.pat);c.p=PATS[(PATS.indexOf(c.p)+1)%PATS.length];delArm=null}
 else if(b.dataset.cdel){const id=b.dataset.cdel;if(cats.length<2)return;
  if(delArm!==id){delArm=id}else{cats=cats.filter(x=>x.id!==id);items.forEach(i=>{if(i.cat===id)i.cat=cats[0].id});delArm=null}}
 save();renderCats();render();syncSheetCats();
});
$('catList').addEventListener('input',e=>{const id=e.target.dataset.name;if(!id)return;const c=cats.find(x=>x.id===id);c.name=e.target.value.trim()||'이름 없음';save()});
$('catAdd').onclick=()=>{const used=cats.map(c=>c.p),p=PATS.find(x=>!used.includes(x))||'line';cats.push({id:uid(),name:'새 카테고리',p});delArm=null;save();renderCats();render();syncSheetCats();const ins=$('catList').querySelectorAll('input');const last=ins[ins.length-1];last.focus();last.select()};
$('catClose').onclick=()=>$('catSheet').close();
$('catSheet').addEventListener('close',()=>{render();syncSheetCats()});
$('catSheet').addEventListener('click',e=>{if(e.target===$('catSheet'))$('catSheet').close()});
/* 영수증: 지금 보는 화면(하루/주간/한달)을 영수증 이미지로 */
function rcLines(vv){
 /* 줄 종류: t 글자 / kv 좌우 / sec 구역 머리 / ev 일정(시각 칸) / td 체크 / pb 막대 / hr 구분선 / g 여백 / bar 바코드 */
 const L=[],d=pd(sel),now=new Date(),fdt=x=>`${x.getFullYear()}.${p2(x.getMonth()+1)}.${p2(x.getDate())}`;
 const WE=['SUN','MON','TUE','WED','THU','FRI','SAT'];const pct=(a,b)=>b?Math.round(a/b*100):0,push=o=>L.push(o),G=h=>push({k:'g',h});
 const doy=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5);
 const head=(title,sub)=>{push({k:'t',l:title,c:1,b:1,big:1});push({k:'t',l:sub,c:1,sm:1});G(10);push({k:'hr',c:'-'});G(2);push({k:'meta',l:`No. ${String(doy).padStart(4,'0')}`,r:`발행 ${hm(now.getHours()*60+now.getMinutes())}`});G(2);push({k:'hr',c:'-'});G(10)};
 let SUM=null;const summary=(rows,done,total)=>{SUM=()=>{push({k:'hr',c:'='});G(4);push({k:'big',l:'완료율',r:`${pct(done,total)}%`});push({k:'pb',p:pct(done,total),wide:1});G(6);rows.forEach(([l,r])=>push({k:'kv',l,r}));G(4);push({k:'hr',c:'='});G(10)}};
 const v=vv||view;
 if(v==='day'||v==='clock'){
  const day=items.filter(i=>i.date===sel),evs=day.filter(i=>i.type==='ev').sort((a,b)=>a.start-b.start),tds=day.filter(i=>i.type==='td'),em=new Set(evs.map(e=>e.id));
  const dn=tds.filter(t=>t.done).length;
  head(v==='clock'?'CLOCK RECEIPT':'DAILY RECEIPT',`${fdt(d)} ${WD[d.getDay()]}요일`);
  summary([['일정',`${evs.length}건`],['할 일',`${dn} / ${tds.length}`],...(slp.mode!=='off'?(()=>{const sd=slpOf(sel);let B=sd.bed,W=sd.wake;items.filter(i=>i.date===sel&&i.type==='ev'&&/^(수면|잠|취침|숙면)$|^수면\s/.test(i.title.trim())).forEach(e=>{if(e.start>=720)B=Math.min(B,e.start);else W=Math.max(W,Math.min(e.end,720))});const d=(W-B+1440)%1440;return[['수면',`${hm(B)}–${hm(W)} · ${Math.floor(d/60)}시간${d%60?` ${d%60}분`:''}`]]})():[])],dn,tds.length);
  if(v==='clock'){push({k:'clk'});G(10)}
  const rows=[...evs.map(e=>({a:e.start,e})),...tds.filter(t=>!t.parent||!em.has(t.parent)).map(t=>({a:t.start,t}))].sort((x,y)=>x.a-y.a);
  const secs=[['오전',0,720],['오후',720,1080],['저녁',1080,1440]];
  secs.forEach(([sn,a,b])=>{const rs=rows.filter(r=>r.a>=a&&r.a<b);if(!rs.length)return;push({k:'sec',l:sn});G(4);
   rs.forEach(r=>{if(r.e){const ch=tds.filter(t=>t.parent===r.e.id),cd=ch.filter(t=>t.done).length;
     push({k:'ev',tm:hm(r.e.start),l:nm(r.e),r:ch.length?`${cd}/${ch.length}`:''});ch.forEach(t=>push({k:'td',l:nm(t),done:t.done}));G(7)}
    else{push({k:'ev',tm:hm(r.t.start),l:nm(r.t),box:r.t.done,lite:1});G(7)}});G(2)});
  if(!rows.length){push({k:'t',l:'기록 없음',c:1,sm:1});G(8)}
 }else if(v==='week'){
  const st=weekStart(sel),en=new Date(st);en.setDate(st.getDate()+6);let A=0,B=0,E=0;const per=[];
  for(let i=0;i<7;i++){const x=new Date(st);x.setDate(st.getDate()+i);const k=ymd(x),its=items.filter(t=>t.date===k),t=its.filter(q=>q.type==='td'),dn=t.filter(q=>q.done).length,ev=its.filter(q=>q.type==='ev').sort((a,b)=>a.start-b.start);A+=dn;B+=t.length;E+=ev.length;per.push({x,dn,n:t.length,ev})}
  head('WEEKLY RECEIPT',`${fdt(st)} - ${fdt(en)}`);
  summary([['일정',`${E}건`],['할 일',`${A} / ${B}`]],A,B);
  push({k:'sec',l:'요일별'});G(4);
  per.forEach(q=>{push({k:'pb',lab:`${WD[q.x.getDay()]} ${q.x.getDate()}`,p:pct(q.dn,q.n),r:`${q.dn}/${q.n}`,b:ymd(q.x)===T,lw:60});
   if(rest[ymd(q.x)])push({k:'t',l:'◎ DAY OFF',sm:1,b:1,ind:60});
   if(q.ev.length)push({k:'t',list:q.ev.map(e=>nm(e)),l:'',sm:1,ind:60,rw:40});G(6)});
  const memo=memos[ymd(st)];if(memo){G(2);push({k:'sec',l:'이번 주 메모'});G(4);push({k:'t',l:`“${memo}”`,c:1,b:1});G(8)}
 }else{
  const y=d.getFullYear(),m=d.getMonth(),nd=new Date(y,m+1,0).getDate(),pre=`${y}-${p2(m+1)}-`,mi=items.filter(i=>i.date.startsWith(pre)),tds=mi.filter(i=>i.type==='td'),dn=tds.filter(t=>t.done).length;
  head('MONTHLY RECEIPT',`${y}년 ${m+1}월`);
  summary([['일정',`${mi.length-tds.length}건`],['할 일',`${dn} / ${tds.length}`]],dn,tds.length);
  push({k:'sec',l:'주별'});G(4);
  for(let w=1,i=1;w<=nd;w+=7,i++){const ks=[];for(let dd=w;dd<Math.min(w+7,nd+1);dd++)ks.push(pre+p2(dd));const t=tds.filter(q=>ks.includes(q.date)),c=t.filter(q=>q.done).length;
   push({k:'pb',lab:`${i}주`,lw:60,p:pct(c,t.length),r:`${c}/${t.length}`});G(5)}
  const cnt={};tds.forEach(t=>{(cnt[t.title]=cnt[t.title]||[0,0]);cnt[t.title][1]++;if(t.done)cnt[t.title][0]++});
  const rep=Object.entries(cnt).filter(([,c])=>c[1]>=3).sort((a,b)=>b[1][1]-a[1][1]).slice(0,6);
  if(rep.length){G(4);push({k:'sec',l:'반복 할 일'});G(4);rep.forEach(([k,c])=>{push({k:'pb',lab:k,p:pct(c[0],c[1]),r:`${c[0]}/${c[1]}`,lw:88});G(5)})}
 }
 G(4);if(SUM)SUM();if((v==='day'||v==='clock')&&rest[sel]){G(6);push({k:'stp'});G(6)}push({k:'t',l:v==='week'?'이번 주도 수고했어요':v==='month'?'이번 달도 수고했어요':'오늘도 수고했어요',c:1,sm:1});G(12);push({k:'bar',n:sel.replace(/-/g,'')});G(6);
 return L;
}
/* 영수증용 원형 시계: 화면 시계와 같은 모양을 캔버스에 직접 그림 (372단위 정사각형) */
function drawClockC(x,X0,Y0,S){
 const C=186,RO=150,RI=70,F='"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',d=pd(sel);
 const P=(r,m)=>{const a=m/1440*2*Math.PI-Math.PI/2;return[X0+(C+r*Math.cos(a))*S,Y0+(C+r*Math.sin(a))*S]};
 const A=m=>m/1440*2*Math.PI-Math.PI/2;
 x.save();x.lineWidth=1;x.strokeStyle='#000';x.fillStyle='#000';x.textAlign='center';x.textBaseline='middle';
 const cx=X0+C*S,cy=Y0+C*S;
 /* 일정 칸: 겹치면 한 칸으로 묶음 */
 const evs=items.filter(i=>i.date===sel&&i.type==='ev').sort((a,b)=>a.start-b.start),gs=[];let g=null;
 evs.forEach(e=>{if(g&&e.start<g.end){g.list.push(e);g.end=Math.max(g.end,e.end)}else{g={start:e.start,end:Math.max(e.end,e.start+5),list:[e]};gs.push(g)}});
 gs.forEach(g=>{const m=g.list.slice().sort((p,q)=>(q.end-q.start)-(p.end-p.start))[0];g.title=m.title+(g.list.length>1?` 외 ${g.list.length-1}`:'')+(g.list.some(i=>i.star)?' ★':'');
  x.beginPath();x.arc(cx,cy,RO*S,A(g.start),A(g.end));x.arc(cx,cy,RI*S,A(g.end),A(g.start),true);x.closePath();x.fillStyle='#fff';x.fill();x.stroke()});
 x.beginPath();x.arc(cx,cy,RO*S,0,Math.PI*2);x.stroke();x.beginPath();x.arc(cx,cy,RI*S,0,Math.PI*2);x.stroke();
 x.fillStyle='#000';
 for(let h=0;h<24;h++){const m=h*60,big=h%6===0,[a,b]=P(RO,m),[c,e]=P(RO+(big?8:4),m),[tx,ty]=P(RO+22,m);
  x.beginPath();x.moveTo(a,b);x.lineTo(c,e);x.stroke();if(big||h%3===0){x.font=`${big?800:600} ${(big?17:14)*S}px ${F}`;x.fillText(String(h),tx,ty)}}
 /* 이름: 칸 안에 가로로, 안 들어가면 칸 방향으로 눕힘 */
 const fs=14,band=RO-RI;
 gs.forEach(g=>{const mm=(g.start+g.end)/2,rm=(RO+RI)/2,[lx,ly]=P(rm,mm),len=rm*(g.end-g.start)/1440*2*Math.PI;
  x.font=`700 ${fs*S}px ${F}`;
  const inside=(px,py)=>{const dx=(px-cx)/S,dy=(py-cy)/S,r=Math.hypot(dx,dy);if(r<RI+2.5||r>RO-2.5)return false;let m=(Math.atan2(dy,dx)+Math.PI/2)/(2*Math.PI)*1440;if(m<0)m+=1440;const pad=1.5/(r*2*Math.PI)*1440;return m>=g.start+pad&&m<=g.end-pad};
  const wrap=n=>{const ln=[];g.title.split(/ +/).forEach(w=>{while(w.length>n){ln.push(w.slice(0,n));w=w.slice(n)}const l=ln.length?ln[ln.length-1]:null;if(l!==null&&(l+' '+w).length<=n)ln[ln.length-1]=l+' '+w;else ln.push(w)});return ln};
  let done=false;
  for(let n=g.title.length;n>=2&&!done;n--){const ln=wrap(n),w=Math.max(...ln.map(l=>x.measureText(l).width)),hh=ln.length*fs*1.2*S,x0=lx-w/2,y0=ly-hh/2;let ok=true;
   for(let i=0;i<=4&&ok;i++)for(let j=0;j<=2;j++){if(j===1&&i>0&&i<4)continue;if(!inside(x0+w*i/4,y0+hh*j/2)){ok=false;break}}
   if(ok){ln.forEach((l,i)=>x.fillText(l,lx,ly-(ln.length-1)*fs*1.2*S/2+i*fs*1.2*S));done=true}}
  if(!done){const w=x.measureText(g.title).width/S;if(w<=band-8&&fs*1.15<=len-3){let a=mm/1440*360-90;const rot=(a>90&&a<270)?a-180:a;x.save();x.translate(lx,ly);x.rotate(rot*Math.PI/180);x.fillText(g.title,0,0);x.restore()}}});
 /* 가운데 날짜 */
 x.font=`800 ${26*S}px ${F}`;x.fillText(`${d.getMonth()+1}.${d.getDate()}`,cx,cy-6*S);
 x.font=`600 ${15*S}px ${F}`;x.fillText(`${WD[d.getDay()]}요일`,cx,cy+18*S);
 x.restore();
}
function drawReceipt(W=240,sc=1.6,vv){
 /* W = 논리 폭. 실제 점 수 = W*sc. 58mm 감열(384점)은 240×1.6 → 본문 글씨가 약 2.6mm로 실제 영수증 글씨 크기 */
 const L=rcLines(vv),P=12,F='"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',TC=44;
 const cv=document.createElement('canvas'),x=cv.getContext('2d');
 const fnt=(w,z)=>`${w} ${z}px ${F}`;
 const CS=(W-P*2)/372;
 const H={clk:()=>Math.round(372*CS),t:o=>o.big?24:o.sm?15:17,kv:()=>17,big:()=>28,sec:()=>18,ev:()=>18,evc:()=>15,td:()=>16,tdc:()=>14.5,pb:o=>o.wide?12:16,hr:()=>10,g:o=>o.h*.8,bar:()=>50,meta:()=>14,stp:()=>64};
 /* 긴 글자는 자르지 않고 다음 줄로 */
 const split=(t,max,w,z)=>{x.font=fnt(w,z);const seg=[];let line='';for(const ch of [...t]){if(x.measureText(line+ch).width>max&&line){seg.push(line);line=ch}else line+=ch}seg.push(line);
  /* 띄어쓰기 기준으로 다시 맞추기 */
  return seg};
 const wrapW=(t,max,w,z,sp=' ')=>{x.font=fnt(w,z);const ln=[];t.split(sp===' '?/ +/:sp).forEach(wd=>{const cur=ln.length?ln[ln.length-1]:null;if(cur!==null&&x.measureText(cur+sp+wd).width<=max)ln[ln.length-1]=cur+sp+wd;else if(x.measureText(wd).width<=max)ln.push(wd);else split(wd,max,w,z).forEach(q=>ln.push(q))});return ln.length?ln:['']};
 const out=[];
 L.forEach(o=>{
  /* 목록은 한 줄에 들어가는 만큼만, 나머지는 '외 n' */
  if(o.list){const max=W-P*2-(o.ind||0)-(o.rw||0);x.font=fnt(400,11);const n=o.list.length;let l=o.list.join(' · ');
   for(let k=Math.min(n,3);k>=1;k--){const t=o.list.slice(0,k).join(' · ')+(n>k?` 외 ${n-k}`:'');l=t;if(x.measureText(t).width<=max)break}
   out.push({...o,l});return}
  if(o.k==='t'&&!o.c){wrapW(o.l,W-P*2-(o.ind||0)-(o.rw||0),o.b?700:400,o.sm?11:12.5,o.sep||' ').forEach(l=>out.push({...o,l}))}
  else if(o.k==='ev'){const lite=o.lite,max=W-P*2-TC-(lite?15:(o.r?38:0)),ln=wrapW(o.l,max,lite?400:700,lite?12.5:13.5);out.push({...o,l:ln[0]});ln.slice(1).forEach(l=>out.push({k:'evc',l,lite}))}
  else if(o.k==='td'){const ln=wrapW(o.l,W-P*2-TC-15,400,12);out.push({...o,l:ln[0]});ln.slice(1).forEach(l=>out.push({k:'tdc',l}))}
  else out.push(o)});
 let Hh=P;out.forEach(o=>Hh+=H[o.k](o));Hh+=P;
 cv.width=Math.round(W*sc);cv.height=Math.ceil(Hh*sc);x.scale(sc,sc);x.fillStyle='#fff';x.fillRect(0,0,W,Hh);
 x.fillStyle='#000';x.strokeStyle='#000';x.lineWidth=1;x.textBaseline='alphabetic';
 /* 글자 세로 가운데: 한글 '가' 높이 기준으로 줄마다 같은 기준선 */
 const mid={};const off=(w,z)=>{const k=w+'/'+z;if(mid[k]==null){x.font=fnt(w,z);const m=x.measureText('가');mid[k]=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2}return mid[k]};
 const txt=(t,X,Y,al,w,z)=>{x.font=fnt(w,z);x.textAlign=al;x.fillText(t,X,Y+off(w,z))};
 const box=(X,Y,b,on)=>{const bx=X,by=Y-b/2;x.beginPath();x.roundRect?x.roundRect(bx,by,b,b,1.5):x.rect(bx,by,b,b);x.stroke();if(on){x.fill();x.strokeStyle='#fff';x.lineWidth=1.4;x.beginPath();x.moveTo(bx+b*.22,by+b*.52);x.lineTo(bx+b*.42,by+b*.72);x.lineTo(bx+b*.78,by+b*.3);x.stroke();x.strokeStyle='#000';x.lineWidth=1}};
 const bar=(X,Y,w,h,p)=>{x.strokeRect(X,Y,w,h);x.fillRect(X,Y,w*p/100,h)};
 const hl=(x1,x2,yy)=>{x.beginPath();x.moveTo(x1,yy);x.lineTo(x2,yy);x.stroke()};
 let y=P;const brk=[];
 out.forEach(o=>{const h=H[o.k](o),cy=y+h/2;if(['ev','sec','hr','big','bar','clk','meta'].includes(o.k)||(o.k==='pb'&&!o.wide)||(o.k==='t'&&o.c))brk.push(Math.floor((y-2)*sc));
  if(o.k==='t'){if(o.c){x.letterSpacing=o.big?'1.5px':'0px';txt(o.l,W/2,cy,'center',o.b?800:400,o.big?16:o.sm?11:12.5);x.letterSpacing='0px'}else txt(o.l,P+(o.ind||0),cy,'left',o.b?700:400,o.sm?11:12.5)}
  else if(o.k==='meta'){txt(o.l,P,cy,'left',600,11);txt(o.r,W-P,cy,'right',600,11)}
  else if(o.k==='kv'){txt(o.l,P,cy,'left',400,12.5);txt(o.r,W-P,cy,'right',700,12.5)}
  else if(o.k==='big'){txt(o.l,P,cy,'left',700,14);txt(o.r,W-P,cy,'right',800,22)}
  else if(o.k==='sec'){txt(o.l,P,cy,'left',800,11.5);x.font=fnt(800,11.5);const lw=x.measureText(o.l).width;hl(P+lw+6,W-P,cy)}
  else if(o.k==='ev'){txt(o.tm,P,cy,'left',600,11);
   if(o.lite){box(P+TC,cy,10,o.box);txt(o.l,P+TC+15,cy,'left',400,12.5)}
   else{txt(o.l,P+TC,cy,'left',700,13.5);if(o.r){const tw=x.measureText(o.l).width;txt(o.r,W-P,cy,'right',600,11);const rw=x.measureText(o.r).width;for(let dx=P+TC+tw+6;dx<=W-P-rw-6;dx+=4)x.fillRect(dx-.7,cy-.7,1.4,1.4)}}}
  else if(o.k==='evc'){txt(o.l,P+TC+(o.lite?15:0),cy,'left',o.lite?400:700,o.lite?12.5:13.5)}
  else if(o.k==='td'){box(P+TC,cy,9,o.done);txt(o.l,P+TC+15,cy,'left',400,12)}
  else if(o.k==='tdc'){txt(o.l,P+TC+15,cy,'left',400,12)}
  else if(o.k==='pb'){if(o.wide){bar(P,y+3,W-P*2,8,o.p)}else{const lw=o.lw||40;txt(o.lab,P,cy,'left',o.b?800:500,11.5);txt(o.r,W-P,cy,'right',600,11);bar(P+lw,cy-4,W-P*2-lw-40,8,o.p)}}
  else if(o.k==='hr'){x.save();x.setLineDash(o.c==='='?[]:[3,2.5]);hl(P,W-P,o.c==='='?cy-1.5:cy);if(o.c==='=')hl(P,W-P,cy+1.5);x.restore()}
  else if(o.k==='clk')drawClockC(x,P,y,CS);
  else if(o.k==='stp'){x.save();x.translate(W/2,cy);x.lineWidth=1.6;x.beginPath();x.arc(0,0,27,0,Math.PI*2);x.stroke();x.lineWidth=1;x.beginPath();x.arc(0,0,23,0,Math.PI*2);x.stroke();x.font=fnt(900,11);x.textAlign='center';x.fillText('DAY',0,off(900,11)-6.5);x.fillText('OFF',0,off(900,11)+6.5);x.restore()}
  else if(o.k==='bar'){const bw=W-P*2-40;let bx=P+20;let r=sel.split('').reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,7);while(bx<P+20+bw){r=(r*1103515245+12345)>>>0;const w=1+(r>>>28)%3;if(bx+w>P+20+bw)break;x.fillRect(bx,y,w,32);bx+=w+1+((r>>>24)%3)}if(o.n){x.letterSpacing='3px';txt(o.n,W/2+1.5,y+44,'center',500,10.5);x.letterSpacing='0px'}}
  y+=h});
 cv._brk=brk;
 /* 색은 검정·흰색만 사용. 이미지는 고해상도로 만들어 프린터 앱이 줄여도 글자가 매끈함 */
 return cv;
}
/* 하루 정리 출력: 시간표 띠 · 일기 카드 (영수증과 같은 비율: 논리 240 = 58mm) */
const PF='"Pretendard Variable","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
const isSleepEv=i=>i.type==='ev'&&/^(수면|잠|취침|숙면)$|^수면\s/.test(i.title.trim());
function dayGroups(){
 const evs=items.filter(i=>i.date===sel&&i.type==='ev'&&!(slp.mode!=='off'&&isSleepEv(i))).sort((a,b)=>a.start-b.start),gs=[];let g=null;
 evs.forEach(e=>{if(g&&e.start<g.end){g.list.push(e);g.end=Math.max(g.end,e.end)}else{g={start:e.start,end:Math.max(e.end,e.start+15),list:[e]};gs.push(g)}});
 const tds=items.filter(i=>i.date===sel&&i.type==='td');
 gs.forEach(g=>{const m=g.list.slice().sort((p,q)=>(q.end-q.start)-(p.end-p.start))[0];g.title=m.title+(g.list.length>1?` 외 ${g.list.length-1}`:'')+(g.list.some(i=>i.star)?' ★':'');
  const sub=tds.filter(t=>g.list.some(e=>e.id===t.parent));g.n=sub.length;g.d=sub.filter(t=>t.done).length});
 return{gs,tds};
}
function pfCtx(W,H,sc){const cv=document.createElement('canvas');cv.width=Math.round(W*sc);cv.height=Math.ceil(H*sc);const x=cv.getContext('2d');x.scale(sc,sc);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#000';x.strokeStyle='#000';x.lineWidth=1;x.textBaseline='alphabetic';
 const mid={},fnt=(w,z)=>`${w} ${z}px ${PF}`;const off=(w,z)=>{const k=w+'/'+z;if(mid[k]==null){x.font=fnt(w,z);const m=x.measureText('가');mid[k]=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2}return mid[k]};
 const txt=(t,X,Y,al,w,z)=>{x.font=fnt(w,z);x.textAlign=al;x.fillText(t,X,Y+off(w,z));return x.measureText(t).width};
 const wrap=(t,max,w,z)=>{x.font=fnt(w,z);const ln=[];let cur='';for(const ch of [...t]){if(cur&&x.measureText(cur+ch).width>max){ln.push(cur.trimEnd());cur=ch.trimStart()}else cur+=ch}if(cur)ln.push(cur);return ln};
 const hl=(a,b,yy,dash)=>{x.save();if(dash)x.setLineDash(dash);x.beginPath();x.moveTo(a,yy);x.lineTo(b,yy);x.stroke();x.restore()};
 return{cv,x,txt,wrap,hl,fnt}}
const sleepTxt=()=>{if(slp.mode==='off')return'';const sd=slpOf(sel),d=(sd.wake-sd.bed+1440)%1440;return`수면 ${Math.floor(d/60)}시간${d%60?` ${d%60}분`:''}`};
/* 하루 정리 출력 두 가지 (논리 폭 300 = 7.3cm)
   타임라인: 세로선에 일정을 점으로, 그 밑에 딸린 할 일을 작게 이어 적음
   한 일 정리: 일정은 두 칸 목록으로, 할 일은 한 일 / 못 한 일 두 단으로 */
function dayData(){
 const evs=items.filter(i=>i.date===sel&&i.type==='ev'&&!(slp.mode!=='off'&&isSleepEv(i))).sort((a,b)=>a.start-b.start);
 const tds=items.filter(i=>i.date===sel&&i.type==='td').sort((a,b)=>a.start-b.start),ids=new Set(evs.map(e=>e.id));
 return{evs,tds,loose:tds.filter(t=>!t.parent||!ids.has(t.parent))}}
const nmS=i=>i.title+(i.star?' ★':'');
function pfHead(o,W,P){const {x,txt,hl}=o,d=pd(sel);let y=P;const dw=txt(`${d.getMonth()+1}.${d.getDate()}`,P,y+10,'left',800,22);txt(`${WD[d.getDay()]}요일`,P+dw+7,y+12,'left',600,11);
 if(rest[sel]){x.save();x.translate(W-P-14,y+10);x.lineWidth=1.2;x.beginPath();x.arc(0,0,13,0,Math.PI*2);x.stroke();x.lineWidth=.8;x.beginPath();x.arc(0,0,11,0,Math.PI*2);x.stroke();txt('DAY',0,-3.8,'center',900,6);txt('OFF',0,3.8,'center',900,6);x.restore()}
 y+=27;hl(P,W-P,y);return y}
function pfFoot(o,W,P,y){const {txt,hl}=o;y+=8;hl(P,W-P,y,[3,3]);y+=13;txt('오늘 한 줄',P,y,'left',700,10.5);for(let i=0;i<2;i++){y+=22;hl(P,W-P,y)}}
const FOOT=8+13+44+4;
/* 타임라인 */
function drawFlow(W,sc){
 const {evs,tds,loose}=dayData(),P=12,LX=P+5,TX=P+16,NX=P+50,FZ=10.5,SZ=9.5,LH=13.5,SL=12;
 const m=pfCtx(10,10,1);
 const subTxt=list=>list.map(t=>({t,s:nmS(t)}));
 /* 할 일 줄: 이름을 ' · '로 이어 쓰되 폭 넘으면 다음 줄, 한 건 취소선 */
 const subLines=(list,X)=>{const lines=[];let cur=[],w=0;const max=W-P-X;m.x.font=m.fnt(400,SZ);const sp=m.x.measureText(' · ').width;
  list.forEach(t=>{const s=nmS(t),tw=m.x.measureText(s).width;if(cur.length&&w+sp+tw>max){lines.push(cur);cur=[];w=0}if(tw>max){m.wrap(s,max,400,SZ).forEach(l=>lines.push([{t,s:l}]));return}cur.push({t,s});w+=(cur.length>1?sp:0)+tw});if(cur.length)lines.push(cur);return lines};
 const nodes=evs.map(e=>{const ln=m.wrap(nmS(e),W-P-NX,600,FZ),sub=subLines(tds.filter(t=>t.parent===e.id),NX);return{e,ln,sub,h:ln.length*LH+sub.length*SL+7}});
 const ls=loose.length?subLines(loose,NX):[];
 const H=P+30+(nodes.length?nodes.reduce((s,n)=>s+n.h,0):18)+(ls.length?LH+ls.length*SL+7:0)+FOOT+P;
 const o=pfCtx(W,H,sc),{x,txt}=o;let y=pfHead(o,W,P)+8;
 const drawSub=(lines,yy)=>{lines.forEach((ln,i)=>{let px=NX;const cy=yy+i*SL+SL/2;ln.forEach((c,j)=>{if(j){px+=txt(' · ',px,cy,'left',400,SZ)}const w=txt(c.s,px,cy,'left',400,SZ);if(c.t.done)x.fillRect(px,cy-.4,w,.8);px+=w})})};
 const y0=y;let lastY=y;const brk=[];
 if(!nodes.length){txt('적은 일정이 없어요',TX,y+8,'left',500,11);y+=18}
 nodes.forEach(n=>{brk.push(Math.floor((y-2)*sc));const cy=y+LH/2;x.beginPath();x.arc(LX,cy,3,0,Math.PI*2);x.fill();lastY=cy;
  txt(hm(n.e.start),TX,cy,'left',500,9.5);n.ln.forEach((l,i)=>txt(l,NX,cy+i*LH,'left',600,FZ));drawSub(n.sub,y+n.ln.length*LH);y+=n.h});
 if(nodes.length>1)x.fillRect(LX-.6,y0+LH/2,1.2,lastY-(y0+LH/2));
 if(ls.length){brk.push(Math.floor((y-2)*sc));const cy=y+LH/2;x.beginPath();x.arc(LX,cy,3.4,0,Math.PI*2);x.stroke();txt('할 일',TX,cy,'left',600,9.5);drawSub(ls,y+3);y+=Math.max(LH,ls.length*SL+3)+4}
 brk.push(Math.floor(y*sc));pfFoot(o,W,P,y);o.cv._brk=brk;return o.cv}
/* 한 일 정리 */
function drawReview(W,sc){
 const {evs,tds}=dayData(),P=12,G=10,CW=(W-P*2-G)/2,FZ=10.5,LH=13.5,TL=13;
 const m=pfCtx(10,10,1);
 /* 일정: 두 칸, 시각 + 이름 */
 /* 일정: 시간 순서대로 왼쪽 단을 위에서 아래로, 이어서 오른쪽 단. 각 단은 점과 세로선으로 흐름을 보여줌 */
 /* 좁은 감열지(58mm)에서는 일정을 한 단으로 */
 const one=W<280,SW=one?W-P*2:CW,ev=evs.map(e=>({e,ln:m.wrap(nmS(e),SW-42,600,FZ)})),half=one?ev.length:Math.ceil(ev.length/2),cols=[ev.slice(0,half),ev.slice(half)];
 const cH=c=>c.reduce((s,q)=>s+q.ln.length*LH+3,0);
 const done=tds.filter(t=>t.done),todo=tds.filter(t=>!t.done);
 const col=list=>list.map(t=>({t,ln:m.wrap(nmS(t),CW-14,400,FZ)}));const L=col(done),R=col(todo);
 const colH=c=>c.reduce((s,q)=>s+q.ln.length*TL+2,0);
 const evH=ev.length?Math.max(cH(cols[0]),cH(cols[1])):LH,tdH=Math.max(colH(L),colH(R),TL);
 const H=P+30+8+14+evH+10+14+tdH+FOOT+P;
 const o=pfCtx(W,H,sc),{x,txt,hl}=o;let y=pfHead(o,W,P)+8;
 txt(`일정 ${evs.length}`,P,y+5,'left',800,10);y+=14;
 if(!ev.length){txt('적은 일정이 없어요',P,y+7,'left',500,11);y+=LH}
 else{cols.forEach((c,j)=>{const X=P+j*(CW+G),DX=X+3.5;let yy=y,first=null,last=null;
   c.forEach(q=>{const cy=yy+LH/2;x.beginPath();x.arc(DX,cy,2.6,0,Math.PI*2);x.fill();if(first==null)first=cy;last=cy;
    txt(hm(q.e.start),X+11,cy,'left',500,9);q.ln.forEach((l,i)=>txt(l,X+42,cy+i*LH,'left',600,FZ));yy+=q.ln.length*LH+3});
   if(c.length>1)x.fillRect(DX-.5,first,1,last-first);
   /* 왼쪽 단 끝에서 오른쪽 단으로 이어진다는 표시 */
   if(j===0&&cols[1].length){x.save();x.setLineDash([2,2]);x.beginPath();x.moveTo(DX,last);x.lineTo(DX,last+7);x.stroke();x.restore()}});
  y+=evH}
 const brk=[];y+=4;brk.push(Math.floor(y*sc));hl(P,W-P,y);y+=6;
 const box=(X,Y,on)=>{const b=8.5;x.strokeRect(X+.5,Y-b/2,b,b);if(on){x.fillRect(X+.5,Y-b/2,b,b);x.save();x.strokeStyle='#fff';x.lineWidth=1.3;x.beginPath();x.moveTo(X+2.4,Y);x.lineTo(X+4.2,Y+1.9);x.lineTo(X+7.6,Y-2.2);x.stroke();x.restore()}};
 txt(`한 일 ${done.length}`,P,y+5,'left',800,10);txt(`못 한 일 ${todo.length}`,P+CW+G,y+5,'left',800,10);y+=14;
 x.fillRect(P+CW+G/2-.4,y-14,.8,tdH+14);
 [[L,P,true],[R,P+CW+G,false]].forEach(([c,X,on])=>{let yy=y;if(!c.length)txt('-',X,yy+TL/2,'left',500,FZ);c.forEach(q=>{box(X,yy+TL/2,on);q.ln.forEach((l,i)=>txt(l,X+14,yy+TL/2+i*TL,'left',400,FZ));yy+=q.ln.length*TL+2})});
 y+=tdH;brk.push(Math.floor(y*sc));pfFoot(o,W,P,y);o.cv._brk=brk;return o.cv}
/* 출력 규격: 58mm(384점) · 80mm(576점) 감열 / A4는 300dpi에 58mm 폭으로 잘라 여러 단 배치 */
let rcz='a4';try{rcz=localStorage.getItem('daytl.rcz2')||'a4'}catch(_){}
let rcf='rc';try{rcf=['flow','review'].includes(localStorage.getItem('daytl.rcf'))?localStorage.getItem('daytl.rcf'):'rc'}catch(_){}
/* 다이어리 크기: 띠 한 줄의 최대 길이(mm). 페이지 세로(A5 210·B6 182·A6 148)에서 위아래 여백·제본·모서리를 빼고 약 3cm 짧게 */
const DIARY={a5:{h:180,n:'A5'},b6:{h:155,n:'B6'},a6:{h:120,n:'A6'}};let rdi='a5';try{rdi=DIARY[localStorage.getItem('daytl.rdi')]?localStorage.getItem('daytl.rdi'):'a5'}catch(_){}
/* 인쇄 글씨 크기: 실제 종이 폭은 그대로 두고 논리 폭을 넓혀 그려서 글씨·간격을 14% 작게 */
const RW58=Math.round(240/.86),RW80=Math.round(360/.86);
/* A4에 조각들을 놓기: 칸(세로줄)마다 위에서 아래로 쌓고, 칸이 차면 오른쪽 칸, 장이 차면 다음 장.
   날마다 길이가 달라도 짧은 조각은 같은 칸 아래 빈 곳에 들어감. 가로·세로 둘 다 놓아 보고 장 수가 적은 쪽(같으면 가로)
   조각 = {src, off, h(원본 px), w(출력 px), ho(출력 px)} */
let a4Orient='landscape';
function packA4(pieces,M,G){
 const plan=(PW,PH)=>{const pgs=[];let cur=null,cx=0,cy=0,colW=0;
  pieces.forEach(p=>{
   if(cur&&cy+p.ho<=PH-M&&cx+Math.max(colW,p.w)<=PW-M){}
   else if(cur&&cx+colW+G+p.w<=PW-M){cx+=colW+G;cy=M;colW=0}
   else{cur=[];pgs.push(cur);cx=M;cy=M;colW=0}
   cur.push({p,x:cx,y:cy});cy+=p.ho+G;colW=Math.max(colW,p.w)});return pgs};
 const L=plan(3508,2480),P=plan(2480,3508),port=P.length<L.length,use=port?P:L,PW=port?2480:3508,PH=port?3508:2480;
 const out=use.map(items=>{const pg=document.createElement('canvas');pg.width=PW;pg.height=PH;const x=pg.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,PW,PH);
  const maxX=Math.max(...items.map(i=>i.x+i.p.w)),dx=Math.round((PW-M-maxX)/2);
  items.forEach(({p,x:X,y:Y})=>{x.drawImage(p.src,0,p.off,p.src.width,p.h,X+dx,Y,p.w,p.ho);
   x.save();x.strokeStyle='#000';x.lineWidth=2;x.setLineDash([14,10]);x.strokeRect(X+dx-6,Y-6,p.w+12,p.ho+12);x.restore()});return pg});
 out._o=port?'portrait':'landscape';return out}
/* 며칠치: 고른 날에서 거꾸로 n일(예: 29일·이틀 → 28, 29일). 그리는 동안만 sel을 바꿨다 되돌림 */
let rdn=1;try{const v=+localStorage.getItem('daytl.rdn');rdn=[1,2,3].includes(v)?v:1}catch(_){}
const forDays=(n,fn)=>{const keep=sel,out=[];try{for(let i=n-1;i>=0;i--){const d=pd(keep);d.setDate(d.getDate()-i);sel=ymd(d);out.push(fn())}}finally{sel=keep}return out};
/* 영수증 띠: 다이어리 높이에 맞춰 줄 사이에서 자름 */
function a4Pages(srcs){
 const DPI=300/25.4,colW=Math.round(58*DPI),M=Math.round(10*DPI),G=Math.round(6*DPI),CH=Math.round(DIARY[rdi].h*DPI),pieces=[];
 srcs.forEach(src=>{const bk=src._brk||[];let off=0;
  while(off<src.height){let end=Math.min(src.height,off+CH);if(end<src.height){const c=bk.filter(b=>b>off+CH*.3&&b<=end).pop();if(c)end=c}pieces.push({src,off,h:end-off,w:colW,ho:end-off});off=end}});
 const pages=packA4(pieces,M,G);pages._n=pieces.length;return pages}
/* 타임라인·한 일 정리: 다이어리보다 길면 80%까지 줄이고, 더 길면 일정 경계에서 자름 */
function a4Fit(cs,mmW){const DPI=300/25.4,M=Math.round(12*DPI),G=Math.round(8*DPI),TH=Math.round(DIARY[rdi].h*DPI),w0=Math.round(mmW*DPI),pieces=[];let split=0,minS=1;
 cs.forEach(c=>{const k=w0/c.width,full=c.height*k;
  if(full<=TH)pieces.push({src:c,off:0,h:c.height,w:w0,ho:Math.round(full)});
  else if(TH/full>=.8){const s=TH/full;minS=Math.min(minS,s);pieces.push({src:c,off:0,h:c.height,w:Math.round(w0*s),ho:Math.round(full*s)})}
  else{split++;const bk=(c._brk||[]).filter(b=>b>0&&b<c.height),lim=TH/k;let off=0;
   while(off<c.height){let end=Math.min(c.height,off+lim);if(end<c.height){const cut=bk.filter(b=>b>off+lim*.3&&b<=end).pop();if(cut)end=cut}pieces.push({src:c,off,h:end-off,w:w0,ho:Math.round((end-off)*k)});off=end}}});
 const pages=packA4(pieces,M,G);pages._split=split;pages._s=minS;return pages}
/* A4 방향 안내: 인쇄 창이 방향 설정을 무시하는 폰도 있어서 눈에 띄게 */
const oriNote=()=>{const o=$('rzOri');o.title='인쇄 창에서 이 방향을 고르세요';o.hidden=rcz!=='a4';if(rcz==='a4')o.textContent=`${a4Orient==='portrait'?'세로':'가로'}로 인쇄`};
function showReceipt(){
 const dayish=view==='day'||view==='clock',fm=dayish?rcf:'rc',n=dayish?rdn:1,a4=rcz==='a4';
 $('rfmW').hidden=!dayish;$('rdnW').hidden=!dayish;$('rdiW').hidden=!a4;
 const pr=(id,k,v)=>document.querySelectorAll(`#${id} button`).forEach(b=>b.setAttribute('aria-pressed',b.dataset[k]===String(v)));
 pr('rfm','f',fm);pr('rdn','n',n);pr('rsz','z',rcz);pr('rdi','d',rdi);
 $('rcT').textContent=fm==='flow'?'타임라인':fm==='review'?'한 일 정리':'영수증';
 const days=n>1?`${n}일 · `:'';let cvs;
 if(fm!=='rc'){
  /* 실제 인쇄 폭: A4 7.25cm(300dpi), 감열 58→1152px, 80→1728px. 글씨는 논리 폭을 넓혀 14% 작게 */
  const PW=Math.round((a4?300:rcz==='80'?360:240)/.86),OUT=a4?Math.round(72.5*300/25.4):rcz==='80'?1728:1152;
  const cs=forDays(n,()=>(fm==='flow'?drawFlow:drawReview)(PW,OUT/PW));
  if(a4){cvs=a4Fit(cs,72.5);a4Orient=cvs._o;const fit=cvs._split?'긴 날은 나눔':cvs._s<.995?`${Math.floor(cvs._s*100)}%까지 줄임`:'그대로';
   $('rzHint').textContent=`${days}${cvs.length}장 · ${fit} · 점선대로 오리기`}
  else{cvs=cs;$('rzHint').textContent=`${days}${rcz}mm 용지 폭에 맞춤`}}
 else{const W=a4?RW58:rcz==='80'?RW80:RW58,sc=a4?Math.round(58*300/25.4)/RW58:(rcz==='80'?1728:1152)/W;
  const cs=forDays(n,()=>drawReceipt(W,sc));
  if(a4){cvs=a4Pages(cs);a4Orient=cvs._o;$('rzHint').textContent=`${days}${cvs.length}장 · ${DIARY[rdi].h/10}cm씩 나눔 · 점선대로 오리기`}
  else{cvs=cs;$('rzHint').textContent=`${days}${rcz}mm 용지 폭에 맞춤`}}
 $('rcw').classList.toggle('a4',a4);
 $('rcw').innerHTML=cvs.map((c,i)=>`<img src="${c.toDataURL('image/png')}" alt="${$('rcT').textContent} 이미지 ${i+1}">`).join('');
 oriNote()}
$('rdn').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rdn=+b.dataset.n;try{localStorage.setItem('daytl.rdn',rdn)}catch(_){}showReceipt()});
$('rfm').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rcf=b.dataset.f;try{localStorage.setItem('daytl.rcf',rcf)}catch(_){}showReceipt()});
$('rdi').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rdi=b.dataset.d;try{localStorage.setItem('daytl.rdi',rdi)}catch(_){}showReceipt()});
$('rsz').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;rcz=b.dataset.z;try{localStorage.setItem('daytl.rcz2',rcz)}catch(_){}showReceipt()});
/* 영수증은 캔버스라 글꼴이 다 받아진 뒤에 그림 */
const fontReady=()=>{try{return Promise.all(['400','700','800','900'].map(w=>document.fonts.load(`${w} 16px "Pretendard Variable"`,'가A1'))).catch(()=>{})}catch(_){return Promise.resolve()}};
document.addEventListener('click',e=>{if(e.target.closest('.rcb')){$('rcSheet').showModal();fontReady().then(showReceipt)}});
$('rcClose').onclick=()=>$('rcSheet').close();
/* 백업: 서버 없이 파일로 내보내고 가져오기 */
let bkData=null;
const bkInfo=()=>{if($('mgOpen'))0;const n=items.length+inbox.length;$('bkInfo').textContent=`일정·할 일 ${n}개 · 메모 ${Object.keys(memos).length}개`};
document.addEventListener('click',e=>{if(e.target.closest('#mgOpen'))bkShow()});
const slpUI=()=>{document.querySelectorAll('#slpMode [data-sm]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sm===slp.mode));$('slpBed').value=hm(slp.bed);$('slpWake').value=hm(slp.wake)};
$('slpMode').addEventListener('click',e=>{const b=e.target.closest('[data-sm]');if(!b)return;slp.mode=b.dataset.sm;saveSlp();slpUI();render()});
const tv=v=>{const [a,b]=(v||'').split(':').map(Number);return isNaN(a)?null:a*60+(b||0)};
$('slpBed').onchange=e=>{const m=tv(e.target.value);if(m!=null){slp.bed=m;saveSlp();render()}};$('slpWake').onchange=e=>{const m=tv(e.target.value);if(m!=null){slp.wake=m;saveSlp();render()}};
const bkShow=()=>{slpUI();bkInfo();$('bkAsk').hidden=true;$('bkSheet').showModal()};
$('bkClose').onclick=()=>$('bkSheet').close();
/* 처음 안내: 처음 열 때 한 번. 관리에서 다시 볼 수 있음 */
const isApp=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(_){return false}};
const showIntro=()=>{$('inHome').classList.toggle('ok',isApp());$('introSheet').showModal()};
$('inGo').onclick=()=>{try{localStorage.setItem('semsem.intro','1')}catch(_){}$('introSheet').close()};
$('introSheet').addEventListener('close',()=>{try{localStorage.setItem('semsem.intro','1')}catch(_){}});
$('inAgain').onclick=()=>{$('bkSheet').close();showIntro()};
try{if(!localStorage.getItem('semsem.intro'))setTimeout(showIntro,300)}catch(_){}
$('bkOut').onclick=async()=>{
 const d=new Date(),stamp=`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
 const body=JSON.stringify({app:'daytl',v:1,exported:d.toISOString(),items,inbox,memos,cats,series,rest},null,1);
 const name=`semsem-백업-${stamp}.json`,blob=new Blob([body],{type:'application/json'});
 try{const f=new File([blob],name,{type:'application/json'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name});return}}catch(e){if(e&&e.name==='AbortError')return}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);$('bkInfo').textContent=`${name} 저장됨`}catch(_){$('bkInfo').textContent='이 화면에서는 파일 저장이 막혀 있어요. 배포된 앱에서 다시 해 주세요.'}
};
$('bkFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const o=JSON.parse(await f.text());if(o.app!=='daytl'||!Array.isArray(o.items))throw 0;bkData=o;
  $('bkAskT').textContent=`${f.name} · 일정·할 일 ${o.items.length+(o.inbox||[]).length}개`;$('bkAsk').hidden=false}
 catch(_){$('bkAsk').hidden=true;$('bkInfo').textContent='백업 파일이 아니에요. 내보내기로 만든 .json 파일을 골라 주세요.'}};
const bkApply=merge=>{if(!bkData)return;const o=cleanAll(bkData);
 if(merge){const by=(a,b)=>{const m=new Map(a.map(i=>[i.id,i]));b.forEach(i=>m.set(i.id,i));return[...m.values()]};
  items=by(items,o.items);inbox=by(inbox,o.inbox);rest={...rest,...o.rest};{const m=new Map(series.map(x=>[x.sid,x]));o.series.forEach(x=>m.set(x.sid,x));series=[...m.values()]}memos={...memos,...o.memos};
  o.cats.forEach(c=>{if(!cats.some(k=>k.id===c.id))cats.push(c)})}
 else{items=o.items;series=o.series;inbox=o.inbox;memos=o.memos;rest=o.rest;if(o.cats.length)cats=o.cats}
 sample=false;bkData=null;save();render();$('bkAsk').hidden=true;bkInfo();$('bkInfo').textContent+=merge?' · 합쳤어요':' · 바꿨어요'};
$('bkMerge').onclick=()=>bkApply(true);
$('bkReplace').onclick=e=>{if(arm(e.currentTarget,'한 번 더 누르면 바꿔요'))bkApply(false)};
/* 인쇄: 지금 고른 규격의 이미지를 인쇄 전용 영역에 넣고 브라우저 인쇄 창을 엶 */
$('rcPrint').onclick=()=>{let p=$('prt');if(!p){p=document.createElement('div');p.id='prt';document.body.appendChild(p)}
 let ps=$('pgsz');if(!ps){ps=document.createElement('style');ps.id='pgsz';document.head.appendChild(ps)}const land=rcz==='a4'&&a4Orient==='landscape';ps.textContent=`@page{size:A4 ${land?'landscape':'portrait'};margin:0}@media print{#prt img{width:${land?297:210}mm;height:${land?210:297}mm}}`;
 p.className=rcz==='a4'?'':'roll';p.innerHTML=$('rcw').innerHTML;
 try{window.print()}catch(_){}};
$('rcSheet').addEventListener('click',e=>{if(e.target===$('rcSheet'))$('rcSheet').close()});
/* 쉬는 날 도장: 주간·한달의 날짜를 길게 누르면 'DAY OFF' 찍기/지우기 */
let rpT=null,rpXY=null,rpDone=false;
document.addEventListener('pointerdown',e=>{const g=e.target.closest('#vWeek [data-go],#vMonth [data-go],#dsum .stamp');if(!g)return;rpXY=[e.clientX,e.clientY];clearTimeout(rpT);
 rpT=setTimeout(()=>{const k=g.dataset.go||sel;if(rest[k])delete rest[k];else rest[k]=true;rpDone=true;setTimeout(()=>{rpDone=false},600);if(navigator.vibrate)try{navigator.vibrate(12)}catch(_){}save();render()},500)});
['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,()=>clearTimeout(rpT)));
document.addEventListener('pointermove',e=>{if(rpXY&&Math.hypot(e.clientX-rpXY[0],e.clientY-rpXY[1])>10)clearTimeout(rpT)});
document.addEventListener('click',e=>{if(rpDone){rpDone=false;e.stopPropagation();e.preventDefault()}},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#vWeek [data-go],#vMonth [data-go]'))e.preventDefault()});
/* 수면 띠 길게 누르기 = 수면 시간 바로 고치기 */
let slpLP=false,slpTm=null,slpXY=null;
$('tl').addEventListener('pointerdown',e=>{const b=e.target.closest('.slpb,.slbl');if(!b)return;slpXY=[e.clientX,e.clientY];clearTimeout(slpTm);slpTm=setTimeout(()=>{slpLP=true;if(drag){clearTimeout(drag.timer);drag=null}const o=slpOf(sel);slpSc=o.own?'day':'all';slpScUI();$('slpBed2').value=hm(o.bed);$('slpWake2').value=hm(o.wake);$('slpSheet').showModal()},450)});
['pointerup','pointercancel'].forEach(t=>window.addEventListener(t,()=>clearTimeout(slpTm)));
window.addEventListener('pointermove',e=>{if(slpXY&&Math.hypot(e.clientX-slpXY[0],e.clientY-slpXY[1])>10)clearTimeout(slpTm)});
$('slpClose').onclick=()=>$('slpSheet').close();
$('slpSheet').addEventListener('click',e=>{if(e.target===$('slpSheet'))$('slpSheet').close()});
let slpSc='all';const slpScUI=()=>{document.querySelectorAll('#slpScope [data-sc]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sc===slpSc));const d=pd(sel);$('slpDayT').textContent=slpSc==='day'?`${d.getMonth()+1}월 ${d.getDate()}일 하루만 바뀌어요. 다른 날은 그대로예요.`:'매일 기본으로 쓰는 시간이에요.'};
$('slpScope').addEventListener('click',e=>{const b=e.target.closest('[data-sc]');if(b){slpSc=b.dataset.sc;slpScUI()}});
$('slpSave').onclick=()=>{const tv2=v=>{const [a,b]=(v||'').split(':').map(Number);return isNaN(a)?null:a*60+(b||0)};const b=tv2($('slpBed2').value),w=tv2($('slpWake2').value);
 if(slpSc==='day'){slp.days=slp.days||{};slp.days[sel]={bed:b,wake:w}}else{if(b!=null)slp.bed=b;if(w!=null)slp.wake=w;if(slp.days)delete slp.days[sel]}
 saveSlp();$('slpSheet').close();render()};
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(view==='day'){fitH();renderTL()}},150)});
}
/* 오프라인 캐시: 깃헙 페이지(https)에서만 등록 */
if('serviceWorker' in navigator&&location.protocol==='https:'&&location.hostname.endsWith('github.io'))navigator.serviceWorker.register('sw.js').catch(()=>{});
