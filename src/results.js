'use strict';

ArenaLab.screens.results = ui => {
  const { clock, clamp, xpMarkup, drawXp, resourceText, MISSION_NAMES, SURVIVAL_WAVES } = ArenaLab;
  const { reward, won, wave, now, kills, cause, save, mission } = ui.arena;
  const outcome = { survival: 'Босс повержен', clear: 'Зачистка завершена', defense: 'Ядро защищено' };
  const panel = ui.panel(won ? 'Миссия пройдена' : 'Миссия провалена', `
    <p class="arena-kicker">${MISSION_NAMES[mission.type]}${reward.firstClear ? ' · Первое прохождение' : ''}</p>${xpMarkup}
    <p>+${reward.xp} XP · ${resourceText(reward.resources, '+')}${won ? '' : ' · сохранено 50%'}</p>
    <p>Мод: ${reward.drop?.name ?? '—'}</p><p data-stats></p>
    <button type="button" data-first>В меню</button>`);
  const waves = `${wave}${mission.type === 'survival' ? `/${SURVIVAL_WAVES}` : ''}`;
  panel.querySelector('[data-stats]').textContent = `Волна ${waves} · ${clock(Math.round(now))} · Убийства ${kills} · ${won ? outcome[mission.type] : cause || 'Поражение'}`;
  ui.back = panel.querySelector('button').onclick = () => ui.arena.toMenu();
  const bar = panel.querySelector('.run-xp'), animate = reward.xp > 0 && !ui.motion.matches;
  drawXp(bar, animate ? reward.beforeXp : save.xp);
  if (!animate) return;
  const start = performance.now();
  let frame = requestAnimationFrame(function tick(time) {
    const progress = ui.motion.matches ? 1 : clamp((time - start) / 1100);
    drawXp(bar, reward.beforeXp + Math.floor(reward.xp * progress));
    if (progress < 1) frame = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(frame);
};
