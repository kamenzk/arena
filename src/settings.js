'use strict';

ArenaLab.screens.settings = (ui, from) => {
  const { Profile, seedCode, seedValue } = ArenaLab;
  const { arena } = ui, { tuning } = arena;
  const panel = ui.panel('Настройки', `
    <div class="arena-settings" data-ranges></div>
    <p class="arena-row"><label><input type="checkbox" data-menu-sound> Звук меню</label>
      <button type="button" data-fullscreen title="F"></button></p>
    <form class="arena-settings" data-seed>
      <div class="arena-row"><label>Сид <input name="seed" maxlength="4" pattern="[0-9A-Za-z]{4}" autocapitalize="characters"
        autocomplete="off" spellcheck="false" aria-describedby="seed-hint"></label><button type="submit">Применить</button></div>
      <small id="seed-hint">4 символа 0–9 / A–Z; пустое поле — случайный сид.${ArenaLab.seedOverride ? ' Сид из URL имеет приоритет.' : from === 'pause' ? ' Изменение вступит в силу в следующей миссии.' : ''}</small>
    </form>
    <p role="status" data-status></p>
    <p class="arena-row"><button type="button" data-back>Назад</button><button type="button" data-reset-progress>Сбросить прогресс</button></p>
    <dialog aria-labelledby="arena-reset-title"><form method="dialog">
      <h3 id="arena-reset-title">Сбросить прогресс?</h3>
      <p>XP, ранг, моды, ресурсы и статистика миссий будут сброшены. Настройки сохранятся.${from === 'pause' ? ' Текущая миссия завершится без награды.' : ''}</p>
      <p class="arena-row"><button value="cancel" autofocus>Отмена</button><button value="reset">Сбросить</button></p>
    </form></dialog>`);
  const one = selector => panel.querySelector(selector);
  const ranges = one('[data-ranges]');
  for (const key of ['volume', 'shake', 'hitstop']) {
    const slider = Profile.SLIDERS.find(item => item[0] === key);
    const [, name, , min, max, step] = slider;
    const label = ranges.appendChild(document.createElement('label'));
    label.className = 'arena-range';
    label.innerHTML = '<span></span><output></output><input type="range">';
    const [title, output, input] = label.children;
    title.textContent = name;
    if (key === 'volume') input.dataset.first = '';
    Object.assign(input, { min, max, step, value: tuning[key] });
    input.setAttribute('aria-label', title.textContent);
    const sync = () => {
      output.textContent = Profile.sliderText(slider, tuning[key]);
      input.setAttribute('aria-valuetext', output.textContent);
    };
    input.oninput = () => { arena.setSetting(key, input.valueAsNumber); sync(); };
    sync();
  }
  const sound = one('[data-menu-sound]');
  sound.checked = tuning.menuSound;
  sound.onchange = () => arena.setSetting('menuSound', sound.checked);
  one('[data-fullscreen]').onclick = () => ui.toggleFullscreen();
  ui.back = one('[data-back]').onclick = () => ui.go(from, 'settings');

  const status = one('[data-status]'), form = one('[data-seed]'), seed = form.elements.seed;
  seed.value = tuning.seed;
  seed.placeholder = seedCode(arena.seed);
  form.onsubmit = event => {
    event.preventDefault();
    const value = seed.value.toUpperCase();
    arena.setSetting('seed', value);
    seed.value = value;
    if (!ArenaLab.seedOverride && arena.phase === 'idle') arena.seed = seedValue(value || null);
    seed.placeholder = seedCode(arena.seed);
    status.textContent = 'Сид сохранён.';
  };

  const dialog = one('dialog');
  one('[data-reset-progress]').onclick = () => { dialog.returnValue = ''; dialog.showModal(); };
  dialog.onclose = () => {
    if (dialog.returnValue !== 'reset' || !dialog.isConnected) return;
    Profile.reset(arena.save);
    if (arena.phase === 'fight') arena.toMenu(true);
    else status.textContent = 'Прогресс сброшен. Настройки сохранены.';
  };
};
