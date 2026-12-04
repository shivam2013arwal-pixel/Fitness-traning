package com.saanjh.arena

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class Screen { MENU, LOADING, FIGHT, RESULT }
enum class Phase { ATTRACT, INTRO, FIGHT, KO, ROUND_END, MATCH_END }
enum class Modal { NONE, SETTINGS, HOW }

/** UI intents posted by the UI thread and applied by the game thread. */
sealed class UiAction {
    object Fight : UiAction()
    object Resume : UiAction()
    object TogglePause : UiAction()
    object Restart : UiAction()
    object Quit : UiAction()
    object OpenControls : UiAction()
    object OpenSettings : UiAction()
    object OpenHow : UiAction()
    object CloseModal : UiAction()
    object EditorSave : UiAction()
    object EditorCancel : UiAction()
    object EditorDefaults : UiAction()
    object EditorReset : UiAction()
    object EditorUp : UiAction()
    object SetFps30 : UiAction()
    object SetFps60 : UiAction()
    object ToggleSound : UiAction()
    object ToggleFpsCounter : UiAction()
    object CycleDifficulty : UiAction()
    object CycleRoundTime : UiAction()
    object CycleQuality : UiAction()
    object FlipScreen : UiAction()
    data class EditorDown(val target: Int, val mode: Int, val x: Float, val y: Float) : UiAction()
    data class EditorDrag(val target: Int, val mode: Int, val x: Float, val y: Float) : UiAction()
}

interface GameHost {
    fun requestQualityRefresh()
    fun flipScreen(flipped: Boolean)
}

/**
 * Owns the simulation, the match flow and all drawing.
 *
 * - The simulation runs at a fixed 60 Hz step; rendering is throttled to the
 *   selected 30 or 60 FPS, so movement is identical at any frame rate.
 * - All per-frame state is preallocated (no allocations in the loop).
 * - The UI thread only posts [UiAction]s and updates the touch state; every
 *   other field is owned by the game thread.
 */
class Game(private val context: Context, private val host: GameHost) : WorldHooks {
    val settings = Settings.load(context)
    val controls = TouchControls(ControlLayout.load(context))
    private val sound = SoundManager()
    private val arena = ArenaRenderer()
    private val fighters = FighterRenderer()
    private val hud = HudRenderer()
    private val menus = MenuRenderer()
    private val editor = ControlEditor(controls, menus)
    private val fill = Paint()

    private val p1 = Fighter("ARJUN", FighterStyle.player())
    private val p2 = Fighter("RAKA", FighterStyle.cpu())
    private val ai1 = AIController()
    private val ai2 = AIController()
    private val particles = Particles()
    private val bursts = Bursts()
    private val in1 = FighterInput()
    private val idle = FighterInput()
    private val ann = Announce()
    private val wins = intArrayOf(0, 0)

    private val actions = ArrayDeque<UiAction>()
    private val actionsLock = Any()
    private val editorRects = EditorRects()
    private val panelRect = RectF()
    private val tapX = FloatArray(16)
    private val tapY = FloatArray(16)
    private val tapActive = BooleanArray(16)

    // Geometry, in view pixels.
    @Volatile private var viewW = 1
    @Volatile private var viewH = 1
    @Volatile private var bufferW = 1
    @Volatile private var bufferH = 1
    @Volatile private var safeL = 0
    @Volatile private var safeT = 0
    @Volatile private var safeR = 0
    @Volatile private var safeB = 0
    @Volatile private var geometryDirty = true

    /** Virtual width of the stage (VH * aspect). */
    @Volatile private var vw = GameConfig.VH * 16f / 9f
    private var aspect = 16f / 9f
    private var stageX = 0f
    private var stageY = 0f
    private var stageW = 1f
    private var stageH = 1f
    private var scale = 1f
    private var bufScale = 1f

    @Volatile var dirty = true
    @Volatile var screen = Screen.MENU
        private set
    @Volatile var fps = 0
    private var phase = Phase.ATTRACT
    private var phaseT = 0f
    private var paused = false
    private var modal = Modal.NONE
    private var editorOpen = false

    private var arenaIndex = 0
    private var arenaStep = 0
    private var arenaLoading = true
    private var loadingHold = 0

    private var round = 1
    private var timer = 60f
    private var winner: Fighter? = null
    private var freeze = 0f
    private var slow = 0f
    private var shake = 0f
    private var shakeX = 0f
    private var shakeY = 0f
    private var flash = 0f
    private var camX = GameConfig.WORLD_W / 2f
    private var zoom = 1f
    private var emberT = 0f

