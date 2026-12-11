'use strict';

(() => {
  const { $, clamp, clock, setText, seedCode, SURVIVAL_WAVES, CLEAR_KILLS, DEFENSE_MS } = ArenaLab;
  const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 0 });

  function meter(node, ratio, text, max = 100) {
    const value = String(Math.round(ratio * max * 10) / 10), limit = String(max);
    if (node.getAttribute('aria-valuenow') !== value || node.getAttribute('aria-valuemax') !== limit) {
      node.setAttribute('aria-valuenow', value);
      node.setAttribute('aria-valuemax', limit);
      node.style.setProperty('--fill', ratio);
    }
    if (text && node.getAttribute('aria-valuetext') !== text) node.setAttribute('aria-valuetext', text);
  }

  class Debug {
    constructor(scene) {
      this.scene = scene;
      this.tuning = scene.tuning;
      this.ui = Object.fromEntries(['paused', 'tuning', 'sound-toggle', 'pause', 'step', 'fps', 'objects', 'frozen'].map(id => [id, $(id)]));
      this.sliders = {};
      this.lastMetrics = -Infinity;
      this.lastRank = scene.save.rank;
      const ui = this.ui, { Profile } = ArenaLab;
      this.runUI();
      for (const slider of Profile.SLIDERS) {
        const [key, name, , min, max, step] = slider;
        const label = document.createElement('label');
        const title = document.createElement('span');
        const output = document.createElement('output');
        const range = document.createElement('input');
        label.className = 'slider';
        title.textContent = name;
        range.type = 'range';
        range.dataset.setting = key;
        range.setAttribute('aria-label', name);
        Object.assign(range, { min, max, step });
        const sync = () => {
          const text = Profile.sliderText(slider, this.tuning[key]);
          range.value = this.tuning[key];
          setText(output, text);
          range.setAttribute('aria-valuetext', text);
        };
        sync();
        range.addEventListener('input', () => scene.setSetting(key, range.valueAsNumber));
        label.append(title, output, range);
        $('sliders').append(label);
        this.sliders[key] = { sync };
      }

      $('hitboxes').checked = this.tuning.hitboxes;
      $('hitboxes').addEventListener('change', event => scene.setSetting('hitboxes', event.target.checked));
      $('tuning-close').addEventListener('click', () => this.show(false));
      ui.pause.addEventListener('click', () => this.pause(!scene.paused));
      ui.step.addEventListener('click', () => { if (scene.paused) scene.steps++; });
      document.querySelectorAll('[data-reset]').forEach(button => button.addEventListener('click', () => scene.reset()));
      ui['sound-toggle'].addEventListener('click', () => {
        scene.feel.audio.unlock();
        scene.setSetting('volume', this.tuning.volume > 0 ? 0 : this.previousVolume || .55);
        $('screen').focus({ preventScroll: true });
      });
      this.sync('volume');
    }

    sync(key) {
      this.sliders[key]?.sync();
      if (key !== 'volume') return;
      const volume = this.tuning.volume;
      if (volume > 0) this.previousVolume = volume;
      this.ui['sound-toggle'].setAttribute('aria-pressed', String(volume > 0));
    }

    show(open) {
      this.ui.tuning.hidden = !open;
      if (this.scene.router.current === 'arena') $('screen').focus({ preventScroll: true });
    }

    pause(on) {
      if (on && this.scene.bot) return;
      this.scene.paused = on;
      this.scene.steps = 0;
      this.ui.paused.hidden = !on;
      this.ui.step.disabled = !on;
      this.ui.pause.setAttribute('aria-pressed', String(on));
      setText(this.ui.pause, on ? 'Продолжить' : 'Пауза');
    }

    runUI() {
      const { scene, ui } = this;
      this.runHud = $('run-hud');
      this.hud = Object.fromEntries(['rank', 'frame', 'hp', 'dash', 'objective', 'wave', 'time', 'shards', 'cores', 'essence', 'xp', 'toast', 'pause', 'settings'].map(id => [id, $(`hud-${id}`)]));
      this.currency = {};
      const { hud } = this;
      hud.pause.hidden = hud.settings.hidden = ArenaLab.bot;
      hud.pause.onclick = () => scene.router.pause();
      hud.settings.onclick = () => {
        scene.router.pause();
        scene.router.go('settings', 'pause');
      };

      const tools = document.createElement('aside');
      tools.className = 'arena-tools';
      tools.setAttribute('aria-label', 'Отладка боя');
      tools.append(ui.paused, ui.tuning);
      for (const id of ['pause', 'step']) if (!ui.tuning.contains(ui[id])) ui.tuning.append(ui[id]);
      for (const [id, label] of [['fps', 'FPS'], ['objects', 'Объекты'], ['frozen', 'Хитстоп, мс']]) if (!ui.tuning.contains(ui[id])) {
        const line = document.createElement('div');
        line.append(`${label}: `, ui[id]);
        ui.tuning.append(line);
      }
      document.body.append(tools);

      const touch = document.createElement('div');
      touch.className = 'arena-touch';
      touch.hidden = ArenaLab.bot;
      touch.append($('move-stick'), scene.controls.actions, $('aim-stick'));
      document.body.append(touch);
    }

    renderHud(fighting) {
      const { scene, hud } = this, { player, earned, save, mission, core } = scene;
      const { RANK_XP } = ArenaLab.Profile;
      const { rank, xp, resources } = save;
      const hp = clamp(player.hp / player.maxHp);
      this.runHud.classList.toggle('is-critical', hp < .3);
      meter(hud.hp, hp, `${Math.ceil(player.hp)} / ${player.maxHp}`, player.maxHp);
      meter(hud.dash, player.charge);
      setText(hud.rank, `Ранг ${rank}`);
      setText(hud.frame, player.frame.name);
      const clear = mission.type === 'clear';
      setText(hud.objective, core ? 'Ядро' : clear ? 'Убито' : 'Волна');
      setText(hud.wave, core ? `${Math.ceil(core.hp)} / ${core.maxHp}` : clear ? `${scene.kills} / ${CLEAR_KILLS}` : `${scene.wave} / ${SURVIVAL_WAVES}`);
      hud.wave.title = `Сид ${seedCode(scene.seed)}`;
      const time = core ? Math.max(0, Math.ceil((DEFENSE_MS - scene.now - 1e-6) / 1000)) * 1000 : scene.now;
      setText(hud.time, clock(time).padStart(5, '0'));

      const total = xp + (fighting && !save.missions.cleared.includes(mission.id) ? earned.xp : 0);
      const start = RANK_XP[rank - 1], next = RANK_XP[rank];
      meter(hud.xp, next ? clamp((total - start) / (next - start)) : 1, next ? `${total} / ${next} XP с учётом награды миссии` : `${total} XP · Максимальный ранг`);
      for (const key of ['shards', 'cores', 'essence']) {
        const value = resources[key] + (fighting ? earned.resources[key] : 0);
        if (this.currency[key] === value) continue;
        this.currency[key] = value;
        setText(hud[key], value < 1000 ? value : compact.format(value));
        hud[key].parentElement.setAttribute('aria-label', `${hud[key].parentElement.title}: ${value}`);
      }

      player.frame.abilities.forEach(({ name, rank, cd }, i) => {
        const button = scene.controls.abilityButtons[i], unlocked = player.hasAbility(i);
        const [key, caption, state] = button.children;
        const left = Math.max(0, player.abilityReadyAt[i] - scene.now - 1e-6);
        const status = !unlocked ? `С ранга ${rank}` : left ? `${Math.ceil(left / 1000)} с` : 'Готово';
        const fill = `${unlocked ? 100 * clamp(left / (cd * player.cooldownScale)) : 0}%`;
        if (button.disabled === unlocked) button.disabled = !unlocked;
        if (button.style.getPropertyValue('--cd') !== fill) button.style.setProperty('--cd', fill);
        setText(caption, name);
        setText(state, status);
        const label = `${key.textContent} · ${name}: ${status}`;
        if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
      });
    }

    toast(text) {
      clearTimeout(this.toastTimer);
      setText(this.hud.toast, text);
      this.toastTimer = setTimeout(() => setText(this.hud.toast, ''), 2400);
    }

    render(time, objects) {
      const { ui, scene } = this, { rank } = scene.save;
      const fighting = scene.phase === 'fight', show = fighting || Boolean(scene.bot);
      this.runHud.classList.toggle('is-live', show);
      scene.controls.actions.hidden = !fighting || Boolean(scene.bot);
      if (show) this.renderHud(fighting);
      if (!scene.bot && rank > this.lastRank) this.toast(`Новый ранг: ${rank}`);
      this.lastRank = rank;
      if (ui.tuning.hidden) return;
      setText(ui.frozen, Math.round(scene.feel.frozenMs));
      setText(ui.objects, objects);
      if (time - this.lastMetrics > 180) {
        this.lastMetrics = time;
        setText(ui.fps, Math.round(scene.game.loop.actualFps));
      }
    }
  }

  ArenaLab.Debug = Debug;
})();
