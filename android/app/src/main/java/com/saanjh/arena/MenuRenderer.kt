package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.max

class MenuButton(
    val label: String,
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
    val action: UiAction,
    val primary: Boolean = false,
) {
    fun contains(px: Float, py: Float): Boolean = px >= x - 20f && px <= x + w + 20f && py >= y && py <= y + h
}

/** Canvas-drawn menus: main menu, pause, results, loading, settings, how-to. */
class MenuRenderer {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 4f
        strokeJoin = Paint.Join.ROUND
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
    }
    private val title = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC)
    }
    private val centered = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC)
    }
    private val body = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.SANS_SERIF }
    private val path = Path()
    private val fm = Paint.FontMetrics()
    private val panel = RectF()
    private val titleShader = LinearGradient(
        0f, 110f, 0f, 340f,
        intArrayOf(0xFFFFF3C4.toInt(), 0xFFFFB347.toInt(), 0xFFF97316.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP
    )
    private val shadeShader = LinearGradient(
        0f, 0f, 1f, 0f,
        intArrayOf(0xF00A0418.toInt(), 0x990A0418.toInt(), 0x0D0A0418), floatArrayOf(0f, 0.42f, 1f), Shader.TileMode.CLAMP
    )

    /** Draws text vertically centred inside [top] .. [top] + [h]. */
    private fun textCentered(canvas: Canvas, label: String, cx: Float, top: Float, h: Float, paint: Paint) {
        paint.getFontMetrics(fm)
        canvas.drawText(label, cx, top + h / 2f - (fm.ascent + fm.descent) / 2f, paint)
    }

    fun drawButton(canvas: Canvas, b: MenuButton) {
        val sk = 18f
        path.reset()
        path.moveTo(b.x + sk, b.y)
        path.lineTo(b.x + b.w + sk, b.y)
        path.lineTo(b.x + b.w - sk, b.y + b.h)
        path.lineTo(b.x - sk, b.y + b.h)
        path.close()
        fill.shader = null
        fill.color = if (b.primary) 0xFFF97316.toInt() else 0x8A1A0D30.toInt()
        canvas.drawPath(path, fill)
        stroke.color = if (b.primary) 0xFFFFE7B8.toInt() else 0x99FFFFFF.toInt()
        canvas.drawPath(path, stroke)
        text.color = if (b.primary) 0xFF2A0A00.toInt() else Color.WHITE
        text.textSize = b.h * 0.46f
        textCentered(canvas, b.label, b.x + b.w / 2f, b.y, b.h, text)
    }

    fun drawButtons(canvas: Canvas, buttons: List<MenuButton>) {
        for (b in buttons) drawButton(canvas, b)
    }

    private fun dim(canvas: Canvas, vw: Float, color: Int) {
        fill.shader = null
        fill.color = color
        canvas.drawRect(0f, 0f, vw, GameConfig.VH, fill)
    }

    private fun heading(canvas: Canvas, label: String, cx: Float, baseline: Float, size: Float, color: Int) {
        centered.textSize = size
        centered.color = 0xFF1A0B2E.toInt()
        centered.style = Paint.Style.STROKE
        centered.strokeWidth = size * 0.1f
        centered.strokeJoin = Paint.Join.ROUND
        canvas.drawText(label, cx, baseline, centered)
        centered.style = Paint.Style.FILL
        centered.color = color
        canvas.drawText(label, cx, baseline, centered)
    }

    fun drawMain(canvas: Canvas, vw: Float) {
        // Darken the left side so the menu reads over the attract fight.
        fill.shader = shadeShader
        canvas.save()
        canvas.scale(vw, 1f)
        canvas.drawRect(0f, 0f, 1f, GameConfig.VH, fill)
        canvas.restore()
        fill.shader = null

        text.textAlign = Paint.Align.LEFT
        text.textSize = 34f
        text.color = 0xFFFDBA74.toInt()
        text.letterSpacing = 0.3f
        canvas.drawText("DUSK FIGHTING LEAGUE", 100f, 100f, text)
        text.letterSpacing = 0f

        title.textSize = 150f
        title.shader = titleShader
        canvas.drawText("SAANJH", 92f, 215f, title)
        canvas.drawText("ARENA", 92f, 335f, title)
        title.shader = null
    }

    fun drawPause(canvas: Canvas, vw: Float) {
        dim(canvas, vw, 0xB306030E.toInt())
        heading(canvas, "PAUSED", vw / 2f, 140f, 110f, 0xFFFFD166.toInt())
    }

    fun drawPauseButton(canvas: Canvas, vw: Float) {
        val x = vw - 0.185f * GameConfig.VH
        val y = 0.035f * GameConfig.VH
        val s = 0.125f * GameConfig.VH
        fill.shader = null
        fill.color = 0xCC0C061A.toInt()
        canvas.drawRoundRect(x, y, x + s, y + s, s * 0.22f, s * 0.22f, fill)
        stroke.color = 0xFFFBBF24.toInt()
        stroke.strokeWidth = s * 0.07f
        canvas.drawRoundRect(x, y, x + s, y + s, s * 0.22f, s * 0.22f, stroke)
        fill.color = 0xFFFDE68A.toInt()
        canvas.drawRoundRect(x + s * 0.3f, y + s * 0.26f, x + s * 0.44f, y + s * 0.74f, 3f, 3f, fill)
        canvas.drawRoundRect(x + s * 0.56f, y + s * 0.26f, x + s * 0.7f, y + s * 0.74f, 3f, 3f, fill)
    }

    fun drawResult(canvas: Canvas, vw: Float, won: Boolean, w1: Int, w2: Int, seconds: Float, hits: Int, combo: Int, hp: Int) {
        dim(canvas, vw, 0xCC0A0418.toInt())
        val cx = vw / 2f
        heading(canvas, if (won) "VICTORY" else "DEFEAT", cx, 330f, 190f, if (won) 0xFFFFD166.toInt() else 0xFFF87171.toInt())
        centered.textSize = 54f
        centered.style = Paint.Style.FILL
        centered.color = 0xFFFFE9C4.toInt()
        canvas.drawText("ARJUN $w1 – $w2 RAKA", cx, 420f, centered)

        val s = max(0, seconds.toInt())
        val stats = arrayOf(
            "${s / 60}:${(s % 60).toString().padStart(2, '0')}" to "TIME",
            "$hits" to "HITS LANDED",
            "$combo" to "BEST COMBO",
            "$hp%" to "HEALTH LEFT",
        )
        val spacing = 330f
        for (i in stats.indices) {
            val x = cx + (i - 1.5f) * spacing
            centered.textSize = 66f
            centered.color = Color.WHITE
            canvas.drawText(stats[i].first, x, 560f, centered)
            centered.textSize = 30f
            centered.color = 0xA6FFFFFF.toInt()
            canvas.drawText(stats[i].second, x, 604f, centered)
        }
    }

    fun drawLoading(canvas: Canvas, vw: Float, progress: Float, label: String, arenaName: String) {
        dim(canvas, vw, 0xD60A0418.toInt())
        val cx = vw / 2f
        centered.style = Paint.Style.FILL
        centered.textSize = 36f
        centered.color = 0xFFFDBA74.toInt()
        canvas.drawText("ENTERING", cx, 400f, centered)
        heading(canvas, arenaName, cx, 520f, 120f, 0xFFFFD166.toInt())
        val bw = 700f
        val by = 600f
        fill.shader = null
        fill.color = 0x26FFFFFF
        canvas.drawRoundRect(cx - bw / 2f, by, cx + bw / 2f, by + 30f, 15f, 15f, fill)
        fill.shader = LinearGradient(cx - bw / 2f, 0f, cx + bw / 2f, 0f, intArrayOf(0xFFFDE047.toInt(), 0xFFF97316.toInt()), null, Shader.TileMode.CLAMP)
        val w = bw * progress.coerceIn(0f, 1f)
        if (w > 2f) canvas.drawRoundRect(cx - bw / 2f, by, cx - bw / 2f + w, by + 30f, 15f, 15f, fill)
        fill.shader = null
        body.textSize = 34f
        body.color = 0xBFFFFFFF.toInt()
        body.textAlign = Paint.Align.CENTER
        canvas.drawText(label, cx, 690f, body)
    }

    fun drawSettings(canvas: Canvas, vw: Float) {
        dim(canvas, vw, 0xC706030E.toInt())
        settingsPanel(vw, panel)
        fill.shader = null
        fill.color = 0xF0120824.toInt()
        canvas.drawRoundRect(panel, 20f, 20f, fill)
        stroke.color = 0x66FFB45A.toInt()
        canvas.drawRoundRect(panel, 20f, 20f, stroke)
        title.textSize = 72f
        title.shader = null
        title.color = 0xFFFFD166.toInt()
        canvas.drawText("SETTINGS", panel.left + 60f, panel.top + 96f, title)
        text.textAlign = Paint.Align.LEFT
        text.textSize = 44f
        text.color = 0xFFFFE9C4.toInt()
        for (i in SETTINGS_LABELS.indices) {
            canvas.drawText(SETTINGS_LABELS[i], panel.left + SETTINGS_LABEL_X, settingsRowY(i) + 66f, text)
        }
    }

    fun drawHow(canvas: Canvas, vw: Float) {
        dim(canvas, vw, 0xC706030E.toInt())
        val w = 1500f
        val x = (vw - w) / 2f
        panel.set(x, 70f, x + w, 1010f)
        fill.shader = null
        fill.color = 0xF0120824.toInt()
        canvas.drawRoundRect(panel, 20f, 20f, fill)
        stroke.color = 0x66FFB45A.toInt()
        canvas.drawRoundRect(panel, 20f, 20f, stroke)
        title.textSize = 72f
        title.shader = null
        title.color = 0xFFFFD166.toInt()
        canvas.drawText("HOW TO PLAY", x + 60f, 166f, title)
        var y = 250f
        for (i in HOW_KEYS.indices) {
            text.textAlign = Paint.Align.LEFT
            text.textSize = 42f
            text.color = 0xFFFDBA74.toInt()
            canvas.drawText(HOW_KEYS[i], x + 60f, y, text)
            body.textSize = 34f
            body.color = 0xE6FFFFFF.toInt()
            body.textAlign = Paint.Align.LEFT
            canvas.drawText(HOW_VALUES[i], x + 360f, y, body)
            y += 74f
        }
        body.textSize = 32f
        body.color = 0xCCFFFFFF.toInt()
        canvas.drawText("First to win two rounds takes the match. When the timer runs out,", x + 60f, y + 40f, body)
        canvas.drawText("the fighter with more health wins the round.", x + 60f, y + 84f, body)
        canvas.drawText("Move, resize and fade every button under CONTROLS.", x + 60f, y + 150f, body)
    }

    companion object {
        const val SETTINGS_LABEL_X = 60f
        const val SETTINGS_BTN_X = 620f
        const val SETTINGS_BTN_W = 220f
        const val SETTINGS_BTN_H = 96f
        const val SETTINGS_BTN_GAP = 18f

        val SETTINGS_LABELS = arrayOf("FRAME RATE", "SOUND", "DIFFICULTY", "ROUND TIME", "GRAPHICS", "SHOW FPS")

        private val HOW_KEYS = arrayOf("LEFT / RIGHT", "PUNCH", "KICK", "JUMP", "BLOCK", "PAUSE")
        private val HOW_VALUES = arrayOf(
            "Walk towards or away from your opponent",
            "Fast jab: short reach, quick recovery",
            "Slower, reaches further, hits harder",
            "Leap to reposition or dodge",
            "Hold to reduce damage to a small chip",
            "Button in the top-right corner",
        )

        fun settingsPanel(vw: Float, out: RectF) {
            val w = 1350f
            out.set((vw - w) / 2f, 50f, (vw + w) / 2f, 1030f)
        }

        fun settingsRowY(i: Int): Float = 190f + i * 112f
    }
}
