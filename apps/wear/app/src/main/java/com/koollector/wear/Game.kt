package com.koollector.wear

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

const val LETHAL_COMMANDER = 21
const val LETHAL_POISON = 10
val PLAYERS = 2..6
val LIVES = listOf(40, 20)

data class Seat(val name: String, val deckId: String? = null, val deckName: String = "")

/** `commander`: danni da comandante ricevuti, uno per ogni giocatore nell'ordine del tavolo. */
data class Player(
    val seat: Seat,
    val life: Int,
    val commander: List<Int>,
    val poison: Int = 0,
    val energy: Int = 0,
    val experience: Int = 0,
)

enum class Defeat { LIFE, COMMANDER, POISON }

/** Perche' avrebbe perso. E' un avviso: la partita la decide il tavolo. */
val Player.defeat: Defeat?
    get() = when {
        commander.any { it >= LETHAL_COMMANDER } -> Defeat.COMMANDER
        poison >= LETHAL_POISON -> Defeat.POISON
        life <= 0 -> Defeat.LIFE
        else -> null
    }

/**
 * La stessa partita di `apps/mobile/src/game/game.ts`: regole e formato devono restare uguali, perche' le
 * due app se la scambiano. Il primo giocatore e' chi porta l'orologio.
 * `rev` cresce a ogni modifica, da qualunque dispositivo arrivi: tra due copie vale la piu' alta.
 */
data class Game(
    val id: String,
    val mode: String,
    val startedAt: String,
    val players: List<Player>,
    val endedAt: String? = null,
    val winner: Int? = null,
    val monarch: Int? = null,
    val initiative: Int? = null,
    val rev: Int = 0,
) {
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

    fun finish(winner: Int?) = copy(winner = winner, endedAt = now())
}

/** Come `toISOString`: sempre con i millesimi, cosi' le date si ordinano anche come testo. */
private val ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)
private fun now() = ISO.format(Instant.now())

fun newGame(seats: List<Seat>, life: Int) =
    Game(UUID.randomUUID().toString(), "table", now(), seats.map { Player(it, life, seats.map { 0 }) })

private fun JSONObject.intOrNull(key: String) = if (isNull(key)) null else getInt(key)
private fun JSONObject.textOrNull(key: String) = if (isNull(key)) null else getString(key)
private fun <A> JSONArray.map(read: (JSONObject) -> A) = List(length()) { read(getJSONObject(it)) }

fun Game.toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("mode", mode)
    .put("startedAt", startedAt)
    .put("endedAt", endedAt ?: JSONObject.NULL)
    .put("winner", winner ?: JSONObject.NULL)
    .put("monarch", monarch ?: JSONObject.NULL)
    .put("initiative", initiative ?: JSONObject.NULL)
    .put("rev", rev)
    .put("players", JSONArray(players.map {
        JSONObject()
            .put("name", it.seat.name)
            .put("deckId", it.seat.deckId ?: JSONObject.NULL)
            .put("deckName", it.seat.deckName)
            .put("life", it.life)
            .put("commander", JSONArray(it.commander))
            .put("counters", JSONObject().put("poison", it.poison).put("energy", it.energy).put("experience", it.experience))
    }))

/** Lancia `JSONException` se manca qualcosa. */
fun readGame(json: JSONObject) = Game(
    id = json.getString("id"),
    mode = json.getString("mode"),
    startedAt = json.getString("startedAt"),
    endedAt = json.textOrNull("endedAt"),
    winner = json.intOrNull("winner"),
    monarch = json.intOrNull("monarch"),
    initiative = json.intOrNull("initiative"),
    rev = json.optInt("rev"),
    players = json.getJSONArray("players").map { p ->
        val counters = p.getJSONObject("counters")
        val commander = p.getJSONArray("commander")
        Player(
            Seat(p.getString("name"), p.textOrNull("deckId"), p.getString("deckName")),
            p.getInt("life"),
            List(commander.length(), commander::getInt),
            counters.getInt("poison"), counters.getInt("energy"), counters.getInt("experience"),
        )
    },
)
