'use strict';

(() => {
  const SURVIVAL_WAVES = 10, CLEAR_KILLS = 30, DEFENSE_MS = 180000, CORE_HP = 200;
  const firstClear = { essence: 100, cores: 1 };
  const MISSIONS = [
    { id: 1, type: 'survival', tier: 1, hpScale: 1, dmgScale: 1,
      rewards: { xp: 150, essence: 25, shards: 0, cores: 0 }, firstClear },
    { id: 2, type: 'clear', tier: 2, hpScale: 1.35, dmgScale: 1.2,
      rewards: { xp: 150, essence: 30, shards: 0, cores: 0 }, firstClear },
    { id: 3, type: 'defense', tier: 3, hpScale: 1.8, dmgScale: 1.4,
      rewards: { xp: 150, essence: 35, shards: 0, cores: 0 }, firstClear }
  ];
  const MISSION_NAMES = { survival: 'Выживание', clear: 'Зачистка', defense: 'Оборона' };
  const missionOpen = ({ missions }, mission) => Boolean(mission && (mission.id === 1 || missions.cleared.includes(mission.id - 1)));

  Object.assign(ArenaLab, { MISSIONS, MISSION_NAMES, missionOpen, SURVIVAL_WAVES, CLEAR_KILLS, DEFENSE_MS, CORE_HP });
})();
