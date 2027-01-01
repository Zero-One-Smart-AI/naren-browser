'use strict';
// NareN Shield: every number it reports is a request it really cancelled.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { getDomain, getHostname } = require('tldts');

const TYPES = { mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font', object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'csp_report', media: 'media', webSocket: 'websocket', other: 'other' };
const LISTS = {
  ads: 'https://easylist.to/easylist/easylist.txt',
  trackers: 'https://easylist.to/easylist/easyprivacy.txt',
  notices: 'https://secure.fanboy.co.nz/fanboy-cookiemonster.txt',
  threats: 'https://raw.githubusercontent.com/phishdestroy/destroylist/main/list.txt',
};
const REC = 6; // bytes of SHA-256 kept for each dangerous host
const digest = h => crypto.createHash('sha256').update(h).digest().subarray(0, REC);

class Shield {
  constructor(assetDir, dataDir) { this.assetDir = assetDir; this.dataDir = dataDir; this.ads = this.trackers = null; this.threats = Buffer.alloc(0); this.updated = 0; this.seen = new Map(); }
  load() {
    const pick = f => { const u = path.join(this.dataDir, f); return fs.existsSync(u) ? u : path.join(this.assetDir, f); };
    const engine = f => {
      for (const p of [pick(f), path.join(this.assetDir, f)]) {
        try { return FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(p))); } catch (e) { console.error('filter engine', p, e.message); }
      }
      return null;
    };
    this.seen.clear(); this.ads = engine('ads.bin'); this.trackers = engine('trackers.bin'); this.notices = engine('notices.bin');
    try { this.threats = fs.readFileSync(pick('threats.bin')); } catch {}
    try { this.updated = fs.statSync(pick('ads.bin')).mtimeMs; } catch {}
  }
  get info() { return { threats: this.threats.length / REC, ads: !!this.ads, trackers: !!this.trackers, updated: this.updated }; }
  /** Which protection, if any, wants this request stopped. */
  match(details, sourceUrl, s) {
    const type = TYPES[details.resourceType] || 'other';
    if (type === 'main_frame') return null;
    const r = Request.fromRawDetails({ url: details.url, type, sourceUrl });
    for (const [kind, on] of [['ads', s.blockAds], ['trackers', s.blockTrackers], ['notices', s.blockNotices]]) {
      if (!on || !this[kind]) continue;
      const m = this[kind].match(r);
      if (m.redirect) return { kind, redirect: m.redirect.dataUrl };
      if (m.match) return { kind };
    }
    return null;
  }
  cosmetics(url, dom, s) {
    const hostname = getHostname(url) || '', domain = getDomain(url) || '';
    return [s.blockAds && this.ads, s.blockNotices && this.notices].filter(Boolean).map(e => { try { return e.getCosmeticsFilters({ url, hostname, domain, ...dom, getInjectionRules: false, getExtendedRules: false }).styles || ''; } catch { return ''; } }).join('\n');
  }
  /** Host or any parent domain on the threat list. Checked on this device; the address is never sent anywhere. */
  isThreat(url) {
    const host = (getHostname(url) || '').toLowerCase(), known = this.seen.get(host); if (known !== undefined) return known; const bad = this.lookup(url); if (this.seen.size > 5000) this.seen.clear(); this.seen.set(host, bad); return bad;
  }
  lookup(url) {
    let h = (getHostname(url) || '').toLowerCase(); const dom = getDomain(url) || h;
    if (h.startsWith('www.')) h = h.slice(4);
    while (h) { if (this.has(h)) return true; if (h === dom || !h.includes('.')) return false; h = h.slice(h.indexOf('.') + 1); }
    return false;
  }
  has(host) {
    const d = digest(host), b = this.threats; let lo = 0, hi = b.length / REC - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1, c = d.compare(b, m * REC, m * REC + REC); if (!c) return true; if (c > 0) lo = m + 1; else hi = m - 1; }
    return false;
  }
  /** Fetch fresh lists, compile them off the main thread, then swap in. */
  async update(fetcher, workerFile) {
    const texts = {};
    for (const [k, u] of Object.entries(LISTS)) {
      if (k === 'notices') { try { const r = await fetcher(u); if (r.ok) texts[k] = await r.text(); } catch {} continue; } // helpful, not vital
      const r = await fetcher(u); if (!r.ok) throw new Error(`${k}: HTTP ${r.status}`);
      const t = await r.text(); if (t.length < 100000) throw new Error(`${k}: list looks truncated`);
      texts[k] = t;
    }
    await new Promise((ok, no) => {
      const w = new Worker(workerFile, { workerData: { texts, out: this.dataDir } });
      w.once('error', no); w.once('exit', c => c ? no(new Error('list compiler failed')) : ok());
    });
    this.load();
  }
}
/** Compile raw lists to the on-disk format. Used by the worker and by the build script. */
function compile(texts, out) {
  fs.mkdirSync(out, { recursive: true });
  const put = (f, b) => { fs.writeFileSync(path.join(out, f + '.tmp'), b); fs.renameSync(path.join(out, f + '.tmp'), path.join(out, f)); };
  put('ads.bin', FiltersEngine.parse(texts.ads, { enableCompression: true }).serialize());
  put('trackers.bin', FiltersEngine.parse(texts.trackers, { enableCompression: true, loadCosmeticFilters: false }).serialize());
  if (texts.notices) put('notices.bin', FiltersEngine.parse(texts.notices, { enableCompression: true }).serialize());
  // Never let a list entry block a whole hosting platform or a site people depend on.
  const SAFE = new Set(['naren.pro', 'google.com', 'github.com', 'github.io', 'vercel.app', 'netlify.app', 'pages.dev', 'web.app', 'firebaseapp.com', 'blogspot.com', 'wordpress.com', 'gov.in', 'nic.in', 'microsoft.com', 'apple.com', 'youtube.com', 'whatsapp.com', 'facebook.com', 'sbi.co.in', 'wikipedia.org']);
  const hosts = new Set(texts.threats.split('\n').map(x => x.trim().toLowerCase().replace(/^www\./, '')).filter(x => /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(x) && !SAFE.has(x)));
  const recs = [...hosts].map(digest).sort(Buffer.compare);
  put('threats.bin', Buffer.concat(recs));
  return { threats: recs.length };
}
module.exports = { Shield, compile, LISTS, getDomain, getHostname };
