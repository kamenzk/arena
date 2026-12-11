'use strict';

(() => {
  const { clamp, WEAPONS, FRAMES, MISSIONS, missionOpen } = ArenaLab;
  const STORAGE = 'arena.save.v5';
  const RANK_XP = [0, 100, 230, 400, 620, 900, 1250, 1680, 2200, 2820];
  const XP = { kill: 10, elite: 40, boss: 200 };
  const MODS = [
    { id: 'damage', name: 'Урон', cost: 5, value: .2 },
    { id: 'hp', name: 'HP', cost: 4, value: 25 },
    { id: 'speed', name: 'Скорость', cost: 3, value: .1 },
    { id: 'cooldown', name: 'КД', cost: 4, value: .15 },
    { id: 'vampire', name: 'Вампиризм', cost: 5, value: .05 },
    { id: 'chain', name: 'Цепь', cost: 5, value: .5 },
    { id: 'fire', name: 'Огонь', cost: 3, value: 6 },
    { id: 'reflect', name: 'Отражение', cost: 4, value: 1 }
  ];
  const DEFAULT_SLOTS = 4, MAX_SLOTS = 6;
  const PRICES = [100, 250, 500];
  const SLIDERS = [
    ['hitstop', 'Хитстоп', 60, 0, 150, 1, ' мс'],
    ['shake', 'Тряска', .004, 0, .02, .0005, ' %', 100],
    ['knockback', 'Отброс', 40, 0, 120, 1, ' px'],
    ['iframes', 'Неуязвимость в рывке', 120, 0, 180, 1, ' мс'],
    ['dashSpeed', 'Скорость рывка', 740, 320, 1200, 10, ' px/с'],
    ['attackSpeed', 'Скорость атаки', 1, .5, 2, .05, '×'],
    ['volume', 'Громкость', .55, 0, 1, .01, ' %', 100]
  ];
  const sliderText = ([,,,,,, suffix, factor = 1], value) => Number((value * factor).toFixed(2)).toLocaleString('ru-RU') + suffix;

  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const add = (a, b) => Math.min(a + b, Number.MAX_SAFE_INTEGER);
  const resources = (shards = 0, cores = 0, essence = 0) => ({ shards, cores, essence });
  const capacity = profile => 10 + profile.rank + 2 * (profile.mods.slots - DEFAULT_SLOTS);
  const cost = id => MODS.find(mod => mod.id === id).cost;
  const used = profile => profile.mods.equipped.reduce((sum, id) => sum + cost(id), 0);
  const modValue = (mod, level) => mod.value * (1 + .5 * level);
  const newRewards = () => ({ xp: 0, resources: resources() });

  function rankAt(xp) {
    let rank = 1;
    while (xp >= RANK_XP[rank]) rank++;
    return rank;
  }

  function canEquip(profile, id) {
    const { owned, equipped, slots } = profile.mods;
    return owned.includes(id) && !equipped.includes(id) && equipped.length < slots && used(profile) + cost(id) <= capacity(profile);
  }

  function toggle(profile, id) {
    const { equipped } = profile.mods;
    const index = equipped.indexOf(id);
    if (index >= 0) equipped.splice(index, 1);
    else if (canEquip(profile, id)) equipped.push(id);
    else return false;
    return true;
  }

  function upgrade(profile, id) {
    if (!profile.mods.owned.includes(id)) return false;
    const level = profile.mods.level[id], price = PRICES[level];
    if (price == null || profile.resources.shards < price) return false;
    profile.resources.shards -= price;
    profile.mods.level[id]++;
    return true;
  }

  function effects(profile) {
    return Object.fromEntries(MODS.map(mod => [mod.id, profile.mods.equipped.includes(mod.id) ? modValue(mod, profile.mods.level[mod.id]) : 0]));
  }

  function write(profile, storage) {
    try { (storage ?? localStorage).setItem(STORAGE, JSON.stringify(profile)); } catch { /* file:// may deny storage */ }
  }

  function progress(saved, legacyEssence) {
    const xp = count(saved?.xp);
    const owned = Array.isArray(saved?.mods?.owned) ? [...new Set(saved.mods.owned.filter(id => MODS.some(mod => mod.id === id)))] :
      MODS.slice(0, 4).map(mod => mod.id);
    const level = Object.fromEntries(owned.map(id => [id, Math.min(PRICES.length, count(saved?.mods?.level?.[id]))]));
    const savedFrames = saved?.frames?.owned;
    const frameIds = Object.keys(FRAMES).filter(id => id === 'striker' || (Array.isArray(savedFrames) && savedFrames.includes(id)));
    const frames = { owned: frameIds, selected: frameIds.includes(saved?.frames?.selected) ? saved.frames.selected : 'striker' };
    const slots = clamp(count(saved?.mods?.slots), DEFAULT_SLOTS, MAX_SLOTS);
    const cleared = [], best = {};
    if (Array.isArray(saved?.missions?.cleared)) {
      for (const { id } of MISSIONS) {
        if (!saved.missions.cleared.includes(id)) break;
        cleared.push(id);
        const time = count(saved.missions.best?.[id]);
        if (time) best[id] = time;
      }
    } else if (count(saved?.missions?.completed)) cleared.push(MISSIONS[0].id);
    const profile = {
      frames, xp, rank: rankAt(xp), mods: { owned, level, equipped: [], slots },
      resources: resources(count(saved?.resources?.shards), count(saved?.resources?.cores), count(saved ? saved.resources?.essence : legacyEssence)),
      missions: { cleared, best }, lastMission: MISSIONS[0].id
    };
    const last = MISSIONS.find(mission => mission.id === saved?.lastMission);
    if (missionOpen(profile, last)) profile.lastMission = last.id;
    if (Array.isArray(saved?.mods?.equipped)) {
      for (const id of saved.mods.equipped) if (canEquip(profile, id)) profile.mods.equipped.push(id);
    }
    return profile;
  }

  function reset(profile, storage) {
    Object.assign(profile, progress(null));
    write(profile, storage);
  }

  function load(storage) {
    const read = key => {
      try {
        const value = JSON.parse((storage ?? localStorage).getItem(key));
        return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
      } catch { return null; }
    };
    const current = read(STORAGE), saved = current ?? read('arena.save.v4') ?? read('arena.save.v3');
    const v1 = read('arena.tuning.v1'), tuningV2 = read('arena.tuning.v2'), v2 = read('arena.save.v2');
    const old = { ...v1, ...(tuningV2?.settings ?? tuningV2?.tuning ?? tuningV2), ...v2?.tuning, ...saved?.settings };
    const settings = {
      hitboxes: old.hitboxes === true, weaponId: WEAPONS.some(w => w.id === old.weaponId) ? old.weaponId : WEAPONS[0].id,
      menuSound: old.menuSound !== false, fullscreen: old.fullscreen === true,
      seed: typeof old.seed === 'string' && /^[0-9a-z]{4}$/i.test(old.seed) ? old.seed.toUpperCase() : ''
    };
    for (const [key, , initial, min, max] of SLIDERS) settings[key] = Number.isFinite(old[key]) ? clamp(old[key], min, max) : initial;
    const profile = { ...progress(saved, v2?.essence), settings };
    if (!current) write(profile, storage);
    return profile;
  }

  function recordKill(rewards, kind, elite, random) {
    const boss = kind === 'boss';
    rewards.xp += boss ? XP.boss : elite ? XP.elite : XP.kill;
    rewards.resources.shards += 1 + Math.floor(random() * 3);
  }

  function settle(profile, earned, win, random, mission, time) {
    const beforeXp = profile.xp;
    const { cleared, best } = profile.missions;
    const repeat = cleared.includes(mission.id);
    const first = win && !repeat ? mission.firstClear : null;
    const { shards, cores, essence, xp: bonusXp } = mission.rewards;
    const xp = repeat ? 0 : win ? earned.xp + bonusXp : Math.floor(earned.xp / 2);
    const loot = win ? resources(earned.resources.shards + shards, first ? cores + first.cores : 0, essence + (first?.essence ?? 0)) :
      resources(Math.floor(earned.resources.shards / 2));
    profile.xp = add(beforeXp, xp);
    profile.rank = rankAt(profile.xp);
    for (const key of Object.keys(loot)) profile.resources[key] = add(profile.resources[key], loot[key]);
    if (win) {
      const ms = Math.round(time);
      best[mission.id] = Math.min(best[mission.id] ?? ms, ms);
    }
    let drop = null;
    if (first) {
      cleared.push(mission.id);
      const missing = MODS.filter(mod => !profile.mods.owned.includes(mod.id));
      if (missing.length) {
        drop = missing[Math.floor(random() * missing.length)];
        profile.mods.owned.push(drop.id);
        profile.mods.level[drop.id] = 0;
      }
    }
    return { beforeXp, xp: profile.xp - beforeXp, resources: loot, drop, firstClear: Boolean(first) };
  }

  ArenaLab.Profile = { RANK_XP, MODS, PRICES, MAX_SLOTS, SLIDERS, sliderText, rankAt, modValue, capacity, used, canEquip,
    toggle, upgrade, effects, load, write, reset, newRewards, recordKill, settle };
})();
