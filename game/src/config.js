// Gobblewood Escape — tuning constants. Every number here was chosen from the
// real controller: jump height, run speed and hazard gaps are measured in the
// headless test (tools/sim-test.mjs), never guessed.
export const VIEW = { width: 1280, height: 720 };
export const GROUND_Y = 620;
export const PX_PER_M = 55; // 1 metre of run = 55 px on screen
export const STEP = 1 / 60;
export const GOAL_M = 1500;
export const LIVES = 3;
export const BEST_KEY = 'gobblewood-escape-best';

// The turkey. Jump velocity gives ~200 px of height — about 2.6 turkey-heights,
// enough to clear the tallest fence (110 px) with room to spare.
export const PLAYER = {
  x: 300,
  width: 64,
  height: 76,
  slideHeight: 40,
  jumpV: -980,
  gravity: 2400,
  coyote: 0.1,
  buffer: 0.12,
  slideTime: 0.55,
};

// Speed in m/s: starts gentle, rises 0.35 per 100 m, caps at 11 m/s.
export const SPEED = { start: 6.5, per100m: 0.35, max: 11 };

// The farmer: starts 30 m behind. A hit costs 12 m of ground; the gap recovers
// 1 m/s after 4 s without a hit, up to 30 m. Hiding in a haystack recovers
// 3 m/s immediately. Gap <= 0 means caught.
export const FARMER = { startGap: 30, hitCost: 12, recoverAfter: 4, recoverRate: 1, maxGap: 30, hideRecoverRate: 3 };

// HIDE: hold down near a hide-stack to duck inside. The world freezes while
// hidden; the gap recovers fast, but no distance is gained.
export const HIDE = {
  width: 130, height: 100,
  maxTime: 3.0, // forced out after this long
  exitInvuln: 0.5, // every exit grants this much invulnerability
  reentryCooldown: 1.0, // no re-hiding for this long after any exit
  promptRange: 150, // "HOLD ↓ TO HIDE" shows within this many px
  reachPx: 90, // bot/script "within reach": trigger left edge this far ahead
  triggerPad: 12, // trigger zone = stack box inflated by this on all sides
};

// Hide-stack spawner (Barn phase only): first stack at 680 m, then every
// 90–130 m of distance (seeded), none after 980 m.
export const HIDE_STACKS = { firstAt: 680, spacingMin: 90, spacingMax: 130, lastAt: 980 };

// Hazards. `gap` is the minimum clear run-up (seconds of travel) the spawner
// must leave after one of this kind — no unpassable walls, ever.
export const HAZARDS = {
  fence: { width: 46, height: 110, gap: 1.05, clear: 'jump' },
  hay: { width: 84, height: 64, gap: 1.0, clear: 'jump' },
  oven: { width: 120, height: 96, gap: 1.2, clear: 'jump' },
  knife: { width: 54, height: 120, gap: 1.1, clear: 'slide' }, // blade hangs at head height: slide under it
};

export const PICKUPS = {
  corn: { width: 34, height: 44, score: 10 },
  pumpkin: { width: 52, height: 48, score: 25 },
};

// Four phases of one run: what spawns, and how dense. Phase 1 teaches the
// jump; phase 2 adds knives and ovens; phase 3 (The Barn) is haystack-dense
// and introduces hiding; phase 4 combines everything, fastest.
export const PHASES = [
  { name: 'Farmyard', from: 0, to: 300, hazards: ['fence', 'hay'], density: 1.0 },
  { name: 'Cornfield', from: 300, to: 650, hazards: ['fence', 'hay', 'oven', 'knife'], density: 1.25 },
  { name: 'The Barn', from: 650, to: 1000, hazards: ['fence', 'hay', 'oven', 'knife'], density: 1.25 },
  { name: 'Forest Edge', from: 1000, to: GOAL_M, hazards: ['fence', 'hay', 'oven', 'knife'], density: 1.55 },
];

export const SCORE = { perMetre: 1, escapeBonus: 500 };
