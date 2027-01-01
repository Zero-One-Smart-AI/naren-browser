# Security and privacy

## What leaves your computer
| When | Goes to | What |
|---|---|---|
| You open a website | That website | Normal web traffic |
| Once a day (can be turned off) | naren.pro | A request for the signed version list. Nothing about you |
| Once a day while Shield is on | easylist.to, secure.fanboy.co.nz, raw.githubusercontent.com | Download of protection lists |
| First start, while spell check is on | Google (redirector.gvt1.com) | Download of the English spelling dictionary by Chromium |
| Only if you turn on search suggestions | Your search engine | What you type in the address bar. Never in private windows |
| Only if you turn on weather or news | Open-Meteo; the feed you chose | City position; nothing |
| Only when you press "Check for breaches" | haveibeenpwned.com | First 5 characters of each password's SHA-1 |
| Only if you turn on NareN AI | The provider you chose | Your question, and page text only after you allow it for that page |
| Only when you choose Translate | Google Translate | The page address |
| Android only | Google Safe Browsing (part of Android WebView) | Hash prefixes of addresses, per Google's service |

There is no NareN server collecting anything, no account, no analytics.

## How pages are contained
- Every page runs in the Chromium sandbox, with site isolation, context isolation and no access to Node.js. Tests check the sandbox on the running process.
- A Linux system that cannot provide the sandbox gets an error message, not an unprotected browser.
- Certificate errors cannot be clicked through.
- `naren://` pages cannot be opened, framed or read by websites. Every internal call is checked against the page that sent it. Pages that show outside content (reader, PDF, warning, QR) get only the few functions they need.

## What is stored, and how
| Data | Where | Protection |
|---|---|---|
| Passwords | `vault.json` | AES-256-GCM. Key held by Windows DPAPI, macOS Keychain or the Linux keyring, or by your master password (scrypt) |
| AI keys, sync key | `secrets.json` | OS keychain. Without one they are forgotten on exit |
| Cookies | Chromium profile | Encrypted by Chromium using the OS keychain |
| History, bookmarks, notes, settings | JSON files in your user folder | **Not encrypted by NareN.** Protect them with your Windows or Mac login and disk encryption |
| Private and guest windows | Memory only | Gone when the window closes |
| Android AI key | App storage | AES-GCM with an Android Keystore key |

## Shield, and its limits
- Ads and trackers: EasyList and EasyPrivacy. Android uses only the whole-website rules of these lists, so it blocks less than the desktop.
- Dangerous sites: about 245,000 addresses from the public Destroylist, checked on the device. New scam sites appear every hour; no list has them all.
- Saved logins are filled only on the exact site they belong to, in its own page and never in a frame of another site. Like in Chrome, code running on that same site could read a filled password; turn off *Settings → Passwords → Fill saved passwords by themselves* to fill only on request.
- A bookmarklet can read and change the page you run it on. It runs only when you press it.
- An extension you add can see and change the websites it names, like in Chrome. NareN shows this in plain words and asks first. Packages come only from Google over HTTPS and must carry the extension's own key; NareN does not check the package signature itself. While you have store extensions, NareN asks Google for updates to them. With no extension added, none of this code runs in your pages.
- Every website can see that you use NareN: the name is part of the browser identification, as with Edge or Opera.
- On accounts.google.com Shield, privacy signals and the fingerprint guard stand aside, because Google refuses sign-in when a browser alters that page. Protection against dangerous sites stays on.
- YouTube: NareN does not change what YouTube sends and does not block its requests, because YouTube then refuses to play. Adverts are wound to their end in the player; YouTube's own measuring works as in an ordinary browser. Dangerous addresses stay blocked.
- Hiding a cookie notice does not accept or refuse it. Third-party cookies are blocked either way.
- Fingerprinting protection covers canvas, audio, graphics names, processor count and memory. It does not make you anonymous.
- Third-party cookies are refused by Chromium itself. Changing this setting needs a restart, and turning Shield off for one site does not turn it off for that site.
- A public website cannot open addresses on this computer or the local network.
- Family mode and Education Mode stop ordinary use. Someone with administrator rights, or another browser, can get around them.

## Updates
The version list is signed with Ed25519 and names the SHA-512 of each installer. A changed list, an unknown key, an older version or a file that does not match is refused. The two newest verified installers are kept, so you can go back one version. The first Windows and Mac installers are **not** signed with a paid publisher certificate yet, so Windows SmartScreen shows a warning.

## Reporting a problem
Write to naren@naren.pro with the steps to repeat it. Please do not publish a security problem before a fix is out.
