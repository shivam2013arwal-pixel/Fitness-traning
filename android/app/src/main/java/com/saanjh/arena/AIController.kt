package com.saanjh.arena

import kotlin.math.abs

class AiProfile(
    /** Chance to block an attack that is coming. */
    val block: Float,
    /** Reaction time before the block can start (seconds). */
    val react: Float,
    /** Chance to attack when in range and off cooldown. */
    val attack: Float,
    val minCd: Float,
    val varCd: Float,
)

object AiProfiles {
    val EASY = AiProfile(0.18f, 0.22f, 0.30f, 0.7f, 1.0f)
    val NORMAL = AiProfile(0.45f, 0.12f, 0.55f, 0.4f, 0.7f)
    val HARD = AiProfile(0.75f, 0.04f, 0.85f, 0.2f, 0.4f)

    fun of(i: Int): AiProfile = when (i) {
        0 -> EASY
        2 -> HARD
        else -> NORMAL
    }
}

/**
 * Small state machine that drives a fighter through the same input struct the
 * touch controls use, so the CPU and the player obey identical rules.
 */
class AIController {
    private var cooldown = 0.6f
    private var blockT = 0f
    private var moveDir = 0
    private var moveT = 0f
    private var rolled = false
    private var blockRoll = false
    private val out = FighterInput()

    fun reset() {
        cooldown = 0.6f
        blockT = 0f
        moveDir = 0
        moveT = 0f
        rolled = false
        blockRoll = false
    }

    /** @param passive when true the CPU only stands down (used once the round is over). */
    fun think(dt: Float, me: Fighter, opp: Fighter, profile: AiProfile, passive: Boolean): FighterInput {
        val o = out
        o.clear()
        cooldown -= dt
        val dist = abs(opp.x - me.x)
        val toward = if (opp.x >= me.x) 1 else -1

        if (passive || me.state == FState.KO || me.state == FState.WIN || me.state == FState.HIT) return o

        // Defence: notice an attack after a reaction delay and maybe block it.
        if (opp.attacking) {
            val m = Moves.of(opp.state)
            if (!rolled && opp.t >= profile.react) {
                rolled = true
                blockRoll = Math.random() < profile.block
            }
            if (blockRoll && opp.t < m.startup + m.active && dist < 360f) blockT = 0.22f
        } else {
            rolled = false
        }
        if (blockT > 0f) {
            blockT -= dt
            o.block = true
            return o
        }

        // Footwork.
        moveT -= dt
        if (moveT <= 0f) {
            moveT = 0.18f + Math.random().toFloat() * 0.45f
            moveDir = when {
                dist > 250f -> if (Math.random() < 0.9) toward else 0
                dist < 120f -> if (Math.random() < 0.5) -toward else 0
                else -> if (Math.random() < 0.3) toward else 0
            }
        }
        if (moveDir > 0) o.right = true else if (moveDir < 0) o.left = true

        // Offence.
        val free = me.state == FState.IDLE || me.state == FState.WALK
        if (free && me.grounded && cooldown <= 0f && dist < 245f) {
            val r = Math.random()
            if (r < profile.attack) {
                if (Math.random() < 0.6) o.punchPressed = true else o.kickPressed = true
                cooldown = profile.minCd + Math.random().toFloat() * profile.varCd
                moveT = 0f
            } else if (r < profile.attack + 0.03) {
                o.jumpPressed = true
                cooldown = 0.3f
            }
        }
        // Occasionally hop in from range.
        if (free && me.grounded && dist > 420f && dist < 800f && Math.random() < 0.25 * dt) o.jumpPressed = true
        return o
    }
}
