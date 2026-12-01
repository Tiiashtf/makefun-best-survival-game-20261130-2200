// Ashen Vale — the world: a seeded pine vale with a pond, the resources that
// grow in it, the things the wanderer builds, and the clock that turns day
// into night. Everything the game draws or gathers comes from here.
import {
  WORLD_W, WORLD_H, DAY_LENGTH, DAWN_END, DAY_END, DUSK_END,
  RESOURCE_HITS, RESOURCE_YIELD, RESOURCE_RESPAWN, RECIPES,
} from './config.js';
import { mulberry32, randFloat, randInt, clamp, dist } from './random.js';

const RESOURCE_COUNTS = { pine: 46, oak: 22, rock: 26, berry: 18, fiber: 20, flower: 30 };

/** One gatherable thing in the vale. */
export function makeResource(kind, x, y, rng) {
  return {
    kind, x, y,
    hitsLeft: RESOURCE_HITS[kind],
    maxHits: RESOURCE_HITS[kind],
    amount: kind === 'berry' || kind === 'fiber' ? randInt(rng, 1, 3) : 1,
    sway: randFloat(rng, 0, Math.PI * 2),
    size: kind === 'rock' ? randFloat(rng, 22, 34) : randFloat(rng, 0.9, 1.25),
    respawnIn: 0,
  };
}

/** One thing the wanderer built: a campfire, a torch post or a palisade. */
export function makeStructure(kind, x, y) {
  return {
    kind, x, y,
    hp: kind === 'wall' ? RECIPES.wall.hp : 0,
    fuel: kind === 'campfire' ? RECIPES.campfire.fuel : 0,
    lit: kind !== 'wall',
    flicker: Math.random() * Math.PI * 2,
  };
}

