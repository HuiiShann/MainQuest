# MainQuest Testing Checklist

## Tested ✅
- Clear info ✅
- AI snap list saves directly into the folder and syncs to the parent ✅
- Photo proof AI (verify ✅ & not verify ✅)
- AI chatbot ✅
- Story add notes function: PDF ✅ snap ✅ photo ✅
- Sync game time + game names ✅
- Guardian summary top games ✅
- Pairing system ✅
- Different Gmail = different account ✅
- 2 children keep separate data ✅
- Average bar chart updates ✅
- Parent summary top card ✅
- Wizard UI and chatbot size ✅
- Kid's dashboard updates after the guardian changes game time ✅
- Changing device via Gmail (already checked in): check-in red dot clears ✅
- Child uploads 2 photos, parent can check both ✅
- Allowed 23 min, played 5 min: countdown updates ✅
- Game lock (time used up, outside play hours, check-in first) ✅
- Notification for remaining game time ✅
- Outfit sprites on story map, boss battle, win/lose scenes ✅
- Boss win gives coins + game minutes ✅
- Focus Shield: rounds + breaks switch automatically ✅
- Focus Shield: ambient sounds (rain / piano / classical) ✅
- Focus Shield: countdown survives closing and reopening the app ✅
- Focus Shield: reward on completion ✅
- Focus Shield: keep screen on ✅
- Reward store: request → parent approve / reject → coins ✅
- Daily check-in streak ✅
- Logs screen ✅
- Textbook NPC ✅
- Guides and Monitor tabs ✅
- PIN: wrong PIN, role switch, re-auth ✅
- Log out / log in, demo mode in and out ✅
- Offline then back online ✅
- Notification permission denied ✅

## Bugs found ❗ → fixed in code, needs retest 🔁
- 🔁 Story notes: pasting very long text — the notes box now stays 200px tall and scrolls (it used to grow and push the buttons off the sheet). Up to 120,000 characters.
- 🔁 Guardian setting: daily limit pill/edit page showed the default 60 min — now reads the same value as the dashboard. Root cause: the cloud pairing list dropped the child's Gmail, so the first child wasn't recognised as the primary child.
- 🔁 Focus Shield notification — new Android notification channel that is allowed through Do Not Disturb, plus exact-alarm permission so it fires on time. Needs a new Android build.
- 🔁 Guardian summary 30-day bar chart: dates now show as "28 Nov" every 5 days + the last day, instead of 30 truncated labels.
- 🔁 Boss battle: rewards are paid only on the first win; replays show "Reward already claimed for this boss".
- 🔁 Change PIN: the current PIN is checked against the PIN that unlocks Guardian mode; the new PIN is saved to the account too (next login uses it).
- 🔁 UI/UX: "BACK TO SETTINGS" moved above the card (daily limit + change PIN sub-pages).
- 🔁 Pairing: child scans the parent's QR → the parent's phone now picks it up within ~5 s (it only checked on opening Settings before).
- 🔁 Unpair: the child's phone now follows the cloud list, so the guardian disappears after they unpair (within ~5 s on the child's Settings tab).

## Round 2 fixes → needs retest 🔁
- 🔁 Today monitor: "NO REPORT FOR xx MIN" box has a full yellow frame + light yellow fill.
- 🔁 Sign-in: two buttons — NEW (sign up) / EXISTING (sign in). Sign up with an email that already has an account → popup, then moves to Existing (name is not overwritten). "Number of children" removed.
- 🔁 Guardian Settings → tap a paired child → that child becomes the selected child.
- 🔁 Names keep the user's own casing (child + guardian).
- 🔁 Change PIN (e.g. 8888 → 6666) works; log out / in uses the new PIN.
- 🔁 Hero renames nickname → guardian sees the new name; guardian renames → child sees it.
- 🔁 Focus Shield: break / round notifications arrive with the app in the background (auto DND removed).
- 🔁 Overdue: a quest not done by 23:59 the same day = overdue (50% coins, no game minutes). No future due dates.
- 🔁 Summary: Top games follow 7d / 30d; Daily log has an explanation line.
- 🔁 Rewards: "Reward requests from child" → approve adds it to "Reward shop"; "Add a reward" is its own card.
- 🔁 Snap list: "From gallery" button next to camera.
- 🔁 Logs: Cleared NPC stages shows 3, rest behind "Show all".
- 🔁 Ask mentor button gently floats.
- 🔁 Need more coins: "DO QUESTS" / "GO TO STORY" same casing.
- 🔁 Story paste-notes sheets: shorter notes box, sheet scrolls so buttons stay reachable with the keyboard open.
- 🔁 "Use game time" button removed. TIMER tab only shows YOU CAN PLAY TODAY, which goes down by itself while games are played (Android, Usage Access on). Next step card says "See game time".
- 🔁 Demo matches real: SAMPLE DATA box is yellow; demo Top games follow 7d / 30d; demo quests are all due the day they were made.
- 🔁 Demo never touches the real account: rename guardian / change PIN inside the demo, leave the demo, the real login (name + PIN) is unchanged.

## Notes
- Parent quest board is view-only by design: tap a quest to see its proof and AI feedback (quests are created on the child's side).
- Focus Shield no longer turns on Do Not Disturb (it was blocking break notifications).
