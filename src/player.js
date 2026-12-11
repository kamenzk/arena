'use strict';

(() => {
  const { SPAWN, WEAPONS, FRAMES, clamp, cubic, mix, rad, angleDelta, inArc, $ } = ArenaLab;
  const MOVE = { accel: 1800, friction: 1400 };
  const DASH = { duration: 180, cooldown: 700 };
  const BUFFER = 120;
  const COMBO_WINDOW = 180;
  const CAST = {
    blink(player, ability) {
      if (player.dash) return false;
      player.startDash(player.aim(), ability);
    },
    volley(player, { count, damage, speed, spread }) {
      const { scene, x, y } = player, aim = player.aim();
      for (let i = 0; i < count; i++) scene.fire(x, y, aim + (i - (count - 1) / 2) * spread, speed, damage, true, false);
    },
    dome(player, { radius, absorb, duration }) {
      player.dome = { radius, hp: absorb, until: player.scene.now + duration };
    },
    wave(player, { radius, damage, push }) {
      const { scene, x, y, frame } = player;
      scene.mark(x, y, radius, frame.color);
      for (const target of scene.targets) {
        const dx = target.x - x, dy = target.y - y;
        if (!target.dead && dx * dx + dy * dy <= radius ** 2) scene.hit(target, damage, Math.atan2(dy, dx), push, true);
      }
      scene.flushHits(player.aim(), true);
    }
  };

  class Player {
    constructor(scene) {
      this.scene = scene;
      this.body = scene.physics.add.body(0, 0).setCollideWorldBounds(true);
      this.shadow = scene.add.image(0, 0, 'shadow').setDepth(2);
      this.sprite = scene.add.image(0, 0, scene.save.frames.selected).setDepth(8);
      this.blade = scene.add.image(0, 0, 'blade').setOrigin(.19, .5).setDepth(11);
      this.move = new Phaser.Math.Vector2();
      this.velocity = new Phaser.Math.Vector2();
      this.queue = [];
      this.attackState = {};
      this.dashState = { v: new Phaser.Math.Vector2() };
      this.injury = { actor: this, damage: 0, dead: false };
      this.injuryHits = [this.injury];
      this.reset();
    }

    get x() { return this.body.center.x; }
    get y() { return this.body.center.y; }
    get dead() { return this.hp <= 0; }
    get domeRadius() {
      const { dome } = this;
      return dome?.hp > 0 && !this.dead && this.scene.now < dome.until - 1e-6 ? dome.radius : 0;
    }
    get phasing() { return this.dash && (!!this.dash.blink || this.scene.now - this.dash.start < this.scene.tuning.iframes); }
    get charge() { return clamp(1 - (this.dashReadyAt - this.scene.now) / this.dashCooldown); }
    get comboDisplay() {
      if (this.attack) return this.attack.combo;
      return this.scene.now <= this.comboUntil ? this.lastCombo : 0;
    }

    reset(weapon = WEAPONS[0]) {
      const { scene } = this;
      const frame = this.frame = FRAMES[scene.save.frames.selected];
      this.weapon = weapon;
      this.radius = frame.radius;
      this.hp = this.maxHp = frame.hp + 4 * (scene.save.rank - 1) + scene.effects.hp;
      this.speed = frame.speed * (1 + scene.effects.speed);
      this.cooldownScale = 1 - scene.effects.cooldown;
      this.dashCooldown = DASH.cooldown * this.cooldownScale;
      this.abilityReadyAt = frame.abilities.map(() => 0);
      this.hasteUntil = this.dashId = 0;
      this.attack = this.dash = this.dome = null;
      this.queue.length = 0;
      this.move.reset();
      this.velocity.reset();
      this.lastAim = -.19;
      this.lean = this.lastCombo = this.comboUntil = this.dashReadyAt = this.hurtUntil = this.flashUntil = 0;
      this.body.enable = true;
      this.body.setCircle(this.radius).reset(SPAWN.player[0] - this.radius, SPAWN.player[1] - this.radius);
    }

    movement(x, y) {
      this.move.set(x, y);
      if (this.move.lengthSq() > 1) this.move.normalize();
    }

    aim() {
      const point = this.scene.controls?.pointer;
      if (point) this.lastAim = Math.atan2(point.y - (this.y - 12), point.x - this.x);
      return this.lastAim;
    }

    assisted(aim) {
      let best = aim;
      let error = rad(20) + 1e-6;
      const range = this.weapon === WEAPONS[2] ? 480 : 168;
      for (const enemy of this.scene.targets) {
        if (enemy.dead || Math.hypot(enemy.x - this.x, enemy.y - this.y) > range) continue;
        const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
        const gap = Math.abs(angleDelta(angle, aim));
        if (gap < error) { error = gap; best = angle; }
      }
      return best;
    }

    strike(aim, heavy = false, assist = false, input = {}) {
      if (this.dead) return null;
      heavy ||= this.weapon === WEAPONS[1];
      input.aim = aim;
      input.heavy = heavy;
      input.assist = assist;
      input.expires = this.scene.now + BUFFER;
      if (!this.attack && !this.dash) this.startStrike(input);
      else {
        const slots = this.attack?.combo === 1 && !heavy && !this.queue[0]?.heavy ? 2 : 1;
        if (this.queue.length >= slots) return null;
        this.queue.push(input);
        if (this.attack?.contacted) this.reserveChain();
      }
      return input;
    }

    reserveChain() {
      // At contact, taps still in the buffer reserve their place in this combo.
      let length = 0;
      for (const input of this.queue) if (input.expires >= this.scene.now - 1e-6) {
        input.expires = Infinity;
        this.queue[length++] = input;
      }
      this.queue.length = length;
    }

    startStrike(input) {
      const { heavy, assist, aim } = input;
      const combo = !heavy && this.scene.now <= this.comboUntil ? this.lastCombo % 3 + 1 : heavy ? 0 : 1;
      const wind = heavy ? 220 : 16;
      const a = this.attack = this.attackState;
      a.input = input;
      a.combo = combo;
      a.heavy = heavy;
      a.wind = wind;
      a.contact = wind + 64;
      a.finish = wind + 184;
      a.age = a.nextAge = 0;
      a.contacted = false;
      a.aim = assist ? this.assisted(aim) : aim;
      a.side = combo === 2 ? -1 : 1;
      a.reach = heavy ? 116 : combo === 3 ? 102 : 92;
      a.half = rad(heavy ? 57 : combo === 3 ? 51 : 42);
      a.ranged = this.weapon === WEAPONS[2];
      a.lunge = a.ranged ? 0 : heavy ? 38 : combo === 3 ? 33 : 25;
      this.scene.feel.audio.swing(heavy);
    }

    steer(input, aim) {
      if (!input) return;
      input.aim = aim;
      if (this.attack?.input === input && !this.attack.contacted) this.attack.aim = this.assisted(aim);
    }

    dodge() {
      if (this.dead || this.dash || this.charge < 1) return;
      const aim = this.move.lengthSq() > .03 ? this.move.angle() : this.aim();
      this.dashReadyAt = this.scene.now + this.dashCooldown;
      this.startDash(aim);
    }

    startDash(aim, blink) {
      const dash = this.dash = this.dashState;
      dash.start = this.scene.now;
      dash.age = 0;
      dash.aim = aim;
      dash.blink = blink;
      dash.v.set(Math.cos(aim), Math.sin(aim));
      this.dashId++;
      this.attack = null;
      this.queue.length = this.lastCombo = this.comboUntil = 0;
      this.scene.feel.dash(this, aim);
    }

    prepare(dt) {
      if (this.dead) return;
      if (this.dash) {
        const { v, age, blink } = this.dash;
        // One physics step keeps the teleport swept against enemies, bullets and world bounds.
        const speed = blink ? blink.distance * 1000 / dt : this.scene.tuning.dashSpeed * Math.min(1, (DASH.duration - age) / dt);
        this.body.setVelocity(v.x * speed, v.y * speed);
        return;
      }

      const speed = this.speed * (this.scene.now < this.hasteUntil ? 1 + this.frame.passive.killSpeed : 1);
      const dx = this.move.x * speed - this.velocity.x;
      const dy = this.move.y * speed - this.velocity.y;
      const change = (this.move.lengthSq() ? MOVE.accel : MOVE.friction) * dt / 1000;
      const fraction = Math.min(1, change / (Math.hypot(dx, dy) || 1));
      this.velocity.x += dx * fraction;
      this.velocity.y += dy * fraction;
      this.lean = mix(this.lean, this.velocity.x / this.speed * 12, cubic(dt / 92));

      const attack = this.attack;
      if (!attack) {
        this.body.setVelocity(this.velocity.x, this.velocity.y);
        return;
      }
      attack.nextAge = attack.age + dt * this.scene.tuning.attackSpeed;
      const burst = attack.lunge * (cubic((attack.nextAge - attack.wind) / 64) - cubic((attack.age - attack.wind) / 64)) * 1000 / dt;
      this.body.setVelocity(this.velocity.x * .36 + burst * Math.cos(attack.aim), this.velocity.y * .36 + burst * Math.sin(attack.aim));
    }

    finish(dt) {
      if (this.dash) {
        const { v, age } = this.dash;
        this.dash.age = age + dt;
        if (age < 55 && this.dash.age >= 55) this.scene.feel.ghost(this, 1);
        if (age < 110 && this.dash.age >= 110) this.scene.feel.ghost(this, 2);
        if (this.dash.blink || this.dash.age >= DASH.duration) {
          this.velocity.set(v.x * this.speed * .45, v.y * this.speed * .45);
          this.lean = v.x * 12;
          this.dash = null;
        }
      }
      const attack = this.attack;
      if (attack) {
        attack.age = attack.nextAge;
        if (!attack.contacted && attack.age >= attack.contact - 1e-6) {
          attack.contacted = true;
          this.reserveChain();
          this.contact(attack);
          if (this.scene.feel.freeze > 0) attack.age = attack.contact;
        }
        if (attack.age >= attack.finish - 1e-6) {
          this.lastCombo = attack.combo;
          this.comboUntil = this.scene.now + COMBO_WINDOW;
          this.attack = null;
        }
      }
      if (!this.attack && !this.dash && !this.dead) {
        const next = this.queue.shift();
        if (next && next.expires >= this.scene.now) this.startStrike(next);
      }
    }

    contact(attack) {
      const { scene, weapon, x, y } = this;
      const { aim, combo, heavy, reach, half, ranged } = attack;
      if (ranged) {
        scene.fire(x, y, aim, 520, weapon.damage[0], true, heavy);
        return;
      }
      const strong = heavy || combo === 3;
      const push = strong ? scene.tuning.knockback : 0;
      const damage = weapon === WEAPONS[1] ? weapon.damage[0] : weapon.damage[heavy ? 3 : combo - 1];
      let nearest = null, distance = Infinity;
      for (const target of scene.targets) {
        if (target.dead || !inArc(x, y, aim, target, reach, half)) continue;
        const angle = Math.atan2(target.y - y, target.x - x);
        if (heavy) scene.hit(target, damage, angle, push, true);
        else {
          const d = (target.x - x) ** 2 + (target.y - y) ** 2;
          if (d < distance) { nearest = target; distance = d; }
        }
      }
      if (nearest) scene.hit(nearest, damage, Math.atan2(nearest.y - y, nearest.x - x), push);
      scene.flushHits(aim, strong);
    }

    onKill() {
      const { killDuration } = this.frame.passive;
      if (killDuration) this.hasteUntil = this.scene.now + killDuration;
    }

    hasAbility(index) { return this.scene.save.rank >= this.frame.abilities[index]?.rank; }

    cast(index) {
      const { scene } = this;
      if (scene.phase !== 'fight' || this.dead || !this.hasAbility(index) || this.abilityReadyAt[index] > scene.now + 1e-6) return false;
      const ability = this.frame.abilities[index];
      if (CAST[ability.id](this, ability) === false) return false;
      this.abilityReadyAt[index] = scene.now + ability.cd * this.cooldownScale;
      return true;
    }

    absorb(damage) {
      damage *= this.frame.passive.damageTaken ?? 1;
      if (!this.domeRadius) return damage;
      const absorbed = Math.min(this.dome.hp, damage);
      this.dome.hp -= absorbed;
      return damage - absorbed;
    }

    hurt(damage, aim, source) {
      const { scene } = this;
      if (this.phasing) { scene.feel.dodge(this); return; }
      if (this.dead || scene.now < this.hurtUntil) return;
      damage = this.absorb(damage);
      if (!damage) return;
      this.hp = Math.max(0, this.hp - damage);
      this.hurtUntil = scene.now + 420;
      this.attack = this.dash = null;
      this.queue.length = this.lastCombo = this.comboUntil = 0;
      if (this.dead) {
        this.body.enable = false;
        scene.cause = source;
      }
      this.injury.damage = damage;
      this.injury.dead = this.dead;
      scene.feel.contact(this.injuryHits, aim);
    }

    render(g) {
      const flash = this.scene.feel.now < this.flashUntil;
      const visible = !this.dead || flash;
      const { id, color } = this.frame, domeRadius = this.domeRadius;
      this.shadow.setVisible(!this.dead).setPosition(this.x, this.y + 8);
      this.sprite.setVisible(visible).setTexture(flash ? `${id}-white` : id);
      this.blade.setVisible(!this.dead && this.weapon === WEAPONS[0]);
      if (!visible) return;
      if (domeRadius) g.fillStyle(color, .12).fillCircle(this.x, this.y, domeRadius)
        .lineStyle(2, color, .8).strokeCircle(this.x, this.y, domeRadius);
      if (this.scene.save.rank === 10 && !this.dead) g.lineStyle(2, 0xffd87b, .85).strokeEllipse(this.x, this.y + 9, 55, 29);
      const a = this.attack;
      const bearing = a?.aim ?? this.dash?.aim ?? this.aim();
      let scaleX = 1;
      let scaleY = 1;
      let shift = 0;
      let bladeAngle = bearing + .28;
      let bladeDistance = 19;
      let bladeScale = .77;
      let tilt = this.lean;
      if (this.dash) {
        scaleX = 1.15;
        scaleY = .85;
        tilt = this.dash.v.x * 12;
      } else if (a) {
        const wind = cubic((a.age + 2) / (a.wind + 2));
        const swing = cubic((a.age - a.wind) / 64);
        const relax = cubic((a.age - a.contact - 60) / 60);
        shift = (-10 * wind + 24 * swing) * (1 - relax);
        scaleX = scaleY = 1 + (.15 * wind - .07 * swing) * (1 - relax);
        tilt += a.side * (7 * wind - 14 * swing) * (1 - relax);
        bladeAngle = bearing + a.side * mix(.28 - 1.49 * wind + 2.22 * swing, .28, relax);
        bladeDistance += (6 * wind + 14 * swing) * (1 - relax);
        bladeScale += (a.heavy ? .37 : .15) * (1 - relax);
        const fade = 1 - cubic((a.age - a.contact) / 58);
        if (!a.ranged && swing > 0 && fade > 0) {
          const from = bearing - a.side * 1.25;
          const to = bearing + a.side * (-1.22 + 2.22 * swing);
          const color = a.heavy ? 0xffc684 : 0xd7fa9a;
          g.lineStyle(17, color, .21 * fade).beginPath().arc(this.x, this.y - 12, a.reach * .69, from, to, a.side < 0).strokePath();
          g.lineStyle(7, color, .63 * fade).beginPath().arc(this.x, this.y - 12, a.reach * .74, from, to, a.side < 0).strokePath();
          g.lineStyle(2, 0xffffdf, .92 * fade).beginPath().arc(this.x, this.y - 12, a.reach * .78, from, to, a.side < 0).strokePath();
        } else if (a.heavy && a.age <= a.wind) {
          g.lineStyle(2, 0xffc684, .75).beginPath().arc(this.x, this.y + 5, 28, -.5 * Math.PI, -.5 * Math.PI + 2 * Math.PI * wind).strokePath();
        }
      }
      const vx = Math.cos(bearing), vy = Math.sin(bearing);
      const bx = this.x + vx * shift;
      const by = this.y - 12 + vy * shift;
      this.sprite.setPosition(bx, by).setScale(scaleX, scaleY).setAngle(clamp(tilt, -12, 12));
      const hx = Math.cos(bladeAngle), hy = Math.sin(bladeAngle);
      const wx = bx + hx * bladeDistance, wy = by + hy * bladeDistance;
      if (this.weapon === WEAPONS[0]) this.blade.setPosition(wx, wy).setRotation(bladeAngle).setScale(bladeScale).setAlpha(this.dash ? .37 : .97);
      else if (!this.dead && this.weapon === WEAPONS[1]) {
        g.lineStyle(4, 0xc1b78d).lineBetween(wx, wy, wx + hx * 29, wy + hy * 29);
        g.lineStyle(13, 0xffd59b).lineBetween(wx + hx * 30 - hy * 11, wy + hy * 30 + hx * 11, wx + hx * 30 + hy * 11, wy + hy * 30 - hx * 11);
      } else if (!this.dead) {
        g.lineStyle(3, 0xe4fbad).beginPath().arc(bx + vx * 15, by + vy * 15, 20, bearing - 1.22, bearing + 1.22).strokePath();
        g.lineStyle(1, 0xf9ffd4, .8).lineBetween(bx + vx * 22 - vy * 19, by + vy * 22 + vx * 19, bx + vx * 22 + vy * 19, by + vy * 22 - vx * 19);
      }
      if (this.phasing) g.lineStyle(2, color, .8).strokeEllipse(this.x, this.y + 5, this.radius * 2 + 20, 32);
      else if (!this.dead) {
        g.lineStyle(1, color, .6).strokeEllipse(this.x, this.y + 10, this.radius * 2 + 10, 21);
        g.fillStyle(0xe7ffb8, .8).fillCircle(this.x + vx * 70, this.y - 12 + vy * 70, 2);
      }
    }
  }

  const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

  class Controls {
    constructor(scene) {
      this.scene = scene;
      const { player } = scene;
      this.keys = new Set();
      this.point = new Phaser.Math.Vector2();
      this.touches = [];
      const canvas = scene.game.canvas;
      const ready = () => this.ready;
      const unlock = () => scene.feel.audio.unlock();
      const mouse = event => {
        const rect = canvas.getBoundingClientRect();
        this.pointer = scene.cameras.main.getWorldPoint((event.clientX - rect.left) * canvas.width / rect.width,
          (event.clientY - rect.top) * canvas.height / rect.height, this.point);
      };
      canvas.addEventListener('pointermove', event => { if (ready() && event.pointerType !== 'touch') mouse(event); });
      canvas.addEventListener('contextmenu', event => event.preventDefault());
      canvas.addEventListener('pointerdown', event => {
        if (!ready() || event.pointerType === 'touch' || ![0, 2].includes(event.button)) return;
        event.preventDefault();
        $('screen').focus({ preventScroll: true });
        unlock();
        mouse(event);
        player.strike(player.aim(), event.button === 2);
      });

      window.addEventListener('keydown', event => {
        if (!ready() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, button, select')) return;
        const code = event.code;
        if (!KEYS[code] && !['Space', 'KeyQ', 'KeyE'].includes(code) && !code.startsWith('Shift')) return;
        event.preventDefault();
        if (event.repeat) return;
        unlock();
        if (KEYS[code]) { this.keys.add(code); this.keyboard(); }
        else if (code === 'Space') player.dodge();
        else if (code === 'KeyQ' || code === 'KeyE') player.cast(code === 'KeyQ' ? 0 : 1);
        else player.strike(player.aim(), true);
      });
      window.addEventListener('keyup', event => { if (this.keys.delete(event.code)) this.keyboard(); });
      window.addEventListener('blur', () => this.clear());
      window.addEventListener('pointerup', event => { if (ready() && event.pointerType === 'touch') unlock(); });

      this.stick($('move-stick'), (x, y) => player.movement(x, y), () => player.movement(0, 0));
      let input;
      this.stick($('aim-stick'), (x, y, down) => {
        this.pointer = null;
        if (Math.hypot(x, y) > .14) player.lastAim = Math.atan2(y, x);
        if (down) input = player.strike(player.lastAim, false, true);
        else player.steer(input, player.lastAim);
      }, () => { input = null; });
      const dash = $('touch-dash'), heavy = $('touch-heavy');
      const actions = this.actions = document.createElement('div');
      actions.className = 'run-touch-actions';
      actions.hidden = true;
      dash.before(actions);
      this.abilityButtons = ['Q', 'E'].map(key => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hud-ability';
        button.disabled = true;
        button.innerHTML = `<kbd>${key}</kbd><b></b><span></span>`;
        return button;
      });
      $('hud-abilities').append(...this.abilityButtons);
      actions.append(dash, heavy);
      for (const [button, run] of [[dash, () => player.dodge()], [heavy, () => player.strike(player.aim(), true, true)],
        ...this.abilityButtons.map((button, i) => [button, () => player.cast(i)])]) {
        button.addEventListener('pointerdown', event => {
          if (event.button !== 0) return;
          event.preventDefault();
          if (ready()) { unlock(); run(); }
        });
        button.addEventListener('click', event => { if (ready() && event.detail === 0) { unlock(); run(); } });
      }
    }
  
    get ready() {
      const { scene } = this;
      return !scene.suspended && !scene.overlayPaused && scene.phase === 'fight' && !scene.bot;
    }

    keyboard() {
      let x = 0;
      let y = 0;
      for (const code of this.keys) { x += KEYS[code][0]; y += KEYS[code][1]; }
      this.scene.player.movement(Math.sign(x), Math.sign(y));
    }

    stick(element, change, release) {
      let pointerId = null;
      const locate = (event, down) => {
        const rect = element.getBoundingClientRect();
        const radius = rect.width * .36;
        const dx = (event.clientX - rect.left - rect.width / 2) / radius;
        const dy = (event.clientY - rect.top - rect.height / 2) / radius;
        const norm = Math.max(1, Math.hypot(dx, dy));
        const x = dx / norm;
        const y = dy / norm;
        element.style.setProperty('--x', `${x * radius}px`);
        element.style.setProperty('--y', `${y * radius}px`);
        change(x, y, down);
      };
      const clear = () => {
        if (pointerId === null) return;
        const id = pointerId;
        pointerId = null;
        if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
        element.style.removeProperty('--x');
        element.style.removeProperty('--y');
        release();
      };
      this.touches.push(clear);
      element.addEventListener('pointerdown', event => {
        if (pointerId !== null || !this.ready) return;
        event.preventDefault();
        this.scene.feel.audio.unlock();
        pointerId = event.pointerId;
        element.setPointerCapture(pointerId);
        locate(event, true);
      });
      element.addEventListener('pointermove', event => { if (event.pointerId === pointerId) locate(event, false); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
        element.addEventListener(type, event => { if (event.pointerId === pointerId) clear(); });
      });
    }

    clear() {
      this.keys.clear();
      this.touches.forEach(release => release());
      this.pointer = null;
      this.scene.player.movement(0, 0);
    }
  }

  Object.assign(ArenaLab, { Player, Controls });
})();
