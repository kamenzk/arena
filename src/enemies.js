'use strict';

(() => {
  const { clamp, cubic, angleDelta, segmentHit, FLOOR } = ArenaLab;
  const ENEMY_LIMIT = 120;
  const CHARGE = { windup: 300, duration: 270, speed: 910, recovery: 600, reach: 270 };
  const ENEMIES = {
    crawler: { hp: 32, damage: 18, radius: 17, color: 0xff937e, name: 'Рывок ползуна' },
    shooter: { hp: 24, damage: 8, radius: 16, color: 0xffdb85, name: 'Стрела стрелка' },
    shield: { hp: 60, damage: 14, radius: 21, color: 0x8fd8ef, name: 'Удар щитоносца' },
    boss: { hp: 900, damage: 24, radius: 32, color: 0xfca2f6, name: 'Рывок босса' }
  };

  class Enemy {
    constructor(scene) {
      this.scene = scene;
      this.body = scene.physics.add.body(0, 0, 34, 34).setCircle(17).setCollideWorldBounds(true);
      scene.physics.world.disableBody(this.body);
      this.shadow = scene.add.image(0, 0, 'shadow').setDepth(2).setVisible(false);
      this.sprite = scene.add.image(0, 0, 'runner').setDepth(8).setVisible(false);
    }

    get x() { return this.body.center.x; }
    get y() { return this.body.center.y; }
    get dead() { return this.hp <= 0 || this.phase === 'spawn'; }

    closestTarget() {
      const { player, core } = this.scene;
      if (core?.hp > 0) {
        const { x, y } = this;
        if ((core.x - x) ** 2 + (core.y - y) ** 2 < (player.x - x) ** 2 + (player.y - y) ** 2) return core;
      }
      return player;
    }

    spawn(kind, elite, x, y, slot) {
      const stats = ENEMIES[kind];
      const { hpScale, dmgScale } = this.scene.mission;
      this.kind = kind;
      this.elite = elite;
      this.radius = stats.radius;
      this.color = elite ? 0xffb6f0 : stats.color;
      this.maxHp = this.hp = stats.hp * hpScale * (elite ? 1.8 : 1);
      this.damage = stats.damage * dmgScale * (elite ? 1.3 : 1);
      this.source = elite ? `Элита: ${stats.name.toLowerCase()}` : stats.name;
      this.angle = this.facing = Math.atan2(this.scene.player.y - y, this.scene.player.x - x);
      this.flashUntil = this.recoilAt = this.pushAt = this.burnAt = this.burnUntil = this.lastDash = 0;
      this.bossPhase = 1;
      this.moveIndex = 0;
      this.delay = 220 + slot * 97 % 400;
      this.body.setCircle(this.radius).reset(x - this.radius, y - this.radius);
      this.state('spawn', 400);
    }

    release() {
      if (this.body.enable) this.scene.physics.world.disableBody(this.body);
      this.body.stop();
      this.shadow.setVisible(false);
      this.sprite.setVisible(false);
    }

    state(phase, duration) {
      this.phase = phase;
      this.started = this.scene.now;
      this.ends = this.started + duration;
    }

    tell(duration, move) {
      this.angle = this.facing;
      this.move = move;
      this.state('tell', duration);
    }

    launch() {
      const { scene, move, angle, kind } = this;
      if (move === 'charge') {
        this.spent = false;
        this.state('charge', kind === 'boss' ? 350 : CHARGE.duration);
        return;
      }
      if (move === 'shoot') scene.fire(this.x, this.y, angle, 260, this.damage, false, false, this.source);
      if (move === 'fan') {
        const range = this.bossPhase === 3 ? 3 : 2;
        for (let i = -range; i <= range; i++) scene.fire(this.x, this.y, angle + i * .24, 260, this.damage / 2, false, false, 'Веер босса');
      }
      if (move === 'summon') scene.summon();
      if (move === 'bash') {
        const target = this.closestTarget();
        const dx = target.x - this.x, dy = target.y - this.y;
        if (dx * dx + dy * dy <= 65 ** 2 && Math.abs(angleDelta(Math.atan2(dy, dx), angle)) <= 1) {
          target.hurt(this.damage, angle, this.source);
        }
      }
      this.state('open', kind === 'boss' ? 790 : move === 'shoot' ? 950 : 690);
    }

    prepare(dt) {
      const { scene, body, kind } = this;
      const { now } = scene;
      if (this.hp <= 0) return;
      if (this.phase === 'spawn') {
        if (now < this.ends - 1e-6) return;
        scene.physics.world.add(body);
        this.state('idle', this.delay);
      }
      this.prevX = this.x;
      this.prevY = this.y;
      if (this.burnAt && now >= this.burnAt - 1e-6) {
        this.burnAt += 250;
        if (this.burnAt > this.burnUntil + 1e-6) this.burnAt = 0;
        scene.deal(this, scene.effects.fire * .25 * scene.damageScale, 0, 0, true, false);
        if (this.dead) return;
      }

      const target = this.closestTarget();
      const dx = target.x - this.x, dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (this.phase === 'idle' || this.phase === 'open') this.facing = Math.atan2(dy, dx);
      if (now >= this.ends - 1e-6) {
        if (this.phase === 'tell') this.launch();
        else if (this.phase === 'charge') this.state('open', kind === 'boss' ? 790 : CHARGE.recovery);
        else if (this.phase === 'open') this.state('idle', 280);
        else if (kind === 'crawler' && dist <= CHARGE.reach) this.tell(CHARGE.windup, 'charge');
        else if (kind === 'shooter' && dist <= 268) this.tell(500, 'shoot');
        else if (kind === 'shield' && dist <= 60) this.tell(360, 'bash');
        else if (kind === 'boss') {
          const phase = this.hp <= this.maxHp * .33 ? 3 : this.hp <= this.maxHp * .66 ? 2 : 1;
          if (phase !== this.bossPhase) { this.bossPhase = phase; this.moveIndex = phase - 1; }
          const move = this.moveIndex % phase;
          if (move !== 0 || dist <= 348) {
            this.moveIndex++;
            this.tell(600, move === 0 ? 'charge' : move === 1 ? 'fan' : 'summon');
          }
        }
      }

      if (this.pushAt) {
        const age = now - this.pushAt;
        const speed = this.pushDistance * (cubic(age / 100) - cubic((age - dt) / 100)) * 1000 / dt;
        body.setVelocity(this.pushX * speed, this.pushY * speed);
        if (age >= 100 - 1e-6) this.pushAt = 0;
      } else if (this.phase === 'charge') {
        const speed = (kind === 'boss' ? 760 : CHARGE.speed) * clamp((this.ends - now) / dt);
        body.setVelocity(Math.cos(this.angle) * speed, Math.sin(this.angle) * speed);
      } else if (this.phase === 'tell' || this.phase === 'open' && kind !== 'shooter') body.stop();
      else {
        const speed = kind === 'shooter' ? (dist > 235 ? 135 : dist < 205 ? -135 : 0) :
          dist > this.radius + target.radius + 6 ? (kind === 'crawler' ? 135 : 105) : 0;
        let vx = dx * speed / (dist || 1), vy = dy * speed / (dist || 1);
        for (const other of scene.targets) {
          if (other === this || other.dead) continue;
          const x = this.x - other.x, y = this.y - other.y;
          const gap = this.radius + other.radius + 7;
          if (Math.abs(x) >= gap || Math.abs(y) >= gap) continue;
          const d = Math.hypot(x, y);
          if (d < gap) {
            vx += d ? x / d * (gap - d) * 6 : this.facing >= 0 ? 90 : -90;
            vy += d ? y / d * (gap - d) * 6 : 0;
          }
        }
        body.setVelocity(clamp(vx, -220, 220), clamp(vy, -220, 220));
      }
    }

    touchTargets(px, py) {
      if (this.dead || this.phase !== 'charge' || this.spent) return;
      const { player, core } = this.scene;
      const entry = segmentHit(this.prevX - px, this.prevY - py, this.x - player.x, this.y - player.y, 0, 0, this.radius + player.radius);
      const coreEntry = core?.hp > 0 ? segmentHit(this.prevX, this.prevY, this.x, this.y, core.x, core.y, this.radius + core.radius) : Infinity;
      if (coreEntry < entry) core.hurt(this.damage);
      else if (entry !== Infinity) player.hurt(this.damage, this.angle, this.source);
      else return;
      this.spent = true;
    }

    hurt(damage, angle, push, pierce) {
      this.blocked = this.kind === 'shield' && !pierce && Math.cos(angle + Math.PI - this.facing) >= 0;
      if (this.blocked) damage *= .1;
      this.hp = Math.max(0, this.hp - damage);
      this.recoilAt = this.scene.now + 10;
      this.recoilSide = Math.sign(Math.cos(angle));
      if (!this.hp) {
        this.scene.physics.world.disableBody(this.body);
        this.state('dead', 0);
      } else if (push) {
        this.pushAt = this.scene.now;
        this.pushDistance = push;
        this.pushX = Math.cos(angle);
        this.pushY = Math.sin(angle);
        if (this.kind !== 'boss' && !this.blocked) this.state('open', CHARGE.recovery);
      }
      return damage;
    }

    telegraph(g, t) {
      const { x, y, angle, move, color } = this;
      const pulse = .62 + .38 * Math.sin(t * 21);
      const boss = this.kind === 'boss';
      g.lineStyle(2, color, pulse).strokeCircle(x, y, this.radius + 8 + 9 * cubic(t));
      if (move === 'summon') {
        g.strokeCircle(x, y, 50 + 22 * t);
        return;
      }
      const reach = move === 'charge' ? (boss ? 266 : 246) : move === 'bash' ? 65 : 215;
      const vX = Math.cos(angle), vY = Math.sin(angle);
      const endX = clamp(x + vX * reach, FLOOR.x, FLOOR.x + FLOOR.width);
      const endY = clamp(y + vY * reach, FLOOR.y, FLOOR.y + FLOOR.height);
      g.lineStyle(move === 'charge' ? this.radius * 2 : 8, color, .07 + .12 * t).lineBetween(x, y, endX, endY);
      g.lineStyle(2, color, .35 + .45 * pulse).lineBetween(x, y, endX, endY);
      if (move === 'fan') for (let i = -this.bossPhase; i <= this.bossPhase; i++) if (i) {
        const a = angle + i * .24;
        g.lineBetween(x, y, x + Math.cos(a) * 145, y + Math.sin(a) * 145);
      }
    }

    render(g) {
      const { x, y, radius, color, kind } = this;
      const now = this.scene.now;
      if (this.phase === 'spawn') {
        const t = clamp(1 - (this.ends - now) / 400);
        g.fillStyle(color, .1 + .19 * t).fillCircle(x, y, radius + 6);
        g.lineStyle(2, color, .9).strokeCircle(x, y, radius + 12 - 8 * t);
        return;
      }
      const flash = this.scene.feel.now < this.flashUntil;
      const alive = this.hp > 0;
      this.shadow.setVisible(alive).setPosition(x, y + 8).setScale(radius / 17);
      this.sprite.setVisible(alive || flash);
      if (!alive && !flash) return;
      const telling = this.phase === 'tell', charging = this.phase === 'charge';
      if (telling) this.telegraph(g, clamp((now - this.started) / (this.ends - this.started)));
      if (this.elite) g.lineStyle(2, color, .53 + Math.sin(now / 150) * .22).strokeEllipse(x, y + 6, 75, 46);
      if (kind === 'shield' && alive) {
        g.lineStyle(5, color, .85).beginPath().arc(x, y, radius + 7, this.facing - 1.57, this.facing + 1.57).strokePath();
      }
      if (kind === 'shooter' && alive) g.lineStyle(2, color, .85).strokeCircle(x, y, 20);
      if (this.burnAt && alive) g.lineStyle(2, 0xff9e49, .9).strokeCircle(x, y + 4, radius + 3);
      const tilt = charging ? Math.cos(this.angle) * 19 : 0;
      const recoil = now >= this.recoilAt && this.recoilAt ? 9 * this.recoilSide * (1 - cubic((now - this.recoilAt) / 105)) : 0;
      this.sprite.setTexture(flash ? 'runner-white' : telling || charging ? 'runner-hot' : 'runner')
        .setPosition(x, y - radius * .7).setScale(radius / 17).setAngle(tilt + recoil);
      if (!alive) return;
      const bar = radius * 3.2;
      g.fillStyle(0x151f17, .95).fillRect(x - bar / 2, y + radius + 7, bar, 5);
      g.fillStyle(color, .95).fillRect(x - bar / 2 + 1, y + radius + 8, (bar - 2) * this.hp / this.maxHp, 3);
    }
  }

  Object.assign(ArenaLab, { Enemy, ENEMIES, ENEMY_LIMIT });
})();
