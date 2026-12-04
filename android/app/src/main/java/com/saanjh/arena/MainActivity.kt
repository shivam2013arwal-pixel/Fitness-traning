package com.saanjh.arena

import android.app.Activity
import android.content.pm.ActivityInfo
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager

/**
 * Single activity host for Saanjh Arena.
 *
 *  - Forces landscape (manifest + requestedOrientation).
 *  - Runs in immersive fullscreen: status bar and navigation bar are hidden.
 *  - Keeps the screen on during a match.
 *  - Passes display cutout / system bar insets to the game so that the HUD and
 *    the touch controls stay inside the safe area.
 */
class MainActivity : Activity() {

    lateinit var gameView: GameView
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // 1. Landscape is declared in AndroidManifest.xml; requesting it here as
        //    well guarantees it even if the activity is started with another
        //    orientation request (e.g. from a shortcut or a split-screen host).
        applyOrientation()

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        // Draw into the display cutout area; the game keeps content inside the safe insets.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val lp = window.attributes
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = lp
        }

        gameView = GameView(this)
        setContentView(gameView)
        gameView.setOnApplyWindowInsetsListener { _, insets ->
            gameView.onWindowInsets(insets)
            insets
        }
        hideSystemBars()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        gameView.resumeGame()
    }

    override fun onPause() {
        // Leaving the app (home, recents, call, lock screen) pauses the match.
        gameView.pauseGame()
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            hideSystemBars()
        } else {
            gameView.releaseInputs()
        }
    }

    /** Lets the player flip the picture when the phone is held the other way round. */
    fun setScreenFlipped(flipped: Boolean) {
        val prefs = getSharedPreferences(Prefs.NAME, MODE_PRIVATE)
        prefs.edit().putBoolean(Prefs.KEY_FLIPPED, flipped).apply()
        applyOrientation()
    }

    private fun applyOrientation() {
        val flipped = getSharedPreferences(Prefs.NAME, MODE_PRIVATE).getBoolean(Prefs.KEY_FLIPPED, false)
        requestedOrientation = if (flipped) {
            ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE
        } else {
            ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        }
    }

    /** Immersive sticky mode: the bars stay hidden and only peek on a swipe. */
    fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                )
        }
    }
}
