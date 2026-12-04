package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.util.SparseIntArray

/**
 * On-screen controls with full multitouch.
 *
 * Every active pointer is tracked independently, so the player can hold a
 * direction with one thumb and attack / jump / block with the other. A finger
 * that slides from one button to another switches cleanly, and a button stays
 * down until the last finger leaves it.
 */
class TouchControls(var layout: ControlLayout) {
    private val lock = Any()
    private val down = BooleanArray(N)
    private val latched = BooleanArray(N)
    private val pointers = SparseIntArray() // pointerId -> control index (or -1)
    private val counts = IntArray(N)

    /** Virtual width of the stage. */
    @Volatile
    var vw = GameConfig.VH * 16f / 9f

    @Volatile
    var enabled = false

    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
    }
    private val icons = Array(N) { Path() }
    private val iconDst = Path()
    private val matrix = Matrix()

    init {
        // Icons are authored in a 24 x 24 box.
        icons[0].apply { moveTo(16.5f, 3.5f); lineTo(5f, 12f); lineTo(16.5f, 20.5f); close() }
        icons[1].apply { moveTo(7.5f, 3.5f); lineTo(19f, 12f); lineTo(7.5f, 20.5f); close() }
        icons[2].addRoundRect(RectF(5f, 6.5f, 19f, 19f), 4.5f, 4.5f, Path.Direction.CW)
        icons[3].apply {
            moveTo(7f, 2.5f); lineTo(13.5f, 2.5f); lineTo(13.5f, 11.7f); lineTo(19.1f, 14.6f)
            lineTo(20.5f, 16.9f); lineTo(20.5f, 20.5f); lineTo(7f, 20.5f); close()
        }
        icons[4].apply {
            moveTo(12f, 2f); lineTo(20f, 5f); lineTo(20f, 11.2f); quadTo(20f, 18f, 12f, 22f)
            quadTo(4f, 18f, 4f, 11.2f); lineTo(4f, 5f); close()
        }
        icons[5].apply {
            moveTo(12f, 2.5f); lineTo(19.5f, 11f); lineTo(14.8f, 11f); lineTo(14.8f, 17.2f)
            lineTo(9.2f, 17.2f); lineTo(9.2f, 11f); lineTo(4.5f, 11f); close()
            addRect(5f, 19f, 19f, 21.4f, Path.Direction.CW)
        }
    }

    fun centerX(i: Int): Float {
        val p = layout.pos[i]
        return if (ControlId.values()[i].side < 0) p.ox * GameConfig.VH else vw - p.ox * GameConfig.VH
    }

    fun centerY(i: Int): Float = GameConfig.VH - layout.pos[i].oy * GameConfig.VH

    fun diameter(i: Int): Float = layout.pos[i].size * GameConfig.VH

    private fun hit(x: Float, y: Float): Int {
        for (i in 0 until N) {
            val cx = centerX(i)
            val cy = centerY(i)
            val r = diameter(i) / 2f * 1.12f // a little slop around the edge
            val dx = x - cx
            val dy = y - cy
            if (dx * dx + dy * dy <= r * r) return i
        }
        return -1
    }

    private fun sync() {
        counts.fill(0)
        for (k in 0 until pointers.size()) {
            val c = pointers.valueAt(k)
            if (c >= 0) counts[c]++
        }
        for (i in 0 until N) {
            val d = counts[i] > 0
            if (d && !down[i]) latched[i] = true
            down[i] = d
        }
    }

    fun onDown(pointerId: Int, x: Float, y: Float) {
        synchronized(lock) {
            if (!enabled) return
            pointers.put(pointerId, hit(x, y))
            sync()
        }
    }

    fun onMove(pointerId: Int, x: Float, y: Float) {
        synchronized(lock) {
            if (pointers.indexOfKey(pointerId) < 0) return
            pointers.put(pointerId, hit(x, y))
            sync()
        }
    }

    fun onUp(pointerId: Int) {
        synchronized(lock) {
            val idx = pointers.indexOfKey(pointerId)
            if (idx < 0) return
            pointers.removeAt(idx)
            sync()
        }
    }

    fun releaseAll() {
        synchronized(lock) {
            pointers.clear()
            for (i in 0 until N) {
                down[i] = false
                latched[i] = false
            }
        }
    }

    fun clearLatches() {
        synchronized(lock) {
            for (i in 0 until N) latched[i] = false
        }
    }

    /** Copies the live state into [inp] and consumes the press latches. */
    fun readInto(inp: FighterInput) {
        synchronized(lock) {
            inp.left = down[0]
            inp.right = down[1]
            inp.punch = down[2]
            inp.kick = down[3]
            inp.block = down[4]
            inp.jump = down[5]
            inp.punchPressed = latched[2]
            inp.kickPressed = latched[3]
            inp.jumpPressed = latched[5]
            latched[2] = false
            latched[3] = false
            latched[5] = false
        }
    }

    fun draw(canvas: Canvas) {
        val snapshot = layout
        synchronized(lock) {
            for (i in 0 until N) drawControl(canvas, snapshot, i, down[i], snapshot.pos[i].opacity)
        }
    }

    /** Draws one button from [l] (used by the game and by the control editor). */
    fun drawControl(canvas: Canvas, l: ControlLayout, i: Int, pressed: Boolean, opacity: Float) {
        val id = ControlId.values()[i]
        val p = l.pos[i]
        val cx = if (id.side < 0) p.ox * GameConfig.VH else vw - p.ox * GameConfig.VH
        val cy = GameConfig.VH - p.oy * GameConfig.VH
        val r = p.size * GameConfig.VH / 2f
        val rr = if (pressed) r * 0.92f else r
        val alpha = (opacity.coerceIn(0f, 1f) * 255f).toInt()

        fill.shader = null
        if (pressed) {
            fill.color = id.color
            fill.alpha = alpha
        } else {
            fill.color = 0xFF0A0618.toInt()
            fill.alpha = (opacity.coerceIn(0f, 1f) * 0.62f * 255f).toInt()
        }
        canvas.drawCircle(cx, cy, rr, fill)
        stroke.color = id.color
        stroke.alpha = alpha
        stroke.strokeWidth = r * 0.06f
        canvas.drawCircle(cx, cy, rr - stroke.strokeWidth / 2f, stroke)

        val big = i <= 1
        val s = if (big) rr * 1.15f / 12f else rr * 0.8f / 12f
        val iy = if (big) cy else cy - rr * 0.16f
        matrix.reset()
        matrix.setScale(s, s)
        matrix.postTranslate(cx - 12f * s, iy - 12f * s)
        icons[i].transform(matrix, iconDst)
        fill.color = if (pressed) Color.WHITE else id.color
        fill.alpha = alpha
        canvas.drawPath(iconDst, fill)

        text.color = if (pressed) Color.WHITE else id.color
        text.alpha = alpha
        text.textSize = rr * 0.3f
        canvas.drawText(id.label, cx, cy + rr * 0.66f, text)
    }

    companion object {
        private val N = ControlId.values().size
    }
}
