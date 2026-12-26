package com.koollector.wear

import org.junit.Assert.*
import org.junit.Test

fun game(players: Int = 4, life: Int = 40) = newGame(List(players) { Seat(if (it == 0) "Io" else "Giocatore ${it + 1}") }, life)
val Table.now: Game get() = game!!

class TableTest {
    private fun table(players: Int = 4) = Table(game(players))

    @Test fun `i danni da comandante tolgono punti vita e a 21 avvisano una volta`() {
        val t = table()
        t.tap(Action.SEAT, 0, 0); t.tap(Action.COMMANDER, 0, 0); t.tap(Action.SEAT, 2, 0)
        assertEquals(Buzz.SHORT, t.change(20, 0))
        assertEquals(Buzz.LONG, t.change(1, 0))
        assertEquals(Buzz.SHORT, t.change(1, 0))
        assertEquals(18, t.now.players[0].life)
        assertEquals(Defeat.COMMANDER, t.now.players[0].defeat)
        t.change(-50, 0)
        assertEquals(40, t.now.players[0].life)
        assertEquals(Buzz.NONE, t.change(-1, 0))
        t.tap(Action.SEAT, 0, 0)
        assertEquals(Screen.LIFE, t.screen)
    }

    @Test fun `i cambi ravvicinati si annullano insieme, gli altri uno alla volta`() {
        val t = table()
        t.change(-1, 1000); t.change(-1, 1500); t.change(-1, 9000)
        t.tap(Action.UNDO, 0, 9100)
        assertEquals(38, t.value)
        t.tap(Action.UNDO, 0, 9200)
        assertEquals(40, t.value)
        assertEquals(Buzz.NONE, t.tap(Action.UNDO, 0, 9300))
    }

    @Test fun `dopo un annulla il cambio successivo si annulla da solo`() {
        val t = table()
        t.change(-1, 1000); t.tap(Action.UNDO, 0, 1100); t.change(-3, 1200)
        t.tap(Action.UNDO, 0, 1300)
        assertEquals(40, t.value)
    }

    @Test fun `una partita nuova per errore si annulla`() {
        val t = table(6)
        t.tap(Action.SEAT, 5, 0); t.change(-7, 0)
        t.tap(Action.NEW_GAME, 0, 1); t.tap(Action.PLAYERS, 2, 1); t.tap(Action.START_LIFE, 20, 1); t.tap(Action.START, 0, 1)
        assertEquals(listOf(20, 20), t.now.players.map { it.life })
        t.tap(Action.UNDO, 0, 2)
        assertEquals(33, t.now.players[5].life)
    }

    @Test fun `il Monarca e' di uno solo`() {
        val t = table()
        t.tap(Action.MONARCH, 0, 0); assertEquals(0, t.now.monarch)
        t.tap(Action.SEAT, 3, 0); t.tap(Action.MONARCH, 0, 0); assertEquals(3, t.now.monarch)
        t.tap(Action.MONARCH, 0, 0); assertNull(t.now.monarch)
    }

    @Test fun `indietro non perde la partita`() {
        assertFalse(Table().back())
        val t = table()
        t.tap(Action.NEW_GAME, 0, 0)
        assertTrue(t.back())
        assertEquals(Screen.LIFE, t.screen)
        t.back(); assertEquals(Screen.GAME_MENU, t.screen)
    }

    @Test fun `il veleno avvisa a 10 e non va sotto zero`() {
        val t = table()
        t.tap(Action.POISON, 0, 0)
        assertEquals(Buzz.NONE, t.change(-1, 0))
        assertEquals(Buzz.LONG, t.change(10, 0))
        assertEquals(40, t.now.players[0].life)
    }

    @Test fun `la partita si chiude con chi ha vinto, e si puo' riaprire`() {
        val t = table()
        t.tap(Action.FINISH, 0, 0); assertEquals(Screen.WINNER, t.screen)
        t.tap(Action.SEAT, 2, 0)
        assertEquals(2, t.now.winner); assertNotNull(t.now.endedAt); assertEquals(Screen.ENDED, t.screen)
        t.tap(Action.UNDO, 0, 0)
        assertNull(t.now.endedAt); assertEquals(Screen.LIFE, t.screen)
        t.tap(Action.FINISH, 0, 0); t.tap(Action.NO_WINNER, 0, 0)
        assertNull(t.now.winner); assertNotNull(t.now.endedAt)
    }

