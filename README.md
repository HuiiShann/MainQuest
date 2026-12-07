# <img src="assets/readme/sword.gif" width="28" alt="" /> MainQuest <img src="assets/readme/coin.gif" width="26" alt="" />

> An anti-gaming-addiction RPG companion app for secondary school students and their guardians — turning daily homework into quests, focus sessions, and earned playtime.

![MainQuest banner](docs/banner.jpg)

---

## <img src="assets/readme/scroll.gif" width="22" alt="" /> Project Description

**MainQuest** transforms everyday study habits into a pixel-styled RPG loop while giving guardians clear visibility and healthy screen-time guardrails.

### <img src="assets/readme/sword.gif" width="20" alt="" /> Child View — Goal
Motivate students to build consistent, self-directed study habits by turning schoolwork into a rewarding pixel-RPG adventure — replacing screen-time conflict with earned coins, level progression, and unlocked playtime.

- <img src="assets/readme/camera.gif" width="18" alt="" /> **AI Quest Forge & Proof Verification:** Type homework or snap/upload a photo of a task list to generate a main quest with AI checkpoint subtasks, then submit photo proof for AI verification (with offline queuing that auto-verifies when Wi-Fi returns) to earn coins and game minutes.
- <img src="assets/readme/map.gif" width="18" alt="" /> **Interactive Story Board:** Upload textbook PDFs or snap/select multiple textbook photos to build subject roadmaps with chapters, subchapters, clean study scrolls, and dynamic Boss Quizzes.
- <img src="assets/readme/monster.gif" width="18" alt="" /> **AI Homework Mentor:** In-app study companion chatbot that guides students with hints and step-by-step explanations instead of giving away answers.
- <img src="assets/readme/timer.gif" width="18" alt="" /> **Focus Shield & Earned Game Time:** Pomodoro focus timer with rounds, breaks, ambient audio and phase notifications (keeps running across tabs, app close, and lock screen). On Android, real game usage is taken off the earned minutes automatically — "You can play today" shows what is left, and games lock when time runs out, outside the guardian's play hours, or before the daily check-in.
- <img src="assets/readme/scroll.gif" width="18" alt="" /> **Today's Work, Today:** Quests are due the day they are created. A quest finished after 23:59 counts as overdue and earns 50% coins and no game minutes.
- <img src="assets/readme/present.gif" width="18" alt="" /> **Daily Check-In, Logs & Reward Store:** Monthly check-in calendar with milestone treasure chests, Adventure Log of verified quests and cleared boss stages, and a reward store to request or redeem rewards.
- <img src="assets/readme/fire.gif" width="18" alt="" /> **Customizable Pixel Hero:** Male/female pixel avatars with unlockable outfits and switchable themes (Deep Blue & Light Pink).

### <img src="assets/readme/shield.gif" width="20" alt="" /> Guardian View — Goal
Give guardians stress-free visibility into each child's homework progress and daily gaming habits, shifting from strict bans to positive reinforcement through shared reward contracts and healthy screen-time limits.

- <img src="assets/readme/camera.gif" width="18" alt="" /> **Multi-Child Monitoring (Gmail-Linked Sync):** Pair one or multiple children via QR code — each child's Gmail links to their own isolated profile in Supabase so quests, coins, streaks, limits, and reward requests stay cleanly separated and sync automatically.
- <img src="assets/readme/scroll.gif" width="18" alt="" /> **Quest Review & Proof Inspection:** Filter quests by **Homework**, **Done** (with verified proof photos), and **Overdue**, inspect uploaded homework proof snapshots and AI feedback, and track upload/completion dates.
- <img src="assets/readme/fire.gif" width="18" alt="" /> **Summary & Discipline Analytics:** 7-day and 30-day trends covering quest completion rates, daily gaming vs. limit charts, overtime days, and a discipline score.
- <img src="assets/readme/coin.gif" width="18" alt="" /> **Reward Shop & Per-Child Limits:** Approve/reject the child's reward requests, build a reward shop of playtime or real-world rewards, see recent redemptions, and set each child's daily game limit and play hours behind a 4-digit Guardian PIN (reset with a Gmail code if forgotten).
- <img src="assets/readme/controller.gif" width="18" alt="" /> **Android Game-Time Tracking & Research Guides:** Real-time Android game usage monitoring via `UsageStatsManager`, paired with curated guardian research guides.

---

## <img src="assets/readme/fire.gif" width="22" alt="" /> Live Demo & Downloads

MainQuest (`com.mainquest.app`) connects to live Supabase Auth & Database for new-user onboarding, and includes an in-app **Try Demo** option on the role screen for instant exploration with pre-populated sample data (no sign-in needed; choose **Demo Hero** or **Demo Guardian** — the demo Guardian PIN is **1234**, and nothing in the demo touches real accounts).

