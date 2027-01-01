#!/usr/bin/env bash
# Installs the debug app on the connected device and runs every device test against a small local website.
set -e; cd "$(dirname "$0")"
node test-site.js > /tmp/asite.log 2>&1 & sleep 1
adb reverse tcp:8088 tcp:8088; adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n pro.naren.browser.debug/pro.naren.browser.MainActivity; sleep 5
python3 test-on-device.py 127.0.0.1:8088 /tmp/asite.log | tee /tmp/device.txt; ! grep -q '✗' /tmp/device.txt
