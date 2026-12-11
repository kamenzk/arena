'use strict';

(() => {
  const { cubic, back, mix, format, STEP, mulberry32, FRAMES } = ArenaLab;
  const PARTICLE_LIMIT = 40;

  class Synth {
    constructor(scene) { this.scene = scene; }

    unlock() {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!this.ctx) {
        this.ctx = new Context();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.scene.tuning.volume;
        this.master.connect(this.ctx.destination);
        const rand = mulberry32(this.scene.seed ^ 0x9e3779b9);
        this.noise = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * .24), this.ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = rand() * 2 - 1;
      }
      if (this.ctx.state !== 'running') return this.ctx.resume().catch(() => {});
    }

    volume(value) {
      if (this.master) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, .02);
    }

    envelope(source, level, duration, filter) {
      const t = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + .004);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      if (filter) { source.connect(filter); filter.connect(gain); }
      else source.connect(gain);
      gain.connect(this.master);
      source.start(t);
      source.stop(t + duration + .005);
    }

    tone(type, from, to, level, duration, pitch) {
      const source = this.ctx.createOscillator();
      const t = this.ctx.currentTime;
      source.type = type;
      source.frequency.setValueAtTime(from * pitch, t);
      source.frequency.exponentialRampToValueAtTime(to * pitch, t + duration);
      this.envelope(source, level, duration);
    }

    noiseBurst(hz, level, duration, pitch) {
      const source = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      source.buffer = this.noise;
      source.playbackRate.value = pitch;
      filter.type = 'bandpass';
      filter.frequency.value = hz * pitch;
      filter.Q.value = .7;
      this.envelope(source, level, duration, filter);
    }
  
    get playing() { return this.ctx?.state === 'running' && this.scene.tuning.volume > 0; }
    pitch() { return .9 + this.scene.fxRandom() * .2; }

    ui(click) {
      if (!this.scene.tuning.menuSound) return;
      const play = () => {
        if (this.playing && this.scene.tuning.menuSound) this.tone('triangle', click ? 540 : 340, click ? 810 : 485,
          click ? .035 : .018, click ? .085 : .045, 1);
      };
      const resume = click && this.unlock();
      if (resume) resume.then(play);
      else play();
    }

    swing(heavy) {
      if (this.playing) this.tone('triangle', heavy ? 420 : 760, 180, .055, heavy ? .15 : .075, this.pitch());
    }

    hit(heavy, blocked) {
      if (!this.playing) return;
      const pitch = this.pitch();
      this.noiseBurst(blocked ? 4600 : heavy ? 1900 : 2900, heavy ? .53 : .36, .12, pitch);
      this.tone('triangle', blocked ? 1170 : 610, 180, blocked ? .15 : .09, .075, pitch);
      if (!blocked) this.tone('sine', heavy ? 104 : 135, 41, heavy ? .45 : .30, heavy ? .2 : .155, pitch);
    }

    dash() {
      if (this.playing) this.noiseBurst(940, .17, .13, this.pitch());
    }
  }

  class Feel {
    constructor(scene) {
      this.scene = scene;
      this.camera = scene.cameras.main;
      this.audio = new Synth(scene);
      this.deaths = Array.from({ length: PARTICLE_LIMIT }, () => ({}));
      this.pendingNumbers = Array.from({ length: PARTICLE_LIMIT }, () => ({}));
      this.spray = {};
      this.frame = {};
      this.dodgeLabel = { angle: 0, text: 'УКЛОНЕНИЕ', color: '#dcffa7' };
      this.ghosts = Array.from({ length: 3 }, () => scene.add.image(0, 0, FRAMES.striker.id).setDepth(3).setVisible(false));
      this.bursts = Array.from({ length: 2 }, () => scene.add.image(0, 0, 'impact').setDepth(18).setVisible(false));
      this.numbers = Array.from({ length: 3 }, () => scene.add.text(0, 0, '', {
        fontFamily: 'Consolas, monospace', fontSize: '26px', fontStyle: 'bold', color: '#fff8da', resolution: 4,
        stroke: '#182019', strokeThickness: 4
      }).setOrigin(.5).setDepth(22).setVisible(false));
      for (const label of this.numbers) label.pulse = {};
      this.emitter = scene.add.particles(0, 0, 'dot', {
        emitting: false, speed: { min: 70, max: 240 }, lifespan: 280, quantity: 6, maxParticles: PARTICLE_LIMIT,
        scale: { start: 1, end: .05, ease: 'Cubic.easeOut' }, alpha: { start: 1, end: 0, ease: 'Cubic.easeOut' },
        blendMode: 'ADD'
      }).setDepth(16);
      this.emitter.reserve(PARTICLE_LIMIT);
      this.emitter.onParticleEmit(particle => {
        const { x, y, aim, spread, speed, life } = this.spray;
        const roll = this.scene.fxRandom;
        const angle = aim + (roll() - .5) * spread;
        const power = speed * mix(.38, 1, roll());
        // killAll recycles live particles without clearing their old position.
        particle.setPosition(x, y);
        particle.velocityX = Math.cos(angle) * power;
        particle.velocityY = Math.sin(angle) * power;
        particle.life = particle.lifeCurrent = life * mix(.66, 1, roll());
      });
      this.zoomBack = () => this.camera.zoomTo(this.scene.pixelScale, 130, 'Cubic.easeOut', true);
      this.reset();
    }

    scale(rate) {
      const { time, tweens, physics } = this.scene;
      time.timeScale = tweens.timeScale = rate;
      // Arcade scales the interval between fixed steps, not their delta.
      physics.world.timeScale = rate > 0 ? 1 / rate : 1;
    }

    get rate() { return this.freeze > 0 ? .05 : this.slow > 0 ? .3 : 1; }

    reset() {
      this.freeze = this.slow = this.frozenMs = this.now = 0;
      this.deathCount = this.pendingCount = this.pendingStart = 0;
      this.emitter.killAll();
      [...this.ghosts, ...this.bursts, ...this.numbers].forEach(sprite => sprite.setVisible(false));
      this.indices = { burst: 0, number: 0 };
      this.camera.off('camerazoomcomplete', this.zoomBack).resetFX().setZoom(this.scene.pixelScale);
      this.scale(1);
    }

    advance(rawMs, paused, step, engineDelta) {
      const ui = paused ? (step ? STEP : 0) : rawMs;
      this.now += ui;
      this.emitter.timeScale = engineDelta > 0 ? Math.min(50, ui) / engineDelta : 0;
      const stopped = Math.min(ui, this.freeze);
      this.freeze -= stopped;
      this.frozenMs += stopped;
      if (!this.freeze && this.deathCount) this.releaseDeaths();
      const slowed = Math.min(ui - stopped, this.slow);
      this.slow -= slowed;
      this.scale(paused && !step ? 0 : this.rate);
      this.frame.ui = Math.min(ui, 50);
      this.frame.world = Math.min(33, ui - stopped - slowed * .7);
      return this.frame;
    }

    stop(ms, slow = 0) {
      if (ms > 0 && !this.freeze) this.frozenMs = 0;
      this.freeze = Math.max(this.freeze, ms);
      this.slow = Math.max(this.slow, slow);
      this.scale(this.rate);
    }

    zoom(amount) {
      this.camera.off('camerazoomcomplete', this.zoomBack).once('camerazoomcomplete', this.zoomBack);
      this.camera.zoomTo(this.scene.pixelScale * amount, 60, 'Sine.easeOut', true);
    }

    burstParticles(x, y, count, aim, spread, speed, life) {
      if (this.emitter.getAliveParticleCount() + count > PARTICLE_LIMIT) this.emitter.killAll();
      const s = this.spray;
      s.x = x; s.y = y; s.aim = aim; s.spread = spread; s.speed = speed; s.life = life;
      this.emitter.explode(count, x, y);
    }

    star(x, y, angle, size) {
      const star = this.bursts[this.indices.burst++ % this.bursts.length];
      star.birth = this.now;
      star.size = size;
      star.setPosition(x, y).setRotation(angle).setScale(.6 * size).setAlpha(1).setVisible(true);
    }

    ghost(player, index) {
      const ghost = this.ghosts[index];
      ghost.birth = this.now;
      ghost.setTexture(player.frame.id).setPosition(player.x, player.y - 12).setRotation(player.sprite.rotation)
        .setScale(1.15, .85).setAlpha(.4).setVisible(true);
    }

    dash(player, angle) {
      this.ghost(player, 0);
      this.burstParticles(player.x, player.y + 10, 6, angle + Math.PI, 1.25, 150, 245);
      this.zoom(1.019);
      this.audio.dash();
    }

    contact(hits, angle, strong = false) {
      let solid = false, death = false;
      for (const hit of hits) { solid ||= !hit.blocked || hit.dead; death ||= hit.dead; }
      const tuning = this.scene.tuning;
      if (solid) {
        this.stop(tuning.hitstop * (death ? 100 / 60 : 1), death && tuning.hitstop > 0 ? 200 : 0);
        if (tuning.shake > 0) this.camera.shake(120, tuning.shake, true);
        this.zoom(1.03);
      }
      this.audio.hit(strong || death, !solid);
      const vx = Math.cos(angle), vy = Math.sin(angle);
      for (const hit of hits) {
        const { x, y } = hit.actor;
        if (!hit.blocked) hit.actor.flashUntil = this.now + (hit.dead ? 85 : 40);
        this.star(x - vx * 9, y - 11 - vy * 9, angle, strong ? 1.38 : 1);
        this.burstParticles(x - vx * 9, y - 11 - vy * 9, hit.blocked ? 3 : 6, angle, 2.6, strong ? 290 : 225, 310);
        if (this.pendingCount === PARTICLE_LIMIT) {
          this.pendingStart = (this.pendingStart + 1) % PARTICLE_LIMIT;
          this.pendingCount--;
        }
        const number = this.pendingNumbers[(this.pendingStart + this.pendingCount++) % PARTICLE_LIMIT];
        number.at = this.scene.now + 10;
        number.x = x; number.y = y - 29; number.angle = angle;
        number.text = (hit.blocked ? 'БЛОК ' : strong ? '✦ ' : '') + format(hit.damage);
        number.color = hit.blocked ? '#bfc9b9' : '#fff0c5';
        if (hit.dead && this.deathCount < PARTICLE_LIMIT) {
          const burst = this.deaths[this.deathCount++];
          burst.x = x; burst.y = y - 14;
        }
      }
    }

    releaseDeaths() {
      if (this.emitter.getAliveParticleCount() + this.deathCount * 20 > PARTICLE_LIMIT) this.emitter.killAll();
      for (let i = 0; i < this.deathCount; i++) {
        const { x, y } = this.deaths[i];
        this.star(x, y, Math.PI / 4, 2.05);
        this.burstParticles(x, y, 20, 0, 2 * Math.PI, 355, 515);
      }
      this.deathCount = 0;
    }

    dodge(player) {
      this.dodgeLabel.x = player.x;
      this.dodgeLabel.y = player.y - 30;
      this.label(this.dodgeLabel);
    }

    label(data) {
      const label = this.numbers[this.indices.number++ % this.numbers.length];
      const pulse = label.pulse;
      pulse.x = data.x; pulse.y = data.y;
      pulse.birth = this.now;
      pulse.dx = Math.cos(data.angle) * 20 + mix(-13, 13, this.scene.fxRandom());
      label.setText(data.text).setColor(data.color).setPosition(data.x, data.y).setScale(.55).setAlpha(1).setVisible(true);
    }

    render() {
      while (this.pendingCount && this.pendingNumbers[this.pendingStart].at <= this.scene.now) {
        this.label(this.pendingNumbers[this.pendingStart]);
        this.pendingStart = (this.pendingStart + 1) % PARTICLE_LIMIT;
        this.pendingCount--;
      }
      for (const ghost of this.ghosts) {
        if (!ghost.visible) continue;
        const progress = (this.now - ghost.birth) / 215;
        ghost.setAlpha(.4 * (1 - cubic(progress))).setVisible(progress < 1);
      }
      for (const star of this.bursts) {
        if (!star.visible) continue;
        const progress = (this.now - star.birth) / 136;
        star.setScale(star.size * mix(.6, 1.55, cubic(progress))).setAlpha(1 - cubic(progress)).setVisible(progress < 1);
      }
      for (const label of this.numbers) {
        if (!label.visible) continue;
        const { birth, x, y, dx } = label.pulse;
        const ms = this.now - birth;
        label.setPosition(x + dx * cubic(ms / 455), y - 43 * cubic(ms / 455)).setScale(mix(.55, 1, back(ms / 125)))
          .setAlpha(1 - cubic((ms - 270) / 245)).setVisible(ms < 515);
      }
    }
  }

  Object.assign(ArenaLab, { Feel, PARTICLE_LIMIT });
})();