    private var hits = 0
    private var maxCombo = 0
    private var matchTime = 0f
    private var resultWon = false

    @Volatile private var buttons: List<MenuButton> = emptyList()

    init {
        sound.enabled = settings.sound
        resetFighters()
    }

    /* ------------------------------ lifecycle ------------------------------ */

    fun soundInit() = sound.init()
    fun soundRelease() = sound.release()

    fun setViewSize(w: Int, h: Int) {
        viewW = w
        viewH = h
        geometryDirty = true
    }

    fun setBufferSize(w: Int, h: Int) {
        bufferW = w
        bufferH = h
        geometryDirty = true
    }

    fun setSafeInsets(l: Int, t: Int, r: Int, b: Int) {
        safeL = l
        safeT = t
        safeR = r
        safeB = b
        geometryDirty = true
    }

    /** True while the simulation is on hold (pause menu, editor, modal). */
    val isFrozen: Boolean get() = paused || editorOpen || modal != Modal.NONE

    /** Called when the app goes to the background, after the game thread stopped. */
    fun pauseNow() {
        if (screen != Screen.FIGHT || paused) return
        paused = true
        controls.releaseAll()
        rebuildButtons()
        dirty = true
    }

    fun releaseInputs() {
        controls.releaseAll()
        for (k in tapActive.indices) tapActive[k] = false
    }

    fun post(action: UiAction) {
        synchronized(actionsLock) { actions.addLast(action) }
        dirty = true
    }

    /* ------------------------- touch (UI thread) --------------------------- */

    fun onPointerDown(pointerId: Int, px: Float, py: Float) {
        if (geometryDirty) return
        val x = (px - stageX) / scale
        val y = (py - stageY) / scale
        if (x < 0f || y < 0f || x > vw || y > GameConfig.VH) return
        dirty = true
        if (editorOpen) {
            editorDown(pointerId, x, y)
            return
        }
        if (screen == Screen.FIGHT && !paused && modal == Modal.NONE) {
            if (inPauseButton(x, y)) {
                post(UiAction.TogglePause)
                return
            }
            controls.onDown(pointerId, x, y)
            return
        }
        val k = pointerId and 15
        tapX[k] = x
        tapY[k] = y
        tapActive[k] = true
    }

    fun onPointerMove(pointerId: Int, px: Float, py: Float) {
        if (geometryDirty) return
        val x = (px - stageX) / scale
        val y = (py - stageY) / scale
        if (editorOpen) {
            if (editor.activePointer == pointerId) post(UiAction.EditorDrag(editor.selected, editor.activeMode, x, y))
            return
        }
        if (screen == Screen.FIGHT && !paused && modal == Modal.NONE) {
            controls.onMove(pointerId, x, y)
            return
        }
        val k = pointerId and 15
        if (tapActive[k] && (abs(x - tapX[k]) > 16f || abs(y - tapY[k]) > 16f)) tapActive[k] = false
    }

    fun onPointerUp(pointerId: Int) {
        if (editorOpen) {
            if (editor.activePointer == pointerId) {
                editor.activePointer = -1
                post(UiAction.EditorUp)
            }
            return
        }
        controls.onUp(pointerId)
        val k = pointerId and 15
        if (tapActive[k]) {
            tapActive[k] = false
            for (b in buttons) {
                if (b.contains(tapX[k], tapY[k])) {
                    post(b.action)
                    break
                }
            }
        }
    }

    fun onPointersCancelled() {
        releaseInputs()
        editor.activePointer = -1
    }

    private fun inPauseButton(x: Float, y: Float): Boolean {
        val left = vw - 0.185f * GameConfig.VH
        val top = 0.035f * GameConfig.VH
        val s = 0.125f * GameConfig.VH
        return x >= left - 10f && x <= left + s + 10f && y >= top - 10f && y <= top + s + 10f
    }

