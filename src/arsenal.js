'use strict';

(() => {
  const { WEAPONS, FRAMES, setText, format } = ArenaLab;

  function modText(mod, level) {
    const value = ArenaLab.Profile.modValue(mod, level), percent = `${format(value * 100)}%`;
    switch (mod.id) {
      case 'hp': return `+${format(value)} HP`;
      case 'cooldown': return `−${percent} к перезарядке`;
      case 'vampire': return `${percent} нанесённого урона в HP`;
      case 'chain': return `Каждое 4-е попадание: ${percent} урона ближайшей другой цели`;
      case 'fire': return `Рывок поджигает: ${value}/с на 2 с`;
      case 'reflect': return `Рывок возвращает снаряды: ${percent} урона`;
      default: return `+${percent}`;
    }
  }

  ArenaLab.screens.arsenal = ui => {
    const { Profile, xpMarkup, drawXp, resourceText, ingredientText } = ArenaLab;
    const { arena } = ui, { save, tuning } = arena;
    const frames = Object.values(FRAMES);
    const panel = ui.panel('Арсенал', `
      ${xpMarkup}
      <p data-bank></p>
      <div class="arena-row" role="group" aria-label="Фреймы">
        ${frames.map(frame => `<button type="button" data-frame="${frame.id}" aria-pressed="false">${frame.name}</button>`).join('')}
      </div>
      <p data-frame-info></p><p data-frame-abilities></p>
      <p class="arena-row"><small data-locked></small><button type="button" data-forge>Кузница</button></p>
      <label class="arena-row">Оружие <select data-weapon data-first>${WEAPONS.map(w => `<option value="${w.id}" title="${w.info}">${w.name}</option>`).join('')}</select></label>
      <p data-slots></p><ul class="arena-mods"></ul>
      <p class="arena-row"><button type="button" data-back>В меню</button><button type="button" data-map>Карта</button><button type="button" data-play>В бой</button></p>`);
    const one = selector => panel.querySelector(selector);
    const bank = one('[data-bank]'), slots = one('[data-slots]'), list = one('.arena-mods');
    const weapon = one('[data-weapon]');
    weapon.value = tuning.weaponId;
    weapon.onchange = () => arena.setSetting('weaponId', weapon.value);
    one('[data-forge]').onclick = () => ui.go('forge', 'arsenal');
    ui.back = one('[data-back]').onclick = () => ui.go('menu', 'arsenal');
    one('[data-map]').onclick = () => ui.go('map', 'arsenal');
    one('[data-play]').onclick = event => ui.play(event.currentTarget);
    drawXp(one('.run-xp'), save.xp);

    const frameButtons = [...panel.querySelectorAll('[data-frame]')];
    for (const button of frameButtons) button.onclick = () => {
      const id = button.dataset.frame;
      if (!save.frames.owned.includes(id) || save.frames.selected === id) return;
      save.frames.selected = id;
      Profile.write(save);
      update();
    };

    const rows = Profile.MODS.map(mod => {
      const row = list.appendChild(document.createElement('li'));
      row.innerHTML = '<div><b></b><small></small></div><button type="button"></button><button type="button"></button>';
      const [label, equip, upgrade] = row.children;
      for (const [button, change] of [[equip, Profile.toggle], [upgrade, Profile.upgrade]]) button.onclick = () => {
        if (!change(save, mod.id)) return;
        Profile.write(save);
        update();
        if (button.disabled) (equip.disabled ? weapon : equip).focus();
      };
      return { mod, label, equip, upgrade };
    });

    function update() {
      setText(bank, `${resourceText(save.resources)} · Пройдено ${save.missions.cleared.length}/${ArenaLab.MISSIONS.length}`);
      setText(slots, `Слоты ${save.mods.equipped.length}/${save.mods.slots} · Ёмкость ${Profile.used(save)}/${Profile.capacity(save)}`);
      const frame = FRAMES[save.frames.selected];
      setText(one('[data-frame-info]'), `HP ${frame.hp} · Скорость ${frame.speed} · ${frame.passive.name}`);
      setText(one('[data-frame-abilities]'), frame.abilities.map(({ name, cd, rank }) => `${name} · ранг ${rank} · КД ${cd / 1000} с`).join(' / '));
      const locked = frames.filter(item => !save.frames.owned.includes(item.id));
      one('[data-locked]').hidden = !locked.length;
      setText(one('[data-locked]'), locked.map(item => `${item.name}: ${ingredientText(item.craft)}`).join(' / '));
      for (const button of frameButtons) {
        button.disabled = !save.frames.owned.includes(button.dataset.frame);
        button.setAttribute('aria-pressed', String(button.dataset.frame === frame.id));
      }
      for (const { mod, label, equip, upgrade } of rows) {
        const owned = save.mods.owned.includes(mod.id), equipped = save.mods.equipped.includes(mod.id);
        const level = save.mods.level[mod.id] ?? 0, price = Profile.PRICES[level];
        setText(label.firstElementChild, `${mod.name} · ёмкость ${mod.cost} · ${owned ? `ур. ${level}` : 'не получен'}`);
        setText(label.lastElementChild, modText(mod, level));
        equip.hidden = upgrade.hidden = !owned;
        equip.disabled = !equipped && !Profile.canEquip(save, mod.id);
        setText(equip, equipped ? 'Снять' : equip.disabled ? 'Нет места' : 'Поставить');
        equip.setAttribute('aria-label', `${equip.textContent}: ${mod.name}`);
        upgrade.disabled = price == null || save.resources.shards < price;
        setText(upgrade, price == null ? 'Макс.' : `Улучшить · ${price}`);
        upgrade.setAttribute('aria-label', `${mod.name}: ${upgrade.textContent}`);
      }
    }
    update();
  };
})();