| Build | Purpose | Android APK | Expo Go Update | QR Code |
| :--- | :--- | :--- | :--- | :--- |
| **MainQuest (`apk-clean`)** | Production-ready Android APK with live Supabase Auth & Database + in-app Try Demo | [Download Latest APK (`apk-clean`)](https://expo.dev/artifacts/eas/n7YhmwhR6-a_1NzHzRy45eMqEqbhgX5nwNRyNzbhVGY.apk) | [EAS Update (`clean`)](https://expo.dev/accounts/muxii/projects/mainQuest-app/updates/c898b2d7-01c3-482c-8e34-5a380bba0e1a) | ![Clean QR](./docs/qr-clean.png) |

---

## <img src="assets/readme/present.gif" width="22" alt="" /> Team Members

| Name | Role | GitHub / Contact |
| :--- | :--- | :--- |
| Tan Hui Shan | Developed the backend infrastructure, including user sign-in authentication and Supabase database, storage, and real-time sync. | @HuiiShann |
| Tey Xin Yi | Implemented all AI-powered features (ILMU AI and Gemini API integrations) and designed and built the Story Board user interface. | @tifflyn|
| Lee Hui Zhen | Designed and developed the overall frontend user interface and experience across Child View and Guardian View. | @LeeHuiZhen |

---

## <img src="assets/readme/gem.gif" width="22" alt="" /> Tech Stack

- **Framework & Language:** Expo (`~58.1.1`) · React Native (`0.88.1`) · React (`19.3.0`) · React Native Web (`0.21.4`) · TypeScript (`~6.0.3`)
- **Backend, Auth & Cloud Sync:** Supabase (`@supabase/supabase-js`) for Gmail-based profile sync, Realtime quest updates, and Supabase Storage (`homework-proofs` bucket), paired with local offline-first storage (`@react-native-async-storage/async-storage`)
- **AI Services:**
  - **ILMU AI API (`api.ytlailabs.tech`):** Homework quest breakdown & checkpoint subtasks, homework proof photo verification, Story Board photo scanning & quiz generation, and AI Homework Mentor chat
  - **Google Gemini API (`gemini-3.5-flash-lite` via Gemini Files API):** *Used specifically for PDF scanning in the Story Board* — natively reads both digital and scanned textbook PDFs to generate chapters, subchapters, study notes, and boss quizzes
- **QR Pairing, Media & Device APIs:** `expo-camera`, `react-native-qrcode-svg`, `expo-image-picker`, `expo-image-manipulator`, `expo-document-picker`, `expo-file-system`, `expo-audio`, `expo-notifications`, `expo-web-browser`
- **UI & Typography:** `react-native-svg`, `expo-linear-gradient`, `@expo/vector-icons`, `@expo-google-fonts/chakra-petch`, `@expo-google-fonts/inter`
- **Native Android Game Tracking:** Custom Expo Config Plugin (`plugins/withUsageStats.js`) using Android's `UsageStatsManager` (`PACKAGE_USAGE_STATS`)

---

## <img src="assets/readme/monster.gif" width="22" alt="" /> AI Tools Used (Other Than IlmuCode)

| AI Name | Why Used |
| :--- | :--- |
| **Antigravity** | Used for implementation of the Google Gemini API (PDF scanning in Story Board) |
| **ChatGPT & Claude** | Used to generate pixel-art avatars, icons, and visual asserts, as ILMUcode does not support image and asset generation |

---

## <img src="assets/readme/controller.gif" width="22" alt="" /> Getting Started

### How to Start Using MainQuest (Two Phones via APK)

> <img src="assets/readme/fire.gif" width="20" alt="" /> **IMPORTANT REMARK 1 — Untrusted File Download Warning:** <img src="assets/readme/fire.gif" width="20" alt="" />
> Because the app is distributed directly as an `.apk` outside the Google Play Store, your Android phone/browser will display a warning saying the file may be **untrusted or harmful**. This is normal for direct APK installs — tap **"Download anyway"** to continue downloading, and if prompted during installation, allow **"Install unknown apps"** for your browser/files app.

> <img src="assets/readme/shield.gif" width="20" alt="" /> **IMPORTANT REMARK 2 — Granting Permissions & Android-Only Gaming Time Tracking:** <img src="assets/readme/shield.gif" width="20" alt="" />
> **Only an Android phone** with the MainQuest APK installed — and with **Usage Access** (plus **Camera** / **Notifications**) permission granted — can track and update real gaming time via Android `UsageStatsManager`. Non-Android devices cannot read installed game usage stats.

1. **Download & Install the APK on Both Phones:**
   - Open the app download link from the **Live Demo & Downloads** section above on both **Phone 1 (Child's Android phone)** and **Phone 2 (Guardian's Android phone)** to download the MainQuest `.apk` file.
   - When your phone warns that the APK is an untrusted file, tap **"Download anyway"**, then tap the downloaded `.apk` to install MainQuest on each phone *(enable "Install unknown apps" if prompted)*.
2. **Sign In & Grant Permissions:**
   - **Phone 1 (Child View):** Launch MainQuest, select **Child** → **New Hero · Sign up** (first time) or **Existing Hero · Sign in**, and verify the child's Gmail with Google or the 6-digit code sent to it. Grant **Camera** permission (for homework & QR scanning) and **Usage Access** permission when prompted so the app can track and update real gaming time.
   - **Phone 2 (Guardian View):** Launch MainQuest, select **Guardian** → **New Guardian · Sign up** or **Existing Guardian · Sign in**, verify your Gmail the same way, then set or enter your 4-digit Guardian PIN.
3. **Pair the Child and Guardian Phones via QR Code:**
   - On **Phone 1 (Child)**, open **Settings → Pairing QR** to display the child's QR code.
   - On **Phone 2 (Guardian)**, tap **Scan Child QR** on the dashboard (or open **Settings → Paired Children → QR icon**) and scan Phone 1's QR code with the camera.
   - Once paired, the Guardian phone automatically syncs the child's live homework quests, proof photos, coins, streaks, gaming time, and reward requests via Supabase.
4. **Monitoring Additional Children (Optional):**
   - Install the APK on another child's Android phone, sign in using **that child's own Gmail account**, open their **Pairing QR**, and scan it from the Guardian phone. Switch between children anytime using the child selector in the Guardian header.

---

### Local Developer Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your API keys (`EXPO_PUBLIC_ILMU_API_*`, `EXPO_PUBLIC_GEMINI_API_KEY`, and `EXPO_PUBLIC_SUPABASE_*`).
3. Start the Expo dev server:
   ```bash
   npx expo start
   ```
