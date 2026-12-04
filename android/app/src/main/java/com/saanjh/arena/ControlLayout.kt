package com.saanjh.arena

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * On-screen buttons. [side] is the edge the button is anchored to:
 * -1 = left edge, +1 = right edge.
 */
enum class ControlId(val label: String, val side: Int, val color: Int) {
    LEFT("LEFT", -1, 0xFF7DD3FC.toInt()),
    RIGHT("RIGHT", -1, 0xFF7DD3FC.toInt()),
    PUNCH("PUNCH", 1, 0xFFFBBF24.toInt()),
    KICK("KICK", 1, 0xFFFB7185.toInt()),
    BLOCK("BLOCK", 1, 0xFFC4B5FD.toInt()),
    JUMP("JUMP", 1, 0xFF86EFAC.toInt())
}

/**
 * Placement of one button, in units of the stage height so it is resolution
 * independent:
 *  - [ox]: distance of the centre from its anchor edge
 *  - [oy]: distance of the centre from the bottom edge
 *  - [size]: diameter
 *  - [opacity]: 0.2 .. 1
 */
class ControlPos(var ox: Float, var oy: Float, var size: Float, var opacity: Float) {
    fun copy(): ControlPos = ControlPos(ox, oy, size, opacity)

    fun set(o: ControlPos) {
        ox = o.ox
        oy = o.oy
        size = o.size
        opacity = o.opacity
    }
}

class ControlLayout {
    val pos: Array<ControlPos> = Array(ControlId.values().size) { i -> defaultFor(i).copy() }

    fun copy(): ControlLayout {
        val l = ControlLayout()
        for (i in pos.indices) l.pos[i].set(pos[i])
        return l
    }

    companion object {
        const val MIN_SIZE = 0.16f
        const val MAX_SIZE = 0.62f
        const val MIN_OPACITY = 0.2f

        /** Gap kept between a button and the stage edge. */
        const val EDGE = 0.02f

        /**
         * Defaults: LEFT / RIGHT bottom-left (0.30H), PUNCH / KICK on the
         * bottom row and BLOCK / JUMP on the top row of a 2x2 thumb grid
         * bottom-right (0.27H each). The clusters are anchored to opposite
         * edges, so even on the narrowest supported screen (16:9 = 1.78H)
         * there is a gap of about 0.17H between them, and neither reaches the
         * health bars at the top.
         */
        fun defaultFor(i: Int): ControlPos = when (i) {
            0 -> ControlPos(0.31f, 0.30f, 0.30f, 0.8f) // LEFT
            1 -> ControlPos(0.69f, 0.30f, 0.30f, 0.8f) // RIGHT
            2 -> ControlPos(0.63f, 0.28f, 0.27f, 0.8f) // PUNCH
            3 -> ControlPos(0.27f, 0.28f, 0.27f, 0.8f) // KICK
            4 -> ControlPos(0.63f, 0.64f, 0.27f, 0.8f) // BLOCK
            else -> ControlPos(0.27f, 0.64f, 0.27f, 0.8f) // JUMP
        }

        /** Keeps a button fully inside the playable stage. */
        fun clamp(p: ControlPos, aspect: Float) {
            p.size = GameConfig.clamp(p.size, MIN_SIZE, MAX_SIZE)
            p.opacity = GameConfig.clamp(p.opacity, MIN_OPACITY, 1f)
            val r = p.size / 2f + EDGE
            p.ox = GameConfig.clamp(p.ox, r, aspect - r)
            p.oy = GameConfig.clamp(p.oy, r, 1f - r)
        }

        fun clampAll(l: ControlLayout, aspect: Float) {
            for (p in l.pos) clamp(p, aspect)
        }

        fun load(ctx: Context): ControlLayout {
            val l = ControlLayout()
            val raw = ctx.getSharedPreferences(Prefs.NAME, Context.MODE_PRIVATE).getString(Prefs.KEY_LAYOUT, null) ?: return l
            try {
                val arr = JSONArray(raw)
                for (i in l.pos.indices) {
                    val o: JSONObject = arr.optJSONObject(i) ?: continue
                    val p = l.pos[i]
                    p.ox = o.optDouble("ox", p.ox.toDouble()).toFloat()
                    p.oy = o.optDouble("oy", p.oy.toDouble()).toFloat()
                    p.size = o.optDouble("size", p.size.toDouble()).toFloat()
                    p.opacity = o.optDouble("opacity", p.opacity.toDouble()).toFloat()
                }
            } catch (e: Exception) {
                // Corrupt layout: use defaults.
            }
            return l
        }

        fun save(ctx: Context, l: ControlLayout) {
            val arr = JSONArray()
            for (p in l.pos) {
                arr.put(
                    JSONObject()
                        .put("ox", p.ox.toDouble())
                        .put("oy", p.oy.toDouble())
                        .put("size", p.size.toDouble())
                        .put("opacity", p.opacity.toDouble())
                )
            }
            ctx.getSharedPreferences(Prefs.NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(Prefs.KEY_LAYOUT, arr.toString())
                .apply()
        }
    }
}
