package com.saanjh.arena

import kotlin.math.roundToInt

/**
 * Game loop on a dedicated thread.
 *
 * The simulation always advances in fixed 1/60 s steps (frame-rate
 * independent movement); rendering is throttled to the selected 30 or 60 FPS
 * and never runs faster than 60 Hz, which saves battery on 90 / 120 Hz screens.
 */
class GameThread(private val game: Game, private val view: GameView) : Thread("SaanjhGameThread") {
    @Volatile
    private var running = false

    private var last = 0L
    private var acc = 0f
    private var sinceRender = 0
    private var fpsFrames = 0
    private var fpsClock = 0f

    fun startLoop() {
        running = true
        start()
    }

    fun shutdown() {
        running = false
        interrupt()
    }

    override fun run() {
        val frameNs = 1_000_000_000L / 60L
        last = System.nanoTime()
        var next = last
        while (running) {
            val now = System.nanoTime()
            var dt = (now - last) / 1_000_000_000f
            last = now
            if (dt > 0.1f) dt = 0.1f
            if (dt < 0f) dt = 0f

            acc += dt
            var steps = 0
            while (acc >= GameConfig.STEP - 0.0005f && steps < 4) {
                game.step()
                acc -= GameConfig.STEP
                steps++
            }
            if (acc < 0f) acc = 0f
            if (steps == 4 && acc > GameConfig.STEP) acc = 0f // drop backlog after a long stall

            sinceRender += steps
            val divisor = if (game.settings.fps == 30) 2 else 1
            if (sinceRender >= divisor && (!game.isFrozen || game.dirty)) {
                sinceRender = 0
                view.renderFrame()
                fpsFrames++
            }

            fpsClock += dt
            if (fpsClock >= 0.5f) {
                game.fps = (fpsFrames / fpsClock).roundToInt()
                fpsFrames = 0
                fpsClock = 0f
            }

            next += frameNs
            val sleepNs = next - System.nanoTime()
            if (sleepNs > 0) {
                try {
                    sleep(sleepNs / 1_000_000L, (sleepNs % 1_000_000L).toInt())
                } catch (e: InterruptedException) {
                    // shutdown() was called
                }
            } else if (sleepNs < -frameNs) {
                next = System.nanoTime()
            }
        }
    }
}
