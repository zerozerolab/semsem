/* semsem — 시작: 모든 파일을 불러온 뒤 실행하는 부분 */
/* 1분마다 지금 시각 선·날짜 바뀜 반영 */
setInterval(() => {
  const t = ymd(new Date());
  /* 한달 그날 창이 열려 있으면 닫은 뒤에(다른 탭 것과 합치면서 줄 번호가 바뀔 수 있어서) */
  if (t !== T && !$('mevSheet')?.open) {
    T = t;
    fcEnd();
    if (genSeries()) save();
    render();
    return;
  }
  renderTop();
  if (view === 'clock' && sel === T) renderClock();
  const n = $('nowl');
  if (n) {
    n.style.top = yAt(nowMin()) + 'px';
    n.firstChild.textContent = hm(nowMin());
  }
}, 20000);
/* 다른 탭에서 저장하면 이 탭도 맞춤. 뒤로 가기로 돌아오거나 탭을 다시 볼 때도 */
addEventListener('storage', e => (e.key === null || TABS[e.key]) && tabPull());
addEventListener('pageshow', e => e.persisted && tabPull());
addEventListener('focus', tabPull);
document.addEventListener('visibilitychange', () => document.hidden || tabPull());
['pointerdown', 'touchstart', 'pointerup', 'touchend', 'touchcancel'].forEach(t =>
  document.addEventListener(
    t,
    () => {
      tabPt = performance.now();
      tabDn = t === 'pointerdown' || t === 'touchstart';
    },
    { capture: true, passive: true }
  )
);
/* 두 손가락 확대 막기(손가락 기기만). 이미 확대돼 있으면(html.zm) 줄일 수 있게 안 막음 */
const zmSet = () => document.documentElement.classList.toggle('zm', zoomed());
window.visualViewport?.addEventListener('resize', zmSet);
zmSet();
['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => navigator.maxTouchPoints > 0 && !zoomed() && e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => e.touches.length > 1 && e.cancelable && !zoomed() && e.preventDefault(), { capture: true, passive: false });
/* 처음 그리기 (index.html 글을 고른 언어로 먼저 바꿈) */
applyLang();
qcSortOnce();
if (genSeries()) save();
render();
/* 글꼴이 늦게 오면 한달 칸의 이름 길이를 다시 맞춤 */
document.fonts?.ready.then(() => view === 'month' && renderMonth());
if (view === 'day') scrollToTime(sel === T ? nowMin() : 540);
/* 저장이 막힌 브라우저면 켤 때 바로 알림 */
try {
  localStorage.setItem('semsem.try', '1');
  localStorage.removeItem('semsem.try');
} catch (_) {
  noSave.add(KEY);
  saveWarn(true);
}
/* 처음 여는 사람에게 안내 */
try {
  if (!localStorage.getItem('semsem.intro')) setTimeout(showIntro, 300);
} catch (_) {}
/* 오프라인 캐시: 깃헙 페이지(https)에서만 등록 */
if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname.endsWith('github.io'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
