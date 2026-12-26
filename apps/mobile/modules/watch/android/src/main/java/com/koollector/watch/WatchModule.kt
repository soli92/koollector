package com.koollector.watch

import android.net.Uri
import com.google.android.gms.tasks.Task
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PATH = "/koollector/game/"

/** Scambia le partite con l'app per orologio: l'altra meta' e' `PhoneLink.kt` in `apps/wear`. */
class WatchModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val data by lazy { Wearable.getDataClient(context) }
  private val listener = DataClient.OnDataChangedListener { events ->
    events.release()
    sendEvent("onChange")
  }

  override fun definition() = ModuleDefinition {
    Name("Watch")
    Events("onChange")

    OnStartObserving { data.addListener(listener) }
    OnStopObserving { data.removeListener(listener) }

    AsyncFunction("hasApp") { promise: Promise ->
      Wearable.getCapabilityClient(context)
        .getCapability("koollector_watch", CapabilityClient.FILTER_ALL)
        .settle(promise) { it.nodes.isNotEmpty() }
    }

    AsyncFunction("read") { promise: Promise ->
      Wearable.getNodeClient(context).localNode
        .addOnFailureListener { promise.reject("ERR_WATCH", it.message, it) }
        .addOnSuccessListener { me ->
          data.getDataItems(Uri.parse("wear:$PATH"), DataClient.FILTER_PREFIX).settle(promise) { items ->
            try {
              items.map {
                val map = DataMapItem.fromDataItem(it).dataMap
                mapOf(
                  "id" to it.uri.lastPathSegment,
                  "rev" to map.getInt("rev"),
                  "data" to map.getString("game"),
                  "isMine" to (it.uri.host == me.id),
                )
              }
            } finally {
              items.release()
            }
          }
        }
    }

    AsyncFunction("send") { id: String, rev: Int, game: String?, promise: Promise ->
      val request = PutDataMapRequest.create(PATH + id)
      request.dataMap.putInt("rev", rev)
      if (game != null) request.dataMap.putString("game", game)
      data.putDataItem(request.asPutDataRequest().setUrgent()).settle(promise) { null }
    }

    AsyncFunction("forget") { id: String, promise: Promise ->
      data.deleteDataItems(Uri.parse("wear:$PATH$id")).settle(promise) { null }
    }
  }

  private fun <T> Task<T>.settle(promise: Promise, result: (T) -> Any?) {
    addOnSuccessListener { promise.resolve(result(it)) }
    addOnFailureListener { promise.reject("ERR_WATCH", it.message, it) }
  }
}
