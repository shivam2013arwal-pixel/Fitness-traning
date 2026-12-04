package com.saanjh.arena

import android.media.AudioManager
import android.media.ToneGenerator

/** Minimal sound effects using the platform tone generator (no audio assets). */
class SoundManager {
    private var tone: ToneGenerator? = null
    var enabled = true

    /** Create on the main thread (the generator needs a Looper-backed thread). */
    fun init() {
        if (tone != null) return
        try {
            tone = ToneGenerator(AudioManager.STREAM_MUSIC, 70)
        } catch (e: Exception) {
            tone = null
        }
    }

    fun release() {
        try {
            tone?.release()
        } catch (e: Exception) {
            // ignore
        }
        tone = null
    }

    private fun play(type: Int, ms: Int) {
        if (!enabled) return
        try {
            tone?.startTone(type, ms)
        } catch (e: Exception) {
            // ignore
        }
    }

    fun punch() = play(ToneGenerator.TONE_PROP_BEEP, 60)
    fun kick() = play(ToneGenerator.TONE_PROP_BEEP2, 90)
    fun block() = play(ToneGenerator.TONE_PROP_ACK, 50)
    fun jump() = play(ToneGenerator.TONE_PROP_ACK, 40)
    fun bell() = play(ToneGenerator.TONE_PROP_BEEP2, 300)
    fun ko() = play(ToneGenerator.TONE_CDMA_ABBR_REORDER, 400)
    fun click() = play(ToneGenerator.TONE_PROP_BEEP, 25)
    fun win() = play(ToneGenerator.TONE_PROP_ACK, 350)
    fun lose() = play(ToneGenerator.TONE_CDMA_ABBR_REORDER, 300)
}
