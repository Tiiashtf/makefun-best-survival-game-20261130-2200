// Ashen Vale — the wanderer: movement, health and hunger, the pack on their
// back, and the axe work of gathering, crafting and building.
import {
  PLAYER_SPEED, PLAYER_RADIUS, HUNGER_MAX, HEALTH_MAX, HUNGER_DRAIN,
  STARVE_DAMAGE, COLD_DAMAGE, BERRY_FOOD, BERRY_HEAL, MEAL_FOOD, MEAL_HEAL,
  SWING_COOLDOWN, SWING_RANGE, GATHER_HOLD_SECONDS, RECIPES, COOK_COST,
} from './config.js';
import { clamp, dist } from './random.js';
import { labelOf, clampToVale } from './world.js';

export class Player {
  constructor() {
    this.x = 1300;
    this.y = 950;
    this.hp = HEALTH_MAX;
    this.hunger = HUNGER_MAX;
    this.warmth = 1; // 1 warm, 0 freezing; falls at night away from fire
    this.inventory = { wood: 0, stone: 0, berry: 0, fiber: 0, pelt: 0, meal: 0 };
    this.facing = 0; // radians; the axe swings where the wanderer looks
    this.moving = false;
    this.swingTimer = 0;
    this.swingAnim = 0;
    this.gatherTarget = null;
    this.gatherProgress = 0;
    this.blueprint = null; // 'campfire' | 'wall' | null — ghost the mouse places
    this.torchTimer = 0; // seconds of torchlight left
    this.alive = true;
    this.daysSurvived = 0;
    this.crafted = 0;
    this.gathered = 0;
  }

  reset() {
    const fresh = new Player();
    Object.assign(this, fresh);
  }

  /** The pack's total weight of stuff, for the HUD line. */
  packCount() {
    return Object.values(this.inventory).reduce((a, b) => a + b, 0);
  }

  has(cost) {
    return Object.entries(cost).every(([item, n]) => (this.inventory[item] ?? 0) >= n);
  }

  pay(cost) {
    for (const [item, n] of Object.entries(cost)) this.inventory[item] -= n;
  }

  addLoot(loot) {
    for (const [item, n] of Object.entries(loot)) {
      this.inventory[item] = (this.inventory[item] ?? 0) + n;
      this.gathered += n;
    }
  }

  /** Eat one berry (F): a little food, a little healing. */
  eatBerry() {
    if (this.inventory.berry <= 0) return 'No berries — pick a bush first.';
    this.inventory.berry -= 1;
    this.hunger = clamp(this.hunger + BERRY_FOOD, 0, HUNGER_MAX);
    this.hp = clamp(this.hp + BERRY_HEAL, 0, HEALTH_MAX);
    return 'Ate berries (+food).';
  }

  /** Eat a cooked meal (G): the real answer to an empty belly. */
  eatMeal() {
    if (this.inventory.meal <= 0) return 'No meal — cook berries by a campfire (C).';
    this.inventory.meal -= 1;
    this.hunger = clamp(this.hunger + MEAL_FOOD, 0, HUNGER_MAX);
    this.hp = clamp(this.hp + MEAL_HEAL, 0, HEALTH_MAX);
    return 'Ate a hot meal (+food, +health).';
  }

  /** Cook two berries into a meal at a lit campfire (C). */
  cook(world) {
    const fire = world.nearestCampfire(this.x, this.y, 120);
    if (!fire) return 'No campfire near — build one (1) first.';
    if (!fire.lit) return 'The campfire is out — feed it wood (E).';
    if (!this.has(COOK_COST)) return 'Need 2 berries to cook a meal.';
    this.pay(COOK_COST);
    this.inventory.meal += 1;
    world.burst(fire.x, fire.y - 14, '#ffd23c', 10);
    return 'Cooked a hot meal by the fire.';
  }

  /** Feed a dead campfire one wood to relight it (E near the fire). */
  refuel(world) {
    const fire = world.nearestCampfire(this.x, this.y, 110);
    if (!fire || fire.lit) return null;
    if (this.inventory.wood <= 0) return 'The fire is out and you carry no wood.';
    this.inventory.wood -= 1;
    fire.lit = true;
    fire.fuel = RECIPES.campfire.fuel;
    return 'Relit the campfire.';
  }