    private fun editorDown(pointerId: Int, x: Float, y: Float) {
        EditorLayout.compute(vw, editorRects)
        val r = editorRects
        if (r.reset.contains(x, y)) { post(UiAction.EditorReset); return }
        if (r.defaults.contains(x, y)) { post(UiAction.EditorDefaults); return }
        if (r.cancel.contains(x, y)) { post(UiAction.EditorCancel); return }
        if (r.save.contains(x, y)) { post(UiAction.EditorSave); return }
        if (r.sizeTrack.contains(x, y)) {
            editor.activePointer = pointerId
            editor.activeMode = ControlEditor.SLIDER_SIZE
            post(UiAction.EditorDown(editor.selected, ControlEditor.SLIDER_SIZE, x, y))
            return
        }
        if (r.opacityTrack.contains(x, y)) {
            editor.activePointer = pointerId
            editor.activeMode = ControlEditor.SLIDER_OPACITY
            post(UiAction.EditorDown(editor.selected, ControlEditor.SLIDER_OPACITY, x, y))
            return
        }
        if (editor.hitHandle(x, y, vw)) {
            editor.activePointer = pointerId
            editor.activeMode = ControlEditor.RESIZE
            post(UiAction.EditorDown(editor.selected, ControlEditor.RESIZE, x, y))
            return
        }
        val c = editor.hit(x, y, vw)
        if (c >= 0) {
            editor.activePointer = pointerId
            editor.activeMode = ControlEditor.MOVE
            post(UiAction.EditorDown(c, ControlEditor.MOVE, x, y))
        }
    }

    /* ------------------------------- actions ------------------------------- */

    private fun drainActions() {
        while (true) {
            val a = synchronized(actionsLock) { actions.firstOrNull() } ?: break
            synchronized(actionsLock) { actions.removeFirst() }
            handle(a)
        }
    }

    private fun handle(a: UiAction) {
        when (a) {
            is UiAction.Fight, is UiAction.Restart -> startMatch()
            is UiAction.Resume -> setPaused(false)
            is UiAction.TogglePause -> if (screen == Screen.FIGHT) setPaused(!paused)
            is UiAction.Quit -> toMenu()
            is UiAction.OpenControls -> {
                editor.open(controls.layout)
                editorOpen = true
                controls.releaseAll()
                rebuildButtons()
            }
            is UiAction.OpenSettings -> {
                modal = Modal.SETTINGS
                rebuildButtons()
            }
            is UiAction.OpenHow -> {
                modal = Modal.HOW
                rebuildButtons()
            }
            is UiAction.CloseModal -> {
                modal = Modal.NONE
                rebuildButtons()
            }
            is UiAction.EditorSave -> {
                ControlLayout.clampAll(editor.draft, aspect)
                controls.layout = editor.draft.copy()
                ControlLayout.save(context, controls.layout)
                editorOpen = false
                rebuildButtons()
            }
            is UiAction.EditorCancel -> {
                editorOpen = false
                rebuildButtons()
            }
            is UiAction.EditorDefaults -> editor.defaults(aspect)
            is UiAction.EditorReset -> editor.resetSelected(aspect)
            is UiAction.EditorDown -> editor.down(a.target, a.mode, a.x, a.y, vw)
            is UiAction.EditorDrag -> editor.drag(a.mode, a.target, a.x, a.y, vw)
            is UiAction.EditorUp -> editor.up()
            is UiAction.SetFps30 -> {
                settings.fps = 30
                settings.save(context)
            }
            is UiAction.SetFps60 -> {
                settings.fps = 60
                settings.save(context)
            }
            is UiAction.ToggleSound -> {
                settings.sound = !settings.sound
                sound.enabled = settings.sound
                settings.save(context)
                rebuildButtons()
            }
            is UiAction.ToggleFpsCounter -> {
                settings.showFps = !settings.showFps
                settings.save(context)
                rebuildButtons()
            }
            is UiAction.CycleDifficulty -> {
                settings.difficulty = (settings.difficulty + 1) % 3
                settings.save(context)
                rebuildButtons()
            }
            is UiAction.CycleRoundTime -> {
                settings.roundTime = Settings.nextRoundTime(settings.roundTime)
                settings.save(context)
                rebuildButtons()
            }
            is UiAction.CycleQuality -> {
                settings.quality = (settings.quality + 1) % 3
                settings.save(context)
                host.requestQualityRefresh()
                rebuildButtons()
            }
            is UiAction.FlipScreen -> {
                val prefs = context.getSharedPreferences(Prefs.NAME, Context.MODE_PRIVATE)
                host.flipScreen(!prefs.getBoolean(Prefs.KEY_FLIPPED, false))
            }
        }
        dirty = true
    }

    private fun setPaused(p: Boolean) {
        paused = p
        controls.releaseAll()
        rebuildButtons()
        dirty = true
    }

