package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import kotlin.math.hypot
import kotlin.math.max

class EditorRects {
    val bar = RectF()
    val sizeTrack = RectF()
    val opacityTrack = RectF()
    val reset = RectF()
    val defaults = RectF()
    val cancel = RectF()
    val save = RectF()
}

/** Toolbar geometry, shared by the UI thread (hit testing) and the game thread (drawing). */
object EditorLayout {
    fun compute(vw: Float, r: EditorRects) {
        val w = kotlin.math.min(vw - 80f, 1760f)
        val x0 = (vw - w) / 2f
        val y0 = 24f
        val h = 124f
        val s = w / 1760f
        r.bar.set(x0, y0, x0 + w, y0 + h)
        r.sizeTrack.set(x0 + 300f * s, y0, x0 + 560f * s, y0 + h)
        r.opacityTrack.set(x0 + 760f * s, y0, x0 + 1020f * s, y0 + h)
        r.reset.set(x0 + 1070f * s, y0 + 14f, x0 + 1230f * s, y0 + h - 14f)
        r.defaults.set(x0 + 1246f * s, y0 + 14f, x0 + 1430f * s, y0 + h - 14f)
        r.cancel.set(x0 + 1446f * s, y0 + 14f, x0 + 1600f * s, y0 + h - 14f)
        r.save.set(x0 + 1616f * s, y0 + 14f, x0 + 1744f * s, y0 + h - 14f)
    }
}

/**
 * Custom control editor state.
 *
 * Drag a button to move it, drag the corner dot to resize it, or use the
 * sliders for size and opacity. Every change is clamped so a button can never
 * leave the playable stage. The draft is owned by the game thread; the UI
 * thread only posts pointer gestures (see [UiAction.EditorDown] etc.).
 */
class ControlEditor(private val controls: TouchControls, private val menus: MenuRenderer) {
    var draft = ControlLayout()
        private set

    @Volatile
    var selected = 2
        private set

    private var dragging = false
    private var originX = 0f
    private var originY = 0f
    private var origOx = 0f
    private var origOy = 0f

    /** Pointer currently dragging, or -1. Written by the UI thread. */
    @Volatile
    var activePointer = -1

    @Volatile
    var activeMode = 0

