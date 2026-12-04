# MainQuest — Complete End-to-End Testing Guide

Use this checklist to test every screen, role, theme, and interaction in **MainQuest** from launch to sign-out.

---

## Pre-Test Setup

1. Start the dev server:
   - `npx expo start` (or `npx expo start --tunnel` for mobile testing over cellular/5G).
2. Open the app on **Expo Go (iOS / Android)** or **Web**.
3. If testing Supabase Google Sign-In on mobile, verify **Supabase → Authentication → URL Configuration → Redirect URLs** includes:
   - `exp://**`
   - `exp://*.exp.direct/**`
   - `exp://*.*.*.*:*/**`
   - `exp://*:*/**`
   - `mainquest://**`
   - `http://localhost:8081` / `http://localhost:8082`
4. Keep **both themes** (`DEEP BLUE` and `PINK`) in mind — re-check contrast and visibility after switching themes.

---

## 1. Entry Flow & Authentication

### 1.1 Splash & Role Selection
1. Launch the app and wait for `LogoSplashScreen` to transition to `RoleSelectionScreen`.
2. Confirm both **CHILD** and **PARENT** role buttons are visible and responsive.

### 1.2 Child Sign-In (`SignInFormScreen`)
1. Tap **CHILD**.
2. Verify the form shows:
   - **SIGN IN WITH GOOGLE (GMAIL)** button at the top.
   - Manual inputs: **NAME**, **AGE**, and **CHILD NICKNAME (UNIQUE)** — **no Gmail input field** for manual Child sign-in.
3. **Validation checks**:
   - Leave **NAME** empty and tap **START QUEST** → error notice appears.
   - Enter `0` or non-numeric **AGE** → `INVALID AGE` error appears.
   - Enter any positive age (e.g. `10` or `22` — no strict 3–19 restriction) and leave **CHILD NICKNAME** empty → `NICKNAME NEEDED` error appears.
   - Enter a valid Name, Age, and unique Nickname (e.g. `pixel_kai99`) → tap **START QUEST** → enters **Child Dashboard**.
4. **Nickname uniqueness check**:
   - Log out from Child Settings, tap **CHILD** again, choose **NOT ME / CHANGE ACCOUNT** (if shown), and try signing in with the **same nickname** (`pixel_kai99`, any casing) → verify `NICKNAME TAKEN` error blocks duplicate registration.

### 1.3 Parent Sign-In & PIN Gate (`SignInFormScreen` + `RolePinModal`)
1. Log out back to `RoleSelectionScreen` and tap **PARENT**.
2. If `QuickReauthScreen` appears, tap **NOT ME / CHANGE ACCOUNT** to test fresh Parent Sign-In.
3. Verify the Parent Sign-In form shows:
   - **SIGN IN WITH GOOGLE (GMAIL)** button at the top.
   - Manual inputs: **NAME**, **CHILD'S NICKNAME (FOR PAIRING)**, and **SET 4-DIGIT PARENT PIN** — **no manual Gmail input field**.
4. **Validation checks**:
   - Leave **CHILD'S NICKNAME** empty → prompts to ask child for their nickname.
   - Enter fewer than 4 digits in **SET 4-DIGIT PARENT PIN** → `INVALID PIN` error appears.
   - Enter Name, Child's Nickname, and a 4-digit PIN (e.g. `2580`) → tap **CONTINUE** → enters **Parent Mode** directly.
5. **Returning Parent PIN Gate**:
   - Log out, tap **PARENT**, and tap **YES, IT'S ME** on `QuickReauthScreen`.
   - Verify the **PIN verification modal** (`RolePinModal`) opens over the **outside entry backdrop (`RoleSelectionScreen`)**, **NOT** over the Child Dashboard.
   - Enter a wrong 4-digit PIN → verify shake animation + `ACCESS DENIED — WRONG PIN`.
   - Enter the PIN you set (`2580`) → verify it transitions **directly to Parent Mode** without flashing the Child page first.
   - Tap **CANCEL** on the PIN modal → verify it returns to `RoleSelectionScreen`.

---

## 2. Child Mode

### 2.1 Top Resource Bar & Daily Check-In (`ChildResourceBar`, `DailyCheckInModal`)
1. Verify the top bar shows `Greeting, <Child Name>`, **Streak**, **Coins**, and **Game Minutes**.
2. Tap the **Streak** pill to open `DailyCheckInModal` and claim daily check-in XP (if not already claimed today).
3. Tap the **Coins** pill → jumps to the **REWARD** tab.
4. Tap the **Game Time** pill → jumps to the **TIMER** tab.

### 2.2 Child Dashboard (`DASH` Tab — `ChildQuestScreen`)
1. **Hero Panel & Next Step**:
   - Verify `HeroPanel` displays the child's `StudentAvatar`, level, and XP progress.
   - Tap the `NextStepCard` CTA and verify it navigates or scrolls to the suggested next action.
