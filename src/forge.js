'use strict';

(() => {
  const { FRAMES, setText } = ArenaLab;
  const nouns = {
    shards: { one: 'обломок', few: 'обломка', many: 'обломков' },
    cores: { one: 'ядро', few: 'ядра', many: 'ядер' },
    essence: { one: 'эссенция', few: 'эссенции', many: 'эссенции' }
  };
  const plural = new Intl.PluralRules('ru');
  const slotPrice = { shards: 300, cores: 2 };

  function ingredientText(price, balance) {
    const parts = [];
    for (const [key, cost] of Object.entries(price)) {
      const amount = cost - (balance?.[key] ?? 0);
      if (amount <= 0) continue;
      let form = plural.select(amount);
      if (balance) form = form === 'one' ? 'few' : 'many';
      parts.push(`${amount} ${nouns[key][form]}`);
    }
    return parts.join(' · ');
  }

  ArenaLab.ingredientText = ingredientText;
  ArenaLab.screens.forge = ui => {
    const { Profile, resourceText } = ArenaLab;
    const { save, debug } = ui.arena;
    const panel = ui.panel('Кузница', `
      <p data-bank></p><ul class="forge-recipes"></ul>
      <p><button type="button" data-back data-first>В арсенал</button></p>`);
    const bank = panel.querySelector('[data-bank]'), list = panel.querySelector('ul'), back = panel.querySelector('[data-back]');
    ui.back = back.onclick = () => ui.go('arsenal', 'forge');

    const recipes = Object.values(FRAMES).filter(frame => Object.values(frame.craft).some(Boolean)).map(frame => ({
      name: frame.name, price: frame.craft, done: () => save.frames.owned.includes(frame.id) && 'Уже в арсенале',
      give: () => save.frames.owned.push(frame.id), message: `Фрейм получен: ${frame.name}`
    }));
    recipes.push({
      name: 'Слот мода +1', price: slotPrice, done: () => save.mods.slots >= Profile.MAX_SLOTS && 'Максимум слотов',
      give: () => save.mods.slots++, message: 'Слот мода добавлен'
    });

    const rows = recipes.map(({ name, price, done, give, message }, i) => {
      const row = list.appendChild(document.createElement('li'));
      row.innerHTML = `<h3>${name}</h3><p>${ingredientText(price)}</p><p id="forge-status-${i}"></p>` +
        `<button type="button" aria-label="Создать: ${name}" aria-describedby="forge-status-${i}">Создать</button>`;
      const [, , status, button] = row.children;
      const blocked = () => {
        const missing = ingredientText(price, save.resources);
        return done() || (missing ? `не хватает ${missing}` : '');
      };
      button.onclick = () => {
        if (blocked()) return;
        for (const key of Object.keys(price)) save.resources[key] -= price[key];
        give();
        Profile.write(save);
        debug.toast(message);
        update();
        if (button.disabled) back.focus();
      };
      return { button, status, blocked };
    });

    function update() {
      setText(bank, `${resourceText(save.resources)} · Слоты ${save.mods.slots}/${Profile.MAX_SLOTS}`);
      for (const { button, status, blocked } of rows) {
        const note = blocked();
        button.disabled = Boolean(note);
        setText(status, note || 'Можно создать');
      }
    }
    update();
  };
})();