    private val rects = EditorRects()
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 4f
        pathEffect = DashPathEffect(floatArrayOf(16f, 12f), 0f)
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
    }
    private val hint = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.SANS_SERIF }

    fun open(current: ControlLayout) {
        draft = current.copy()
        selected = 2
        dragging = false
    }

    fun defaults(aspect: Float) {
        val d = ControlLayout()
        ControlLayout.clampAll(d, aspect)
        draft = d
        dragging = false
    }

    fun resetSelected(aspect: Float) {
        draft.pos[selected].set(ControlLayout.defaultFor(selected))
        ControlLayout.clamp(draft.pos[selected], aspect)
        dragging = false
    }

    fun select(i: Int) {
        selected = i
    }

    fun down(target: Int, mode: Int, x: Float, y: Float, vw: Float) {
        selected = target
        dragging = mode == MOVE || mode == RESIZE
        originX = x
        originY = y
        origOx = draft.pos[target].ox
        origOy = draft.pos[target].oy
        if (mode == SLIDER_SIZE) sizeFromX(x, vw) else if (mode == SLIDER_OPACITY) opacityFromX(x, vw)
    }

    fun drag(mode: Int, target: Int, x: Float, y: Float, vw: Float) {
        if (target != selected) return
        val p = draft.pos[target]
        val side = ControlId.values()[target].side
        val aspect = vw / GameConfig.VH
        when (mode) {
            MOVE -> {
                if (!dragging) return
                val dx = (x - originX) / GameConfig.VH
                val dy = (y - originY) / GameConfig.VH
                p.ox = origOx + (if (side < 0) dx else -dx)
                p.oy = origOy - dy
                ControlLayout.clamp(p, aspect)
            }
            RESIZE -> {
                if (!dragging) return
                val cx = (if (side < 0) p.ox else aspect - p.ox) * GameConfig.VH
                val cy = GameConfig.VH - p.oy * GameConfig.VH
                p.size = hypot(x - cx, y - cy) * 2f / GameConfig.VH
                ControlLayout.clamp(p, aspect)
            }
            SLIDER_SIZE -> sizeFromX(x, vw)
            SLIDER_OPACITY -> opacityFromX(x, vw)
        }
    }

    fun up() {
        dragging = false
    }

    private fun sizeFromX(x: Float, vw: Float) {
        EditorLayout.compute(vw, rects)
        val k = ((x - rects.sizeTrack.left) / rects.sizeTrack.width()).coerceIn(0f, 1f)
        val p = draft.pos[selected]
        p.size = ControlLayout.MIN_SIZE + (ControlLayout.MAX_SIZE - ControlLayout.MIN_SIZE) * k
        ControlLayout.clamp(p, vw / GameConfig.VH)
    }

    private fun opacityFromX(x: Float, vw: Float) {
        EditorLayout.compute(vw, rects)
        val k = ((x - rects.opacityTrack.left) / rects.opacityTrack.width()).coerceIn(0f, 1f)
        val p = draft.pos[selected]
        p.opacity = ControlLayout.MIN_OPACITY + (1f - ControlLayout.MIN_OPACITY) * k
    }

    /** Control index under a point, or -1. */
    fun hit(x: Float, y: Float, vw: Float): Int {
        val l = draft
        for (i in l.pos.indices) {
            val p = l.pos[i]
            val cx = if (ControlId.values()[i].side < 0) p.ox * GameConfig.VH else vw - p.ox * GameConfig.VH
            val cy = GameConfig.VH - p.oy * GameConfig.VH
            val r = p.size * GameConfig.VH / 2f
            val dx = x - cx
            val dy = y - cy
            if (dx * dx + dy * dy <= r * r) return i
        }
        return -1
    }

    /** True when the point is on the selected button's resize dot. */
    fun hitHandle(x: Float, y: Float, vw: Float): Boolean {
        val p = draft.pos[selected]
        val cx = if (ControlId.values()[selected].side < 0) p.ox * GameConfig.VH else vw - p.ox * GameConfig.VH
        val cy = GameConfig.VH - p.oy * GameConfig.VH
        val r = p.size * GameConfig.VH / 2f
        val hx = cx + r * 0.7071f
        val hy = cy - r * 0.7071f
        val hr = max(44f, r * 0.3f)
        return hypot(x - hx, y - hy) <= hr
    }

    private fun overlapsOther(i: Int, aspect: Float): Boolean {
        val a = draft.pos[i]
        val sideA = ControlId.values()[i].side
        for (k in draft.pos.indices) {
            if (k == i) continue
            val b = draft.pos[k]
            val ax = if (sideA < 0) a.ox else aspect - a.ox
            val bx = if (ControlId.values()[k].side < 0) b.ox else aspect - b.ox
            val dx = ax - bx
            val dy = a.oy - b.oy
            val min = (a.size + b.size) / 2f * 0.94f
            if (dx * dx + dy * dy < min * min) return true
        }
        return false
    }

    fun draw(canvas: Canvas, vw: Float) {
        val aspect = vw / GameConfig.VH
        EditorLayout.compute(vw, rects)

        // Dim + safe boundary + HUD zone hints.
        fill.color = 0x9E080412.toInt()
        canvas.drawRect(0f, 0f, vw, GameConfig.VH, fill)
        stroke.color = 0x73FDE047
        val e = ControlLayout.EDGE * GameConfig.VH
        canvas.drawRoundRect(e, e, vw - e, GameConfig.VH - e, 16f, 16f, stroke)
        stroke.color = 0x38FFFFFF
        canvas.drawLine(0f, GameConfig.VH * 0.14f, vw, GameConfig.VH * 0.14f, stroke)
        hint.textSize = 28f
        hint.color = 0x66FFFFFF
        hint.textAlign = Paint.Align.CENTER
        canvas.drawText("HEALTH BARS + TIMER", vw / 2f, GameConfig.VH * 0.14f - 10f, hint)

        // Buttons.
        val clash = overlapsOther(selected, aspect)
        for (i in draft.pos.indices) {
            val isSel = i == selected
            val p = draft.pos[i]
            controls.drawControl(canvas, draft, i, false, if (isSel) 1f else max(p.opacity, 0.5f))
            if (!isSel) continue
            val cx = if (ControlId.values()[i].side < 0) p.ox * GameConfig.VH else vw - p.ox * GameConfig.VH
            val cy = GameConfig.VH - p.oy * GameConfig.VH
            val r = p.size * GameConfig.VH / 2f
            stroke.color = if (clash) 0xFFF87171.toInt() else 0xFFFDE047.toInt()
            stroke.strokeWidth = 5f
            canvas.drawCircle(cx, cy, r + 9f, stroke)
            fill.color = stroke.color
            canvas.drawCircle(cx + r * 0.7071f, cy - r * 0.7071f, max(20f, r * 0.16f), fill)
            fill.color = 0xFF1A0B2E.toInt()
            canvas.drawCircle(cx + r * 0.7071f, cy - r * 0.7071f, max(20f, r * 0.16f) * 0.45f, fill)
        }

        // Toolbar.
        val bar = rects.bar
        fill.color = 0xF0120824.toInt()
        canvas.drawRoundRect(bar, 18f, 18f, fill)
        stroke.color = 0x66FFB45A
        canvas.drawRoundRect(bar, 18f, 18f, stroke)

        val id = ControlId.values()[selected]
        val p = draft.pos[selected]
        text.textAlign = Paint.Align.CENTER
        text.textSize = 50f
        text.color = id.color
        canvas.drawText(id.label, bar.left + 150f, bar.top + 80f, text)

        slider(canvas, rects.sizeTrack, "SIZE", (p.size - ControlLayout.MIN_SIZE) / (ControlLayout.MAX_SIZE - ControlLayout.MIN_SIZE))
        slider(canvas, rects.opacityTrack, "OPACITY", (p.opacity - ControlLayout.MIN_OPACITY) / (1f - ControlLayout.MIN_OPACITY))

        menus.drawButton(canvas, MenuButton("RESET", rects.reset.left, rects.reset.top, rects.reset.width(), rects.reset.height(), UiAction.EditorReset))
        menus.drawButton(canvas, MenuButton("DEFAULTS", rects.defaults.left, rects.defaults.top, rects.defaults.width(), rects.defaults.height(), UiAction.EditorDefaults))
        menus.drawButton(canvas, MenuButton("CANCEL", rects.cancel.left, rects.cancel.top, rects.cancel.width(), rects.cancel.height(), UiAction.EditorCancel))
        menus.drawButton(canvas, MenuButton("SAVE", rects.save.left, rects.save.top, rects.save.width(), rects.save.height(), UiAction.EditorSave, true))

        hint.textSize = 28f
        hint.textAlign = Paint.Align.CENTER
        hint.color = if (clash) 0xFFFCA5A5.toInt() else 0xB3FFFFFF.toInt()
        canvas.drawText(
            if (clash) "This button overlaps another one" else "Drag a button to move it · drag its corner dot to resize · SAVE keeps the layout",
            vw / 2f, bar.bottom + 38f, hint
        )
    }

    private fun slider(canvas: Canvas, track: RectF, label: String, k: Float) {
        val y = track.top + 84f
        text.textAlign = Paint.Align.LEFT
        text.textSize = 26f
        text.color = 0xCCFFFFFF.toInt()
        canvas.drawText(label, track.left, track.top + 40f, text)
        fill.color = 0x40FFFFFF
        canvas.drawRoundRect(track.left, y - 6f, track.right, y + 6f, 6f, 6f, fill)
        val kx = track.left + track.width() * k.coerceIn(0f, 1f)
        fill.color = 0xFFFFB347.toInt()
        canvas.drawRoundRect(track.left, y - 6f, kx, y + 6f, 6f, 6f, fill)
        fill.color = Color.WHITE
        canvas.drawCircle(kx, y, 20f, fill)
    }

    companion object {
        const val MOVE = 1
        const val RESIZE = 2
        const val SLIDER_SIZE = 3
        const val SLIDER_OPACITY = 4
    }
}
