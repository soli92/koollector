package com.koollector.wear

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.InputDevice
import android.view.MotionEvent
import android.view.MotionEvent.PointerCoords
import android.view.MotionEvent.PointerProperties
import com.google.android.wearable.compat.WearableActivityController
import java.io.File
import java.time.Duration
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val PX = 432

/** La vista vera, disegnata e toccata su uno schermo tondo di 432 punti. Le immagini vanno in `build/schermate`. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "it-w216dp-h216dp-small-notlong-round-watch-xhdpi")
class ScoreViewTest {
    private val context get() = RuntimeEnvironment.getApplication()
    private var buzz = Buzz.NONE

    private fun again() = Store(context).load().let { Table(it.lastOrNull(), it.dropLast(1)) }

    private fun view(table: Table) = ScoreView(context, table, { buzz = it }, {}).apply { layout(0, 0, PX, PX) }

    private fun ScoreView.touch(action: Int, x: Float, y: Float) =
        dispatchTouchEvent(MotionEvent.obtain(0, 0, action, x, y, 0))

    private fun ScoreView.press(x: Float, y: Float) {
        touch(MotionEvent.ACTION_DOWN, x, y)
        touch(MotionEvent.ACTION_UP, x, y)
    }

    private fun ScoreView.press(action: Action, index: Int = 0) =
        targets().first { it.action == action && it.index == index }.box.let { press(it.centerX() * PX / 400, it.centerY() * PX / 400) }

    private fun ScoreView.turn(by: Float) = dispatchGenericMotionEvent(
        MotionEvent.obtain(
            0, 0, MotionEvent.ACTION_SCROLL, 1, arrayOf(PointerProperties().apply { id = 0 }),
            arrayOf(PointerCoords().apply { setAxisValue(MotionEvent.AXIS_SCROLL, by) }),
            0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_ROTARY_ENCODER, 0,
        ),
    )

    private fun ScoreView.shot(name: String) {
        val bitmap = Bitmap.createBitmap(PX, PX, Bitmap.Config.ARGB_8888)
        draw(Canvas(bitmap))
        File("build/schermate").apply { mkdirs() }.resolve("$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun `ogni spicchio si tocca al centro e vicino ai bordi`() {
        for (n in PLAYERS) {
            val v = view(Table(game(n)))
            for (i in 0 until n) for (off in listOf(-.45, 0.0, .45)) for (r in listOf(.6, .75, .97)) {
                val a = PI / 2 + (i + off) * 2 * PI / n
                val at = v.targetAt((PX / 2 * (1 + r * cos(a))).toFloat(), (PX / 2 * (1 + r * sin(a))).toFloat())
                assertEquals("$n giocatori, spicchio $i, $off, $r", i to Action.SEAT, at?.index to at?.action)
            }
        }
    }

    @Test fun `una partita intera con le dita`() {
        val t = Table(nameFor = { if (it == 0) "Io" else "Giocatore ${it + 1}" })
        val v = view(t)
        v.shot("01-inizio")
        v.press(Action.PLAYERS, 5); assertEquals(5, t.players); v.press(Action.START_LIFE, 40); v.press(Action.START)
        v.press(Action.DOWN); v.press(Action.DOWN); v.press(Action.UP)
        assertEquals(39, t.value)
        v.press(Action.SEAT, 2); v.press(Action.DOWN)
        assertEquals(39, t.now.players[2].life)
        v.press(Action.SEAT, 2)
        v.shot("02-menu-giocatore")
        v.press(Action.MONARCH)
        v.press(Action.SEAT, 2); v.press(Action.COMMANDER); v.press(Action.SEAT, 4)
        repeat(14) { v.press(Action.UP) }
        v.shot("03-comandante")
        assertEquals(14, t.now.players[2].commander[4])
        assertEquals(25, t.now.players[2].life)
        repeat(7) { v.press(Action.UP) }
        assertEquals(Buzz.LONG, buzz)
        v.press(Action.SEAT, 2); v.press(Action.SEAT, 0)
        v.shot("04-partita-5")
        v.press(Action.SEAT, 2)
        v.shot("05-eliminato")
        v.back()
        v.shot("06-menu-partita")
        v.back()
        v.ambientShift = 1
        v.shot("07-basso-consumo")
        assertFalse(v.touch(MotionEvent.ACTION_DOWN, 200f, 100f))
    }

    @Test fun `tenendo premuto si va di 5 in 5 e il rilascio non conta`() {
        val t = Table(game(2))
        val v = view(t)
        // La ripetizione parte solo in una finestra vera.
        Robolectric.buildActivity(android.app.Activity::class.java).setup().get().setContentView(v)
        shadowOf(Looper.getMainLooper()).idle()
        v.layout(0, 0, PX, PX)
        v.touch(MotionEvent.ACTION_DOWN, PX / 2f, PX * .65f)
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(android.view.ViewConfiguration.getLongPressTimeout() + 450L))
        v.touch(MotionEvent.ACTION_UP, PX / 2f, PX * .65f)
        assertEquals(30, t.value)
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(3))
        assertEquals(30, t.value)
    }

    private fun ScoreView.swipe() {
        touch(MotionEvent.ACTION_DOWN, PX * .3f, PX * .6f)
        for (i in 1..8) touch(MotionEvent.ACTION_MOVE, PX * (.3f + .06f * i), PX * .6f)
        touch(MotionEvent.ACTION_UP, PX * .78f, PX * .6f)
    }

    @Test fun `scorrendo si torna indietro, dalla partita si esce, e i punti non cambiano`() {
        val t = Table(game(4))
        var isClosed = false
        val v = ScoreView(context, t, {}, { isClosed = true }).apply { layout(0, 0, PX, PX) }
        t.tap(Action.POISON, 0, 0)
        v.swipe()
        assertEquals(Screen.LIFE, t.screen); assertFalse(isClosed); assertEquals(0, t.now.players[0].poison)
        v.swipe()
        assertTrue(isClosed); assertEquals(40, t.value)
    }

    /** 192 dp e' lo schermo piu' piccolo ammesso: 400 unita' di disegno, quindi 48 dp sono 100. */
    @Test fun `i pulsanti sono grandi e nessuno si sovrappone o esce dal bordo`() {
        val t = Table(game(6))
        val v = view(t)
        for (open in listOf(Action.NEW_GAME, Action.GAME_MENU, Action.FINISH)) {
            t.tap(open, 0, 0)
            if (t.screen == Screen.WINNER) t.tap(Action.SEAT, 0, 0)
            val all = v.targets().filter { it.action != Action.BACK }
            for (a in all) {
                for (y in listOf(a.box.centerY() - 49.5f, a.box.centerY() + 49.5f)) assertEquals(a.label, a.action, v.targetAt(a.box.centerX() * PX / 400, y * PX / 400)?.action)
                assertTrue("${a.label} ${a.box}", a.box.height() >= 94 && a.box.width() >= 94)
                // Il punto piu' lontano di un pulsante arrotondato.
                val r = a.box.height() / 2
                val x = maxOf(Math.abs(a.box.left + r - 200), Math.abs(a.box.right - r - 200))
                assertTrue("${a.label} esce dal bordo", Math.hypot(x.toDouble(), a.box.centerY() - 200.0) + r <= 200)
                for (b in all) assertTrue("${a.label} su ${b.label}", a === b || !android.graphics.RectF.intersects(a.box, b.box))
            }
        }
        t.tap(Action.UNDO, 0, 0); t.tap(Action.SEAT, 0, 0)
        assertEquals(Screen.PLAYER_MENU, t.screen)
        for (a in v.targets().drop(1)) assertTrue(a.label, a.box.height() >= 94 && v.targetAt(a.box.centerX() * PX / 400, a.box.centerY() * PX / 400) == a)
    }

    @Test fun `con i caratteri piu' grandi`() {
        context.resources.configuration.fontScale = 1.24f
        val t = Table(readGame(JSONObject(javaClass.getResource("/partita.json")!!.readText())))
        val v = view(t)
        v.shot("20-grandi-partita")
        t.tap(Action.SEAT, 0, 0); v.shot("21-grandi-menu")
        t.tap(Action.COMMANDER, 0, 0); v.shot("22-grandi-comandante")
        t.tap(Action.NEW_GAME, 0, 0); v.shot("23-grandi-inizio")
        t.tap(Action.BACK, 0, 0); t.tap(Action.FINISH, 0, 0); t.tap(Action.NO_WINNER, 0, 0); v.shot("24-grandi-fine")
        context.resources.configuration.fontScale = 1f
    }

    @Test fun `il dito che scivola via non conta`() {
        val t = Table(game(4))
        val v = view(t)
        v.touch(MotionEvent.ACTION_DOWN, PX / 2f, PX * .35f)
        v.touch(MotionEvent.ACTION_MOVE, PX / 2f, PX * .05f)
        v.touch(MotionEvent.ACTION_UP, PX / 2f, PX * .05f)
        assertEquals(40, t.value)
        assertEquals(0, t.selected)
    }

    @Test fun `la ghiera aggiunge in senso orario, anche a frazioni di scatto`() {
        val t = Table(game(4))
        val v = view(t)
        v.turn(-1f); assertEquals(41, t.value)
        v.turn(2f); assertEquals(39, t.value)
        repeat(4) { v.turn(.25f) }
        assertEquals(38, t.value)
    }

    @Test fun `la partita si ritrova riaprendo l'app, con le mosse da annullare`() {
        val t = Table(game(3))
        t.change(-4, 0); t.tap(Action.MONARCH, 0, 0); t.tap(Action.COMMANDER, 0, 0); t.change(3, 0)
        Store(context).save(t)
        val again = again()
        assertEquals(t.game, again.game)
        assertEquals(t.history, again.history)
        assertEquals(Screen.LIFE, again.screen)
    }

    @Test fun `dati salvati illeggibili fanno ripartire da capo`() {
        context.getSharedPreferences("partita", 0).edit().putString("partite", "[{]").commit()
        assertEquals(Screen.SETUP, again().screen)
    }

    @Test fun `l'app si apre, salva e ritrova la partita`() {
        val first = Robolectric.buildActivity(MainActivity::class.java).setup()
        val v = (first.get().findViewById<android.view.ViewGroup>(android.R.id.content)).getChildAt(0) as ScoreView
        assertTrue(v.hasFocus())
        v.perform(v.targets().first { it.action == Action.START })
        v.perform(v.targets().first { it.action == Action.DOWN })
        first.pause().stop().destroy()
        assertEquals(39, again().value)
    }

    @Test fun `a basso consumo i tocchi non contano, al risveglio si'`() {
        Store(context).save(Table(game(4)))
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val v = (activity.findViewById<android.view.ViewGroup>(android.R.id.content)).getChildAt(0) as ScoreView
        val watch = WearableActivityController.callback!!
        watch.onEnterAmbient(android.os.Bundle()); watch.onUpdateAmbient()
        assertEquals(1, v.ambientShift)
        v.press(v.width / 2f, v.height * .65f)
        assertEquals(40, again().value)
        watch.onExitAmbient()
        v.press(v.width / 2f, v.height * .65f)
        assertEquals(39, again().value)
    }

    @Test fun `il tasto indietro apre il menu e poi torna alla partita`() {
        Store(context).save(Table(game(4)))
        val activity = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val v = (activity.findViewById<android.view.ViewGroup>(android.R.id.content)).getChildAt(0) as ScoreView
        activity.onBackPressedDispatcher.onBackPressed()
        assertTrue(v.targets().any { it.action == Action.QUIT })
        activity.onBackPressedDispatcher.onBackPressed()
        assertFalse(activity.isFinishing)
        activity.onBackPressedDispatcher.onBackPressed()
        v.perform(v.targets().first { it.action == Action.QUIT })
        assertTrue(activity.isFinishing)
    }

    @Test fun `la partita del telefono si legge e si riscrive senza perdere nulla`() {
        val text = javaClass.getResource("/partita.json")!!.readText()
        val read = readGame(JSONObject(text))
        assertEquals(12, read.rev); assertEquals(4, read.players[0].energy); assertEquals(1, read.initiative)
        assertEquals(read, readGame(read.toJson()))
        fun keys(json: JSONObject): Set<String> = json.keys().asSequence().toSet()
        val written = read.toJson()
        assertEquals(keys(JSONObject(text)), keys(written))
        assertEquals(keys(JSONObject(text).getJSONArray("players").getJSONObject(0)), keys(written.getJSONArray("players").getJSONObject(0)))

        val t = Table(read)
        val v = view(t)
        v.shot("11-nomi-dal-telefono")
        t.tap(Action.SEAT, 0, 0); t.tap(Action.COMMANDER, 0, 0)
        v.shot("12-comandante-nomi")
        t.tap(Action.FINISH, 0, 0)
        v.shot("13-chi-ha-vinto")
        v.press(Action.SEAT, 1)
        assertEquals(1, t.now.winner)
        v.shot("14-fine")
        v.press(Action.UNDO)
        assertEquals(Screen.LIFE, t.screen)
        v.press(PX / 2f, PX * .02f) // tra due spicchi non succede nulla di strano
        t.tap(Action.FINISH, 0, 0); v.press(PX / 2f, PX * .65f)
        assertNull(t.now.winner); assertEquals(Screen.ENDED, t.screen)
    }

    @Test @Config(qualifiers = "en") fun `sei giocatori in inglese, numeri lunghi`() {
        val t = Table(game(6))
        val v = view(t)
        t.change(-52, 0); t.tap(Action.SEAT, 1, 0); t.change(960, 0)
        v.shot("08-sei-giocatori")
        v.press(Action.SEAT, 1)
        v.shot("09-menu-inglese")
        t.tap(Action.POISON, 0, 0); t.change(3, 0)
        v.shot("10-veleno")
    }

    /** Le immagini della scheda di Google Play, in `build/schermate/store`. */
    private fun store(folder: String, vararg names: String) {
        val t = Table(newGame(names.map { Seat(it) }, 40))
        val v = view(t)
        fun shot(name: String) = v.shot("store/$folder/$name")
        File("build/schermate/store/$folder").mkdirs()
        for ((i, by) in listOf(-9, -22, 3, -14).withIndex()) { t.tap(Action.SEAT, i, 0); if (t.screen == Screen.PLAYER_MENU) t.tap(Action.BACK, 0, 0); t.change(by, 0) }
        t.tap(Action.SEAT, 1, 0); t.tap(Action.SEAT, 1, 0); t.tap(Action.MONARCH, 0, 0)
        if (t.screen == Screen.PLAYER_MENU) t.tap(Action.BACK, 0, 0)
        t.tap(Action.SEAT, 0, 0); shot("1-partita")
        t.tap(Action.SEAT, 0, 0); shot("3-menu")
        t.tap(Action.COMMANDER, 0, 0); t.tap(Action.SEAT, 3, 0); t.change(8, 0); shot("2-comandante")
        t.tap(Action.FINISH, 0, 0); t.tap(Action.SEAT, 0, 0); shot("5-fine")
        t.tap(Action.NEW_GAME, 0, 0); shot("4-inizio")
    }

    @Test fun `immagini per lo store in italiano`() = store("it", "Io", "Anna", "Luca", "Sara")

    @Test @Config(qualifiers = "en") fun `immagini per lo store in inglese`() = store("en", "Me", "Anna", "Luke", "Sara")
}
