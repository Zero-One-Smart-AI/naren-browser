# What is done, tested, untested and missing — version 1.6.3

**Tested** = driven automatically in the running browser. **Built** = in the product, not yet proven on a real device. **Outside** = needs something NareN does not have yet.

## Editions
| Edition | State |
|---|---|
| Linux x64 (.deb, AppImage) | Tested. 120 checks on the source build: 119 passed in the full run, and the one that failed (an extension's pop-up) passed twice when run again; the .deb was installed and opened with the sandbox on |
| Windows 10/11 x64 (.exe) | **Built, never run on Windows.** Same code as Linux; the installer's contents were checked |
| Android 8+ (.apk, .aab) | Built and signed. 11 of 11 unit tests pass. In 1.6.0 the home page and the menu were looked at on an emulator. Version 1.0.0 passed 10 device tests on an Android 13 emulator; 1.2.0 was opened there and its warning pages checked; in 1.3.0 the floating window (wide and tall), full screen while turning, and coming back were checked there with a pretend video. **Showing real web pages is untested**: the emulator here had no hardware help, and even Android's own WebView test app stopped there. The 7 checks that need a page run in the GitHub workflow or on your phone |
| macOS (.dmg) | Not built: Apple allows it only on a Mac. The GitHub workflow is written, not yet run |
| Windows MSI | Not made. The .exe installer covers normal use |
| iPhone and iPad | Not started. Apple requires its own WebKit engine there, so it must be a separate app; also needs a Mac and a paid developer account |

## Tested on the desktop
Address bar and suggestions · 7 search engines + your own · tabs: pin, mute, duplicate, move, group, search, vertical, split screen, sleep, restore after a crash · bookmarks with import and export · reading list · history · find · zoom per site · downloads: pause, resume, retry, warning for risky files · reader mode · PDF notes · QR codes · full-page screenshot · save as PDF · ads, trackers, dangerous sites, HTTPS-first, invalid certificates, third-party cookies, pop-ups, redirects, fingerprinting, permissions · sandbox and site isolation · password vault, filling, breach check · AI with consent and source · Education Mode, PIN, timer, policy file · family mode · private window, profiles, guest · encrypted sync between two computers · signed updates · mini player · extensions · data saver · English and Hindi on every page

The AI, breach check and update tests used stand-in servers, so the real Gemini, Have I Been Pwned and naren.pro services were not contacted.

## New in 1.6.3
- **Signed out after every restart (reported on Windows):** the cause was two settings that did the opposite of what was wanted: "Forget every site when I close it" was on and "Stay signed in" was off. Turning on "Stay signed in" now turns the forgetting off, the texts say it plainly, and after a start a bar tells when a setting signs you out, with "Keep me signed in".
- **Checked on real Windows (GitHub's machine), packaged browser:** sign-ins and a saved password outlive Exit, closing the window and a forced end (see `desktop/test/installed.js`; it runs after each change).
- **Main menu:** rows with › open beside the menu as soon as the mouse rests on them; Zoom moved up to the third place.
- **Changing tabs:** the page is in front at once, without moving; the light in the tab strip travels to the new tab. **Window size:** the page follows maximise and resize at once, and no dark flash in the light theme.
- YouTube ads: YouTube itself can hold the video back for some seconds after an ad was skipped. Not changed.
- On a busy computer a link that waits for a blocked measuring script could stay stuck. Fixed.
- Android: a screen reader no longer calls the home page an insecure connection.
- GitHub now builds every edition and runs the tests on Linux and on an Android emulator with real web pages after each change.

## New in 1.6.2
- **YouTube ads that still played in full:** reported on Windows; the exact cause on that computer is not known. Closed here: skipping silently stayed off for a day after one YouTube refusal, when a page opened before its tab was known, or when Shield or the YouTube setting was off. Now it stays on in the first two cases; in the third a bar says so, with "Turn on". It also copes if YouTube renames its advert mark. Checked on stand-in pages only.
- The main menu shows the version at the bottom (computer).

## New in 1.6.1
- **YouTube ads are skipped again**, on computer and Android, without changing YouTube's data: an ad that starts is silenced, hidden and wound to its end. **Checked with the same code on live youtube.com** in another Chromium browser (1 January 2027): a 25 s ad was over after 6 s; two ads of 20 s and 77 s were wound through in 1.6 s, then YouTube itself held the video back for 7 s. No error 282054944 in about 12 videos. Not checked: inside NareN on Windows, on a phone, signed-out viewers. YouTube can change this at any time.

## New in 1.6.0
**Both, computer and Android**
- **YouTube error 282054944 ("Something went wrong"):** the likely cause is NareN itself. It cut the adverts out of the data YouTube sends its player; YouTube now checks that data and refuses the video. NareN no longer changes that data, blocks YouTube's own requests or changes its timers. **The price: an advert can play before a video.** NareN hides the promoted boxes and presses "Skip" as soon as YouTube offers it. If YouTube still shows this error, the page opens once more with even that switched off, and stays so for a week. Older notes below about removed adverts and the 17-second hold no longer apply. **Checked on stand-in pages only, not on live youtube.com.**
- **New main menu:** three cards on top, your profile, lists with icons, smart tools, zoom (on Android: text size).
- **Smart tools:** summarise this page, compare tabs (both need your AI key), close duplicate tabs, rest all other tabs to free memory.
- **New tab:** chips under the search field. Ask NareN AI, images, videos, translate, study (on Android without images).

**Computer only**
- **Ask AI** in the address bar: words typed there become the question.

**Not checked:** the Windows installer on Windows, live YouTube, AI with a real key, the Android app on a real phone.

## New in 1.5.0
**Both, computer and Android**
- **Changing tabs is smooth:** the new page rises a little (150 ms) over the old one. Off with "Reduce motion", low-memory mode, or when the system has animations switched off.
- **YouTube "Start over":** a button in the player; videos of 10 minutes or more go on where they stopped (kept on this device, last 60) and offer "Start over" for 9 seconds. Fixed on the way: a video that hung at the start could be reloaded from 0:00 instead of its place.
- **Looks:** a new picture or colour for every new tab, a quiet colour for every website's tab. On the computer every further window gets its own colour (menu → View → Colour of this window). On Android eight colours to choose from.
- **NareN AI:** compare or summarise several tabs (only the ones you tick; mail, bank and sign-in pages start unticked), lesson plan, worksheet, dates and tasks, a question straight from the address bar. On the computer also: group tabs by topic (only titles are sent), improve selected writing. Needs your own provider key, as before.
- **Download progress:** ring, per cent, time left.

**Computer only**
- **Stay signed in:** websites that mark a sign-in "until the browser closes" stay signed in after a restart, per profile, encrypted with the computer's key store. Not for private or guest windows or sites set to be forgotten; off in Settings → Privacy. A website can still end a sign-in itself. Sign-ins kept only in a page's *session storage* cannot be kept. On Android the system keeps such cookies already.
- **Faster clicks.** Measured on Linux with 25 tabs and 20,000 history entries (`desktop/test/lag.js`): a clicked tab lights up in under 1 ms, before 35 ms. Clicks no longer get lost when the toolbar is redrawn under the mouse. Saving and looking up files no longer make the window wait for the disk. Windows itself was not measured.
- **Address bar after full screen:** fixed and tested in six cases. The page kept the size measured while the toolbar was hidden, and the covered toolbar was asleep and could not correct it.

**Deliberately not built:** an AI that clicks, buys or fills in forms by itself. Web pages can hide instructions for such an AI, and researchers have broken through in every such browser they examined. NareN AI reads only what you allow and cannot act on pages.

**Not checked:** the Windows installer on Windows, live YouTube, real sign-ins (KVS, UBI, Google), AI with a real key.

## New in 1.4.3 (Android only): full screen without the endless loading ring, and suggestions
- **The ring:** on a real phone the video sometimes kept "loading" after full screen went on or off, with the next part already loaded. The exact cause could not be reproduced here. Three things were changed: the phone turns once instead of twice, the app no longer redraws its own screen on the way out, and *Back* lets the page end full screen itself. If a film still hangs, `flow.js` notices within about a second and pushes it on.
- **Suggestions in the address bar:** open tabs (tap to go there), bookmarks, visited pages and shortcuts, while you type. They are worked out on the phone; nothing typed is sent anywhere before you choose. Private tabs are offered only from a private tab.
- **YouTube opens directly at its phone address**, which saves one forwarding connection.
- **Sound with a dark screen** now also holds when the film was in full screen.
- **Checked:** `flow.js` on stand-ins in Chromium (8 of 8), suggestions and the way in and out of full screen on an Android 16 emulator (same views before and after, twice), 11 of 11 unit tests. **Not checked:** live YouTube on a phone.

## New in 1.4.2 (Android only): buttons inside the picture, audio only
- **The separate row of player buttons is gone.** Sound, volume, speed, audio only and small window are now on the video itself, top left; a tap on the video shows them. In full screen they sit beside the zoom button.
- **Audio only:** the picture goes dark, the sound plays on, and YouTube is asked for its smallest picture. How much data that saves was not measured, and YouTube may ignore the request. With it on, Home does not open the small window; the sound simply goes on.
- **Start:** the first screen no longer waits for the web engine, and cookies are written to storage away from the screen's own thread.
- **Checked:** the buttons in the page, on a stand-in for YouTube's phone page in Chromium (12 of 12). **Not checked:** live YouTube on a phone.

## New in 1.4.1 (Android only): sound behind the app and with the screen off
- **What was wrong:** on a real phone the small window opened, but the video stopped at once and would not start again. Two likely reasons, both handled: YouTube and Android's web engine stop a video when the page counts as hidden, and recent Android versions refuse sound to an app that is not in front unless it runs a music service.
- **Now:** while something plays, NareN runs such a service, with a notification and lock-screen buttons (previous, play or pause, next, 10 seconds, place in the song). The page is not told that the app went behind, and cannot stop the film by itself there. You, a phone call, pulled-out headphones, closing the small window or swiping the app away still stop it. After 10 minutes on pause it ends by itself. *Settings → Play in the background* switches it off.
- **Player buttons** (moved into the picture in 1.4.2): play, 10 seconds back and on, sound on or off, volume, speed, small window. *Settings → Player buttons* hides them.
- **Checked on an Android 16 emulator:** the service, its notification and buttons, that it stays with the screen off, that closing the small window ends it, and how the new buttons look. **Checked in Chromium on Linux:** the page part, 10 of 10. **Not checked:** a real video on a real phone, because the emulator cannot show web pages.
- Not covered: a video or player placed inside another website (an embedded frame). YouTube may change its page and get in the way again; some phones also stop apps to save battery.

## New in 1.4.0
**Computer (tested unless said otherwise)**
- **Bookmarks bar** like Chrome's: site icons, folders that open as menus, » for what does not fit, drag to reorder, drop a link. A Chrome, Edge or Firefox bookmarks file lands on the bar in the same order; the rest goes to “Other bookmarks”. A bar imported by an older NareN moves onto the bar by itself.
- **Bookmarklets** (`javascript:` bookmarks) are imported and run on the open website when pressed. `prompt()` boxes do not work.
- **Passwords:** the saved login is filled when a sign-in page opens; several accounts appear as a list under the field; the typed password is kept even when a page scrambles it before sending; a login saved on http:// also works on the same site with https://. On pages without https nothing is filled until you choose. Tested on copies of such pages, not on the real KVS or bank sites.
- **13 colours**, short transitions, and a toolbar that redraws only what changed.
- **Default browser:** asked when NareN opens, at most three times, a week apart. On Windows it opens the right page of Settings, where you press “Set default”: Windows allows nobody else to do that. **Not tested on Windows.**

**Android**
- **YouTube:** three faults that could stop a playing video are fixed: the right to play with sound was decided by the page being left; the page was taken off the screen for a moment when the phone turned or full screen ended; a stuck-player check could restart a film. Found by reading the code and by watching the real m.youtube.com in a desktop browser. **Not confirmed on a phone**: the emulator here cannot show web pages.
- **Mini player** also opens for a film that starts without sound, and says so when the phone forbids floating windows. The window itself was checked on the emulator.
- **Zoom in full screen:** a button (Fit, Fill screen, Zoom, Zoom more) and two fingers. The sums were checked in Chromium; the button itself has not been seen on a device.
- **Microphone** in the address bar; **default browser** question. Both built, not tested: the emulator stopped working.

## New in 1.3.2: Google sign-in
- NareN now follows what Google asks of browsers on its sign-in page: it gives its own name (“NareN”) instead of passing for Chrome, and changes nothing there: no blocking, no altered headers, no fingerprint disguise.
- **Whether Google lets NareN sign in is Google's decision and is not confirmed.** Google says it refuses browsers built on embedded frameworks, and Android's WebView by name. If it refuses, NareN offers to open the page in another browser. That sign-in stays in the other browser.
- Not done on purpose: pretending to be Firefox or Chrome. Google's rules forbid it.
- The name “NareN” is now sent to every website.

## New in 1.3.1 (Android only)
- **Desktop site** works: before, only the browser name changed, so most websites kept their phone layout. Now the page is laid out 1280 wide, sites with a separate phone address (YouTube, Wikipedia, Facebook, X, IMDb, Flipkart) open at their computer address, and new tabs opened from the page keep the choice. *Settings → Always desktop site* does it for every website. Checked: the browser name sent, on the emulator; the wide layout, in Chromium with a phone-sized screen; not on live websites.

## New in 1.3.0: mini player, turning, extensions
- **Mini player (desktop, tested):** minimise NareN and a playing video with sound goes on in a small window on top of everything, with play, 10 seconds back and on, seek bar, volume, next video (YouTube), back to tab and close. Captions do not show there. A video that sits inside another website uses the system's own floating window, with fewer controls.
- **Mini player (Android):** leave the app and the video goes on in a floating window with back 10, play or pause, and on 10. The window was checked on the emulator, the page part in Chromium on Linux; the two together are untested. A video placed inside another website floats only when it was in full screen.
- **Full screen turns the phone (Android):** wide videos go sideways, tall ones stay upright. Same limits of testing.
- **YouTube start:** if YouTube's servers answer but send no picture, NareN asks again after 1.5 seconds instead of 6. Tested on a stand-in page only. The speed report now lists how long each YouTube video took to start.
- **Chrome extensions (desktop, tested with a sample extension):** install from the Chrome Web Store or by its page address, toolbar buttons with numbers, pop-ups, menus, options pages, background scripts and storage. **The live Chrome Web Store could not be reached from here**, so its “Add to Chrome” button is untested. Does not work: extensions that block or change requests (ad blockers, VPN and proxy), side panels, screen or tab recording, Google sign-in inside an extension, bookmarks, history, downloads. NareN names the missing parts before you add one. Off in private windows. A website can still notice an extension by what it changes on the page.
- **Extensions on Android:** not possible; Android's WebView has no support for them.

## New in 1.2.0: speed and security
- **YouTube:** the 17-second hold YouTube puts on people without adverts is undone; a video you open starts by itself; a stuck player is retried once. Tested on a stand-in page, not on live youtube.com.
- **Other websites:** many keep the page blank for up to 4 seconds, waiting for a Google measuring script that Shield blocks. NareN now answers for the blocked script. In the test the wait fell from 4 seconds to under 1.5.
- **Less work per request:** Chromium asks NareN once per request, not three times. On a page with 440 files and no network delay this saves about 0.1 second; with a normal network delay the difference is only a few hundredths.
- **Open links faster:** connects when you point at a link.
- **Page speed report** (Performance page): shows where the time of each page went, on your own computer.
- **Security:** third-party cookies are refused inside Chromium itself; a website cannot reach your router, printer or programs on your computer; passwords behind a master password lock after 15 minutes away or when the screen locks; the first requests of a page opened from a new tab are now checked (before, a few could slip past Shield).

## New in 1.1.0
- **YouTube without ads** (desktop and Android). Tested on a stand-in page with adverts in every place YouTube puts them, and on the source of a real YouTube page. **Not yet tested on live youtube.com.** YouTube changes often and works against ad blockers, so this can stop working until the next NareN release. Adverts that YouTube stitches into the video itself, and sponsors a creator speaks about, cannot be removed.
- **Clean links** (desktop and Android): tracking tags, click-counter pages and AMP copies.
- **Cookie notices hidden**, **Forget me when I close this site**, **Block scripts on this site** (desktop, tested).

Brave features that NareN does not have: Tor windows, VPN, Wallet, Rewards, video calls and Playlist.

## Built, not tested
Real websites on the open internet · camera, microphone, screen sharing · voice search and dictation (needs a Gemini key) · read aloud (needs a voice installed on the computer) · printing on paper · "Install as app" shortcuts · mouse gestures · weather and news · translation · presentation mode · running an update installer and going back a version · default-browser registration on Windows · Android: biometric lock, voice, widget, shortcuts, downloads, private tabs, reader, AI

## Partly there
- **Biometric lock:** Touch ID on a Mac, and fingerprint or face on Android. Not Windows Hello.
- **Passkeys:** left to Chromium and the operating system; not checked anywhere.
- **Android:** no tab groups, PDF notes, password vault (the phone's own autofill is used) or sync.

## Outside: needs something first
| Feature | Needs |
|---|---|
| No Windows "unknown publisher" warning | A code-signing certificate (paid, yearly) |
| Mac without warnings | Apple Developer account (paid, yearly) |
| Play Store | Google Play developer account (one-time fee) and review |
| NareN account, 2-factor sign-in, remote sign-out | A server, its security upkeep, and a privacy policy. Sync works without one today |
| Netflix, Hotstar and other protected video | A Widevine licence from Google |
| Location on websites (desktop) | A Google location key |
| Updates reaching people | `update.json` and the installers placed at naren.pro/browser/ |

## Measured
`desktop/test/bench.js`, middle of 5 runs, on a 2-core server with no graphics card. Your computer will differ.

| | |
|---|---|
| Start to first window | 0.48 s |
| Memory with the homepage | 364 MB |
| Memory with 7 tabs | 575 MB |
| Same 7 tabs, 6 asleep | 371 MB |
| Shield check for one request | 0.023 ms |

These were measured on 1.0.0.

Battery use, page speed on real websites, low-end computers and a comparison with other browsers were not measured.

## The duty that comes with a browser
Chromium fixes security holes every few weeks. A browser that is not rebuilt becomes unsafe. Plan a new release at least every two weeks (README, "Release a new version").
