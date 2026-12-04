package com.saanjh.arena

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import java.util.Random
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

class ArenaPalette(
    val name: String,
    val skyColors: IntArray,
    val skyStops: FloatArray,
    val orbX: Float,
    val orbY: Float,
    val orbR: Float,
    val orbColor0: Int,
    val orbColor1: Int,
    val orbGlow: Int,
    val starAlpha: Float,
    val cloud: Int,
    val mountFar: Int,
    val mountNear: Int,
    val palace: Int,
    val rim: Int,
    val window: Int,
    val wall: Int,
    val wallTop: Int,
    val crowd: Int,
    val crowdLight: Int,
    val bannerA: Int,
    val bannerB: Int,
    val pillar: Int,
    val lantern: Int,
    val floorTop: Int,
    val floorBottom: Int,
    val tile: Int,
    val floorGlow: Int,
)

/**
 * Arena art is drawn procedurally into three pre-rendered layers
 * (far / mid / near), each exactly one arena wide and one virtual screen tall.
 * Every frame they are blitted with a parallax offset, so there is no path
 * work and no stretching.
 */
class ArenaRenderer {
    private var far: Bitmap? = null
    private var mid: Bitmap? = null
    private var near: Bitmap? = null
    private var palette = ARENAS[0]

    /** True once all three layers have been painted. */
    var ready = false

    private val dst = RectF(0f, 0f, GameConfig.WORLD_W, GameConfig.LAYER_H)
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val path = Path()
    private val rect = RectF()

    val topColor: Int get() = palette.skyColors[0]
    val bottomColor: Int get() = palette.floorBottom
    fun name(): String = palette.name

    fun begin(index: Int, pxScale: Float) {
        recycle()
        palette = ARENAS[index % ARENAS.size]
        val w = max(1, (GameConfig.WORLD_W * pxScale).roundToInt())
        val h = max(1, (GameConfig.LAYER_H * pxScale).roundToInt())
        far = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        mid = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        near = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        ready = false
    }

    fun recycle() {
        far?.recycle()
        mid?.recycle()
        near?.recycle()
        far = null
        mid = null
        near = null
        ready = false
    }

    private fun layerCanvas(b: Bitmap): Canvas {
        val c = Canvas(b)
        c.scale(b.width / GameConfig.WORLD_W, b.height / GameConfig.LAYER_H)
        return c
    }

    /** Sky, stars, sun / moon and clouds. */
    fun drawFar() {
        val b = far ?: return
        val c = layerCanvas(b)
        val pal = palette
        val rnd = Random((11 + pal.orbY.toInt()).toLong())

        // The strip above the scene (screen y < 0) continues the top sky colour.
        fill.shader = null
        fill.color = pal.skyColors[0]
        c.drawRect(0f, 0f, GameConfig.WORLD_W, GameConfig.LAYER_H, fill)
        c.translate(0f, GameConfig.ARENA_SHIFT)

        fill.shader = LinearGradient(0f, 0f, 0f, 700f, pal.skyColors, pal.skyStops, Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, GameConfig.WORLD_W, GameConfig.VH, fill)
        fill.shader = null

        fill.color = 0xFFFFFFFF.toInt()
        for (i in 0 until 170) {
            val x = rnd.nextFloat() * GameConfig.WORLD_W
            val y = rnd.nextFloat() * rnd.nextFloat() * 470f
            val r = 0.7f + rnd.nextFloat() * 1.5f
            fill.alpha = (pal.starAlpha * (0.3f + rnd.nextFloat() * 0.7f) * 255f).toInt()
            c.drawCircle(x, y, r, fill)
        }
        fill.alpha = 255

        fill.shader = RadialGradient(
            pal.orbX, pal.orbY, pal.orbR * 3.6f,
            intArrayOf(pal.orbGlow, 0x00000000), floatArrayOf(0.14f, 1f), Shader.TileMode.CLAMP
        )
        c.drawRect(0f, 0f, GameConfig.WORLD_W, 780f, fill)
        fill.shader = RadialGradient(
            pal.orbX, pal.orbY - pal.orbR * 0.2f, pal.orbR,
            intArrayOf(pal.orbColor0, pal.orbColor1), floatArrayOf(0.1f, 1f), Shader.TileMode.CLAMP
        )
        c.drawCircle(pal.orbX, pal.orbY, pal.orbR, fill)
        fill.shader = null

        fill.color = pal.cloud
        for (i in 0 until 10) {
            val cx = rnd.nextFloat() * GameConfig.WORLD_W
            val cy = 170f + rnd.nextFloat() * 420f
            val w = 220f + rnd.nextFloat() * 380f
            val h = 13f + rnd.nextFloat() * 22f
            fill.alpha = ((0.14f + rnd.nextFloat() * 0.2f) * 255f).toInt()
            c.drawOval(cx - w, cy - h, cx + w, cy + h, fill)
            c.drawOval(cx + w * 0.22f - w * 0.55f, cy - h * 0.9f - h * 0.8f, cx + w * 0.22f + w * 0.55f, cy - h * 0.9f + h * 0.8f, fill)
        }
        fill.alpha = 255

        ridge(c, rnd, 640f, 150f, pal.mountFar, 0.0042f)
        ridge(c, rnd, 690f, 110f, pal.mountNear, 0.0061f)
    }

