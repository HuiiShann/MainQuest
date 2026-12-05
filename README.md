# MainQuest

> An anti-gaming-addiction RPG companion app for secondary school students and their parents — turning daily homework into quests, focus sessions, and earned playtime.

---

## Project Description

**MainQuest** transforms everyday study habits into a pixel-styled RPG loop while giving parents clear visibility and healthy screen-time guardrails.

### Child View — Goal
Motivate students to build consistent, self-directed study habits by turning schoolwork into a rewarding pixel-RPG adventure — replacing screen-time conflict with earned coins, level progression, and unlocked playtime.

- **AI Quest Forge & Proof Verification:** Type homework or snap/upload a photo of a task list to generate a main quest with AI checkpoint subtasks, then submit photo proof for AI verification (with offline queuing that auto-verifies when Wi-Fi returns) to earn coins and game minutes.
- **Interactive Story Board:** Upload textbook PDFs or snap/select multiple textbook photos to build subject roadmaps with chapters, subchapters, clean study scrolls, and dynamic Boss Quizzes.
- **AI Homework Mentor:** In-app study companion chatbot that guides students with hints and step-by-step explanations instead of giving away answers.
- **Pomodoro Focus & Playtime Shield:** Built-in focus timer with ambient audio and countdown tracking for earned game minutes.
- **Daily Check-In, Logs & Reward Store:** Monthly check-in calendar with milestone treasure chests, Adventure Log of verified quests and cleared boss stages, and a reward store to request or redeem rewards.
- **Customizable Pixel Hero:** Male/female pixel avatars with unlockable outfits and switchable themes (Deep Blue & Light Pink).

### Parent View — Goal
Give parents stress-free visibility into each child's homework progress and daily gaming habits, shifting from strict bans to positive reinforcement through shared reward contracts and healthy screen-time limits.

- **Multi-Child Monitoring (Gmail-Linked Sync):** Pair one or multiple children via QR code — each child's Gmail links to their own isolated profile in Supabase so quests, coins, streaks, limits, and reward requests stay cleanly separated and sync automatically.
- **Quest Review & Proof Inspection:** Filter quests by **Homework**, **Done** (with verified proof photos), and **Overdue**, inspect uploaded homework proof snapshots and AI feedback, and track upload/completion dates.
- **Summary & Discipline Analytics:** 7-day and 30-day trends covering quest completion rates, daily gaming vs. limit charts, overtime days, and a discipline score.
- **Custom Rewards & Per-Child Daily Limits:** Create custom playtime or real-world reward rules, approve/reject child reward requests, and configure individual daily game limits behind a 4-digit Parent PIN.
- **Android Game-Time Tracking & Research Guides:** Real-time Android game usage monitoring via `UsageStatsManager`, paired with curated parent research guides.

---

## Live Link

- **App link:** *(To be added)*
- **Blank Version (For New Users):** open the app, pick **Child** or **Parent**, and sign in or sign up with a Gmail. A new account starts empty.
- **Sample Data Version (Full Demo):** on the first screen choose **TRY DEMO → Demo Hero** or **Demo Parent**. No sign-in or PIN is needed. It opens a ready-made account with 14 days of quest history, a streak, rewards and a small story map. Use **VIEW AS PARENT / VIEW AS HERO** to switch sides, **RESET** to restore the sample data and **EXIT** to leave. Demo data is kept separate from real accounts and is never sent to the cloud.

---

## Team Members

| Name | Role | GitHub / Contact |
| :--- | :--- | :--- |
| *Tan Hui Shan* | Developed the backend infrastructure, including user sign-in authentication and Supabase database, storage, and real-time sync. | *@username* |
| *Tey Xin Yi* | Implemented all AI-powered features (ILMU AI and Gemini API integrations) and designed and built the Story Board user interface. | *@username* |
| *Lee Hui Zhen* | Designed and developed the overall frontend user interface and experience across Child View and Parent View. | *@username* |

---

## Tech Stack

