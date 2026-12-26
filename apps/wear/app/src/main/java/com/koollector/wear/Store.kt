package com.koollector.wear

import android.content.Context
import org.json.JSONArray
import org.json.JSONException

/** La partita resta sull'orologio, anche se l'app si chiude o l'orologio si spegne. */
class Store(context: Context) {
    private val prefs = context.getSharedPreferences("partita", Context.MODE_PRIVATE)

    fun save(table: Table) {
        val all = JSONArray(table.game?.let { (table.history + it).map(Game::toJson) } ?: emptyList<Any>())
        prefs.edit().putString(KEY, all.toString()).apply()
    }

    /** L'ultima e' quella mostrata; le altre servono ad annullare. */
    fun load(): List<Game> = try {
        JSONArray(prefs.getString(KEY, null) ?: "[]").let { a -> List(a.length()) { readGame(a.getJSONObject(it)) } }
    } catch (_: JSONException) {
        emptyList()
    }

    private companion object { const val KEY = "partite" }
}
