// Ashen Vale — the ash wolves: they come with the dark, circle the firelight,
// and chew on whatever stands between them and the wanderer.
import { WOLF_SPEED, WOLF_HP, WOLF_BITE, WOLF_BITE_COOLDOWN, WOLF_FIRE_KEEPOUT } from './config.js';
import { dist, clamp, mulberry32 } from './random.js';

export class Wolves {
  constructor() {
    this.list = [];
    this.spawnedTonight = 0;
    this.rng = mulberry32(777);
  }

  reset() {
    this.list = [];
    this.spawnedTonight = 0;
  }

  /** At dusk the pack comes: count wolves at the vale's edges. */
  spawnNight(count, world, player) {
    for (let i = 0; i < count; i += 1) {
      const angle = this.rng() * Math.PI * 2;
      const x = clamp(player.x + Math.cos(angle) * 620, 60, 2540);
      const y = clamp(player.y + Math.sin(angle) * 620, 60, 1840);
      this.list.push({
        x, y,
        hp: WOLF_HP,
        state: 'stalk',
        attackCd: 0,
        howlCd: 1 + this.rng() * 3,
        phase: this.rng() * Math.PI * 2,
        dead: false,
        chewTarget: null,
      });
    }
    this.spawnedTonight = count;
  }

  /** The nearest living wolf inside an arc in front of a point (for the axe). */
  nearestInArc(x, y, facing, range) {
    let best = null;
    let bestD = range;
    for (const w of this.list) {
      if (w.dead) continue;
      const d = dist(x, y, w.x, w.y);
      if (d > bestD) continue;
      const angle = Math.atan2(w.y - y, w.x - x);
      let diff = Math.abs(angle - facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) continue;
      best = w;
      bestD = d;
    }
    return best;
  }

  /** How many wolves still hunt. */
  hunting() {
    return this.list.filter((w) => !w.dead).length;
  }

  update(dt, world, player, audio, toasts) {
    for (const w of this.list) {
      if (w.dead) continue;
      w.attackCd = Math.max(0, w.attackCd - dt);
      w.howlCd -= dt;
      if (w.howlCd <= 0) {
        audio.howl();
        w.howlCd = 6 + this.rng() * 8;
      }
      const dPlayer = dist(w.x, w.y, player.x, player.y);
      const inLight = world.inFirelight(w.x, w.y) || (player.torchTimer > 0 && dPlayer < 150);

      if (w.state === 'stalk') {
        // Circle at a wary distance until the pack commits.
        const want = 260;
        const angle = Math.atan2(w.y - player.y, w.x - player.x) + dt * 0.5;
        const tx = player.x + Math.cos(angle) * want;
        const ty = player.y + Math.sin(angle) * want;
        this.moveToward(w, tx, ty, WOLF_SPEED * 0.55, dt);
        if (dPlayer < 300 && !inLight) w.state = 'chase';
      } else {
        // Chase, but never step into firelight — circle it instead.
        if (inLight) {
          const angle = Math.atan2(w.y - player.y, w.x - player.x) + dt * 0.9;
          const tx = player.x + Math.cos(angle) * (WOLF_FIRE_KEEPOUT + 30);
          const ty = player.y + Math.sin(angle) * (WOLF_FIRE_KEEPOUT + 30);
          this.moveToward(w, tx, ty, WOLF_SPEED * 0.7, dt);
        } else {
          // A palisade in the way gets chewed before the wanderer does.
          let wall = null;
          for (const s of world.structures) {
            if (s.kind === 'wall' && dist(w.x, w.y, s.x, s.y) < 44 && dist(s.x, s.y, player.x, player.y) < dPlayer) {
              wall = s;
              break;
            }
          }
          if (wall) {
            this.moveToward(w, wall.x, wall.y, WOLF_SPEED, dt);
            if (dist(w.x, w.y, wall.x, wall.y) < 40 && w.attackCd <= 0) {
              wall.hp -= 4;
              w.attackCd = WOLF_BITE_COOLDOWN;
              world.burst(wall.x, wall.y - 10, '#8a6b48', 4);
              if (wall.hp <= 0) {
                world.structures.splice(world.structures.indexOf(wall), 1);
                toasts.push({ text: 'A wolf tore down your palisade!', life: 3 });
              }
            }
          } else {
            this.moveToward(w, player.x, player.y, WOLF_SPEED, dt);
            if (dPlayer < 34 && w.attackCd <= 0 && player.alive) {
              player.hurt(WOLF_BITE, audio);
              w.attackCd = WOLF_BITE_COOLDOWN;
              toasts.push({ text: 'A wolf bit you!', life: 3 });
            }
          }
        }
      }
      w.phase += dt * 6;
    }
    // Dawn sends the pack home; the dead stay where they fell until then.
    if (world.phase() === 'dawn') {
      this.list = this.list.filter((w) => w.dead);
      for (const w of this.list) w.dead = true;
      this.list = [];
    }
  }

  moveToward(w, tx, ty, speed, dt) {
    const d = dist(w.x, w.y, tx, ty);
    if (d < 4) return;
    w.x += ((tx - w.x) / d) * speed * dt;
    w.y += ((ty - w.y) / d) * speed * dt;
    w.x = clamp(w.x, 30, 2570);
    w.y = clamp(w.y, 30, 1870);
  }
}
