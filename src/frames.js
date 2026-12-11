'use strict';

ArenaLab.FRAMES = {
  striker: {
    id: 'striker', name: 'Стрелок', hp: 100, speed: 260, radius: 15, shape: 'capsule', color: 0xd8fc9c,
    passive: { name: '+12% скорости на 3 с после убийства', killSpeed: .12, killDuration: 3000 },
    abilities: [
      { id: 'blink', name: 'Рывок-разрез', cd: 5000, rank: 3, distance: 140, damage: 25 },
      { id: 'volley', name: 'Залп', cd: 8000, rank: 6, count: 5, damage: 10, speed: 520, spread: .18 }
    ],
    craft: { shards: 0, cores: 0, essence: 0 }
  },
  bulwark: {
    id: 'bulwark', name: 'Тяжёлый', hp: 140, speed: 220, radius: 20, shape: 'hexagon', color: 0x91d6ff,
    passive: { name: '−20% входящего урона', damageTaken: .8 },
    abilities: [
      { id: 'dome', name: 'Купол', cd: 12000, rank: 3, duration: 3000, absorb: 80, radius: 64 },
      { id: 'wave', name: 'Волна', cd: 9000, rank: 6, damage: 28, radius: 120, push: 180 }
    ],
    craft: { shards: 500, cores: 5, essence: 150 }
  }
};
