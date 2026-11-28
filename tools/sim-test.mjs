// Gobblewood Escape — headless physics/rules test. No browser: imports the
// sim (game/src/world.js) directly and proves the rules. Exit 0 = all pass.
// Usage: node tools/sim-test.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_WIN } from '../game/src/world.js';
import { drive } from '../game/src/shots.js';
import { GROUND_Y, PLAYER, STEP, GOAL_M } from '../game/src/config.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

function freshWorld(seed = 1) {
  return createWorld(createRandom(seed));
}

// 1. A jump clears a fence.
{
  const w = freshWorld(7);
  w.state.hazards.push({ kind: 'fence', x: PLAYER.x + 300, width: 46, height: 110, hit: false });
  let hit = false;
  let jumped = false;
  let holdingJump = false;
  let airborne = false;
  for (let i = 0; i < 240; i += 1) {
    const fence = w.state.hazards[0];
    const dist = fence ? fence.x - PLAYER.x : 9999;
    // The safe jump window opens ~0.39 s before the fence arrives
    // (110 px out at start speed) — jumping at 190 px lands on the fence.
    const jumpNow = dist < 115 && !jumped;
    if (jumpNow) {
      jumped = true;
      holdingJump = true;
    }
    const e = w.step(STEP, { jumpPressed: jumpNow, jumpHeld: holdingJump, slideHeld: false }, false);
    // Hold the jump through the whole arc; release only once landed again.
    if (!w.state.turkey.grounded) airborne = true;
    else if (airborne) {
      airborne = false;
      holdingJump = false;
    }
    if (e & EVENT_HIT) hit = true;
  }
  check('jump clears a fence', !hit && jumped, `hit=${hit} jumped=${jumped}`);
}

// 2. Standing under a knife costs a life and 12 m of farmer gap.
{
  const w = freshWorld(7);
  const livesBefore = w.state.lives;
  const gapBefore = w.state.gap;
  w.state.hazards.push({ kind: 'knife', x: PLAYER.x + 120, width: 54, height: 120, hit: false });
  let hit = false;
  for (let i = 0; i < 120 && !hit; i += 1) {
    const e = w.step(STEP, {}, false);
    if (e & EVENT_HIT) hit = true;
  }
  check('knife hit costs 1 life', hit && w.state.lives === livesBefore - 1, `lives=${w.state.lives}`);
  check('knife hit costs 12 m of gap', hit && Math.abs(w.state.gap - (gapBefore - 12)) < 0.01, `gap=${w.state.gap}`);
}

// 3. Sliding under a knife is safe.
{
  const w = freshWorld(7);
  w.state.hazards.push({ kind: 'knife', x: PLAYER.x + 260, width: 54, height: 120, hit: false });
  let hit = false;
  for (let i = 0; i < 240; i += 1) {
    const e = w.step(STEP, { slideHeld: true }, false);
    if (e & EVENT_HIT) hit = true;
  }
  check('slide passes under a knife', !hit, `hit=${hit}`);
}

// 4. Three hits = caught (waiting out the post-hit invulnerability between
// planted hits, the way a real run spaces them).
{
  const w = freshWorld(7);
  let over = false;
  let hits = 0;
  for (let h = 0; h < 3; h += 1) {
    while (w.state.invulnT > 0 && !w.state.over) w.step(STEP, {}, false);
    w.state.hazards.push({ kind: 'fence', x: PLAYER.x + 60, width: 46, height: 110, hit: false });
    for (let i = 0; i < 30; i += 1) {
      const e = w.step(STEP, {}, false);
      if (e & EVENT_HIT) hits += 1;
      if (e & EVENT_OVER) over = true;
      if (over) break;
    }
    w.state.hazards = [];
  }
  check('3 hits = caught', over && w.state.over && w.state.lives === 0 && hits === 3, `over=${over} lives=${w.state.lives} hits=${hits}`);
}

