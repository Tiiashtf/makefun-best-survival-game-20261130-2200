// Ashen Vale — keyboard and mouse, translated into one input state the game
// reads every frame. The mouse position is kept in world coordinates so the
// axe, the blueprint ghost and the camera all agree where it points.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, down: false, clicked: false, used: false };
    this.camera = { x: 0, y: 0 };
    this.onKey = null; // called once per keydown with the code
    this._bind(canvas);
  }

  _bind(canvas) {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.code);
        if (this.onKey) this.onKey(e.code);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this.mouse.used = true;
      this._toWorld();
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouse.down = true;
        this.mouse.clicked = true;
        this.mouse.used = true;
        this._toWorld();
      }
      if (e.button === 2) {
        if (this.onKey) this.onKey('CancelBlueprint');
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _toWorld() {
    this.mouse.wx = this.camera.x + this.mouse.x;
    this.mouse.wy = this.camera.y + this.mouse.y;
  }

  /** Call once per frame after the game has read the input. */
  endFrame() {
    this.mouse.clicked = false;
  }
}
