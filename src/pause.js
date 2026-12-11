'use strict';

ArenaLab.screens.pause = ui => {
  ui.panel('Пауза', `<p class="arena-row">
    <button type="button" data-nav="resume">Продолжить</button>
    <button type="button" data-nav="settings">Настройки</button>
    <button type="button" data-nav="menu">В меню</button>
  </p><p><small>WASD / стрелки — ходьба · ЛКМ / ПКМ — атака · Пробел — рывок · Q / E — способности · ~ — отладка</small></p>`);
  const [resume, settings, menu] = ui.nav();
  ui.back = resume.onclick = () => ui.go('arena');
  settings.onclick = () => ui.go('settings', 'pause');
  menu.onclick = () => ui.arena.toMenu();
};
