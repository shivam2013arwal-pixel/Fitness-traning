package com.saanjh.arena

import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

enum class FState { IDLE, WALK, JUMP, PUNCH, KICK, BLOCK, HIT, KO, WIN }

/** One frame of intent for a fighter (player touch input or the CPU). */
class FighterInput {
    var left = false
    var right = false
    var punch = false
    var kick = false
    var jump = false
    var block = false
    var punchPressed = false
    var kickPressed = false
    var jumpPressed = false

    fun clear() {
        left = false
        right = false
        punch = false
        kick = false
        jump = false
        block = false
        punchPressed = false
        kickPressed = false
        jumpPressed = false
    }
}

class Move(
    val startup: Float,
    val active: Float,
    val recovery: Float,
    /** Horizontal reach measured from the attacker's centre. */
    val range: Float,
    val damage: Float,
    val stun: Float,
    val knock: Float,
    val chip: Float,
    val lunge: Float,
    val freeze: Float,
    /** Height of the impact point above the feet (for effects). */
    val height: Float,
)

object Moves {
    val PUNCH = Move(0.07f, 0.09f, 0.15f, 215f, 7f, 0.24f, 380f, 1f, 230f, 0.06f, 300f)
    val KICK = Move(0.13f, 0.11f, 0.24f, 268f, 11f, 0.34f, 640f, 2f, 170f, 0.09f, 210f)

    fun of(state: FState): Move = if (state == FState.KICK) KICK else PUNCH
}

class FighterStyle(
    val skin: Int,
    val skinDark: Int,
    val top: Int,
    val topDark: Int,
    val pants: Int,
    val pantsDark: Int,
    val band: Int,
    val hair: Int,
    val outline: Int,
) {
    companion object {
        fun player() = FighterStyle(
            0xFFD0945A.toInt(), 0xFFA06A3C.toInt(), 0xFFF97316.toInt(), 0xFFB4460B.toInt(),
            0xFFF8EAD0.toInt(), 0xFFC8B48A.toInt(), 0xFFFDE047.toInt(), 0xFF1C1010.toInt(), 0xFF1A0B12.toInt()
        )

        fun cpu() = FighterStyle(
            0xFFB0744A.toInt(), 0xFF84512F.toInt(), 0xFF0EA5E9.toInt(), 0xFF0369A1.toInt(),
            0xFF27364F.toInt(), 0xFF172236.toInt(), 0xFFFB7185.toInt(), 0xFF0B0B12.toInt(), 0xFF06101C.toInt()
        )
    }
}

/** Hooks the fighter uses to talk to the match (hit detection, sounds, FX). */
interface WorldHooks {
    fun tryHit(attacker: Fighter, defender: Fighter, move: Move)
    fun onLand(fighter: Fighter)
    fun onAttack(fighter: Fighter, kind: FState)
    fun onJump(fighter: Fighter)
}

class Fighter(val name: String, val style: FighterStyle) {
    var x = 0f
    var y = GameConfig.FLOOR_Y
    var vx = 0f
    var vy = 0f
    var facing = 1f
    var hp = GameConfig.MAX_HP

    /** Trailing "damage taken" bar. */
    var ghost = GameConfig.MAX_HP
    var state = FState.IDLE
    var t = 0f
    var stun = 0f
    var blockStun = 0f
    var grounded = true
    var hasHit = false
    var flash = 0f
    var walkPhase = 0f
    var clock = 0f

    /** Consecutive hits this fighter has landed. */
    var combo = 0
    var comboT = 0f

    private var bufP = 0f
    private var bufK = 0f
    private var bufJ = 0f
    private var world: WorldHooks? = null

    val pose = Pose()
    private val target = Pose()

    init {
        pose.set(Pose.IDLE)
        target.set(Pose.IDLE)
    }

    val attacking: Boolean get() = state == FState.PUNCH || state == FState.KICK

    fun reset(x: Float, facing: Float) {
        this.x = x
        y = GameConfig.FLOOR_Y
        vx = 0f
        vy = 0f
        this.facing = facing
        hp = GameConfig.MAX_HP
        ghost = GameConfig.MAX_HP
        state = FState.IDLE
        t = 0f
        stun = 0f
        blockStun = 0f
        grounded = true
        hasHit = false
        flash = 0f
        walkPhase = 0f
        combo = 0
        comboT = 0f
        bufP = 0f
        bufK = 0f
        bufJ = 0f
        pose.set(Pose.IDLE)
    }

    private fun startAttack(kind: FState) {
        state = kind
        t = 0f
        hasHit = false
        vx = facing * Moves.of(kind).lunge
        bufP = 0f
        bufK = 0f
        world?.onAttack(this, kind)
    }

