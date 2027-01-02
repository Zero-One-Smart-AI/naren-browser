# NareN Web Browser — user manual

## Install
- **Windows 10/11 (64-bit):** open `NareN-Browser-Setup-1.4.0-x64.exe`. If SmartScreen appears, choose *More info → Run anyway* (the installer has no paid publisher certificate yet).
- **Ubuntu/Debian:** `sudo apt install ./NareN-Browser-1.4.0-linux-amd64.deb`. **Other Linux:** make the AppImage executable and open it.
- **Android 8 or newer:** open the APK and allow installation from that app. Play Protect may ask to scan it.

## Everyday use
| To do this | Desktop | Android |
|---|---|---|
| Search or open a site | Type in the address bar | Same; the bar is at the bottom |
| New tab / private | Ctrl+T / Ctrl+Shift+N | Menu |
| Find a tab | Ctrl+Shift+A | Tabs button |
| Reopen a closed tab | Ctrl+Shift+T | – |
| Two pages side by side | Ctrl+Shift+E | Android split screen |
| Group tabs | Right-click a tab | – |
| Switch tab | Ctrl+Tab | Swipe along the address bar |
| Reader mode | F9 | Menu → Reader mode |
| Full-page screenshot | Ctrl+Shift+S | – |
| Highlight or write on a PDF | Open `naren://pdf` | – |
| Back by mouse | Hold right button, draw left | – |

## NareN Shield
The shield button shows what was stopped on this page. If a website misbehaves, turn Shield off for that site there. *Settings → NareN Shield* has each protection separately.

### Bookmarks bar
*Ctrl+Shift+B* shows or hides it. Bring your bookmarks from Chrome: there *Bookmark manager → ⋮ → Export bookmarks*; here *Ctrl+Shift+O → Import*. Bookmarklets come along too; open a website first, then press one.
### Saved passwords
From Chrome: there *Settings → Passwords → Export*; here *Menu → Passwords*, press *Use this computer’s keychain* the first time, then *Import CSV*, then delete the exported file. A saved login fills by itself on its own site; with several accounts, click the field and choose.
### Default browser
Press *Make default* when NareN asks, or *Settings → Start and home → Default browser*. In Windows Settings press *Set default* beside NareN Web Browser.
### Downloads
While a file comes in, the download button shows a ring, the per cent and the time left. Click it to pause or cancel.
### Staying signed in (computer)
Websites stay signed in after NareN is closed, until you sign out, separately in every profile. On a shared computer turn off *Settings → Privacy → Stay signed in until I sign out*, or use a private window.
### Colours
Every new window gets its own colour: menu → View → Colour of this window. Every new tab gets another picture: the pencil on the new-tab page. Turn it off in *Settings → Appearance*.
### YouTube: start over
The ↺ button in the player starts the video from the beginning. Long videos go on where you stopped.
### Several tabs with NareN AI
Open NareN AI and choose *Compare my tabs*, tick the pages, then *Send*. *Group tabs by topic* sorts them. Type `?` and a question in the address bar to ask directly.
### Mini player
Minimise NareN while a video plays: it goes on in a small window on top. Move the mouse over it for the controls; drag it anywhere; pull the lower right corner to resize. Click the video, or press Space, to pause. The button at the top left brings the tab back, the cross stops the video. *Menu → Page tools → Picture in picture* opens it without minimising. Turn it off in *Settings → Performance → Mini player*. On Android, leave the app while a video plays.
### Songs with the screen off (Android)
Start a video, then press Home or switch the screen off: the sound goes on. Use the buttons in the notification or on the lock screen. Closing the small window stops it. If the phone stops it after a while, open the phone's *Settings → Apps → NareN → Battery* and choose **No restrictions**. Tap the video for volume, speed, audio only (♪) and the small window.
### Desktop site (Android)
*Menu → Desktop site* opens the page in its computer layout. For every website: *Settings → Always desktop site*. Pinch to zoom in.
### Google sign-in
If Google says “Couldn’t sign you in”, press *Open in another browser* in the bar that appears.
### Extensions (computer only)
*Settings → Extensions → Open store*, choose one and press *Add to Chrome*. Or paste the address of its store page there. NareN shows what the extension may do and which parts will not work, then asks. Its button appears beside the address bar; right-click it for options. Ad-blocking extensions do not work: NareN Shield does that job.
### Skip ads on YouTube
Ads that start are silenced, hidden and wound to their end. YouTube may still wait a few seconds before the video. A dark picture with "Skipping the ad…" shows meanwhile. Ads joined into the video itself and sponsors a creator speaks about stay. If YouTube shows error 282054944, NareN opens the page once more by itself. If skipping is off, a bar on YouTube says so: press "Turn on". To support a creator, turn Shield off for youtube.com.