    private fun startMatch() {
        paused = false
        modal = Modal.NONE
        editorOpen = false
        controls.releaseAll()
        arenaIndex = if (!arena.ready) 0 else (arenaIndex + 1) % ArenaRenderer.ARENA_COUNT
        arenaStep = 0
        arenaLoading = true
        loadingHold = 0
        screen = Screen.LOADING
        rebuildButtons()
    }

    private fun beginMatch() {
        round = 1
        wins[0] = 0
        wins[1] = 0
        hits = 0
        maxCombo = 0
        matchTime = 0f
        screen = Screen.FIGHT
        startRound()
        rebuildButtons()
    }

    private fun toMenu() {
        paused = false
        modal = Modal.NONE
        editorOpen = false
        phase = Phase.ATTRACT
        phaseT = 0f
        slow = 0f
        freeze = 0f
        resetFighters()
        particles.clear()
        bursts.clear()
        screen = Screen.MENU
        rebuildButtons()
    }

    private fun rebuildButtons() {
        val list = ArrayList<MenuButton>()
        val w = vw
        when {
            editorOpen -> {}
            modal == Modal.SETTINGS -> buildSettings(list, w)
            modal == Modal.HOW -> list.add(MenuButton("GOT IT", w / 2f - 200f, 850f, 400f, 110f, UiAction.CloseModal, true))
            screen == Screen.MENU -> {
                val x = 96f
                var y = 380f
                list.add(MenuButton("FIGHT", x, y, 420f, 132f, UiAction.Fight, true)); y += 150f
                list.add(MenuButton("CONTROLS", x, y, 420f, 132f, UiAction.OpenControls)); y += 150f
                list.add(MenuButton("SETTINGS", x, y, 420f, 132f, UiAction.OpenSettings)); y += 150f
                list.add(MenuButton("HOW TO PLAY", x, y, 420f, 132f, UiAction.OpenHow))
            }
            screen == Screen.FIGHT && paused -> {
                val x = w / 2f - 250f
                var y = 190f
                list.add(MenuButton("RESUME", x, y, 500f, 118f, UiAction.Resume, true)); y += 132f
                list.add(MenuButton("RESTART MATCH", x, y, 500f, 118f, UiAction.Restart)); y += 132f
                list.add(MenuButton("EDIT CONTROLS", x, y, 500f, 118f, UiAction.OpenControls)); y += 132f
                list.add(MenuButton("SETTINGS", x, y, 500f, 118f, UiAction.OpenSettings)); y += 132f
                list.add(MenuButton("FLIP SCREEN", x, y, 500f, 118f, UiAction.FlipScreen)); y += 132f
                list.add(MenuButton("QUIT TO MENU", x, y, 500f, 118f, UiAction.Quit))
            }
            screen == Screen.RESULT -> {
                list.add(MenuButton("REMATCH", w / 2f - 400f, 800f, 380f, 124f, UiAction.Fight, true))
                list.add(MenuButton("MAIN MENU", w / 2f + 20f, 800f, 380f, 124f, UiAction.Quit))
            }
            else -> {}
        }
        buttons = list
    }

    private fun buildSettings(list: MutableList<MenuButton>, w: Float) {
        MenuRenderer.settingsPanel(w, panelRect)
        val bx = panelRect.left + MenuRenderer.SETTINGS_BTN_X
        val bw = MenuRenderer.SETTINGS_BTN_W
        val bh = MenuRenderer.SETTINGS_BTN_H
        val gap = MenuRenderer.SETTINGS_BTN_GAP
        val wide = 3 * bw + 2 * gap
        fun y(i: Int) = MenuRenderer.settingsRowY(i)

        list.add(MenuButton("30 FPS", bx, y(0), bw, bh, UiAction.SetFps30, settings.fps == 30))
        list.add(MenuButton("60 FPS", bx + bw + gap, y(0), bw, bh, UiAction.SetFps60, settings.fps == 60))
        list.add(MenuButton("ON", bx, y(1), bw, bh, UiAction.ToggleSound, settings.sound))
        list.add(MenuButton("OFF", bx + bw + gap, y(1), bw, bh, UiAction.ToggleSound, !settings.sound))
        list.add(MenuButton(arrayOf("EASY", "NORMAL", "HARD")[settings.difficulty], bx, y(2), wide, bh, UiAction.CycleDifficulty))
        list.add(MenuButton("${settings.roundTime} SEC", bx, y(3), wide, bh, UiAction.CycleRoundTime))
        list.add(MenuButton(arrayOf("LOW", "MEDIUM", "HIGH")[settings.quality], bx, y(4), wide, bh, UiAction.CycleQuality))
        list.add(MenuButton("ON", bx, y(5), bw, bh, UiAction.ToggleFpsCounter, settings.showFps))
        list.add(MenuButton("OFF", bx + bw + gap, y(5), bw, bh, UiAction.ToggleFpsCounter, !settings.showFps))
        list.add(MenuButton("DONE", w / 2f - 200f, 900f, 400f, 104f, UiAction.CloseModal, true))
    }

