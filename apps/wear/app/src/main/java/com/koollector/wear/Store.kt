package com.koollector.wear

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** La partita resta sull'orologio, anche se l'app si chiude o l'orologio si spegne. */
class Store(context: Context) {
    private val prefs = context.getSharedPreferences("partita", Context.MODE_PRIVATE)

    fun save(table: Table) {
        val game = table.saved ?: return
        val all = JSONArray((table.history + game).map(::write))
        prefs.edit().putString(KEY, all.toString()).apply()
    }

    fun load(): Table {
        val games = try {
            JSONArray(prefs.getString(KEY, null) ?: "[]").let { a -> List(a.length()) { read(a.getJSONObject(it)) } }
        } catch (_: org.json.JSONException) {
            emptyList()
        }
        return Table(games.lastOrNull(), games.dropLast(1))
    }

    private fun write(game: Game) = JSONObject()
        .put("startLife", game.startLife)
        .put("monarch", game.monarch ?: -1)
        .put("players", JSONArray(game.players.map {
            JSONObject().put("life", it.life).put("poison", it.poison).put("commander", JSONArray(it.commander))
        }))

    private fun read(json: JSONObject): Game {
        val players = json.getJSONArray("players")
        return Game(
            startLife = json.getInt("startLife"),
            monarch = json.getInt("monarch").takeIf { it >= 0 },
            players = List(players.length()) { i ->
                val p = players.getJSONObject(i)
                val commander = p.getJSONArray("commander")
                Player(p.getInt("life"), List(commander.length(), commander::getInt), p.getInt("poison"))
            },
        )
    }

    private companion object { const val KEY = "partite" }
}
