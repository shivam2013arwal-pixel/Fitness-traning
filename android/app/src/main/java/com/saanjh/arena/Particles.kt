package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Paint
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * Fixed-size particle pools. Everything is preallocated, so the game loop
 * never allocates while fighting (no GC hitches during attacks / effects).
 */
class Particles {
    private val x = FloatArray(MAX)
    private val y = FloatArray(MAX)
    private val vx = FloatArray(MAX)
    private val vy = FloatArray(MAX)
    private val life = FloatArray(MAX)
    private val maxLife = FloatArray(MAX)
    private val size = FloatArray(MAX)
    private val grav = FloatArray(MAX)
    private val drag = FloatArray(MAX)
    private val kind = IntArray(MAX)
    private val color = IntArray(MAX)
    var n = 0
        private set

    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    fun clear() {
        n = 0
    }

    fun spawn(
        kind: Int,
        x: Float,
        y: Float,
        vx: Float,
        vy: Float,
        life: Float,
        size: Float,
        color: Int,
        grav: Float,
        drag: Float,
    ) {
        if (n >= MAX) return
        val i = n++
        this.kind[i] = kind
        this.x[i] = x
        this.y[i] = y
        this.vx[i] = vx
        this.vy[i] = vy
        this.life[i] = life
        this.maxLife[i] = life
        this.size[i] = size
        this.color[i] = color
        this.grav[i] = grav
        this.drag[i] = drag
    }

    fun update(dt: Float) {
        var i = 0
        while (i < n) {
            life[i] -= dt
            if (life[i] <= 0f) {
                // Swap-remove: move the last live particle into this slot.
                val last = --n
                if (i != last) {
                    kind[i] = kind[last]
                    x[i] = x[last]
                    y[i] = y[last]
                    vx[i] = vx[last]
                    vy[i] = vy[last]
                    life[i] = life[last]
                    maxLife[i] = maxLife[last]
                    size[i] = size[last]
                    color[i] = color[last]
                    grav[i] = grav[last]
                    drag[i] = drag[last]
                }
                continue
            }
            val k = max(0f, 1f - drag[i] * dt)
            vx[i] *= k
            vy[i] = vy[i] * k + grav[i] * dt
            x[i] += vx[i] * dt
            y[i] += vy[i] * dt
            i++
        }
    }

    fun draw(canvas: Canvas) {
        for (i in 0 until n) {
            val a = life[i] / maxLife[i]
            val col = COLORS[color[i]]
            if (kind[i] == SPARK) {
                stroke.color = col
                stroke.alpha = (a * 255f).toInt()
                stroke.strokeWidth = size[i] * (0.4f + 0.6f * a)
                canvas.drawLine(x[i], y[i], x[i] - vx[i] * 0.035f, y[i] - vy[i] * 0.035f, stroke)
            } else {
                fill.color = col
                if (kind[i] == DUST) {
                    fill.alpha = (a * 0.45f * 255f).toInt()
                    canvas.drawCircle(x[i], y[i], size[i] * (1f + (1f - a) * 1.6f), fill)
                } else {
                    fill.alpha = (a * 0.85f * 255f).toInt()
                    canvas.drawCircle(x[i], y[i], size[i], fill)
                }
            }
        }
    }

    companion object {
        const val MAX = 240
        const val SPARK = 0
        const val DUST = 1
        const val EMBER = 2

        val COLORS = intArrayOf(
            0xFFFFF7D6.toInt(), 0xFFFFD166.toInt(), 0xFFFF9F43.toInt(), 0xFFFF6B6B.toInt(),
            0xFF9BDCFF.toInt(), 0xFFD9C8FF.toInt(), 0xFFE8D8C0.toInt(), 0xFFFFB347.toInt()
        )
    }
}

/** Short impact flashes drawn at the hit point. */
class Bursts {
    private val x = FloatArray(MAX)
    private val y = FloatArray(MAX)
    private val t = FloatArray(MAX)
    private val dur = FloatArray(MAX)
    private val size = FloatArray(MAX)
    private val color = IntArray(MAX)
    private var next = 0

    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = 0xFFFFFFFF.toInt()
    }
    private val path = android.graphics.Path()

    fun spawn(x: Float, y: Float, size: Float, color: Int, dur: Float = 0.16f) {
        val i = next
        next = (next + 1) % MAX
        this.x[i] = x
        this.y[i] = y
        this.t[i] = 0f
        this.dur[i] = dur
        this.size[i] = size
        this.color[i] = color
    }

    fun clear() {
        for (i in 0 until MAX) t[i] = dur[i]
    }

    fun update(dt: Float) {
        for (i in 0 until MAX) {
            if (t[i] < dur[i]) t[i] += dt
        }
    }

    fun draw(canvas: Canvas) {
        for (i in 0 until MAX) {
            if (t[i] >= dur[i]) continue
            val k = t[i] / dur[i]
            val r = size[i] * (0.45f + 0.75f * k)
            fill.color = color[i]
            fill.alpha = ((1f - k) * 255f).toInt()
            path.reset()
            val spikes = 8
            for (s in 0 until spikes * 2) {
                val ang = (s.toFloat() / (spikes * 2)) * 6.2831855f + 0.3f
                val rad = if (s % 2 == 0) r else r * 0.38f
                val px = x[i] + cos(ang) * rad
                val py = y[i] + sin(ang) * rad
                if (s == 0) path.moveTo(px, py) else path.lineTo(px, py)
            }
            path.close()
            canvas.drawPath(path, fill)
            ring.alpha = ((1f - k) * 255f).toInt()
            ring.strokeWidth = 5f * (1f - k)
            canvas.drawCircle(x[i], y[i], r * 1.05f, ring)
        }
    }

    companion object {
        const val MAX = 6
    }
}
