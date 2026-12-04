package com.saanjh.arena

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import kotlin.math.sin

/** Draws a fighter from its pose. All paints and paths are preallocated. */
class FighterRenderer {
    private val joints = Joints()
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val path = Path()
    private val oval = RectF()
    private val white = 0xFFFFFFFF.toInt()

    fun shadow(canvas: Canvas, f: Fighter) {
        val h = GameConfig.clamp((GameConfig.FLOOR_Y - f.y) / 420f, 0f, 1f)
        val lying = f.state == FState.KO && f.grounded
        val rx = (if (lying) 150f else 96f) * (1f - h * 0.45f)
        val ry = 17f * (1f - h * 0.3f)
        fill.color = 0xFF000000.toInt()
        fill.alpha = (0.4f * (1f - h * 0.5f) * 255f).toInt()
        canvas.drawOval(f.x - rx, GameConfig.FLOOR_Y + 4f - ry, f.x + rx, GameConfig.FLOOR_Y + 4f + ry, fill)
    }

    private fun limb(canvas: Canvas, x1: Float, y1: Float, x2: Float, y2: Float, w: Float, color: Int, outline: Int) {
        stroke.color = outline
        stroke.strokeWidth = w + 8f
        canvas.drawLine(x1, y1, x2, y2, stroke)
        stroke.color = color
        stroke.strokeWidth = w
        canvas.drawLine(x1, y1, x2, y2, stroke)
    }

    private fun disc(canvas: Canvas, x: Float, y: Float, r: Float, color: Int, outline: Int) {
        fill.color = outline
        canvas.drawCircle(x, y, r + 4f, fill)
        fill.color = color
        canvas.drawCircle(x, y, r, fill)
    }

    fun draw(canvas: Canvas, f: Fighter) {
        Skeleton.solve(f.pose, f.facing, f.x, f.y, f.grounded, joints)
        val j = joints
        val st = f.style
        val fl = f.flash > 0f
        val o = st.outline
        val skin = if (fl) white else st.skin
        val skinD = if (fl) white else st.skinDark
        val top = if (fl) white else st.top
        val topD = if (fl) white else st.topDark
        val pants = if (fl) white else st.pants
        val pantsD = if (fl) white else st.pantsDark
        val band = if (fl) white else st.band
        val hair = if (fl) white else st.hair
        val d = f.facing

        // Back arm and leg (shaded).
        limb(canvas, j.shX, j.shY, j.bElbowX, j.bElbowY, 27f, topD, o)
        limb(canvas, j.bElbowX, j.bElbowY, j.bHandX, j.bHandY, 22f, skinD, o)
        disc(canvas, j.bHandX, j.bHandY, 16f, skinD, o)
        limb(canvas, j.hipX, j.hipY, j.bKneeX, j.bKneeY, 37f, pantsD, o)
        limb(canvas, j.bKneeX, j.bKneeY, j.bFootX, j.bFootY, 30f, pantsD, o)
        limb(canvas, j.bFootX - 8f * d, j.bFootY + 4f, j.bFootX + 30f * d, j.bFootY + 6f, 20f, skinD, o)

        // Neck, torso, sash.
        limb(canvas, j.shX, j.shY, j.headX, j.headY, 20f, skin, o)
        limb(canvas, j.hipX, j.hipY, j.shX, j.shY, 64f, top, o)
        limb(canvas, j.hipX - 26f, j.hipY - 8f, j.hipX + 26f, j.hipY - 8f, 18f, band, o)

        // Front leg.
        limb(canvas, j.hipX, j.hipY, j.fKneeX, j.fKneeY, 37f, pants, o)
        limb(canvas, j.fKneeX, j.fKneeY, j.fFootX, j.fFootY, 30f, pants, o)
        limb(canvas, j.fFootX - 8f * d, j.fFootY + 4f, j.fFootX + 30f * d, j.fFootY + 6f, 20f, skin, o)

        // Head, drawn in a mirrored local space so +x is always "forward".
        canvas.save()
        canvas.translate(j.headX, j.headY)
        canvas.scale(d, 1f)
        val r = Skeleton.HEAD_R
        for (k in 0 until 2) {
            path.reset()
            path.moveTo(-r + 2f, -14f)
            for (i in 1..5) {
                val px = -r + 2f - i * 17f
                val py = -14f + i * 5f + sin(f.clock * 9f + i * 0.9f + k * 1.7f) * (4f + i * 1.2f) + k * 8f
                path.lineTo(px, py)
            }
            stroke.color = o
            stroke.strokeWidth = 13f - k * 2f
            canvas.drawPath(path, stroke)
            stroke.color = band
            stroke.strokeWidth = 9f - k * 2f
            canvas.drawPath(path, stroke)
        }
        disc(canvas, 0f, 0f, r, skin, o)
        fill.color = hair
        path.reset()
        oval.set(-r - 3f, -r - 3f, r + 3f, r + 3f)
        path.addArc(oval, -47f, -161.7f)
        path.close()
        canvas.drawPath(path, fill)
        stroke.color = band
        stroke.strokeWidth = 11f
        stroke.strokeCap = Paint.Cap.BUTT
        canvas.drawLine(-r + 1f, -13f, r - 2f, -17f, stroke)
        stroke.strokeCap = Paint.Cap.ROUND
        fill.color = 0xFF120A0A.toInt()
        canvas.drawOval(r * 0.5f - 4.5f, -8f, r * 0.5f + 4.5f, 4f, fill)
        stroke.color = hair
        stroke.strokeWidth = 4f
        canvas.drawLine(r * 0.2f, -8f, r * 0.82f, -5f, stroke)
        canvas.restore()

        // Front arm on top.
        limb(canvas, j.shX, j.shY, j.fElbowX, j.fElbowY, 28f, top, o)
        limb(canvas, j.fElbowX, j.fElbowY, j.fHandX, j.fHandY, 23f, skin, o)
        disc(canvas, j.fHandX, j.fHandY, 18f, skin, o)
    }
}
