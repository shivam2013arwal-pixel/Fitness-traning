package com.saanjh.arena

import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Procedural fighter skeleton.
 *
 * Angles are measured from "straight down", positive towards the direction the
 * fighter is facing. Arms use forward kinematics; legs use a 2-bone IK so the
 * feet are planted on the ground exactly.
 */
class Pose {
    var lean = 0f
    var head = 0f
    var fA1 = 0f
    var fA2 = 0f
    var bA1 = 0f
    var bA2 = 0f
    var fFx = 0f
    var fFy = 0f
    var bFx = 0f
    var bFy = 0f

    fun set(o: Pose) {
        lean = o.lean
        head = o.head
        fA1 = o.fA1
        fA2 = o.fA2
        bA1 = o.bA1
        bA2 = o.bA2
        fFx = o.fFx
        fFy = o.fFy
        bFx = o.bFx
        bFy = o.bFy
    }

    fun approach(t: Pose, k: Float) {
        lean += (t.lean - lean) * k
        head += (t.head - head) * k
        fA1 += (t.fA1 - fA1) * k
        fA2 += (t.fA2 - fA2) * k
        bA1 += (t.bA1 - bA1) * k
        bA2 += (t.bA2 - bA2) * k
        fFx += (t.fFx - fFx) * k
        fFy += (t.fFy - fFy) * k
        bFx += (t.bFx - bFx) * k
        bFy += (t.bFy - bFy) * k
    }

    companion object {
        private fun of(
            lean: Float,
            head: Float,
            fA1: Float,
            fA2: Float,
            bA1: Float,
            bA2: Float,
            fFx: Float,
            fFy: Float,
            bFx: Float,
            bFy: Float,
        ): Pose {
            val p = Pose()
            p.lean = lean
            p.head = head
            p.fA1 = fA1
            p.fA2 = fA2
            p.bA1 = bA1
            p.bA2 = bA2
            p.fFx = fFx
            p.fFy = fFy
            p.bFx = bFx
            p.bFy = bFy
            return p
        }

        val IDLE = of(0.14f, 0f, 0.95f, 2.35f, 0.35f, 2.15f, 62f, 180f, -72f, 180f)
        val PUNCH = of(0.36f, 0.1f, 1.5f, 1.56f, 0.25f, 2.3f, 98f, 172f, -88f, 176f)
        val KICK = of(-0.44f, -0.12f, 0.7f, 1.9f, -0.7f, 0.3f, 188f, 45f, -8f, 188f)
        val JUMP = of(0.06f, 0f, 1.2f, 2.4f, 0.2f, 1.8f, 58f, 118f, -48f, 150f)
        val BLOCK = of(-0.06f, 0.16f, 1.25f, 2.95f, 1.0f, 2.85f, 50f, 168f, -78f, 168f)
        val HIT = of(-0.5f, -0.35f, 0.5f, 1.2f, -0.7f, -0.4f, 70f, 176f, -60f, 186f)
        val KO = of(-1.5f, -0.15f, -1.3f, -1.7f, -1.0f, -1.4f, 150f, 22f, 118f, 34f)
        val WIN = of(-0.08f, -0.18f, 2.7f, 3.0f, 2.45f, 2.85f, 45f, 185f, -50f, 185f)
    }
}

/** World-space joint positions for one frame of drawing. */
class Joints {
    var hipX = 0f
    var hipY = 0f
    var shX = 0f
    var shY = 0f
    var headX = 0f
    var headY = 0f
    var fElbowX = 0f
    var fElbowY = 0f
    var fHandX = 0f
    var fHandY = 0f
    var bElbowX = 0f
    var bElbowY = 0f
    var bHandX = 0f
    var bHandY = 0f
    var fKneeX = 0f
    var fKneeY = 0f
    var fFootX = 0f
    var fFootY = 0f
    var bKneeX = 0f
    var bKneeY = 0f
    var bFootX = 0f
    var bFootY = 0f
}