    /* ------------------------------- loading ------------------------------- */

    private fun advanceArena() {
        when (arenaStep) {
            0 -> arena.begin(arenaIndex, min(scale * bufScale, 1f))
            1 -> arena.drawFar()
            2 -> arena.drawMid()
            3 -> arena.drawNear()
            else -> {
                arenaLoading = false
                arena.ready = true
            }
        }
        arenaStep++
        dirty = true
    }

    private fun loadingLabel(): String = when (arenaStep) {
        0, 1 -> "Painting the sky"
        2 -> "Raising the palace"
        3 -> "Lighting the lanterns"
        else -> "Ready"
    }

    /* -------------------------------- match -------------------------------- */

    private fun resetFighters() {
        p1.reset(GameConfig.WORLD_W / 2f - 360f, 1f)
        p2.reset(GameConfig.WORLD_W / 2f + 360f, -1f)
        ai1.reset()
        ai2.reset()
        camX = GameConfig.WORLD_W / 2f
        zoom = 1f
    }

    private fun startRound() {
        resetFighters()
        timer = settings.roundTime.toFloat()
        phase = Phase.INTRO
        phaseT = 0f
        winner = null
        freeze = 0f
        slow = 0f
        shake = 0f
        flash = 0f
        particles.clear()
        bursts.clear()
        controls.releaseAll()
        announce("ROUND $round", if (round > 1) "${wins[0]} - ${wins[1]}" else "FIRST TO 2", 1.3f)
        sound.click()
    }

    private fun announce(text: String, sub: String, dur: Float) {
        ann.text = text
        ann.sub = sub
        ann.t = 0f
        ann.dur = dur
    }

    private fun nextRound() {
        if (wins[0] >= GameConfig.WINS_NEEDED || wins[1] >= GameConfig.WINS_NEEDED) {
            phase = Phase.MATCH_END
            phaseT = 0f
            resultWon = wins[0] > wins[1]
            controls.releaseAll()
            screen = Screen.RESULT
            rebuildButtons()
            if (resultWon) sound.win() else sound.lose()
        } else {
            round++
            startRound()
        }
    }

    private fun timeUp() {
        phase = Phase.ROUND_END
        phaseT = 0f
        winner = null
        var sub = "DRAW"
        if (p1.hp > p2.hp) {
            winner = p1
            wins[0]++
            sub = "${p1.name} WINS"
        } else if (p2.hp > p1.hp) {
            winner = p2
            wins[1]++
            sub = "${p2.name} WINS"
        }
        announce("TIME UP", sub, 2.6f)
        sound.bell()
        winner?.let {
            it.state = FState.WIN
            it.t = 0f
        }
    }

    private fun runPhase(real: Float) {
        when (phase) {
            Phase.ATTRACT -> if ((p1.hp <= 0f || p2.hp <= 0f) && phaseT > 2.6f) {
                resetFighters()
                phaseT = 0f
                particles.clear()
            }
            Phase.INTRO -> if (phaseT >= 1.35f) {
                phase = Phase.FIGHT
                phaseT = 0f
                announce("FIGHT!", "", 0.9f)
                sound.bell()
            }
            Phase.FIGHT -> {
                timer -= real
                matchTime += real
                if (timer <= 0f) {
                    timer = 0f
                    timeUp()
                }
            }
            Phase.KO -> {
                val w = winner
                if (phaseT > 1.25f && w != null && w.state != FState.WIN) {
                    w.state = FState.WIN
                    w.t = 0f
                    announce("${w.name} WINS", "", 1.9f)
                }
                if (phaseT > 3.4f) nextRound()
            }
            Phase.ROUND_END -> if (phaseT > 3.1f) nextRound()
            Phase.MATCH_END -> {}
        }
    }

    /* ----------------------------- world hooks ----------------------------- */

