package com.saanjh.arena

import android.content.Context
import org.json.JSONObject

object Prefs {
    const val NAME = "saanjh_arena"
    const val KEY_FLIPPED = "screen_flipped"
    const val KEY_SETTINGS = "settings"
    const val KEY_LAYOUT = "layout"
}

/** Player options, persisted in SharedPreferences. */
class Settings {
    /** 30 or 60 frames per second. */
    var fps = 60
    var sound = true

    /** 0 easy, 1 normal, 2 hard. */
    var difficulty = 1

    /** Seconds per round. */
    var roundTime = 60

    /** 0 low, 1 medium, 2 high render resolution. */
    var quality = 1
    var showFps = false

    fun save(ctx: Context) {
        val json = JSONObject()
            .put("fps", fps)
            .put("sound", sound)
            .put("difficulty", difficulty)
            .put("roundTime", roundTime)
            .put("quality", quality)
            .put("showFps", showFps)
            .toString()
        ctx.getSharedPreferences(Prefs.NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(Prefs.KEY_SETTINGS, json)
            .apply()
    }

    companion object {
        private val ROUND_TIMES = intArrayOf(45, 60, 99)

        fun load(ctx: Context): Settings {
            val s = Settings()
            val raw = ctx.getSharedPreferences(Prefs.NAME, Context.MODE_PRIVATE).getString(Prefs.KEY_SETTINGS, null) ?: return s
            try {
                val o = JSONObject(raw)
                s.fps = if (o.optInt("fps", 60) == 30) 30 else 60
                s.sound = o.optBoolean("sound", true)
                s.difficulty = o.optInt("difficulty", 1).coerceIn(0, 2)
                s.roundTime = o.optInt("roundTime", 60).coerceIn(20, 99)
                s.quality = o.optInt("quality", 1).coerceIn(0, 2)
                s.showFps = o.optBoolean("showFps", false)
            } catch (e: Exception) {
                // Corrupt settings: fall back to defaults.
            }
            return s
        }

        fun nextRoundTime(current: Int): Int {
            val i = ROUND_TIMES.indexOf(current)
            return ROUND_TIMES[(i + 1) % ROUND_TIMES.size]
        }
    }
}
