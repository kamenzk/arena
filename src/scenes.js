'use strict';

(() => {
  const { WIDTH, HEIGHT, STEP, FLOOR, SPAWN, Feel, Player, Enemy, ENEMIES, ENEMY_LIMIT, Controls, Debug,
    $, clamp, mulberry32, seedValue, segmentHit, WEAPONS, FRAMES, PARTICLE_LIMIT, MISSIONS, missionOpen,
    SURVIVAL_WAVES, CLEAR_KILLS, DEFENSE_MS, CORE_HP } = ArenaLab;
  const FIRST = ['crawler', 'crawler', 'crawler', 'shooter'];
  const MIXED = ['crawler', 'crawler', 'shooter', 'shooter', 'shield'];
  const SHOT_LIMIT = 128;
  const SHOT_RADIUS = 5;

  function poly(g, points, color, alpha = 1) {
    g.fillStyle(color, alpha).fillPoints(points.map(([x, y]) => ({ x, y })), true);
  }

  function floor(g, worldW, worldH) {
    const { x, y, width, height } = FLOOR;
    const right = x + width, bottom = y + height, cx = x + width / 2, cy = y + height / 2;
    const ring = Math.min(170, height / 2 - 6);
    g.fillStyle(0x1b231e).fillRect(0, 0, worldW, worldH);
    g.fillStyle(0x151d18).fillRect(0, 0, worldW, y - 20).fillRect(0, bottom + 16, worldW, 4);
    g.fillStyle(0x354234).fillRect(0, y - 20, worldW, 1).fillRect(0, bottom + 15, worldW, 1);
    g.fillStyle(0x121a15).fillRoundedRect(x - 16, y - 16, width + 32, height + 30, 11);
    g.fillStyle(0x394638).fillRoundedRect(x - 10, y - 10, width + 20, height + 18, 8);
    g.fillStyle(0x243028).fillRoundedRect(x, y, width, height, 5);
    for (let i = 0; i < 14; i++) {
      g.fillStyle(0x596b46, .028).fillEllipse(cx, cy, width * (.96 - i * .056), height * (.95 - i * .054));
    }
    for (let j = 1; j * 27 < height; j++) {
      const gy = y + j * 27;
      g.lineStyle(1, 0x9cae85, j % 2 ? .11 : .065).lineBetween(x + 1, gy, right - 1, gy);
    }
    for (let i = 1; i * 27 < width; i++) {
      const gx = x + i * 27;
      g.lineStyle(1, 0x9cae85, i % 2 ? .11 : .065).lineBetween(gx, y + 1, gx, bottom - 1);
    }
    g.lineStyle(1, 0x97ac80, .28).strokeRoundedRect(x, y, width, height, 5);
    g.lineStyle(1, 0x101912, .33).lineBetween(x + 2, cy, right - 2, cy).lineBetween(cx, y + 1, cx, bottom - 1);
    g.lineStyle(1, 0xc2d5a5, .23).strokeCircle(cx, cy, ring - 16).strokeCircle(cx, cy, ring);
    g.lineStyle(3, 0xc8d8a5, .29);
    for (let i = 0; i < 24; i++) {
      g.beginPath().arc(cx, cy, ring, i * Math.PI / 12, i * Math.PI / 12 + .06).strokePath();
    }
    g.lineStyle(1, 0x9daf87, .26).lineBetween(cx - 14, cy, cx + 14, cy).lineBetween(cx, cy - 14, cx, cy + 14);
    const [px, py] = SPAWN.player;
    g.fillStyle(0xb0d78b, .09).fillEllipse(px, py + 5, 97, 54);
    g.lineStyle(1, 0xb0d78b, .28).strokeEllipse(px, py + 5, 94, 52).strokeEllipse(px, py + 5, 76, 42);
    g.lineStyle(2, 0xb0d78b, .58).lineBetween(px - 52, py + 5, px - 43, py + 5).lineBetween(px + 43, py + 5, px + 52, py + 5);
    for (const gy of [y - 7, bottom + 2]) {
      for (let i = 0; i < 11; i++) {
        for (const gx of [x + 1 + i * 7, right - 76 + i * 7]) {
          poly(g, [[gx, gy + 3], [gx + 3, gy], [gx + 6, gy], [gx + 3, gy + 3]], 0xbdcc9d, .5);
        }
      }
    }
    for (const gx of [x - 8, right + 4]) {
      for (let gy = y + 9; gy < bottom - 5; gy += 16) g.fillStyle(0xb4c2a1, .25).fillRect(gx, gy, 4, 1);
      for (const gy of [y - 12, bottom + 11]) g.fillStyle(0xb4c2a1, .4).fillCircle(gx + 2, gy, 1.5);
    }
    const rand = mulberry32(31);
    for (let i = 0; i < 155; i++) {
      g.fillStyle(0xb9cca8, .045 + rand() * .09).fillRect(x + 3 + rand() * (width - 10), y + 2 + rand() * (height - 6), 1 + rand() * 2, 1);
    }
  }

  function actor(g, frame, white = false, hot = false) {
    const edge = frame?.color ?? 0xff9987;
    if (frame?.shape === 'hexagon') {
      const outline = [[3, 36], [15, 14], [49, 14], [61, 36], [49, 58], [15, 58]].map(([x, y]) => ({ x, y }));
      g.fillStyle(white ? 0xffffff : 0x213642).fillPoints(outline, true);
      if (!white) g.lineStyle(3, edge).strokePoints(outline, true);
      return;
    }
    const inner = frame ? 0x374f32 : hot ? 0x9b483e : 0x633733;
    const deep = frame ? 0x1b3026 : 0x3e2528;
    g.fillStyle(edge, .09).fillRoundedRect(5, 2, 54, 68, 25);
    g.fillStyle(edge, .17).fillRoundedRect(8, 5, 48, 62, 23);
    g.fillStyle(white ? 0xffffff : edge).fillRoundedRect(11, 7, 42, 58, 21);
    if (white) return;
    g.fillStyle(deep).fillRoundedRect(13, 9, 38, 54, 19);
    g.fillStyle(inner).fillRoundedRect(15, 10, 34, 39, 17);
    g.fillStyle(edge, .45).fillRoundedRect(23, 10, 18, 3, 2);
    g.fillStyle(0x111a17).fillRoundedRect(20, 49, 24, 9, 4);
    g.fillStyle(edge, .78).fillRect(25, 52, 3, 2).fillRect(31, 52, 3, 2).fillRect(37, 52, 3, 2);
    if (frame) {
      poly(g, [[15, 24], [26, 30], [38, 30], [49, 24], [47, 33], [38, 38], [26, 38], [17, 33]], 0x101c16);
      poly(g, [[17, 26], [28, 31], [36, 31], [47, 26], [45, 31], [36, 34], [28, 34], [19, 31]], 0xe3ffac);
      g.fillStyle(0xe2ffa2, .76).fillRect(31, 39, 2, 7);
    } else {
      poly(g, [[16, 23], [32, 28], [48, 23], [45, 37], [32, 45], [19, 37]], 0x241c21);
      poly(g, [[18, 25], [30, 30], [29, 35], [21, 32]], hot ? 0xffe0b8 : 0xffa18f);
      poly(g, [[46, 25], [34, 30], [35, 35], [43, 32]], hot ? 0xffe0b8 : 0xffa18f);
      g.fillStyle(edge, .81).fillTriangle(29, 39, 35, 39, 32, 43);
    }
  }

  function bake(g, key, width, height, draw, density = 4) {
    g.clear().scaleCanvas(density, density);
    draw(g);
    g.generateTexture(key, Math.ceil(width * density), Math.ceil(height * density));
    const frame = g.scene.textures.getFrame(key);
    frame.source.resolution = density;
    frame.setTrim(width, height, 0, 0, width, height);
  }

  class Boot extends Phaser.Scene {
    constructor() { super('Boot'); }

    create() {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      const texture = (...args) => bake(g, ...args);
      texture('shadow', 76, 34, s => {
        for (let i = 0; i < 5; i++) s.fillStyle(0x020905, .13).fillEllipse(38, 17, 75 - i * 9, 32 - i * 4);
      });
      for (const frame of Object.values(FRAMES)) {
        texture(frame.id, 64, 72, s => actor(s, frame));
        texture(`${frame.id}-white`, 64, 72, s => actor(s, frame, true));
      }
      texture('runner', 64, 72, s => actor(s));
      texture('runner-white', 64, 72, s => actor(s, null, true));
      texture('runner-hot', 64, 72, s => actor(s, null, false, true));
      texture('blade', 57, 20, s => {
        poly(s, [[9, 3], [44, 2], [56, 10], [46, 18], [9, 17]], 0xc0f48f, .16);
        poly(s, [[11, 6], [45, 4], [54, 10], [45, 16], [11, 14]], 0xcdf894);
        poly(s, [[14, 8], [46, 6], [52, 10], [14, 11]], 0xf4ffdd);
        s.fillStyle(0x85ab64).fillRoundedRect(2, 7, 10, 6, 2);
      });
      texture('impact', 82, 82, s => {
        s.lineStyle(2, 0xffd7a2, .6).strokeCircle(41, 41, 28);
        s.lineStyle(1, 0xffd7a2, .45).strokeCircle(41, 41, 35);
        poly(s, [[1, 41], [31, 34], [41, 8], [48, 34], [81, 41], [48, 49], [41, 75], [34, 49]], 0xffdeac, .76);
        poly(s, [[16, 41], [36, 36], [41, 23], [45, 36], [65, 41], [46, 45], [41, 60], [36, 45]], 0xffffef);
      });
      texture('dot', 6, 6, s => s.fillStyle(0xffe0a6).fillCircle(3, 3, 3).fillStyle(0xffffdf).fillCircle(3, 3, 1.7), 1);
      g.destroy();
      this.scene.start('Arena');
    }
  }

  class Arena extends Phaser.Scene {
    constructor() { super('Arena'); }

    create() {
      const { Profile } = ArenaLab;
      this.save = Profile.load();
      this.tuning = this.save.settings;
      this.seed = seedValue(ArenaLab.seedOverride || this.tuning.seed || null);
      this.effects = Profile.effects(this.save);
      this.router = ArenaLab.router;
      this.now = this.steps = 0;
      this.paused = false;
      this.suspended = ArenaLab.suspended;
      this.ink = this.add.graphics().setDepth(12);
      const rand = mulberry32(196);
      this.dust = Array.from({ length: 32 }, () => ({ x: rand(), y: rand(), size: .6 + rand() * 1.3,
        speed: 4 + rand() * 9, phase: rand() * Math.PI * 2 }));
      this.feel = new Feel(this);
      this.targets = [];
      this.events.off('update', this.cameras.update, this.cameras);
      this.scale.on('resize', this.resize, this);
      this.resize();
      this.player = new Player(this);
      this.freeTargets = Array.from({ length: ENEMY_LIMIT }, () => new Enemy(this));
      this.shots = Array.from({ length: SHOT_LIMIT }, () => ({ active: false }));
      this.marks = Array.from({ length: 32 }, () => ({ until: 0 }));
      this.hits = [];
      this.hitPool = Array.from({ length: ENEMY_LIMIT }, () => ({}));
      this.blasts = [];
      this.controls = new Controls(this);
      this.debug = new Debug(this);
      this.router.arena = this;
      this.events.on('preupdate', this.beginFrame, this);
      if (ArenaLab.bot) {
        this.bot = new ArenaLab.Bot(this);
        this.bot.start();
        this.router.go('arena');
      } else this.toMenu();
      console.assert(this.freeTargets.length + this.targets.length === ENEMY_LIMIT && PARTICLE_LIMIT <= 500, 'Бюджет арены');
    }

    resize() {
      const { width: w, height: h } = this.scale.baseSize;
      if (w === this.viewWidth && h === this.viewHeight) return;
      this.viewWidth = w;
      this.viewHeight = h;
      const zoom = this.pixelScale = Math.min(w / WIDTH, h / HEIGHT);
      const worldW = Math.max(WIDTH, w / zoom), worldH = Math.max(HEIGHT, h / zoom);
      const hudTop = 72 / zoom;
      const cssScale = h / Math.max(1, this.game.canvas.clientHeight);
      // The DOM bar can be taller than the device-pixel reserve on HiDPI or with a safe area.
      const hudReserve = Math.max(hudTop, $('hud-top').offsetHeight * cssScale / zoom);
      const top = 20 + Math.min(hudReserve, worldH - 40 - 2 * (ENEMIES.boss.radius + 7));
      const rebake = worldW !== this.worldW || worldH !== this.worldH || top !== FLOOR.y;
      this.worldW = worldW;
      this.worldH = worldH;
      Object.assign(FLOOR, { x: 20, y: top, width: worldW - 40, height: worldH - top - 20 });
      SPAWN.player[0] = worldW * (338 / WIDTH);
      SPAWN.player[1] = clamp(worldH * (307 / HEIGHT), top + 32, worldH - 52);
      this.physics.world.setBounds(FLOOR.x, FLOOR.y, FLOOR.width, FLOOR.height);
      if (this.player) {
        for (const actor of [this.player, ...this.targets]) {
          const { x, y, radius, body } = actor;
          const cx = clamp(x, FLOOR.x + radius, FLOOR.x + FLOOR.width - radius);
          const cy = clamp(y, top + radius, worldH - 20 - radius);
          if (x !== cx || y !== cy) {
            const { x: vx, y: vy } = body.velocity;
            body.reset(cx - radius, cy - radius);
            body.setVelocity(vx, vy);
          }
        }
      }
      const camera = this.cameras.main;
      camera.zoomEffect.reset();
      camera.off('camerazoomcomplete', this.feel.zoomBack);
      camera.setSize(w, h).setZoom(zoom).centerOn(worldW / 2, worldH / 2);

      const texW = Math.ceil(worldW), texH = Math.ceil(worldH);
      // shortcut: cap the floor texture on huge viewports; use tiles if those need full density.
      const density = Math.min(4, Math.ceil(zoom), 8192 / Math.max(texW, texH), Math.sqrt(16777216 / (texW * texH)));
      if (!rebake && this.floorDensity === density) return;
      if (this.floorImage) {
        this.floorImage.destroy();
        this.textures.remove('floor');
      }
      const g = this.make.graphics({ add: false });
      bake(g, 'floor', texW, texH, ink => floor(ink, texW, texH), density);
      g.destroy();
      this.floorImage = this.add.image(0, 0, 'floor').setOrigin(0).setDepth(-1);
      this.floorDensity = density;
    }

    get overlayPaused() { return this.phase === 'fight' && !this.bot && this.router.current !== 'arena'; }

    setSetting(key, value) {
      this.tuning[key] = value;
      if (key === 'volume') this.feel.audio.volume(value);
      ArenaLab.Profile.write(this.save);
      this.debug.sync(key);
    }

    suspend(on) {
      if (this.suspended === on) return;
      this.suspended = on;
      this.skipDelta = !on;
      if (on) this.controls.clear();
    }

    reset() {
      if (this.bot) return;
      if (this.phase === 'fight') {
        this.cause = 'Миссия прервана';
        this.end(false);
      } else this.toMenu();
    }

    toMenu(discard = false) {
      if (this.phase === 'fight' && !discard) {
        this.cause = 'Миссия прервана';
        this.end(false, false);
      }
      if (this.phase === 'fight' || this.phase === 'result') this.seed = seedValue(ArenaLab.seedOverride || this.tuning.seed || null);
      this.phase = 'idle';
      this.core = null;
      this.clearRound();
      this.now = this.wave = 0;
      this.resetPlayer();
      for (const sprite of [this.player.sprite, this.player.shadow, this.player.blade]) sprite.setVisible(false);
      this.controls.clear();
      this.feel.reset();
      this.debug.pause(false);
      this.debug.show(false);
      this.router.go('menu');
    }

    resetPlayer(weapon = WEAPONS.find(w => w.id === this.tuning.weaponId)) {
      this.effects = ArenaLab.Profile.effects(this.save);
      this.player.reset(weapon);
    }

    startRun(weapon, mission = MISSIONS[this.save.lastMission - 1]) {
      if (!missionOpen(this.save, mission)) return false;
      this.mission = mission;
      this.core = mission.type === 'defense' ? {
        get x() { return FLOOR.x + FLOOR.width / 2; },
        get y() { return FLOOR.y + FLOOR.height / 2; },
        radius: 25, hp: CORE_HP, maxHp: CORE_HP,
        hurt(damage) { this.hp = Math.max(0, this.hp - damage); }
      } : null;
      if (!this.bot && this.save.lastMission !== mission.id) {
        this.save.lastMission = mission.id;
        ArenaLab.Profile.write(this.save);
      }
      this.floorImage.setPosition(0, 0);
      this.now = this.accumulator = this.steps = 0;
      this.wave = this.kills = this.chainHits = 0;
      this.earned = ArenaLab.Profile.newRewards();
      this.cause = '';
      this.random = mulberry32(this.seed);
      this.fxRandom = mulberry32(this.seed ^ 0xa511e9b3);
      this.lootRandom = mulberry32(this.seed ^ 0x51f15e1d);
      this.summonRandom = mulberry32(this.seed ^ 0x3b1ca1e5);
      this.controls.clear();
      this.feel.reset();
      this.resetPlayer(weapon);
      this.debug.pause(false);
      this.debug.show(false);
      this.nextWave();
      return true;
    }

    clearRound() {
      for (const target of this.targets) { target.release(); this.freeTargets.push(target); }
      this.targets.length = this.hits.length = this.blasts.length = this.living = 0;
      this.markIndex = this.shotIndex = 0;
      for (const shot of this.shots) shot.active = false;
      for (const mark of this.marks) mark.until = 0;
    }

    nextWave() {
      this.clearRound();
      this.phase = 'fight';
      this.wave++;
      this.accumulator = 0;
      this.player.attack = this.player.dash = null;
      this.player.velocity.reset();
      this.player.queue.length = this.player.lastCombo = this.player.comboUntil = 0;
      const table = this.wave === 1 ? FIRST : MIXED;
      const count = Math.min(14, 3 + this.wave);
      for (let i = 0; i < count; i++) {
        const kind = table[Math.floor(this.random() * table.length)];
        const boss = i === 0 && this.mission.type === 'survival' && this.wave === SURVIVAL_WAVES;
        this.spawn(boss ? 'boss' : kind, !boss && i === 0 && this.wave % 5 === 0, this.random, i);
      }
    }

    spawn(kind, elite, random, slot) {
      const target = this.freeTargets.pop();
      if (!target) return;
      const margin = ENEMIES[kind].radius + 7;
      const { x, y, width, height } = FLOOR;
      const edge = Math.floor(random() * 4), pos = random();
      target.spawn(kind, elite, edge < 2 ? x + margin + (width - 2 * margin) * pos : edge === 2 ? x + margin : x + width - margin,
        edge >= 2 ? y + margin + (height - 2 * margin) * pos : edge === 0 ? y + margin : y + height - margin, slot);
      this.targets.push(target);
      this.living++;
    }

    summon() {
      this.spawn('crawler', false, this.summonRandom, 0);
      this.spawn('crawler', false, this.summonRandom, 1);
    }

    end(win, showResults = true) {
      if (this.phase !== 'fight') return;
      const { Profile } = ArenaLab;
      this.phase = 'result';
      this.won = win;
      this.reward = Profile.settle(this.save, this.earned, win, this.lootRandom, this.mission, this.now);
      Profile.write(this.save);
      this.controls.clear();
      if (!this.bot && showResults) this.router.go('results');
    }

    get damageScale() { return 1 + this.effects.damage; }

    deal(target, amount, angle, push, pierce, report) {
      if (target.dead || this.player.dead) return 0;
      const hp = target.hp;
      const damage = target.hurt(amount, angle, push, pierce);
      const dead = target.hp <= 0;
      if (!target.blocked || dead) target.flashUntil = this.feel.now + (dead ? 85 : 40);
      if (report) {
        const hit = this.hitPool[this.hits.length];
        hit.actor = target; hit.damage = damage; hit.dead = dead; hit.blocked = target.blocked;
        this.hits.push(hit);
      }
      const p = this.player;
      if (this.effects.vampire) p.hp = Math.min(p.maxHp, p.hp + Math.min(hp, damage) * this.effects.vampire);
      if (dead) {
        this.living--;
        this.kills++;
        p.onKill();
        ArenaLab.Profile.recordKill(this.earned, target.kind, target.elite, this.lootRandom);
        if (target.kind === 'crawler') this.blasts.push(target);
      }
      return damage;
    }

    hit(target, amount, angle, push = 0, pierce = false) {
      const damage = this.deal(target, amount * this.damageScale, angle, push, pierce, true);
      if (damage && this.effects.chain && ++this.chainHits % 4 === 0) this.chain(target, damage * this.effects.chain);
    }

    chain(target, damage) {
      let near = null, dist = Infinity;
      for (const other of this.targets) if (!other.dead && other !== target) {
        const d = (other.x - target.x) ** 2 + (other.y - target.y) ** 2;
        if (d < dist) { near = other; dist = d; }
      }
      if (!near) return;
      this.mark(target.x, target.y, 0, 0xa7defd, near.x, near.y);
      this.deal(near, damage, Math.atan2(near.y - target.y, near.x - target.x), 0, true, false);
    }

    flushHits(aim, strong) {
      if (this.hits.length) this.feel.contact(this.hits, aim, strong);
      this.hits.length = 0;
    }

    mark(x, y, r, color, ex = 0, ey = 0) {
      const m = this.marks[this.markIndex++ % this.marks.length];
      m.x = x; m.y = y; m.r = r; m.color = color; m.ex = ex; m.ey = ey;
      m.until = this.feel.now + 245;
    }

    dashHits(px, py) {
      const { player } = this;
      const dash = player.dash;
      if (!dash) return;
      if (dash.blink) this.mark(px, py, 0, player.frame.color, player.x, player.y);
      for (const target of this.targets) if (!target.dead && target.lastDash !== player.dashId &&
        segmentHit(px - target.prevX, py - target.prevY, player.x - target.x, player.y - target.y, 0, 0,
          target.radius + player.radius) !== Infinity) {
        target.lastDash = player.dashId;
        this.hit(target, dash.blink?.damage ?? 12, dash.aim, 0, true);
        if (this.effects.fire && !target.dead) {
          target.burnAt = this.now + 250;
          target.burnUntil = this.now + 2000;
        }
      }
      this.flushHits(dash.aim, false);
    }

    fire(x, y, aim, speed, damage, friendly, pierce, source) {
      for (let i = 0; i < this.shots.length; i++) {
        const shot = this.shots[this.shotIndex++ % this.shots.length];
        if (shot.active) continue;
        shot.active = true;
        shot.x = x; shot.y = y; shot.vx = Math.cos(aim) * speed; shot.vy = Math.sin(aim) * speed;
        shot.damage = damage; shot.friendly = friendly; shot.pierce = pierce; shot.source = source; shot.aim = aim;
        break;
      }
    }

    moveShots(px, py) {
      const { player, core } = this;
      for (const s of this.shots) if (s.active) {
        const x = s.x + s.vx * STEP / 1000, y = s.y + s.vy * STEP / 1000;
        if (s.friendly) {
          let first = null, t = Infinity;
          for (const enemy of this.targets) if (!enemy.dead) {
            const entry = segmentHit(s.x, s.y, x, y, enemy.x, enemy.y, enemy.radius + SHOT_RADIUS);
            if (entry < t) { first = enemy; t = entry; }
          }
          if (first) {
            this.hit(first, s.damage, s.aim, 0, s.pierce);
            this.flushHits(s.aim, s.pierce);
            s.active = false;
          }
        } else {
          const dome = player.domeRadius;
          const entry = segmentHit(s.x - px, s.y - py, x - player.x, y - player.y, 0, 0, (dome || player.radius) + SHOT_RADIUS);
          const coreEntry = core?.hp > 0 ? segmentHit(s.x, s.y, x, y, core.x, core.y, core.radius + SHOT_RADIUS) : Infinity;
          if (coreEntry < entry) {
            core.hurt(s.damage);
            s.active = false;
          } else if (entry !== Infinity) {
            // The dome consumes the projectile even if the impact breaks it.
            if (dome) player.absorb(s.damage);
            else if (player.dash && this.effects.reflect) {
              s.x += (x - s.x) * entry; s.y += (y - s.y) * entry;
              s.friendly = s.pierce = true;
              s.vx = -s.vx; s.vy = -s.vy; s.damage *= this.effects.reflect; s.aim += Math.PI;
              this.mark(s.x, s.y, 23, 0xc2fbff);
              continue;
            } else player.hurt(s.damage, s.aim, s.source);
            s.active = false;
          }
        }
        s.x = x; s.y = y;
        if (x < FLOOR.x || x > FLOOR.x + FLOOR.width || y < FLOOR.y || y > FLOOR.y + FLOOR.height) s.active = false;
      }
    }

    explodeCrawlers() {
      const { player, core } = this;
      for (const target of this.blasts) {
        const dx = player.x - target.x, dy = player.y - target.y;
        const damage = (target.elite ? 15.6 : 12) * this.mission.dmgScale;
        this.mark(target.x, target.y, 40, 0xff8d5e);
        if (dx * dx + dy * dy <= 40 ** 2) player.hurt(damage, Math.atan2(dy, dx),
          target.elite ? 'Взрыв элитного ползуна' : 'Взрыв ползуна');
        if (core && (core.x - target.x) ** 2 + (core.y - target.y) ** 2 <= 40 ** 2) core.hurt(damage);
      }
      this.blasts.length = 0;
    }

    beginFrame(_time, delta) {
      if (!this.bot?.fast) {
        const overlay = this.overlayPaused;
        const step = !this.suspended && !overlay && this.paused && this.steps > 0;
        if (step) this.steps--;
        const raw = this.skipDelta ? 0 : Math.max(0, this.game.loop.rawDelta);
        this.skipDelta = false;
        this.frame = this.feel.advance(raw, overlay || this.paused || this.suspended, step, delta);
      }
    }

    update(time) {
      if (this.bot) this.bot.update(time);
      else if (this.frame) this.runSteps(time, this.frame.world);
      if (this.frame?.ui) this.cameras.update(time, this.frame.ui);
      this.paint();
      this.debug.render(time, this.children.list.length + this.feel.emitter.getAliveParticleCount());
    }

    runSteps(time, delta) {
      if (delta <= 0 || this.phase !== 'fight') return;
      this.accumulator += delta;
      while (this.accumulator >= STEP - 1e-7) {
        this.accumulator = Math.max(0, this.accumulator - STEP);
        this.now += STEP;
        this.bot?.act();
        const { player } = this;
        const px = player.x, py = player.y;
        player.prepare(STEP);
        for (const target of this.targets) target.prepare(STEP);
        const world = this.physics.world;
        world.update(time, STEP * world.timeScale);
        world.postUpdate();
        this.dashHits(px, py);
        this.moveShots(px, py);
        for (const target of this.targets) target.touchTargets(px, py);
        if (!player.dead) player.finish(STEP);
        this.explodeCrawlers();
        if (this.core?.hp === 0) {
          this.cause = 'Ядро разрушено';
          this.end(false);
        } else if (player.dead) this.end(false);
        else if ((this.mission.type === 'clear' && this.kills >= CLEAR_KILLS) ||
                 (this.core && this.now >= DEFENSE_MS - 1e-6) ||
                 (this.mission.type === 'survival' && this.wave === SURVIVAL_WAVES && !this.living)) this.end(true);
        else if (!this.living) this.nextWave();
        if (this.phase !== 'fight' || this.feel.freeze > 0) break;
      }
    }

    paint() {
      const g = this.ink.clear();
      if (this.phase === 'idle') {
        if (this.router.current !== 'map') this.paintLobby(g);
        return;
      }
      if (this.core) {
        const { x, y, radius, hp, maxHp } = this.core;
        const color = hp ? 0x8fd8ef : 0xff937e;
        g.fillStyle(0x16242a).fillCircle(x, y, radius).lineStyle(3, color).strokeCircle(x, y, radius);
        g.fillStyle(color, .65).fillCircle(x, y, radius / 2);
        g.fillStyle(0x151f17).fillRect(x - 32, y + radius + 8, 64, 6);
        g.fillStyle(color).fillRect(x - 31, y + radius + 9, 62 * hp / maxHp, 4);
      }
      this.player.render(g);
      for (let i = this.targets.length - 1; i >= 0; i--) {
        const target = this.targets[i];
        if (target.hp <= 0 && this.feel.now >= target.flashUntil) {
          target.release();
          this.targets[i] = this.targets[this.targets.length - 1];
          this.targets.pop();
          this.freeTargets.push(target);
        } else target.render(g);
      }
      for (const s of this.shots) if (s.active) {
        const color = s.friendly ? 0xd9ffae : 0xff987a;
        g.lineStyle(4, color, .75).lineBetween(s.x, s.y, s.x - s.vx * .023, s.y - s.vy * .023);
        g.fillStyle(color).fillCircle(s.x, s.y, SHOT_RADIUS);
      }
      for (const m of this.marks) if (m.until > this.feel.now) {
        const t = (m.until - this.feel.now) / 245;
        g.lineStyle(3, m.color, t);
        if (m.r) g.strokeCircle(m.x, m.y, m.r * (1 - .4 * t));
        else g.lineBetween(m.x, m.y, m.ex, m.ey);
      }
      this.feel.render();
      if (this.tuning.hitboxes) this.drawHitboxes(g);
    }

    paintLobby(g) {
      const still = this.router.motion.matches;
      const { worldW, worldH } = this;
      const { x, y } = this.router.parallax;
      const dx = still ? 0 : x * this.scale.displayScale.x / this.pixelScale;
      const dy = still ? 0 : y * this.scale.displayScale.y / this.pixelScale;
      const t = still ? 0 : this.feel.now / 1000;
      this.floorImage.setPosition(dx * .6, dy * .6);
      for (const mote of this.dust) {
        const y = worldH - (mote.y * worldH + t * mote.speed) % worldH;
        g.fillStyle(0xf5c56b, .25 + Math.sin(t * .7 + mote.phase) * .15)
          .fillCircle(mote.x * worldW + dx + Math.sin(t * .3 + mote.phase) * 11, y + dy, mote.size);
      }
    }

    drawHitboxes(g) {
      g.lineStyle(1, 0x8ffac2, .85).strokeRect(FLOOR.x, FLOOR.y, FLOOR.width, FLOOR.height);
      const p = this.player;
      if (!p.dead) g.lineStyle(1, 0x9affdf, .95).strokeCircle(p.x, p.y, p.radius);
      if (this.core?.hp > 0) g.lineStyle(1, 0x8fd8ef, .95).strokeCircle(this.core.x, this.core.y, this.core.radius);
      for (const actor of this.targets) if (!actor.dead) g.lineStyle(1, 0xffba9e, .95).strokeCircle(actor.x, actor.y, actor.radius);
      const a = this.player.attack;
      if (a && !a.ranged) {
        const { x, y } = this.player;
        const color = a.contacted ? 0xffc087 : 0xabffc9;
        g.fillStyle(color, .13).lineStyle(1.5, color, .9).beginPath().moveTo(x, y)
          .arc(x, y, a.reach, a.aim - a.half, a.aim + a.half).closePath().fillPath().strokePath();
      }
    }
  }

  Object.assign(ArenaLab, { Boot, Arena });
})();
