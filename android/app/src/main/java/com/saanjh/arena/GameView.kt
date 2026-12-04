package com.saanjh.arena

import android.content.Context
import android.graphics.Canvas
import android.os.Build
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.WindowInsets
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * SurfaceView that hosts the game: owns the game thread, forwards multitouch
 * events and keeps the surface resolution in sync with the graphics quality.
 */
class GameView(context: Context) : SurfaceView(context), SurfaceHolder.Callback, GameHost {
    private val game = Game(context, this)
    private var thread: GameThread? = null
    private var surfaceReady = false
    private var resumed = false
    private var viewW = 0
    private var viewH = 0
    private var bufferW = 0
    private var bufferH = 0

    init {
        holder.addCallback(this)
        isFocusable = true
        keepScreenOn = true
        game.soundInit()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        viewW = w
        viewH = h
        game.setViewSize(w, h)
        applyQuality()
    }

    /**
     * Render resolution follows the graphics setting and is capped at 1080p
     * tall; the SurfaceView scales the buffer up to the screen.
     */
    private fun applyQuality() {
        if (viewW <= 0 || viewH <= 0) return
        val cap = min(1f, 1080f / viewH.toFloat())
        val q = when (game.settings.quality) {
            0 -> 0.6f
            1 -> 0.8f
            else -> 1f
        } * cap
        val bw = max(2, (viewW * q).roundToInt())
        val bh = max(2, (viewH * q).roundToInt())
        if (bw != bufferW || bh != bufferH) {
            bufferW = bw
            bufferH = bh
            holder.setFixedSize(bw, bh)
            game.setBufferSize(bw, bh)
        }
    }

    override fun requestQualityRefresh() {
        post { applyQuality() }
    }

    override fun flipScreen(flipped: Boolean) {
        post { (context as? MainActivity)?.setScreenFlipped(flipped) }
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        surfaceReady = true
        startThreadIfNeeded()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        bufferW = width
        bufferH = height
        game.setBufferSize(width, height)
        applyQuality()
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        surfaceReady = false
        stopThread()
    }

    /** Called from Activity.onResume. The match itself stays paused until the player resumes. */
    fun resumeGame() {
        resumed = true
        startThreadIfNeeded()
    }

    /** Called from Activity.onPause: stops the loop, then pauses the match. */
    fun pauseGame() {
        resumed = false
        stopThread()
        game.pauseNow()
    }

    fun releaseInputs() {
        game.releaseInputs()
    }

    private fun startThreadIfNeeded() {
        if (!surfaceReady || !resumed || thread != null) return
        val t = GameThread(game, this)
        thread = t
        t.startLoop()
    }

    private fun stopThread() {
        val t = thread ?: return
        thread = null
        t.shutdown()
        try {
            t.join(600)
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }

    /** Called by the game thread. */
    fun renderFrame() {
        if (!surfaceReady) return
        val canvas: Canvas = try {
            holder.lockCanvas()
        } catch (e: Exception) {
            null
        } ?: return
        try {
            game.draw(canvas)
        } finally {
            try {
                holder.unlockCanvasAndPost(canvas)
            } catch (e: Exception) {
                // The surface was torn down mid-frame.
            }
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = event.actionIndex
                game.onPointerDown(event.getPointerId(i), event.getX(i), event.getY(i))
            }
            MotionEvent.ACTION_MOVE -> {
                for (i in 0 until event.pointerCount) {
                    game.onPointerMove(event.getPointerId(i), event.getX(i), event.getY(i))
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                game.onPointerUp(event.getPointerId(event.actionIndex))
                if (event.actionMasked == MotionEvent.ACTION_UP) performClick()
            }
            MotionEvent.ACTION_CANCEL -> game.onPointersCancelled()
        }
        return true
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onDetachedFromWindow() {
        stopThread()
        game.soundRelease()
        super.onDetachedFromWindow()
    }

    /** Safe-area insets (display cutout / system bars) in view pixels. */
    @Suppress("DEPRECATION")
    fun onWindowInsets(insets: WindowInsets) {
        var l = 0
        var t = 0
        var r = 0
        var b = 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            l = bars.left
            t = bars.top
            r = bars.right
            b = bars.bottom
        } else {
            l = insets.systemWindowInsetLeft
            t = insets.systemWindowInsetTop
            r = insets.systemWindowInsetRight
            b = insets.systemWindowInsetBottom
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val c = insets.displayCutout
                if (c != null) {
                    l = max(l, c.safeInsetLeft)
                    t = max(t, c.safeInsetTop)
                    r = max(r, c.safeInsetRight)
                    b = max(b, c.safeInsetBottom)
                }
            }
        }
        game.setSafeInsets(l, t, r, b)
    }
}
