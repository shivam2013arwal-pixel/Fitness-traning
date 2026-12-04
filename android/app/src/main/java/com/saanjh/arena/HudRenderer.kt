package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.ceil

class Announce {
    var text = ""
    var sub = ""
    var t = 0f
    var dur = 1f

    val active: Boolean get() = t < dur
}

/** Health bars, round timer, names, win pips, combo counters and the announcer banner. */
class HudRenderer {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
    }
    private val bannerStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC)
        textAlign = Paint.Align.CENTER
        style = Paint.Style.STROKE
        strokeJoin = Paint.Join.ROUND
        color = 0xFF1A0B2E.toInt()
    }
    private val bannerFill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC)
        textAlign = Paint.Align.CENTER
    }
    private val path = Path()
    private var gradP1: LinearGradient? = null
    private var gradP2: LinearGradient? = null
    private var gradKey = -1f

    private fun para(x0: Float, x1: Float, y: Float, h: Float) {
        val sk = 12f
        path.reset()
        path.moveTo(x0 + sk, y)
        path.lineTo(x1 + sk, y)
        path.lineTo(x1 - sk, y + h)
        path.lineTo(x0 - sk, y + h)
        path.close()
    }

    private fun bar(
        canvas: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        frac: Float,
        ghost: Float,
        anchorRight: Boolean,
        grad: LinearGradient?,
        low: Boolean,
        pulse: Boolean,
    ) {
        para(x, x + w, y, h)
        fill.color = 0xCC080412.toInt()
        canvas.drawPath(path, fill)
        if (ghost > frac + 0.002f) {
            val g0 = if (anchorRight) x + w * (1f - ghost) else x
            val g1 = if (anchorRight) x + w else x + w * ghost
            para(g0, g1, y, h)
            fill.color = 0xFFEF4444.toInt()
            canvas.drawPath(path, fill)
        }
        if (frac > 0.001f) {
            val h0 = if (anchorRight) x + w * (1f - frac) else x
            val h1 = if (anchorRight) x + w else x + w * frac
            para(h0, h1, y, h)
            if (low) {
                fill.color = if (pulse) 0xFFFCA5A5.toInt() else 0xFFEF4444.toInt()
            } else {
                fill.shader = grad
                fill.color = 0xFFFBBF24.toInt()
            }
            canvas.drawPath(path, fill)
            fill.shader = null
        }
        fill.color = 0x38FFFFFF
        canvas.drawRect(x + 4f, y + 7f, x + w - 4f, y + 14f, fill)
        para(x, x + w, y, h)
        stroke.color = 0xFFFDE68A.toInt()
        stroke.strokeWidth = 4f
        canvas.drawPath(path, stroke)
    }

    fun draw(
        canvas: Canvas,
        vw: Float,
        p1: Fighter,
        p2: Fighter,
        timer: Float,
        wins: IntArray,
        ann: Announce,
        fps: Int,
        showFps: Boolean,
    ) {
        val cx = vw / 2f
        val margin = 215f
        val gap = 98f
        val y = 44f
        val h = 46f
        val barW = cx - gap - margin

        if (gradKey != vw) {
            gradKey = vw
            gradP1 = LinearGradient(margin, 0f, margin + barW, 0f, intArrayOf(0xFFFDE047.toInt(), 0xFFF97316.toInt()), null, Shader.TileMode.CLAMP)
            gradP2 = LinearGradient(vw - margin - barW, 0f, vw - margin, 0f, intArrayOf(0xFF2563EB.toInt(), 0xFF67E8F9.toInt()), null, Shader.TileMode.CLAMP)
        }

        val pulse = System.currentTimeMillis() % 450L < 225L
        bar(canvas, margin, y, barW, h, p1.hp / GameConfig.MAX_HP, p1.ghost / GameConfig.MAX_HP, true, gradP1, p1.hp <= 25f, pulse)
        bar(canvas, vw - margin - barW, y, barW, h, p2.hp / GameConfig.MAX_HP, p2.ghost / GameConfig.MAX_HP, false, gradP2, p2.hp <= 25f, pulse)

        text.color = 0xFFFFE9C4.toInt()
        text.textSize = 38f
        text.textAlign = Paint.Align.LEFT
        canvas.drawText(p1.name, margin + 2f, y + h + 42f, text)
        text.textAlign = Paint.Align.RIGHT
        canvas.drawText(p2.name, vw - margin - 2f, y + h + 42f, text)

        // Round win pips next to the timer.
        stroke.color = 0xFFFDE68A.toInt()
        stroke.strokeWidth = 3f
        for (i in 0 until GameConfig.WINS_NEEDED) {
            val py = y + h + 30f
            for (side in 0..1) {
                val px = if (side == 0) cx - gap - 14f - i * 38f else cx + gap + 14f + i * 38f
                path.reset()
                path.moveTo(px, py - 12f)
                path.lineTo(px + 12f, py)
                path.lineTo(px, py + 12f)
                path.lineTo(px - 12f, py)
                path.close()
                fill.color = if (wins[side] > i) 0xFFFBBF24.toInt() else 0xB3080412.toInt()
                canvas.drawPath(path, fill)
                canvas.drawPath(path, stroke)
            }
        }

        // Timer, top centre.
        fill.color = 0xEB0C061A.toInt()
        canvas.drawCircle(cx, 92f, 60f, fill)
        stroke.color = 0xFFFBBF24.toInt()
        stroke.strokeWidth = 6f
        canvas.drawCircle(cx, 92f, 60f, stroke)
        text.textAlign = Paint.Align.CENTER
        text.textSize = 76f
        text.color = if (timer <= 10f) 0xFFFF6B6B.toInt() else Color.WHITE
        canvas.drawText(ceil(timer.toDouble()).toInt().toString(), cx, 119f, text)

        // Combo counters.
        if (p1.combo >= 2) combo(canvas, "${p1.combo} HITS!", margin + 4f, 262f, Paint.Align.LEFT, 0xFFFFD166.toInt())
        if (p2.combo >= 2) combo(canvas, "${p2.combo} HITS!", vw - margin - 4f, 262f, Paint.Align.RIGHT, 0xFF7DD3FC.toInt())

        // Announcer banner.
        if (ann.active) {
            val k = ann.t / ann.dur
            val inK = (ann.t / 0.16f).coerceAtMost(1f)
            val ease = 1f - (1f - inK) * (1f - inK)
            val scale = 1f + (1f - ease) * 1.5f
            val alpha = if (k > 0.78f) ((1f - k) / 0.22f).coerceAtLeast(0f) else (ann.t / 0.06f).coerceAtMost(1f)
            canvas.save()
            canvas.translate(cx, 300f)
            canvas.scale(scale, scale)
            bannerStroke.textSize = 170f
            bannerStroke.strokeWidth = 20f
            bannerStroke.alpha = (alpha * 255f).toInt()
            canvas.drawText(ann.text, 0f, 0f, bannerStroke)
            bannerFill.textSize = 170f
            bannerFill.color = 0xFFFFD166.toInt()
            bannerFill.alpha = (alpha * 255f).toInt()
            canvas.drawText(ann.text, 0f, 0f, bannerFill)
            if (ann.sub.isNotEmpty()) {
                bannerStroke.textSize = 64f
                bannerStroke.strokeWidth = 10f
                canvas.drawText(ann.sub, 0f, 96f, bannerStroke)
                bannerFill.textSize = 64f
                bannerFill.color = Color.WHITE
                canvas.drawText(ann.sub, 0f, 96f, bannerFill)
            }
            canvas.restore()
        }

        if (showFps) {
            text.textAlign = Paint.Align.LEFT
            text.textSize = 30f
            text.color = 0xCCFFFFFF.toInt()
            canvas.drawText("$fps FPS", 16f, 36f, text)
        }
    }

    private fun combo(canvas: Canvas, label: String, x: Float, y: Float, align: Paint.Align, color: Int) {
        text.textAlign = align
        text.textSize = 72f
        text.color = 0xFF1A0B2E.toInt()
        text.style = Paint.Style.STROKE
        text.strokeWidth = 10f
        text.strokeJoin = Paint.Join.ROUND
        canvas.drawText(label, x, y, text)
        text.style = Paint.Style.FILL
        text.color = color
        canvas.drawText(label, x, y, text)
    }
}
