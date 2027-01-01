/*
 * Keeps a film moving. After full screen goes on or off, the phone's video decoder or YouTube's player can stay "loading" although
 * the next part is already here. This notices it and pushes in small steps: a tiny jump, then the player's own seek, then loading that spot again.
 * A film that you paused, that is still loading for real, or that runs, is left alone.
 */
(() => {
  if (window.__narenFlow || /(^|\.)accounts\.(google|youtube)\.com$/.test(location.hostname)) return; Object.defineProperty(window, '__narenFlow', { value: 1 });
  let film = null, at = -1, since = 0, step = 0, turned = -1e9, runs = 0;
  document.addEventListener('fullscreenchange', () => { turned = performance.now(); }, true);
  const ahead = v => { for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + .1 && v.buffered.end(i) > v.currentTime) return v.buffered.end(i) - v.currentTime; return 0; };
  setInterval(() => {
    const p = document.getElementById('movie_player'), S = window.__narenBg, f = (p && p.querySelector('video')) || (S && S.last) || document.fullscreenElement?.querySelector?.('video'); if (!f) return;
    const now = performance.now(), state = p && p.contains(f) && p.getPlayerState ? p.getPlayerState() : 0, waits = state === 3, wants = !f.ended && f.currentTime > 0 && (!f.paused || waits);
    if (f !== film || !wants || Math.abs(f.currentTime - at) > .08) {
      // It runs, but the player still shows its loading ring: tell it once more that it runs.
      runs = f === film && wants && waits && !f.paused && f.readyState > 2 && !f.seeking ? runs + 1 : 0; if (runs === 5) { f.dispatchEvent(new Event('playing')); runs = 0; }
      if (step && f === film && f.currentTime - at > 1) step = 0; if (f !== film || !wants || !step) { step = 0; since = now; film = f; at = f.currentTime; } else if (f.currentTime > at) { since = now; at = f.currentTime; step = 0; } return;
    }
    const long = now - since, first = now - turned < 8000 ? 600 : 1200, jump = (t, n) => { step = n; if (p && p.seekTo && p.contains(f)) { p.seekTo(t, true); if (p.playVideo) p.playVideo(); } else f.currentTime = t; };
    if (ahead(f) > 1) {
      if (step === 0 && long > first) { step = 1; if (f.paused) f.play().catch(() => {}); else f.currentTime = at + .01; }
      else if (step === 1 && long > first + 1500) jump(at + .05, 2);
      else if (step === 2 && long > first + 4500) jump(Math.max(0, at - 2), 3);
    } else if (step < 3 && long > 10000 && isFinite(f.duration)) jump(at + .05, 3);
  }, 300);
})()