2. **Quest Forge (`QuestForgeCard`)**:
   - Type a homework task or attach a homework photo and generate quests.
   - Verify newly generated quests appear in `QuestLog` under their subject folder.
3. **Quest Log (`QuestLog`) & Proof Verification**:
   - Expand a subject folder (and `Overdue` folder if any overdue quests exist).
   - Tap a quest to expand it → test **Edit** (rename/change subject) and **Delete** (cancel vs confirm).
   - Attach a proof photo via **Camera** or **Photo Picker**, remove/re-stage if desired, and tap **VERIFY**.
   - Verify coins, XP, and game minutes update upon verification (overdue quests award 50% coins catch-up notice).
4. **AI Homework Mentor (`ChildQuickActions` → `TextbookNpcScreen`)**:
   - Tap the floating mentor button on `DASH`, `TIMER`, or `STORY`.
   - Send a homework question or textbook photo and verify readable contrast in both `DEEP BLUE` and `PINK` themes.

### 2.3 Focus Shield (`TIMER` Tab — `PomodoroShieldView`)
1. Switch to the **TIMER** tab.
2. Test preset durations and the **Custom** timer (confirm it supports values from **1 second** up to **3 hours**).
3. Start, pause, and reset the timer; verify countdown ticks smoothly and completion sound/alert fires at `00:00`.

### 2.4 Story Map (`STORY` Tab — `StoryNavigator`)
1. Switch to the **STORY** tab (`ChooseMapScreen`).
2. Enter a subject map (`SubjectRoadmapScreen`).
3. Upload new study material to create a custom subject, then tap its **3-dots menu** (top right) to test **Rename** and **Delete**.
4. Walk the avatar using the joystick/controls (`ChapterBuildingScreen`) into a chapter stage and complete a **Boss Battle** (`BossBattleScreen`).
5. Verify cleared stage rewards (coins) are added to the child's balance.

### 2.5 Reward Store & Custom Reward Requests (`REWARD` Tab — `ChildRewardStoreScreen`)
1. Switch to the **REWARD** tab.
2. **Redeem existing reward**:
   - On an affordable reward, tap **REDEEM** → confirm in `PixelConfirmModal` → verify coin balance deducts (and game minutes increase for `playtime` rewards).
   - On an unaffordable reward, verify button shows `NEED X MORE` and is disabled.
3. **Customise My Reward**:
   - Enter **REWARD NAME** (e.g. `Ice Cream`).
   - Toggle between **REAL-WORLD** and **GAME TIME** (when `GAME TIME` is selected, verify **GAME MINS** input appears).
   - Enter **SUGGESTED COINS** (e.g. `35`) and tap **REQUEST APPROVAL**.
   - Verify `REQUEST SENT!` notice appears and the new request appears under **MY REQUESTS** with a `PENDING` badge.

### 2.6 Adventure Log & Failed Quest Redirect (`LOGS` Tab — `ChildLogsScreen`)
1. Switch to the **LOGS** tab.
2. Verify **COINS EARNED** and **BOSSES CLEARED** counters match progress.
3. Verify verified quests are grouped by day (`TODAY`, `YESTERDAY`, `MM-DD`).
4. On any quest with long AI feedback, tap `▸ MORE` / `▾ LESS` to expand/collapse.
5. **Failed Quests redirect**:
   - If any quest has status `rejected` under **FAILED QUESTS**, tap the card (`VIEW ON DASHBOARD ▸`).
   - Verify it switches to the **DASH** tab, scrolls to `QuestLog`, and automatically expands that failed quest's folder and card.

### 2.7 Child Settings & Outfit Shop (`SETTINGS` Tab — `ChildSettingsScreen`, `AvatarCustomizerModal`)
1. Switch to the **SETTINGS** tab.
2. Toggle **GIRL** / **BOY** avatar gender and confirm preview updates.
3. Tap **OUTFIT SHOP** (`AvatarCustomizerModal`):
   - Tap through all 9 outfits and verify every character's **face is centered** horizontally inside the preview frame.
   - Tap an owned outfit → equips immediately.
   - Tap a locked affordable outfit → tap **UNLOCK** → confirm → coins deduct and outfit equips.
   - Tap a locked unaffordable outfit → tap **Need X more** → verify the dialog offers **DO QUESTS (DASHBOARD)**, **GO TO STORY**, and **CANCEL**; test both redirects.
4. **Theme Switcher (`ThemePickerSlot`)**:
   - Switch between **DEEP BLUE** and **PINK** and verify all Child screens remain legible.
5. Tap **LOG OUT** → returns to `RoleSelectionScreen`.

---

## 3. Parent Mode

Enter Parent Mode via `RoleSelectionScreen` → **PARENT** (and PIN verification if prompted).