export class World {
  constructor(seed = 20261130) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.day = 1;
    this.time = 8; // seconds into the current day; morning light at the start
    this.weather = 'clear';
    this.weatherIn = 40;
    this.rainDrops = [];
    this.resources = [];
    this.structures = [];
    this.particles = [];
    this.floaters = []; // floating "+2 Wood" labels
    this.pond = { x: WORLD_W * 0.72, y: WORLD_H * 0.3, r: 130 };
    this.growVale();
  }

  /** Scatter the vale's trees, rocks, bushes and flowers, clear of the pond. */
  growVale() {
    const rng = this.rng;
    for (const [kind, count] of Object.entries(RESOURCE_COUNTS)) {
      for (let i = 0; i < count; i += 1) {
        let x = 0;
        let y = 0;
        let tries = 0;
        do {
          x = randFloat(rng, 90, WORLD_W - 90);
          y = randFloat(rng, 90, WORLD_H - 90);
          tries += 1;
        } while (tries < 12 && dist(x, y, this.pond.x, this.pond.y) < this.pond.r + 70);
        this.resources.push(makeResource(kind, x, y, rng));
      }
    }
  }

  reset(seed = this.seed) {
    this.rng = mulberry32(seed);
    this.day = 1;
    this.time = 8;
    this.weather = 'clear';
    this.weatherIn = 40;
    this.rainDrops = [];
    this.resources = [];
    this.structures = [];
    this.particles = [];
    this.floaters = [];
    this.growVale();
  }

  /** 'dawn' | 'day' | 'dusk' | 'night' — the phase the sky and the wolves read. */
  phase() {
    if (this.time < DAWN_END) return 'dawn';
    if (this.time < DAY_END) return 'day';
    if (this.time < DUSK_END) return 'dusk';
    return 'night';
  }

  /** 0 at the darkest hour, 1 at noon; drives the light overlay and the sky. */
  daylight() {
    const t = this.time;
    if (t < DAWN_END) return 0.25 + (0.75 * t) / DAWN_END;
    if (t < DAY_END) return 1;
    if (t < DUSK_END) return 1 - (0.8 * (t - DAY_END)) / (DUSK_END - DAY_END);
    // Night: darkest just after dusk, easing toward a pale pre-dawn.
    const nightT = (t - DUSK_END) / (DAY_LENGTH - DUSK_END);
    return 0.2 + 0.15 * nightT;
  }

  isNight() {
    return this.phase() === 'night' || this.phase() === 'dusk';
  }

  /** Advance the clock, the weather, fires and regrowth by dt seconds. */
  update(dt) {
    this.time += dt;
    if (this.time >= DAY_LENGTH) {
      this.time -= DAY_LENGTH;
      this.day += 1;
    }
    // Weather: rain rolls in for a while, then clears.
    this.weatherIn -= dt;
    if (this.weatherIn <= 0) {
      this.weather = this.weather === 'clear' ? 'rain' : 'clear';
      this.weatherIn = this.weather === 'rain' ? 35 + Math.random() * 25 : 60 + Math.random() * 80;
    }
    if (this.weather === 'rain') {
      for (let i = 0; i < 2; i += 1) {
        this.rainDrops.push({ x: Math.random() * WORLD_W, y: -10, speed: 520 + Math.random() * 160 });
      }
    }
    for (const drop of this.rainDrops) drop.y += drop.speed * dt;
    this.rainDrops = this.rainDrops.filter((d) => d.y < WORLD_H + 20);
    // Campfires burn down; rain hurries them.
    for (const s of this.structures) {
      if (s.kind === 'campfire' && s.lit) {
        s.fuel -= dt * (this.weather === 'rain' ? 1.6 : 1);
        if (s.fuel <= 0) {
          s.lit = false;
          s.fuel = 0;
        }
      }
      s.flicker += dt * 7;
    }
    // Berry bushes and grass tufts grow back; trees and rocks take longer.
    for (const r of this.resources) {
      if (r.hitsLeft <= 0) {
        r.respawnIn -= dt;
        if (r.respawnIn <= 0) {
          r.hitsLeft = r.maxHits;
          r.amount = r.kind === 'berry' || r.kind === 'fiber' ? 2 : 1;
        }
      }
    }
    // Particles and floating labels fade on their own clock.
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  /** The nearest living resource of any kind within maxDist of a point. */
  nearestResource(x, y, maxDist = 90) {
    let best = null;
    let bestD = maxDist;
    for (const r of this.resources) {
      if (r.hitsLeft <= 0 || r.kind === 'flower') continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) {
        best = r;
        bestD = d;
      }
    }
    return best;
  }

  /** The nearest campfire within maxDist of a point (lit or not). */
  nearestCampfire(x, y, maxDist = 110) {
    let best = null;
    let bestD = maxDist;
    for (const s of this.structures) {
      if (s.kind !== 'campfire') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  /** A campfire's light (or a torch's) reaches this point. */
  inFirelight(x, y) {
    for (const s of this.structures) {
      if (s.kind === 'campfire' && s.lit && dist(x, y, s.x, s.y) < RECIPES.campfire.light) return true;
    }
    return false;
  }

  /** Chop, mine or pick at a resource: one hit's worth of work. Returns the yield. */
  harvest(resource) {
    if (!resource || resource.hitsLeft <= 0) return {};
    resource.hitsLeft -= 1;
    this.burst(resource.x, resource.y - 10, resource.kind === 'rock' ? '#9a9aa2' : '#7fae4a', 7);
    if (resource.hitsLeft > 0) return {};
    resource.respawnIn = RESOURCE_RESPAWN[resource.kind] ?? 60;
    const yieldFor = RESOURCE_YIELD[resource.kind] ?? {};
    const out = {};
    for (const [item, n] of Object.entries(yieldFor)) out[item] = n * resource.amount;
    this.floaters.push({
      x: resource.x,
      y: resource.y - 34,
      text: Object.entries(out).map(([k, v]) => `+${v} ${labelOf(k)}`).join('  '),
      life: 1.4,
    });
    return out;
  }

  /** Scatter short-lived particles (leaves, chips, sparks). */
  burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 90;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 40,
        gravity: 160,
        life: 0.5 + Math.random() * 0.4,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  /** A campfire's sparks, called every frame while it burns. */
  campfireSparks(structure) {
    if (Math.random() < 0.35) {
      this.particles.push({
        x: structure.x + (Math.random() - 0.5) * 14,
        y: structure.y - 6,
        vx: (Math.random() - 0.5) * 12,
        vy: -46 - Math.random() * 40,
        gravity: -30,
        life: 0.7 + Math.random() * 0.5,
        color: Math.random() < 0.5 ? '#ff9a3c' : '#ffd23c',
        size: 2 + Math.random() * 2,
      });
    }
  }

  addToast(world, text) {
    this.floaters.push({ x: 0, y: 0, text, life: 0, toast: true });
  }
}

/** The short name the HUD and the floating labels use for an inventory item. */
export function labelOf(item) {
  return { wood: 'Wood', stone: 'Stone', berry: 'Berries', fiber: 'Fiber', pelt: 'Pelt', meal: 'Meal' }[item] ?? item;
}

/** Clamp a point inside the vale with a margin. */
export function clampToVale(x, y, margin = 40) {
  return {
    x: clamp(x, margin, WORLD_W - margin),
    y: clamp(y, margin, WORLD_H - margin),
  };
}
