# NareN Web Browser

**Browse Smarter. Faster. Safer.** · Designed & Developed by NareN · https://naren.pro

A free, open-source, Chromium-based browser with its own tabs, profiles, protection, settings and pages, in English and Hindi.

NareN ब्राउज़र सबके लिए मुफ़्त और ओपन सोर्स है। हिन्दी गाइड: [docs/USER-MANUAL.hi.md](docs/USER-MANUAL.hi.md)

| Folder | What it is |
|---|---|
| `desktop/` | Windows, macOS and Linux edition (Electron, i.e. Chromium with native window integration) |
| `android/` | Android and tablet edition (Kotlin, Android System WebView, which is Chromium) |
| `website/` | Download page for naren.pro |
| `policies/` | Example policy file for school computer labs |
| `docs/` | User manual (English, हिन्दी), security and privacy, feature status, test report |
| `.github/workflows/` | Builds and tests every edition on GitHub |

What works, what is only partly there and what is still missing is listed honestly in [docs/STATUS.md](docs/STATUS.md).

## Build the desktop edition
Needs Node.js 22 or newer.

```
cd desktop
npm ci
npm start                 # build and run
npm test                  # drives the real browser (Linux with a display, or xvfb-run)
npm run dist:win          # on Windows: dist/NareN-Browser-Setup-1.6.3-x64.exe
npm run dist:linux        # AppImage and .deb
npm run dist:mac          # on a Mac: .dmg (Intel and Apple silicon)
```

## Build the Android edition
Needs JDK 17+, Gradle 8.13+ and the Android SDK (platform 36), or open `android/` in Android Studio.

```
cd android
gradle testDebugUnitTest assembleDebug
NAREN_KEYSTORE=/safe/place/android-upload.jks NAREN_STORE_PASS=... gradle assembleRelease bundleRelease
python3 test-on-device.py 127.0.0.1:8088 server.log     # with a phone or emulator connected
```

## Release a new version
1. `npm run lists` to refresh the protection lists, then `node scripts/android-assets.js` (after `npm run build`).
2. Update Electron: `npm i -D electron@latest`. **This is how Chromium security fixes reach users. Do it at least every two weeks**, and test.
3. Raise the version in `desktop/package.json` and `android/app/build.gradle.kts`.
4. Build the installers, then `node scripts/sign-update.js sign <update-signing-key.pem> dist`.
5. Upload the installers and `dist/update.json` to `https://naren.pro/browser/`.

## Keys — keep them out of this project
- `update-signing-key.pem` signs desktop updates. Installed copies accept updates signed by this key only.
- `android-upload.jks` signs the Android app. Without it an installed app can never be updated.

Lose either and existing users must reinstall by hand. Leak either and someone else can publish as you.

## Good to know
- The Windows installer has no paid code-signing certificate yet, so Windows may warn before it opens.
- Skipping YouTube adverts can be switched off in Settings. It may go against YouTube's terms, and app stores may not accept an app that does it. YouTube Premium or Shield off for youtube.com supports the creators.

## Take part
[CONTRIBUTING.md](CONTRIBUTING.md) · security problems: [SECURITY.md](SECURITY.md)

## Licence
Source code: [Mozilla Public License 2.0](LICENSE). Anyone may use, study, change and share it, free of charge; changes to these files must stay open when they are passed on. Name, logo and icon: © NareN, see [TRADEMARK.md](TRADEMARK.md). Parts by others keep their own licences: [desktop/THIRD-PARTY-NOTICES.md](desktop/THIRD-PARTY-NOTICES.md).
