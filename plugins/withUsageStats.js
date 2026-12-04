/**
 * withUsageStats — Expo config plugin that wires real Android game-time
 * tracking into the CNG (Continuous Native Generation) build:
 *
 *  1. Adds the Android permissions the tracker needs:
 *     - PACKAGE_USAGE_STATS (usage-data access, granted via Settings)
 *     - SYSTEM_ALERT_WINDOW (overtime lock overlay)
 *     - ACCESS_NOTIFICATION_POLICY (Do-Not-Disturb during focus)
 *  2. Writes UsageStatsModule.kt + UsageStatsPackage.kt into the generated
 *     android/ package directory (withDangerousMod).
 *  3. Registers UsageStatsPackage() in MainApplication.kt (withMainApplication).
 *
 * No android/ directory is ever created or edited by hand — everything is
 * applied to the prebuild output during EAS Build / expo prebuild.
 */

const { AndroidConfig, withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- permissions

function addUsageStatsPermissions(androidManifest) {
  const manifest = androidManifest;
  if (!manifest.manifest) return manifest;
  if (!manifest.manifest.$['xmlns:tools']) {
    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  }
  const permissions = manifest.manifest['uses-permission'] ?? [];
  const wanted = [
    {
      $: { 'android:name': 'android.permission.PACKAGE_USAGE_STATS', 'tools:ignore': 'ProtectedPermissions' },
    },
    { $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' } },
    { $: { 'android:name': 'android.permission.ACCESS_NOTIFICATION_POLICY' } },
    { $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' } },
  ];
  for (const perm of wanted) {
    const name = perm.$['android:name'];
    const existing = permissions.find((p) => p.$ && p.$['android:name'] === name);
    if (existing) {
      // Upgrade the existing entry (e.g. the bare app.json permission) with
      // any extra attributes this plugin needs.
      existing.$ = { ...existing.$, ...perm.$ };
    } else {
      permissions.push(perm);
    }
  }
  manifest.manifest['uses-permission'] = permissions;
  return manifest;
}

// ---------------------------------------------------------------- Kotlin sources

const USAGE_STATS_MODULE_KT = `package %PACKAGE_NAME%

import android.app.AppOpsManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap

/**
 * Real game-time tracking via UsageStatsManager. Exposed to JS as
 * NativeModules.UsageStatsModule.
 */
class UsageStatsModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    const val LIVE_TIMER_CHANNEL_ID = "mainquest_live_timer"
    const val LIVE_TIMER_NOTIFICATION_ID = 4201

    // Popular mobile games (mostly SEA-region favorites) that may not carry
    // ApplicationInfo.CATEGORY_GAME metadata.
    val KNOWN_GAME_PACKAGES = setOf(
      "com.roblox.client",
      "com.mobile.legends",
      "com.mojang.minecraftpe",
      "com.supercell.clashofclans",
      "com.supercell.clashroyale",
      "com.supercell.brawlstars",
      "com.miHoYo.GenshinImpact",
      "com.HoYoverse.hkrpgoversea",
      "com.tencent.ig",
      "com.garena.game.codm",
      "com.dts.freefireth",
      "com.riotgames.league.wildrift",
      "com.kiloo.subwaysurf",
      "com.miniclip.eightballpool",
      "com.outfit7.mytalkingtomfree",
      "com.tencent.mobileqq",
      "jp.pokemon.pokemonunite",
      "com.nintendo.zara"
    )
  }

  override fun getName(): String = "UsageStatsModule"

  // ------------------------------------------------------------------ permission

  /** True when the user has granted Usage Access for this app. */
  @ReactMethod
  fun hasUsagePermission(promise: Promise) {
    try {
      val appOps = reactApplicationContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS,
          android.os.Process.myUid(),
          reactApplicationContext.packageName
        )
      } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS,
          android.os.Process.myUid(),
          reactApplicationContext.packageName
        )
      }
      promise.resolve(mode == AppOpsManager.MODE_ALLOWED)
    } catch (e: Exception) {
      promise.reject("USAGE_PERMISSION_ERROR", e)
    }
  }

  /** Opens the system Usage Access settings screen (one-tap grant). */
  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactApplicationContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("OPEN_SETTINGS_ERROR", e)
    }
  }

  // ------------------------------------------------------------------ tracking

  /**
   * Foreground minutes per game app today (00:00 local -> now), from
   * UsageStatsManager.queryEvents — more accurate than queryUsageStats for
   * same-day partial data because it replays the actual event stream.
   */
  private fun computeTodayGameUsage(): Map<String, Long> {
    val usageStatsManager =
      reactApplicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as? android.app.usage.UsageStatsManager
        ?: return emptyMap()

    val calendar = java.util.Calendar.getInstance().apply {
      set(java.util.Calendar.HOUR_OF_DAY, 0)
      set(java.util.Calendar.MINUTE, 0)
      set(java.util.Calendar.SECOND, 0)
      set(java.util.Calendar.MILLISECOND, 0)
    }
    val startOfToday = calendar.timeInMillis
    val now = System.currentTimeMillis()
    if (now <= startOfToday) return emptyMap()

    val events = usageStatsManager.queryEvents(startOfToday, now) ?: return emptyMap()

    val foregroundSince = HashMap<String, Long>()
    val totalMillis = HashMap<String, Long>()

    val event = android.app.usage.UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val pkg = event.packageName ?: continue
      when (event.eventType) {
        android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED -> {
          // MOVE_TO_FOREGROUND on API < 29 — same constant value.
          foregroundSince[pkg] = event.timeStamp
        }
        android.app.usage.UsageEvents.Event.ACTIVITY_PAUSED -> {
          // MOVE_TO_BACKGROUND on API < 29.
          val since = foregroundSince.remove(pkg)
          if (since != null && event.timeStamp > since) {
            totalMillis[pkg] = (totalMillis[pkg] ?: 0L) + (event.timeStamp - since)
          }
        }
      }
    }
    // Sessions still in the foreground right now count up to "now".
    for ((pkg, since) in foregroundSince) {
      if (now > since) totalMillis[pkg] = (totalMillis[pkg] ?: 0L) + (now - since)
    }

    // Keep only games.
    return totalMillis.filterKeys { isGamePackage(it) }
  }

  private fun isGamePackage(pkg: String): Boolean {
    if (pkg == reactApplicationContext.packageName) return false // never count MainQuest itself
    if (pkg in KNOWN_GAME_PACKAGES) return true
    return try {
      val info: ApplicationInfo? = reactApplicationContext.packageManager.getApplicationInfo(pkg, 0)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        info?.category == ApplicationInfo.CATEGORY_GAME
      } else {
        false
      }
    } catch (e: android.content.pm.PackageManager.NameNotFoundException) {
      false
    }
  }

  private fun appLabelFor(pkg: String): String =
    try {
      val info = reactApplicationContext.packageManager.getApplicationInfo(pkg, 0)
      reactApplicationContext.packageManager.getApplicationLabel(info).toString()
    } catch (e: android.content.pm.PackageManager.NameNotFoundException) {
      pkg
    }

  /** Total minutes of game usage today. */
  @ReactMethod
  fun getTodayGameMinutes(promise: Promise) {
    try {
      val total = computeTodayGameUsage().values.sum()
      promise.resolve((total / 60000L).toInt())
    } catch (e: Exception) {
      promise.reject("USAGE_STATS_ERROR", e)
    }
  }

  /** Per-game usage logs today: { logs: [...], totalMinutes }. */
  @ReactMethod
  fun getTodayGameLogs(promise: Promise) {
    try {
      val usage = computeTodayGameUsage()
      val logs = Arguments.createArray()
      var totalMinutes = 0
      for ((pkg, millis) in usage.entries.sortedByDescending { it.value }) {
        val minutes = (millis / 60000L).toInt()
        if (minutes <= 0) continue
        totalMinutes += minutes
        val log: WritableMap = Arguments.createMap().apply {
          putString("app_package", pkg)
          putString("app_name", appLabelFor(pkg))
          putInt("minutes_used", minutes)
          putBoolean("is_overtime", false)
        }
        logs.pushMap(log)
      }
      val result = Arguments.createMap().apply {
        putArray("logs", logs)
        putInt("totalMinutes", totalMinutes)
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("USAGE_STATS_ERROR", e)
    }
  }

  // ------------------------------------------------------------------ focus / lock

  /**
   * Toggles priority-only Do-Not-Disturb for focus sessions. Resolves false
   * (without crashing) when notification policy access is not granted.
   */
  @ReactMethod
  fun setFocusDoNotDisturb(enabled: Boolean, promise: Promise) {
    try {
      val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (!nm.isNotificationPolicyAccessGranted) {
        promise.resolve(false)
        return
      }
      if (enabled) {
        nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
      } else {
        nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /** Brings MainQuest to the foreground (overtime lock flow). */
  @ReactMethod
  fun triggerOvertimeLockOverlay(promise: Promise) {
    try {
      val intent = reactApplicationContext.packageManager.getLaunchIntentForPackage(reactApplicationContext.packageName)
      if (intent == null) {
        promise.resolve(false)
        return
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
      reactApplicationContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("LOCK_OVERLAY_ERROR", e)
    }
  }

  /**
   * Shows an ongoing Android notification (visible on lockscreen & notification
   * shade) with a native Chronometer counting down to \`endTimeMs\`.
   */
  @ReactMethod
  fun startLiveCountdownNotification(title: String, body: String, endTimeMs: Double, promise: Promise) {
    try {
      val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val existing = nm.getNotificationChannel(LIVE_TIMER_CHANNEL_ID)
        if (existing == null) {
          val channel = NotificationChannel(
            LIVE_TIMER_CHANNEL_ID,
            "Live Timer",
            NotificationManager.IMPORTANCE_LOW
          ).apply {
            description = "Live countdown for Focus Shield and Game Time"
            setShowBadge(false)
          }
          nm.createNotificationChannel(channel)
        }
      }

      val launchIntent = reactApplicationContext.packageManager
        .getLaunchIntentForPackage(reactApplicationContext.packageName)
        ?.apply {
          addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
      val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_UPDATE_CURRENT
      }
      val contentIntent = launchIntent?.let {
        PendingIntent.getActivity(reactApplicationContext, 0, it, pendingFlags)
      }

      val builder = NotificationCompat.Builder(reactApplicationContext, LIVE_TIMER_CHANNEL_ID)
        .setSmallIcon(reactApplicationContext.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(body)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setWhen(endTimeMs.toLong())
        .setShowWhen(true)
        .setUsesChronometer(true)

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        builder.setChronometerCountDown(true)
      }
      if (contentIntent != null) {
        builder.setContentIntent(contentIntent)
      }

      nm.notify(LIVE_TIMER_NOTIFICATION_ID, builder.build())
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /** Cancels the ongoing live countdown notification. */
  @ReactMethod
  fun stopLiveCountdownNotification(promise: Promise) {
    try {
      val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(LIVE_TIMER_NOTIFICATION_ID)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }
}
`;

const USAGE_STATS_PACKAGE_KT = `package %PACKAGE_NAME%

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class UsageStatsPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(UsageStatsModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

// ---------------------------------------------------------------- mod writers

/** Writes the Kotlin sources into android/app/src/main/java/<pkgPath>/. */
function withUsageStatsSources(config, packagePath) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      if (!projectRoot) {
        throw new Error('withUsageStats: projectRoot missing from mod context.');
      }
      const androidProjectRoot = path.join(projectRoot, 'android');
      if (!fs.existsSync(androidProjectRoot)) {
        throw new Error(
          'withUsageStats: android/ directory not found — this plugin runs during prebuild/EAS Build (CNG), not in Expo Go.'
        );
      }
      const pkgDir = path.join(androidProjectRoot, 'app', 'src', 'main', 'java', ...packagePath.split('.'));
      fs.mkdirSync(pkgDir, { recursive: true });

      const pkgName = packagePath.split('.').join('.');
      fs.writeFileSync(path.join(pkgDir, 'UsageStatsModule.kt'), USAGE_STATS_MODULE_KT.replaceAll('%PACKAGE_NAME%', pkgName));
      fs.writeFileSync(path.join(pkgDir, 'UsageStatsPackage.kt'), USAGE_STATS_PACKAGE_KT.replaceAll('%PACKAGE_NAME%', pkgName));
      return config;
    },
  ]);
}

// ---------------------------------------------------------------- main entry

module.exports = function withUsageStats(config) {
  // The app's Android package id, e.g. com.mainquest.app -> com/mainquest/app
  const packageId =
    (config.android && config.android.package) ||
    AndroidConfig.Package.getPackage(config) ||
    'com.mainquest.app';
  const packagePath = packageId.split('.').join('/');

  // 1. Manifest permissions
  config = withAndroidManifest(config, (config) => {
    addUsageStatsPermissions(config.modResults);
    return config;
  });

  // 2. Kotlin sources into the generated android project
  config = withUsageStatsSources(config, packageId);

  // 3. Register the package in MainApplication.kt
  config = withMainApplication(config, (config) => {
    if (config.modResults.language !== 'kt') {
      throw new Error('withUsageStats: expected Kotlin MainApplication (Expo defaults to .kt).');
    }
    let src = config.modResults.contents;

    const importLine = 'import %PKG%.UsageStatsPackage';
    const instantiation = 'UsageStatsPackage()';

    if (!src.includes('UsageStatsPackage')) {
      // Insert the import right after the last existing import.
      const importRegex = /^import .*$/gm;
      let lastImportEnd = -1;
      let m;
      while ((m = importRegex.exec(src)) !== null) lastImportEnd = m.index + m[0].length;
      if (lastImportEnd < 0) {
        throw new Error('withUsageStats: no imports found in MainApplication.kt to anchor on.');
      }
      src =
        src.slice(0, lastImportEnd) +
        '\n' +
        importLine.replaceAll('%PKG%', packageId) +
        src.slice(lastImportEnd);

      // Register in the packages list. Expo 58's template uses
      // `packageList = PackageList(this).packages.apply { ... }` inside the
      // reactHost builder; older templates use `PackageList().apply { ...}`
      // inside DefaultReactNativeHost — handle both, with a comment-anchored
      // fallback.
      const anchors = [
        'PackageList(this).packages.apply {',
        'PackageList(this).apply {',
        'PackageList().apply {',
      ];
      let applied = false;
      for (const anchor of anchors) {
        if (src.includes(anchor)) {
          src = src.replace(anchor, anchor + '\n          add(' + instantiation + ')');
          applied = true;
          break;
        }
      }
      if (!applied) {
        // Fallback for classic templates: append inside getPackages() return list.
        const returnAnchor = /override fun getPackages\(\): List<ReactPackage>[\s\S]*?listOf\(/;
        const match = src.match(returnAnchor);
        if (!match) {
          throw new Error('withUsageStats: could not find packages list in MainApplication.kt.');
        }
        const insertAt = src.indexOf(match[0]) + match[0].length;
        src = src.slice(0, insertAt) + '\n' + instantiation + ',' + src.slice(insertAt);
      }
    }

    config.modResults.contents = src;
    return config;
  });

  return config;
};
