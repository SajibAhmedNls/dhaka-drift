#!/usr/bin/env bash
# Runs on the CI emulator: install, play offline, check nothing crashed.
set -euo pipefail
APP=io.github.sajibahmednls.dhakadrift
mkdir -p phone
adb install dhaka-drift.apk
adb shell cmd connectivity airplane-mode enable
adb shell settings put secure immersive_mode_confirmations confirmed # skip the first-run full screen tip
adb logcat -c
adb shell am start -W -n $APP/.MainActivity
sleep 20
adb exec-out screencap -p > phone/1-home.png
SIZE=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1)
H=${SIZE%x*}; W=${SIZE#*x} # the phone lies on its side
adb shell input tap $((W * 87 / 100)) $((H * 87 / 100))   # Play
sleep 2
adb shell input swipe $((W * 91 / 100)) $((H * 82 / 100)) $((W * 91 / 100)) $((H * 82 / 100)) 6000 &   # hold Gas
sleep 4
adb exec-out screencap -p > phone/2-drive.png
wait
adb shell input keyevent BACK
sleep 2
adb exec-out screencap -p > phone/3-back.png
adb logcat -d > phone/logcat.txt
adb shell pidof $APP
! grep -E "FATAL EXCEPTION|chromium.*Uncaught" phone/logcat.txt