### The main menu (≡)
Cards on top open a tab, a window or a private window. Rest the mouse on a line with › for more; ← or Esc goes back. *Smart tools* summarises the page, compares tabs, closes duplicate tabs and rests the others. **Ask AI** in the address bar turns the words you typed there into a question. AI needs your own key (Settings → NareN AI).

### Links and sites
- *Clean links* removes tags such as `utm_source` and `fbclid`, so a link you copy is short and does not tell who shared it.
- Shield button → *Forget me when I close this site*: cookies go with its last tab. Useful for a bank or a shared computer.
- Shield button → *Block scripts on this site*: for pages full of pop-ups. Some pages stop working.

## Passwords
NareN offers to save a password when you sign in. The key button fills it. *Passwords → Check for breaches* tells you which ones have leaked. A master password cannot be recovered.

## NareN AI
Off until you turn it on in *Settings → NareN AI*. Choose a provider and paste your own key: a Gemini key comes from aistudio.google.com. Ollama runs on your own computer and needs no key. Example: open an NCERT chapter page, press the AI button, choose **Quiz**, and allow the page.
AI can be wrong. Check quiz answers before giving them to students.

## Education Mode
1. Open *Menu → Education Mode* and choose Student or Teacher.
2. Edit the list of allowed websites and press *Save list*.
3. *Set a PIN*, then turn study mode on. Only listed websites open. The PIN is needed to leave.
4. *Start studying* runs 25 minutes of study and 5 of break.

### A whole computer lab
Copy `policies.example.json`, edit it, and save it as an administrator:
- Windows: `C:\ProgramData\NareN\policies.json`
- Linux: `/etc/naren-browser/policies.json`
- Mac: `/Library/Application Support/NareN/policies.json`

Important: on Windows, make the `C:\ProgramData\NareN` folder read-only for students. NareN reads the file each time it starts.

## Family safety
*Settings → Family and child safety*: strict safe search, family DNS, blocked websites and allowed hours, all behind a PIN and for every profile.

## Sync between computers
*Settings → Sync → Set up*: choose a folder that OneDrive, Google Drive or Syncthing already copies to your other computers, and a passphrase. Do the same on the second computer. The folder holds only encrypted files.

## Slow computer
*Settings → Performance*: turn on low-memory mode, and set tabs to sleep after 5 minutes.

## If a website is slow
Open 4 or 5 slow websites, then *Menu → Performance → Page speed*. It says what took the time:
- **Finding the address:** the DNS service is slow. Try *Settings → Privacy → Secure DNS → Cloudflare*.
- **Connecting** or **Website answering:** the internet line or the website is slow. No browser can fix that.
- **Downloading and showing:** a heavy page or a slow computer. Try low-memory mode, and close other programs.

## If something goes wrong
- A sign-in through Google or Facebook fails: turn off *Block third-party cookies*, try, turn it on again.
- A film service such as Netflix or Hotstar does not play: those need a Widevine licence, which NareN does not have.
- Start again cleanly: *Settings → Backup and reset → Reset*.
