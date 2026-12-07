package %PACKAGE_NAME%

import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Game guard: a foreground service that watches which app is in front and, when
 * it is a game the child is not allowed to play right now, brings MainQuest back
 * to the front with the reason. Rules come from the guardian via the JS policy
 * written into SharedPreferences (see GameGuardModule.setPolicy).
 */
class GameGuardService : Service() {

  companion object {
    const val CHANNEL_ID = "mainquest_game_guard"
    const val NOTIFICATION_ID = 4202
    const val PREFS = "mainquest_guard"
    const val KEY_POLICY = "policy"
    const val KEY_LAST_REASON = "last_reason"
    const val KEY_LAST_REASON_AT = "last_reason_at"
    const val EXTRA_LOCK_REASON = "mq_lock_reason"
    const val ALERT_CHANNEL_ID = "mainquest_game_alerts"
    private const val KEY_ALERT_LOW_DATE = "alert_low_date"
    private const val KEY_ALERT_UP_DATE = "alert_up_date"
    private const val LOW_MINS = 5
    const val KEY_CLOUD_URL = "cloud_url"
    const val KEY_CLOUD_KEY = "cloud_key"
    const val KEY_CLOUD_PROFILE = "cloud_profile"
    private const val UPLOAD_EVERY_MS = 60_000L
    private const val UPLOAD_FORCE_MS = 2 * 60_000L
    private const val POLICY_PULL_MS = 30_000L
    private const val POLL_MS = 2000L
    private const val RELAUNCH_COOLDOWN_MS = 3000L
    private const val USAGE_CACHE_MS = 10_000L
  }

  private val handler = Handler(Looper.getMainLooper())
  private var currentFg: String? = null
  private var lastQueryAt = 0L
  private var lastLaunchAt = 0L
  private var overlayView: View? = null
  private var overlayReason: String? = null
  @Volatile private var cachedUsage: Map<String, Long> = emptyMap()
  @Volatile private var cachedUsageAt = 0L
  private val gameCache = ConcurrentHashMap<String, Boolean>()
  @Volatile private var syncing = false
  private var lastUploadAt = 0L
  private var lastUploadedTotal = -1
  private var lastUploadedAt = 0L
  private var lastPolicyPullAt = 0L

  private val tick = object : Runnable {
    override fun run() {
      try {
        poll()
      } catch (e: Exception) {
        // never let one bad poll kill the guard
      }
      handler.postDelayed(this, POLL_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    createChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    handler.removeCallbacks(tick)
    handler.post(tick)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    removeLockOverlay()
    super.onDestroy()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_ID) == null) {
      val channel = NotificationChannel(CHANNEL_ID, "Game guard", NotificationManager.IMPORTANCE_LOW)
      channel.description = "Keeps MainQuest watching game time"
      nm.createNotificationChannel(channel)
    }
    if (nm.getNotificationChannel(ALERT_CHANNEL_ID) == null) {
      val alerts = NotificationChannel(ALERT_CHANNEL_ID, "Game time alerts", NotificationManager.IMPORTANCE_HIGH)
      alerts.description = "Warns when game time is almost used up or over the limit"
      nm.createNotificationChannel(alerts)
    }
  }

  private fun buildNotification(): Notification {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val pending = if (launch != null) {
      android.app.PendingIntent.getActivity(
        this, 0, launch,
        android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE
      )
    } else null
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("MainQuest game time guard")
      .setContentText("MainQuest is tracking game time.")
      .setOngoing(true)
      .setContentIntent(pending)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }

  // ------------------------------------------------------------------ polling

