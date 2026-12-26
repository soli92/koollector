package com.koollector.wear

enum class Screen { SETUP, LIFE, COMMANDER, POISON, PLAYER_MENU, GAME_MENU }

enum class Action { PLAYERS, START_LIFE, START, SEAT, UP, DOWN, COMMANDER, POISON, MONARCH, UNDO, GAME_MENU, NEW_GAME, QUIT, BACK }

/** Cosa deve far sentire l'orologio. */
enum class Buzz { NONE, SHORT, LONG }

private const val MAX_PAST = 40
/** I tocchi ravvicinati sullo stesso valore si annullano insieme. */
private const val SAME_CHANGE_MS = 2500L

/** Partita e schermata in corso: tutto cio' che succede a un tocco, senza dipendere da Android. */
class Table(game: Game? = null, past: List<Game> = emptyList()) {
    var game: Game = game ?: newGame(4, LIVES[0])
        private set
    var screen = if (game == null) Screen.SETUP else Screen.LIFE
        private set
    var selected = 0
        private set
    /** Chi infligge i danni da comandante. */
    var source = 1
        private set
    var players = this.game.players.size
        private set
    var life = this.game.startLife
        private set

    private val past = ArrayDeque(past)
    val history: List<Game> get() = past
    private var hasGame = game != null
    private var lastChange = ""
    private var lastAt = 0L

    /** La partita da conservare, se ce n'e' una. */
    val saved: Game? get() = game.takeIf { hasGame }

    /** Il numero al centro. */
    val value: Int
        get() = game.players[selected].let {
            when (screen) {
                Screen.COMMANDER -> it.commander[source]
                Screen.POISON -> it.poison
                else -> it.life
            }
        }

    fun change(by: Int, now: Long): Buzz {
        val next = when (screen) {
            Screen.LIFE -> game.changeLife(selected, by)
            Screen.COMMANDER -> game.changeCommander(selected, source, by)
            Screen.POISON -> game.changePoison(selected, by)
            else -> return Buzz.NONE
        }
        if (next == game) return Buzz.NONE
        val before = game.players[selected].defeat
        remember("$screen $selected $source", now)
        game = next
        val after = next.players[selected].defeat
        return if (after != null && before == null) Buzz.LONG else Buzz.SHORT
    }

    /** `QUIT` lo gestisce chi mostra la finestra. */
    fun tap(action: Action, index: Int, now: Long): Buzz {
        when (action) {
            Action.PLAYERS -> players = index
            Action.START_LIFE -> life = index
            Action.START -> {
                if (hasGame) remember("", now)
                game = newGame(players, life)
                hasGame = true
                selected = 0
                screen = Screen.LIFE
            }
            Action.SEAT -> tapSeat(index)
            Action.UP -> return change(1, now)
            Action.DOWN -> return change(-1, now)
            Action.COMMANDER -> {
                source = game.players.indices.first { it != selected }
                screen = Screen.COMMANDER
            }
            Action.POISON -> screen = Screen.POISON
            Action.MONARCH -> {
                remember("", now)
                game = game.toggleMonarch(selected)
                screen = Screen.LIFE
                return Buzz.SHORT
            }
            Action.UNDO -> {
                game = past.removeLastOrNull() ?: return Buzz.NONE
                lastChange = ""
                selected = minOf(selected, game.players.lastIndex)
                screen = Screen.LIFE
                return Buzz.SHORT
            }
            Action.GAME_MENU -> screen = Screen.GAME_MENU
            Action.NEW_GAME -> {
                players = game.players.size
                life = game.startLife
                screen = Screen.SETUP
            }
            Action.BACK -> back()
            Action.QUIT -> {}
        }
        return Buzz.NONE
    }

    /** Falso se non c'e' nulla a cui tornare. */
    fun back(): Boolean {
        screen = when (screen) {
            Screen.SETUP -> if (hasGame) Screen.LIFE else return false
            Screen.LIFE -> Screen.GAME_MENU
            else -> Screen.LIFE
        }
        return true
    }

    private fun tapSeat(index: Int) {
        when {
            screen == Screen.COMMANDER && index != selected -> source = index
            screen == Screen.LIFE && index == selected -> screen = Screen.PLAYER_MENU
            else -> {
                if (screen != Screen.COMMANDER) selected = index
                screen = Screen.LIFE
            }
        }
    }

    private fun remember(change: String, now: Long) {
        if (change.isEmpty() || change != lastChange || now - lastAt > SAME_CHANGE_MS) {
            past.addLast(game)
            if (past.size > MAX_PAST) past.removeFirst()
        }
        lastChange = change
        lastAt = now
    }
}
