'use strict';
/**
 * Helps on YouTube without touching what YouTube sends. Runs inside the page, on desktop and Android alike.
 * YouTube checks its own player data and refuses the whole video ("Something went wrong", 282054944) when a browser has changed it.
 * So nothing in there is changed. What it does: an advert that starts is silenced, hidden and wound to its end at once; promoted boxes
 * around the video are hidden; "Skip" is pressed as soon as YouTube offers it; it also offers "Start over" and goes on where a long video stopped. If YouTube still refuses a video, the page is opened
 * once more with nothing of this active except "Start over". Must stay self-contained: it is sent to the page as text.
 */
module.exports = function youtube(report, began, help) {
  const tell = n => { try { report && report(n); } catch {} }, st = window.setTimeout, PLAIN = 'naren-plain-2'; let calm = false; try { const at = +localStorage.getItem(PLAIN); if (at && Date.now() - at < 864e5) calm = true; } catch {}
  // calm: after a refusal the page's own boxes are left as they are. Adverts are wound on all the same, as that changes nothing YouTube checks in its data.
  if (help) try { const s = new CSSStyleSheet(); s.replaceSync((calm ? '' : 'ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-promoted-video-renderer,ytd-banner-promo-renderer,ytd-statement-banner-renderer,ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],#masthead-ad,ytm-promoted-sparkles-web-renderer,ytm-companion-slot,ad-slot-renderer,ytmusic-mealbar-promo-renderer,ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer){display:none!important}') + '.html5-video-player.naren-ad video{opacity:0!important}.html5-video-player.naren-ad :is(.ytp-ad-player-overlay,.ytp-ad-player-overlay-layout,.ytp-ad-text-overlay,.ytp-ad-image-overlay,.video-ads){opacity:0!important}.html5-video-player.naren-ad::after{content:"Skipping the ad…  विज्ञापन हट रहा है…";position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:16px;color:#fff;font:500 16px system-ui,sans-serif;z-index:60;pointer-events:none}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; } catch {}
  // YouTube's own refusal on the screen: once, open the same video again the plain way, and stay with that for a day.
  let said = 0; const refused = () => { const e = document.querySelector('yt-playability-error-supported-renderers,.ytp-error,ytm-player-error-message-renderer,.player-error,#error-screen'); if (!e || !/282054944/.test(e.textContent) || !e.getClientRects().length) { said = 0; return; } if (++said === 3 && !calm) { try { localStorage.setItem(PLAIN, Date.now()); } catch { return; } location.reload(); } };
  let pressed = null, stuck = 0, retried = '', shown = '', opened = 0, started = false;
  // How long each video took from opening to playing, for the Performance page.
  const watch = () => { const p = document.getElementById('movie_player'), v = p && p.querySelector('video'), id = p && p.getVideoData && p.getVideoData().video_id; if (!v || !id) return; if (id !== shown) { opened = shown ? performance.now() : 0; shown = id; started = false; } if (!started && !v.paused && v.readyState > 2 && v.currentTime > 0 && !p.classList.contains('ad-showing')) { started = true; if (began) began(performance.now() - opened); } };
  const unstick = () => {
    const p = document.getElementById('movie_player'), v = p && p.querySelector('video'); if (!p || !v || !p.getPlayerStateObject || !p.loadVideoById || document.hidden) { stuck = 0; return; }
    const id = p.getVideoData && p.getVideoData().video_id, waiting = p.getPlayerStateObject().isBuffering && v.buffered.length === 0; if (!waiting || !id || retried === id || started) { stuck = 0; return; } // never once it has played: a reload would start it over
    if (++stuck >= 40) { stuck = 0; retried = id; p.loadVideoById(id, +(new URLSearchParams(location.search).get('t') || '').replace(/\D/g, '') || (p.getCurrentTime && p.getCurrentTime()) || 0); }
  };
  // Long videos go on where you stopped, with a button to start over; and a start-over button in the player.
  const hindi = () => /^hi/.test((document.documentElement && document.documentElement.lang) || ''), KEY = 'naren-at'; let memo = null, pill = null, asked = '', kept = 0;
  const places = () => { if (!memo) try { memo = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { memo = {}; } return memo; };
  const over = () => { const p = document.getElementById('movie_player'), v = p && p.querySelector('video'); if (!v) return; if (p.seekTo) p.seekTo(0, true); else v.currentTime = 0; v.play().catch(() => {}); drop(); }, drop = () => { if (pill) { pill.remove(); pill = null; } };
  const offer = v => { drop(); const q = v.getBoundingClientRect(), b = pill = document.createElement('button'); b.type = 'button'; b.id = 'naren-over'; b.textContent = '↺ ' + (hindi() ? 'शुरू से चलाएँ' : 'Start over'); b.style.cssText = `all:initial;position:fixed;z-index:2147483645;left:${Math.max(q.left, 0) + 14}px;top:${Math.max(60, Math.max(q.top, 0) + q.height * .3)}px;padding:10px 16px;border-radius:22px;background:rgba(10,15,33,.88);color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 18px #0007`; for (const e of ['pointerdown', 'touchstart', 'mousedown']) b.addEventListener(e, x => x.stopPropagation(), { passive: true }); b.addEventListener('click', e => { e.stopPropagation(); over(); }); (document.fullscreenElement || document.body).append(b); st(() => { if (pill === b) drop(); }, 9000); };
  const resume = () => {
    const p = document.getElementById('movie_player'), v = p && p.querySelector('video'), id = p && p.getVideoData && p.getVideoData().video_id; if (!id || p.classList.contains('ad-showing') || location.pathname.startsWith('/shorts')) return;
    const c = p.querySelector('.ytp-left-controls'); if (c && !c.querySelector('.naren-over')) { const b = document.createElement('button'), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), d = document.createElementNS('http://www.w3.org/2000/svg', 'path'); b.className = 'ytp-button naren-over'; b.title = hindi() ? 'शुरू से चलाएँ' : 'Start over'; b.setAttribute('aria-label', b.title); s.setAttribute('viewBox', '0 0 36 36'); s.setAttribute('width', '100%'); s.setAttribute('height', '100%'); d.setAttribute('d', 'M18 9.500V6l-6 5 6 5v-3.500a6.500 6.500 0 1 1-6.500 6.500H8.500A9.500 9.500 0 1 0 18 9.500z'); d.setAttribute('fill', '#fff'); s.append(d); b.append(s); b.addEventListener('click', over); const n = c.querySelector('.ytp-next-button,.ytp-play-button'); n ? n.after(b) : c.append(b); }
    if (!started || id !== shown || !(v.duration > 0) || !isFinite(v.duration)) return; const m = places();
    if (asked !== id) { asked = id; const at = m[id] && m[id][0]; if (v.currentTime < 5 && at > 30 && at < v.duration * .95 && v.duration >= 600 && !/[?&](t|start)=/.test(location.search)) { if (p.seekTo) p.seekTo(at, true); else v.currentTime = at; offer(v); } else if (v.currentTime > 20) offer(v); return; }
    if (v.duration >= 600 && !v.paused && performance.now() - kept > 5000) { kept = performance.now(); m[id] = [Math.floor(v.currentTime), Date.now()]; const l = Object.keys(m); if (l.length > 60) delete m[l.reduce((a, b) => m[a][1] < m[b][1] ? a : b)]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} }
  };
  // An advert in the player: silent, hidden, at its end. The film itself is never touched: its length is the one the player names.
  let winding = null, was = null; const over1 = () => { if (!winding) return; const [p, v] = winding; winding = null; p.classList.remove('naren-ad'); v.muted = was.muted; v.playbackRate = was.rate; };
  // The player with an advert in it: by its mark, or, should YouTube rename that, by what the player says together with the advert's own line on the screen.
  const playing = () => document.querySelector('.html5-video-player.ad-showing,.html5-video-player.ad-interrupting') || [...document.querySelectorAll('.html5-video-player')].find(p => typeof p.getAdState === 'function' && p.getAdState() > 0 && [...p.querySelectorAll('[class*="ad-player-overlay"],[class*="ad-badge"],[class*="ad-preview"],[class*="skip-ad-button"]')].some(x => x.getClientRects().length));
  const advert = () => {
    if (!help) return; const p = playing(), v = p && p.querySelector('video');
    if (!v || (v.duration > 0 && typeof p.getDuration === 'function' && p.getDuration() > 0 && Math.abs(v.duration - p.getDuration()) < 1.5 && (!p.getAdState || p.getAdState() < 0))) return over1();
    if (!winding || winding[1] !== v) { over1(); winding = [p, v]; was = { muted: v.muted, rate: v.playbackRate }; tell(1); }
    if (!p.classList.contains('naren-ad')) p.classList.add('naren-ad'); // YouTube can write its own list of names over it
    v.muted = true; if (v.duration > 0 && isFinite(v.duration)) { if (v.currentTime < v.duration - .15) { try { v.currentTime = v.duration - .05; } catch {} } if (v.playbackRate < 16) try { v.playbackRate = 16; } catch {} } if (v.paused && v.readyState > 1 && !v.ended) v.play().catch(() => {});
    const b = [...p.querySelectorAll('.ytp-skip-ad-button,.ytp-ad-skip-button-modern,.ytp-ad-skip-button')].find(x => x.getClientRects().length && !x.disabled); if (b && b !== pressed) { pressed = b; b.click(); }
  };
  // At once, not at the next look: the player marks itself, and the advert's length becomes known.
  const seen = new WeakSet(), follow = () => { const p = document.getElementById('movie_player'); if (!p || seen.has(p)) return; seen.add(p); new MutationObserver(() => { try { advert(); } catch {} }).observe(p, { attributes: true, attributeFilter: ['class'] }); };
  if (help) for (const e of ['loadedmetadata', 'durationchange', 'playing']) document.addEventListener(e, () => { try { follow(); advert(); } catch {} }, true);
  setInterval(() => {
    try { refused(); } catch {}
    try { advert(); } catch {}
    try { watch(); unstick(); resume(); } catch {}
  }, 250);
};