  private fun poll() {
    maybeBackgroundSync()
    val policy = readPolicy()
    if (policy == null) {
      removeLockOverlay()
      return
    }

    updateForegroundPackage()
    val pkg = currentFg
    if (pkg == null || !isGamePackage(pkg)) {
      removeLockOverlay()
      return
    }

    maybeAlert(policy)
    if (!policy.optBoolean("lockEnabled", true)) {
      removeLockOverlay()
      return
    }

    val reason = blockReason(policy)
    if (reason == null) {
      removeLockOverlay()
      return
    }

    showLockOverlay(reason, pkg, policy)

    val now = System.currentTimeMillis()
    if (now - lastLaunchAt < RELAUNCH_COOLDOWN_MS) return
    lastLaunchAt = now
    getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_LAST_REASON, reason)
      .putLong(KEY_LAST_REASON_AT, now)
      .apply()
    launchMainQuest(reason)
  }

  private fun launchMainQuest(reason: String) {
    val intent = packageManager.getLaunchIntentForPackage(packageName) ?: return
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    intent.putExtra(EXTRA_LOCK_REASON, reason)
    try {
      if (Build.VERSION.SDK_INT >= 34) {
        val opts = ActivityOptions.makeBasic()
        try {
          val m = ActivityOptions::class.java.getMethod(
            "setPendingIntentBackgroundActivityStartMode",
            Int::class.javaPrimitiveType
          )
          m.invoke(opts, 1)
        } catch (_: Exception) {}
        startActivity(intent, opts.toBundle())
      } else {
        startActivity(intent)
      }
    } catch (_: Exception) {
      // Overlay remains active even if OEM blocks background startActivity.
    }
  }

  private fun showLockOverlay(reason: String, gamePkg: String, policy: JSONObject) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) return
    if (overlayView != null && overlayReason == reason) return
    removeLockOverlay()
    val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return
    val gameName = appLabel(gamePkg)
    val (title, body) = when (reason) {
      "OUTSIDE_HOURS" -> {
        val s = policy.optInt("startMin", 960)
        val e = policy.optInt("endMin", 1260)
        "NOT PLAY TIME" to "$gameName is locked outside play hours (${String.format(Locale.US, "%02d:%02d", s / 60, s % 60)}–${String.format(Locale.US, "%02d:%02d", e / 60, e % 60)})."
      }
      "NO_CHECKIN" -> "CHECK IN FIRST" to "Complete your daily check-in in MainQuest before playing $gameName."
      else -> "GAME TIME IS UP" to "You have used all of today's game time. Finish more quests in MainQuest to unlock $gameName!"
    }

    val container = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#EE0B1020"))
      setPadding(72, 72, 72, 72)
    }
    val badge = TextView(this).apply {
      text = "MAINQUEST GUARD"
      setTextColor(Color.parseColor("#38BDF8"))
      textSize = 13f
      typeface = Typeface.MONOSPACE
      gravity = Gravity.CENTER
    }
    val titleView = TextView(this).apply {
      text = title
      setTextColor(Color.WHITE)
      textSize = 26f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, 20, 0, 16)
    }
    val bodyView = TextView(this).apply {
      text = body
      setTextColor(Color.parseColor("#CBD5E1"))
      textSize = 16f
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 40)
    }
    val btn = Button(this).apply {
      text = "OPEN MAINQUEST"
      setBackgroundColor(Color.parseColor("#38BDF8"))
      setTextColor(Color.parseColor("#0B1020"))
      typeface = Typeface.DEFAULT_BOLD
      setPadding(48, 24, 48, 24)
      setOnClickListener {
        removeLockOverlay()
        launchMainQuest(reason)
      }
    }
    container.addView(badge)
    container.addView(titleView)
    container.addView(bodyView)
    container.addView(btn)

    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }
    val lp = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      type,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
      PixelFormat.TRANSLUCENT
    )
    try {
      wm.addView(container, lp)
      overlayView = container
      overlayReason = reason
    } catch (_: Exception) {
      overlayView = null
      overlayReason = null
    }
  }

  private fun removeLockOverlay() {
    val view = overlayView ?: return
    overlayView = null
    overlayReason = null
    try {
      val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager
      wm?.removeView(view)
    } catch (_: Exception) {}
  }

  private fun readPolicy(): JSONObject? {
    val raw = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_POLICY, null) ?: return null
    return try { JSONObject(raw) } catch (e: Exception) { null }
  }

  private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  /** Why games are blocked right now, or null when they may open. */
  private fun blockReason(p: JSONObject): String? {
    val now = System.currentTimeMillis()

    if (p.optBoolean("windowEnabled", false)) {
      val start = p.optInt("startMin", 960)
      val end = p.optInt("endMin", 1260)
      val cal = Calendar.getInstance()
      val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
      val inside = when {
        start == end -> true
        start < end -> nowMin >= start && nowMin < end
        else -> nowMin >= start || nowMin < end
      }
      if (!inside) return "OUTSIDE_HOURS"
    }

    if (p.optBoolean("requireCheckIn", false) && p.optString("checkedInDate", "") != today()) {
      return "NO_CHECKIN"
    }

    // An in-app "Use game time" session explicitly grants play until it ends.
    if (now < p.optLong("sessionUntilMs", 0L)) return null

    val available = p.optInt("availableMins", -1)
    if (available >= 0 && p.optString("availableDate", "") == today()) {
      val used = todayGameMinutes()
      val remaining = available - (used - p.optInt("usedAtWriteMins", 0))
      if (remaining <= 0) return "TIME_UP"
    }
    return null
  }

  // ------------------------------------------------------------------ alerts

  /** Phone notification: "5 min left" and "time is up", once each per day, while a game is open. */
  private fun maybeAlert(p: JSONObject) {
    val now = System.currentTimeMillis()
    if (now < p.optLong("sessionUntilMs", 0L)) return
    val available = p.optInt("availableMins", -1)
    if (available < 0 || p.optString("availableDate", "") != today()) return
    val remaining = available - (todayGameMinutes() - p.optInt("usedAtWriteMins", 0))
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val day = today()
    if (remaining <= 0) {
      if (prefs.getString(KEY_ALERT_UP_DATE, "") != day) {
        prefs.edit().putString(KEY_ALERT_UP_DATE, day).apply()
        notifyAlert(4204, "Game time is up", "You have used all of today's game time. Finish more quests to earn more!")
      }
    } else if (remaining <= LOW_MINS) {
      if (prefs.getString(KEY_ALERT_LOW_DATE, "") != day) {
        prefs.edit().putString(KEY_ALERT_LOW_DATE, day).apply()
        notifyAlert(4203, "About " + remaining + " min of game time left", "Wrap up your game soon.")
      }
    }
  }

  private fun notifyAlert(id: Int, title: String, text: String) {
    try {
      val launch = packageManager.getLaunchIntentForPackage(packageName)
      val pending = if (launch != null) {
        android.app.PendingIntent.getActivity(
          this, id, launch,
          android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE
        )
      } else null
      val n = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(text)
        .setAutoCancel(true)
        .setContentIntent(pending)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.notify(id, n)
    } catch (e: Exception) {
      // notifications may be blocked — the lock still works
    }
  }

  // ------------------------------------------------------------------ foreground app

  private fun updateForegroundPackage() {
    val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
    val now = System.currentTimeMillis()
    val from = if (lastQueryAt == 0L) now - 5 * 60_000L else lastQueryAt - 1_000L
    val events = usm.queryEvents(from, now)
    if (events != null) {
      val event = UsageEvents.Event()
      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        val pkg = event.packageName ?: continue
        if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
          if (pkg != "com.android.systemui" && pkg != "android") {
            currentFg = pkg
          }
        }
      }
    }
    if (currentFg == null) {
      val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 60_000L, now)
      val recent = stats
        ?.filter {
          it.packageName != null &&
            it.packageName != "com.android.systemui" &&
            it.packageName != "android" &&
            it.lastTimeUsed >= now - 15_000L
        }
        ?.maxByOrNull { it.lastTimeUsed }
      if (recent != null) {
        currentFg = recent.packageName
      }
    }
    lastQueryAt = now
  }

  // ------------------------------------------------------------------ game detection + usage

  private fun isGamePackage(pkg: String): Boolean {
    gameCache[pkg]?.let { return it }
    val result = computeIsGame(pkg)
    gameCache[pkg] = result
    return result
  }

  private fun computeIsGame(pkg: String): Boolean {
    if (pkg == packageName) return false
    if (pkg == "android" || UsageStatsModule.EXCLUDED_PREFIXES.any { pkg.startsWith(it) }) return false
    if (pkg in UsageStatsModule.KNOWN_GAME_PACKAGES) return true
    return try {
      val info: ApplicationInfo = packageManager.getApplicationInfo(pkg, 0)
      val isCategoryGame =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && info.category == ApplicationInfo.CATEGORY_GAME
      @Suppress("DEPRECATION")
      val isLegacyFlagGame = (info.flags and ApplicationInfo.FLAG_IS_GAME) != 0
      isCategoryGame || isLegacyFlagGame
    } catch (e: Exception) {
      false
    }
  }

  private fun toMinutes(ms: Long): Int =
    if (ms >= 30_000L) maxOf(1, ((ms + 30_000L) / 60_000L).toInt()) else 0

  /** Today's total game minutes. */
  private fun todayGameMinutes(): Int = toMinutes(usageMillis().values.sum())

  /** Foreground millis per game app today (00:00 local -> now), cached for a few seconds. */
  private fun usageMillis(): Map<String, Long> {
    val now = System.currentTimeMillis()
    if (now - cachedUsageAt < USAGE_CACHE_MS) return cachedUsage
    val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return cachedUsage
    val cal = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }
    val events = usm.queryEvents(cal.timeInMillis, now) ?: return cachedUsage
    val since = HashMap<String, Long>()
    val totals = HashMap<String, Long>()
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val pkg = event.packageName ?: continue
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> since[pkg] = event.timeStamp
        UsageEvents.Event.ACTIVITY_PAUSED,
        UsageEvents.Event.ACTIVITY_STOPPED -> {
          val s = since.remove(pkg)
          if (s != null && event.timeStamp > s && isGamePackage(pkg)) {
            totals[pkg] = (totals[pkg] ?: 0L) + (event.timeStamp - s)
          }
        }
      }
    }
    for ((pkg, s) in since) {
      if (now > s && isGamePackage(pkg)) totals[pkg] = (totals[pkg] ?: 0L) + (now - s)
    }
    cachedUsage = totals
    cachedUsageAt = now
    return totals
  }

  private fun appLabel(pkg: String): String {
    UsageStatsModule.KNOWN_GAME_LABELS[pkg]?.let { return it }
    return try {
      packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
      pkg
    }
  }

  // ------------------------------------------------------------------ background cloud sync

  /**
   * Without MainQuest open: publish today's game usage for the guardian and pull
   * the guardian's latest rules. Runs on its own thread, at most one at a time.
   */
  private fun maybeBackgroundSync() {
    if (syncing) return
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val url = prefs.getString(KEY_CLOUD_URL, null)
    val key = prefs.getString(KEY_CLOUD_KEY, null)
    val profile = prefs.getString(KEY_CLOUD_PROFILE, null)
    if (url.isNullOrBlank() || key.isNullOrBlank() || profile.isNullOrBlank()) return
    val now = System.currentTimeMillis()
    val dueUpload = now - lastUploadAt >= UPLOAD_EVERY_MS
    val duePolicy = now - lastPolicyPullAt >= POLICY_PULL_MS
    if (!dueUpload && !duePolicy) return
    syncing = true
    if (dueUpload) lastUploadAt = now
    if (duePolicy) lastPolicyPullAt = now
    Thread {
      try {
        if (dueUpload) uploadUsage(url, key, profile)
        if (duePolicy) pullPolicy(url, key, profile)
      } catch (e: Exception) {
        // offline etc. — try again next round
      } finally {
        syncing = false
      }
    }.start()
  }

  private fun uploadUsage(baseUrl: String, key: String, profile: String) {
    val usage = usageMillis()
    val total = toMinutes(usage.values.sum())
    val forced = System.currentTimeMillis() - lastUploadedAt > UPLOAD_FORCE_MS
    if (total == lastUploadedTotal && !forced && lastUploadedTotal >= 0) return
    val logs = JSONArray()
    for ((pkg, ms) in usage.entries.sortedByDescending { it.value }) {
      val mins = toMinutes(ms)
      if (mins <= 0) continue
      logs.put(JSONObject().apply {
        put("app_package", pkg)
        put("app_name", appLabel(pkg))
        put("minutes_used", mins)
        put("is_overtime", false)
      })
    }
    val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
      timeZone = java.util.TimeZone.getTimeZone("UTC")
    }.format(Date())
    val row = JSONObject().apply {
      put("profile_id", profile)
      put("usage_date", today())
      put("total_minutes", total)
      put("logs", logs)
      put("updated_at", iso)
    }
    val res = http(
      "POST",
      baseUrl.trimEnd('/') + "/rest/v1/game_usage_daily?on_conflict=profile_id,usage_date",
      key,
      JSONArray().put(row).toString(),
      mapOf("Prefer" to "resolution=merge-duplicates,return=minimal"),
    )
    if (res != null) {
      lastUploadedTotal = total
      lastUploadedAt = System.currentTimeMillis()
    }
  }

  private fun pullPolicy(baseUrl: String, key: String, profile: String) {
    val res = http(
      "GET",
      baseUrl.trimEnd('/') + "/rest/v1/play_policy?profile_id=eq." + profile +
        "&select=lock_enabled,window_enabled,start_min,end_min,require_checkin",
      key,
      null,
      emptyMap(),
    ) ?: return
    val arr = JSONArray(res)
    if (arr.length() == 0) return
    val row = arr.getJSONObject(0)
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val current = try { JSONObject(prefs.getString(KEY_POLICY, "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
    current.put("lockEnabled", row.optBoolean("lock_enabled", true))
    current.put("windowEnabled", row.optBoolean("window_enabled", false))
    current.put("startMin", row.optInt("start_min", 960))
    current.put("endMin", row.optInt("end_min", 1260))
    current.put("requireCheckIn", row.optBoolean("require_checkin", false))
    prefs.edit().putString(KEY_POLICY, current.toString()).apply()
  }

  private fun http(method: String, url: String, key: String, body: String?, extra: Map<String, String>): String? {
    val conn = URL(url).openConnection() as HttpURLConnection
    return try {
      conn.requestMethod = method
      conn.connectTimeout = 8000
      conn.readTimeout = 8000
      conn.setRequestProperty("apikey", key)
      conn.setRequestProperty("Authorization", "Bearer " + key)
      conn.setRequestProperty("Content-Type", "application/json")
      for ((k, v) in extra) conn.setRequestProperty(k, v)
      if (body != null) {
        conn.doOutput = true
        conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
      }
      val code = conn.responseCode
      val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() }
      if (code in 200..299) (text ?: "") else null
    } catch (e: Exception) {
      null
    } finally {
      conn.disconnect()
    }
  }
}