    private fun ridge(c: Canvas, rnd: Random, baseY: Float, amp: Float, color: Int, freq: Float) {
        val p1 = rnd.nextFloat() * TAU
        val p2 = rnd.nextFloat() * TAU
        val p3 = rnd.nextFloat() * TAU
        fill.color = color
        path.reset()
        path.moveTo(0f, GameConfig.VH)
        var x = 0f
        while (x <= GameConfig.WORLD_W) {
            val y = baseY - amp * (0.5f + 0.3f * sin(x * freq + p1) + 0.18f * sin(x * freq * 2.7f + p2) + 0.07f * sin(x * freq * 7.3f + p3))
            path.lineTo(x, y)
            x += 16f
        }
        path.lineTo(GameConfig.WORLD_W, GameConfig.VH)
        path.close()
        c.drawPath(path, fill)
    }

    /** Palace skyline, outer wall, palms. */
    fun drawMid() {
        val b = mid ?: return
        val c = layerCanvas(b)
        c.translate(0f, GameConfig.ARENA_SHIFT)
        val pal = palette
        val rnd = Random(23)
        val w = GameConfig.WORLD_W

        path.reset()
        // Outer wall with crenellations.
        path.addRect(0f, 650f, w, 740f, Path.Direction.CW)
        var x = 0f
        while (x < w) {
            path.addRect(x, 632f, x + 26f, 652f, Path.Direction.CW)
            x += 44f
        }
        // Main block.
        path.addRect(720f, 480f, 1680f, 670f, Path.Direction.CW)
        // Central onion dome.
        path.addCircle(1200f, 430f, 118f, Path.Direction.CW)
        path.moveTo(1200f, 246f)
        path.lineTo(1166f, 334f)
        path.lineTo(1234f, 334f)
        path.close()
        path.addRect(1196f, 216f, 1204f, 252f, Path.Direction.CW)
        // Side domes.
        for (cx in floatArrayOf(900f, 1500f)) {
            path.addCircle(cx, 470f, 66f, Path.Direction.CW)
            path.moveTo(cx, 372f)
            path.lineTo(cx - 22f, 420f)
            path.lineTo(cx + 22f, 420f)
            path.close()
            path.addRect(cx - 3f, 350f, cx + 3f, 376f, Path.Direction.CW)
        }
        // Minarets.
        for (cx in floatArrayOf(610f, 740f, 1660f, 1790f)) {
            path.addRect(cx - 20f, 360f, cx + 20f, 660f, Path.Direction.CW)
            path.addRect(cx - 28f, 420f, cx + 28f, 432f, Path.Direction.CW)
            path.addRect(cx - 28f, 520f, cx + 28f, 532f, Path.Direction.CW)
            path.addCircle(cx, 350f, 28f, Path.Direction.CW)
            path.moveTo(cx, 296f)
            path.lineTo(cx - 12f, 330f)
            path.lineTo(cx + 12f, 330f)
            path.close()
        }
        fill.color = pal.palace
        c.drawPath(path, fill)
        stroke.color = pal.rim
        stroke.strokeWidth = 2.5f
        stroke.alpha = (0.32f * 255f).toInt()
        c.drawPath(path, stroke)
        stroke.alpha = 255

        // Lit windows.
        fill.color = pal.window
        x = 760f
        while (x <= 1640f) {
            if (kotlin.math.abs(x - 1200f) >= 80f && rnd.nextFloat() >= 0.22f) {
                fill.alpha = ((0.5f + rnd.nextFloat() * 0.45f) * 255f).toInt()
                arch(c, x, 520f + (if (rnd.nextFloat() < 0.5f) 0f else 62f), 22f, 46f)
            }
            x += 60f
        }
        for (cx in floatArrayOf(610f, 740f, 1660f, 1790f)) {
            fill.alpha = (0.8f * 255f).toInt()
            arch(c, cx, 450f, 14f, 34f)
        }
        // Great gate.
        fill.alpha = (0.92f * 255f).toInt()
        arch(c, 1200f, 540f, 110f, 130f)
        fill.alpha = 255

        // Palms.
        val xs = floatArrayOf(130f, 270f, 420f, 1990f, 2140f, 2280f)
        val leans = floatArrayOf(40f, -30f, 26f, -26f, 34f, -40f)
        for (i in xs.indices) palm(c, xs[i], 720f, 250f + rnd.nextFloat() * 90f, leans[i], pal.palace, rnd)
    }