    override fun onAttack(fighter: Fighter, kind: FState) {
        if (phase != Phase.ATTRACT) sound.click()
    }

    override fun onJump(fighter: Fighter) {
        if (phase != Phase.ATTRACT) sound.jump()
    }

    override fun onLand(f: Fighter) {
        for (i in 0 until 6) {
            val dir = if (i < 3) -1f else 1f
            particles.spawn(
                Particles.DUST,
                f.x + dir * (10f + Math.random().toFloat() * 30f),
                f.y - 4f,
                dir * (60f + Math.random().toFloat() * 140f),
                -20f - Math.random().toFloat() * 50f,
                0.35f + Math.random().toFloat() * 0.25f,
                12f + Math.random().toFloat() * 10f,
                6, -30f, 2.5f
            )
        }
    }

    override fun tryHit(a: Fighter, d: Fighter, m: Move) {
        if (phase != Phase.FIGHT && phase != Phase.ATTRACT) return
        if (d.state == FState.KO) return

        // Attack box in front of the attacker vs. the defender's body box.
        val reach = m.range
        val hx0 = if (a.facing > 0f) a.x + 20f else a.x - reach
        val hx1 = if (a.facing > 0f) a.x + reach else a.x - 20f
        if (hx1 < d.x - 58f || hx0 > d.x + 58f) return
        if (a.y - 40f < d.y - 430f || a.y - 410f > d.y) return

        a.hasHit = true
        val dir = a.facing
        val kick = m === Moves.KICK
        val ix = GameConfig.clamp(d.x - dir * 30f, hx0, hx1)
        val iy = min(d.y, a.y) - m.height
        val quiet = phase == Phase.ATTRACT

        if (d.state == FState.BLOCK) {
            d.hp = max(1f, d.hp - m.chip)
            d.blockStun = 0.16f
            d.vx = dir * 170f
            a.vx = -dir * 240f
            freeze = 0.04f
            shake = 5f
            bursts.spawn(ix, iy, 70f, 0xFF9BDCFF.toInt(), 0.14f)
            sparks(ix, iy, 8, intArrayOf(4, 5), 620f, dir)
            if (!quiet) sound.block()
            return
        }

        d.hp = max(0f, d.hp - m.damage)
        d.flash = 0.1f
        a.combo++
        a.comboT = 1.1f
        if (a === p1 && !quiet) {
            hits++
            if (a.combo > maxCombo) maxCombo = a.combo
        }
        freeze = m.freeze
        shake = if (kick) 16f else 10f
        bursts.spawn(ix, iy, if (kick) 110f else 86f, 0xFFFFF7D6.toInt(), 0.16f)
        sparks(ix, iy, if (kick) 16 else 11, intArrayOf(0, 1, 2, 3), 820f, dir)
        if (!quiet) {
            if (kick) sound.kick() else sound.punch()
        }

        if (d.hp <= 0f) {
            d.state = FState.KO
            d.t = 0f
            d.vx = dir * 720f
            d.vy = -760f
            d.grounded = false
            if (phase == Phase.FIGHT) {
                wins[if (a === p1) 0 else 1]++
                winner = a
                phase = Phase.KO
                phaseT = 0f
                slow = 0.9f
                flash = 0.55f
                shake = 24f
                announce("K.O.", "", 1.25f)
                sound.ko()
            } else {
                slow = 0.5f
            }
        } else {
            d.state = FState.HIT
            d.t = 0f
            d.stun = m.stun
            d.vx = dir * m.knock
        }
    }

    private fun sparks(x: Float, y: Float, n: Int, colors: IntArray, speed: Float, dir: Float) {
        for (i in 0 until n) {
            val ang = (Math.random().toFloat() - 0.5f) * 4.084f
            val v = speed * (0.35f + Math.random().toFloat() * 0.85f)
            particles.spawn(
                Particles.SPARK, x, y,
                kotlin.math.cos(ang) * v * dir,
                kotlin.math.sin(ang) * v - 120f,
                0.16f + Math.random().toFloat() * 0.24f,
                5f + Math.random().toFloat() * 6f,
                colors[i % colors.size], 1300f, 2.2f
            )
        }
    }

    /* ------------------------------ simulation ----------------------------- */

