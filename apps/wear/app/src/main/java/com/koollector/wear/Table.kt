package com.koollector.wear

enum class Screen { SETUP, LIFE, COMMANDER, POISON, PLAYER_MENU, GAME_MENU, WINNER, ENDED }

enum class Action {
    PLAYERS, START_LIFE, START, SEAT, UP, DOWN, COMMANDER, POISON, MONARCH, UNDO, GAME_MENU, FINISH, NO_WINNER, NEW_GAME, QUIT, BACK
}

/** Cosa deve far sentire l'orologio. */
enum class Buzz { NONE, SHORT, LONG }

/** Porta le modifiche al telefono. */
interface Link {
    fun send(game: Game)
    fun remove(id: String, rev: Int)
}

private const val MAX_PAST = 40
/** I tocchi ravvicinati sullo stesso valore si annullano insieme. */
private const val SAME_CHANGE_MS = 2500L

/** Partita e schermata in corso: tutto cio' che succede a un tocco, senza dipendere da Android. */
class Table(
    game: Game? = null,
    past: List<Game> = emptyList(),
    private val link: Link? = null,
    private val nameFor: (Int) -> String = { "$it" },
) {
    /** L'ultima conosciuta, anche finita. */
    var game: Game? = game
        private set
    var screen = home()
        private set
    var selected = 0
        private set
    /** Chi infligge i danni da comandante. */
    var source = 1
        private set
    var players = game?.players?.size ?: 4
        private set
    var life = LIVES[0]
        private set

    private val past = ArrayDeque(past)
    val history: List<Game> get() = past
    private var lastChange = ""
    private var lastAt = 0L

    private fun home() = game.let { if (it == null) Screen.SETUP else if (it.endedAt != null) Screen.ENDED else Screen.LIFE }

    /** Il numero al centro. */
    val value: Int
        get() = game!!.players[selected].let {
            when (screen) {
                Screen.COMMANDER -> it.commander[source]
                Screen.POISON -> it.poison
                else -> it.life
            }
        }

    fun change(by: Int, now: Long): Buzz {
        val game = game ?: return Buzz.NONE
        val next = when (screen) {
            Screen.LIFE -> game.changeLife(selected, by)
            Screen.COMMANDER -> game.changeCommander(selected, source, by)
            Screen.POISON -> game.changePoison(selected, by)
            else -> return Buzz.NONE
        }
        if (next == game) return Buzz.NONE
        val before = game.players[selected].defeat
        commit(next, "$screen $selected $source", now)
        val after = next.players[selected].defeat
        return if (after != null && before == null) Buzz.LONG else Buzz.SHORT
    }

    /** `QUIT` lo gestisce chi mostra la finestra. */
    fun tap(action: Action, index: Int, now: Long): Buzz {
        val game = game
        when (action) {
            Action.PLAYERS -> players = index
            Action.START_LIFE -> life = index
            Action.START -> start(now)
            Action.UP -> return change(1, now)
            Action.DOWN -> return change(-1, now)
            Action.UNDO -> return undo()
            Action.GAME_MENU -> screen = Screen.GAME_MENU
            Action.NEW_GAME -> {
                players = game?.players?.size ?: players
                screen = Screen.SETUP
            }
            Action.BACK -> back()
            Action.QUIT -> {}
            else -> if (game != null) return play(game, action, index, now)
        }
        return Buzz.NONE
    }

    private fun play(game: Game, action: Action, index: Int, now: Long): Buzz {
        when (action) {
            Action.SEAT -> if (screen == Screen.WINNER) return finish(game, index, now) else tapSeat(index)
            Action.NO_WINNER -> return finish(game, null, now)
            Action.FINISH -> screen = Screen.WINNER
            Action.COMMANDER -> {
                source = game.players.indices.first { it != selected }
                screen = Screen.COMMANDER
            }
            Action.POISON -> screen = Screen.POISON
            Action.MONARCH -> {
                commit(game.toggleMonarch(selected), "", now)
                screen = Screen.LIFE
                return Buzz.SHORT
            }
            else -> {}
        }
        return Buzz.NONE
    }

    private fun finish(game: Game, winner: Int?, now: Long): Buzz {
        commit(game.finish(winner), "", now)
        screen = Screen.ENDED
        return Buzz.SHORT
    }

    private fun start(now: Long) {
        val old = game
        // Lo stesso tavolo di prima, ma non gli stessi mazzi: qui non si vedono e falserebbero lo storico.
        val seats = List(players) { i -> Seat(old?.players?.getOrNull(i)?.seat?.name ?: nameFor(i)) }
        if (old != null) {
            remember("", now)
            if (old.endedAt == null) link?.remove(old.id, old.rev + 1)
        }
        game = newGame(seats, life).copy(rev = 1).also { link?.send(it) }
        selected = 0
        screen = Screen.LIFE
    }

    private fun undo(): Buzz {
        val now = game ?: return Buzz.NONE
        val before = past.removeLastOrNull() ?: return Buzz.NONE
        val isSame = before.id == now.id
        if (!isSame) link?.remove(now.id, now.rev + 1)
        // Deve superare sia l'ultima modifica sia l'eventuale eliminazione gia' inviata.
        game = before.copy(rev = (if (isSame) now.rev else before.rev + 1) + 1).also { link?.send(it) }
        settle()
        return Buzz.SHORT
    }

    /** Dopo un cambio che non nasce da un tocco su questa schermata. */
    private fun settle() {
        lastChange = ""
        val last = game?.players?.lastIndex ?: 0
        if (selected > last || source > last) {
            selected = 0
            source = 1
        }
        screen = home()
    }

    /** Falso se non c'e' nulla a cui tornare. */
    fun back(): Boolean {
        screen = when (screen) {
            Screen.SETUP -> if (game != null) home() else return false
            Screen.ENDED -> return false
            Screen.LIFE -> Screen.GAME_MENU
            else -> Screen.LIFE
        }
        return true
    }

    /**
     * Una copia arrivata dal telefono, o `null` se li' la partita e' stata eliminata.
     * Restituisce vero se qui e' cambiato qualcosa.
     */
    fun receive(id: String, rev: Int, incoming: Game?): Boolean {
        val current = game
        if (current?.id == id) {
            // A parita' vale il telefono, che fa la scelta opposta: cosi' le due copie tornano uguali.
            if (rev < current.rev || rev == current.rev && incoming == current) return false
            if (incoming == null) past.clear() else push(current)
            val wasPlaying = current.endedAt == null && incoming != null && incoming.endedAt == null
            game = incoming
            // Se si sta ancora giocando si resta dove si e': cambiano solo i numeri.
            if (!wasPlaying) settle() else lastChange = ""
            return true
        }
        if (incoming == null || incoming.endedAt != null) return false
        if (current != null && current.endedAt == null && current.startedAt >= incoming.startedAt) return false
        past.clear()
        game = incoming
        selected = 0
        source = 1
        settle()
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

    private fun commit(next: Game, change: String, now: Long) {
        remember(change, now)
        game = next.copy(rev = next.rev + 1).also { link?.send(it) }
    }

    private fun remember(change: String, now: Long) {
        if (change.isEmpty() || change != lastChange || now - lastAt > SAME_CHANGE_MS) push(game!!)
        lastChange = change
        lastAt = now
    }

    private fun push(game: Game) {
        past.addLast(game)
        if (past.size > MAX_PAST) past.removeFirst()
    }
}
