# Saanjh Arena

Landscape fighting game for Android phones, in two forms that share the same
layout numbers and game rules:

| | What it is | Where |
| --- | --- | --- |
| **Native Android game** | Kotlin + Android Canvas (`SurfaceView`, `MotionEvent`), no third-party libraries | [`android/`](android/README.md) |
| **Browser test build** | The same game running in a phone browser, so it can be tried immediately and tested automatically | `src/` |

## Native Android

```bash
cd android
./gradlew assembleDebug        # -> app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Needs JDK 17 and the Android SDK (`compileSdk 34`). See
[`android/README.md`](android/README.md) for the source map and notes on
orientation, scaling and the touch system.

## Browser test build

```bash
npm install
npm run dev        # or: npm run build  -> dist/index.html
```

Open it on a phone and hold the device sideways. From the main menu,
**ANDROID SOURCE** lists every Kotlin file and offers the built debug APK and a
ZIP of the whole Android project.

## Automated landscape test

```bash
npm i -D playwright && npx playwright install chromium
npm run build
node tests/e2e-landscape.mjs dist /tmp/saanjh-shots
```

Drives the real game at phone-sized landscape viewports (16:9, 18:9, 19.5:9,
20:9, 4:3, 21:9) and portrait, with two-finger multitouch through the DevTools
protocol: menu, fight, arena loading, movement, punch, kick, jump, block,
simultaneous touch, the control editor (drag / resize / opacity / save /
restore), health bars and timer, pause and resume, backgrounding, victory,
defeat and rematch.
