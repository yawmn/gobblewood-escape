// The screenshot scenes behind ?shot=start|play|win|end. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by a simple
// autopilot (look ahead, keep clear of hazards, chase the nearest corn), so
// the frame is what a real game looks like and the same seed always gives the
// same scene. The play scene's pilot looks far ahead and keeps all its lives;
// the end scene's looks only a moment ahead, so it is caught out once the
// hazards speed up, as a hurried player is.
import { GROUND_Y, PLAYER, STEP, HIDE } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 100; // cap only: the drive breaks ~93 s in, once the
// scripted hide has held 1.2 s (first stack spawns at 680 m, reached ~89 s;
// 78 s only reached ~583 m at the real ~7.5 m/s average, before any stack)
const WIN_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 600;
const HORIZON_PLAY = 0.7;
const HORIZON_WIN = 0.9;
const HORIZON_END = 0.25;

function hazardBox(h) {
  if (h.kind === 'knife') return { x: h.x + 6, y: GROUND_Y - 170, width: h.width - 12, height: 118 };
  return { x: h.x + 6, y: GROUND_Y - h.height, width: h.width - 12, height: h.height };
}

function overlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// Seconds until `action` runs the turkey into a hazard; Infinity when it never
// does inside the horizon. The prediction integrates the turkey's motion with
// the SAME semi-implicit Euler the sim uses (vy += g*dt; y += vy*dt at 1/60),
// so a jump the pilot calls safe is safe in the real sim — an analytic
// parabola sits ~10 px higher mid-flight and clips fences (measured).
export function timeToHit(state, action, horizon, speedPx) {
  const t = state.turkey;
  let y = t.y;
  let vy = t.vy;
  let grounded = t.grounded;
  if (action === 'jump' && grounded) {
    vy = PLAYER.jumpV;
    grounded = false;
  }
  // A slide lasts at most PLAYER.slideTime (0.55 s) however long the button
  // is held: the turkey stands up again after that. The prediction must model
  // it, or the pilot slides early for a knife and stands up into the blade.
  let slideT = PLAYER.slideTime;
  // The look-ahead must cover the whole jump arc, not just the horizon: a
  // 0.7 s horizon ends mid-flight (airtime 0.82 s), so a jump started 0.64 s
  // out looked safe and landed the turkey on the hay at 0.85 s (measured).
  // Keep simulating until the turkey is back on the ground.
  let time = 0;
  while (time <= horizon || !grounded) {
    time += STEP;
    if (time > horizon + 1.5) break;
    vy += PLAYER.gravity * STEP;
    y += vy * STEP;
    if (y >= GROUND_Y - PLAYER.height) {
      y = GROUND_Y - PLAYER.height;
      vy = 0;
      grounded = true;
    }
    let sliding = false;
    if (action === 'slide' && grounded) {
      slideT -= STEP;
      sliding = slideT > 0;
    }
    const top = sliding ? GROUND_Y - PLAYER.slideHeight : y;
    const height = sliding ? PLAYER.slideHeight : PLAYER.height;
    const box = { x: PLAYER.x + 8, y: top + 6, width: PLAYER.width - 16, height: height - 6 };
    for (const h of state.hazards) {
      const hb = hazardBox(h);
      hb.x -= speedPx * time;
      if (overlap(box, hb)) return time;
    }
  }
  return Infinity;
}

export function autopilot(state, horizon, speedPx, clumsy = false) {
  // No pickup chasing: jumping for corn desyncs the pilot from the hazard
  // rhythm — a corn jump started 0.6 s before a fence lands the turkey on
  // the NEXT fence (measured: the pilot died at 43 m chasing corn over the
  // first fence). Corn above a fence is still collected by the jump that
  // clears the fence, and ground corn by running through it.
  const order = ['none', 'slide', 'jump'];
  let best = 'none';
  let bestTime = -1;
  for (const action of order) {
    const time = timeToHit(state, action, horizon, speedPx);
    // A jump commits the turkey to an 0.82 s arc: jumping the moment it
    // merely *delays* a hit jumps too early and lands on the fence. So an
    // action is taken only when it is safe inside the whole horizon.
    if (time === Infinity) return action;
    if (time > bestTime) {
      bestTime = time;
      best = action;
    }
  }
  // Clumsy mode (the end shot's hurried player): take the latest-hit action
  // at once — it jumps too early and lands on the fence, as a hurried
  // player does. The good pilot instead waits for the safe window to open,
  // unless the hit is imminent and the latest-hit action is the last resort.
  if (clumsy) return best;
  if (bestTime < 0.15) return best;
  return 'none';
}

