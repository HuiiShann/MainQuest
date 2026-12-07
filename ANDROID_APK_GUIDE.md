# MainQuest — Android APK Build & Install Guide

How to build a standalone APK and install it on the Android Studio emulator and on two physical phones (child + parent device).

## 1. Pre-flight checks

```bash
npx expo-doctor          # should print: 20/20 checks passed
npx tsc --noEmit         # should print nothing (clean)
```

- Expo SDK 58. Edge-to-edge is forced on by this SDK; the layout already uses `SafeAreaView` + bottom-tab padding.
- Android package name: `com.mainquest.app` (set in `app.json`).
- Build profiles (`eas.json`): `development` (dev client), **`preview` (standalone .apk)**, `production` (.aab for Play Store).

## 2. Environment variables

The APK bakes `EXPO_PUBLIC_*` values from `.env` at **build time**. Before building, make sure `.env` contains:

```
EXPO_PUBLIC_ILMU_API_BASE_URL=https://api.ytlailabs.tech/v1
EXPO_PUBLIC_ILMU_API_KEY=<real key>
EXPO_PUBLIC_ILMU_MODEL=<model id from the ILMU dashboard>
EXPO_PUBLIC_SUPABASE_URL=<supabase url>          # optional — app runs local-only without it
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>         # optional
```

Missing/blank keys do **not** crash the app: AI features fall back to offline mode and storage falls back to local AsyncStorage. Changing `.env` later requires a rebuild — env vars are not read at runtime.

## 3. Build the APK

```bash
# one-time: EAS account + project
npx eas-cli@latest login
npx eas-cli@latest init

# build the standalone APK (free plan works; queue may take a few minutes)
npx eas-cli@latest build -p android --profile preview
```

When the build finishes, the CLI prints a `.apk` download URL. Download it, or grab it later from https://expo.dev → your project → Builds.

> Alternative without an EAS account: `npx expo run:android --variant release` builds a debug-signed APK locally (requires Android SDK installed).

## 4. Install on the Android Studio emulator

1. Start an emulator (Android 10+ recommended, camera: use "Emulated front/back camera = webcam0" so proof photos work).
2. Drag the `.apk` onto the emulator window, **or**:
   ```bash
   adb install path\to\MainQuest.apk
   ```

## 5. Install on two physical phones (child + parent)

Repeat on **both** phones:

1. Copy the `.apk` to the phone (WhatsApp/Drive/USB/Bluetooth all work).
2. Tap the file in the Files app. Android will block it → tap **Settings** on the prompt → enable **"Install unknown apps"** for that file manager/browser → go back → **Install**.
3. On first launch, grant permissions when asked:
   - **Camera** — for homework proof snapshots and the AI Forge photo.
   - **Photos & videos / Storage** — for picking proof pages from the gallery.
   - If a permission was denied permanently: Settings → Apps → MainQuest → Permissions → allow Camera + Photos.
4. Sign in:
   - **Brother's phone** → Child Mode (any name).
   - **Mother's phone** → Parent Mode (default PIN `1234`; change it in Child Menu settings first).

### Multi-device notes

- Quests, logs, coins, and playtime sync through **Supabase** when both devices share the same `.env` config in the APK. Both APKs must be built from the same commit so the baked env vars match.
- Without Supabase, each device keeps an independent local copy (fine for testing, not for shared quests).
- `PACKAGE_USAGE_STATS` (playtime tracking) needs a one-time manual grant: Settings → Apps → Special app access → Usage access → MainQuest → allow. Without it, the app silently uses mock game-time data instead of crashing.

## 6. QA checklist (run on child phone + parent phone)

### Child Mode
- [ ] Sign-in persists after force-close and relaunch.
- [ ] AI Forge: paste text **and** snap a homework photo → 3–5 quests created; Math homework shows subject **Math**.
- [ ] Quest proof: SNAP PROOF stages a photo (doesn't verify yet) → add a 2nd photo / PICK PHOTO from gallery → remove one staged photo → VERIFY PROOF.
- [ ] Blank paper / ceiling photo → ❌ NOT VERIFIED, quest stays in the list, re-submit allowed.
- [ ] Real completed work (even one page of many) → ✅ verified, quest disappears from DASH, appears in LOGS with coins + feedback.
- [ ] TIMER tab: Focus Lock (25m) starts, DND overlay counts down; YOU CAN PLAY TODAY goes down while playing games and the lock fires at 0.
- [ ] Floating ❓ ASK chatbot answers (online) or shows the offline hint message.

### Parent Mode (PIN 1234)
- [ ] Wrong PIN rejected; correct PIN switches to Parent Command Center.
- [ ] Dashboard shows child's stats synced from the child phone (with Supabase).
- [ ] Reward rules / guides / settings screens open without crashes.

### Cross-device
- [ ] Complete a quest on the child phone → coins + verified quest visible on the parent phone after a moment.
- [ ] Airplane mode on the child phone → app still loads local data, no crash.
