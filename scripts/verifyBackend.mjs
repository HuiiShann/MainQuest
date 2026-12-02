#!/usr/bin/env node
/**
 * verifyBackend — smoke-tests the MainQuest Supabase backend using the
 * anon key from .env. Checks:
 *   (a) connection / auth
 *   (b) all 6 tables readable
 *   (c) sync_playtime_usage + get_parent_analytics + verify_parent_pin RPCs
 *   (d) homework-proofs storage bucket reachable (public upload + read)
 *
 * Run:  node scripts/verifyBackend.mjs
 * Exit code 0 = all green, 1 = at least one check failed.
 * The playtime RPC test deducts 1 minute then credits it back.
 */

import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

// --- tiny .env parser (no dotenv dependency) -------------------------------
function loadEnv() {
  try {
    const envPath = new URL('../.env', import.meta.url);
    const raw = readFileSync(envPath, 'utf8');
    if (process.env.VERIFY_DEBUG) {
      console.log(`[debug] reading ${envPath.pathname} (${raw.length} bytes)`);
    }
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
      }
    }
  } catch (err) {
    if (process.env.VERIFY_DEBUG) console.log(`[debug] .env read failed: ${err.code} — ${err.message}`);
    // no .env — fall back to whatever is already in the environment
  }
}
loadEnv();

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const DEMO_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
}

// --- (a) connection ---------------------------------------------------------
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('❌ Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

try {
  const { error } = await supabase.from('profiles').select('id').limit(1);
  record('Connection + auth', !error, error ? error.message : 'reachable with anon key');
} catch (err) {
  record('Connection + auth', false, err.message);
  process.exit(1);
}

// --- (b) all 6 tables ---------------------------------------------------------
const TABLES = ['profiles', 'quests', 'npc_chapters', 'playtime_logs', 'reward_rules', 'expert_articles'];
for (const table of TABLES) {
  try {
    const { error } = await supabase.from(table).select('*').limit(1);
    record(`Table "${table}"`, !error, error ? error.message : 'readable');
  } catch (err) {
    record(`Table "${table}"`, false, err.message);
  }
}

// --- (c1) sync_playtime_usage RPC (deduct 1, then credit 1 back) -------------
let playtimeOk = false;
try {
  const { data, error } = await supabase.rpc('sync_playtime_usage', {
    p_profile_id: DEMO_PROFILE_ID,
    p_app_package: 'com.verify.script',
    p_app_name: 'Verify Script',
    p_duration_mins: 1,
  });
  if (error) {
    record('RPC sync_playtime_usage', false, error.message);
  } else {
    const row = Array.isArray(data) ? data[0] : data;
    const remaining = row?.remaining_game_mins;
    if (typeof remaining === 'number') {
      playtimeOk = true;
      record('RPC sync_playtime_usage', true, `remaining=${remaining}, is_overtime=${row.is_overtime}, should_lock=${row.should_lock}`);
      // Credit the deducted minute back (direct update keeps the math clean).
      const { error: revertError } = await supabase
        .from('profiles')
        .update({ unlocked_playtime_mins: remaining + 1 })
        .eq('id', DEMO_PROFILE_ID);
      if (revertError) {
        console.log(`   ⚠️ could not credit the test minute back: ${revertError.message}`);
      }
    } else {
      record('RPC sync_playtime_usage', false, `unexpected payload: ${JSON.stringify(row)}`);
    }
  }
} catch (err) {
  record('RPC sync_playtime_usage', false, err.message);
}
if (!playtimeOk) {
  console.log('   ⚠️ skipped the revert credit because the RPC call itself failed');
}

// --- (c2) get_parent_analytics RPC (7-day and 30-day) -------------------------
for (const days of [7, 30]) {
  try {
    const { data, error } = await supabase.rpc('get_parent_analytics', {
      p_profile_id: DEMO_PROFILE_ID,
      p_days: days,
    });
    if (error) {
      record(`RPC get_parent_analytics (${days}d)`, false, error.message);
    } else {
      const rows = Array.isArray(data) ? data : [data];
      const playtime = rows.reduce((sum, r) => sum + Number(r.playtime_mins ?? 0), 0);
      const quests = rows.reduce((sum, r) => sum + Number(r.quests_total ?? 0), 0);
      record(`RPC get_parent_analytics (${days}d)`, rows.length > 0, `${rows.length} day rows, ${quests} quests, ${playtime} playtime min`);
    }
  } catch (err) {
    record(`RPC get_parent_analytics (${days}d)`, false, err.message);
  }
}

// --- (c3) verify_parent_pin RPC ----------------------------------------------
try {
  const { data, error } = await supabase.rpc('verify_parent_pin', {
    p_profile_id: DEMO_PROFILE_ID,
    p_pin: '0000-surely-wrong',
  });
  const wrong = Array.isArray(data) ? data[0] : data;
  const wrongOk = !error && wrong === false;
  record('RPC verify_parent_pin (wrong PIN rejected)', wrongOk, error ? error.message : `returned ${wrong}`);
} catch (err) {
  record('RPC verify_parent_pin (wrong PIN rejected)', false, err.message);
}

// --- (d) homework-proofs bucket ------------------------------------------------
try {
  const path = `${DEMO_PROFILE_ID}/verify-${randomUUID()}.txt`;
  const bytes = new Blob(['MainQuest backend verification'], { type: 'text/plain' });
  const { error: uploadError } = await supabase.storage
    .from('homework-proofs')
    .upload(path, bytes, { contentType: 'text/plain', upsert: true });
  if (uploadError) {
    record('Storage "homework-proofs" upload', false, uploadError.message);
  } else {
    const { data } = supabase.storage.from('homework-proofs').getPublicUrl(path);
    const res = await fetch(data.publicUrl);
    record('Storage "homework-proofs" upload+public read', res.ok, `HTTP ${res.status} — ${data.publicUrl}`);
    // Clean up the probe object.
    await supabase.storage.from('homework-proofs').remove([path]);
  }
} catch (err) {
  record('Storage "homework-proofs"', false, err.message);
}

// --- summary -------------------------------------------------------------------
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${failed === 0 ? '🎉 ALL CHECKS PASSED' : `💥 ${failed}/${results.length} CHECKS FAILED`}`);
process.exit(failed === 0 ? 0 : 1);