    private fun arch(c: Canvas, x: Float, y: Float, w: Float, h: Float) {
        path.reset()
        path.moveTo(x - w / 2f, y + h)
        path.lineTo(x - w / 2f, y + w / 2f)
        path.arcTo(RectF(x - w / 2f, y, x + w / 2f, y + w), 180f, 180f, false)
        path.lineTo(x + w / 2f, y + h)
        path.close()
        c.drawPath(path, fill)
    }

    private fun palm(c: Canvas, x: Float, baseY: Float, h: Float, lean: Float, color: Int, rnd: Random) {
        stroke.color = color
        stroke.strokeWidth = 13f
        path.reset()
        path.moveTo(x, baseY)
        path.quadTo(x + lean * 0.2f, baseY - h * 0.55f, x + lean, baseY - h)
        c.drawPath(path, stroke)
        val tx = x + lean
        val ty = baseY - h
        stroke.strokeWidth = 8f
        for (i in 0 until 9) {
            val a = Math.PI.toFloat() + (i / 8f) * Math.PI.toFloat()
            val len = 95f + rnd.nextFloat() * 40f
            path.reset()
            path.moveTo(tx, ty)
            path.quadTo(
                tx + kotlin.math.cos(a) * len * 0.6f,
                ty + sin(a) * len * 0.6f - 34f,
                tx + kotlin.math.cos(a) * len,
                ty + sin(a) * len * 0.45f + 46f
            )
            c.drawPath(path, stroke)
        }
    }