- **Framework & Language:** Expo (`~58.1.1`) · React Native (`0.88.1`) · React (`19.3.0`) · React Native Web (`0.21.4`) · TypeScript (`~6.0.3`)
- **Backend, Auth & Cloud Sync:** Supabase (`@supabase/supabase-js`) for Gmail-based profile sync, Realtime quest updates, and Supabase Storage (`homework-proofs` bucket), paired with local offline-first storage (`@react-native-async-storage/async-storage`)
- **AI Services:**
  - **ILMU AI API (`api.ytlailabs.tech`):** Homework quest breakdown & checkpoint subtasks, homework proof photo verification, Story Board photo scanning & quiz generation, and AI Homework Mentor chat
  - **Google Gemini API (`gemini-3.5-flash-lite` via Gemini Files API):** *Used specifically for PDF scanning in the Story Board* — natively reads both digital and scanned textbook PDFs to generate chapters, subchapters, study notes, and boss quizzes
- **QR Pairing, Media & Device APIs:** `expo-camera`, `react-native-qrcode-svg`, `expo-image-picker`, `expo-image-manipulator`, `expo-document-picker`, `expo-file-system`, `expo-audio`, `expo-notifications`, `expo-web-browser`
- **UI & Typography:** `react-native-svg`, `expo-linear-gradient`, `@expo/vector-icons`, `@expo-google-fonts/chakra-petch`, `@expo-google-fonts/inter`
- **Native Android Game Tracking:** Custom Expo Config Plugin (`plugins/withUsageStats.js`) using Android's `UsageStatsManager` (`PACKAGE_USAGE_STATS`)

---

## AI Tools Used (Other Than IlmuCode)

| AI Name | Why Used |
| :--- | :--- |
| **Antigravity** | Used for implementation of the Google Gemini API (PDF scanning in Story Board) |

---

## Getting Started

### 1. Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your API keys (`EXPO_PUBLIC_ILMU_API_*`, `EXPO_PUBLIC_GEMINI_API_KEY`, and `EXPO_PUBLIC_SUPABASE_*`).
3. Start the Expo dev server:
   ```bash
   npx expo start
   ```

---

### 2. How to Start Using MainQuest

> **Important Note on Gaming Time Tracking:**
> **Only an Android phone** running the native/development build (with Android **Usage Access** permission granted to MainQuest) can track and update real gaming time. Desktop web browsers and iOS devices cannot access Android `UsageStatsManager` and will display sample usage data instead. For accurate game-time monitoring, always run **Child View** on an **Android phone**.

#### Option A: One Phone + One Desktop (Phone for Child, Desktop Web for Parent)
1. **Desktop (Parent View):**
   - Run `npx expo start` and press `w` (or run `npx expo start --web`) to open MainQuest in your desktop browser.
   - Sign in and choose **Parent** mode (set or enter your 4-digit Parent PIN).
2. **Android Phone (Child View):**
   - Open the MainQuest Android build on the child's phone (or scan the Expo QR code on the same Wi-Fi network).
   - Sign in as **Child** using the child's Gmail account.
   - *(Android build only)* Grant **Usage Access** when prompted so the phone tracks and updates real gaming time.
3. **Pair the Accounts:**
   - On the **Child's phone**, go to **Settings** and open the **Pairing QR** tab to show the child's QR code / pairing code.
   - On the **Parent's desktop**, go to **Dashboard → Scan Child QR** (or **Settings → Paired Children → QR icon**) and scan or paste the child's pairing code.
   - Once linked, homework quests, verified proof photos, coins, streaks, and reward requests sync automatically between the child's phone and the parent's desktop.

#### Option B: Two Phones (Child Phone + Parent Phone)
1. **Install / Open on Both Phones:**
   - Open MainQuest on **Phone 1 (Child's Android phone)** and **Phone 2 (Parent's Android or iOS phone)** via the EAS development build or by scanning the `npx expo start` QR code on the same Wi-Fi network.
2. **Sign In to Each Role:**
   - On **Phone 1**, sign in as **Child** with the child's Gmail account (and grant **Usage Access** on Android to enable real gaming-time tracking).
   - On **Phone 2**, sign in as **Parent** and set/enter your 4-digit Parent PIN.
3. **Pair via Camera QR Scan:**
   - On **Phone 1 (Child)**, open **Settings → Pairing QR** to display the child's QR code.
   - On **Phone 2 (Parent)**, tap **Scan Child QR** and point the camera at Phone 1's QR code.
   - The Parent phone immediately links and pulls the child's live data from Supabase.
4. **Adding More Children (Optional):**
   - To monitor a second child, sign in on their phone using **their own Gmail account**, open their **Pairing QR**, and scan it from the Parent phone. Switch between children anytime using the child selector in the Parent header.
