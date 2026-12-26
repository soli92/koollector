package com.koollector.wear

import org.junit.Assert.*
import org.junit.Test

class TableTest {
    private fun table(players: Int = 4) = Table(newGame(players, 40))

    @Test fun `i danni da comandante tolgono punti vita e a 21 avvisano una volta`() {
        val t = table()
        t.tap(Action.SEAT, 0, 0); t.tap(Action.COMMANDER, 0, 0); t.tap(Action.SEAT, 2, 0)
        assertEquals(Buzz.SHORT, t.change(20, 0))
        assertEquals(Buzz.LONG, t.change(1, 0))
        assertEquals(Buzz.SHORT, t.change(1, 0))
        assertEquals(18, t.game.players[0].life)
        assertEquals(Defeat.COMMANDER, t.game.players[0].defeat)
        t.change(-50, 0)
        assertEquals(40, t.game.players[0].life)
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
        assertEquals(listOf(20, 20), t.game.players.map { it.life })
        t.tap(Action.UNDO, 0, 2)
        assertEquals(33, t.game.players[5].life)
    }

    @Test fun `il Monarca e' di uno solo`() {
        val t = table()
        t.tap(Action.MONARCH, 0, 0); assertEquals(0, t.game.monarch)
        t.tap(Action.SEAT, 3, 0); t.tap(Action.MONARCH, 0, 0); assertEquals(3, t.game.monarch)
        t.tap(Action.MONARCH, 0, 0); assertNull(t.game.monarch)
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
        assertEquals(40, t.game.players[0].life)
    }
}