    /** Crowd, arena wall, pillars with lanterns and the stone floor. */
    fun drawNear() {
        val b = near ?: return
        val c = layerCanvas(b)
        c.translate(0f, GameConfig.ARENA_SHIFT)
        val pal = palette
        val rnd = Random(37)
        val w = GameConfig.WORLD_W
        val bottom = GameConfig.LAYER_H // the floor runs to the bottom of the layer

        // Crowd silhouettes behind the wall.
        for (row in 0 until 2) {
            val y = 678f + row * 26f
            var x = -10f
            while (x < w + 20f) {
                val r = 12f + rnd.nextFloat() * 4f
                fill.color = if (rnd.nextFloat() < 0.25f) pal.crowdLight else pal.crowd
                c.drawCircle(x, y - r, r, fill)
                c.drawOval(x - r * 1.5f, y + 14f - 20f, x + r * 1.5f, y + 14f + 20f, fill)
                if (rnd.nextFloat() < 0.13f) {
                    stroke.color = fill.color
                    stroke.strokeWidth = 7f
                    c.drawLine(x + r, y + 4f, x + r + 10f, y - 36f, stroke)
                }
                x += 30f + rnd.nextFloat() * 10f
            }
        }

        // Arena wall.
        fill.color = pal.wall
        c.drawRect(0f, 716f, w, 816f, fill)
        fill.color = pal.wallTop
        c.drawRect(0f, 711f, w, 721f, fill)
        var i = 0
        var x = 75f
        while (x < w) {
            fill.color = 0x4D000000.toInt()
            arch(c, x, 742f, 84f, 66f)
            fill.color = if (i % 2 == 0) pal.bannerA else pal.bannerB
            path.reset()
            path.moveTo(x - 12f, 716f)
            path.lineTo(x + 12f, 716f)
            path.lineTo(x + 12f, 758f)
            path.lineTo(x, 778f)
            path.lineTo(x - 12f, 758f)
            path.close()
            c.drawPath(path, fill)
            x += 150f
            i++
        }

        // Pillars with hanging lanterns.
        for (px in floatArrayOf(130f, 2270f)) {
            val inward = if (px < 1200f) 1f else -1f
            fill.color = pal.pillar
            c.drawRect(px - 34f, 300f, px + 34f, 820f, fill)
            c.drawRect(px - 52f, 288f, px + 52f, 316f, fill)
            c.drawRect(px - 50f, 790f, px + 50f, 816f, fill)
            fill.color = pal.rim
            fill.alpha = (0.25f * 255f).toInt()
            c.drawRect(px + inward * 26f - 3f, 316f, px + inward * 26f + 3f, 790f, fill)
            fill.alpha = 255
            val lx = px + inward * 96f
            stroke.color = pal.pillar
            stroke.strokeWidth = 8f
            path.reset()
            path.moveTo(px, 372f)
            path.lineTo(lx, 372f)
            path.lineTo(lx, 398f)
            c.drawPath(path, stroke)
            fill.shader = RadialGradient(
                lx, 424f, 170f,
                intArrayOf(pal.lantern, 0x59FFBE5A.toInt(), 0x00000000), floatArrayOf(0f, 0.25f, 1f), Shader.TileMode.CLAMP
            )
            fill.alpha = (0.85f * 255f).toInt()
            c.drawCircle(lx, 424f, 170f, fill)
            fill.shader = null
            fill.alpha = 255
            fill.color = pal.lantern
            c.drawRect(lx - 15f, 400f, lx + 15f, 446f, fill)
            fill.color = pal.pillar
            c.drawRect(lx - 19f, 396f, lx + 19f, 403f, fill)
            c.drawRect(lx - 19f, 444f, lx + 19f, 451f, fill)
        }

        // Stone floor.
        fill.shader = LinearGradient(0f, 806f, 0f, bottom, intArrayOf(pal.floorTop, pal.floorBottom), null, Shader.TileMode.CLAMP)
        c.drawRect(0f, 806f, w, bottom, fill)
        fill.shader = null

        c.save()
        c.translate(1200f, 812f)
        c.scale(1f, 0.3f)
        fill.shader = RadialGradient(0f, 0f, 820f, intArrayOf(pal.floorGlow, 0x00000000), null, Shader.TileMode.CLAMP)
        c.drawCircle(0f, 0f, 820f, fill)
        fill.shader = null
        c.restore()

        stroke.color = pal.tile
        stroke.strokeWidth = 3f
        path.reset()
        val spread = 1f + 2.1f * (bottom - 806f) / 274f
        for (k in -16..16) {
            path.moveTo(1200f + k * 84f, 806f)
            path.lineTo(1200f + k * 84f * spread, bottom)
        }
        for (k in 1..8) {
            val y = 806f + (bottom - 806f) * Math.pow((k / 8f).toDouble(), 1.7).toFloat()
            path.moveTo(0f, y)
            path.lineTo(w, y)
        }
        c.drawPath(path, stroke)

        // Centre emblem.
        stroke.strokeWidth = 4f
        c.drawOval(1200f - 380f, 930f - 62f, 1200f + 380f, 930f + 62f, stroke)
        c.drawOval(1200f - 320f, 930f - 52f, 1200f + 320f, 930f + 52f, stroke)
        path.reset()
        for (k in 0..12) {
            val a = (k / 12f) * TAU
            val rr = if (k % 2 == 0) 300f else 150f
            val ex = 1200f + kotlin.math.cos(a) * rr
            val ey = 930f + sin(a) * rr * 0.165f
            if (k == 0) path.moveTo(ex, ey) else path.lineTo(ex, ey)
        }
        c.drawPath(path, stroke)

        // Darken the lower part so the touch controls stay readable.
        fill.shader = LinearGradient(0f, 760f, 0f, bottom, intArrayOf(0x00000000, 0x99000000.toInt()), null, Shader.TileMode.CLAMP)
        c.drawRect(0f, 760f, w, bottom, fill)
        fill.shader = null
    }

