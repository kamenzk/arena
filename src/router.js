'use strict';

(() => {
  const { clamp, screens, setText } = ArenaLab;
  const xpMarkup = '<span class="run-xp"><b></b><progress value="0" max="1" aria-label="XP до следующего ранга"></progress><small></small></span>';
  const resourceText = ({ shards, cores, essence }, sign = '') => `Обломки ${sign}${shards} · Ядра ${sign}${cores} · Эссенция ${sign}${essence}`;

  function drawXp(view, xp, pending = 0) {
    const { RANK_XP, rankAt } = ArenaLab.Profile;
    const rank = rankAt(xp), start = RANK_XP[rank - 1], next = RANK_XP[rank];
    const [name, bar, total] = view.children;
    view.toggleAttribute('data-mastery', !next);
    setText(name, `Ранг ${rank}${next ? '' : ' · Мастерство'}`);
    bar.max = next ? next - start : 1;
    bar.value = next ? clamp(xp + pending - start, 0, bar.max) : 1;
    setText(total, `XP ${xp}${next ? `/${next}` : ''}${pending ? ` +${pending}` : ''}`);
  }

  class Router {
    constructor(screen) {
      this.screen = screen;
      this.root = document.body.appendChild(document.createElement('div'));
      this.root.id = 'menu';
      this.motion = matchMedia('(prefers-reduced-motion: reduce)');
      this.parallax = { x: 0, y: 0 };
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      this.canFullscreen = !ios && document.fullscreenEnabled && Boolean(document.documentElement.requestFullscreen);
      document.addEventListener('fullscreenchange', () => this.syncFullscreen(true));
      document.addEventListener('keydown', event => this.key(event));
      window.addEventListener('pointermove', event => {
        if (this.arena?.phase !== 'idle' || this.motion.matches || event.pointerType === 'touch') return;
        const x = 2 * event.clientX / screen.clientWidth - 1, y = 2 * event.clientY / screen.clientHeight - 1;
        const size = Math.max(1, Math.hypot(x, y));
        this.parallax.x = 6 * x / size;
        this.parallax.y = 6 * y / size;
      });
      window.addEventListener('pointerout', event => {
        if (!event.relatedTarget) this.parallax.x = this.parallax.y = 0;
      });
      this.motion.addEventListener('change', () => { this.parallax.x = this.parallax.y = 0; });

      const cue = click => this.arena?.feel.audio.ui(click);
      this.root.addEventListener('pointerover', event => {
        const button = event.target.closest('button:not(:disabled)');
        if (button && !button.contains(event.relatedTarget) && event.pointerType !== 'touch') cue(false);
      });
      this.root.addEventListener('focusin', event => {
        if (event.target.matches('button:focus-visible')) cue(false);
      });
      this.root.addEventListener('click', event => {
        if (event.target.closest('button:not(:disabled)')) cue(true);
      }, true);
    }

    go(name, from = '') {
      clearTimeout(this.timer);
      this.timer = 0;
      this.cleanup?.();
      this.cleanup = this.back = null;
      this.current = document.documentElement.dataset.arenaScreen = name;
      this.root.classList.remove('leaving');
      this.root.replaceChildren();
      const playing = name === 'arena';
      this.screen.inert = !playing;
      this.root.hidden = playing;
      if (playing) this.screen.focus({ preventScroll: true });
      else {
        this.root.scrollTop = 0;
        this.cleanup = screens[name](this, from);
        this.syncFullscreen();
        const choices = this.nav();
        const focus = choices.find(button => button.dataset.nav === from) ?? choices[0] ?? this.root.querySelector('[data-first]');
        focus?.focus({ preventScroll: true });
      }
    }

    panel(title, markup) {
      this.root.innerHTML = `<section class="arena-panel" aria-labelledby="arena-heading"><h2 id="arena-heading">${title}</h2>${markup}</section>`;
      return this.root.firstElementChild;
    }

    nav() { return [...this.root.querySelectorAll('button[data-nav]:not(:disabled)')]; }

    key(event) {
      if (!this.arena || this.arena.suspended || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (this.root.querySelector('dialog[open]')) return;
      const editing = event.target.closest?.('input, select, textarea, [contenteditable]');
      const typing = editing?.matches('input:not([type=range],[type=checkbox]), textarea, [contenteditable]');
      const debug = this.arena.debug;
      if (event.key === 'Escape' && !event.repeat) {
        if (this.current === 'arena' && !debug.ui.tuning.hidden) debug.show(false);
        else if (this.current === 'arena' && this.arena.phase === 'fight' && !this.arena.bot) this.pause();
        else if (this.back) this.back();
        else return;
        event.preventDefault();
      } else if (!typing && event.code === 'KeyF' && this.canFullscreen && !event.repeat) {
        event.preventDefault();
        this.toggleFullscreen();
      } else if (!typing && this.current === 'arena' && (event.code === 'Backquote' || event.key === '~') && !event.repeat) {
        event.preventDefault();
        debug.show(debug.ui.tuning.hidden);
      } else if (!editing && !this.timer && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        const buttons = this.nav();
        if (!buttons.length) return;
        event.preventDefault();
        const index = buttons.indexOf(document.activeElement);
        const next = event.key === 'ArrowDown' ? index + 1 : (index < 0 ? 0 : index) - 1;
        buttons[(next + buttons.length) % buttons.length].focus();
      } else if (event.key === 'Enter') {
        const button = event.target.closest?.('button[data-nav]:not(:disabled)') ??
          (!this.root.contains(document.activeElement) && this.nav()[0]);
        if (!button) return;
        event.preventDefault();
        if (!event.repeat && !this.timer) button.click();
      }
    }

    pause() {
      if (this.current !== 'arena' || this.arena.phase !== 'fight' || this.arena.bot) return;
      this.arena.controls.clear();
      this.arena.debug.show(false);
      this.go('pause');
    }

    press(button, action, entering = false) {
      if (this.timer) return;
      if (this.motion.matches) { action(); return; }
      button.classList.add('pressed');
      if (entering) this.root.classList.add('leaving');
      this.timer = setTimeout(action, entering ? 220 : 120);
    }

    play(button, mission = ArenaLab.MISSIONS[this.arena.save.lastMission - 1]) {
      if (this.timer || !ArenaLab.missionOpen(this.arena.save, mission)) return;
      this.arena.feel.audio.unlock();
      if (this.arena.tuning.fullscreen && !document.fullscreenElement) this.toggleFullscreen();
      this.press(button, () => { if (this.arena.startRun(undefined, mission)) this.go('arena'); }, true);
    }

    async toggleFullscreen() {
      if (!this.canFullscreen) return;
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        const status = this.root.querySelector('[data-status]');
        if (status) status.textContent = 'Браузер не разрешил переключить полный экран.';
      }
    }

    syncFullscreen(save = false) {
      const on = document.fullscreenElement === document.documentElement;
      if (save && this.arena && this.arena.tuning.fullscreen !== on) this.arena.setSetting('fullscreen', on);
      for (const button of this.root.querySelectorAll('[data-fullscreen]')) {
        button.hidden = !this.canFullscreen;
        button.setAttribute('aria-pressed', String(on));
        button.textContent = on ? 'Выйти из полного экрана' : 'На весь экран';
      }
    }
  }

  Object.assign(ArenaLab, { Router, xpMarkup, drawXp, resourceText });
})();
