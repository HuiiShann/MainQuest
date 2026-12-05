# MainQuest

> An anti-gaming-addiction RPG companion app for secondary school students and their parents — turning daily homework into quests, focus sessions, and earned playtime.

---

## Project Description

**MainQuest** transforms everyday study habits into a pixel-styled RPG loop while giving parents clear visibility and healthy screen-time guardrails:

- **AI Quest Forge & Proof Verification:** Students type homework or snap/upload a photo of their task list to break assignments into trackable quests, then submit photo proof for AI verification to earn coins and unlocked game minutes.
- **Pomodoro Focus & Playtime Shield:** Built-in focus timer with ambient audio and countdown tracking for earned game minutes.
- **Interactive Story Maps:** Subject-based roadmap stages with boss quizzes and scroll readers.
- **Daily Check-In & Rewards:** Monthly check-in calendar with milestone treasure chests, plus a reward store for redeeming earned coins.
- **Customizable Pixel Hero:** Male/female pixel avatars with outfit customization and theme switching.
- **Parent Dashboard & Android Usage Tracking:** Parents can monitor quest completion, manage custom reward rules, and track Android game usage via a custom Expo Config Plugin (`UsageStatsManager`).

---

## Live Demo & Downloads

Both variants are built from this single repository using `EXPO_PUBLIC_APP_VARIANT` (`demo` vs `clean`) and can be installed side-by-side on the same Android device (`com.mainquest.app.demo` & `com.mainquest.app`).

| Variant | Purpose | Android APK (GitHub Release) | Expo Go Preview | QR Code |
| :--- | :--- | :--- | :--- | :--- |
| **Demo (`MainQuest (Demo)`)** | Pre-populated sandbox with ≥3 realistic samples per feature/status & instant auto-login for reviewers | `TODO: Add GitHub Release APK direct link` | `TODO: Add Expo Go preview link (branch: demo)` | ![Demo QR](./docs/qr-demo.png) |
| **Clean (`MainQuest`)** | Blank Day-1 new-user onboarding connected to live Supabase Auth & Database | `TODO: Add GitHub Release APK direct link` | `TODO: Add Expo Go preview link (branch: clean)` | ![Clean QR](./docs/qr-clean.png) |

---

## Team Members

| Name | Role | GitHub / Contact |
| :--- | :--- | :--- |
| *Member 1* | *e.g., Frontend / UI & Pixel Art* | *@username* |
| *Member 2* | *e.g., Backend / AI Integration* | *@username* |
| *Member 3* | *e.g., Mobile / Android Native* | *@username* |
| *Member 4* | *e.g., Product / Design* | *@username* |

---

## Tech Stack

- **Framework:** Expo (`~58.1.1`) · React Native (`0.88.1`) · TypeScript
- **Backend & Auth:** Supabase
- **AI:** ILMU AI API (quest breakdown & homework verification)
- **Native Android Tracking:** Custom Expo Config Plugin (`plugins/withUsageStats.js`) using `UsageStatsManager`

---

## AI Tools Used (Other Than IlmuCode)

| AI Name | Why Used |
| :--- | :--- |
| *AI Tool 1* | *e.g., ...* |
| *AI Tool 2* | *e.g., ...* |

---

## Getting Started

```bash
npm install
npx expo start
```