### 3.1 Parent Dash (`DASH` Tab — `MonitorSection`)
1. **Top Child Status Overview Bar**:
   - Verify it displays the **child's `StudentAvatar`**, the **child's name** (never the parent's name), Level, verified quest count, Coins, and Streak.
2. **Today's Monitor**:
   - Verify `GAMING TODAY` / `TRACKED GAMING TODAY`, `EARNED ALLOWANCE`, usage bar, and game app logs render cleanly.
3. **Quests List & Quick Filters**:
   - Test the 3 filter chips: **ALL**, **WITH PROOF**, and **OVERDUE**.
   - Confirm each quest row displays subject, coin/time reward, and **date** (`YYYY-MM-DD`).
   - Tap a quest with a **VIEW** badge → opens `HOMEWORK PROOF` detail modal with proof image and AI feedback.
   - Switch to **PINK** theme and confirm the `VIEW` badge text is clearly readable.

### 3.2 Parent Summary (`SUM` Tab — `SummarySection`)
1. Switch to the **SUM** tab.
2. Toggle **7 DAYS** and **30 DAYS**.
3. Check **ON TRACK / NEEDS ATTENTION** banner, 2×2 KPI cards (`QUESTS DONE`, `AVG GAMING`, `OVERTIME`, `DISCIPLINE`), and **HOMEWORK COMPLETION** bar.
4. Check `DAILY PLAYTIME` `PixelBarChart` in **DEEP BLUE** theme:
   - Confirm both playtime values (`Xm`) and date labels under every bar (including red overtime bars) are clearly visible.
5. Tap **▾ DAILY LOG** / **▴ HIDE LOG** and verify daily rows render with readable contrast.
6. **Overtime tally check**:
   - Go to Parent Settings, change **Daily Game Limit** (e.g. from default `60m` to `30m`), return to **SUM**, and confirm `OVERTIME` count, red chart bars, and `DAILY LOG` highlights all match `playtime_mins > currentLimit`.

### 3.3 Parent Rewards (`REWARD` Tab — `RewardsSection`)
1. Switch to the **REWARD** tab.
2. **Child Reward Requests**:
   - Find the pending request submitted in Section 2.5.
   - Edit **APPROVE AT (COINS)** (e.g. change `35` to `50`) and tap **APPROVE** → verify it disappears from pending, appears in `CUSTOM REWARD RULES` at `50` coins, and shows `APPROVED` in Child's `MY REQUESTS` + appears in Child's `REWARD STORE`.
   - Submit another request from Child Mode and tap **REJECT** → verify Child sees `REJECTED`.
3. **Edit / Remove Reward Rule**:
   - Tap **EDIT / REMOVE** on an active rule in `CUSTOM REWARD RULES`.
   - Change **COIN COST** and tap **SAVE COINS** → verify updated price shows immediately.
   - Tap **EDIT / REMOVE** → tap **REMOVE RULE** → verify confirmation prompt (`REMOVE REWARD?`) opens inside the modal.
   - Tap **CANCEL** → rule remains untouched.
   - Repeat **REMOVE RULE** → tap **CONFIRM REMOVE** → verify rule disappears immediately **with no extra `RULE REMOVED` popup**, and stays gone after pull-to-refresh or switching tabs.
4. **Add New Rule & Recent Redemptions**:
   - Fill `REWARD NAME`, `COST (COINS)`, optional `BONUS GAME MINUTES`, and tap **ADD REWARD RULE** → verify it appears in active rules and Child Reward Store.
   - Verify `RECENT REDEMPTIONS` lists redeemed items with date and coin cost.

### 3.4 Parent Guides (`GUIDES` Tab — `GuidesSection`)
1. Switch to the **GUIDES** tab.
2. Verify the **3:1 pixel art banner** (`parentGuidesBanner.jpg`) fills 100% of the card width cleanly with the full illustration visible.
3. Verify category badges and study titles are clearly legible in both **DEEP BLUE** and **PINK** themes.
4. Tap any study card → verify full findings, parent action steps, and source link modal open properly.

### 3.5 Parent Settings (`SETTINGS` Tab — `ParentDashboardScreen`)
1. Switch to the **SETTINGS** tab.
2. Verify `MANAGED CHILD PROFILE` shows the child's name.
3. Adjust **Daily Limit** (`DailyLimitControl`) and verify it persists.
4. **Change Parent PIN**:
   - Verify Settings initially shows only the **CHANGE NEW PIN** button (no inline PIN inputs).
   - Tap **CHANGE NEW PIN** → opens the dedicated **CHANGE PARENT PIN** view with `◂ BACK TO SETTINGS`, **ENTER CURRENT PIN**, **ENTER NEW PIN**, and **UPDATE PIN** at the bottom.
   - Enter an incorrect current PIN → verify `WRONG CURRENT PIN` error.
   - Enter the correct current PIN + a new 4-digit PIN (e.g. `4321`) → tap **UPDATE PIN** → returns to Settings; log out and verify the new PIN (`4321`) unlocks Parent Mode.
5. **Theme Picker (`ThemePickerSlot`)**:
   - Switch between **DEEP BLUE** and **PINK** and verify Parent Mode updates immediately.
6. Tap **LOG OUT** → returns to `RoleSelectionScreen`.
