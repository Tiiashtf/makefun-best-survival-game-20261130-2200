// Ashen Vale — everything the eye sees: the vale, the wanderer, the wolves,
// the firelight that holds the night back, and a HUD drawn in the same earthy
// art as the world.
import { VIEW_W, VIEW_H, PALETTE, DAY_LENGTH, DAYS_TO_WIN, RECIPES } from './config.js';
import { clamp, lerp } from './random.js';
import { labelOf } from './world.js';

const ITEM_COLORS = { wood: '#a9713d', stone: '#8d8d94', berry: '#c94f6d', fiber: '#c9b458', pelt: '#5a5f6e', meal: '#e8a13c' };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0 };
  }

  /** Keep the wanderer centred, clamped to the vale's edges. */
  follow(player, worldW, worldH) {
    this.camera.x = clamp(player.x - VIEW_W / 2, 0, worldW - VIEW_W);
    this.camera.y = clamp(player.y - VIEW_H / 2, 0, worldH - VIEW_H);
  }

  draw(game) {
    const { ctx } = this;
    const { world, player, wolves } = game;
    this.follow(player, 2600, 1900);
    const cam = this.camera;
    const light = world.daylight();
    const night = 1 - light;

    // Sky-tinted ground: green by day, cold blue-green by night.
    const ground = mixColor(PALETTE.grassDay, PALETTE.grassNight, night);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.drawGroundDetail(ctx, cam, world, night);

    // The pond, ringed with reeds.
    const pond = world.pond;
    ctx.fillStyle = mixColor(PALETTE.pond, PALETTE.pondNight, night);
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 230, 200, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x - 34, pond.y - cam.y - 18, 42, 10, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // Structures (palisades under everything, fires above), then resources.
    for (const s of world.structures) if (s.kind === 'wall') this.drawWall(ctx, s, cam);
    for (const r of world.resources) this.drawResource(ctx, r, cam, world, night);
    for (const s of world.structures) if (s.kind === 'campfire') this.drawCampfire(ctx, s, cam, world, game.frozen);
    for (const w of wolves.list) if (!w.dead) this.drawWolf(ctx, w, cam, night);
    this.drawPlayer(ctx, player, cam);
    this.drawParticles(ctx, world, cam);
    this.drawFloaters(ctx, world, cam);

    // Night falls as a dark veil, then firelight punches holes in it.
    if (night > 0.04) {
      ctx.fillStyle = `rgba(8, 14, 38, ${0.62 * night})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalCompositeOperation = 'lighter';
      this.punchLight(ctx, player.x - cam.x, player.y - cam.y, 95, 0.3);
      if (player.torchTimer > 0) {
        this.punchLight(ctx, player.x - cam.x, player.y - cam.y, 130, 0.32);
      }
      for (const s of world.structures) {
        if (s.kind === 'campfire' && s.lit) {
          const flicker = 1 + Math.sin(s.flicker) * 0.06;
          this.punchLight(ctx, s.x - cam.x, s.y - cam.y, RECIPES.campfire.light * 0.85 * flicker, 0.38);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Rain streaks and night fireflies sit above the world, below the HUD.
    if (world.weather === 'rain') this.drawRain(ctx, world, cam);
    if (night > 0.4) this.drawFireflies(ctx, world, cam);

    this.drawHud(ctx, game);
  }

  punchLight(ctx, x, y, radius, strength) {
    const g = ctx.createRadialGradient(x, y, 6, x, y, radius);
    g.addColorStop(0, `rgba(255, 180, 80, ${strength})`);
    g.addColorStop(0.55, `rgba(255, 150, 60, ${strength * 0.4})`);
    g.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGroundDetail(ctx, cam, world, night) {
    // Scattered grass tufts and pebbles, seeded by position so they never move.
    const step = 64;
    const x0 = Math.floor(cam.x / step) * step;
    const y0 = Math.floor(cam.y / step) * step;
    for (let gx = x0; gx < cam.x + VIEW_W + step; gx += step) {
      for (let gy = y0; gy < cam.y + VIEW_H + step; gy += step) {
        const h = hash2(gx, gy);
        if (h < 0.4) continue;
        const sx = gx - cam.x + (h * 37) % 40;
        const sy = gy - cam.y + ((h * 91) % 40);
        ctx.strokeStyle = mixColor('#2e6b34', '#143220', night);
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 3, sy - 7);
        ctx.moveTo(sx + 5, sy);
        ctx.lineTo(sx + 8, sy - 6);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // A worn dirt path from the spawn clearing toward the pond.
    ctx.strokeStyle = mixColor('#8a6b48', '#463c32', night);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1300 - cam.x, 950 - cam.y);
    ctx.quadraticCurveTo(1600 - cam.x, 800 - cam.y, 1870 - cam.x, 570 - cam.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawResource(ctx, r, cam, world, night) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    if (x < -80 || x > VIEW_W + 80 || y < -100 || y > VIEW_H + 80) return;
    const sway = Math.sin(world.time * 1.2 + r.sway) * 2;
    if (r.hitsLeft <= 0) {
      // A harvested stump or picked bush, growing back.
      if (r.kind === 'pine' || r.kind === 'oak') {
        ctx.fillStyle = '#6b4a2c';
        ctx.beginPath();
        ctx.ellipse(x, y, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (r.kind === 'pine') {
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 4, y - 8, 8, 26);
      ctx.fillStyle = PALETTE.pine;
      for (let i = 0; i < 3; i += 1) {
        const w = 44 - i * 11;
        const ty = y - 14 - i * 22;
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + sway * (i + 1) * 0.3, ty + 18);
        ctx.lineTo(x + sway * (i + 1) * 0.3, ty - 16);
        ctx.lineTo(x + w / 2 + sway * (i + 1) * 0.3, ty + 18);
        ctx.closePath();
        ctx.fill();
      }
    } else if (r.kind === 'oak') {
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 5, y - 20, 10, 38);
      ctx.fillStyle = PALETTE.oakLeaf;
      ctx.beginPath();
      ctx.arc(x - 16 + sway, y - 30, 20, 0, Math.PI * 2);
      ctx.arc(x + 16 + sway, y - 30, 20, 0, Math.PI * 2);
      ctx.arc(x + sway, y - 48, 24, 0, Math.PI * 2);
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(x - r.size, y + 8);
      ctx.lineTo(x - r.size * 0.6, y - r.size * 0.8);
      ctx.lineTo(x + r.size * 0.5, y - r.size);
      ctx.lineTo(x + r.size, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(x - r.size * 0.7, y + 4);
      ctx.lineTo(x - r.size * 0.4, y - r.size * 0.6);
      ctx.lineTo(x + r.size * 0.4, y - r.size * 0.7);
      ctx.lineTo(x + r.size * 0.7, y + 4);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'berry') {
      ctx.fillStyle = '#3f6b2e';
      ctx.beginPath();
      ctx.arc(x, y - 6, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 3 + r.amount; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 12, y - 6 + Math.sin(a) * 10, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (r.kind === 'fiber') {
      ctx.strokeStyle = PALETTE.fiber;
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 5, y + 4);
        ctx.quadraticCurveTo(x + i * 7 + sway, y - 12, x + i * 9 + sway * 1.5, y - 20);
        ctx.stroke();
      }
    } else if (r.kind === 'flower') {
      ctx.strokeStyle = '#3f6b2e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x, y - 10);
      ctx.stroke();
      ctx.fillStyle = ['#e8e4f2', '#f2c94c', '#e88bb0'][Math.floor(hash2(r.x, r.y) * 3)];
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 5, y - 12 + Math.sin(a) * 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // A hurt resource shows its remaining hits as cracks.
    if (r.hitsLeft < r.maxHits && r.kind !== 'flower') {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      const w = 26 * (1 - r.hitsLeft / r.maxHits);
      ctx.beginPath();
      ctx.moveTo(x - w, y - 58);
      ctx.lineTo(x + w, y - 58);
      ctx.stroke();
    }
  }

  drawWall(ctx, s, cam) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(x - 26, y - 26, 52, 30);
    ctx.fillStyle = '#8a6b48';
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 10 - 4, y - 30);
      ctx.lineTo(x + i * 10, y - 40);
      ctx.lineTo(x + i * 10 + 4, y - 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x - 26, y - 26, 52, 6);
    if (s.hp < RECIPES.wall.hp) {
      ctx.fillStyle = '#3a2a18';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`♥ ${s.hp}`, x, y - 46);
    }
  }

  drawCampfire(ctx, s, cam, world, frozen = false) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 2);
    ctx.lineTo(x + 16, y + 6);
    ctx.moveTo(x + 16, y - 2);
    ctx.lineTo(x - 16, y + 6);
    ctx.stroke();
    if (s.lit) {
      const fl = 1 + Math.sin(s.flicker) * 0.18;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(x - 12, y);
      ctx.quadraticCurveTo(x - 14, y - 26 * fl, x, y - 34 * fl);
      ctx.quadraticCurveTo(x + 14, y - 26 * fl, x + 12, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.quadraticCurveTo(x - 7, y - 14 * fl, x, y - 20 * fl);
      ctx.quadraticCurveTo(x + 7, y - 14 * fl, x + 6, y);
      ctx.closePath();
      ctx.fill();
      if (!frozen) world.campfireSparks(s);
    } else {
      ctx.fillStyle = 'rgba(60,60,60,0.7)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OUT — press E with wood', x, y - 24);
    }
  }

  drawWolf(ctx, w, cam, night) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const bob = Math.sin(w.phase) * 2;
    const body = night > 0.5 ? PALETTE.wolfDark : PALETTE.wolf;
    ctx.fillStyle = body;
    // Body, head, ears, tail — a lean grey hunter, readable at a glance.
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = w.state === 'chase' ? 1 : -1;
    ctx.beginPath();
    ctx.arc(x + 24 * dir, y - 6 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 18 * dir, y - 14 + bob);
    ctx.lineTo(x + 22 * dir, y - 24 + bob);
    ctx.lineTo(x + 26 * dir, y - 13 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 22, y + bob);
    ctx.quadraticCurveTo(x - 38, y - 8 + bob, x - 30, y - 16 + bob);
    ctx.quadraticCurveTo(x - 24, y - 6 + bob, x - 20, y - 2 + bob);
    ctx.closePath();
    ctx.fill();
    // Legs mid-stride.
    ctx.strokeStyle = body;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 8 + bob);
    ctx.lineTo(x - 16, y + 18 - bob);
    ctx.moveTo(x + 14, y + 8 + bob);
    ctx.lineTo(x + 16, y + 18 + bob);
    ctx.stroke();
    // Eyes: two ember dots that give the threat away in the dark.
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.arc(x + 26 * dir, y - 8 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(x + 20 * dir, y - 8 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Wounds show as red ticks.
    for (let i = 0; i < 3 - w.hp; i += 1) {
      ctx.strokeStyle = '#c94f6d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 10 + i * 8, y - 16);
      ctx.lineTo(x - 6 + i * 8, y - 10);
      ctx.stroke();
    }
  }

  drawPlayer(ctx, p, cam) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(Date.now() / 90) * 2 : 0;
    const flip = Math.cos(p.facing) < 0 ? -1 : 1;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak, hood, face, and the axe over the shoulder.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 14);
    ctx.quadraticCurveTo(x - 15, y - 8, x, y - 12);
    ctx.quadraticCurveTo(x + 15, y - 8, x + 13, y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(x, y - 14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(x + 4 * flip, y - 13, 6, 0, Math.PI * 2);
    ctx.fill();
    // The axe: it swings when the wanderer works.
    const swing = p.swingAnim > 0 ? Math.sin((p.swingAnim / 0.22) * Math.PI) * 1.4 : 0;
    const axeAngle = p.facing + (p.swingAnim > 0 ? -0.9 + swing : -0.5);
    const ax = x + Math.cos(axeAngle) * 16;
    const ay = y - 4 + Math.sin(axeAngle) * 16;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#c9c9d2';
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.fill();
    // Torch glow in hand.
    if (p.torchTimer > 0) {
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.arc(x - 14 * flip, y - 6, 4 + Math.sin(Date.now() / 120) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gather progress ring above the head.
    if (p.gatherTarget && p.gatherProgress > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y - 34, 12, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
      ctx.stroke();
    }
    // Blueprint ghost at the mouse.
    if (p.blueprint) this.drawGhost(ctx, p, cam);
  }

  drawGhost(ctx, p, cam) {
    const gx = p._ghostX - cam.x;
    const gy = p._ghostY - cam.y;
    if (gx === undefined || Number.isNaN(gx)) return;
    ctx.globalAlpha = 0.55;
    if (p.blueprint === 'campfire') {
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.arc(gx, gy - 8, 12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8a6b48';
      ctx.fillRect(gx - 26, gy - 26, 52, 30);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(gx, gy, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawParticles(ctx, world, cam) {
    for (const p of world.particles) {
      ctx.globalAlpha = clamp(p.life * 1.6, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - cam.x - p.size / 2, p.y - cam.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx, world, cam) {
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = '#fff6d8';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  drawRain(ctx, world, cam) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of world.rainDrops) {
      const sx = d.x - cam.x;
      const sy = d.y - cam.y;
      if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 4, sy + 14);
    }
    ctx.stroke();
  }

  drawFireflies(ctx, world, cam) {
    const t = world.time;
    for (let i = 0; i < 14; i += 1) {
      const fx = (hash2(i, 7) * 2600 + Math.sin(t * 0.4 + i * 2) * 40) - cam.x;
      const fy = (hash2(i, 13) * 1900 + Math.cos(t * 0.3 + i) * 30) - cam.y;
      if (fx < 0 || fx > VIEW_W || fy < 0 || fy > VIEW_H) continue;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i * 1.7));
      ctx.fillStyle = `rgba(220, 255, 140, ${0.7 * glow})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- HUD: health, hunger, the day dial, the pack and the craft panel ----
  drawHud(ctx, game) {
    const { world, player, wolves } = game;
    ctx.textAlign = 'left';
    // Top-left panel: health, hunger, warmth.
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(ctx, 14, 14, 268, 108, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('HEALTH', 26, 36);
    ctx.fillText('HUNGER', 26, 64);
    ctx.fillText('WARMTH', 26, 92);
    this.bar(ctx, 96, 24, 172, 14, player.hp / 100, PALETTE.barHealth);
    this.bar(ctx, 96, 52, 172, 14, player.hunger / 100, PALETTE.barHunger);
    this.bar(ctx, 96, 80, 172, 14, player.warmth, '#6db7e8');
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(`${Math.ceil(player.hp)}`, 272 - 0, 36);
    // Top-centre: the goal.
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(ctx, VIEW_W / 2 - 190, 14, 380, 34, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    const goal = player.alive
      ? `Survive ${DAYS_TO_WIN} days in Ashen Vale — Day ${world.day} of ${DAYS_TO_WIN}`
      : 'The vale keeps what it takes.';
    ctx.fillText(goal, VIEW_W / 2, 37);
    ctx.textAlign = 'left';
    // Top-right: the day dial — sun by day, moon by night.
    this.drawDayDial(ctx, world);
    // Bottom-centre: the pack — wood, stone, berries, fiber, pelts, meals.
    this.drawPack(ctx, player);
    // Bottom-left: crafting — what each key builds and what it costs.
    this.drawCraftPanel(ctx, player);
    // Bottom-right: controls reminder.
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(ctx, VIEW_W - 258, VIEW_H - 92, 244, 78, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '12px sans-serif';
    ctx.fillText('WASD move · Click axe · E gather', VIEW_W - 246, VIEW_H - 68);
    ctx.fillText('F eat berry · G eat meal · C cook', VIEW_W - 246, VIEW_H - 50);
    ctx.fillText('1 campfire · 2 torch · 3 palisade', VIEW_W - 246, VIEW_H - 32);
    // Wolves warning.
    if (wolves.hunting() > 0) {
      ctx.fillStyle = 'rgba(120, 20, 20, 0.85)';
      roundRect(ctx, VIEW_W / 2 - 110, 56, 220, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd9d9';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`⚠ ${wolves.hunting()} ASH ${wolves.hunting() === 1 ? 'WOLF' : 'WOLVES'} HUNTING`, VIEW_W / 2, 76);
      ctx.textAlign = 'left';
    }
    // Toasts: short-lived messages above the pack.
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    game.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(t.life, 0, 1);
      ctx.fillStyle = PALETTE.hudText;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      const y = VIEW_H - 132 - i * 22;
      ctx.strokeText(t.text, VIEW_W / 2, y);
      ctx.fillText(t.text, VIEW_W / 2, y);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    if (game.state === 'title') this.drawTitle(ctx, game);
    if (game.state === 'over') this.drawEnd(ctx, game, false);
    if (game.state === 'win') this.drawEnd(ctx, game, true);
  }

  bar(ctx, x, y, w, h, frac, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) {
      roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
      ctx.fill();
    }
  }

  drawDayDial(ctx, world) {
    const cx = VIEW_W - 64;
    const cy = 58;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    const frac = world.time / DAY_LENGTH;
    const angle = -Math.PI / 2 + frac * Math.PI * 2;
    const sx = cx + Math.cos(angle) * 28;
    const sy = cy + Math.sin(angle) * 28;
    const isNight = world.isNight();
    // The sun or moon rides the dial's rim.
    ctx.fillStyle = isNight ? '#e8e4f2' : '#ffd23c';
    ctx.beginPath();
    ctx.arc(sx, sy, isNight ? 9 : 11, 0, Math.PI * 2);
    ctx.fill();
    if (isNight) {
      ctx.fillStyle = PALETTE.hudBg;
      ctx.beginPath();
      ctx.arc(sx + 4, sy - 2, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.phase().toUpperCase(), cx, cy + 56);
    ctx.fillText(`DAY ${world.day}`, cx, cy + 72);
    ctx.textAlign = 'left';
  }

  drawPack(ctx, player) {
    const items = ['wood', 'stone', 'berry', 'fiber', 'pelt', 'meal'];
    const slot = 62;
    const gap = 8;
    const total = items.length * slot + (items.length - 1) * gap;
    const x0 = VIEW_W / 2 - total / 2;
    const y0 = VIEW_H - 76;
    items.forEach((item, i) => {
      const x = x0 + i * (slot + gap);
      ctx.fillStyle = PALETTE.hudBg;
      roundRect(ctx, x, y0, slot, slot, 8);
      ctx.fill();
      ctx.fillStyle = ITEM_COLORS[item];
      ctx.beginPath();
      ctx.arc(x + slot / 2, y0 + 22, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(player.inventory[item] ?? 0), x + slot / 2, y0 + 52);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '11px sans-serif';
      ctx.fillText(labelOf(item), x + slot / 2, y0 + 74 - 14);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PACK', VIEW_W / 2, y0 - 6);
    ctx.textAlign = 'left';
  }

  drawCraftPanel(ctx, player) {
    const rows = [
      { key: '1', name: 'Campfire', cost: '3 wood + 2 stone', ok: player.has(RECIPES.campfire.cost) },
      { key: '2', name: 'Torch', cost: '1 wood + 1 fiber', ok: player.has(RECIPES.torch.cost) },
      { key: '3', name: 'Palisade', cost: '4 wood', ok: player.has(RECIPES.wall.cost) },
    ];
    ctx.fillStyle = PALETTE.hudBg;
    roundRect(ctx, 14, VIEW_H - 128, 218, 114, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('BUILD  (click to place)', 26, VIEW_H - 106);
    ctx.font = '12px sans-serif';
    rows.forEach((r, i) => {
      const y = VIEW_H - 84 + i * 22;
      ctx.fillStyle = r.ok ? '#bfe8a8' : '#8a8a8a';
      ctx.fillText(`[${r.key}] ${r.name}`, 26, y);
      ctx.fillStyle = r.ok ? PALETTE.hudText : '#8a8a8a';
      ctx.fillText(r.cost, 118, y);
    });
    if (player.torchTimer > 0) {
      ctx.fillStyle = '#ffd23c';
      ctx.fillText(`Torch: ${Math.ceil(player.torchTimer)}s`, 26, VIEW_H - 20);
    }
  }

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(10, 16, 10, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e8d5';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('ASHEN VALE', VIEW_W / 2, 250);
    ctx.font = '20px Georgia, serif';
    ctx.fillStyle = '#ffd23c';
    ctx.fillText('Survive three days. Mind the dark.', VIEW_W / 2, 292);
    ctx.fillStyle = '#f2e8d5';
    ctx.font = '16px sans-serif';
    ctx.fillText('Gather wood, stone and berries by day. Build a campfire before dusk.', VIEW_W / 2, 340);
    ctx.fillText('Ash wolves hunt at night — firelight keeps them back, an axe keeps them honest.', VIEW_W / 2, 366);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#bfe8a8';
    ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 430);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#c9c2ae';
    ctx.fillText('WASD move · Click axe · E gather · F eat · 1/2/3 build · M mute', VIEW_W / 2, 470);
    ctx.textAlign = 'left';
  }

  drawEnd(ctx, game, won) {
    ctx.fillStyle = won ? 'rgba(20, 40, 20, 0.66)' : 'rgba(30, 8, 8, 0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e8d5';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText(won ? 'YOU SURVIVED THE VALE' : 'THE VALE KEEPS YOU', VIEW_W / 2, 260);
    ctx.font = '18px sans-serif';
    const { player, world } = game;
    ctx.fillText(
      `Days survived: ${world.day - 1} · Gathered: ${player.gathered} · Built: ${player.crafted} · Pelts: ${player.inventory.pelt}`,
      VIEW_W / 2, 310,
    );
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#bfe8a8';
    ctx.fillText('Press R to wander the vale again', VIEW_W / 2, 370);
    ctx.textAlign = 'left';
  }
}

/** Deterministic 0..1 hash of a grid point, for stable ground detail. */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Mix two hex colours by t (0 = a, 1 = b). */
function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
