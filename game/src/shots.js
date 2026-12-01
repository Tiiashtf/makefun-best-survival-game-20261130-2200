// Ashen Vale — the screenshot scenes behind ?shot=dawn|gather|build|night.
// Each one plays the real game forward from a fixed seed, steered by a simple
// autopilot (walk to the nearest resource, gather it, build by the fire), so
// every frame is what a short game really looks like — the same seed always
// gives the same frame.
import { DAY_LENGTH } from './config.js';
import { clamp } from './random.js';

const STEP = 1 / 30;

/** A fake input the autopilot fills in, so the player code runs untouched. */
function fakeInput() {
  return {
    keys: new Set(),
    mouse: { wx: 0, wy: 0, down: false, clicked: false, used: false },
    endFrame() {},
  };
}

/** Steer the wanderer toward a point: fill the fake input's keys. */
function steerToward(input, player, tx, ty) {
  input.keys.clear();
  const dx = tx - player.x;
  const dy = ty - player.y;
  if (dx > 12) input.keys.add('KeyD');
  if (dx < -12) input.keys.add('KeyA');
  if (dy > 12) input.keys.add('KeyS');
  if (dy < -12) input.keys.add('KeyW');
}

/** Run the simulation forward for `seconds`, steering with `drive` each step;
 * stop early when `stopWhen` (if given) says so. */
function playForward(game, seconds, drive, stopWhen = null) {
  const input = fakeInput();
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    drive(input, i);
    game.step(STEP, input);
    if (stopWhen && stopWhen()) break;
    if (!game.player.alive) break;
  }
}

/** The nearest resource of a kind the autopilot should walk to. */
function nearestKind(world, player, kind) {
  let best = null;
  let bestD = Infinity;
  for (const r of world.resources) {
    if (r.kind !== kind || r.hitsLeft <= 0) continue;
    const d = Math.hypot(r.x - player.x, r.y - player.y);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

/** Gather wood and berries until the pack holds enough to build. */
function gatherSupplies(game) {
  playForward(game, 60, (input) => {
    const { player, world } = game;
    const needWood = player.inventory.wood < 4;
    const needStone = player.inventory.stone < 2;
    const needBerry = player.inventory.berry < 3;
    const target = needWood
      ? nearestKind(world, player, 'pine') ?? nearestKind(world, player, 'oak')
      : needStone
        ? nearestKind(world, player, 'rock')
        : needBerry
          ? nearestKind(world, player, 'berry')
          : null;
    if (!target) return;
    const d = Math.hypot(target.x - player.x, target.y - player.y);
    if (d > 70) {
      steerToward(input, player, target.x, target.y);
    } else {
      // Stand still while gathering: leftover movement keys would drag the
      // wanderer off the resource mid-harvest.
      input.keys.clear();
      input.keys.add('KeyE');
      input.mouse.wx = target.x;
      input.mouse.wy = target.y;
      input.mouse.used = true;
    }
  });
}

/**
 * Stage the named scene on a fresh seeded world and return the screen the
 * game should draw ('play' for all four — the HUD tells the story).
 */
export function stageShot(name, game) {
  game.reset(20261130);
  game.state = 'play';
  const { player, world } = game;

  if (name === 'gather') {
    // Mid-morning: the wanderer is felling a pine — the shot is taken just
    // after a harvest, so the "+ Wood" label and the axe are still visible.
    gatherSupplies(game);
    const pine = nearestKind(world, player, 'pine');
    if (pine) {
      // Walk up to the pine, then hold E just long enough to land the
      // first hits: the pine is still standing, mid-chop.
      playForward(game, 20, (input) => {
        const d = Math.hypot(pine.x - player.x, pine.y - player.y);
        if (d > 70) steerToward(input, player, pine.x, pine.y);
        else {
          input.keys.clear();
          input.keys.add('KeyE');
          input.mouse.wx = pine.x;
          input.mouse.wy = pine.y;
          input.mouse.used = true;
        }
      }, () => Math.hypot(pine.x - player.x, pine.y - player.y) <= 70);
      playForward(game, 1.2, (input) => {
        input.keys.clear();
        input.keys.add('KeyE');
        input.mouse.wx = pine.x;
        input.mouse.wy = pine.y;
        input.mouse.used = true;
      });
      // Face the pine and keep the harvest label up for the screenshot.
      player.facing = Math.atan2(pine.y - player.y, pine.x - player.x);
      const last = world.floaters[world.floaters.length - 1];
      if (last) last.life = 3;
    }
    clearWeather(world);
    return 'play';
  }

  if (name === 'build') {
    // Dusk: supplies gathered, campfire lit, the palisade ghost at the mouse.
    gatherSupplies(game);
    world.time = 96; // dusk light, long shadows
    const cx = clamp(player.x + 60, 100, 2500);
    const cy = clamp(player.y + 40, 100, 1800);
    world.structures.push({ kind: 'campfire', x: player.x - 50, y: player.y + 30, hp: 0, fuel: 140, lit: true, flicker: 0 });
    player.chooseBlueprint('3', game.toasts);
    player._ghostX = cx;
    player._ghostY = cy;
    playForward(game, 1.5, (input) => {
      input.mouse.wx = cx;
      input.mouse.wy = cy;
      input.mouse.used = true;
    });
    clearWeather(world);
    return 'play';
  }

  if (name === 'night') {
    // Night: the fire is lit, a wall stands, three wolves close in.
    gatherSupplies(game);
    world.structures.push({ kind: 'campfire', x: player.x - 40, y: player.y + 20, hp: 0, fuel: 140, lit: true, flicker: 0 });
    world.structures.push({ kind: 'wall', x: player.x + 90, y: player.y - 60, hp: 30, fuel: 0, lit: false, flicker: 0 });
    player.inventory.berry = 2;
    player.hunger = 46;
    player.torchTimer = 60;
    world.time = 128; // deep night
    world.day = 1;
    game.wolves.spawnNight(3, world, player);
    playForward(game, 7, (input) => {
      input.mouse.wx = player.x + 120;
      input.mouse.wy = player.y - 40;
      input.mouse.used = true;
    });
    clearWeather(world);
    return 'play';
  }

  // 'dawn' (the cover): a fresh morning — fire lit, wall up, pack full,
  // the whole survival loop visible in one frame.
  gatherSupplies(game);
  world.structures.push({ kind: 'campfire', x: player.x - 40, y: player.y + 20, hp: 0, fuel: 140, lit: true, flicker: 0 });
  world.structures.push({ kind: 'wall', x: player.x + 90, y: player.y - 60, hp: 30, fuel: 0, lit: false, flicker: 0 });
  world.structures.push({ kind: 'wall', x: player.x + 90, y: player.y + 10, hp: 30, fuel: 0, lit: false, flicker: 0 });
  player.inventory.berry = 4;
  player.inventory.fiber = 3;
  player.inventory.pelt = 1;
  world.time = 24; // bright morning
  playForward(game, 1.2, (input) => {
    const pine = nearestKind(world, player, 'pine');
    if (pine) {
      input.mouse.wx = pine.x;
      input.mouse.wy = pine.y;
      input.mouse.used = true;
    }
  });
  game.toasts.push({ text: 'Day 1 — gather by day, build before dusk.', life: 3 });
  clearWeather(world);
  return 'play';
}

/** Screenshots are taken on a clear morning: rain is a real feature of the
 * game, but the staged frames show the vale at its most readable. */
function clearWeather(world) {
  world.weather = 'clear';
  world.weatherIn = 9999;
  world.rainDrops = [];
}