  /** Pick a blueprint (1 campfire, 2 torch, 3 palisade) if the pack can pay. */
  chooseBlueprint(key, toasts) {
    const kind = Object.keys(RECIPES).find((k) => RECIPES[k].key === key);
    if (!kind) return;
    if (kind === 'torch') {
      if (!this.has(RECIPES.torch.cost)) {
        toasts.push({ text: 'Torch needs 1 wood + 1 fiber.', life: 3 });
        return;
      }
      this.pay(RECIPES.torch.cost);
      this.torchTimer = RECIPES.torch.fuel;
      this.crafted += 1;
      toasts.push({ text: 'Lit a torch — the dark keeps its distance.', life: 3 });
      return;
    }
    if (this.blueprint === kind) {
      this.blueprint = null;
      return;
    }
    if (!this.has(RECIPES[kind].cost)) {
      const cost = Object.entries(RECIPES[kind].cost).map(([i, n]) => `${n} ${labelOf(i)}`).join(' + ');
      toasts.push({ text: `${RECIPES[kind].name} needs ${cost}.`, life: 3 });
      return;
    }
    this.blueprint = kind;
    toasts.push({ text: `${RECIPES[kind].name} ready — click the ground to build.`, life: 3 });
  }

  /** Place the chosen blueprint at the mouse's world position. */
  placeBlueprint(world, wx, wy, toasts) {
    if (!this.blueprint) return false;
    const kind = this.blueprint;
    if (dist(wx, wy, this.x, this.y) > 260) {
      toasts.push({ text: 'Too far — build closer to yourself.', life: 3 });
      return false;
    }
    if (dist(wx, wy, world.pond.x, world.pond.y) < world.pond.r + 30) {
      toasts.push({ text: 'Too wet to build there.', life: 3 });
      return false;
    }
    for (const s of world.structures) {
      if (dist(wx, wy, s.x, s.y) < 46) {
        toasts.push({ text: 'Something is already built there.', life: 3 });
        return false;
      }
    }
    this.pay(RECIPES[kind].cost);
    world.structures.push({ kind, x: wx, y: wy, hp: kind === 'wall' ? RECIPES.wall.hp : 0, fuel: kind === 'campfire' ? RECIPES.campfire.fuel : 0, lit: kind !== 'wall', flicker: 0 });
    this.crafted += 1;
    this.blueprint = null;
    world.burst(wx, wy - 8, '#c9b458', 12);
    toasts.push({ text: kind === 'campfire' ? 'Campfire built — warmth and light.' : 'Palisade raised — the wolves will chew on that first.', life: 3 });
    return true;
  }

  /** One axe swing: harvests a resource or hurts a wolf in front of the wanderer. */
  swing(world, wolves, audio) {
    if (this.swingTimer > 0 || !this.alive) return;
    this.swingTimer = SWING_COOLDOWN;
    this.swingAnim = 0.22;
    audio.swing();
    // A wolf in the arc takes the hit first.
    const hitWolf = wolves.nearestInArc(this.x, this.y, this.facing, SWING_RANGE + 20);
    if (hitWolf) {
      hitWolf.hp -= 1;
      world.burst(hitWolf.x, hitWolf.y - 8, '#c94f6d', 8);
      audio.hit();
      if (hitWolf.hp <= 0) {
        hitWolf.dead = true;
        this.inventory.pelt += 1;
        world.floaters.push({ x: hitWolf.x, y: hitWolf.y - 30, text: '+1 Pelt', life: 1.4 });
      }
      return;
    }
    // Otherwise the axe falls on whatever the wanderer faces.
    const target = world.nearestResource(
      this.x + Math.cos(this.facing) * 46,
      this.y + Math.sin(this.facing) * 46,
      70,
    );
    if (target) {
      const loot = world.harvest(target);
      this.addLoot(loot);
      audio.chop();
    }
  }

