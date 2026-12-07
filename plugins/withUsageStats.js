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
/* global __dirname */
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
    {
      $: { 'android:name': 'android.permission.QUERY_ALL_PACKAGES', 'tools:ignore': 'QueryAllPackagesPermission' },
    },
    { $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' } },
    { $: { 'android:name': 'android.permission.ACCESS_NOTIFICATION_POLICY' } },
    { $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' } },
    // Focus Shield phase-end alarms fire on time instead of being batched by Doze.
    { $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM' } },
    { $: { 'android:name': 'android.permission.FOREGROUND_SERVICE' } },
    { $: { 'android:name': 'android.permission.FOREGROUND_SERVICE_SPECIAL_USE' } },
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

  // Ensure Android 11+ (API 30+) package visibility for all installed launcher apps
  // so PackageManager can resolve real display names and CATEGORY_GAME metadata.
  const queries = manifest.manifest.queries ?? [];
  const hasLauncherQuery = queries.some(
    (q) =>
      Array.isArray(q.intent) &&
      q.intent.some(
        (i) =>
          Array.isArray(i.action) &&
          i.action.some((a) => a.$ && a.$['android:name'] === 'android.intent.action.MAIN'),
      ),
  );
  if (!hasLauncherQuery) {
    queries.push({
      intent: [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
        },
      ],
    });
    manifest.manifest.queries = queries;
  }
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

    // Popular multiplayer & single-player games with clean fallback display names
    // in case an OEM hides or mangles PackageManager labels.
    val KNOWN_GAME_LABELS = mapOf(
      // Multiplayer / online games
      "com.roblox.client" to "Roblox",
      "com.roblox.client.vnggames" to "Roblox",
      "com.mobile.legends" to "Mobile Legends: Bang Bang",
      "com.mobile.legends.hw" to "Mobile Legends: Bang Bang",
      "com.mojang.minecraftpe" to "Minecraft",
      "com.supercell.clashofclans" to "Clash of Clans",
      "com.supercell.clashroyale" to "Clash Royale",
      "com.supercell.brawlstars" to "Brawl Stars",
      "com.supercell.hayday" to "Hay Day",
      "com.supercell.boombeach" to "Boom Beach",
      "com.supercell.squad" to "Squad Busters",
      "com.miHoYo.GenshinImpact" to "Genshin Impact",
      "com.HoYoverse.hkrpgoversea" to "Honkai: Star Rail",
      "com.HoYoverse.Nap" to "Zenless Zone Zero",
      "com.tencent.ig" to "PUBG Mobile",
      "com.pubg.imobile" to "Battlegrounds Mobile India",
      "com.rekoo.pubgm" to "PUBG Mobile",
      "com.garena.game.codm" to "Call of Duty: Mobile",
      "com.activision.callofduty.shooter" to "Call of Duty: Mobile",
      "com.dts.freefireth" to "Free Fire",
      "com.dts.freefiremax" to "Free Fire MAX",
      "com.riotgames.league.wildrift" to "League of Legends: Wild Rift",
      "com.levelinfinite.sgameGlobal" to "Honor of Kings",
      "com.tencent.tmgp.sgame" to "Honor of Kings",
      "com.garena.game.kgvn" to "Arena of Valor",
      "com.ngame.allstar.eu" to "Arena of Valor",
      "jp.pokemon.pokemonunite" to "Pokemon UNITE",
      "com.nianticlabs.pokemongo" to "Pokemon GO",
      "com.innersloth.spacemafia" to "Among Us",
      "com.kitkagames.fallbuddies" to "Stumble Guys",
      "com.miniclip.eightballpool" to "8 Ball Pool",
      "com.ea.gp.fifamobile" to "EA SPORTS FC Mobile",
      "jp.konami.pesam" to "eFootball",
      "com.gameloft.android.ANMP.GloftA9HM" to "Asphalt Legends Unite",
      "com.chess" to "Chess",
      "com.ludo.king" to "Ludo King",
      "com.netease.idv.googleplay" to "Identity V",
      "com.netease.partyglobal" to "Eggy Party",
      "com.nintendo.zara" to "Super Mario Run",
      // Single-player / casual / puzzle / arcade games
      "com.king.candycrushsaga" to "Candy Crush Saga",
      "com.king.candycrushsodasaga" to "Candy Crush Soda Saga",
      "com.king.candycrushfriends" to "Candy Crush Friends Saga",
      "com.king.candycrushjellysaga" to "Candy Crush Jelly Saga",
      "com.king.farmheroessaga" to "Farm Heroes Saga",
      "com.king.petrescuesaga" to "Pet Rescue Saga",
      "com.block.juggle" to "Block Blast!",
      "com.dreamgames.royalmatch" to "Royal Match",
      "com.kiloo.subwaysurf" to "Subway Surfers",
      "com.imangi.templerun" to "Temple Run",
      "com.imangi.templerun2" to "Temple Run 2",
      "com.ea.game.pvzfree_row" to "Plants vs. Zombies",
      "com.ea.game.pvz2_row" to "Plants vs. Zombies 2",
      "com.robtopx.geometryjump" to "Geometry Dash",
      "com.robtopx.geometryjumplite" to "Geometry Dash Lite",
      "com.rovio.baba" to "Angry Birds 2",
      "com.rovio.angrybirds" to "Angry Birds",
      "com.fingersoft.hillclimb" to "Hill Climb Racing",
      "com.fingersoft.hcr2" to "Hill Climb Racing 2",
      "com.halfbrick.fruitninjafree" to "Fruit Ninja",
      "com.halfbrick.jetpackjoyride" to "Jetpack Joyride",
      "com.zeptolab.ctr.ads" to "Cut the Rope",
      "com.playrix.homescapes" to "Homescapes",
      "com.playrix.gardenscapes" to "Gardenscapes",
      "com.playrix.township" to "Township",
      "com.outfit7.mytalkingtomfree" to "My Talking Tom",
      "com.outfit7.mytalkingtom2" to "My Talking Tom 2",
      "com.outfit7.mytalkingangelafree" to "My Talking Angela",
      "me.pou.app" to "Pou",
      "com.tripledot.woodoku" to "Woodoku",
      "com.yodo1.crossyroad" to "Crossy Road",
      "com.nekki.shadowfight" to "Shadow Fight 2",
      "com.noodlecake.altosodyssey" to "Alto's Odyssey",
      "com.ustwo.monumentvalley" to "Monument Valley",
      "com.ninjakiwi.bloonstd6" to "Bloons TD 6",
      "com.and.games505.TerrariaPaid" to "Terraria",
      "com.chucklefish.stardewvalley" to "Stardew Valley",
      "air.com.lunime.gachalife" to "Gacha Life",
      "air.com.lunime.gachaclub" to "Gacha Club",
      "com.sega.sonicdash" to "Sonic Dash",
      "com.fgol.HungrySharkEvolution" to "Hungry Shark Evolution"
    )

    val KNOWN_GAME_PACKAGES = KNOWN_GAME_LABELS.keys

    // Never treat Android system UI / launchers as games.
    val EXCLUDED_PREFIXES = listOf(
      "com.android.",
      "com.google.android.gms",
      "com.google.android.gsf",
      "com.sec.android.",
      "com.miui.",
      "com.oppo.launcher",
      "com.coloros.",
      "com.vivo.",
      "com.huawei.android.launcher"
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

  /**
   * Opens MainQuest's own Usage Access toggle page directly (Android 10+ / API 29+)
   * via package:<packageName> URI so the user only needs one tap to grant access.
   * Falls back to the general Usage Access app list on older Android versions / OEMs.
   */
  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) {
    try {
      val pkgUri = android.net.Uri.fromParts("package", reactApplicationContext.packageName, null)
      val directIntent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
        data = pkgUri
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        reactApplicationContext.startActivity(directIntent)
      } catch (_: Exception) {
        val fallbackIntent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactApplicationContext.startActivity(fallbackIntent)
      }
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
        android.app.usage.UsageEvents.Event.ACTIVITY_PAUSED,
        android.app.usage.UsageEvents.Event.ACTIVITY_STOPPED -> {
          // MOVE_TO_BACKGROUND on API < 29 + ACTIVITY_STOPPED on API 29+.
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

    // Keep only games (both multiplayer and single-player).
    return totalMillis.filterKeys { isGamePackage(it) }
  }

  private fun isGamePackage(pkg: String): Boolean {
    if (pkg == reactApplicationContext.packageName) return false // never count MainQuest itself
    if (pkg == "android" || EXCLUDED_PREFIXES.any { pkg.startsWith(it) }) return false
    if (pkg in KNOWN_GAME_PACKAGES) return true
    return try {
      val info: ApplicationInfo? = reactApplicationContext.packageManager.getApplicationInfo(pkg, 0)
      if (info == null) return false
      val isCategoryGame =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && info.category == ApplicationInfo.CATEGORY_GAME
      @Suppress("DEPRECATION")
      val isLegacyFlagGame = (info.flags and ApplicationInfo.FLAG_IS_GAME) != 0
      isCategoryGame || isLegacyFlagGame
    } catch (e: android.content.pm.PackageManager.NameNotFoundException) {
      false
    }
  }

  private fun looksLikePackageId(text: String): Boolean =
    !text.contains(' ') && text.contains('.') && text.matches(Regex("""^[a-zA-Z0-9_]+(\\.[a-zA-Z0-9_]+)+$"""))

  private fun humanizePackageName(pkg: String): String {
    val segments = pkg.split('.').filter { it.isNotBlank() }
    val raw = segments.lastOrNull() ?: pkg
    val cleaned = raw
      .replace(Regex("""[^a-zA-Z0-9]+"""), " ")
      .replace(Regex("""([a-z])([A-Z])"""), "$1 $2")
      .trim()
    if (cleaned.isEmpty()) return pkg
    return cleaned.split(Regex("""\\s+""")).joinToString(" ") { word ->
      word.replaceFirstChar { ch -> if (ch.isLowerCase()) ch.titlecase() else ch.toString() }
    }
  }

  private fun appLabelFor(pkg: String): String {
    try {
      val info = reactApplicationContext.packageManager.getApplicationInfo(pkg, 0)
      val rawLabel = reactApplicationContext.packageManager.getApplicationLabel(info)?.toString() ?: ""
      val cleanLabel = rawLabel
        .replace(Regex("""[\\p{Cntrl}\\uFFFD\\u200B-\\u200F\\uFEFF]"""), "")
        .replace(Regex("""\\s+"""), " ")
        .trim()
      if (cleanLabel.isNotEmpty() && cleanLabel != pkg && !looksLikePackageId(cleanLabel)) {
        return cleanLabel
      }
    } catch (_: Exception) {
      // Fall back to known map / humanized package name below.
    }
    return KNOWN_GAME_LABELS[pkg] ?: humanizePackageName(pkg)
  }

  /** Total minutes of game usage today. */
  @ReactMethod
  fun getTodayGameMinutes(promise: Promise) {
    try {
      val total = computeTodayGameUsage().values.sum()
      val mins = if (total >= 30_000L) maxOf(1, ((total + 30_000L) / 60_000L).toInt()) else 0
      promise.resolve(mins)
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
        val minutes = if (millis >= 30_000L) maxOf(1, ((millis + 30_000L) / 60_000L).toInt()) else 0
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
    listOf(UsageStatsModule(reactContext), GameGuardModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;


/** Registers the game guard foreground service in <application>. */
function addGameGuardService(androidManifest, packageId) {
  const app = androidManifest.manifest && androidManifest.manifest.application && androidManifest.manifest.application[0];
  if (!app) return androidManifest;
  const services = app.service ?? [];
  const name = packageId + '.GameGuardService';
  if (!services.some((svc) => svc.$ && svc.$['android:name'] === name)) {
    services.push({
      $: {
        'android:name': name,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'parental_game_time_guard',
          },
        },
      ],
    });
  }
  app.service = services;
  return androidManifest;
}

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
      for (const file of ['GameGuardService.kt', 'GameGuardModule.kt']) {
        const template = fs.readFileSync(path.join(__dirname, 'native', file), 'utf8');
        fs.writeFileSync(path.join(pkgDir, file), template.replaceAll('%PACKAGE_NAME%', pkgName));
      }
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
    addGameGuardService(config.modResults, packageId);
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
