'use strict';

ArenaLab.screens.map = (ui, from) => {
  const { MISSIONS, MISSION_NAMES, missionOpen, SURVIVAL_WAVES, CLEAR_KILLS, DEFENSE_MS, CORE_HP } = ArenaLab;
  const { save } = ui.arena;
  const goals = { survival: `Выдержи ${SURVIVAL_WAVES} волн`, clear: `Уничтожь ${CLEAR_KILLS} врагов`,
    defense: `Защити ядро (${CORE_HP} HP) ${DEFENSE_MS / 1000} с` };
  const panel = ui.panel('Карта миссий', `
    <ol class="mission-list">${MISSIONS.map(mission => {
      const { id, type, tier, rewards, firstClear } = mission;
      const open = missionOpen(save, mission), cleared = save.missions.cleared.includes(id);
      return `<li>
        <p class="arena-kicker">Узел ${id} / Тир ${tier}</p>
        <h3>${MISSION_NAMES[type]}</h3><p>${goals[type]}</p>
        <p>Эссенция ${rewards.essence} · Обломки за убийства</p>
        ${cleared ? '<p>Пройдено</p>' : `<p><strong class="mission-badge">Первое прохождение</strong><br>
          +${firstClear.essence} эссенции · +${firstClear.cores} ядро · +${rewards.xp} XP и XP за убийства</p>`}
        ${open ? '' : `<p>Сначала пройди узел ${id - 1}</p>`}
        <button type="button" data-nav="mission-${id}" aria-label="Вылет: ${MISSION_NAMES[type]}"${open ? '' : ' disabled'}>Вылет</button>
      </li>`;
    }).join('')}</ol>
    <button type="button" data-nav="back">${from === 'arsenal' ? 'В арсенал' : 'В меню'}</button>`);
  panel.classList.add('mission-panel');
  for (const mission of MISSIONS) {
    const button = panel.querySelector(`[data-nav="mission-${mission.id}"]`);
    button.onclick = () => ui.play(button, mission);
  }
  ui.back = panel.querySelector('[data-nav="back"]').onclick = () => ui.go(from === 'arsenal' ? 'arsenal' : 'menu', 'map');
};
