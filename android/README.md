# Saanjh Arena — native Android (Kotlin)

Landscape fighting game for Android phones. Plain Android framework code
(`Canvas` + `SurfaceView` + `MotionEvent`), no third-party dependencies.

## Build the debug APK

Requirements: JDK 17 and the Android SDK (`compileSdk 34`, build-tools 34.0.0)
with `ANDROID_HOME` pointing at the SDK.

```bash
cd android
./gradlew assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

To open in Android Studio choose *File ▸ Open* and select this `android`
folder. If the Gradle wrapper is missing, run `gradle wrapper --gradle-version 8.7`
once with a local Gradle 8.7 installation.

## Source map

| File | Role |
| --- | --- |
| `AndroidManifest.xml` | `screenOrientation="landscape"`, `configChanges` handled in-process, multitouch feature |
| `MainActivity.kt` | `requestedOrientation`, immersive fullscreen, cutout insets, pause on background |
| `GameView.kt` | `SurfaceView`: game thread lifecycle, multitouch dispatch, render resolution |
| `GameThread.kt` | Fixed 60 Hz simulation step, 30 / 60 FPS render throttle, 60 Hz cap |
| `Game.kt` | Match flow, hit detection, camera, drawing, UI action queue |
| `GameConfig.kt` | Virtual coordinate system (1080 units tall, 16:9 – 20:9) and physics constants |
| `Fighter.kt`, `Pose.kt` | Fighter state machine, procedural skeleton, leg IK |
| `AIController.kt` | CPU opponent (easy / normal / hard) |
| `ArenaRenderer.kt` | Three pre-rendered parallax layers, painted once per arena |
| `FighterRenderer.kt`, `HudRenderer.kt`, `MenuRenderer.kt` | Canvas drawing (no allocations per frame) |
| `TouchControls.kt` | Multitouch button tracking, hit testing, drawing |
| `ControlLayout.kt`, `ControlEditor.kt` | Custom layout: drag, resize, opacity, save, restore defaults |
| `Settings.kt`, `SoundManager.kt` | Saved options and tone-based sound effects |

## Landscape and scaling

* The activity is locked to landscape in both the manifest and
  `MainActivity.requestedOrientation`. *FLIP SCREEN* in the pause menu switches
  to reverse landscape for phones held the other way round.
* The game is drawn in a virtual coordinate system that is always 1080 units
  tall; its width follows the screen aspect ratio and is clamped to
  16:9 – 20:9. Screens outside that range get black bars instead of a
  stretched picture.
* The stage is inset by the display-cutout / system-bar insets, so the HUD and
  the touch controls stay inside the safe area.
* The camera keeps both fighters in view by zooming out uniformly (never
  below 0.78×) and never shows past the arena edges.
