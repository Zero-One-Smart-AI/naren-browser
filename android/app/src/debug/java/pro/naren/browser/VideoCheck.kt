package pro.naren.browser

import android.app.Activity
import android.app.Application
import android.content.*
import android.database.Cursor
import android.net.Uri
import android.os.*
import android.util.Log
import android.util.Rational
import android.view.View
import android.webkit.WebChromeClient

/** Debug builds only: pretends that a video is playing, so the floating window and turning can be checked where no web page can be shown. */
class VideoCheck : ContentProvider() {
    private var act: MainActivity? = null; private var detached = 0; private val ui = Handler(Looper.getMainLooper())
    private fun field(n: String) = MainActivity::class.java.getDeclaredField(n).apply { isAccessible = true }
    private fun call(n: String) = MainActivity::class.java.getDeclaredMethod(n).apply { isAccessible = true }.invoke(act)
    override fun onCreate(): Boolean {
        val app = context!!.applicationContext as? Application ?: return true
        app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityCreated(a: Activity, b: Bundle?) { if (a is MainActivity) act = a }
            override fun onActivityStarted(a: Activity) { if (a is MainActivity) (field("content").get(a) as View).let { c -> if (c.tag == null) { c.tag = 1; c.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener { override fun onViewAttachedToWindow(v: View) {}; override fun onViewDetachedFromWindow(v: View) { detached++ } }) } } }; override fun onActivityResumed(a: Activity) {}; override fun onActivityPaused(a: Activity) {}
            override fun onActivityStopped(a: Activity) { Log.i("VideoCheck", "stopped") }; override fun onActivitySaveInstanceState(a: Activity, b: Bundle) {}; override fun onActivityDestroyed(a: Activity) {}
        })
        val r = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { val a = act ?: return
            when (i.getStringExtra("do")) {
                "play" -> { (field("ui").get(a) as Handler).removeCallbacksAndMessages(null); val end = SystemClock.elapsedRealtime() + 240000; val tall = i.getBooleanExtra("tall", false); ui.post(object : Runnable { override fun run() { field("film").set(a, if (tall) Rational(9, 16) else Rational(16, 9)); field("playing").setBoolean(a, true); call("pipParams"); if (SystemClock.elapsedRealtime() < end) ui.postDelayed(this, 100) } }) }
                "full" -> (field("chrome").get(a) as WebChromeClient).onShowCustomView(View(a), object : WebChromeClient.CustomViewCallback { override fun onCustomViewHidden() { Log.i("VideoCheck", "hidden") } })
                "wide" -> a.requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                "desk" -> { val on = i.getBooleanExtra("on", true); MainActivity::class.java.getDeclaredMethod("desktop", Tab::class.java, Boolean::class.javaPrimitiveType).apply { isAccessible = true }.invoke(a, a.tab, on) }
                "sound" -> { (field("ui").get(a) as Handler).removeCallbacksAndMessages(null); val s0 = SystemClock.elapsedRealtime(); val on = i.getBooleanExtra("on", true); SoundService.hand = { w, n -> Log.i("VideoCheck", "button $w $n") }; ui.post(object : Runnable { override fun run() { SoundService.put(a, Now("UFF - 8K Video | Bang Bang", "youtube.com", on, SystemClock.elapsedRealtime() - s0, 204000, 1f, true)); if (on && SystemClock.elapsedRealtime() - s0 < 400000) ui.postDelayed(this, 1000) } }) }
                "buttons" -> { (field("ui").get(a) as Handler).removeCallbacksAndMessages(null); val o = org.json.JSONObject().put("on", true).put("speed", 1.25); for (n in listOf("fullPlayer")) (field(n).get(a) as? View)?.let { v -> v.visibility = View.VISIBLE; v.javaClass.getDeclaredMethod("show", org.json.JSONObject::class.java).invoke(v, o) }; (field("full").get(a) as? android.view.ViewGroup)?.let { f -> for (k in 0..100) ui.postDelayed({ f.javaClass.getDeclaredMethod("wake").invoke(f) }, k * 1000L) } }
                "seed" -> { val st = (a.application as App).store; for ((u, n) in listOf("https://m.youtube.com/" to "YouTube", "https://m.youtube.com/watch?v=1" to "UFF - 8K Video | Bang Bang", "https://www.kvsangathan.nic.in/" to "Kendriya Vidyalaya Sangathan", "https://mail.google.com/mail/" to "Gmail")) st.visit(u, n); a.tabs.add(Tab(false).apply { url = "https://m.youtube.com/watch?v=2"; title = "Morni (Official Video) - YouTube" }) }
                "built" -> Log.i("VideoCheck", "views " + (field("root").get(a) as android.view.ViewGroup).let { r -> (0 until r.childCount).joinToString { System.identityHashCode(r.getChildAt(it)).toString() } })
                "ring" -> { val r = field("ring").get(a) as View; r.javaClass.getDeclaredMethod("set", Float::class.javaPrimitiveType, String::class.java).invoke(r, .45f, "2 min") }
                "menu" -> { if (i.getBooleanExtra("page", false)) { a.tab.url = "https://example.com/"; a.tab.title = "Example" }; call("menu") }
                "tab" -> { a.tabs.add(Tab(false)); a.show(a.tabs.size - 1) }
                "leave" -> (field("chrome").get(a) as WebChromeClient).onHideCustomView()
            }
            ui.postDelayed({ val root = field("root").get(a) as android.widget.LinearLayout; Log.i("VideoCheck", "pip=${a.isInPictureInPictureMode} shown=${(0 until root.childCount).count { root.getChildAt(it).visibility == View.VISIBLE }} of ${root.childCount} full=${field("full").get(a) != null} stale=${field("stale").get(a)} detached=$detached turn=${a.requestedOrientation} width=${a.resources.configuration.screenWidthDp}") }, 1500)
        } }
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(r, IntentFilter("naren.check"), Context.RECEIVER_EXPORTED) else app.registerReceiver(r, IntentFilter("naren.check")); return true
    }
    override fun query(u: Uri, p: Array<out String>?, s: String?, a: Array<out String>?, o: String?): Cursor? = null
    override fun getType(u: Uri): String? = null; override fun insert(u: Uri, v: ContentValues?): Uri? = null; override fun delete(u: Uri, s: String?, a: Array<out String>?) = 0; override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<out String>?) = 0
}
