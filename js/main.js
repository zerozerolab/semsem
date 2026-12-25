/* semsem — 시작: 모든 파일을 불러온 뒤 실행하는 부분 */
/* 1분마다 지금 시각 선·날짜 바뀜 반영 */
setInterval(() => {
  const t = ymd(new Date());
  if (t !== T) {
    T = t;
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
/* 처음 그리기 (index.html 글을 고른 언어로 먼저 바꿈) */
applyLang();
if (genSeries()) save();
render();
if (view === 'day') scrollToTime(sel === T ? nowMin() : 540);
/* 날씨: 위치 허용한 적 있으면 하루 한 번 받기. 앱으로 돌아오면 지금 기온 다시 그림 */
wxRefresh();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  wxRefresh();
  if (view === 'day') renderSum();
});
/* 처음 여는 사람에게 안내 */
try {
  if (!localStorage.getItem('semsem.intro')) setTimeout(showIntro, 300);
} catch (_) {}
/* 오프라인 캐시: 깃헙 페이지(https)에서만 등록 */
if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname.endsWith('github.io'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
