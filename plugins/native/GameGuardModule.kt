package %PACKAGE_NAME%

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** JS bridge for the game guard service: NativeModules.GameGuardModule. */
class GameGuardModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "GameGuardModule"

  private fun prefs() =
    reactApplicationContext.getSharedPreferences(GameGuardService.PREFS, Context.MODE_PRIVATE)

  /** Stores the current rules (JSON string) for the service to read. */
  @ReactMethod
  fun setPolicy(json: String, promise: Promise) {
    try {
      prefs().edit().putString(GameGuardService.KEY_POLICY, json).apply()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("GUARD_POLICY_ERROR", e)
    }
  }

  /** Lets the service upload usage / pull rules without the JS app running. */
  @ReactMethod
  fun setCloudConfig(url: String, anonKey: String, profileId: String, promise: Promise) {
    try {
      prefs().edit()
        .putString(GameGuardService.KEY_CLOUD_URL, url)
        .putString(GameGuardService.KEY_CLOUD_KEY, anonKey)
        .putString(GameGuardService.KEY_CLOUD_PROFILE, profileId)
        .apply()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("GUARD_CLOUD_ERROR", e)
    }
  }

  @ReactMethod
  fun start(promise: Promise) {
    try {
      val intent = Intent(reactApplicationContext, GameGuardService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactApplicationContext.startForegroundService(intent)
      } else {
        reactApplicationContext.startService(intent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("GUARD_START_ERROR", e)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    try {
      reactApplicationContext.stopService(Intent(reactApplicationContext, GameGuardService::class.java))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("GUARD_STOP_ERROR", e)
    }
  }

  /** Needed so the service may bring MainQuest to the front over a game. */
  @ReactMethod
  fun canDrawOverlays(promise: Promise) {
    try {
      promise.resolve(
        Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(reactApplicationContext)
      )
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openOverlaySettings(promise: Promise) {
    try {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:" + reactApplicationContext.packageName)
      )
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactApplicationContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /** Returns the reason the guard last locked a game (OUTSIDE_HOURS / NO_CHECKIN / TIME_UP) once, if recent. */
  @ReactMethod
  fun consumeLockReason(promise: Promise) {
    try {
      val p = prefs()
      val reason = p.getString(GameGuardService.KEY_LAST_REASON, null)
      val at = p.getLong(GameGuardService.KEY_LAST_REASON_AT, 0L)
      p.edit().remove(GameGuardService.KEY_LAST_REASON).remove(GameGuardService.KEY_LAST_REASON_AT).apply()
      if (reason != null && System.currentTimeMillis() - at < 60_000L) promise.resolve(reason) else promise.resolve(null)
    } catch (e: Exception) {
      promise.resolve(null)
    }
  }
}