    /** Blits the three layers with parallax. [left] is the world x of the left edge. */
    fun draw(canvas: Canvas, left: Float) {
        val f = far ?: return
        val m = mid ?: return
        val n = near ?: return
        val top = -GameConfig.ARENA_SHIFT
        canvas.save()
        canvas.translate(-left * 0.35f, top)
        canvas.drawBitmap(f, null, dst, paint)
        canvas.restore()
        canvas.save()
        canvas.translate(-left * 0.7f, top)
        canvas.drawBitmap(m, null, dst, paint)
        canvas.restore()
        canvas.save()
        canvas.translate(-left, top)
        canvas.drawBitmap(n, null, dst, paint)
        canvas.restore()
    }

    companion object {
        private const val TAU = 6.2831855f
        const val ARENA_COUNT = 2

        private val DUSK = ArenaPalette(
            "Dusk Courtyard",
            intArrayOf(0xFF140B33.toInt(), 0xFF3A1A5E.toInt(), 0xFF8A2F6B.toInt(), 0xFFE2553F.toInt(), 0xFFFBA94A.toInt(), 0xFFFFE2A0.toInt()),
            floatArrayOf(0f, 0.3f, 0.55f, 0.75f, 0.9f, 1f),
            1200f, 640f, 150f, 0xFFFFF6D0.toInt(), 0xFFFFB347.toInt(), 0x99FFAA46.toInt(), 0.8f,
            0xFFFFB38A.toInt(), 0xFF4B2467.toInt(), 0xFF33184F.toInt(), 0xFF22103A.toInt(), 0xFFFF9A52.toInt(), 0xFFFFC857.toInt(),
            0xFF2A1442.toInt(), 0xFF4A2568.toInt(), 0xFF160A29.toInt(), 0xFF2B1648.toInt(), 0xFFF97316.toInt(), 0xFFE11D48.toInt(),
            0xFF1C0D30.toInt(), 0xFFFFB347.toInt(), 0xFF6B3F63.toInt(), 0xFF1D1030.toInt(), 0x8C140823.toInt(), 0x61FF9646.toInt()
        )

        private val NIGHT = ArenaPalette(
            "Chandni Ghat",
            intArrayOf(0xFF050818.toInt(), 0xFF0D1B3D.toInt(), 0xFF1C3A6B.toInt(), 0xFF3B5D8F.toInt(), 0xFF7FA0C9.toInt()),
            floatArrayOf(0f, 0.4f, 0.7f, 0.9f, 1f),
            1200f, 250f, 92f, 0xFFFFFFFF.toInt(), 0xFFDBEAFE.toInt(), 0x66B4D2FF.toInt(), 1f,
            0xFF9DB8E8.toInt(), 0xFF12264A.toInt(), 0xFF0C1B38.toInt(), 0xFF0A1430.toInt(), 0xFF8FB6FF.toInt(), 0xFFFFD27A.toInt(),
            0xFF101C3D.toInt(), 0xFF22366A.toInt(), 0xFF070D20.toInt(), 0xFF12204A.toInt(), 0xFF38BDF8.toInt(), 0xFFF43F5E.toInt(),
            0xFF0A1228.toInt(), 0xFFFFCF70.toInt(), 0xFF2B3F6B.toInt(), 0xFF080E22.toInt(), 0x99050A19.toInt(), 0x47AAC8FF.toInt()
        )

        val ARENAS = arrayOf(DUSK, NIGHT)
    }
}
