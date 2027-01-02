'use strict';
const ENGINES = {
  google: { name: 'Google', url: 'https://www.google.com/search?q=%s', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&q=%s' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s', suggest: 'https://duckduckgo.com/ac/?type=list&q=%s' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s', suggest: 'https://api.bing.com/osjson.aspx?query=%s' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s', suggest: 'https://search.brave.com/api/suggest?q=%s' },
  startpage: { name: 'Startpage', url: 'https://www.startpage.com/sp/search?query=%s' },
  ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
  wikipedia: { name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
};
const SETTINGS = {
  // appearance
  theme: 'auto', language: 'en', accent: 'royal', tabLayout: 'horizontal', bookmarksBar: true, largeText: false, highContrast: false,
  reduceMotion: false, background: 'mix', windowLooks: true, tabColours: true, customBackground: '', toolbar: ['home', 'reader', 'screenshot', 'downloads', 'ai'], defaultZoom: 100,
  // start
  startup: 'restore', homepage: 'naren://newtab/',
  // search
  engine: 'google', customEngine: '', suggestOnline: false,
  // shield
  shield: true, blockAds: true, youtubeAds: true, miniPlayer: true, blockNotices: true, cleanLinks: true, blockTrackers: true, httpsFirst: true, threatProtection: true, blockThirdPartyCookies: true,
  fingerprint: true, blockPopups: true, blockRedirects: true, gpc: true, dns: 'automatic', dnsCustom: '', siteShieldOff: {}, forgetSites: {}, noScript: {}, forgetAll: false,
  autoDelete: 'never', clearOnExit: false, privateLock: false,
  // performance
  preconnect: true, sleepTabs: true, sleepMinutes: 30, lowMemory: false, batterySaver: 'auto', dataSaver: false, hardwareAcceleration: true,
  // downloads
  downloadDir: '', askDownload: false,
  // passwords
  staySignedIn: true, signOutOk: false, offerPasswords: true, autofillPasswords: true,
  // ai
  aiEnabled: false, aiProvider: 'gemini', aiModel: '', aiBase: '', aiVoice: false,
  // new tab
  nt: { clock: true, weather: false, city: '', lat: null, lon: null, sites: true, quote: true, notes: true, todo: true, calc: true, calendar: true, stats: true, news: false, newsUrl: 'https://feeds.bbci.co.uk/hindi/rss.xml' },
  shortcuts: [
    { title: 'NareN.pro', url: 'https://naren.pro/' }, { title: 'DIKSHA', url: 'https://diksha.gov.in/' }, { title: 'NCERT', url: 'https://ncert.nic.in/' },
    { title: 'CBSE', url: 'https://www.cbse.gov.in/' }, { title: 'KVS', url: 'https://kvsangathan.nic.in/' }, { title: 'SWAYAM', url: 'https://swayam.gov.in/' },
  ],
  // education
  edu: { active: false, role: 'student', name: '', restrict: true, pin: '', focus: 25, rest: 5,
    allow: ['naren.pro', 'cbse.gov.in', 'cbse.nic.in', 'cbseacademic.nic.in', 'ncert.nic.in', 'kvsangathan.nic.in', 'diksha.gov.in', 'swayam.gov.in', 'swayamprabha.gov.in', 'epathshala.nic.in', 'ndl.iitkgp.ac.in', 'wikipedia.org', 'khanacademy.org', 'education.gov.in', 'python.org', 'scratch.mit.edu', 'geogebra.org', 'phet.colorado.edu', 'classroom.google.com', 'meet.google.com', 'accounts.google.com', 'docs.google.com', 'drive.google.com'] },
  gestures: true, updates: true, spellcheck: true,
};
// Global (all profiles, private and guest included) so a child cannot step around it by switching profile.
const GLOBAL = {
  profiles: [{ id: 'default', name: 'Me', color: '#2f5bff' }], lastProfile: 'default',
  family: { on: false, pin: '', safeSearch: true, familyDns: true, blocked: [], from: '', to: '' },
  update: { lastCheck: 0, skipped: '' }, listsUpdated: 0, deviceId: '', deviceName: '', bounds: null, sync: { folder: '', key: '', last: 0, history: false, passwords: true },
};
const ACCENTS = ['royal', 'indigo', 'violet', 'magenta', 'rose', 'red', 'orange', 'amber', 'lime', 'emerald', 'teal', 'cyan', 'graphite'];
const SYNCED = ['theme', 'language', 'accent', 'tabLayout', 'bookmarksBar', 'engine', 'customEngine', 'shortcuts', 'background', 'toolbar', 'homepage', 'startup'];
module.exports = { ACCENTS, ENGINES, SETTINGS, GLOBAL, SYNCED };
