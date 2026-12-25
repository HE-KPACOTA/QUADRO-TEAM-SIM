// Same lock as the flight adapter. Every change starts from the resident revision.
// The timestamp is committed together with charge, so two open hangars never
// charge the same cells twice. Closed panels catch up when they next open.
import { boards, createState, key, tick } from './model.js';

const isNum = (n) => Number.isFinite(n);
const validHistory = (x) => isNum(x.t) && isNum(x.v) && isNum(x.a) && isNum(x.temp);
export function readState(raw) {
  if (!raw) throw Error('Нет записи склада');
  const S = JSON.parse(raw);
  if (
    !Number.isSafeInteger(S.rev) ||
    !isNum(S.stamp) ||
    !Number.isSafeInteger(S.serial) ||
    ![1, 60, 600].includes(S.speed) ||
    !Array.isArray(S.channels) ||
    S.channels.length !== 2 ||
    !Array.isArray(S.flights) ||
    !Array.isArray(S.events) ||
    !S.cam ||
    !S.picks
  )
    throw Error('Версия склада');
  const catalog = createState().packs;
  const keys = Object.keys(catalog);
  if (keys.length !== Object.keys(S.packs).length) throw Error('Размер склада');
  for (const id of keys) {
    const p = S.packs[id],
      base = catalog[id];
    if (
      ['id', 'k', 'n', 'chem', 'i', 'offset', 'plug', 'cap'].some((k) => p[k] !== base[k]) ||
      ![p.cycles, p.temp, p.count, p.used].every(isNum) ||
      p.cells.length !== p.n ||
      p.cells.some(
        (c) => ![c.z, c.h, c.rc, c.r].every(isNum) || c.z < 0 || c.z > 1 || c.h <= 0 || c.h > 1 || c.r <= 0
      )
    )
      throw Error('Состояние АКБ');
  }
  const locations = new Set();
  for (const slot of Object.keys(boards)) {
    const id = S.mount[slot];
    if (id) {
      if (S.packs[id]?.k !== slot || locations.has(id)) throw Error('Назначение АКБ');
      locations.add(id);
    }
    if (S.packs[S.picks[slot]]?.k !== slot) throw Error('Выбор АКБ');
  }
  for (const channel of S.channels) {
    if (
      !['run', 'pause', 'done', 'ready', 'empty'].includes(channel.state) ||
      ![0.5, 1, 1.5].includes(channel.rate) ||
      !['charge', 'balance', 'store', 'drain'].includes(channel.kind) ||
      !channel.history.every(validHistory) ||
      !isNum(channel.time) ||
      (channel.state === 'empty') !== !channel.id
    )
      throw Error('Состояние станции');
    if (channel.id) {
      if (!keys.includes(channel.id) || locations.has(channel.id) || S.packs[channel.id].lock)
        throw Error('Канал занят');
      locations.add(channel.id);
    }
  }
  for (const flight of S.flights) {
    if (
      !keys.includes(flight.id) ||
      S.packs[flight.id].k !== flight.slot ||
      !Number.isSafeInteger(flight.n) ||
      (flight.data && !flight.data.every(validHistory))
    )
      throw Error('Запись вылета');
  }
  return S;
}

export function running(s) {
  return s.channels.some((c) => c.state === 'run');
}
export async function transact({ expected, apply, start = false, clock = false } = {}) {
  if (!navigator.locks?.request) throw Error('Для работы со складом нужен защищённый контекст сайта');
  return navigator.locks.request(key, () => {
    const stored = localStorage.getItem(key);
    const s = start && stored === null ? createState() : readState(stored);
    if (expected != null && expected !== s.rev) return { s, conflict: true };
    const now = Date.now(),
      elapsed = Math.max(0, now - s.stamp);
    const progress = running(s) && elapsed >= (clock ? 800 : 1);
    if (progress) tick(s, (elapsed / 1000) * s.speed);
    if (apply) apply(s);
    if (progress || apply || !stored) {
      s.rev++;
      s.stamp = now;
      const raw = JSON.stringify(s);
      // Do not replace an unsupported or damaged save.
      readState(raw);
      localStorage.setItem(key, raw);
    }
    return { s };
  });
}
