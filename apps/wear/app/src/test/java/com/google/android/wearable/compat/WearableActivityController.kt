@file:Suppress("UNUSED_PARAMETER", "unused")

package com.google.android.wearable.compat

import android.app.Activity
import android.os.Bundle

/** Finta: quella vera e' nel sistema dell'orologio. Tiene l'ultimo ascoltatore, per farlo chiamare dai test. */
class WearableActivityController(tag: String, activity: Activity, callback: AmbientCallback) {
    init { Companion.callback = callback }

    abstract class AmbientCallback {
        open fun onEnterAmbient(details: Bundle?) {}
        open fun onUpdateAmbient() {}
        open fun onExitAmbient() {}
        open fun onInvalidateAmbientOffload() {}
    }

    fun onCreate() {}
    fun onResume() {}
    fun onPause() {}
    fun onStop() {}
    fun onDestroy() {}
    fun setAmbientEnabled() {}
    fun setAutoResumeEnabled(isEnabled: Boolean) {}
    fun setAmbientOffloadEnabled(isEnabled: Boolean) {}
    fun isAmbient() = false

    companion object {
        var callback: AmbientCallback? = null
    }
}