    fun update(dt: Float, inp: FighterInput, opp: Fighter, world: WorldHooks) {
        this.world = world
        t += dt
        clock += dt
        if (flash > 0f) flash -= dt
        if (comboT > 0f) {
            comboT -= dt
            if (comboT <= 0f) combo = 0
        }
        if (ghost > hp) ghost = max(hp, ghost - 26f * dt)

        // Short input buffers so a tap during recovery still comes out.
        if (inp.punchPressed) bufP = 0.16f else if (bufP > 0f) bufP -= dt
        if (inp.kickPressed) bufK = 0.16f else if (bufK > 0f) bufK -= dt
        if (inp.jumpPressed) bufJ = 0.14f else if (bufJ > 0f) bufJ -= dt

        val move = (if (inp.right) 1 else 0) - (if (inp.left) 1 else 0)
        val dir = if (opp.x >= x) 1f else -1f
        var rate = 14f

        when (state) {
            FState.IDLE, FState.WALK -> {
                facing = dir
                if (bufP > 0f) {
                    startAttack(FState.PUNCH)
                } else if (bufK > 0f) {
                    startAttack(FState.KICK)
                } else if (bufJ > 0f) {
                    bufJ = 0f
                    state = FState.JUMP
                    t = 0f
                    grounded = false
                    vy = -GameConfig.JUMP_V
                    vx = move * GameConfig.WALK_SPEED * 0.85f
                    world.onJump(this)
                } else if (inp.block) {
                    state = FState.BLOCK
                    t = 0f
                    blockStun = 0f
                } else {
                    val back = move != 0 && move.toFloat() != facing
                    val speed = GameConfig.WALK_SPEED * (if (back) 0.8f else 1f)
                    vx += (move * speed - vx) * min(1f, dt * 18f)
                    state = if (move != 0) FState.WALK else FState.IDLE
                    if (move != 0) walkPhase += dt * 11f * move * facing
                }
            }

            FState.JUMP -> {
                vx += (move * GameConfig.WALK_SPEED * 0.85f - vx) * min(1f, dt * 4f)
                vy += GameConfig.GRAVITY * dt
                y += vy * dt
                if (y >= GameConfig.FLOOR_Y && vy > 0f) {
                    y = GameConfig.FLOOR_Y
                    vy = 0f
                    grounded = true
                    state = FState.IDLE
                    t = 0f
                    world.onLand(this)
                }
                rate = 16f
            }

            FState.PUNCH, FState.KICK -> {
                val m = Moves.of(state)
                vx -= vx * min(1f, dt * 12f)
                val activeEnd = m.startup + m.active
                if (!hasHit && t >= m.startup && t < activeEnd) world.tryHit(this, opp, m)
                if (t >= activeEnd + m.recovery) {
                    state = FState.IDLE
                    t = 0f
                }
                rate = if (t < activeEnd) (if (state == FState.PUNCH) 40f else 28f) else 12f
            }

            FState.BLOCK -> {
                facing = dir
                vx -= vx * min(1f, dt * 14f)
                if (blockStun > 0f) blockStun -= dt
                else if (!inp.block) {
                    state = FState.IDLE
                    t = 0f
                }
                rate = 32f
            }

            FState.HIT -> {
                vx -= vx * min(1f, dt * 7f)
                if (t >= stun) {
                    state = FState.IDLE
                    t = 0f
                }
                rate = 30f
            }

            FState.KO -> {
                if (!grounded) {
                    vy += GameConfig.GRAVITY * dt
                    y += vy * dt
                    if (y >= GameConfig.FLOOR_Y && vy > 0f) {
                        y = GameConfig.FLOOR_Y
                        vy = 0f
                        grounded = true
                        world.onLand(this)
                    }
                } else {
                    vx -= vx * min(1f, dt * 6f)
                }
                rate = if (grounded) 9f else 14f
            }

            FState.WIN -> {
                vx -= vx * min(1f, dt * 10f)
                rate = 7f
            }
        }

        // Knocked out of the air mid-jump: keep falling until the ground is hit.
        if (!grounded && state != FState.JUMP && state != FState.KO) {
            vy += GameConfig.GRAVITY * dt
            y += vy * dt
            if (y >= GameConfig.FLOOR_Y && vy > 0f) {
                y = GameConfig.FLOOR_Y
                vy = 0f
                grounded = true
            }
        }

        x += vx * dt
        x = GameConfig.clamp(x, GameConfig.ARENA_PAD, GameConfig.WORLD_W - GameConfig.ARENA_PAD)

        pickTarget()
        pose.approach(target, 1f - exp(-rate * dt))
    }

    private fun pickTarget() {
        val tg = target
        when (state) {
            FState.IDLE -> {
                tg.set(Pose.IDLE)
                val b = sin(clock * 3.6f)
                tg.lean += 0.02f * b
                tg.fA1 += 0.06f * sin(clock * 5.1f)
                tg.bA2 += 0.05f * b
                tg.fFy += 5f * b
                tg.bFy += 5f * b
            }
            FState.WALK -> {
                tg.set(Pose.IDLE)
                val s = sin(walkPhase)
                val c = kotlin.math.cos(walkPhase)
                tg.fFx = 12f + 62f * s
                tg.bFx = -12f - 62f * s
                tg.fFy = 180f - 18f * max(0f, c)
                tg.bFy = 180f - 18f * max(0f, -c)
                tg.lean = 0.2f
            }
            FState.PUNCH, FState.KICK -> {
                val m = Moves.of(state)
                tg.set(if (t < m.startup + m.active) (if (state == FState.PUNCH) Pose.PUNCH else Pose.KICK) else Pose.IDLE)
            }
            FState.JUMP -> tg.set(if (vy > 500f) Pose.IDLE else Pose.JUMP)
            FState.BLOCK -> tg.set(Pose.BLOCK)
            FState.HIT -> tg.set(Pose.HIT)
            FState.KO -> tg.set(Pose.KO)
            FState.WIN -> {
                tg.set(Pose.WIN)
                tg.fA2 += 0.12f * sin(clock * 7f)
                tg.bA2 += 0.12f * sin(clock * 7f + 1f)
            }
        }
    }
}
