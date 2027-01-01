package pro.naren.browser

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class SearchWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        fun go(a: String, n: Int) = PendingIntent.getActivity(c, n, Intent(c, MainActivity::class.java).setAction(a), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        for (i in ids) m.updateAppWidget(i, RemoteViews(c.packageName, R.layout.widget).apply { setOnClickPendingIntent(R.id.box, go("pro.naren.browser.SEARCH", 1)); setOnClickPendingIntent(R.id.mic, go("pro.naren.browser.VOICE", 2)) })
    }
}
