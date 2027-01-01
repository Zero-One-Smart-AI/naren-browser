/*
 * The extra buttons on top of a video, inside its picture: sound, volume, speed, audio only, small window.
 * Put into a page once, when it has a big video. A tap on the video shows them, like the player's own buttons.
 * Tells the app only "vol 0-100", "mini" and "audio 0/1"; the app listens only right after a finger touched the page.
 */
((T, audio, sys) => {
  const S = window.__narenBg || (window.__narenBg = {}); if (S.ui && S.ui.isConnected) return; if (!document.body) return;
  const yt = /(^|\.)youtube\.com$/.test(location.hostname), tell = m => { try { window.narenPlayer.postMessage(m); } catch {} };
  const film = () => { const l = [...document.querySelectorAll('video')].filter(v => v.readyState > 0 && v.getBoundingClientRect().width > innerWidth * .6 && !(v.duration < 15)); return l.sort((a, b) => a.paused - b.paused || b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; };
  const tube = v => { const p = document.getElementById('movie_player'); return p && p.contains(v) ? p : null; }, silent = v => v.muted || !v.volume;
  const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), css = new CSSStyleSheet(), pic = new CSSStyleSheet(); let hideAt = 0, frame = 0;
  css.replaceSync(':host{all:initial;position:fixed!important;left:0;top:0;z-index:2147483646!important;display:none;touch-action:none}.b{display:flex;align-items:center;height:40px;margin:6px;padding:0 4px;border-radius:20px;background:rgba(0,0,0,.55);color:#fff;font:600 13px system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}button{all:unset;box-sizing:border-box;min-width:36px;height:40px;display:grid;place-items:center;text-align:center}button:active{opacity:.6}button.on{color:#7fb0ff}svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}input{width:clamp(38px,calc(100vw - 324px),68px);height:40px;margin:0 6px 0 2px;accent-color:#fff}.n{display:none;margin:2px 14px;font:500 12px system-ui,sans-serif;color:#fff;opacity:.85;text-shadow:0 1px 3px #000}.n.on{display:block}');
  root.adoptedStyleSheets = [css]; pic.replaceSync('video[data-naren-audio]:not([data-naren-mini]){opacity:0!important}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, pic];
  const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; };
  const LOUD = 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', MUTE = 'M4 9h4l5-4v14l-5-4H4zM16.500 9.500l5 5M21.500 9.500l-5 5', NOTE = 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', MINI = 'M3 5h18v14H3zM12 12h6.500v4.500H12z', OVER = 'M12 5V2L7.500 5.500 12 9V6.500a6 6 0 1 1-6 6';
  const bar = document.createElement('div'); bar.className = 'b'; const note = document.createElement('div'); note.className = 'n'; note.textContent = T.note;
  const but = (label, inner, go) => { const b = document.createElement('button'); b.setAttribute('aria-label', label); b.append(inner); b.onclick = () => { const v = film(); if (v) go(v); wake(); }; bar.append(b); return b; };
  const quiet = (v, on) => { const p = tube(v); if (p && p.mute) on ? p.mute() : p.unMute(); v.muted = on; if (!on && !v.volume) v.volume = 1; draw(); };
  const mute = but(T.mute, svg(LOUD), v => quiet(v, !silent(v)));
  const vol = document.createElement('input'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = sys; vol.setAttribute('aria-label', T.vol); let drag = 0; bar.append(vol);
  vol.oninput = () => { drag = performance.now(); tell('vol ' + vol.value); const v = film(); if (v && +vol.value > 0 && silent(v)) quiet(v, false); wake(); };
  const R = [1, 1.25, 1.5, 1.75, 2, .5, .75], rate = but(T.speed, '1×', v => { const r = R[(R.indexOf(v.playbackRate) + 1) % R.length], p = tube(v); if (p && p.setPlaybackRate) p.setPlaybackRate(r); v.playbackRate = r; draw(); });
  but(T.over, svg(OVER), v => { const p = tube(v); if (p && p.seekTo) p.seekTo(0, true); else v.currentTime = 0; v.play().catch(() => {}); });
  const only = but(T.audio, svg(NOTE), () => S.sound(!S.audio)); but(T.mini, svg(MINI), () => { if (S.audio) S.sound(false); tell('mini'); });
  root.append(bar, note); let icon = '';
  const draw = () => { const v = film(); if (!v) return; const m = silent(v) || +vol.value === 0; if (icon !== (icon = m ? MUTE : LOUD)) mute.replaceChildren(svg(icon)); rate.textContent = v.playbackRate + '×'; only.classList.toggle('on', !!S.audio); note.classList.toggle('on', !!S.audio); };
  /** Audio only: the picture goes dark and YouTube is asked for its smallest picture, so that less is loaded. */
  const dark = () => { const v = film(); for (const x of document.querySelectorAll('video[data-naren-audio]')) if (x !== v || !S.audio) x.removeAttribute('data-naren-audio'); if (v && S.audio && !v.hasAttribute('data-naren-audio')) { v.setAttribute('data-naren-audio', ''); small(v, true); } };
  const small = (v, on) => { const p = tube(v); try { if (p && p.setPlaybackQualityRange) on ? p.setPlaybackQualityRange('tiny', 'tiny') : p.setPlaybackQualityRange('auto', 'auto'); } catch {} };
  S.sound = on => { S.audio = on; const v = film(); if (v && !on) small(v, false); dark(); draw(); tell('audio ' + (on ? 1 : 0)); };
  /** Once a second from the app: the phone's volume, which the keys at the side change too. */
  S.tick = n => { if (performance.now() - drag > 1500) vol.value = n; if (S.audio) dark(); if (host.style.display === 'block') draw(); };
  let held = null, look = 0; const follow = () => { if (!held || !held.isConnected || performance.now() > look) { held = film(); look = performance.now() + 300; } const v = held, q = v && v.getBoundingClientRect(); if (!v || performance.now() > hideAt || document.fullscreenElement || v.hasAttribute('data-naren-mini') || q.bottom < 60 || q.top > innerHeight - 40 || location.pathname.startsWith('/shorts')) { host.style.display = 'none'; frame = 0; return; } host.style.transform = `translate(${Math.round(q.left)}px,${Math.round(Math.max(q.top, 0))}px)`; host.style.display = 'block'; frame = requestAnimationFrame(follow); };
  const wake = () => { hideAt = performance.now() + 4000; if (!frame) { draw(); follow(); } };
  for (const e of ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'dblclick']) host.addEventListener(e, x => x.stopPropagation(), { passive: true });
  addEventListener('pointerup', e => { if (e.composedPath().includes(host)) return; const v = film(); if (!v) return; const q = v.getBoundingClientRect(); if (e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom) wake(); }, true);
  document.body.append(host); S.ui = host; S.audio = yt && audio; dark(); draw(); wake();
})
