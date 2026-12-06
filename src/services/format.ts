/**
 * Display helpers shared by Child and Parent Mode so the same value reads
 * the same everywhere.
 */

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "lee" → "Lee", "little bro" → "Little Bro". Leaves inner capitals alone ("McKay"). */
export function displayName(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/(^|\s)(\p{Ll})/gu, (_m, space: string, ch: string) => space + ch.toUpperCase());
}

/**
 * Format an ISO timestamp or YYYY-MM-DD date string as "MMM DD"
 * (e.g. "Dec 02"). Returns "" when missing or invalid.
 */
export function formatQuestDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  return `${SHORT_MONTHS[d.getMonth()]} ${dd}`;
}

/**
 * Resolve the ISO timestamp when a verified quest was completed:
 * 1. Explicit `verified_at` recorded on verification.
 * 2. Timestamp embedded in the uploaded Supabase proof URL (`.../<questId>-<epochMs>.<ext>`),
 *    so Parent devices show the exact done date even without a extra DB column.
 * 3. Fallback to `created_at` for older records without either.
 */
export function getQuestDoneIso(quest: {
  verified_at?: string | null;
  proof_image_url?: string | null;
  created_at: string;
}): string {
  if (quest.verified_at) {
    const parsed = new Date(quest.verified_at);
    if (!Number.isNaN(parsed.getTime())) return quest.verified_at;
  }
  if (quest.proof_image_url) {
    const match = /-(\d{13})\.[a-z0-9]+(?:\?|$)/i.exec(quest.proof_image_url);
    if (match) {
      const ms = Number(match[1]);
      // Sanity range: 2020-01-01 to 2100-01-01.
      if (ms >= 1577836800000 && ms <= 4102444800000) {
        return new Date(ms).toISOString();
      }
    }
  }
  return quest.created_at;
}