    @Test fun `una nuova partita tiene i nomi ma non i mazzi`() {
        val t = Table(newGame(listOf(Seat("Io", "m1", "Draghi"), Seat("Nia")), 40), nameFor = { "nuovo $it" })
        t.tap(Action.NEW_GAME, 0, 0); t.tap(Action.PLAYERS, 3, 0); t.tap(Action.START, 0, 0)
        assertEquals(listOf(Seat("Io"), Seat("Nia"), Seat("nuovo 2")), t.now.players.map { it.seat })
    }

    /** Due orologi al posto di orologio e telefono, che si leggono a vicenda le ultime copie inviate. */
    private class Side : Link {
        val sent = mutableMapOf<String, Pair<Int, Game?>>()
        val table = Table(link = this)
        override fun send(game: Game) { sent[game.id] = game.rev to game }
        override fun remove(id: String, rev: Int) { sent[id] = rev to null }
        fun hear(other: Side) = other.sent.toList().sortedBy { it.second.second != null }.forEach { (id, it) -> table.receive(id, it.first, it.second) }
    }

    @Test fun `due dispositivi seguono la stessa partita, anche dopo un'assenza`() {
        val a = Side(); val b = Side()
        a.table.tap(Action.START, 0, 0); b.hear(a)
        assertEquals(a.table.game, b.table.game); assertEquals(Screen.LIFE, b.table.screen)
        b.table.change(-3, 0); a.hear(b)
        assertEquals(37, a.table.value)
        // Riascoltare copie vecchie non cambia nulla.
        b.hear(a); assertEquals(37, b.table.value)
        // Annullare da una parte vale anche per l'altra.
        a.table.tap(Action.UNDO, 0, 0); b.hear(a); assertEquals(40, b.table.value)
        // Lontani: una modifica da una parte, due dall'altra. Vince chi ne ha fatte di piu'.
        a.table.change(-1, 9000); b.table.change(5, 9000); b.table.change(5, 19000)
        a.hear(b); b.hear(a)
        assertEquals(50, a.table.value); assertEquals(a.table.game, b.table.game)
        b.table.tap(Action.FINISH, 0, 0); b.table.tap(Action.SEAT, 1, 0); a.hear(b)
        assertEquals(Screen.ENDED, a.table.screen)
    }

    @Test fun `una nuova partita elimina quella lasciata a meta', e annullando ritorna`() {
        val a = Side(); val b = Side()
        a.table.tap(Action.START, 0, 0); a.table.change(-9, 0); b.hear(a)
        val first = a.table.now.id
        Thread.sleep(2)
        a.table.tap(Action.START, 0, 1); b.hear(a)
        assertEquals(a.table.game, b.table.game); assertNull(a.sent[first]!!.second)
        a.table.tap(Action.UNDO, 0, 2); b.hear(a)
        assertEquals(first, b.table.now.id); assertEquals(31, b.table.value)
    }

    @Test fun `una partita vecchia o finita altrove non sostituisce quella in corso`() {
        val old = game(); Thread.sleep(2)
        val t = Table(game())
        assertFalse(t.receive(old.id, 50, old))
        assertFalse(t.receive("x", 50, null))
        assertFalse(t.receive("y", 50, game().copy(id = "y", endedAt = "2026-12-26T20:00:00.000Z")))
        assertTrue(t.receive(t.now.id, 3, null)); assertEquals(Screen.SETUP, t.screen)
    }

    @Test fun `tra due copie vale la modifica piu' recente, a parita' il telefono`() {
        val pick = { a: Copy, b: Copy -> latest(listOf(a, b)).single() }
        val mine = Copy("g", 3, "a", true); val phone = Copy("g", 3, "b", false)
        assertEquals(phone, pick(mine, phone))
        assertEquals(mine.copy(rev = 4), pick(mine.copy(rev = 4), phone))
        assertEquals(mine.copy(data = null), pick(mine.copy(data = null), phone))
    }
}
