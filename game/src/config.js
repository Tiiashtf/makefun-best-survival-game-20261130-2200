// Ashen Vale — tuning constants. One place for every number the game balances on,
// so the day-night rhythm, the hunger drain and the crafting costs stay in sync.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The vale the wanderer is stranded in (world units, larger than one screen).
export const WORLD_W = 2600;
export const WORLD_H = 1900;

// A full day lasts 150 seconds: dawn 15s, day 75s, dusk 20s, night 40s.
export const DAY_LENGTH = 150;
export const DAWN_END = 15;
export const DAY_END = 90;
export const DUSK_END = 110;
export const DAYS_TO_WIN = 3;

export const PLAYER_SPEED = 215;
export const PLAYER_RADIUS = 18;

// Hunger drains from full to empty in about four minutes of play; at zero,
// health drains instead. Berries are the early answer, cooked meals the late one.
export const HUNGER_MAX = 100;
export const HUNGER_DRAIN = 100 / 240;
export const HEALTH_MAX = 100;
export const STARVE_DAMAGE = 4; // health per second while hunger is empty
export const COLD_DAMAGE = 3; // health per second at night, away from any fire
export const BERRY_FOOD = 18;
export const BERRY_HEAL = 2;
export const MEAL_FOOD = 45;
export const MEAL_HEAL = 8;

// Gathering: an axe swing lands every 0.34s; a pine falls after 3 hits, a rock
// after 4, a berry bush gives up its fruit in 2, a grass tuft in 1.
export const SWING_COOLDOWN = 0.34;
export const SWING_RANGE = 86;
export const GATHER_HOLD_SECONDS = 0.9;
export const RESOURCE_HITS = { pine: 3, oak: 3, rock: 4, berry: 2, fiber: 1 };
export const RESOURCE_YIELD = {
  pine: { wood: 2 },
  oak: { wood: 3 },
  rock: { stone: 2 },
  berry: { berry: 3 },
  fiber: { fiber: 2 },
};
export const RESOURCE_RESPAWN = { berry: 45, fiber: 30, pine: 120, oak: 150, rock: 180 };

// Crafting: what each blueprint costs, and what it does once placed.
export const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 3, stone: 2 }, key: '1', light: 230, fuel: 150 },
  torch: { name: 'Torch', cost: { wood: 1, fiber: 1 }, key: '2', light: 150, fuel: 90 },
  wall: { name: 'Palisade', cost: { wood: 4 }, key: '3', hp: 30 },
};
export const COOK_COST = { berry: 2 }; // two berries by a campfire become one hot meal

// Ash wolves hunt only after dusk. They keep their distance from firelight,
// and a palisade between them and the wanderer gets chewed first.
export const WOLF_SPEED = 165;
export const WOLF_HP = 3;
export const WOLF_BITE = 9;
export const WOLF_BITE_COOLDOWN = 1.1;
export const WOLF_FIRE_KEEPOUT = 170;
export const WOLVES_PER_NIGHT = [0, 2, 3, 4]; // index by day number (day 1 has 2)

// Colours: one earthy palette for the world and the HUD alike.
export const PALETTE = {
  grassDay: '#6f9e4f',
  grassNight: '#2c4a34',
  dirt: '#8a6b48',
  pine: '#2e6b34',
  pineDark: '#245628',
  oak: '#4d7a2e',
  oakLeaf: '#7fae4a',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f6d',
  fiber: '#c9b458',
  pond: '#4f8fae',
  pondNight: '#274b5e',
  fire: '#ff9a3c',
  fireCore: '#ffd23c',
  wolf: '#5a5f6e',
  wolfDark: '#3d4152',
  playerCloak: '#b4552d',
  playerHood: '#7a3b1e',
  hudBg: 'rgba(20, 26, 18, 0.72)',
  hudText: '#f2e8d5',
  barHealth: '#d84a4a',
  barHunger: '#e8a13c',
};
