package com.koollector.wear

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Bundle
import android.os.SystemClock
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import androidx.core.view.ViewCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.customview.widget.ExploreByTouchHelper
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sign
import kotlin.math.sin

/** Una zona che si tocca. Le misure sono su uno schermo di 400 x 400, ingrandito quanto serve. */
data class Target(val action: Action, val index: Int, val label: String, val box: RectF)

private const val SIZE = 400f
private const val MID = SIZE / 2
private const val OUTER = 196f
private const val INNER = 118f
private const val CENTER = 108f
private const val REPEAT_MS = 420L
private val UPPER = RectF(MID - CENTER, MID - CENTER, MID + CENTER, MID)
private val LOWER = RectF(MID - CENTER, MID, MID + CENTER, MID + CENTER)
private val RING = listOf(Screen.LIFE, Screen.COMMANDER, Screen.POISON, Screen.WINNER)

private val BRIGHT = intArrayOf(0xFFFF9A6B.toInt(), 0xFF7CC4FF.toInt(), 0xFFFFD84D.toInt(), 0xFFC9A2FF.toInt(), 0xFF7FE0B0.toInt(), 0xFFFF9EC4.toInt())
private val DEEP = intArrayOf(0xFF5A2A16.toInt(), 0xFF173C5C.toInt(), 0xFF544407.toInt(), 0xFF3C2563.toInt(), 0xFF12452F.toInt(), 0xFF5C1F3A.toInt())
private const val WHITE = 0xFFFFFFFF.toInt()
private const val BLACK = 0xFF000000.toInt()
private const val DARK = 0xFF160309.toInt()
private const val PANEL = 0xFF1A1618.toInt()
private const val GREY = 0xFF3A3638.toInt()
private const val SOFT = 0xFFCFC4C8.toInt()
private const val ALERT = 0xFFFF8A7A.toInt()

