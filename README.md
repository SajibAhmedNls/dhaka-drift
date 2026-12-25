# Dhaka Drift

An offline 3D endless traffic racer for Android. Weave through CNGs, buses and painted trucks, collect coins, upgrade your car and unlock new maps.

## Install

Open [Releases](../../releases) on an Android phone (Android 8 or newer), download `dhaka-drift.apk` and open it. Android will ask you to allow installs from your browser.

## What is in the game

- 5 cars with speed, power and handling upgrades
- 3 maps (Dhaka City, Golden Desert, Snow Hills), each with day, sunset, night and stormy weather
- Button or swipe controls
- Missions that never run out, close-pass combos and a best score
- No ads, no account, no internet needed. Progress stays on the phone.

## Work on it

Needs Node 24 or newer.

```
npm install
npm run dev     # play in a browser: arrow keys, Esc to pause
npm test        # check the game rules
```

GitHub Actions builds the APK on every push to `main`; pushing a tag such as `v1.0.0` also publishes a release. To build on your own computer, install JDK 21 and the Android SDK, then run `npm run sync` and `cd android && ./gradlew assembleRelease`.

| Path | What it holds |
| --- | --- |
| `src/sim.js` | Rules of a run: driving, traffic, crashes |
| `src/data.js`, `src/save.js` | Cars, maps, missions, shop and saved progress |
| `src/cars.js`, `src/world.js` | 3D models, scenery, weather |
| `src/main.js` | Screens, controls and the game loop |
| `android/` | Android app shell (Capacitor) |

Built with [three.js](https://threejs.org) and [Capacitor](https://capacitorjs.com). Fonts: Racing Sans One and Barlow Condensed (SIL Open Font License).
