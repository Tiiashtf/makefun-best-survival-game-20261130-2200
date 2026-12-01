// Ashen Vale — the game itself: the loop, the states (title, play, won, lost),
// the day's turning that brings the wolves, and the screenshot scenes.
import { VIEW_W, VIEW_H, DAY_LENGTH, DAYS_TO_WIN, WOLVES_PER_NIGHT } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Wolves } from './enemies.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new World(20261130);
    this.player = new Player();
    this.wolves = new Wolves();
    this.input = new Input(canvas);
    this.audio = new SoundFX();
    this.renderer = new Renderer(canvas);
    // One camera, shared: the renderer moves it to follow the wanderer and
    // the input reads it to turn the mouse position into world coordinates,
    // so the axe and the blueprint ghost point where the mouse really is.
    this.input.camera = this.renderer.camera;
    this.state = 'title'; // 'title' | 'play' | 'over' | 'win'
    this.toasts = [];
    this.shotMode = null;
    this.lastTime = 0;
    this.spawnedForDay = 0;
    this.birdTimer = 8;
    this._bindKeys();
  }

  _bindKeys() {
    this.input.onKey = (code) => {
      this.audio.ensure();
      if (code === 'CancelBlueprint') {
        this.player.blueprint = null;
        return;
      }
      if (this.state === 'title' && (code === 'Enter' || code === 'Space')) {
        this.start();
        return;
      }
      if ((this.state === 'over' || this.state === 'win') && code === 'KeyR') {
        this.reset(20261130);
        this.state = 'title';
        return;
      }
      if (this.state !== 'play') return;
      if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        this.player.chooseBlueprint(code.slice(-1), this.toasts);
        this.audio.click();
      }
      if (code === 'KeyF') this.toast(this.player.eatBerry());
      if (code === 'KeyG') this.toast(this.player.eatMeal());
      if (code === 'KeyC') this.toast(this.player.cook(this.world));
      if (code === 'KeyM') this.toast(this.audio.toggleMute() ? 'Muted.' : 'Sound on.');
      if (code === 'Escape') this.player.blueprint = null;
    };
    this.canvas.addEventListener('mousedown', () => {
      this.audio.ensure();
      if (this.state === 'title') this.start();
    });
  }

  toast(text) {
    if (!text) return;
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ text, life: 3 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  start() {
    this.state = 'play';
    this.audio.ensure();
    this.toast('Day 1 — gather by day, build before dusk.');
  }

  reset(seed = 20261130) {
    this.world = new World(seed);
    this.player = new Player();
    this.wolves = new Wolves();
    this.toasts = [];
    this.spawnedForDay = 0;
    this.state = 'play';
  }

  /** One simulation step: the world, the wanderer, the wolves, the messages. */
  step(dt, input = this.input) {
    if (this.state !== 'play') return;
    // The ghost follows the mouse while a blueprint is chosen — but only
    // once the mouse has actually moved, so a staged scene keeps its ghost.
    if (this.player.blueprint && input.mouse.used) {
      this.player._ghostX = input.mouse.wx;
      this.player._ghostY = input.mouse.wy;
    }
    const prevPhase = this.world.phase();
    this.world.update(dt);
    this.player.update(dt, input, this.world, this.wolves, this.audio, this.toasts);
    // Dusk brings the pack: once per day, when night begins.
    if (this.world.phase() === 'night' && prevPhase !== 'night' && this.spawnedForDay !== this.world.day) {
      this.spawnedForDay = this.world.day;
      const count = WOLVES_PER_NIGHT[Math.min(this.world.day, WOLVES_PER_NIGHT.length - 1)];
      this.wolves.spawnNight(count, this.world, this.player);
      this.toast(`Night ${this.world.day} — ${count} ash wolves are hunting.`);
      this.audio.howl();
    }
    this.wolves.update(dt, this.world, this.player, this.audio, this.toasts);
    // A lit campfire nearby crackles; far from one, silence.
    let fireLevel = 0;
    for (const s of this.world.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const d = Math.hypot(s.x - this.player.x, s.y - this.player.y);
        fireLevel = Math.max(fireLevel, Math.max(0, 1 - d / 420));
      }
    }
    this.audio.setFireLevel(fireLevel);
    // Birds at dawn, when the vale is briefly safe.
    if (this.world.phase() === 'dawn' || this.world.phase() === 'day') {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.audio.bird();
        this.birdTimer = 6 + Math.random() * 14;
      }
    }
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);
    // The end of the third night is the win; death is the loss.
    if (!this.player.alive) {
      this.state = 'over';
      this.audio.setFireLevel(0);
    } else if (this.world.day > DAYS_TO_WIN) {
      this.state = 'win';
      this.player.daysSurvived = DAYS_TO_WIN;
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000 || 0.016);
    this.lastTime = now;
    // A staged screenshot scene is frozen exactly as the autopilot left it:
    // the gather ring, the harvest label and the wolves stay put for the shot.
    if (this.state === 'play' && !this.frozen) this.step(dt);
    this.renderer.draw(this);
    this.input.endFrame();
  }

  run() {
    const loop = (now) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

// Boot: a ?shot=dawn|gather|build|night URL stages that scene from the real
// game and draws it once (then keeps drawing it); any other load is the game.
const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  game.shotMode = shot;
  stageShot(shot, game);
  game.frozen = true;
  game.renderer.draw(game);
  // Keep rendering so the staged frame is the one the screenshot catches,
  // and so the fire keeps flickering while the camera waits.
  game.run();
} else {
  game.run();
}
