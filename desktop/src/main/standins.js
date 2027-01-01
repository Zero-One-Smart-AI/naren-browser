'use strict';
// Many websites wait for a blocked measuring script: a blank page for up to 4 seconds, or a link that does nothing.
// These small stand-ins measure nothing. They only answer "done", so the page goes on at once.
// Chromium may ask for the script before the page has set up its waiting line, so the stand-in looks again a few times.
const done = `(()=>{const w=window;if(w.narenDone)return w.narenDone();const run=f=>{typeof f==='function'&&setTimeout(()=>{try{f()}catch{}},0)},scan=l=>{for(const x of l)if(x&&typeof x==='object'){run(x.hitCallback);run(x.event_callback);run(x.eventCallback)}};
const t=()=>({get(){},set(){},send(){scan(arguments)}}),ga=Object.assign(function(){scan(arguments);if(typeof arguments[0]==='function')run(arguments[0])},{create:t,getByName:t,getAll:()=>[],remove(){},loaded:true}),ended=new Set;
const go=()=>{if(typeof w.ga==='function'&&!w.ga.loaded){const q=w.ga.q||[];w.ga=ga;for(const a of q)ga(...a)}
const d=w.dataLayer;if(Array.isArray(d)&&!d.naren){Object.defineProperty(d,'naren',{value:1});const each=e=>{scan([e]);if(e&&typeof e==='object'&&e.length)scan(e)},p=d.push;d.push=function(...a){a.forEach(each);return p.apply(d,a)};d.slice().forEach(each)}
if(d&&d.hide&&typeof d.hide.end==='function'&&!ended.has(d.hide)){ended.add(d.hide);d.hide.end()}};Object.defineProperty(w,'narenDone',{value:()=>{go()}});for(const n of [0,30,120,400,1200,2500])setTimeout(go,n)})()`;
const WAITS = /^https?:\/\/(www\.|ssl\.)?(google-analytics\.com\/(analytics|ga|gtm\/js|gtm\/optimize)|googletagmanager\.com\/(gtm\.js|gtag\/js)|googleoptimize\.com\/optimize\.js)/;
/** Code to run in the frame whose script was blocked, or null. */
module.exports = url => WAITS.test(url) ? done : null;