    fun step() {
        drainActions()
        if (arenaLoading) {
            advanceArena()
            return
        }
        if (screen == Screen.LOADING) {
            if (++loadingHold >= 3) beginMatch()
            return
        }
        if (isFrozen) return

        val real = GameConfig.STEP
        phaseT += real
        ann.t += real
        if (flash > 0f) flash = max(0f, flash - real * 2.5f)
        if (shake > 0f) shake = max(0f, shake - real * 70f)

        // Hit-stop: freeze the fighters for a few frames on impact.
        if (freeze > 0f) {
            freeze -= real
            bursts.update(real)
            particles.update(real * 0.25f)
            return
        }

        var dt = real
        if (slow > 0f) {
            slow -= real
            dt = real * 0.35f
        }

        val i1: FighterInput
        val i2: FighterInput
        when {
            phase == Phase.ATTRACT -> {
                i1 = ai1.think(dt, p1, p2, AiProfiles.NORMAL, false)
                i2 = ai2.think(dt, p2, p1, AiProfiles.NORMAL, false)
            }
            phase == Phase.INTRO || phase == Phase.MATCH_END -> {
                controls.clearLatches()
                i1 = idle
                i2 = idle
            }
            else -> {
                controls.readInto(in1)
                i1 = in1
                i2 = ai2.think(dt, p2, p1, AiProfiles.of(settings.difficulty), phase != Phase.FIGHT)
            }
        }

        runPhase(real)
        p1.update(dt, i1, p2, this)
        p2.update(dt, i2, p1, this)
        resolvePush()
        particles.update(dt)
        bursts.update(dt)
        ambient(dt)
        camera(real)
    }

    /** Fighters never overlap, never leave the arena and never drift apart. */
    private fun resolvePush() {
        val a = p1
        val b = p2
        val maxSep = vw / GameConfig.MIN_ZOOM - 520f
        val mid = (a.x + b.x) / 2f
        a.x = GameConfig.clamp(a.x, mid - maxSep / 2f, mid + maxSep / 2f)
        b.x = GameConfig.clamp(b.x, mid - maxSep / 2f, mid + maxSep / 2f)

        val dx = b.x - a.x
        val dist = abs(dx)
        val overlapping = dist < GameConfig.MIN_DIST && abs(a.y - b.y) < 230f
        if (overlapping) {
            val sign = if (dx >= 0f) 1f else -1f
            val push = (GameConfig.MIN_DIST - dist) / 2f
            a.x -= sign * push
            b.x += sign * push
        }
        val pad = GameConfig.ARENA_PAD
        val far = GameConfig.WORLD_W - pad
        a.x = GameConfig.clamp(a.x, pad, far)
        b.x = GameConfig.clamp(b.x, pad, far)
        // Cornered: the other fighter is pushed out instead.
        if (overlapping && abs(b.x - a.x) < GameConfig.MIN_DIST) {
            when {
                a.x <= pad + 0.5f -> b.x = a.x + GameConfig.MIN_DIST
                b.x >= far - 0.5f -> a.x = b.x - GameConfig.MIN_DIST
                b.x <= pad + 0.5f -> a.x = b.x + GameConfig.MIN_DIST
                a.x >= far - 0.5f -> b.x = a.x - GameConfig.MIN_DIST
            }
        }
    }

    private fun ambient(dt: Float) {
        emberT -= dt
        if (emberT > 0f) return
        emberT = 0.13f
        val w = vw / zoom
        particles.spawn(
            Particles.EMBER,
            camX + (Math.random().toFloat() - 0.5f) * w * 1.1f,
            180f + Math.random().toFloat() * 520f,
            (Math.random().toFloat() - 0.5f) * 60f,
            -30f - Math.random().toFloat() * 70f,
            2.5f + Math.random().toFloat() * 2.5f,
            2f + Math.random().toFloat() * 2.5f,
            if (Math.random() < 0.5) 7 else 1,
            -8f, 0.1f
        )
    }

    private fun camera(dt: Float) {
        val need = abs(p1.x - p2.x) + GameConfig.CAMERA_MARGIN
        val zTarget = GameConfig.clamp(vw / need, GameConfig.MIN_ZOOM, 1f)
        zoom += (zTarget - zoom) * (1f - exp(-5f * dt))
        val half = vw / (2f * zoom)
        val c = if (half * 2f >= GameConfig.WORLD_W) {
            GameConfig.WORLD_W / 2f
        } else {
            GameConfig.clamp((p1.x + p2.x) / 2f, half, GameConfig.WORLD_W - half)
        }
        camX += (c - camX) * (1f - exp(-7f * dt))
    }

    /* -------------------------------- drawing ------------------------------ */

