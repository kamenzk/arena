'use strict';

const ArenaLab = (() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const STEP = 1000 / 60;
  const FLOOR = {};
  const SPAWN = { player: [0, 0] };
  const WEAPONS = [
    { id: 'sword', name: 'Меч', damage: [10, 12, 18, 22], info: 'Комбо 10 / 12 / 18 · тяжёлый 22' },
    { id: 'hammer', name: 'Молот', damage: [26], info: '26 · замах 220 мс · пробивает блок' },
    { id: 'bow', name: 'Лук', damage: [14], info: '14 · 520 px/с · тяжёлый пробивает блок' }
  ];
  const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
  const backingSize = (width, height, dpr) => [width, height].map(n => Math.max(1, Math.round(n * Math.min(2, dpr || 1))));
  const cubic = t => 1 - (1 - clamp(t)) ** 3;
  const back = t => 1 + 2.70158 * (clamp(t) - 1) ** 3 + 1.70158 * (clamp(t) - 1) ** 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const rad = deg => deg * Math.PI / 180;
  const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const $ = id => document.getElementById(id);
  const setText = (element, value) => {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  };
  const format = n => Number(n.toFixed(1)).toLocaleString('ru-RU');

  function mulberry32(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let n = Math.imul(seed ^ (seed >>> 15), seed | 1);
      n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedValue(raw) {
    if (raw === null || raw === '') return crypto.getRandomValues(new Uint32Array(1))[0] % 36 ** 4;
    if (/^[\da-z]{4}$/i.test(raw)) return parseInt(raw, 36);
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) hash = Math.imul(hash ^ raw.charCodeAt(i), 16777619);
    return (hash >>> 0) % 36 ** 4;
  }

  function seedCode(seed) {
    return seed.toString(36).toUpperCase().padStart(4, '0');
  }

  // The radius also contributes to the angle, so grazing contacts match the drawn circles.
  function inArc(x, y, aim, target, reach, halfAngle) {
    const dx = target.x - x;
    const dy = target.y - y;
    const distance = Math.hypot(dx, dy);
    return distance <= reach + target.radius && (distance <= target.radius ||
      Math.abs(angleDelta(Math.atan2(dy, dx), aim)) <= halfAngle + Math.asin(target.radius / distance));
  }

  function segmentHit(x, y, ex, ey, cx, cy, radius) {
    const fx = x - cx, fy = y - cy;
    const dx = ex - x, dy = ey - y;
    const c = fx * fx + fy * fy - radius * radius;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy;
    const b = fx * dx + fy * dy;
    const d = b * b - a * c;
    if (!a || b >= 0 || d < 0) return Infinity;
    const t = (-b - Math.sqrt(d)) / a;
    return t <= 1 ? t : Infinity;
  }

  function clock(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  return { WIDTH, HEIGHT, STEP, FLOOR, SPAWN, clamp, backingSize, cubic, back, mix, rad, angleDelta, $, setText, format,
    mulberry32, seedValue, seedCode, inArc, segmentHit, clock, WEAPONS };
})();
