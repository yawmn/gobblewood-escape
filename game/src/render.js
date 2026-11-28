// Gobblewood Escape — the renderer. Canvas 2D, everything drawn from code:
// no images, no fonts, no network. One palette, one low sun, readable
// silhouettes at thumbnail size. HUD stays in a single top strip.
import { VIEW, GROUND_Y, PX_PER_M, PLAYER, GOAL_M, PHASES, HIDE } from './config.js';
import { FARMER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // Dusk deepens as the run reaches the forest: 0 = golden farmyard, 1 = night.
  function dusk(state) {
    return Math.min(1, Math.max(0, state.distance / GOAL_M));
  }

  function sky(state) {
    const d = dusk(state);
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, mix('#3a4a6b', '#0d1b2e', d));
    g.addColorStop(0.55, mix('#e8843c', '#274b63', d));
    g.addColorStop(1, mix('#f7b267', '#3d6b7a', d));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, GROUND_Y + 2);
    // Low sun, sinking as the run goes on.
    const sunX = 1020;
    const sunY = 300 + d * 130;
    const sg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    sg.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
    sg.addColorStop(0.25, 'rgba(255, 170, 80, 0.55)');
    sg.addColorStop(1, 'rgba(255, 170, 80, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = mix('#ffd682', '#f4e8c8', d);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
    ctx.fill();
    // Stars come out late in the run.
    if (d > 0.45) {
      ctx.fillStyle = `rgba(255,255,255,${(d - 0.45) * 1.4})`;
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 373) % VIEW.width;
        const sy = (i * 197) % 260;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }

  function mix(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
  }

  function hills(state) {
    const d = dusk(state);
    ctx.fillStyle = mix('#7a8a5a', '#16283a', d);
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= VIEW.width; x += 80) {
      ctx.lineTo(x, GROUND_Y - 60 - Math.sin((x + state.scrollX * 0.2) * 0.004) * 34);
    }
    ctx.lineTo(VIEW.width, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Treeline at the far right: the forest you are running toward.
    ctx.fillStyle = mix('#3d5a3a', '#0a1a12', d);
    for (let i = 0; i < 14; i += 1) {
      const tx = VIEW.width - 260 + i * 22 - ((state.scrollX * 0.35) % 22);
      const th = 46 + ((i * 37) % 40);
      ctx.beginPath();
      ctx.moveTo(tx, GROUND_Y - 58);
      ctx.lineTo(tx + 11, GROUND_Y - 58 - th);
      ctx.lineTo(tx + 22, GROUND_Y - 58);
      ctx.closePath();
      ctx.fill();
    }
  }

  // The Barn phase: a big red-brown barn silhouette in the background
  // parallax layer, fence lines, warm lantern glow — outdoor barn area,
  // not an interior. Same dusk gradient, slightly warmer.
  function barnBackdrop(state) {
    if (state.phaseName !== 'The Barn') return;
    const d = dusk(state);
    const bx = 980 - ((state.scrollX * 0.12) % 1500);
    // Fence line across the background.
    ctx.fillStyle = mix('#6b4a30', '#20160d', d);
    ctx.fillRect(0, GROUND_Y - 66, VIEW.width, 7);
    ctx.fillRect(0, GROUND_Y - 40, VIEW.width, 7);
    for (let x = -((state.scrollX * 0.3) % 120); x < VIEW.width; x += 120) {
      ctx.fillRect(x, GROUND_Y - 78, 9, 78);
    }
    // Barn silhouette.
    ctx.fillStyle = mix('#8a3226', '#3d1710', d);
    ctx.fillRect(bx, GROUND_Y - 200, 260, 200);
    ctx.beginPath();
    ctx.moveTo(bx - 14, GROUND_Y - 200);
    ctx.lineTo(bx + 40, GROUND_Y - 258);
    ctx.lineTo(bx + 220, GROUND_Y - 258);
    ctx.lineTo(bx + 274, GROUND_Y - 200);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = mix('#6e271d', '#2e110b', d);
    ctx.fillRect(bx + 104, GROUND_Y - 120, 52, 120);
    ctx.strokeStyle = mix('#e8dcc0', '#8a7a5a', d);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 104, GROUND_Y - 120);
    ctx.lineTo(bx + 156, GROUND_Y);
    ctx.moveTo(bx + 156, GROUND_Y - 120);
    ctx.lineTo(bx + 104, GROUND_Y);
    ctx.stroke();
    ctx.lineWidth = 1;
    // Warm lantern glow by the barn door.
    const lg = ctx.createRadialGradient(bx + 180, GROUND_Y - 90, 4, bx + 180, GROUND_Y - 90, 90);
    lg.addColorStop(0, 'rgba(255, 179, 71, 0.55)');
    lg.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(bx + 90, GROUND_Y - 180, 180, 180);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(bx + 174, GROUND_Y - 96, 12, 16);
  }

  function decor(state) {
    const d = dusk(state);
    for (const item of state.decor) {
      const x = item.x;
      if (x < -260 || x > VIEW.width + 260) continue;
      if (item.type === 'tree') {
        ctx.fillStyle = mix('#4a6b35', '#0e2418', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 78, 34, 0, Math.PI * 2);
        ctx.arc(x + 22, GROUND_Y - 60, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mix('#5a3a22', '#1c130c', d);
        ctx.fillRect(x - 5, GROUND_Y - 58, 10, 58);
      } else if (item.type === 'bush') {
        ctx.fillStyle = mix('#55783c', '#122a1a', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 14, 22, 0, Math.PI * 2);
        ctx.arc(x + 20, GROUND_Y - 10, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === 'flower') {
        ctx.strokeStyle = mix('#4a7c3a', '#14301e', d);
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y);
        ctx.lineTo(x, GROUND_Y - 22);
        ctx.stroke();
        ctx.fillStyle = '#e86a92';
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 26, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === 'hay') {
        ctx.fillStyle = mix('#d9a441', '#7a5a20', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 20, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mix('#b9852f', '#5a4218', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 20, 18, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.type === 'fencepost') {
        ctx.fillStyle = mix('#7a5a38', '#241a10', d);
        ctx.fillRect(x, GROUND_Y - 44, 8, 44);
        ctx.fillRect(x - 14, GROUND_Y - 38, 36, 6);
      } else if (item.type === 'barn') {
        ctx.fillStyle = mix('#a33d2e', '#4a1c14', d);
        ctx.fillRect(x, GROUND_Y - 150, 150, 150);
        ctx.beginPath();
        ctx.moveTo(x - 12, GROUND_Y - 150);
        ctx.lineTo(x + 75, GROUND_Y - 205);
        ctx.lineTo(x + 162, GROUND_Y - 150);
        ctx.closePath();
        ctx.fillStyle = mix('#7c2d22', '#38140e', d);
        ctx.fill();
        ctx.fillStyle = mix('#e8dcc0', '#8a7a5a', d);
        ctx.fillRect(x + 55, GROUND_Y - 84, 40, 84);
        ctx.strokeStyle = mix('#e8dcc0', '#8a7a5a', d);
        ctx.beginPath();
        ctx.moveTo(x + 55, GROUND_Y - 84);
        ctx.lineTo(x + 95, GROUND_Y);
        ctx.moveTo(x + 95, GROUND_Y - 84);
        ctx.lineTo(x + 55, GROUND_Y);
        ctx.stroke();
      } else if (item.type === 'windmill') {
        ctx.fillStyle = mix('#8a6a44', '#2e2114', d);
        ctx.beginPath();
        ctx.moveTo(x + 20, GROUND_Y);
        ctx.lineTo(x + 32, GROUND_Y - 150);
        ctx.lineTo(x + 58, GROUND_Y - 150);
        ctx.lineTo(x + 70, GROUND_Y);
        ctx.closePath();
        ctx.fill();
        const a = state.time * 0.7 + item.wobble;
        ctx.strokeStyle = mix('#e8dcc0', '#6a5a44', d);
        ctx.lineWidth = 7;
        for (let k = 0; k < 4; k += 1) {
          const ang = a + (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(x + 45, GROUND_Y - 150);
          ctx.lineTo(x + 45 + Math.cos(ang) * 62, GROUND_Y - 150 + Math.sin(ang) * 62);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      }
    }
  }

  function ground(state) {
    const d = dusk(state);
    ctx.fillStyle = mix('#6b4a2f', '#2a2019', d);
    ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
    ctx.fillStyle = mix('#7d5a38', '#33291d', d);
    ctx.fillRect(0, GROUND_Y, VIEW.width, 10);
    // Grass tufts scrolling past.
    ctx.strokeStyle = mix('#4a7c3a', '#1a3020', d);
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i += 1) {
      const gx = ((i * 211 - state.scrollX) % (VIEW.width + 80) + VIEW.width + 80) % (VIEW.width + 80) - 40;
      ctx.beginPath();
      ctx.moveTo(gx, GROUND_Y + 2);
      ctx.lineTo(gx - 4, GROUND_Y - 10);
      ctx.moveTo(gx + 4, GROUND_Y + 2);
      ctx.lineTo(gx + 8, GROUND_Y - 12);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    // Speed lines when running fast.
    if (state.distance > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      for (let i = 0; i < 6; i += 1) {
        const ly = 120 + ((i * 97 + Math.floor(state.time * 900)) % 420);
        const lx = VIEW.width - ((state.time * 1400 + i * 260) % (VIEW.width + 200));
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 60, ly);
        ctx.stroke();
      }
    }
  }

  function drawTurkey(state, opts = {}) {
    const t = state.turkey;
    const sliding = t.sliding;
    const top = sliding ? GROUND_Y - PLAYER.slideHeight : t.y;
    const cx = PLAYER.x + 32;
    const run = Math.sin(t.runCycle * 2.4);
    const squash = t.squash || 0;
    ctx.save();
    ctx.translate(cx, top + (sliding ? 40 : 76));
    ctx.scale(1 + squash * 0.12, 1 - squash * 0.12);
    if (sliding) {
      // Low, stretched, beak forward.
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(-6, -16, 34, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a06a33';
      for (let i = 0; i < 4; i += 1) {
        ctx.save();
        ctx.translate(-36, -14);
        ctx.rotate(-0.5 - i * 0.28);
        ctx.beginPath();
        ctx.ellipse(-16, 0, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#7c4a20';
      ctx.beginPath();
      ctx.arc(26, -22, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5a623';
      ctx.beginPath();
      ctx.moveTo(36, -24);
      ctx.lineTo(50, -19);
      ctx.lineTo(36, -15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.arc(34, -12, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const air = !t.grounded;
      // Fanned tail.
      for (let i = -2; i <= 2; i += 1) {
        ctx.save();
        ctx.translate(-26, -52);
        ctx.rotate(i * 0.32 - 0.15);
        ctx.fillStyle = i === 0 ? '#a06a33' : '#8a5a2b';
        ctx.beginPath();
        ctx.ellipse(0, -24, 11, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d94f3d';
        ctx.beginPath();
        ctx.ellipse(0, -44, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Body.
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(0, -38, 30, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a06a33';
      ctx.beginPath();
      ctx.ellipse(4, -30, 20, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Wing.
      ctx.fillStyle = '#6e4520';
      ctx.beginPath();
      ctx.ellipse(-4, -36, 16, 20, air ? -0.9 : -0.25 + run * 0.12, 0, Math.PI * 2);
      ctx.fill();
      // Legs.
      ctx.strokeStyle = '#f5a623';
      ctx.lineWidth = 5;
      const legSwing = air ? 0.5 : run * 0.55;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(-6 + Math.sin(legSwing) * 12, 0);
      ctx.moveTo(8, -8);
      ctx.lineTo(8 + Math.sin(legSwing + Math.PI) * 12, 0);
      ctx.stroke();
      ctx.lineWidth = 1;
      // Head, beak, wattle, eye.
      ctx.fillStyle = '#7c4a20';
      ctx.beginPath();
      ctx.arc(20, -66, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5a623';
      ctx.beginPath();
      ctx.moveTo(32, -70);
      ctx.lineTo(48, -64);
      ctx.lineTo(32, -58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.ellipse(28, -54, 4, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c130c';
      ctx.beginPath();
      ctx.arc(24, -70, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFarmer(state) {
    // Screen x from the gap: 30 m behind = just off the left edge, lantern glow
    // giving him away; 0 m = on top of the turkey. While hidden he stops at
    // the left edge (x ≈ 40) and searches the stack, "?" bubble above him.
    const gap = state.gap;
    const hidden = state.hide && state.hide.hidden;
    const fx = hidden ? 40 : PLAYER.x - 100 - gap * 7;
    if (fx < -140) return;
    const bob = Math.sin(state.time * 9) * 3;
    ctx.save();
    ctx.translate(fx, GROUND_Y + bob * 0.3);
    // Lantern glow first (behind him).
    const lg = ctx.createRadialGradient(-58, -72, 4, -58, -72, 90);
    lg.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
    lg.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-150, -165, 185, 185);
    // Body: long coat, hat, arm reaching forward.
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(-28, -78);
    ctx.lineTo(6, -78);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2e22';
    ctx.beginPath();
    ctx.ellipse(-11, -92, 17, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-34, -104, 46, 8);
    ctx.beginPath();
    ctx.moveTo(-30, -104);
    ctx.lineTo(-28, -128);
    ctx.lineTo(6, -128);
    ctx.lineTo(4, -104);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2e2a26';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.lineTo(30, -52);
    ctx.stroke();
    ctx.lineWidth = 1;
    // Lantern in the other hand.
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-62, -76, 12, 16);
    ctx.fillStyle = '#2e2a26';
    ctx.fillRect(-64, -80, 16, 5);
    ctx.fillRect(-64, -60, 16, 4);
    // Eyes glinting under the hat.
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-18, -94, 4, 3);
    ctx.fillRect(-8, -94, 4, 3);
    // Search bubble: "?" while the turkey hides, "!" for 0.5 s after a
    // forced exit (he found the turkey).
    const bubble = hidden ? '?' : (state.hide && state.hide.forcedT > 0 ? '!' : null);
    if (bubble) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-11, -158, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e84a5f';
      ctx.beginPath();
      ctx.arc(-20, -138, 5, 0, Math.PI * 2);
      ctx.arc(-26, -128, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c130c';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bubble, -11, -157);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawHazards(state) {
    const d = dusk(state);
    for (const h of state.hazards) {
      if (h.kind === 'fence') {
        ctx.fillStyle = mix('#7a5a38', '#241a10', d);
        ctx.fillRect(h.x, GROUND_Y - 110, 10, 110);
        ctx.fillRect(h.x + 36, GROUND_Y - 110, 10, 110);
        ctx.fillRect(h.x - 4, GROUND_Y - 96, 54, 9);
        ctx.fillRect(h.x - 4, GROUND_Y - 62, 54, 9);
        ctx.fillRect(h.x - 4, GROUND_Y - 28, 54, 9);
      } else if (h.kind === 'hay') {
        ctx.fillStyle = mix('#d9a441', '#7a5a20', d);
        ctx.beginPath();
        ctx.arc(h.x + 42, GROUND_Y - 32, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mix('#b9852f', '#5a4218', d);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.x + 42, GROUND_Y - 32, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      } else if (h.kind === 'oven') {
        // Brick oven with a fire mouth and chimney.
        ctx.fillStyle = mix('#9a4a38', '#4a211a', d);
        ctx.fillRect(h.x, GROUND_Y - 96, 120, 96);
        ctx.fillStyle = mix('#7c382a', '#381610', d);
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 4; c += 1) ctx.fillRect(h.x + 6 + c * 30, GROUND_Y - 88 + r * 26, 24, 4);
        }
        ctx.fillRect(h.x + 88, GROUND_Y - 128, 20, 34);
        const fg = ctx.createRadialGradient(h.x + 60, GROUND_Y - 30, 4, h.x + 60, GROUND_Y - 30, 46);
        fg.addColorStop(0, 'rgba(255, 200, 80, 0.95)');
        fg.addColorStop(0.5, 'rgba(255, 110, 30, 0.75)');
        fg.addColorStop(1, 'rgba(255, 110, 30, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(h.x + 14, GROUND_Y - 76, 92, 76);
        ctx.fillStyle = '#3a1c10';
        ctx.beginPath();
        ctx.arc(h.x + 60, GROUND_Y - 22, 24, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(h.x + 60, GROUND_Y - 22, 15, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#ff6b1e';
        ctx.beginPath();
        ctx.arc(h.x + 60, GROUND_Y - 22, 8, Math.PI, 0);
        ctx.fill();
      } else if (h.kind === 'knife') {
        // A carving knife on a wooden frame, blade at head height.
        ctx.fillStyle = mix('#7a5a38', '#241a10', d);
        ctx.fillRect(h.x, GROUND_Y - 196, 8, 196);
        ctx.fillRect(h.x + 46, GROUND_Y - 196, 8, 196);
        ctx.fillRect(h.x, GROUND_Y - 196, 54, 10);
        const sway = Math.sin(state.time * 2.2 + h.x * 0.01) * 4;
        ctx.save();
        ctx.translate(h.x + 27 + sway, GROUND_Y - 186);
        ctx.rotate(Math.sin(state.time * 2.2 + h.x * 0.01) * 0.05);
        // Handle.
        ctx.fillStyle = '#3a2e22';
        ctx.fillRect(-5, 0, 10, 26);
        // Blade.
        const bg = ctx.createLinearGradient(-8, 26, 8, 26);
        bg.addColorStop(0, '#c8ccd4');
        bg.addColorStop(0.5, '#eef1f5');
        bg.addColorStop(1, '#9aa0aa');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-9, 26);
        ctx.lineTo(9, 26);
        ctx.lineTo(0, 118);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(-6, 34, 3, 60);
        ctx.restore();
      }
    }
  }

  function drawHideStacks(state, screen) {
    const d = dusk(state);
    const front = PLAYER.x + PLAYER.width;
    for (const s of state.hideStacks) {
      // Big golden hay mound, clearly larger than a hay hazard (84 px) or a
      // decorative bale (48 px).
      ctx.fillStyle = mix('#d9a441', '#7a5a20', d);
      ctx.beginPath();
      ctx.ellipse(s.x + 65, GROUND_Y - 50, 65, 50, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(s.x, GROUND_Y - 50, 130, 50);
      ctx.strokeStyle = mix('#b9852f', '#5a4218', d);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(s.x + 65, GROUND_Y - 50, 52, 38, 0, Math.PI, 0);
      ctx.stroke();
      ctx.lineWidth = 1;
      // Dark arched opening (60x70) on the LEFT side, facing the turkey.
      ctx.fillStyle = '#241a10';
      ctx.beginPath();
      ctx.moveTo(s.x + 4, GROUND_Y);
      ctx.lineTo(s.x + 4, GROUND_Y - 40);
      ctx.arc(s.x + 34, GROUND_Y - 40, 30, Math.PI, 0);
      ctx.lineTo(s.x + 64, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      // Straw tufts around the opening.
      ctx.strokeStyle = mix('#e8c25e', '#8a6a28', d);
      ctx.lineWidth = 2;
      for (let k = 0; k < 5; k += 1) {
        const tx = s.x + 2 + k * 14;
        ctx.beginPath();
        ctx.moveTo(tx, GROUND_Y - 72 - (k % 2) * 6);
        ctx.lineTo(tx - 4, GROUND_Y - 84 - (k % 2) * 6);
        ctx.moveTo(tx + 6, GROUND_Y - 70 - (k % 2) * 5);
        ctx.lineTo(tx + 10, GROUND_Y - 82 - (k % 2) * 5);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      // "HOLD ↓ TO HIDE" pill above the stack when the turkey is close.
      if (screen === SCREEN_PLAY && !state.hide.hidden) {
        const dist = (s.x - HIDE.triggerPad) - front;
        if (dist >= -20 && dist <= HIDE.promptRange) {
          const pillW = 210;
          const px0 = s.x + 65 - pillW / 2;
          const py0 = GROUND_Y - 148;
          ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
          ctx.fillRect(px0, py0, pillW, 32);
          ctx.strokeStyle = '#f5c542';
          ctx.lineWidth = 2;
          ctx.strokeRect(px0, py0, pillW, 32);
          ctx.lineWidth = 1;
          ctx.fillStyle = '#f4e8c8';
          ctx.font = 'bold 17px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('HOLD ↓ TO HIDE', s.x + 65, py0 + 17);
          ctx.textAlign = 'left';
        }
      }
    }
  }

  // While hidden the turkey is behind the hay front: only its fanned tail
  // feathers and a touch of red wattle peek above the stack's top edge.
  function drawHiddenTurkey(state) {
    const cx = PLAYER.x + 32;
    let stack = null;
    for (const s of state.hideStacks) {
      if (cx >= s.x && cx <= s.x + s.width) { stack = s; break; }
    }
    if (!stack) stack = state.hideStacks[0];
    if (!stack) return;
    const topY = GROUND_Y - HIDE.height;
    const midX = stack.x + stack.width / 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.save();
      ctx.translate(midX + i * 16, topY + 4);
      ctx.rotate(i * 0.35);
      ctx.fillStyle = i === 0 ? '#a06a33' : '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(0, -18, 10, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.ellipse(0, -34, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath();
    ctx.ellipse(midX + 26, topY + 2, 4, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (p.kind === 'corn') {
        const bob = Math.sin(state.time * 4 + p.x * 0.05) * 3;
        ctx.save();
        ctx.translate(p.x + 17, p.y + 22 + bob);
        ctx.fillStyle = '#f5c542';
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9a41e';
        for (let r = -1; r <= 1; r += 1) {
          ctx.fillRect(-9, r * 9, 18, 2);
        }
        ctx.fillStyle = '#4a7c3a';
        ctx.beginPath();
        ctx.moveTo(-12, 8);
        ctx.lineTo(-18, 22);
        ctx.lineTo(-4, 14);
        ctx.closePath();
        ctx.moveTo(12, 8);
        ctx.lineTo(18, 22);
        ctx.lineTo(4, 14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        const bob = Math.sin(state.time * 3 + p.x * 0.05) * 3;
        ctx.save();
        ctx.translate(p.x + 26, p.y + 24 + bob);
        ctx.fillStyle = '#e8722a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c25a1a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#4a7c3a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.quadraticCurveTo(4, -28, 10, -28);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.restore();
      }
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const a = 1 - p.life / p.maxLife;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function heart(x, y, filled, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = filled ? '#e84a5f' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-11, -4, -6, -12, 0, -5);
    ctx.bezierCurveTo(6, -12, 11, -4, 0, 6);
    ctx.fill();
    ctx.restore();
  }

  function hud(state, screen, best) {
    // One top strip: score | distance + progress | farmer gap | lives.
    ctx.fillStyle = 'rgba(10, 14, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, 62);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE ${state.score}`, 22, 32);
    // Distance progress: the forest is the goal. The label is drawn twice,
    // clipped: dark on the gold fill, cream on the grey track, so it stays
    // readable at any progress (the v2 label is longer: "698 m / 1500 m").
    const prog = Math.min(1, state.distance / GOAL_M);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(330, 22, 420, 18);
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(330, 22, 420 * prog, 18);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.beginPath();
    ctx.rect(330, 22, 420 * prog, 18);
    ctx.clip();
    ctx.fillStyle = '#0d1b2e';
    ctx.fillText(`${Math.floor(state.distance)} m / ${GOAL_M} m — ${state.phaseName}`, 540, 31);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(330 + 420 * prog, 22, 420 * (1 - prog), 18);
    ctx.clip();
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText(`${Math.floor(state.distance)} m / ${GOAL_M} m — ${state.phaseName}`, 540, 31);
    ctx.restore();
    ctx.textAlign = 'left';
    // Farmer gap meter: red when he is close.
    const gapFrac = state.gap / FARMER.maxGap;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(800, 22, 150, 18);
    ctx.fillStyle = gapFrac > 0.5 ? '#7bc96f' : gapFrac > 0.25 ? '#f5c542' : '#e84a5f';
    ctx.fillRect(800, 22, 150 * gapFrac, 18);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`FARMER ${Math.ceil(state.gap)}m`, 800, 56);
    // Lives.
    for (let i = 0; i < 3; i += 1) heart(1060 + i * 34, 32, i < state.lives, 1.5);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#f4e8c8';
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${best}`, 1258, 32);
    ctx.textAlign = 'left';
    // Phase banner.
    if (state.banner) {
      const a = state.banner.t < 0.3 ? state.banner.t / 0.3 : state.banner.t > 1.8 ? (2.2 - state.banner.t) / 0.4 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4e8c8';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.fillText(state.banner.text.toUpperCase(), VIEW.width / 2, 190);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(290, 150, 700, 400);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(290, 150, 700, 400);
    ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(title, 640, 235);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = '24px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 640, 300 + i * 42));
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, opts = {}) {
    ctx.save();
    // Trauma shake: deterministic in the shot, driven by state.time — a
    // Math.random() shake would make two runs of the same scene differ.
    if (state.trauma > 0) {
      const s = state.trauma * 9;
      const shx = Math.sin(state.time * 91.7) * 0.6 + Math.sin(state.time * 47.3) * 0.4;
      const shy = Math.cos(state.time * 83.1) * 0.6 + Math.cos(state.time * 59.7) * 0.4;
      ctx.translate(shx * s, shy * s);
    }
    sky(state);
    hills(state);
    barnBackdrop(state);
    decor(state);
    ground(state);
    drawHazards(state);
    drawHideStacks(state, screen);
    drawPickups(state);
    drawFarmer(state);
    // Blink while invulnerable after a hit. While hidden, only tail feathers
    // and wattle peek out of the haystack.
    if (screen !== SCREEN_TITLE && !(state.invulnT > 0 && Math.floor(state.time * 12) % 2 === 1)) {
      if (state.hide && state.hide.hidden) drawHiddenTurkey(state);
      else drawTurkey(state);
    }
    drawParticles(state);

    if (screen === SCREEN_TITLE) {
      // Title art: the turkey front and centre, farmer's lantern far left.
      ctx.fillStyle = 'rgba(10, 14, 24, 0.45)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawTurkey({ ...state, turkey: { ...state.turkey, y: GROUND_Y - PLAYER.height } });
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5c542';
      ctx.font = 'bold 84px system-ui, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 22;
      ctx.fillText('GOBBLEWOOD', 640, 190);
      ctx.fillText('ESCAPE', 640, 280);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f4e8c8';
      ctx.font = '26px system-ui, sans-serif';
      ctx.fillText('Thanksgiving is coming. The farmer is coming faster.', 640, 335);
      ctx.fillText('Run 1,500 m to the forest — jump the fences, slide the knives,', 640, 372);
      ctx.fillText('dodge the ovens, hide in the haystacks, grab the corn.', 640, 409);
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillStyle = '#ffd682';
      ctx.fillText('SPACE / ↑ / CLICK to jump  •  HOLD ↓ to slide / hide in haystack  •  P pause  •  M mute', 640, 480);
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = Math.sin(state.time * 4) > 0 ? '#ffffff' : '#f5c542';
      ctx.fillText('PRESS SPACE OR CLICK TO RUN', 640, 540);
      if (best > 0) {
        ctx.fillStyle = '#f4e8c8';
        ctx.font = '22px system-ui, sans-serif';
        ctx.fillText(`Best score: ${best}`, 640, 585);
      }
      ctx.textAlign = 'left';
    } else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      hud(state, screen, best);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10, 14, 24, 0.6)';
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
        panel('PAUSED', ['Take a breath. The farmer waits.', 'Press P or click to keep running.'], '#f5c542');
      }
    } else if (screen === SCREEN_OVER) {
      hud(state, screen, best);
      ctx.fillStyle = 'rgba(40, 6, 6, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      panel('CAUGHT!', [
        `The farmer got you at ${Math.floor(state.distance)} m.`,
        `Score ${state.score}  •  Best ${best}`,
        'Press R or click to run again.',
      ], '#e84a5f');
    } else if (screen === SCREEN_WON) {
      hud(state, screen, best);
      ctx.fillStyle = 'rgba(6, 32, 16, 0.45)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      panel('ESCAPED!', [
        'You made it to Gobblewood — Thanksgiving is cancelled.',
        `Score ${state.score}  •  Best ${best}`,
        'Press R or click to run again.',
      ], '#7bc96f');
    }

    // Mute state, bottom-right, always visible.
    if (opts.muted) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.6)';
      ctx.fillRect(VIEW.width - 118, VIEW.height - 44, 100, 30);
      ctx.fillStyle = '#f4e8c8';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MUTED (M)', VIEW.width - 68, VIEW.height - 24);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  return { draw };
}
