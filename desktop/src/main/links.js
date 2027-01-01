'use strict';
// Clean addresses: tracking tags off, "click counter" pages skipped, Google AMP copies swapped for the real article.
const TAGS = /^(utm_\w+|fbclid|gclid|gclsrc|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|igsh|mc_eid|mkt_tok|_hsenc|_hsmi|__hssc|__hstc|__hsfp|hsctatracking|oly_enc_id|oly_anon_id|vero_id|wickedid|s_cid|ml_subscriber(_hash)?|rb_clickid|_openstat|srsltid)$/i;
const HOPS = [[/^(l|lm)\.(facebook|instagram|messenger)\.com$/, /^\/(l\.php)?$/, ['u']], [/^(www\.)?google\.(com|co\.in)$/, /^\/url$/, ['q', 'url']], [/^(www\.)?youtube\.com$/, /^\/redirect$/, ['q']], [/^out\.reddit\.com$/, /./, ['url']], [/^t\.umblr\.com$/, /^\/redirect$/, ['z']], [/^(www\.)?linkedin\.com$/, /^\/redir\/redirect$/, ['url']], [/^steamcommunity\.com$/, /^\/linkfilter/, ['url', 'u']]];
/** The clean address, or the same string when there is nothing to clean. */
function clean(raw) {
  let u; try { u = new URL(raw); } catch { return raw; } if (!/^https?:$/.test(u.protocol)) return raw;
  for (let i = 0; i < 3; i++) {
    let to = null; const h = u.hostname;
    for (const [host, path, keys] of HOPS) if (host.test(h) && path.test(u.pathname)) for (const k of keys) { const v = u.searchParams.get(k); if (v && /^https?:\/\//i.test(v)) { to = v; break; } }
    const amp = /^(www\.)?google\.[a-z.]+$/.test(h) && /^\/amp\/(s\/)?(.+)/.exec(u.pathname) || /\.cdn\.ampproject\.org$/.test(h) && /^\/[acv]\/(s\/)?(.+)/.exec(u.pathname); if (amp && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(amp[2])) to = `http${amp[1] ? 's' : ''}://${amp[2]}${u.search}`;
    if (!to) break; try { const n = new URL(to); if (!/^https?:$/.test(n.protocol)) break; u = n; raw = n.href; } catch { break; }
  }
  const yt = /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname), drop = [...new Set(u.searchParams.keys())].filter(k => TAGS.test(k) || (yt && (k === 'si' || k === 'pp')));
  if (!drop.length) return raw;
  // Edit the text, not the parsed form, so the rest of the address stays byte for byte the same.
  const [base, hash] = [u.href.split('#')[0], u.hash], [path, q] = [base.split('?')[0], base.slice(base.indexOf('?') + 1)], keep = q.split('&').filter(p => { try { return !drop.includes(decodeURIComponent(p.split('=')[0].replace(/\+/g, ' '))); } catch { return true; } });
  return path + (keep.length ? '?' + keep.join('&') : '') + hash;
}
module.exports = { clean };
