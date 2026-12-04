package com.saanjh.arena

/**
 * Virtual coordinate system and gameplay constants.
 *
 * The game is simulated and drawn in "virtual units": the screen is always
 * [VH] units tall and [VH] * aspect units wide, with the aspect ratio clamped
 * to 16:9 .. 20:9. This keeps the arena identical on every phone; the canvas
 * is scaled uniformly, so nothing is ever stretched.
 */
object GameConfig {
    const val VH = 1080f
    const val MIN_ASPECT = 16f / 9f
    const val MAX_ASPECT = 20f / 9f

    /** Arena width in virtual units (a 20:9 screen shows all of it). */
    const val WORLD_W = 2400f

    /** Ground line the fighters stand on (above the touch controls). */
    const val FLOOR_Y = 760f

    /**
     * The arena art is painted this much lower inside its pre-rendered
     * layers, which leaves the bottom strip of the screen for the controls.
     */
    const val ARENA_SHIFT = 140f
    const val LAYER_H = VH + ARENA_SHIFT
    const val ARENA_PAD = 150f

    /** Fixed simulation step: movement is frame-rate independent. */
    const val STEP = 1f / 60f

    const val GRAVITY = 4200f
    const val JUMP_V = 1750f
    const val WALK_SPEED = 560f
    const val MIN_DIST = 135f
    const val MAX_HP = 100f

    /** The camera never zooms out further, so fighters stay readable. */
    const val MIN_ZOOM = 0.78f
    /** World width kept around both fighters so neither is clipped. */
    const val CAMERA_MARGIN = 620f

    const val WINS_NEEDED = 2

    fun clamp(v: Float, lo: Float, hi: Float): Float = if (v < lo) lo else if (v > hi) hi else v
}
