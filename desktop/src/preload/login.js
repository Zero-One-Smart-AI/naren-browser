'use strict';
/**
 * Sign-in forms: fills the saved login when the page opens, lists the saved accounts under the field, and offers to save new ones.
 * Runs apart from the page's own scripts. The main process decides which logins belong to this address.
 */
module.exports = ipc => {
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden'; };
  const form = () => { const pw = [...document.querySelectorAll('input[type=password]')].filter(e => seen(e) && !e.disabled); if (pw.length !== 1) return null; const p = pw[0], all = [...(p.form || document).querySelectorAll('input')], u = all.slice(0, all.indexOf(p)).reverse().find(i => /^(text|email|tel|number|)$/.test(i.getAttribute('type') || '') && seen(i)); return { p, u: u || null }; };
  const put = (e, v) => { if (!e || e.readOnly && e.value) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); };
  const fill = l => { const f = form(); if (!f || !l) return; if (l.user) put(f.u, l.user); put(f.p, l.pass); };
  // ---- fill and list ----
  let data = null, key = null, box = null;
  const look = async () => { const f = form(); if (!f) return hide(); if (key === f.p) return; key = f.p; data = await ipc.invoke('web:logins').catch(() => null); if (!data) return; if (data.fill && !f.p.value && (!f.u || !f.u.value || f.u.value === data.fill.user)) fill(data.fill); const a = document.activeElement; if (!data.fill && (a === f.p || a === f.u)) show(a); };
  const hide = () => { if (box) { box.remove(); box = null; } };
  const show = at => {
    hide(); if (!data || (!data.list.length && !data.locked)) return; const r = at.getBoundingClientRect(), host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet();
    sheet.replaceSync('div{font:14px/1.3 system-ui,"Nirmala UI",sans-serif}.b{background:#fff;color:#101a36;border:1px solid #c9d3ee;border-radius:12px;box-shadow:0 10px 30px #1a2b6b40;padding:5px;max-height:240px;overflow:auto}.i{display:flex;gap:10px;align-items:center;padding:8px 11px;border-radius:8px;cursor:pointer}.i:hover{background:#eaf0ff}.i b{font-weight:600;display:block;overflow:hidden;text-overflow:ellipsis}.i span{color:#56628a;font-size:12px}.k{font-size:17px}@media(prefers-color-scheme:dark){.b{background:#151c3a;color:#eaf0ff;border-color:#39457a}.i:hover{background:#263160}.i span{color:#a3b0d8}}'); root.adoptedStyleSheets = [sheet];
    const el = (c, ...k) => { const e = document.createElement(c === 'b' || c === 'span' ? c : 'div'); if (c !== 'b' && c !== 'span') e.className = c; e.append(...k); return e; }, row = (icon, title, sub, go) => { const e = el('i', el('k', icon), el('t', el('b', title), el('span', sub))); e.addEventListener('mousedown', z => { z.preventDefault(); if (z.isTrusted) { hide(); go(); } }); return e; };
    const wrap = document.createElement('div'); wrap.className = 'b';
    if (data.locked) wrap.append(row('🔒', data.text.unlock, 'NareN', () => ipc.send('web:login-unlock'))); for (const l of data.list) wrap.append(row('🔑', l.user || data.text.none, '••••••••', async () => fill(await ipc.invoke('web:login-pick', l.id).catch(() => null)))); root.append(wrap);
    host.popover = 'manual'; const w = Math.min(Math.max(r.width, 230), 380), up = innerHeight - r.bottom < 120 && r.top > 160; for (const [k, v] of Object.entries({ position: 'fixed', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', width: w + 'px', left: Math.max(4, Math.min(r.left, innerWidth - w - 4)) + 'px', top: up ? 'auto' : r.bottom + 4 + 'px', bottom: up ? innerHeight - r.top + 4 + 'px' : 'auto', right: 'auto', opacity: '1' })) host.style.setProperty(k, v, 'important');
    document.documentElement.append(host); host.showPopover(); box = host;
  };
  const near = e => { const f = form(); return f && (e === f.p || e === f.u) ? f : null; };
  addEventListener('focusin', e => { if (near(e.target)) { look(); if (data && key === form()?.p) show(e.target); } else hide(); }, true);
  addEventListener('mousedown', e => { if (near(e.target) && data && !box) show(e.target); }, true); addEventListener('focusout', () => setTimeout(() => { if (!near(document.activeElement)) hide(); }, 60), true);
  addEventListener('input', e => { if (e.isTrusted) hide(); }, true); for (const t of ['scroll', 'resize']) addEventListener(t, hide, { capture: true, passive: true }); addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }, true);
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(look, 150); }; const go = () => { look(); new MutationObserver(l => { if (l.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && n !== box && (n.matches('input') || n.querySelector?.('input[type=password]'))) || m.type === 'attributes')) later(); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type'] }); }; document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go(); addEventListener('load', later);
  ipc.on('web:logins-changed', () => { key = null; later(); });
  if (window.top !== window) return;
  // ---- offer to save. What the person typed is noted before the page's own code can scramble it. ----
  let sent = '', snap = null;
  const read = root => { const pw = [...(root || document).querySelectorAll('input[type=password]')].filter(i => i.value); if (!pw.length || pw.length > 3) return null; const p = pw.at(-1), all = [...((p.form || document).querySelectorAll('input'))]; const u = all.slice(0, all.indexOf(pw[0])).reverse().find(i => /^(text|email|tel|number)$/.test(i.type) && i.value); return { user: u?.value || '', pass: p.value, at: Date.now() }; };
  const send = v => { if (!v) return; const k = v.user + '\0' + v.pass; if (k === sent) return; sent = k; ipc.send('web:login', { user: v.user, pass: v.pass }); }, fresh = () => snap && Date.now() - snap.at < 8000 ? snap : null;
  const note = e => { if (e.isTrusted && (e.type !== 'keydown' || e.key === 'Enter')) snap = read(e.target?.form) || read() || snap; };
  addEventListener('pointerdown', note, true); addEventListener('keydown', note, true);
  addEventListener('submit', e => { const now = read(e.target); if (now) send(fresh() || now); }, true);
  addEventListener('click', e => { const b = e.isTrusted && e.target.closest?.('button,input[type=submit],[role=button]'); if (b && !b.form) send(fresh()); }, true);
  addEventListener('keydown', e => { if (e.isTrusted && e.key === 'Enter' && e.target?.type === 'password' && !e.target.form) send(read()); }, true);
  addEventListener('pagehide', () => { if (document.querySelector('input[type=password]')) send(fresh()); }); // forms sent by the page's own code raise no submit event
};
