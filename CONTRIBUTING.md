# Helping with NareN Web Browser

Thank you. Code, translations, bug reports and testing on real computers and phones all help.

## Report a problem
Open an issue with the version (menu ≡, last line), your system, the steps, and what you expected. Remove private details from screenshots. **Security problems do not go in an issue:** see [SECURITY.md](SECURITY.md).

## Send a change
1. Fork the project and make a branch.
2. Build and test as the [README](README.md) says. A change in behaviour needs a test in `desktop/test/run.js` or `android/app/src/test`.
3. Words on the screen need English and Hindi: `desktop/src/shared/hi.json`, `android/app/src/main/res/values-hi/strings.xml`.
4. Open a pull request that says what changes for the user and what you tested, and on which system.

`desktop/src/preload/youtube.js` is used by both editions. After changing it, run `npm run build` and `node scripts/android-assets.js`.

## Rules of the project
- Never switch off certificate checks, the sandbox or other browser security.
- No hidden tracking, no needless permissions, no keys or passwords in the code.
- No invented statistics. Say plainly what is tested and what is not.
- No logos or artwork of other browsers.

Your change is published under the project's licence, MPL-2.0. You keep your copyright. Please be kind and patient with each other; many people here are students and teachers.
