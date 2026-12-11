'use strict';

(() => {
  const { STEP, FLOOR, Boot, Arena, WEAPONS, seedCode } = ArenaLab;
  const params = new URLSearchParams(location.search);
  ArenaLab.bot = params.get('bot') === '1';
  ArenaLab.seedOverride = params.get('seed') || (ArenaLab.bot ? 'BOT1' : null);

  class Bot {
    constructor(scene) {
      this.scene = scene;
      this.base = scene.seed;
      this.runs = this.waves = this.wins = this.timeouts = this.frames = 0;
      this.drops = 0;
      this.deaths = {};
      this.progression = [];
      this.casts = [0, 0];
      this.input = {};
    }

    start() {
      this.scene.seed = (this.base + this.runs * 7919) % 36 ** 4;
      this.scene.startRun(WEAPONS[2], ArenaLab.MISSIONS[0]);
    }

    settle() {
      const { scene } = this;
      if (scene.phase === 'fight' && scene.now > 180000) {
        this.timeouts++;
        scene.cause = 'Лимит времени';
        scene.end(false);
      }
      if (scene.phase !== 'result') return;
      this.runs++;
      this.waves += scene.wave;
      if (scene.won) this.wins++;
      else this.deaths[scene.cause] = (this.deaths[scene.cause] || 0) + 1;
      const { xp, rank } = scene.save;
      this.progression.push({ xp, rank, q: scene.player.hasAbility(0), e: scene.player.hasAbility(1), drop: scene.reward.drop?.id ?? null });
      if (this.runs < 10) { this.start(); return; }
      this.done = true;
      const report = ArenaLab.botReport = { runs: this.runs, seed: seedCode(this.base), averageWave: +(this.waves / this.runs).toFixed(2),
        wins: this.wins, timeouts: this.timeouts, deaths: this.deaths, progression: this.progression, casts: this.casts,
        fps: this.fps, longFrames: this.drops, sampledFrames: this.frames, viewport: innerWidth, canvasWidth: this.canvasWidth };
      console.info('arena.bot', JSON.stringify(report));
    }

    update(time) {
      const { scene } = this;
      if (this.done) return;
      if (scene.suspended) { this.first = this.last = undefined; this.frames = this.drops = 0; return; }
      this.settle();
      if (this.done) return;
      // Measure real displayed frames before accelerating the same fixed-step simulation.
      if (!this.fast) {
        if (scene.frame) scene.runSteps(time, scene.frame.world);
        const stamp = performance.now();
        const { canvas } = scene.game;
        if (this.first == null) {
          this.first = stamp;
          this.startedVisible = canvas.clientWidth > 0 && canvas.clientHeight > 0;
        }
        if (this.last != null) {
          this.frames++;
          if (stamp - this.last > 22) this.drops++;
        }
        this.last = stamp;
        if (this.frames >= 180) {
          this.canvasWidth = canvas.clientWidth;
          this.fps = this.startedVisible && this.canvasWidth && canvas.clientHeight ?
            +(this.frames * 1000 / (stamp - this.first)).toFixed(1) : null;
          this.fast = true;
        }
        return;
      }
      const deadline = performance.now() + 8;
      for (let i = 0; i < 360 && !this.done; i++) {
        if (i % 12 === 0 && performance.now() > deadline) break;
        scene.frame = scene.feel.advance(STEP, false, false, STEP);
        scene.runSteps(time, scene.frame.world);
        this.settle();
      }
    }

    act() {
      const { scene } = this;
      const { player: p, targets } = scene;
      let best = null, nearest = Infinity, crowded = 0;
      for (const e of targets) if (!e.dead) {
        const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
        if (d < nearest) { nearest = d; best = e; }
        if (d <= 100 ** 2) crowded++;
      }
      if (!best) { p.movement(0, 0); return; }
      const distance = Math.sqrt(nearest) || 1, x = (best.x - p.x) / distance, y = (best.y - p.y) / distance;
      p.lastAim = Math.atan2(y, x);
      const radial = distance > 270 ? 1 : distance < 215 ? -.9 : .1;
      const orbit = this.runs % 2 ? -.48 : .48;
      const wallX = p.x < FLOOR.x + 38 ? .9 : p.x > FLOOR.x + FLOOR.width - 38 ? -.9 : 0;
      const wallY = p.y < FLOOR.y + 38 ? .9 : p.y > FLOOR.y + FLOOR.height - 38 ? -.9 : 0;
      p.movement(x * radial - y * orbit + wallX, y * radial + x * orbit + wallY);
      if (p.charge >= 1 && (best.phase === 'charge' && distance < 145 || crowded >= 3 && distance < 65)) {
        const dx = Math.cos(best.angle), dy = Math.sin(best.angle);
        p.movement(-dy + wallX, dx + wallY);
        p.dodge();
      }
      if (!p.dash && !p.attack) {
        if (distance < 115 && p.cast(0)) this.casts[0]++;
        if (distance < 270 && p.cast(1)) this.casts[1]++;
        if (!p.dash && distance < 400) p.strike(p.lastAim, best.kind === 'shield', false, this.input);
      }
    }
  }

  ArenaLab.Bot = Bot;

  function launch() {
    const { Router, mountViewport, viewportSize, observeViewport } = ArenaLab;
    const screen = mountViewport();
    const router = ArenaLab.router = new Router(screen);
    router.go('boot');

    const refresh = () => {
      ArenaLab.suspended = document.hidden;
      if (ArenaLab.game) {
        const scene = ArenaLab.game.scene.getScene('Arena');
        if (scene?.controls) scene.suspend(ArenaLab.suspended);
      } else if (!ArenaLab.suspended) {
        const canvas = screen.appendChild(document.createElement('canvas'));
        const [width, height] = viewportSize(screen);
        ArenaLab.game = new Phaser.Game({
          type: Phaser.CANVAS, canvas, parent: null, width, height,
          backgroundColor: '#151d18', banner: false,
          scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.NO_CENTER, fullscreenTarget: document.documentElement },
          // Feed RESIZE device pixels; CSS owns the size of the viewport.
          callbacks: { preBoot: game => game.scale.parentSize.setSize(width, height), postBoot: game => observeViewport(screen, game.scale) },
          fps: { target: 60 },
          input: { keyboard: false, mouse: false, touch: false },
          audio: { noAudio: true },
          physics: { default: 'arcade', arcade: { fps: 60, fixedStep: true, customUpdate: true, debug: false, useTree: false } },
          scene: [Boot, Arena]
        });
      }
    };
    document.addEventListener('visibilitychange', refresh);
    refresh();
  }

  // Classic script loading also works when index.html is opened via file://.
  ArenaLab.screens = {};
  const base = document.currentScript.src;
  Promise.all(['profile', 'viewport', 'router', 'boot', 'menu', 'arsenal', 'forge', 'map', 'settings', 'pause', 'results'].map(name => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(`${name}.js`, base).href;
    script.onload = resolve;
    script.onerror = () => reject(Error(`Не удалось загрузить ${name}.js`));
    document.head.append(script);
  }))).then(launch).catch(error => {
    document.body.prepend(Object.assign(document.createElement('p'), { textContent: 'Арена не загрузилась.' }));
    console.error(error);
  });
})();