// 5. A perfect autopilot run reaches 1,500 m and escapes.
{
  const w = freshWorld(1);
  const events = drive(w, 240, 0.9);
  check('autopilot escapes (1,500 m)', (events & EVENT_WIN) !== 0 && w.state.won && w.state.distance >= 1500, `distance=${w.state.distance.toFixed(1)} won=${w.state.won} lives=${w.state.lives} score=${w.state.score}`);
}

// 6. A hurried autopilot (0.35 s reaction delay) gets caught — the end shot
// is a real scene: its jumps land after the safe window has closed.
{
  const w = freshWorld(1);
  const events = drive(w, 600, 0.25, { delaySteps: 21, noHide: true });
  check('hurried autopilot (0.35 s delay) gets caught', (events & EVENT_OVER) !== 0 && w.state.over, `distance=${w.state.distance.toFixed(1)} over=${w.state.over}`);
}

// 7. Determinism: same seed + same inputs = same world.
{
  const run = () => {
    const w = freshWorld(42);
    const inputs = [];
    for (let i = 0; i < 3600; i += 1) {
      const input = { jumpPressed: i === 300 || i === 900, jumpHeld: i >= 300 && i < 312, slideHeld: i >= 1500 && i < 1533 };
      inputs.push(input);
      w.step(STEP, input, false);
      if (w.state.over || w.state.won) break;
    }
    return { d: w.state.distance, s: w.state.score, l: w.state.lives, g: w.state.gap };
  };
  const a = run();
  const b = run();
  check('deterministic (same seed, same inputs)', JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
}

// 8. Jump height is ~200 px (2.6 turkey-heights, clears the 110 px fence).
{
  const w = freshWorld(7);
  w.step(STEP, { jumpPressed: true, jumpHeld: true }, false);
  let minY = w.state.turkey.y;
  for (let i = 0; i < 120; i += 1) {
    w.step(STEP, { jumpHeld: true }, false);
    minY = Math.min(minY, w.state.turkey.y);
  }
  const height = GROUND_Y - PLAYER.height - minY;
  check('jump height ~200 px', height > 180 && height < 220, `height=${height.toFixed(1)}`);
}

// 9. The spawner never makes an unpassable wall: consecutive hazards are
// always at least 0.95 s of travel apart.
{
  const w = freshWorld(3);
  let minGapS = Infinity;
  let prevXs = [];
  for (let i = 0; i < 3600; i += 1) {
    const e = drive.length ? 0 : 0;
    void e;
    // Step with the good autopilot by reusing drive in chunks is awkward here;
    // instead step with no input and watch spawn gaps directly.
    w.step(STEP, {}, false);
    const xs = w.state.hazards.map((h) => h.x).sort((a, b) => a - b);
    for (let k = 1; k < xs.length; k += 1) {
      const gapPx = xs[k] - xs[k - 1];
      if (gapPx < 400) minGapS = Math.min(minGapS, gapPx / w.speedPx());
    }
    prevXs = xs;
    if (w.state.over || w.state.won) break;
  }
  void prevXs;
  check('spawner min gap >= 0.95 s of travel', minGapS >= 0.95, `minGapS=${minGapS.toFixed(2)}`);
}

// 10. Score grows with distance and corn pays 10.
{
  const w = freshWorld(7);
  w.state.pickups.push({ kind: 'corn', x: PLAYER.x + 40, y: GROUND_Y - 44, taken: false });
  const before = w.state.pickupScore;
  for (let i = 0; i < 120; i += 1) w.step(STEP, {}, false);
  check('corn pickup pays 10', w.state.pickupScore === before + 10, `pickupScore=${w.state.pickupScore}`);
  check('score grows with distance', w.state.score > 0 && w.state.distance > 5, `score=${w.state.score} distance=${w.state.distance.toFixed(1)}`);
}

// 11. Hide recovers the farmer gap at +3 m/s, and the world freezes while hidden.
{
  const w = freshWorld(7);
  w.state.gap = 18;
  w.state.hideStacks.push({ x: PLAYER.x + 10, width: 130, height: 100 });
  let entered = false;
  for (let i = 0; i < 30 && !entered; i += 1) {
    w.step(STEP, { slideHeld: true }, false);
    if (w.state.hide.hidden) entered = true;
  }
  const d0 = w.state.distance;
  for (let i = 0; i < 120; i += 1) w.step(STEP, { slideHeld: true }, false);
  check('hide recovers gap +3 m/s', entered && Math.abs(w.state.gap - 24) < 0.3, `entered=${entered} gap=${w.state.gap.toFixed(2)}`);
  check('world freezes while hidden (distance)', entered && w.state.distance === d0, `d0=${d0} d=${w.state.distance}`);
}

// 12. Hide does not soft-lock: releasing down exits and the run resumes.
{
  const w = freshWorld(7);
  w.state.hideStacks.push({ x: PLAYER.x + 10, width: 130, height: 100 });
  for (let i = 0; i < 30 && !w.state.hide.hidden; i += 1) w.step(STEP, { slideHeld: true }, false);
  const entered = w.state.hide.hidden;
  w.step(STEP, {}, false);
  const exited = !w.state.hide.hidden;
  const d0 = w.state.distance;
  for (let i = 0; i < 60; i += 1) w.step(STEP, {}, false);
  check('hide does not soft-lock (release exits, run resumes)', entered && exited && w.state.distance > d0 + 5, `entered=${entered} exited=${exited} d0=${d0.toFixed(1)} d=${w.state.distance.toFixed(1)}`);
}

// 13. A hide-stack is not a hazard: running through it without holding down
// costs nothing and does not hide the turkey.
{
  const w = freshWorld(7);
  w.state.hideStacks.push({ x: PLAYER.x + 200, width: 130, height: 100 });
  let hit = false;
  for (let i = 0; i < 180; i += 1) {
    const e = w.step(STEP, {}, false);
    if (e & EVENT_HIT) hit = true;
  }
  check('hide-stack is not a hazard', !hit && w.state.lives === 3 && !w.state.hide.hidden && w.state.hide.hideCount === 0, `hit=${hit} lives=${w.state.lives} hidden=${w.state.hide.hidden} hideCount=${w.state.hide.hideCount}`);
}

// 14. Hide is capped at 3.0 s: forced exit, with 0.5 s of invulnerability.
{
  const w = freshWorld(7);
  w.state.hideStacks.push({ x: PLAYER.x + 10, width: 130, height: 100 });
  let entered = false;
  for (let i = 0; i < 30 && !entered; i += 1) {
    w.step(STEP, { slideHeld: true }, false);
    if (w.state.hide.hidden) entered = true;
  }
  let exited = false;
  for (let i = 0; i < 300 && !exited; i += 1) {
    w.step(STEP, { slideHeld: true }, false);
    if (entered && !w.state.hide.hidden && w.state.hide.hideCount === 1) exited = true;
  }
  check('forced exit at 3.0 s max hide', entered && exited, `entered=${entered} exited=${exited} hidden=${w.state.hide.hidden}`);
  check('exit grants 0.5 s invulnerability', exited && w.state.invulnT > 0.4, `invulnT=${w.state.invulnT.toFixed(2)}`);
}

// 15. Jumping exits hide and jumps in the same step.
{
  const w = freshWorld(7);
  w.state.hideStacks.push({ x: PLAYER.x + 10, width: 130, height: 100 });
  for (let i = 0; i < 30 && !w.state.hide.hidden; i += 1) w.step(STEP, { slideHeld: true }, false);
  const entered = w.state.hide.hidden;
  w.step(STEP, { jumpPressed: true, jumpHeld: true, slideHeld: true }, false);
  check('jump exits hide and jumps', entered && !w.state.hide.hidden && !w.state.turkey.grounded, `entered=${entered} hidden=${w.state.hide.hidden} grounded=${w.state.turkey.grounded}`);
}

// 16. Re-entry cooldown: no immediate re-hide for 1.0 s after an exit, then
// hiding works again.
{
  const w = freshWorld(7);
  const plant = () => w.state.hideStacks.push({ x: PLAYER.x + 10, width: 130, height: 100 });
  plant();
  for (let i = 0; i < 30 && !w.state.hide.hidden; i += 1) w.step(STEP, { slideHeld: true }, false);
  w.step(STEP, {}, false);
  const exited = !w.state.hide.hidden;
  let reenteredEarly = false;
  for (let i = 0; i < 30; i += 1) {
    plant();
    w.step(STEP, { slideHeld: true }, false);
    if (w.state.hide.hidden) reenteredEarly = true;
    w.state.hideStacks = [];
  }
  check('re-entry cooldown 1.0 s blocks immediate re-hide', exited && !reenteredEarly && w.state.hide.hideCount === 1, `exited=${exited} early=${reenteredEarly} hideCount=${w.state.hide.hideCount}`);
  for (let i = 0; i < 60; i += 1) w.step(STEP, {}, false);
  plant();
  let reentered = false;
  for (let i = 0; i < 30 && !reentered; i += 1) {
    w.step(STEP, { slideHeld: true }, false);
    if (w.state.hide.hidden) reentered = true;
  }
  check('hide re-enters after cooldown', reentered && w.state.hide.hideCount === 2, `reentered=${reentered} hideCount=${w.state.hide.hideCount}`);
}

// 17. nearHideStack measures from the turkey front edge to the nearest
// hide-stack trigger-zone left edge ahead, or null when none is near.
{
  const w = freshWorld(7);
  check('nearHideStack null with no stacks', w.state.hide.nearHideStack === null, `near=${w.state.hide.nearHideStack}`);
  w.state.hideStacks.push({ x: 600, width: 130, height: 100 });
  w.step(STEP, {}, false);
  const expected = w.state.hideStacks[0].x - 12 - (PLAYER.x + PLAYER.width);
  check('nearHideStack measures to trigger left edge', Math.abs(w.state.hide.nearHideStack - expected) < 0.01, `near=${w.state.hide.nearHideStack} expected=${expected}`);
}

// 18. Hide-stacks spawn only in the Barn: none before 650 m, first at 680 m,
// none after 980 m.
{
  const w = freshWorld(1);
  for (let i = 0; i < 120; i += 1) w.step(STEP, {}, false);
  check('no hide-stacks before the Barn', w.state.hideStacks.length === 0, `stacks=${w.state.hideStacks.length} distance=${w.state.distance.toFixed(1)}`);
  w.state.distance = 679.9;
  w.state.nextHideStackAt = 680;
  let spawned = false;
  for (let i = 0; i < 120 && !spawned; i += 1) {
    w.step(STEP, {}, false);
    if (w.state.hideStacks.length > 0) spawned = true;
  }
  check('first hide-stack spawns at 680 m', spawned, `stacks=${w.state.hideStacks.length} distance=${w.state.distance.toFixed(1)}`);
  const w2 = freshWorld(1);
  w2.state.distance = 975;
  w2.state.nextHideStackAt = 975;
  for (let i = 0; i < 600; i += 1) w2.step(STEP, {}, false);
  check('no hide-stacks after 980 m', w2.state.hideStacks.length <= 1, `stacks=${w2.state.hideStacks.length}`);
}

// 19. drive() with hideAt scripts a hide: the turkey ends hidden in a stack.
{
  const w = freshWorld(1);
  drive(w, 120, 0.9, { hideAt: 675 });
  check('drive hideAt scripts a hide', w.state.hide.hideCount >= 1 && w.state.hide.hidden, `hideCount=${w.state.hide.hideCount} hidden=${w.state.hide.hidden} distance=${w.state.distance.toFixed(1)}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
