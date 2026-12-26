package com.koollector.wear

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataItem
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import org.json.JSONException
import org.json.JSONObject

private const val PATH = "/koollector/game/"
private const val SEND_AFTER_MS = 250L

/** Una partita come l'ha scritta uno dei due dispositivi; `data` e' `null` se e' stata eliminata. */
data class Copy(val id: String, val rev: Int, val data: String?, val isMine: Boolean)

/** Per ogni partita la copia che vale. A parita' decidono, uguale sui due dispositivi, eliminazione e poi telefono.
 * Prima le eliminazioni: lasciano il posto alla partita che torna. */
fun latest(copies: List<Copy>): List<Copy> = copies.groupBy { it.id }.values.map { same ->
    same.maxWith(compareBy({ it.rev }, { it.data == null }, { !it.isMine }))
}.sortedBy { it.data != null }

/**
 * Scambia le partite con Koollector sul telefono, un dato per partita. Il sistema li conserva e li consegna
 * quando i due dispositivi si ritrovano: qui non serve sapere se il telefono c'e'.
 * Chi riceve una partita finita o eliminata toglie il dato. Il telefono fa lo stesso in `modules/watch`.
 */
class PhoneLink(context: Context, private val onReceive: (id: String, rev: Int, game: Game?) -> Unit) : Link {
    private val data = Wearable.getDataClient(context)
    private val nodes = Wearable.getNodeClient(context)
    private val handler = Handler(Looper.getMainLooper())
    private var waiting: Game? = null
    private val flush = Runnable(::sendNow)
    private val listener = DataClient.OnDataChangedListener { events ->
        events.release()
        read()
    }

    fun start() {
        data.addListener(listener)
        read()
    }

    fun stop() {
        sendNow()
        data.removeListener(listener)
    }

    /** I tocchi ravvicinati partono insieme. */
    override fun send(game: Game) {
        if (waiting?.id != game.id) sendNow()
        waiting = game
        handler.removeCallbacks(flush)
        handler.postDelayed(flush, SEND_AFTER_MS)
    }

    private fun sendNow() {
        handler.removeCallbacks(flush)
        waiting?.let { put(it.id, it.rev, it.toJson().toString()) }
        waiting = null
    }

    override fun remove(id: String, rev: Int) {
        if (waiting?.id == id) waiting = null
        put(id, rev, null)
    }

    private fun put(id: String, rev: Int, game: String?) {
        val request = PutDataMapRequest.create(PATH + id)
        request.dataMap.putInt("rev", rev)
        if (game != null) request.dataMap.putString("game", game)
        data.putDataItem(request.asPutDataRequest().setUrgent()).addOnFailureListener(::warn)
    }

    private fun read() {
        nodes.localNode.addOnFailureListener(::warn).addOnSuccessListener { me ->
            data.getDataItems(Uri.parse("wear:$PATH"), DataClient.FILTER_PREFIX).addOnFailureListener(::warn).addOnSuccessListener { items ->
                val copies = items.map { copy(it, me.id) }
                items.release()
                latest(copies).filter { !it.isMine }.forEach(::receive)
            }
        }
    }

    private fun copy(item: DataItem, me: String) = DataMapItem.fromDataItem(item).dataMap.let {
        Copy(item.uri.lastPathSegment ?: "", it.getInt("rev"), it.getString("game"), item.uri.host == me)
    }

    private fun receive(copy: Copy) {
        val game = try {
            copy.data?.let { readGame(JSONObject(it)) }
        } catch (e: JSONException) {
            // Una versione piu' nuova del telefono: meglio non mostrarla che mostrarla a meta'.
            return warn(e)
        }
        onReceive(copy.id, copy.rev, game)
        if (game?.endedAt != null || game == null) data.deleteDataItems(Uri.parse("wear:$PATH${copy.id}")).addOnFailureListener(::warn)
    }

    private fun warn(e: Exception) { Log.w("Koollector", e) }
}