export function drive(world, seconds, horizon, opts = {}) {
  const clumsy = !!opts.clumsy;
  // Reaction delay, in steps: the pilot's decisions take effect this many
  // steps late. A 0.35 s delay (21 steps) is a hurried player — the jump
  // lands after the safe window has closed, and the turkey is caught.
  const delaySteps = opts.delaySteps || 0;
  const noHide = !!opts.noHide;
  // Scripted hide: once the run passes `hideAt` metres, hold down when a
  // hide-stack is within reach until hidden, stay hidden 1.2 s, then stop
  // driving with the turkey still inside (the play shot's hide scene).
  const hideAt = opts.hideAt;
  const queue = [];
  let holdingJump = false;
  // The autopilot is a level policy ("jump is the right action now"), but the
  // sim takes jump as an EDGE. An edge must fire every time a new jump is
  // needed — including when the pilot keeps saying 'jump' across a landing,
  // which the old prevAction edge missed entirely (the turkey ran grounded
  // into the fence while the pilot said 'jump' every step). Track the issued
  // jump instead: press when grounded and no jump is in flight.
  let jumpIssued = false;
  let events = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    // During hit-stop the world is frozen: freeze the pilot too, or the jump
    // edge fires while nothing moves and the next fence is never jumped.
    if (world.state.hitStop > 0) {
      world.step(STEP, {}, false, { noHide });
      continue;
    }
    // Scripted hide (play shot): hold down at the stack, wait hidden 1.2 s.
    if (hideAt !== undefined && !noHide) {
      const h = world.state.hide;
      if (h.hidden) {
        if (h.hiddenTime >= 1.2) break;
        events = world.step(STEP, { slideHeld: true }, false, { noHide });
        if (events & (EVENT_OVER | EVENT_WIN)) break;
        continue;
      }
      if (world.state.distance >= hideAt && h.nearHideStack !== null && h.nearHideStack <= HIDE.reachPx) {
        events = world.step(STEP, { slideHeld: true }, false, { noHide });
        if (events & (EVENT_OVER | EVENT_WIN)) break;
        continue;
      }
    }
    const decided = autopilot(world.state, horizon, world.speedPx(), clumsy);
    let action;
    if (delaySteps > 0) {
      queue.push(decided);
      action = queue.length > delaySteps ? queue.shift() : 'none';
    } else {
      action = decided;
    }
    const grounded = world.state.turkey.grounded;
    const jumpPressed = action === 'jump' && grounded && !jumpIssued;
    if (jumpPressed) jumpIssued = true;
    if (!grounded) jumpIssued = false;
    if (action === 'jump' && grounded) holdingJump = true;
    if (grounded && action !== 'jump') holdingJump = false;
    const input = {
      jumpPressed,
      jumpHeld: holdingJump || action === 'jump',
      slideHeld: action === 'slide',
    };
    events = world.step(STEP, input, false, { noHide });
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // The hide scene: autopilot to ~675 m, then a scripted hide at the
    // first hide-stack (turkey inside the hay, farmer searching).
    const events = drive(world, PLAY_SECONDS, HORIZON_PLAY, { hideAt: 675 });
    return { screen: events & EVENT_OVER ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'win') {
    // Pure autopilot win at 1,500 m — no hide script.
    const events = drive(world, WIN_LIMIT_SECONDS, HORIZON_WIN);
    if (events & EVENT_WIN) return { screen: SCREEN_WON, best: world.state.score };
    return { screen: events & EVENT_OVER ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // The hurried player: 0.35 s of reaction delay. The jump always lands
    // after the safe window has closed, so the turkey is caught — a real
    // caught scene, not a staged one. noHide keeps the pilot from ducking
    // into a haystack instead of being caught.
    const events = drive(world, END_LIMIT_SECONDS, HORIZON_END, { delaySteps: 21, noHide: true });
    return { screen: events & EVENT_OVER ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, {}, true);
  return { screen: SCREEN_TITLE, best: 0 };
}