object Skeleton {
    const val THIGH = 100f
    const val SHIN = 100f
    const val TORSO = 150f
    const val UPPER_ARM = 72f
    const val FOREARM = 68f
    const val HEAD_R = 36f

    private fun leg(tx: Float, ty: Float, facing: Float, out: Joints, front: Boolean) {
        var fx = tx * facing
        var fy = ty
        var d = hypot(fx, fy)
        val maxReach = THIGH + SHIN - 1f
        if (d > maxReach) {
            fx = fx / d * maxReach
            fy = fy / d * maxReach
            d = maxReach
        } else if (d < 24f) {
            val dd = if (d == 0f) 1f else d
            fx = fx / dd * 24f
            fy = fy / dd * 24f
            d = 24f
        }
        val base = atan2(fx, fy) // 0 = down, positive = forward
        val kneeBend = acos(min(1f, d / (2f * THIGH))) // the knee points forward
        val thighAngle = base + kneeBend
        val kx = sin(thighAngle) * THIGH
        val ky = cos(thighAngle) * THIGH
        if (front) {
            out.fKneeX = kx * facing
            out.fKneeY = ky
            out.fFootX = fx * facing
            out.fFootY = fy
        } else {
            out.bKneeX = kx * facing
            out.bKneeY = ky
            out.bFootX = fx * facing
            out.bFootY = fy
        }
    }

    /**
     * Resolves a pose into joint positions. [baseY] is the ground line when
     * [grounded], otherwise the feet line in the air.
     */
    fun solve(p: Pose, facing: Float, baseX: Float, baseY: Float, grounded: Boolean, out: Joints) {
        // First pass with the hip at the origin to find the lowest body point.
        val s = sin(p.lean) * facing
        val c = -cos(p.lean)
        var shX = s * TORSO
        var shY = c * TORSO
        val hs = sin(p.lean + p.head) * facing
        val hc = -cos(p.lean + p.head)
        var headX = shX + hs * (HEAD_R + 16f)
        var headY = shY + hc * (HEAD_R + 16f)

        var fElbowX = shX + sin(p.fA1) * facing * UPPER_ARM
        var fElbowY = shY + cos(p.fA1) * UPPER_ARM
        var fHandX = fElbowX + sin(p.fA2) * facing * FOREARM
        var fHandY = fElbowY + cos(p.fA2) * FOREARM
        var bElbowX = shX + sin(p.bA1) * facing * UPPER_ARM
        var bElbowY = shY + cos(p.bA1) * UPPER_ARM
        var bHandX = bElbowX + sin(p.bA2) * facing * FOREARM
        var bHandY = bElbowY + cos(p.bA2) * FOREARM

        leg(p.fFx, p.fFy, facing, out, true)
        leg(p.bFx, p.bFy, facing, out, false)

        val hipY: Float
        if (grounded) {
            var lowest = max(out.fFootY, out.bFootY)
            lowest = max(lowest, max(headY + HEAD_R, shY + 30f))
            lowest = max(lowest, max(30f, max(fHandY + 16f, bHandY + 16f)))
            lowest = max(lowest, max(out.fKneeY + 16f, out.bKneeY + 16f))
            hipY = baseY - lowest - 14f // 14 = sole thickness below the ankle
        } else {
            hipY = baseY - 150f
        }

        out.hipX = baseX
        out.hipY = hipY
        out.shX = shX + baseX
        out.shY = shY + hipY
        out.headX = headX + baseX
        out.headY = headY + hipY
        out.fElbowX = fElbowX + baseX
        out.fElbowY = fElbowY + hipY
        out.fHandX = fHandX + baseX
        out.fHandY = fHandY + hipY
        out.bElbowX = bElbowX + baseX
        out.bElbowY = bElbowY + hipY
        out.bHandX = bHandX + baseX
        out.bHandY = bHandY + hipY
        out.fKneeX += baseX
        out.fKneeY += hipY
        out.fFootX += baseX
        out.fFootY += hipY
        out.bKneeX += baseX
        out.bKneeY += hipY
        out.bFootX += baseX
        out.bFootY += hipY
    }
}
