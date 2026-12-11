'use strict';

ArenaLab.screens.menu = ui => {
  const { arena, root } = ui;
  root.innerHTML = `
    <section class="arena-home" aria-labelledby="arena-heading">
      <div>
        <p class="arena-kicker">Протокол выживания / 01</p>
        <h1 id="arena-heading">АРЕНА</h1>
        <p class="arena-tagline">Три миссии. Один шанс выстоять.</p>
        <nav aria-label="Главное меню"><ul class="arena-nav">
          <li><button type="button" data-nav="play"><small aria-hidden="true">01 /</small>Играть</button></li>
          <li><button type="button" data-nav="map"><small aria-hidden="true">02 /</small>Карта</button></li>
          <li><button type="button" data-nav="arsenal"><small aria-hidden="true">03 /</small>Арсенал</button></li>
          <li><button type="button" data-nav="settings"><small aria-hidden="true">04 /</small>Настройки</button></li>
        </ul></nav>
      </div>
      <footer class="arena-footer">
        <span>v0.4 · Сид <strong>${ArenaLab.seedCode(arena.seed)}</strong></span>
        <div class="arena-row">
          <button type="button" data-menu-sound>Звук меню</button>
          <button type="button" data-fullscreen title="F"></button>
        </div>
        <span role="status" data-status></span>
      </footer>
    </section>`;
  for (const button of ui.nav()) button.onclick = () => {
    const name = button.dataset.nav;
    if (name === 'play') ui.play(button);
    else ui.press(button, () => ui.go(name, 'menu'));
  };
  const sound = root.querySelector('[data-menu-sound]');
  const sync = () => {
    const on = arena.tuning.menuSound;
    sound.setAttribute('aria-pressed', String(on));
    sound.textContent = `Звук меню: ${on ? 'вкл' : 'выкл'}`;
  };
  sound.onclick = () => { arena.setSetting('menuSound', !arena.tuning.menuSound); sync(); };
  sync();
  root.querySelector('[data-fullscreen]').onclick = () => ui.toggleFullscreen();
};