  /** Hold E near a resource: steady gathering without swinging. The gather
   * sticks to the resource it started on, so standing between two of them
   * does not keep resetting the progress. */
  holdGather(world, dt, audio) {
    let target = this.gatherTarget;
    if (!target || target.hitsLeft <= 0 || dist(this.x, this.y, target.x, target.y) > 92) {
      target = world.nearestResource(this.x, this.y, 86);
    }
    if (!target) {
      this.gatherTarget = null;
      this.gatherProgress = 0;
      return;
    }
    if (this.gatherTarget !== target) {
      this.gatherTarget = target;
      this.gatherProgress = 0;
    }
    this.facing = Math.atan2(target.y - this.y, target.x - this.x);
    this.gatherProgress += dt / GATHER_HOLD_SECONDS;
    if (Math.random() < dt * 6) world.burst(target.x, target.y - 8, '#7fae4a', 1);
    if (this.gatherProgress >= 1) {
      const loot = world.harvest(target);
      this.addLoot(loot);
      audio.chop();
      this.gatherProgress = 0;
      this.gatherTarget = null;
    }
  }

  /** One simulation step: move, drain hunger, freeze or warm, and stay alive. */
  update(dt, input, world, wolves, audio, toasts) {
    if (!this.alive) return;
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.swingAnim = Math.max(0, this.swingAnim - dt);
    if (this.torchTimer > 0) this.torchTimer -= dt;

    // Movement: WASD or arrows, facing the mouse when the mouse is used.
    let mx = (input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0)
      - (input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0);
    let my = (input.keys.has('KeyS') || input.keys.has('ArrowDown') ? 1 : 0)
      - (input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0);
    const len = Math.hypot(mx, my);
    this.moving = len > 0;
    if (len > 0) {
      mx /= len;
      my /= len;
      const pos = clampToVale(this.x + mx * PLAYER_SPEED * dt, this.y + my * PLAYER_SPEED * dt);
      // Palisades are solid: slide around them instead of through them.
      let blocked = false;
      for (const s of world.structures) {
        if (s.kind === 'wall' && dist(pos.x, pos.y, s.x, s.y) < 34) { blocked = true; break; }
      }
      if (!blocked) {
        this.x = pos.x;
        this.y = pos.y;
      }
      if (!input.mouse.used) this.facing = Math.atan2(my, mx);
    }
    if (input.mouse.used) {
      this.facing = Math.atan2(input.mouse.wy - this.y, input.mouse.wx - this.x);
    }

    // Gathering and fighting.
    if (input.keys.has('KeyE')) this.holdGather(world, dt, audio);
    else {
      this.gatherTarget = null;
      this.gatherProgress = 0;
    }
    // Mouse click places a chosen blueprint, or swings the axe; holding the
    // mouse (or Space) keeps swinging. A fast click still counts: `clicked`
    // is read even after the button is already up again.
    if (input.mouse.clicked) {
      if (this.blueprint) this.placeBlueprint(world, input.mouse.wx, input.mouse.wy, toasts);
      else this.swing(world, wolves, audio);
    } else if ((input.mouse.down || input.keys.has('Space')) && !this.blueprint) {
      this.swing(world, wolves, audio);
    }

    // Hunger drains; an empty belly eats health instead.
    this.hunger = clamp(this.hunger - HUNGER_DRAIN * dt, 0, HUNGER_MAX);
    if (this.hunger <= 0) {
      this.hp -= STARVE_DAMAGE * dt;
      if (Math.random() < dt * 0.5) toasts.push({ text: 'Starving — eat berries (F) or a meal (G).', life: 3 });
    }

    // Night cold: warmth falls away from firelight, health follows it down.
    const nearFire = world.inFirelight(this.x, this.y) || this.torchTimer > 0;
    if (world.isNight() && !nearFire) {
      this.warmth = clamp(this.warmth - dt / 25, 0, 1);
      if (this.warmth <= 0.35) {
        this.hp -= COLD_DAMAGE * dt;
        if (Math.random() < dt * 0.5) toasts.push({ text: 'Freezing — get to a campfire!', life: 3 });
      }
    } else {
      this.warmth = clamp(this.warmth + dt / 8, 0, 1);
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
  }

  /** A wolf's bite (or any hurt) lands. */
  hurt(amount, audio) {
    this.hp = clamp(this.hp - amount, 0, HEALTH_MAX);
    audio.hurt();
    if (this.hp <= 0) this.alive = false;
  }
}