    private fun recomputeGeometry() {
        geometryDirty = false
        val availW = max(1, viewW - safeL - safeR).toFloat()
        val availH = max(1, viewH - safeT - safeB).toFloat()
        aspect = GameConfig.clamp(availW / availH, GameConfig.MIN_ASPECT, GameConfig.MAX_ASPECT)
        var w = availW
        var h = availW / aspect
        if (h > availH) {
            h = availH
            w = h * aspect
        }
        stageW = w
        stageH = h
        stageX = safeL + (availW - w) / 2f
        stageY = safeT + (availH - h) / 2f
        scale = stageH / GameConfig.VH
        bufScale = bufferW.toFloat() / max(1, viewW).toFloat()
        vw = stageW / scale
        controls.vw = vw
        ControlLayout.clampAll(controls.layout, aspect)
        rebuildButtons()
        dirty = true
    }

    fun draw(canvas: Canvas) {
        if (geometryDirty) recomputeGeometry()
        canvas.drawColor(Color.BLACK)
        canvas.save()
        canvas.translate(stageX * bufScale, stageY * bufScale)
        canvas.clipRect(0f, 0f, stageW * bufScale, stageH * bufScale)
        val s = scale * bufScale
        canvas.scale(s, s)

        drawWorld(canvas)

        if (screen == Screen.FIGHT && phase != Phase.ATTRACT) {
            hud.draw(canvas, vw, p1, p2, timer, wins, ann, fps, settings.showFps)
        }

        val playing = screen == Screen.FIGHT && !paused && !editorOpen && modal == Modal.NONE
        when (screen) {
            Screen.MENU -> menus.drawMain(canvas, vw)
            Screen.LOADING -> menus.drawLoading(canvas, vw, arenaStep / 5f, loadingLabel(), arena.name())
            Screen.FIGHT -> if (playing) {
                menus.drawPauseButton(canvas, vw)
                controls.draw(canvas)
            } else if (paused && !editorOpen && modal == Modal.NONE) {
                menus.drawPause(canvas, vw)
            }
            Screen.RESULT -> menus.drawResult(canvas, vw, resultWon, wins[0], wins[1], matchTime, hits, maxCombo, p1.hp.roundToInt())
        }

        if (editorOpen) editor.draw(canvas, vw)
        if (modal == Modal.SETTINGS) menus.drawSettings(canvas, vw) else if (modal == Modal.HOW) menus.drawHow(canvas, vw)
        menus.drawButtons(canvas, buttons)
        canvas.restore()
        dirty = false
    }

    private fun drawWorld(canvas: Canvas) {
        if (!arena.ready) {
            canvas.drawColor(0xFF140B33.toInt())
            return
        }
        shakeX = if (shake > 0f) (Math.random().toFloat() * 2f - 1f) * shake else 0f
        shakeY = if (shake > 0f) (Math.random().toFloat() * 2f - 1f) * shake * 0.6f else 0f
        // Zoom in a touch while the screen shakes so the edges never show.
        val z = zoom * (1f + shakeX * 0.004f)
        canvas.save()
        canvas.translate(vw / 2f + shakeX, GameConfig.FLOOR_Y + shakeY)
        canvas.scale(z, z)
        canvas.translate(-vw / 2f, -GameConfig.FLOOR_Y)

        if (z < 1f) {
            fill.color = arena.topColor
            canvas.drawRect(-400f, -4000f, vw + 400f, 4000f - GameConfig.ARENA_SHIFT, fill)
            fill.color = arena.bottomColor
            canvas.drawRect(-400f, GameConfig.VH, vw + 400f, GameConfig.VH + 4000f, fill)
        }

        arena.draw(canvas, camX - vw / (2f * z))

        fighters.shadow(canvas, p1)
        fighters.shadow(canvas, p2)
        // The fighter who is attacking is drawn on top.
        if (p1.attacking && !p2.attacking) {
            fighters.draw(canvas, p2)
            fighters.draw(canvas, p1)
        } else {
            fighters.draw(canvas, p1)
            fighters.draw(canvas, p2)
        }
        particles.draw(canvas)
        bursts.draw(canvas)
        canvas.restore()

        if (flash > 0f) {
            fill.color = Color.WHITE
            fill.alpha = (min(1f, flash) * 255f).toInt()
            canvas.drawRect(0f, 0f, vw, GameConfig.VH, fill)
            fill.alpha = 255
        }
    }
}
