import { h, t, icon, applyTheme, localise, err, btn } from './common.js';
export * from './common.js';
export const call = (m, ...a) => naren.call(m, ...a);
export let S = null, info = null;
const fns = []; export const onSettings = f => fns.push(f);
export async function start() { info = await call('init'); S = info.settings; applyTheme(S); localise(); naren.onSettings(s => { const lang = S.language !== s.language; S = s; applyTheme(s); if (lang) return location.reload(); fns.forEach(f => f(s)); }); document.body.hidden = false; return info; }
export async function set(k, v) { try { S = await call('set', k, v); applyTheme(S); return true; } catch (e) { toast(err(e)); return false; } }
let tt; export function toast(s) { document.querySelector('.toast')?.remove(); const e = h('div.toast', { role: 'status' }, t(s)); document.body.append(e); clearTimeout(tt); tt = setTimeout(() => e.remove(), 4000); }
export const act = (f, ok) => async e => { const b = e?.currentTarget; if (b) b.disabled = true; try { const r = await f(e); if (ok && r !== null && r !== false) toast(ok); return r; } catch (x) { toast(err(x)); } finally { if (b) b.disabled = false; } };
/** Small form dialog. fields: [{name,label,type,value,options}] → object or null */
export function dialog(title, fields, { ok = 'Save', detail } = {}) {
  return new Promise(res => { const f = h('form', { method: 'dialog' }, h('h3', t(title)), detail && h('p.dim', t(detail)), fields.map(x => h('label.field', h('span', t(x.label)), x.type === 'select' ? h('select', { name: x.name }, x.options.map(o => h('option', { value: o[0], selected: o[0] === x.value }, o[1]))) : h(x.type === 'textarea' ? 'textarea' : 'input', { name: x.name, ...(x.type === 'textarea' ? { rows: 5 } : { type: x.type || 'text' }), value: x.value ?? '', autocomplete: 'off' }))), h('div.row.end', btn('Cancel', () => { d.close(); }), h('button.primary', { type: 'submit', value: 'ok' }, t(ok))));
    const d = h('dialog', f); document.body.append(d); d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? Object.fromEntries(new FormData(f)) : null; d.remove(); res(v); }); d.showModal(); f.querySelector('input,textarea,select')?.focus(); });
}
export const confirmBox = (title, detail, ok = 'Continue') => dialog(title, [], { ok, detail }).then(v => v !== null);
export function header(ic, title, ...actions) { return h('header.top', h('div.ttl', icon(ic, 24), h('h1', t(title))), h('div.row', actions)); }
export const sw = (on, onchange, label) => h('input.switch', { type: 'checkbox', role: 'switch', checked: !!on, 'aria-label': t(label || ''), onchange: async e => { const b = e.target; const r = await onchange(b.checked); if (r === false) b.checked = !b.checked; } });