const KNOWN_GAME_NAMES: Record<string, string> = {
  'com.roblox.client': 'Roblox',
  'com.mobile.legends': 'Mobile Legends: Bang Bang',
  'com.mojang.minecraftpe': 'Minecraft',
  'com.supercell.clashofclans': 'Clash of Clans',
  'com.supercell.clashroyale': 'Clash Royale',
  'com.supercell.brawlstars': 'Brawl Stars',
  'com.supercell.hayday': 'Hay Day',
  'com.supercell.boombeach': 'Boom Beach',
  'com.supercell.squad': 'Squad Busters',
  'com.miHoYo.GenshinImpact': 'Genshin Impact',
  'com.HoYoverse.hkrpgoversea': 'Honkai: Star Rail',
  'com.HoYoverse.Nap': 'Zenless Zone Zero',
  'com.tencent.ig': 'PUBG Mobile',
  'com.pubg.imobile': 'Battlegrounds Mobile India',
  'com.rekoo.pubgm': 'PUBG Mobile',
  'com.garena.game.codm': 'Call of Duty: Mobile',
  'com.activision.callofduty.shooter': 'Call of Duty: Mobile',
  'com.dts.freefireth': 'Free Fire',
  'com.dts.freefiremax': 'Free Fire MAX',
  'com.riotgames.league.wildrift': 'League of Legends: Wild Rift',
  'com.levelinfinite.sgameGlobal': 'Honor of Kings',
  'com.garena.game.kgvn': 'Arena of Valor',
  'com.ngame.allstar.eu': 'Arena of Valor',
  'jp.pokemon.pokemonunite': 'Pokemon UNITE',
  'com.nianticlabs.pokemongo': 'Pokemon GO',
  'com.innersloth.spacemafia': 'Among Us',
  'com.kitkagames.fallbuddies': 'Stumble Guys',
  'com.miniclip.eightballpool': '8 Ball Pool',
  'com.ea.gp.fifamobile': 'EA SPORTS FC Mobile',
  'jp.konami.pesam': 'eFootball',
  'com.gameloft.android.ANMP.GloftA9HM': 'Asphalt Legends Unite',
  'com.chess': 'Chess',
  'com.ludo.king': 'Ludo King',
  'com.netease.idv.googleplay': 'Identity V',
  'com.netease.partyglobal': 'Eggy Party',
  'com.nintendo.zara': 'Super Mario Run',
  'com.king.candycrushsaga': 'Candy Crush Saga',
  'com.king.candycrushsodasaga': 'Candy Crush Soda Saga',
  'com.king.candycrushfriends': 'Candy Crush Friends Saga',
  'com.king.candycrushjellysaga': 'Candy Crush Jelly Saga',
  'com.king.farmheroessaga': 'Farm Heroes Saga',
  'com.king.petrescuesaga': 'Pet Rescue Saga',
  'com.block.juggle': 'Block Blast!',
  'com.dreamgames.royalmatch': 'Royal Match',
  'com.kiloo.subwaysurf': 'Subway Surfers',
  'com.imangi.templerun': 'Temple Run',
  'com.imangi.templerun2': 'Temple Run 2',
  'com.ea.game.pvzfree_row': 'Plants vs. Zombies',
  'com.ea.game.pvz2_row': 'Plants vs. Zombies 2',
  'com.robtopx.geometryjump': 'Geometry Dash',
  'com.robtopx.geometryjumplite': 'Geometry Dash Lite',
  'com.rovio.baba': 'Angry Birds 2',
  'com.rovio.angrybirds': 'Angry Birds',
  'com.fingersoft.hillclimb': 'Hill Climb Racing',
  'com.fingersoft.hcr2': 'Hill Climb Racing 2',
  'com.halfbrick.fruitninjafree': 'Fruit Ninja',
  'com.halfbrick.jetpackjoyride': 'Jetpack Joyride',
  'com.zeptolab.ctr.ads': 'Cut the Rope',
  'com.playrix.homescapes': 'Homescapes',
  'com.playrix.gardenscapes': 'Gardenscapes',
  'com.playrix.township': 'Township',
  'com.outfit7.mytalkingtomfree': 'My Talking Tom',
  'com.outfit7.mytalkingtom2': 'My Talking Tom 2',
  'com.outfit7.mytalkingangelafree': 'My Talking Angela',
  'me.pou.app': 'Pou',
  'com.tripledot.woodoku': 'Woodoku',
  'com.yodo1.crossyroad': 'Crossy Road',
  'com.nekki.shadowfight': 'Shadow Fight 2',
  'com.noodlecake.altosodyssey': "Alto's Odyssey",
  'com.ustwo.monumentvalley': 'Monument Valley',
  'com.ninjakiwi.bloonstd6': 'Bloons TD 6',
  'com.and.games505.TerrariaPaid': 'Terraria',
  'com.chucklefish.stardewvalley': 'Stardew Valley',
  'air.com.lunime.gachalife': 'Gacha Life',
  'air.com.lunime.gachaclub': 'Gacha Club',
  'com.sega.sonicdash': 'Sonic Dash',
  'com.fgol.HungrySharkEvolution': 'Hungry Shark Evolution',
};

const PACKAGE_ID_RE = /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/;

/**
 * Clean up an Android game's display name: strips control/garbage symbols and
 * turns raw reverse-DNS package IDs (like `com.supercell.clashofclans`) into
 * clean complete titles (like `Clash of Clans`).
 */
export function formatGameAppName(appName: string | null | undefined, appPackage?: string | null): string {
  const clean = (appName ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F\uFFFD\u200B-\u200F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const pkg = (appPackage ?? (PACKAGE_ID_RE.test(clean) ? clean : '')).trim();
  const known = KNOWN_GAME_NAMES[pkg] ?? KNOWN_GAME_NAMES[clean];

  if (clean && !PACKAGE_ID_RE.test(clean)) {
    return clean;
  }
  if (known) return known;

  const source = pkg || clean;
  if (!source) return 'Game';
  const lastSeg = source.split('.').filter(Boolean).pop() ?? source;
  const spaced = lastSeg
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  if (!spaced) return source;
  return spaced.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

/** A quest's proof_image_url may hold several photo URLs joined by newlines. */
export function splitProofUrls(value?: string | null): string[] {
  return (value ?? '').split('\n').map((u) => u.trim()).filter(Boolean);
}
