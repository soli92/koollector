package com.koollector.wear

const val LETHAL_COMMANDER = 21
const val LETHAL_POISON = 10
val PLAYERS = 2..6
val LIVES = listOf(40, 20)

/** `commander`: danni da comandante ricevuti, uno per ogni giocatore nell'ordine del tavolo. */
data class Player(val life: Int, val commander: List<Int>, val poison: Int = 0)

enum class Defeat { LIFE, COMMANDER, POISON }

/** Perche' avrebbe perso. E' un avviso: la partita la decide il tavolo. */
val Player.defeat: Defeat?
    get() = when {
        commander.any { it >= LETHAL_COMMANDER } -> Defeat.COMMANDER
        poison >= LETHAL_POISON -> Defeat.POISON
        life <= 0 -> Defeat.LIFE
        else -> null
    }

/** Le stesse regole di `apps/mobile/src/game/game.ts`. Il primo giocatore e' chi porta l'orologio. */
data class Game(val startLife: Int, val players: List<Player>, val monarch: Int? = null) {
    private fun update(index: Int, change: (Player) -> Player) =
        copy(players = players.mapIndexed { i, p -> if (i == index) change(p) else p })

    fun changeLife(player: Int, by: Int) = update(player) { it.copy(life = it.life + by) }

    /** I danni da comandante sono anche punti vita persi: qui si aggiornano insieme. */
    fun changeCommander(player: Int, from: Int, by: Int) = update(player) { p ->
        val after = maxOf(0, p.commander[from] + by)
        p.copy(
            life = p.life - (after - p.commander[from]),
            commander = p.commander.mapIndexed { i, n -> if (i == from) after else n },
        )
    }

    fun changePoison(player: Int, by: Int) = update(player) { it.copy(poison = maxOf(0, it.poison + by)) }

    fun toggleMonarch(player: Int) = copy(monarch = if (monarch == player) null else player)
}

fun newGame(players: Int, life: Int) = Game(life, List(players) { Player(life, List(players) { 0 }) })
