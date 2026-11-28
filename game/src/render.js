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

  // G1 light rig: ONE low sun in the west (left), sinking and warming as
  // dusk deepens. Every lit effect in the scene keys off these two numbers,
  // so the whole scene shares one light direction. Deterministic: pure
  // functions of state.distance (via dusk) and state.time (sin only).
  function sunPos(state) {
    const d = dusk(state);
    return { x: 250, y: 320 + d * 310, d };
  }

  // 1 while the sun is up, fading to 0 as it sinks below the horizon.
  function sunAlpha(state) {
    const d = dusk(state);
    if (d < 0.8) return 1;
    return Math.max(0, 1 - (d - 0.8) / 0.15);
  }

  // The moon fades in only once the sun is gone (late Forest Edge / win).
  function moonAlpha(state) {
    const d = dusk(state);
    if (d < 0.78) return 0;
    return Math.min(1, (d - 0.78) / 0.17);
  }

  // Warm rim-light strength on sun-facing (left) edges; dies with the sun.
  function rimStrength(state) {
    return sunAlpha(state) * 0.85;
  }

  // Stroke one path with warm sun rim light; a no-op once the sun has set.
  // The save/restore keeps the caller's line width and cap untouched.
  function rimPath(state, width, drawPath) {
    const r = rimStrength(state);
    if (r <= 0.05) return;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 196, 110, ${r})`;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    drawPath();
    ctx.stroke();
    ctx.restore();
  }

  function sky(state) {
    const d = dusk(state);
    const sun = sunPos(state);
    const sA = sunAlpha(state);
    const mA = moonAlpha(state);
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, mix('#3a4a6b', '#0d1b2e', d));
    g.addColorStop(0.55, mix('#e8843c', '#274b63', d));
    g.addColorStop(1, mix('#f7b267', '#3d6b7a', d));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, GROUND_Y + 2);
    // Warm haze hugging the horizon, strongest on the sun side (left).
    if (sA > 0) {
      const hz = ctx.createRadialGradient(sun.x, GROUND_Y, 20, sun.x, GROUND_Y, 560);
      hz.addColorStop(0, `rgba(255, 176, 92, ${0.34 * sA})`);
      hz.addColorStop(0.55, `rgba(255, 150, 70, ${0.16 * sA})`);
      hz.addColorStop(1, 'rgba(255, 150, 70, 0)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, GROUND_Y - 560, VIEW.width, 560);
    }
    // Layered sun: big soft halo + amber mid ring + white-yellow core.
    // The disc warms from pale gold to deep amber as the run goes on, and
    // sinks with it — by the win it is below the horizon, fully faded.
    if (sA > 0) {
      const sg = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 330);
      sg.addColorStop(0, `rgba(255, 224, 150, ${0.9 * sA})`);
      sg.addColorStop(0.22, `rgba(255, 178, 84, ${0.55 * sA})`);
      sg.addColorStop(0.55, `rgba(255, 146, 58, ${0.22 * sA})`);
      sg.addColorStop(1, 'rgba(255, 146, 58, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
      ctx.fillStyle = mix('#ff9e3d', '#ff6a1a', d);
      ctx.globalAlpha = sA;
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mix('#ffcf6e', '#ff9a2e', d);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mix('#fff3c0', '#ffcf7d', d);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Cold moon: disc + blue-white glow, fixed deterministic position.
    // N5 (G1.1): the old comment said the two lights "never fight" — they
    // do overlap: the sun fades over d 0.80–0.95 while the moon rises over
    // d 0.78–0.95 (about 1,170–1,425 m). The moon is still faint there, so
    // the overlap reads fine; the comment now says so.
    if (mA > 0) {
      const mx = 1060;
      const my = 150;
      const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 170);
      mg.addColorStop(0, `rgba(198, 220, 255, ${0.55 * mA})`);
      mg.addColorStop(0.4, `rgba(170, 200, 245, ${0.22 * mA})`);
      mg.addColorStop(1, 'rgba(170, 200, 245, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(mx - 180, my - 180, 360, 360);
      ctx.fillStyle = `rgba(238, 243, 255, ${mA})`;
      ctx.beginPath();
      ctx.arc(mx, my, 34, 0, Math.PI * 2);
      ctx.fill();
      // Craters: fixed positions, same cold shading as the disc edge.
      // G1.1: the old three (two up, one down-centre) read as a face
      // (two eyes + a mouth). These four sit at four different heights
      // with four different sizes, so no pair reads as eyes and no
      // arrangement reads as a face.
      ctx.fillStyle = `rgba(190, 205, 230, ${0.85 * mA})`;
      ctx.beginPath();
      ctx.arc(mx - 14, my - 8, 7, 0, Math.PI * 2);
      ctx.arc(mx + 11, my + 4, 5, 0, Math.PI * 2);
      ctx.arc(mx - 4, my + 13, 4, 0, Math.PI * 2);
      ctx.arc(mx + 14, my - 15, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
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

  // Slow dusk clouds: puffy clusters lit by the low sun — a warm amber
  // underlight along the bottom edge (the sun side) and a bright top
  // highlight, over a warm peach body. G1.1: the old clouds were three
  // flat ellipses in one mauve-grey fill at alpha 0.13, which read as grey
  // smudges / flying saucers. These read as clouds because they are built
  // from overlapping round bumps with a lit bottom and a lit top, never a
  // single flat slab. They tint empty sky only — they live above y 78,
  // clear of the HUD strip (0–62) and of all gameplay — and fade out
  // smoothly as night falls so the moon owns the sky.
  function clouds(state) {
    const d = dusk(state);
    if (d > 0.85) return;
    const fade = d > 0.7 ? Math.max(0, 1 - (d - 0.7) / 0.15) : 1;
    const defs = [
      { x: 420, y: 130, s: 1.0 },
      { x: 820, y: 200, s: 1.4 },
      { x: 1120, y: 120, s: 0.8 },
    ];
    // Fixed bump offsets [dx, dy, r] — one puffy cluster per cloud.
    const bumps = [
      [-56, 8, 24],
      [-24, -6, 32],
      [10, -10, 30],
      [42, -2, 26],
      [68, 8, 18],
    ];
    const span = VIEW.width + 500;
    for (const c of defs) {
      let cx = (c.x - state.scrollX * 0.05 + state.time * 3) % span;
      if (cx < -250) cx += span;
      const s = c.s;
      // Warm underlight first, shifted down so it peeks along the bottom
      // edge — the sun-lit underside of the cloud.
      ctx.fillStyle = `rgba(255, 150, 70, ${0.34 * fade})`;
      ctx.beginPath();
      for (const [dx, dy, r] of bumps) {
        ctx.moveTo(cx + (dx + r) * s, c.y + (dy + 8) * s);
        ctx.arc(cx + dx * s, c.y + (dy + 8) * s, r * s, 0, Math.PI * 2);
      }
      ctx.fill();
      // Warm peach body — never grey-mauve at any dusk value.
      ctx.fillStyle = mix('#ffcf9e', '#d98a63', d);
      ctx.globalAlpha = 0.5 * fade;
      ctx.beginPath();
      for (const [dx, dy, r] of bumps) {
        ctx.moveTo(cx + (dx + r) * s, c.y + dy * s);
        ctx.arc(cx + dx * s, c.y + dy * s, r * s, 0, Math.PI * 2);
      }
      ctx.fill();
      // Bright sunlit tops on the highest bumps.
      ctx.fillStyle = `rgba(255, 233, 192, ${0.5 * fade})`;
      ctx.beginPath();
      ctx.arc(cx - 24 * s, c.y - 12 * s, 12 * s, 0, Math.PI * 2);
      ctx.arc(cx + 10 * s, c.y - 16 * s, 10 * s, 0, Math.PI * 2);
      ctx.arc(cx + 42 * s, c.y - 8 * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // God rays: 4 warm beams fanning down-right from the sun to the ground.
  // Drawn AFTER the hills (so the shafts read over the distant ridge) but
  // BEFORE barns, decor and objects (so the world occludes them). The sun
  // sits at y >= 320 and the beams only go down-right, so the HUD strip
  // (top 62 px) is never touched. Strongest in The Barn — that is where
  // the hide shot is framed.
  function godRays(state) {
    const sA = sunAlpha(state);
    if (sA <= 0) return;
    const sun = sunPos(state);
    const barnBoost = state.phaseName === 'The Barn' ? 1.6 : 1.0;
    const shimmer = 1 + Math.sin(state.time * 0.4) * 0.08;
    const rayTargets = [430, 640, 860, 1100];
    for (let i = 0; i < rayTargets.length; i += 1) {
      const tx = rayTargets[i];
      const wNear = 18 + i * 5;
      const wFar = 60 + i * 12;
      const a = 0.13 * sA * barnBoost * shimmer;
      const rg = ctx.createLinearGradient(sun.x, sun.y, tx, GROUND_Y);
      rg.addColorStop(0, `rgba(255, 196, 110, ${a})`);
      rg.addColorStop(0.7, `rgba(255, 180, 90, ${a * 0.55})`);
      rg.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(sun.x - wNear * 0.4, sun.y + wNear * 0.3);
      ctx.lineTo(sun.x + wNear * 0.6, sun.y - wNear * 0.2);
      ctx.lineTo(tx + wFar, GROUND_Y);
      ctx.lineTo(tx - wFar, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function mix(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
  }

  // Thousands separator for HUD distances: 1500 -> "1.500". A local
  // helper, no locale dependency, so it renders identically everywhere.
  function fmtM(n) {
    return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // Horizontal board lines + staggered vertical seams on a barn wall.
  function plankWall(x, yTop, w, h) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = yTop + 26; y < yTop + h; y += 26) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
    }
    ctx.stroke();
    ctx.beginPath();
    let row = 0;
    for (let y = yTop; y < yTop + h; y += 26, row += 1) {
      for (let k = 0; k < 3; k += 1) {
        const sx = x + 34 + k * 62 + (row % 2) * 30;
        if (sx > x + w - 8) continue;
        ctx.moveTo(sx, y);
        ctx.lineTo(sx, Math.min(y + 26, yTop + h));
      }
    }
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // Shingle rows across a gable roof: left slope (lx,by)-(tx,ty), flat top
  // to (tx2,ty), right slope to (rx,by). Rows run between the slopes.
  function roofShingles(lx, by, tx, ty, tx2, rx, rows) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 2;
    for (let r = 1; r <= rows; r += 1) {
      const t = r / (rows + 1);
      const y = by + (ty - by) * t;
      const xl = lx + (tx - lx) * t;
      const xr = rx + (tx2 - rx) * t;
      ctx.beginPath();
      ctx.moveTo(xl, y);
      ctx.lineTo(xr, y);
      ctx.stroke();
      ctx.beginPath();
      for (let sx = xl + 18 + (r % 2) * 13; sx < xr - 6; sx += 26) {
        ctx.moveTo(sx, y);
        ctx.lineTo(sx, y + 8);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }

  // A lit window: warm glow, bright panes, dark cross frame.
  function litWindow(x, y, w, h) {
    const wg = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, 46);
    wg.addColorStop(0, 'rgba(255, 196, 90, 0.5)');
    wg.addColorStop(1, 'rgba(255, 196, 90, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(x - 34, y - 34, w + 68, h + 68);
    ctx.fillStyle = '#ffd28a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(x + w / 2 - 2, y, 4, h);
    ctx.fillRect(x, y + h / 2 - 2, w, 4);
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1;
  }

  // Individual straw strokes fanning out of a hay mound. Angles come from a
  // fixed golden-angle sequence — no randomness, same strokes every run.
  function strawStrokes(cx, cy, r, count, a0, a1) {
    const cols = ['#e8c25e', '#d9a441', '#b9852f', '#f0d47a'];
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.6;
    for (let k = 0; k < count; k += 1) {
      const ang = a0 + ((k * 2.39996) % (a1 - a0));
      const len = r * (0.25 + ((k * 37) % 10) / 33);
      const x0 = cx + Math.cos(ang) * r * 0.55;
      const y0 = cy + Math.sin(ang) * r * 0.55;
      ctx.strokeStyle = cols[k % cols.length];
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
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
    // Sun rim on the roof's west slope and the west wall.
    rimPath(state, 4, () => {
      ctx.beginPath();
      ctx.moveTo(bx - 14, GROUND_Y - 200);
      ctx.lineTo(bx + 40, GROUND_Y - 258);
      ctx.moveTo(bx, GROUND_Y - 198);
      ctx.lineTo(bx, GROUND_Y - 4);
    });
    plankWall(bx, GROUND_Y - 200, 260, 200);
    roofShingles(bx - 14, GROUND_Y - 200, bx + 40, GROUND_Y - 258, bx + 220, bx + 274, 3);
    ctx.fillStyle = mix('#6e271d', '#2e110b', d);
    ctx.fillRect(bx + 104, GROUND_Y - 120, 52, 120);
    // Door planks + handle.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + 121, GROUND_Y - 120);
    ctx.lineTo(bx + 121, GROUND_Y);
    ctx.moveTo(bx + 138, GROUND_Y - 120);
    ctx.lineTo(bx + 138, GROUND_Y);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#c8a86a';
    ctx.beginPath();
    ctx.arc(bx + 148, GROUND_Y - 58, 3, 0, Math.PI * 2);
    ctx.fill();
    // N6 (G1.1): the window used to sit at GROUND_Y - 178, inside the
    // y 415–470 band where a decor barn's roof slope runs — when a decor
    // barn overlapped this one, its roof slope sliced the window in half.
    // The wall runs down to GROUND_Y and every roof slope stays above
    // y 470, so the window now sits at GROUND_Y - 118 (y 502–532): fully
    // inside the wall, below every roof line. Door (bx+104..156) and
    // lantern (bx+174..186) are clear of it.
    litWindow(bx + 198, GROUND_Y - 118, 26, 30);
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
        rimPath(state, 3, () => {
          ctx.beginPath();
          ctx.arc(x, GROUND_Y - 78, 34, Math.PI * 0.85, Math.PI * 1.5);
        });
        ctx.fillStyle = mix('#5a3a22', '#1c130c', d);
        ctx.fillRect(x - 5, GROUND_Y - 58, 10, 58);
      } else if (item.type === 'bush') {
        ctx.fillStyle = mix('#55783c', '#122a1a', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 14, 22, 0, Math.PI * 2);
        ctx.arc(x + 20, GROUND_Y - 10, 16, 0, Math.PI * 2);
        ctx.fill();
        rimPath(state, 3, () => {
          ctx.beginPath();
          ctx.arc(x, GROUND_Y - 14, 22, Math.PI * 0.85, Math.PI * 1.5);
        });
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
        strawStrokes(x, GROUND_Y - 20, 26, 10, 0, Math.PI * 2);
        rimPath(state, 3, () => {
          ctx.beginPath();
          ctx.arc(x, GROUND_Y - 20, 26, Math.PI * 0.9, Math.PI * 1.5);
        });
        ctx.strokeStyle = mix('#b9852f', '#5a4218', d);
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 20, 18, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.type === 'fencepost') {
        ctx.fillStyle = mix('#7a5a38', '#241a10', d);
        ctx.fillRect(x, GROUND_Y - 44, 8, 44);
        ctx.fillRect(x - 14, GROUND_Y - 38, 36, 6);
        // Wood grain + nail heads.
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2, GROUND_Y - 42);
        ctx.lineTo(x + 2, GROUND_Y - 2);
        ctx.moveTo(x - 12, GROUND_Y - 36);
        ctx.lineTo(x + 20, GROUND_Y - 36);
        ctx.stroke();
        ctx.fillStyle = '#3a2a18';
        ctx.beginPath();
        ctx.arc(x + 4, GROUND_Y - 38, 1.8, 0, Math.PI * 2);
        ctx.fill();
        rimPath(state, 2, () => {
          ctx.beginPath();
          ctx.moveTo(x, GROUND_Y - 44);
          ctx.lineTo(x, GROUND_Y);
        });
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
        rimPath(state, 4, () => {
          ctx.beginPath();
          ctx.moveTo(x - 12, GROUND_Y - 150);
          ctx.lineTo(x + 75, GROUND_Y - 205);
          ctx.moveTo(x, GROUND_Y - 148);
          ctx.lineTo(x, GROUND_Y - 4);
        });
        plankWall(x, GROUND_Y - 150, 150, 150);
        roofShingles(x - 12, GROUND_Y - 150, x + 75, GROUND_Y - 205, x + 75, x + 162, 2);
        ctx.fillStyle = mix('#e8dcc0', '#8a7a5a', d);
        ctx.fillRect(x + 55, GROUND_Y - 84, 40, 84);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 68, GROUND_Y - 84);
        ctx.lineTo(x + 68, GROUND_Y);
        ctx.moveTo(x + 82, GROUND_Y - 84);
        ctx.lineTo(x + 82, GROUND_Y);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.fillStyle = '#c8a86a';
        ctx.beginPath();
        ctx.arc(x + 90, GROUND_Y - 42, 3, 0, Math.PI * 2);
        ctx.fill();
        litWindow(x + 112, GROUND_Y - 128, 20, 24);
        ctx.strokeStyle = mix('#e8dcc0', '#8a7a5a', d);
        ctx.beginPath();
        ctx.moveTo(x + 55, GROUND_Y - 84);
        ctx.lineTo(x + 95, GROUND_Y);
        ctx.moveTo(x + 95, GROUND_Y - 84);
        ctx.lineTo(x + 55, GROUND_Y);
        ctx.stroke();
      } else if (item.type === 'windmill') {
        // Tapered tower, lit from the left, board lines across it, blades
        // with a lit hub.
        const wg = ctx.createLinearGradient(x + 20, 0, x + 70, 0);
        wg.addColorStop(0, mix('#a8845a', '#3a2a1a', d));
        wg.addColorStop(1, mix('#8a6a44', '#2e2114', d));
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(x + 20, GROUND_Y);
        ctx.lineTo(x + 32, GROUND_Y - 150);
        ctx.lineTo(x + 58, GROUND_Y - 150);
        ctx.lineTo(x + 70, GROUND_Y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let h = 30; h < 150; h += 30) {
          const half = 25 - (h / 150) * 12;
          ctx.moveTo(x + 45 - half, GROUND_Y - h);
          ctx.lineTo(x + 45 + half, GROUND_Y - h);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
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
        ctx.fillStyle = mix('#f4e8c8', '#8a7a5a', d);
        ctx.beginPath();
        ctx.arc(x + 45, GROUND_Y - 150, 7, 0, Math.PI * 2);
        ctx.fill();
        rimPath(state, 2, () => {
          ctx.beginPath();
          ctx.moveTo(x + 20, GROUND_Y);
          ctx.lineTo(x + 32, GROUND_Y - 150);
        });
      }
    }
  }

  function ground(state) {
    const d = dusk(state);
    ctx.fillStyle = mix('#6b4a2f', '#2a2019', d);
    ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
    ctx.fillStyle = mix('#7d5a38', '#33291d', d);
    ctx.fillRect(0, GROUND_Y, VIEW.width, 10);
    // Warm pool of low sunlight on the ground, sun side (left). Fades as
    // the sun sets; at night the ground goes cold and dark instead.
    const sA = sunAlpha(state);
    if (sA > 0) {
      const pg = ctx.createRadialGradient(150, GROUND_Y + 34, 10, 150, GROUND_Y + 34, 430);
      pg.addColorStop(0, `rgba(255, 186, 96, ${0.15 * sA})`);
      pg.addColorStop(0.6, `rgba(255, 170, 80, ${0.07 * sA})`);
      pg.addColorStop(1, 'rgba(255, 170, 80, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, GROUND_Y, 620, VIEW.height - GROUND_Y);
    }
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
    // Pebbles and speckles on the dirt, scrolling with the world (fixed
    // hash positions — deterministic, same dirt every run).
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let i = 0; i < 40; i += 1) {
      const px = ((i * 373 - state.scrollX) % (VIEW.width + 40) + VIEW.width + 40) % (VIEW.width + 40) - 20;
      const py = GROUND_Y + 18 + ((i * 197) % 68);
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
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

  // Long shadows, cast to the RIGHT (away from the low sun on the left).
  // Length grows as the sun sinks: shadowLen = height * (0.9 + 2.0 * dusk).
  // One pass, right after the ground and before every object, so shadows
  // lie on the ground surface and never cover a hazard, pickup or the HUD.
  function groundShadow(x0, x1, height, d, alpha = 0.3, lift = 0) {
    const len = Math.min(430, height * (0.9 + d * 2.0) * (1 - Math.min(0.45, lift / 500)));
    if (len < 8) return;
    ctx.fillStyle = `rgba(16, 10, 5, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(x0, GROUND_Y + 3);
    ctx.lineTo(x1 + len, GROUND_Y + 3);
    ctx.lineTo(x1 + len - 20, GROUND_Y + 14);
    ctx.lineTo(x0 + 4, GROUND_Y + 14);
    ctx.closePath();
    ctx.fill();
  }

  function shadows(state) {
    const d = dusk(state);
    const sA = sunAlpha(state);
    if (sA <= 0) return; // no sun, no shadows — night is lit by the moon
    const a = 0.3 * sA;
    // Barn backdrop + decor barns (recomputed from the same formulas).
    if (state.phaseName === 'The Barn') {
      const bx = 980 - ((state.scrollX * 0.12) % 1500);
      groundShadow(bx - 14, bx + 274, 258, d, 0.32 * sA);
    }
    for (const item of state.decor) {
      const x = item.x;
      if (x < -260 || x > VIEW.width + 260) continue;
      if (item.type === 'tree') groundShadow(x - 5, x + 5, 112, d, a);
      else if (item.type === 'barn') groundShadow(x - 12, x + 162, 205, d, 0.32 * sA);
      else if (item.type === 'windmill') groundShadow(x + 20, x + 70, 150, d, a);
      else if (item.type === 'fencepost') groundShadow(x - 14, x + 22, 44, d, a * 0.8);
      else if (item.type === 'hay') groundShadow(x - 26, x + 26, 46, d, a);
      else if (item.type === 'bush') groundShadow(x - 22, x + 36, 30, d, a * 0.7);
    }
    for (const h of state.hazards) {
      if (h.kind === 'fence') groundShadow(h.x - 4, h.x + 50, 110, d, a);
      else if (h.kind === 'hay') groundShadow(h.x + 10, h.x + 74, 64, d, a);
      else if (h.kind === 'oven') groundShadow(h.x, h.x + 120, 128, d, a);
      else if (h.kind === 'knife') groundShadow(h.x, h.x + 54, 196, d, a);
    }
    for (const s of state.hideStacks) groundShadow(s.x, s.x + s.width, 100, d, 0.32 * sA);
    // Farmer (same screen-x formula as drawFarmer).
    const hidden = state.hide && state.hide.hidden;
    const fx = hidden ? 40 : PLAYER.x - 100 - state.gap * 7;
    if (fx >= -140) groundShadow(fx - 34, fx + 14, 128, d, a);
    // Turkey: the shadow stays on the ground and shortens as it jumps.
    const lift = GROUND_Y - PLAYER.height - state.turkey.y;
    groundShadow(PLAYER.x + 4, PLAYER.x + PLAYER.width - 4, 76, d, a, Math.max(0, lift));
  }

  function drawTurkey(state, opts = {}) {
    const t = state.turkey;
    const sliding = t.sliding;
    const top = sliding ? GROUND_Y - PLAYER.slideHeight : t.y;
    const cx = PLAYER.x + 32;
    const run = Math.sin(t.runCycle * 2.4);
    const squash = t.squash || 0;
    // Run bob: the body rises and falls with the stride (grounded only).
    const bobY = sliding ? 0 : (t.grounded ? run * 2 : 0);
    ctx.save();
    ctx.translate(cx, top + (sliding ? 40 : 76) + bobY);
    ctx.scale(1 + squash * 0.12, 1 - squash * 0.12);
    if (sliding) {
      // Low, stretched, beak forward — same layered treatment as standing.
      const bg = ctx.createRadialGradient(-16, -22, 4, -6, -16, 42);
      bg.addColorStop(0, '#b57e42');
      bg.addColorStop(0.6, '#8a5a2b');
      bg.addColorStop(1, '#6e4520');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(-6, -16, 34, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Belly scallops: overlapping feather rows on the low body.
      ctx.fillStyle = 'rgba(90, 58, 26, 0.5)';
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          ctx.beginPath();
          ctx.ellipse(-24 + c * 13, -20 + r * 8, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Layered tail feathers, fanned back along the ground.
      for (let i = 0; i < 4; i += 1) {
        ctx.save();
        ctx.translate(-36, -14);
        ctx.rotate(-0.5 - i * 0.28);
        ctx.fillStyle = i === 0 ? '#a06a33' : '#8a5a2b';
        ctx.beginPath();
        ctx.ellipse(-16, 0, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.lineTo(-32, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-16, 0, 20, 7, 0, Math.PI * 0.6, Math.PI * 1.4);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.fillStyle = '#d94f3d';
        ctx.beginPath();
        ctx.ellipse(-34, 0, 5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Head with shaded beak, snood and wattle.
      const hg = ctx.createRadialGradient(22, -26, 2, 26, -22, 15);
      hg.addColorStop(0, '#9a6a35');
      hg.addColorStop(1, '#6e4520');
      ctx.fillStyle = hg;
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
      ctx.fillStyle = '#d98a1a';
      ctx.beginPath();
      ctx.moveTo(36, -18);
      ctx.lineTo(46, -17);
      ctx.lineTo(36, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c23a2e';
      ctx.beginPath();
      ctx.ellipse(35, -15, 3, 6, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.ellipse(34, -12, 4, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c130c';
      ctx.beginPath();
      ctx.arc(29, -26, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(30, -27, 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const air = !t.grounded;
      // Fanned tail: a darker back row, then the front row with a shaft,
      // a red tip and a warm sheen on the sun side of every feather.
      for (let i = -1; i <= 1; i += 1) {
        ctx.save();
        ctx.translate(-26, -50);
        ctx.rotate(i * 0.55 - 0.1);
        ctx.fillStyle = '#6e4520';
        ctx.beginPath();
        ctx.ellipse(0, -26, 12, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (let i = -2; i <= 2; i += 1) {
        ctx.save();
        ctx.translate(-26, -52);
        ctx.rotate(i * 0.32 - 0.15);
        ctx.fillStyle = i === 0 ? '#a06a33' : '#8a5a2b';
        ctx.beginPath();
        ctx.ellipse(0, -24, 11, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(0, -46);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, -24, 11, 26, 0, Math.PI * 0.6, Math.PI * 1.4);
        ctx.stroke();
        ctx.lineWidth = 1;
        if (i === -2) {
          rimPath(state, 2, () => {
            ctx.beginPath();
            ctx.ellipse(0, -24, 11, 26, 0, Math.PI * 0.6, Math.PI * 1.4);
          });
        }
        ctx.fillStyle = '#d94f3d';
        ctx.beginPath();
        ctx.ellipse(0, -44, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Body: radial gradient — lit from the upper left (the low sun),
      // darker toward the lower right. Belly patch + feather scallops.
      const bg = ctx.createRadialGradient(-10, -48, 6, 0, -38, 48);
      bg.addColorStop(0, '#c08a4a');
      bg.addColorStop(0.55, '#8a5a2b');
      bg.addColorStop(1, '#6e4520');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, -38, 30, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9743a';
      ctx.beginPath();
      ctx.ellipse(6, -28, 18, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90, 58, 26, 0.5)';
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          ctx.beginPath();
          ctx.ellipse(-14 + c * 12, -52 + r * 11, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rimPath(state, 3, () => {
        ctx.beginPath();
        ctx.ellipse(0, -38, 30, 34, 0, Math.PI * 0.65, Math.PI * 1.35);
      });
      // Wing: three layered feathers, flapping harder in the air.
      const wingAng = air ? -0.9 : -0.25 + run * 0.18;
      ctx.save();
      ctx.translate(-4, -36);
      ctx.rotate(wingAng);
      ctx.fillStyle = '#5a3a1a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6e4520';
      ctx.beginPath();
      ctx.ellipse(2, -2, 15, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c4f26';
      ctx.beginPath();
      ctx.ellipse(4, -4, 11, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 22, 0, Math.PI * 0.6, Math.PI * 1.4);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.restore();
      // Legs with feet: three toes each, swinging with the stride.
      ctx.strokeStyle = '#f5a623';
      ctx.lineWidth = 5;
      const legSwing = air ? 0.5 : run * 0.55;
      const foot1x = -6 + Math.sin(legSwing) * 12;
      const foot2x = 8 + Math.sin(legSwing + Math.PI) * 12;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(foot1x, 0);
      ctx.moveTo(8, -8);
      ctx.lineTo(foot2x, 0);
      ctx.stroke();
      ctx.strokeStyle = '#e8912a';
      ctx.lineWidth = 3;
      for (const fx of [foot1x, foot2x]) {
        ctx.beginPath();
        ctx.moveTo(fx, 0);
        ctx.lineTo(fx - 5, 5);
        ctx.moveTo(fx, 0);
        ctx.lineTo(fx, 6);
        ctx.moveTo(fx, 0);
        ctx.lineTo(fx + 5, 5);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      // Head, beak, snood, wattle, eye.
      const hg = ctx.createRadialGradient(16, -70, 2, 20, -66, 16);
      hg.addColorStop(0, '#9a6a35');
      hg.addColorStop(1, '#6e4520');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(20, -66, 14, 0, Math.PI * 2);
      ctx.fill();
      rimPath(state, 2, () => {
        ctx.beginPath();
        ctx.arc(20, -66, 14, Math.PI * 0.7, Math.PI * 1.3);
      });
      ctx.fillStyle = '#f5a623';
      ctx.beginPath();
      ctx.moveTo(32, -70);
      ctx.lineTo(48, -64);
      ctx.lineTo(32, -58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d98a1a';
      ctx.beginPath();
      ctx.moveTo(32, -63);
      ctx.lineTo(44, -62);
      ctx.lineTo(32, -57);
      ctx.closePath();
      ctx.fill();
      // Snood: the red flap draping over the beak.
      ctx.fillStyle = '#c23a2e';
      ctx.beginPath();
      ctx.ellipse(33, -60, 3, 7, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.ellipse(28, -54, 4, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a82e22';
      ctx.beginPath();
      ctx.ellipse(29, -52, 2.5, 5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c130c';
      ctx.beginPath();
      ctx.arc(24, -70, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(25, -71, 1.2, 0, Math.PI * 2);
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
    // Body: long coat, lit from the left (the low sun), buttons down the
    // front and a shirt collar at the neck. Walk cycle: the arms swing in
    // opposition and the boots alternate under the hem (sin of state.time —
    // deterministic, same as the old bob).
    const walk = Math.sin(state.time * 9);
    const cg = ctx.createLinearGradient(-34, 0, 14, 0);
    cg.addColorStop(0, '#453c33');
    cg.addColorStop(0.5, '#2e2a26');
    cg.addColorStop(1, '#1f1b18');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-34, 0);
    ctx.lineTo(-28, -78);
    ctx.lineTo(6, -78);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    rimPath(state, 3, () => {
      ctx.beginPath();
      ctx.moveTo(-34, -2);
      ctx.lineTo(-28, -78);
      ctx.moveTo(-30, -104);
      ctx.lineTo(-28, -128);
    });
    // Shirt collar peeking above the coat.
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(-16, -78);
    ctx.lineTo(-6, -78);
    ctx.lineTo(-11, -68);
    ctx.closePath();
    ctx.fill();
    // Coat buttons.
    ctx.fillStyle = '#c8a86a';
    for (let b = 0; b < 3; b += 1) {
      ctx.beginPath();
      ctx.arc(-10, -58 + b * 18, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Boots stepping out from under the hem, alternating with the stride.
    ctx.fillStyle = '#1c1713';
    ctx.fillRect(-30 + walk * 5, -7, 15, 7);
    ctx.fillRect(-4 - walk * 5, -7, 15, 7);
    ctx.fillStyle = 'rgba(255, 196, 110, 0.35)';
    ctx.fillRect(-30 + walk * 5, -7, 3, 7);
    // Face: skin, grey beard, nose, eyes under the hat brim.
    ctx.fillStyle = '#d9a06a';
    ctx.beginPath();
    ctx.ellipse(-11, -92, 15, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8e0d0';
    ctx.beginPath();
    ctx.ellipse(-11, -84, 13, 9, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#c98d5a';
    ctx.beginPath();
    ctx.moveTo(-8, -92);
    ctx.lineTo(-4, -88);
    ctx.lineTo(-8, -86);
    ctx.closePath();
    ctx.fill();
    // Hat: crown + brim, with a dark red band and a lit top edge.
    ctx.fillStyle = '#3a2e22';
    ctx.fillRect(-34, -104, 46, 8);
    ctx.beginPath();
    ctx.moveTo(-30, -104);
    ctx.lineTo(-28, -128);
    ctx.lineTo(6, -128);
    ctx.lineTo(4, -104);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7c2d22';
    ctx.fillRect(-29, -108, 35, 6);
    ctx.strokeStyle = 'rgba(255, 220, 150, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-28, -128);
    ctx.lineTo(6, -128);
    ctx.stroke();
    ctx.lineWidth = 1;
    // Front arm reaching forward, swinging with the stride.
    ctx.strokeStyle = '#2e2a26';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.lineTo(30 + walk * 6, -52 - walk * 4);
    ctx.stroke();
    ctx.lineWidth = 1;
    // Back arm holding the lantern, swinging the other way.
    ctx.strokeStyle = '#2e2a26';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-26, -66);
    ctx.lineTo(-52 - walk * 5, -72 + walk * 3);
    ctx.stroke();
    ctx.lineWidth = 1;
    const lx = -58 - walk * 5;
    const ly = -76 + walk * 3;
    // Lantern in the back hand: glass, bright core, cap and handle.
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(lx - 6, ly, 12, 16);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(lx - 3, ly + 4, 6, 8);
    ctx.fillStyle = '#2e2a26';
    ctx.fillRect(lx - 8, ly - 4, 16, 5);
    ctx.fillRect(lx - 8, ly + 16, 16, 4);
    ctx.strokeStyle = '#2e2a26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly - 4, 6, Math.PI, 0);
    ctx.stroke();
    ctx.lineWidth = 1;
    // Eyes glinting under the hat.
    ctx.fillStyle = '#1c130c';
    ctx.fillRect(-18, -95, 4, 3);
    ctx.fillRect(-8, -95, 4, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-17, -95, 1.5, 1.5);
    ctx.fillRect(-7, -95, 1.5, 1.5);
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
        // Wood grain on rails and posts + nail heads at every joint.
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const ry of [-93, -59, -25]) {
          ctx.moveTo(h.x - 2, GROUND_Y + ry);
          ctx.lineTo(h.x + 48, GROUND_Y + ry);
        }
        ctx.moveTo(h.x + 3, GROUND_Y - 108);
        ctx.lineTo(h.x + 3, GROUND_Y - 2);
        ctx.moveTo(h.x + 39, GROUND_Y - 108);
        ctx.lineTo(h.x + 39, GROUND_Y - 2);
        ctx.stroke();
        ctx.fillStyle = '#3a2a18';
        for (const ry of [-91, -57, -23]) {
          for (const px of [5, 41]) {
            ctx.beginPath();
            ctx.arc(h.x + px, GROUND_Y + ry, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        rimPath(state, 2, () => {
          ctx.beginPath();
          ctx.moveTo(h.x, GROUND_Y - 110);
          ctx.lineTo(h.x, GROUND_Y);
          ctx.moveTo(h.x - 4, GROUND_Y - 96);
          ctx.lineTo(h.x + 50, GROUND_Y - 96);
        });
      } else if (h.kind === 'hay') {
        ctx.fillStyle = mix('#d9a441', '#7a5a20', d);
        ctx.beginPath();
        ctx.arc(h.x + 42, GROUND_Y - 32, 32, 0, Math.PI * 2);
        ctx.fill();
        strawStrokes(h.x + 42, GROUND_Y - 32, 32, 14, 0, Math.PI * 2);
        rimPath(state, 3, () => {
          ctx.beginPath();
          ctx.arc(h.x + 42, GROUND_Y - 32, 32, Math.PI * 0.9, Math.PI * 1.5);
        });
        ctx.strokeStyle = mix('#b9852f', '#5a4218', d);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.x + 42, GROUND_Y - 32, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      } else if (h.kind === 'oven') {
        // Brick oven with a fire mouth and chimney. Bricks vary shade to
        // shade (checkerboard), the fire flickers with sin(state.time) and
        // the chimney breathes three slow smoke puffs, all deterministic.
        ctx.fillStyle = mix('#9a4a38', '#4a211a', d);
        ctx.fillRect(h.x, GROUND_Y - 96, 120, 96);
        rimPath(state, 3, () => {
          ctx.beginPath();
          ctx.moveTo(h.x, GROUND_Y - 96);
          ctx.lineTo(h.x, GROUND_Y);
        });
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 4; c += 1) {
            ctx.fillStyle = (r + c) % 2 === 0 ? mix('#7c382a', '#381610', d) : mix('#a85440', '#4a1e16', d);
            ctx.fillRect(h.x + 6 + c * 30, GROUND_Y - 88 + r * 26, 24, 4);
            ctx.fillRect(h.x + 6 + c * 30, GROUND_Y - 84 + r * 26, 24, 18);
          }
        }
        // Chimney + cap.
        ctx.fillStyle = mix('#7c382a', '#381610', d);
        ctx.fillRect(h.x + 88, GROUND_Y - 128, 20, 34);
        ctx.fillStyle = mix('#5a2a20', '#2a100c', d);
        ctx.fillRect(h.x + 84, GROUND_Y - 132, 28, 6);
        // Smoke puffs: rise and loop on a fixed 5 s cycle per puff.
        for (let i = 0; i < 3; i += 1) {
          const cyc = ((state.time * 0.25 + i / 3) % 1);
          const px = h.x + 98 + Math.sin(state.time * 0.9 + i * 2.1) * (4 + cyc * 10);
          const py = GROUND_Y - 138 - cyc * 56;
          ctx.fillStyle = `rgba(200, 200, 200, ${(1 - cyc) * 0.28})`;
          ctx.beginPath();
          ctx.arc(px, py, 5 + cyc * 9, 0, Math.PI * 2);
          ctx.fill();
        }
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
        // Flickering flame: inner radius breathes with sin(state.time).
        const flick = 1 + Math.sin(state.time * 7 + h.x * 0.01) * 0.18;
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(h.x + 60, GROUND_Y - 22, 15 * flick, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#ff6b1e';
        ctx.beginPath();
        ctx.arc(h.x + 60, GROUND_Y - 22, 8 * flick, Math.PI, 0);
        ctx.fill();
        // Embers glowing in the mouth.
        ctx.fillStyle = '#ffd28a';
        for (let e = 0; e < 3; e += 1) {
          ctx.beginPath();
          ctx.arc(h.x + 44 + e * 16, GROUND_Y - 10 - (e % 2) * 4, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.kind === 'knife') {
        // A carving knife on a wooden frame, blade at head height.
        ctx.fillStyle = mix('#7a5a38', '#241a10', d);
        ctx.fillRect(h.x, GROUND_Y - 196, 8, 196);
        ctx.fillRect(h.x + 46, GROUND_Y - 196, 8, 196);
        ctx.fillRect(h.x, GROUND_Y - 196, 54, 10);
        rimPath(state, 2, () => {
          ctx.beginPath();
          ctx.moveTo(h.x, GROUND_Y - 196);
          ctx.lineTo(h.x, GROUND_Y);
        });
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
      rimPath(state, 4, () => {
        ctx.beginPath();
        ctx.ellipse(s.x + 65, GROUND_Y - 50, 65, 50, 0, Math.PI * 1.02, Math.PI * 1.5);
      });
      strawStrokes(s.x + 65, GROUND_Y - 50, 58, 22, Math.PI, Math.PI * 2);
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
  // Same layered treatment as the standing tail: shaft, tip, sheen, rim.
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
    // Darker back row first, then the front row that peeks over the top.
    for (let i = -1; i <= 1; i += 1) {
      ctx.save();
      ctx.translate(midX + i * 22, topY + 8);
      ctx.rotate(i * 0.45);
      ctx.fillStyle = '#6e4520';
      ctx.beginPath();
      ctx.ellipse(0, -16, 11, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = -1; i <= 1; i += 1) {
      ctx.save();
      ctx.translate(midX + i * 16, topY + 4);
      ctx.rotate(i * 0.35);
      ctx.fillStyle = i === 0 ? '#a06a33' : '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(0, -18, 10, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a3a1a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, -18, 10, 20, 0, Math.PI * 0.6, Math.PI * 1.4);
      ctx.stroke();
      ctx.lineWidth = 1;
      if (i === -1) {
        rimPath(state, 2, () => {
          ctx.beginPath();
          ctx.ellipse(0, -18, 10, 20, 0, Math.PI * 0.6, Math.PI * 1.4);
        });
      }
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
    ctx.fillStyle = '#a82e22';
    ctx.beginPath();
    ctx.ellipse(midX + 27, topY + 4, 2.5, 5, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (p.kind === 'corn') {
        const bob = Math.sin(state.time * 4 + p.x * 0.05) * 3;
        ctx.save();
        ctx.translate(p.x + 17, p.y + 22 + bob);
        // Gradient cob: lit on the left (the low sun), kernel rows in two
        // alternating shades, a bright edge highlight on the sun side.
        const cg = ctx.createLinearGradient(-12, 0, 12, 0);
        cg.addColorStop(0, '#ffe066');
        cg.addColorStop(0.5, '#f5c542');
        cg.addColorStop(1, '#d9a41e');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9a41e';
        for (let r = -1; r <= 1; r += 1) {
          ctx.fillRect(-9, r * 9, 18, 2);
        }
        ctx.fillStyle = '#b9852f';
        for (let r = -2; r <= 2; r += 1) {
          ctx.fillRect(-2, r * 7, 4, 2);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.beginPath();
        ctx.ellipse(-7, -4, 3, 10, 0.2, 0, Math.PI * 2);
        ctx.fill();
        // Husk: two shaded leaves with a centre vein.
        const hg = ctx.createLinearGradient(-18, 0, 18, 0);
        hg.addColorStop(0, '#6a9a4a');
        hg.addColorStop(1, '#3a5c2a');
        ctx.fillStyle = hg;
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
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-12, 12);
        ctx.lineTo(-16, 20);
        ctx.moveTo(12, 12);
        ctx.lineTo(16, 20);
        ctx.stroke();
        ctx.restore();
      } else {
        const bob = Math.sin(state.time * 3 + p.x * 0.05) * 3;
        ctx.save();
        ctx.translate(p.x + 26, p.y + 24 + bob);
        // Gradient pumpkin, lit from the upper left; three ridge curves,
        // a bright spot, and a shaded curling stem.
        const pg = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
        pg.addColorStop(0, '#f08a3a');
        pg.addColorStop(0.6, '#e8722a');
        pg.addColorStop(1, '#c25a1a');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c25a1a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120, 50, 10, 0.5)';
        ctx.beginPath();
        ctx.ellipse(-8, 0, 7, 19, 0.15, 0, Math.PI * 2);
        ctx.ellipse(8, 0, 7, 19, -0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 220, 170, 0.5)';
        ctx.beginPath();
        ctx.ellipse(-10, -9, 6, 4, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4a7c3a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.quadraticCurveTo(4, -28, 10, -28);
        ctx.stroke();
        ctx.strokeStyle = '#2e5222';
        ctx.lineWidth = 1;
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
    // Distance progress: the forest is the goal. N1 (G1.1): the label used
    // to sit INSIDE the bar, drawn twice and clipped at the fill edge — the
    // fill boundary cut numbers mid-digit ("698 m / 150|0 m"). The label now
    // sits BELOW the bar, one colour, never clipped, so a number can never
    // be split. Same below-the-bar placement as the FARMER meter.
    const prog = Math.min(1, state.distance / GOAL_M);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(330, 22, 420, 18);
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(330, 22, 420 * prog, 18);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText(`${fmtM(state.distance)} m / ${fmtM(GOAL_M)} m — ${state.phaseName}`, 540, 56);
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
    clouds(state);
    hills(state);
    godRays(state);
    barnBackdrop(state);
    decor(state);
    ground(state);
    shadows(state);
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

