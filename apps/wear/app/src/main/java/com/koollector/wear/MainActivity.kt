package com.koollector.wear

import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.wear.ambient.AmbientLifecycleObserver

class MainActivity : ComponentActivity() {
    private lateinit var view: ScoreView
    private lateinit var phone: PhoneLink

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val store = Store(this)
        lateinit var table: Table
        phone = PhoneLink(this) { id, rev, game ->
            if (table.receive(id, rev, game)) {
                store.save(table)
                view.refresh()
            }
        }
        val games = store.load()
        table = Table(games.lastOrNull(), games.dropLast(1), phone) { i ->
            if (i == 0) getString(R.string.me) else getString(R.string.player, i + 1)
        }
        view = ScoreView(this, table, onChange = { store.save(table); vibrate(it) }, onQuit = ::finish)
        setContentView(view)
        onBackPressedDispatcher.addCallback(this) { if (!view.back()) finish() }

        lifecycle.addObserver(AmbientLifecycleObserver(this, object : AmbientLifecycleObserver.AmbientLifecycleCallback {
            override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) { view.ambientShift = 0 }
            override fun onUpdateAmbient() { view.ambientShift = (view.ambientShift ?: 0) + 1 }
            override fun onExitAmbient() { view.ambientShift = null }
        }))
    }

    override fun onStart() {
        super.onStart()
        phone.start()
    }

    override fun onStop() {
        phone.stop()
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        // La ghiera parla solo con chi ha il fuoco.
        view.requestFocus()
    }

    private fun vibrate(buzz: Buzz) {
        val effect = when (buzz) {
            Buzz.NONE -> return
            Buzz.SHORT -> VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK)
            Buzz.LONG -> VibrationEffect.createWaveform(longArrayOf(0, 350, 120, 350), -1)
        }
        getSystemService(Vibrator::class.java)?.vibrate(effect)
    }
}