@SuppressLint("ViewConstructor")
class ScoreView(
    context: Context,
    private val table: Table,
    private val onChange: (Buzz) -> Unit,
    private val onQuit: () -> Unit,
) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val bold = Typeface.create("sans-serif", Typeface.BOLD)
    private val medium = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    private var pressed: Target? = null
    private var didRepeat = false
    private var turned = 0f

    /** Schermo sempre acceso a basso consumo: solo contorni e numeri, che si spostano di poco ogni minuto. */
    var ambientShift: Int? = null
        set(value) {
            field = value
            release()
            invalidate()
        }

    private val access = Access()

    init {
        isFocusable = true
        isFocusableInTouchMode = true
        // Il riquadro del fuoco coprirebbe tutto lo schermo; i lettori di schermo usano le zone.
        defaultFocusHighlightEnabled = false
        ViewCompat.setAccessibilityDelegate(this, access)
    }

    // ---- Zone ----

    /** Solo dove una partita c'e' di sicuro: in tutte le schermate tranne quella iniziale. */
    private val game get() = table.game!!

    /** I nomi assegnati dall'app, nelle due lingue, si accorciano: «Giocatore 2» non sta in uno spicchio. */
    private fun name(player: Int) = game.players[player].seat.name.let {
        if (it == "Giocatore ${player + 1}" || it == "Player ${player + 1}") text(R.string.short_player, player + 1) else it
    }
    private fun text(id: Int, vararg args: Any) = resources.getString(id, *args)
    private fun box(x: Float, y: Float, w: Float, h: Float) = RectF(x - w / 2, y, x + w / 2, y + h)
    private fun angle(player: Int) = PI / 2 + player * 2 * PI / game.players.size

    fun targets(): List<Target> = when (table.screen) {
        Screen.SETUP -> PLAYERS.map { Target(Action.PLAYERS, it, "$it", box(MID + (it - 4) * 70f, 88f, 64f, 64f)) } +
            LIVES.mapIndexed { i, n -> Target(Action.START_LIFE, n, "$n", box(MID - 62 + i * 124f, 196f, 114f, 66f)) } +
            Target(Action.START, 0, text(R.string.start), box(MID, 282f, 210f, 74f))
        Screen.PLAYER_MENU -> listOf(
            Target(Action.COMMANDER, 0, text(R.string.commander), box(MID, 56f, 292f, 72f)),
            Target(Action.POISON, 0, text(R.string.poison, game.players[table.selected].poison), box(MID - 90, 136f, 174f, 72f)),
            Target(Action.MONARCH, 0, text(if (game.monarch == table.selected) R.string.monarch_on else R.string.monarch), box(MID + 90, 136f, 174f, 72f)),
            Target(Action.UNDO, 0, text(R.string.undo), box(MID - 88, 216f, 170f, 72f)),
            Target(Action.GAME_MENU, 0, text(R.string.game), box(MID + 88, 216f, 170f, 72f)),
            Target(Action.BACK, 0, text(R.string.back), box(MID, 296f, 190f, 70f)),
        )
        Screen.GAME_MENU -> listOf(
            Target(Action.UNDO, 0, text(R.string.undo), box(MID, 48f, 260f, 72f)),
            Target(Action.FINISH, 0, text(R.string.finish), box(MID, 128f, 340f, 72f)),
            Target(Action.NEW_GAME, 0, text(R.string.new_game), box(MID - 82, 208f, 190f, 72f)),
            Target(Action.QUIT, 0, text(R.string.quit), box(MID + 99, 208f, 156f, 72f)),
            Target(Action.BACK, 0, text(R.string.back), box(MID, 288f, 230f, 72f)),
        )
        Screen.ENDED -> listOf(
            Target(Action.NEW_GAME, 0, text(R.string.new_game), box(MID, 212f, 300f, 74f)),
            Target(Action.UNDO, 0, text(R.string.undo), box(MID - 68, 294f, 130f, 66f)),
            Target(Action.QUIT, 0, text(R.string.quit), box(MID + 68, 294f, 130f, 66f)),
        )
        else -> game.players.indices.map { i ->
            val a = angle(i)
            Target(Action.SEAT, i, sayPlayer(i), box((MID + 157 * cos(a)).toFloat(), (MID + 157 * sin(a)).toFloat() - 38, 76f, 76f))
        } + if (table.screen == Screen.WINNER) listOf(
            Target(Action.BACK, 0, text(R.string.back), UPPER),
            Target(Action.NO_WINNER, 0, text(R.string.no_winner), LOWER),
        ) else listOf(
            Target(Action.UP, 0, text(R.string.add, table.value), UPPER),
            Target(Action.DOWN, 0, text(R.string.remove, table.value), LOWER),
        )
    }

    private fun sayPlayer(i: Int): String {
        if (table.screen == Screen.WINNER) return name(i)
        val isSource = table.screen == Screen.COMMANDER
        if (isSource && i == table.selected) return text(R.string.back)
        val p = game.players[i]
        return listOfNotNull(
            if (isSource) text(R.string.say_commander, name(i), game.players[table.selected].commander[i])
            else text(R.string.say_life, name(i), p.life),
            text(R.string.say_monarch).takeIf { game.monarch == i },
            p.defeat?.let(::why).takeIf { !isSource },
            text(R.string.say_selected).takeIf { i == if (isSource) table.source else table.selected },
        ).joinToString()
    }

    private fun why(defeat: Defeat) = text(
        when (defeat) {
            Defeat.LIFE -> R.string.out_life
            Defeat.COMMANDER -> R.string.out_commander
            Defeat.POISON -> R.string.out_poison
        },
    )

    private val scale get() = min(width, height) / SIZE

    /** Coordinate della vista. Nell'anello e al centro conta la forma tonda, non il riquadro. */
    fun targetAt(px: Float, py: Float): Target? {
        val x = (px - width / 2f) / scale + MID
        val y = (py - height / 2f) / scale + MID
        val all = targets()
        if (table.screen !in RING) {
            return all.firstOrNull { it.box.contains(x, y) }
        }
        val dx = x - MID
        val dy = y - MID
        if (hypot(dx, dy) <= (INNER + CENTER) / 2) return all.first { it.box === if (dy < 0) UPPER else LOWER }
        val step = 2 * PI / game.players.size
        val turn = (atan2(dy, dx).toDouble() - PI / 2 + step / 2 + 4 * PI) % (2 * PI)
        return all[(turn / step).toInt().coerceAtMost(game.players.lastIndex)]
    }

    // ---- Comandi ----

    private val repeat = object : Runnable {
        override fun run() {
            didRepeat = true
            change(if (pressed?.action == Action.UP) 5 else -5)
            postDelayed(this, REPEAT_MS)
        }
    }

    /** La partita e' cambiata dal telefono. */
    fun refresh() {
        release()
        invalidate()
        access.invalidateRoot()
    }

    private fun change(by: Int) = done(table.change(by, SystemClock.elapsedRealtime()))

    private fun done(buzz: Buzz) {
        onChange(buzz)
        invalidate()
        access.invalidateRoot()
    }

    fun perform(target: Target) {
        if (target.action == Action.QUIT) onQuit()
        else done(table.tap(target.action, target.index, SystemClock.elapsedRealtime()))
    }

    /** Falso se da qui si esce dall'app. */
    fun back(): Boolean = table.back().also { done(Buzz.NONE) }

    private fun release() {
        removeCallbacks(repeat)
        pressed = null
    }

    override fun performClick(): Boolean = super.performClick()

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (ambientShift != null) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                pressed = targetAt(event.x, event.y)
                didRepeat = false
                if (pressed?.action == Action.UP || pressed?.action == Action.DOWN) {
                    postDelayed(repeat, ViewConfiguration.getLongPressTimeout().toLong())
                }
            }
            MotionEvent.ACTION_MOVE -> {
                val at = targetAt(event.x, event.y)
                if (at?.action != pressed?.action || at?.index != pressed?.index) release()
            }
            MotionEvent.ACTION_UP -> {
                val target = pressed
                release()
                if (target != null && !didRepeat) {
                    perform(target)
                    performClick()
                }
            }
            MotionEvent.ACTION_CANCEL -> release()
        }
        invalidate()
        return true
    }

    /** Ghiera, corona o bordo tattile: in senso orario si aggiunge, uno scatto vale 1. */
    override fun onGenericMotionEvent(event: MotionEvent): Boolean {
        if (event.action != MotionEvent.ACTION_SCROLL || !event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
            return super.onGenericMotionEvent(event)
        }
        val delta = -event.getAxisValue(MotionEvent.AXIS_SCROLL)
        // Cambiando verso si riparte: altrimenti il primo scatto andrebbe perso.
        turned = if (sign(delta) == sign(turned)) turned + delta else delta
        val steps = turned.toInt()
        if (steps != 0) {
            turned -= steps
            change(steps)
        }
        return true
    }

    override fun dispatchHoverEvent(event: MotionEvent) = access.dispatchHoverEvent(event) || super.dispatchHoverEvent(event)
    override fun dispatchKeyEvent(event: KeyEvent) = access.dispatchKeyEvent(event) || super.dispatchKeyEvent(event)

    // ---- Disegno ----

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(BLACK)
        val shift = ambientShift
        canvas.translate(width / 2f + (shift ?: 0) % 3 * 2f, height / 2f + (shift ?: 0) / 3 % 3 * 2f)
        canvas.scale(scale, scale)
        canvas.translate(-MID, -MID)
        when (table.screen) {
            Screen.SETUP -> if (shift == null) {
                write(canvas, text(R.string.players), MID, 72f, 24f, SOFT, medium)
                write(canvas, text(R.string.life), MID, 184f, 24f, SOFT, medium)
                for (t in targets()) {
                    val on = t.index == table.players && t.action == Action.PLAYERS ||
                        t.index == table.life && t.action == Action.START_LIFE || t.action == Action.START
                    pill(canvas, t, if (on) BRIGHT[0] else GREY, if (on) DARK else WHITE, 30f)
                }
            } else write(canvas, text(R.string.app_name), MID, MID + 10, 30f, SOFT, medium)
            Screen.PLAYER_MENU, Screen.GAME_MENU -> if (shift == null) {
                val color = if (table.screen == Screen.PLAYER_MENU) DEEP[table.selected] else GREY
                if (table.screen == Screen.PLAYER_MENU) {
                    write(canvas, short(name(table.selected), 26f, 190f), MID, 42f, 26f, BRIGHT[table.selected], bold)
                }
                for (t in targets()) {
                    val off = t.action == Action.UNDO && table.history.isEmpty()
                    pill(canvas, t, if (t.action == Action.BACK) GREY else color, if (off) 0xFF8A8286.toInt() else WHITE, 25f)
                }
            } else board(canvas, true)
            Screen.ENDED -> {
                val winner = game.winner
                val title = if (winner == null) text(R.string.no_winner) else if (winner == 0) text(R.string.i_won) else text(R.string.won, name(winner))
                write(canvas, title, MID, 98f, 34f, if (winner == null || shift != null) WHITE else BRIGHT[winner], bold, 270f)
                if (shift == null) {
                    val note = text(R.string.goes_to_phone).split(". ")
                    write(canvas, note[0] + ".", MID, 144f, 22f, SOFT, medium)
                    write(canvas, note[1], MID, 178f, 22f, SOFT, medium, 350f)
                    for (t in targets()) pill(canvas, t, if (t.action == Action.NEW_GAME) BRIGHT[0] else GREY, if (t.action == Action.NEW_GAME) DARK else WHITE, 25f)
                }
            }
            else -> board(canvas, shift != null)
        }
    }

    private fun board(canvas: Canvas, isAmbient: Boolean) {
        game.players.indices.forEach { seat(canvas, it, isAmbient) }
        val p = game.players[table.selected]
        val by = table.screen
        val isCommander = by == Screen.COMMANDER
        val color = BRIGHT[if (isCommander) table.source else table.selected]
        if (!isAmbient) {
            for (box in listOf(UPPER, LOWER)) {
                paint.style = Paint.Style.FILL
                paint.color = if (pressed?.box === box) GREY else PANEL
                canvas.drawArc(
                    RectF(MID - CENTER, MID - CENTER, MID + CENTER, MID + CENTER).apply { offset(0f, if (box === UPPER) -1f else 1f) },
                    if (box === UPPER) 180f else 0f, 180f, true, paint,
                )
            }
            if (table.screen != Screen.WINNER) {
                write(canvas, "+", MID, 128f, 40f, WHITE, bold)
                write(canvas, "−", MID, 298f, 40f, WHITE, bold)
            }
        }
        if (table.screen == Screen.WINNER) {
            write(canvas, text(R.string.back), MID, 150f, 22f, SOFT, medium)
            write(canvas, text(R.string.who_won), MID, 210f, 30f, WHITE, bold)
            write(canvas, text(R.string.nobody), MID, 266f, 24f, WHITE, medium)
            return
        }
        val title = when (by) {
            Screen.COMMANDER -> "${short(name(table.source), 21f, 74f)} → ${short(name(table.selected), 21f, 74f)}"
            Screen.POISON -> text(R.string.poison_of, short(name(table.selected), 21f, 100f))
            else -> short(name(table.selected), 21f, 180f)
        }
        val out = p.defeat
        val note = when (by) {
            Screen.COMMANDER -> text(R.string.of, LETHAL_COMMANDER)
            Screen.POISON -> text(R.string.of, LETHAL_POISON)
            else -> out?.let(::why)
        }
        write(canvas, title, MID, 153f, 21f, if (isAmbient) SOFT else color, medium)
        write(canvas, "${table.value}", MID, if (note == null) 232f else 223f, if (note == null) 82f else 70f, WHITE, bold)
        if (note != null) write(canvas, note, MID, 252f, 21f, if (by == Screen.LIFE && !isAmbient) ALERT else SOFT, medium)
    }

    private fun seat(canvas: Canvas, i: Int, isAmbient: Boolean) {
        val isCommander = table.screen == Screen.COMMANDER
        val isReturn = isCommander && i == table.selected
        val isWinner = table.screen == Screen.WINNER
        val isOn = !isWinner && i == if (isCommander) table.source else table.selected
        val isPressed = pressed?.action == Action.SEAT && pressed?.index == i
        val isOut = game.players[i].defeat != null
        val mid = Math.toDegrees(angle(i)).toFloat()
        val half = 180f / game.players.size
        // Lo stesso spazio tra uno spicchio e l'altro sul bordo esterno e su quello interno.
        val gapOut = 1.3f
        val gapIn = gapOut * OUTER / INNER
        path.reset()
        path.arcTo(RectF(MID - OUTER, MID - OUTER, MID + OUTER, MID + OUTER), mid - half + gapOut, 2 * (half - gapOut), true)
        path.arcTo(RectF(MID - INNER, MID - INNER, MID + INNER, MID + INNER), mid + half - gapIn, -2 * (half - gapIn), false)
        path.close()
        paint.style = if (isAmbient) Paint.Style.STROKE else Paint.Style.FILL
        paint.strokeWidth = 2f
        paint.color = when {
            isAmbient -> GREY
            isReturn || isPressed -> GREY
            isOn -> BRIGHT[i]
            else -> DEEP[i]
        }
        canvas.drawPath(path, paint)
        val ink = if (isOn && !isAmbient && !isPressed) DARK else if (isAmbient || isOut) SOFT else WHITE
        val x = (MID + 157 * cos(angle(i))).toFloat()
        val y = (MID + 157 * sin(angle(i))).toFloat()
        if (isReturn && !isAmbient) {
            write(canvas, text(R.string.back), x, y + 7, 19f, WHITE, medium, 70f)
            return
        }
        if (isWinner) {
            write(canvas, short(name(i), 22f, 74f), x, y + 8, 22f, ink, bold)
            return
        }
        val shown = if (isCommander && !isReturn) game.players[table.selected].commander[i] else game.players[i].life
        write(canvas, short(name(i), 21f, 72f), x, y - 9, 21f, ink, medium)
        val w = write(canvas, "$shown", x, y + 26, 37f, ink, bold, 72f)
        if (isOut && !isCommander) {
            paint.strokeWidth = 4f
            canvas.drawLine(x - w / 2 - 4, y + 13, x + w / 2 + 4, y + 13, paint)
        }
        if (game.monarch == i) crown(canvas, x, y - 43, ink)
    }

    private fun crown(canvas: Canvas, x: Float, y: Float, color: Int) {
        path.reset()
        listOf(-9f to 14f, -11f to 1f, -5f to 6f, 0f to -2f, 5f to 6f, 11f to 1f, 9f to 14f)
            .forEachIndexed { i, (dx, dy) -> if (i == 0) path.moveTo(x + dx, y + dy) else path.lineTo(x + dx, y + dy) }
        path.close()
        paint.style = Paint.Style.FILL
        paint.color = color
        canvas.drawPath(path, paint)
    }

    private fun pill(canvas: Canvas, target: Target, fill: Int, ink: Int, size: Float) {
        val isPressed = pressed?.let { it.action == target.action && it.index == target.index } == true
        paint.style = Paint.Style.FILL
        paint.color = if (isPressed) SOFT else fill
        val r = target.box.height() / 2
        canvas.drawRoundRect(target.box, r, r, paint)
        write(canvas, target.label, target.box.centerX(), target.box.centerY() + size * .35f, size, if (isPressed) DARK else ink, medium, target.box.width() - 24)
    }

    /** Un nome lungo si taglia: rimpicciolito non si leggerebbe. */
    private fun short(text: String, size: Float, max: Float): String {
        paint.typeface = bold
        paint.textSize = size
        if (paint.measureText(text) <= max) return text
        val dots = paint.measureText("…")
        return text.take(paint.breakText(text, true, max - dots, null)).trimEnd() + "…"
    }

    /** Scrive al centro di `x`, rimpicciolendo se non ci sta; restituisce la larghezza. */
    private fun write(canvas: Canvas, text: String, x: Float, y: Float, size: Float, color: Int, font: Typeface, max: Float = 190f): Float {
        paint.style = Paint.Style.FILL
        paint.color = color
        paint.typeface = font
        paint.textAlign = Paint.Align.CENTER
        paint.textSize = size
        val natural = paint.measureText(text)
        if (natural > max) paint.textSize = size * max / natural
        canvas.drawText(text, x, y, paint)
        return min(natural, max)
    }

    // ---- Lettori di schermo ----

    private inner class Access : ExploreByTouchHelper(this) {
        override fun getVirtualViewAt(x: Float, y: Float): Int {
            val at = targetAt(x, y) ?: return INVALID_ID
            return targets().indexOfFirst { it.action == at.action && it.index == at.index }
        }

        override fun getVisibleVirtualViews(ids: MutableList<Int>) { ids += targets().indices }

        override fun onPopulateNodeForVirtualView(id: Int, node: AccessibilityNodeInfoCompat) {
            val target = targets().getOrNull(id)
            node.contentDescription = target?.label ?: ""
            node.className = "android.widget.Button"
            node.addAction(AccessibilityNodeInfoCompat.ACTION_CLICK)
            val b = target?.box ?: RectF(0f, 0f, 1f, 1f)
            val dx = width / 2f
            val dy = height / 2f
            @Suppress("DEPRECATION")
            node.setBoundsInParent(Rect(
                ((b.left - MID) * scale + dx).toInt(), ((b.top - MID) * scale + dy).toInt(),
                ((b.right - MID) * scale + dx).toInt(), ((b.bottom - MID) * scale + dy).toInt(),
            ))
        }

        override fun onPerformActionForVirtualView(id: Int, action: Int, arguments: Bundle?): Boolean {
            if (action != AccessibilityNodeInfoCompat.ACTION_CLICK) return false
            perform(targets().getOrNull(id) ?: return false)
            return true
        }
    }
}
