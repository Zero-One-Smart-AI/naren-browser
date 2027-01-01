package pro.naren.browser

import android.annotation.SuppressLint
import android.app.*
import android.content.*
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.graphics.drawable.Icon
import android.os.*
import android.view.View
import android.webkit.WebView
import kotlin.math.abs

/** What is playing, as the page in front reported it. Times are in milliseconds; `long` is 0 for live sound. */
data class Now(val title: String, val site: String, val playing: Boolean, val at: Long, val long: Long, val speed: Float, val songs: Boolean)

/** A web page. While it plays sound it is not told that the window went away, because pages and the engine both stop a video then. */
class Page(c: Context) : WebView(c) {
    /** When a finger last touched the page. Its player buttons are obeyed only shortly after. */
    var touched = 0L; private set
    override fun dispatchTouchEvent(e: android.view.MotionEvent): Boolean { touched = SystemClock.elapsedRealtime(); return super.dispatchTouchEvent(e) }
    var held = false; private set
    private var real = View.VISIBLE
    override fun onWindowVisibilityChanged(v: Int) { real = v; super.onWindowVisibilityChanged(if (held) View.VISIBLE else v) }
    fun hold(on: Boolean) { if (held == on) return; held = on; if (real != View.VISIBLE) super.onWindowVisibilityChanged(if (on) View.VISIBLE else real) }
}

/**
 * Keeps the sound of a page going while the app is behind or the screen is off, with the buttons Android shows for music
 * (notification, lock screen, headset). It plays nothing itself: every button is passed to the page. Runs only while something plays.
 */
class SoundService : Service() {
    companion object {
        /** Set by the window: gets "play", "pause", "next", "prev", "rew", "fwd", "stop" or "seek" with a place. */
        var hand: ((String, Long) -> Unit)? = null
        private var me: SoundService? = null; private var now: Now? = null; private var asked = 0L
        val on get() = now != null
        fun put(c: Context, n: Now) {
            now = n; me?.let { return it.draw() }; val t = SystemClock.elapsedRealtime(); if (t - asked < 5000) return; asked = t
            try { c.startForegroundService(Intent(c, SoundService::class.java)) } catch (e: Exception) { now = null } // Android refuses this when the app is already behind
        }
        fun end() { now = null; asked = 0; me?.finish() }
    }
    private lateinit var session: MediaSession; private var key = ""; private var place = 0L; private var since = 0L; private var awake: PowerManager.WakeLock? = null
    private fun say(a: String, n: Long = 0) { hand?.invoke(a, n) ?: finish() }
    /** Headphones pulled out: stop, so that a whole classroom does not hear it. */
    private val unplugged = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { say("pause") } }
    override fun onBind(i: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate(); me = this
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("sound", getString(R.string.snd_ch), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
        session = MediaSession(this, "NareN").apply { setCallback(object : MediaSession.Callback() {
            override fun onPlay() = say("play"); override fun onPause() = say("pause"); override fun onStop() = say("stop"); override fun onSkipToNext() = say("next"); override fun onSkipToPrevious() = say("prev")
            override fun onFastForward() = say("fwd"); override fun onRewind() = say("rew"); override fun onSeekTo(p: Long) = say("seek", p); override fun onCustomAction(a: String, x: Bundle?) = say(a)
        }); isActive = true }
        awake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "naren:sound").apply { setReferenceCounted(false) }
        registerReceiver(unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
    }
    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        // Android demands a notification after every start, even if the sound has ended in between.
        draw(true); if (now == null) finish() else i?.action?.let { say(it) }; return START_NOT_STICKY
    }
    @SuppressLint("WakelockTimeout") private fun draw(must: Boolean = false) {
        val n = now ?: Now(getString(R.string.app_name), "", false, 0, 0, 1f, false); if (n.playing) awake?.acquire(10 * 60000L) else if (awake?.isHeld == true) awake?.release()
        val t = SystemClock.elapsedRealtime(); val k = "${n.title}|${n.site}|${n.playing}|${n.long / 1000}|${n.speed}|${n.songs}"; val guess = place + if (n.playing) ((t - since) * n.speed).toLong() else 0L
        if (k == key && abs(guess - n.at) < 2500 && !must) return; val fresh = k != key; key = k; place = n.at; since = t
        val side = if (n.songs) PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS else PlaybackState.ACTION_REWIND or PlaybackState.ACTION_FAST_FORWARD
        session.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP or side or (if (n.long > 0) PlaybackState.ACTION_SEEK_TO else 0L))
            .setState(if (n.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, n.at, if (n.playing) n.speed else 0f).apply { addCustomAction("rew", getString(R.string.rew), R.drawable.i_rew); addCustomAction("fwd", getString(R.string.fwd), R.drawable.i_fwd) }.build())
        if (!fresh && !must) return
        session.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, n.title).putString(MediaMetadata.METADATA_KEY_ARTIST, n.site).putLong(MediaMetadata.METADATA_KEY_DURATION, if (n.long > 0) n.long else -1).build())
        fun act(ic: Int, r: Int, a: String) = Notification.Action.Builder(Icon.createWithResource(this, ic), getString(r), PendingIntent.getService(this, a.hashCode(), Intent(this, SoundService::class.java).setAction(a), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()
        val b = Notification.Builder(this, "sound").setSmallIcon(R.drawable.i_speaker).setContentTitle(n.title).setContentText(n.site).setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false).setOnlyAlertOnce(true).setOngoing(n.playing).setColor(0xFF2F5BFF.toInt())
            .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)).setDeleteIntent(PendingIntent.getService(this, 1, Intent(this, SoundService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE))
            .addAction(if (n.songs) act(R.drawable.i_prev, R.string.prev_v, "prev") else act(R.drawable.i_rew, R.string.rew, "rew")).addAction(if (n.playing) act(R.drawable.i_pause, R.string.pause, "pause") else act(R.drawable.i_play, R.string.play, "play")).addAction(if (n.songs) act(R.drawable.i_next, R.string.next_v, "next") else act(R.drawable.i_fwd, R.string.fwd, "fwd"))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        try { if (Build.VERSION.SDK_INT >= 29) startForeground(7, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(7, b.build()) } catch (e: Exception) { finish() }
    }
    private fun finish() { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() }
    /** The app was swiped away from the recent apps: silence. */
    override fun onTaskRemoved(i: Intent?) { say("stop"); finish() }
    override fun onDestroy() { try { unregisterReceiver(unplugged) } catch (e: Exception) { }; if (awake?.isHeld == true) awake?.release(); session.release(); if (me === this) { me = null; now = null; asked = 0 }; super.onDestroy() }
}
