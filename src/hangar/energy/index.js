import './energy.css';
import hallImage from '../../atlas/posters/hall.webp?url';
import arcImage from '../../atlas/posters/arc.webp?url';
import { recoverEnergy } from '../energyFlight.js';
import { driveKey, record as driveRecord } from '../driveConfig.js';
import { bindD35, changedD35, hasD35 } from './d35.js';
import { packArt } from './pack.js';
import {
  createState,
  key,
  boards,
  supports,
  clamp,
  rnd,
  pc,
  copy,
  clock,
  sum,
  min,
  max,
  soc,
  health,
  res,
  relax,
  volts,
  run as simulate,
  logEvent,
  programs,
  problem as checkChannel,
  watts as power,
  tick as advance,
  initChannel,
} from './model.js';
import { running, readState, transact } from './store.js';

const $q = (s, p = document) => p.querySelector(s),
  esc = (x) =>
    String(x ?? '').replace(
      /[<>"'&]/g,
      (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k]
    );
const scope = (target) => target?.closest?.('#energyMount,#qmodal,.qlabLink');
const para = (a, t) => `<div class="copy"><h4>${a}</h4><p>${t}</p></div>`;
const selected = Object.create(null);
const emptyLoad = () => ({ mass: 0, ct: 0, cp: 0, gain: 1.75 });
let S = createState(),
  storageProblem = '',
  writing = false;
let ctx,
  board,
  slot,
  B,
  tab,
  mode,
  ui = 'status',
  chan = 0,
  metric = 'v',
  probe = 'load',
  cursor = -1,
  cView = 0,
  opt = emptyLoad(),
  secondary = '',
  pace = 60,
  FPV = {},
  mod = '',
  graphic = null;

const pack = (id) => S.packs[id],
  mounted = () => pack(S.mount[slot]),
  picked = () => pack(selected[slot] || S.mount[slot] || S.picks[slot]),
  dock = (p) => S.channels.findIndex((c) => c.id === p?.id),
  owner = (p) => Object.keys(S.mount).find((k) => S.mount[k] === p?.id),
  fit = (p) => p && p.k === board && p.n === B[1] && p.plug === B[10],
  choices = () => Object.values(S.packs).filter(fit);
const event = (p, text) => logEvent(S, p, text),
  problem = (c) => checkChannel(S, c),
  watts = () => power(S),
  tick = (t) => advance(S, t);
const run = (p, o = opt) => simulate(p, { ...o, mass: o.mass + ctx.A.stats.mass - B[3] });
function recordData(r) {
  if (r.trial) return simulate(r.before, r.op);
  return { ...r, data: r.data || [], tmin: clamp(r.tmin || 0, 0, Math.max(0, (r.data?.length || 0) - 1)) };
}
function recordBench(p) {
  if (!p || why(p) || mounted()?.lock) {
    note('Батарея недоступна для прогона');
    return;
  }
  const r = run(p);
  if (!(r.ended > 0)) {
    note(r.cut);
    return;
  }
  const report = {
    snapshot: assembly(p),
    n: ++S.serial,
    slot,
    k: board,
    id: p.id,
    trial: true,
    m: r.m,
    from: r.z0,
    to: soc(r.p),
    elapsed: r.ended,
    used: r.used,
    low: r.lo,
    cell: r.jmin + 1,
    min: r.wmin,
    at: r.data[r.tmin].t,
    peak: r.peak,
    t: r.p.temp,
    cut: r.cut,
    op: r.op,
    before: copy(p),
  };
  S.flights.unshift(report);
  S.flights.length = Math.min(24, S.flights.length);
  event(p, 'Расчёт на копии · без списания');
  ui = 'history';
  cView = report.n;
  cursor = -1;
  metric = 'v';
  note('Стенд · заряд личной АКБ сохранён');
}
function why(p, check = true) {
  if (!p) return 'Сначала установите АКБ';
  if (p.lock) return 'АКБ закреплена за сеансом полёта';
  if (p.fault === 'impact') return 'D41 · повреждение после удара. Списана';
  if (!fit(p)) return 'Другая комплектация';
  if (dock(p) >= 0 && check) return 'Снимите с канала ' + 'AB'[dock(p)];
  if (owner(p) && owner(p) !== slot && check) return 'На другом борту';
  if (p.temp > 43) return 'Требуется охлаждение';
  if (p.temp < 5) return 'D37 · холод';
  if (p.diag) return 'D36 · слабая банка';
  if (min(p.cells.map((c) => c.z)) < 0.145) return 'Мало заряда';
  return '';
}
function where(p) {
  let idx = dock(p);
  return p.lock
    ? 'Вылет'
    : idx >= 0
      ? 'Канал ' + 'AB'[idx]
      : owner(p) === slot
        ? 'На борту'
        : owner(p)
          ? 'Другой борт'
          : p.fault === 'impact'
            ? 'Списана'
            : 'На складе';
}
function connectTo(p, i) {
  let c = S.channels[i];
  if (!p || p.lock || dock(p) >= 0 || c.id || p.fault === 'impact' || (owner(p) && owner(p) !== slot))
    return false;
  if (owner(p)) {
    selected[slot] = p.id;
    delete S.mount[slot];
  }
  Object.assign(c, initChannel(), { id: p.id, state: 'ready', n: p.n, chem: p.chem, bal: p.n > 1 });
  event(p, 'Подключена к каналу ' + 'AB'[i]);
  return true;
}
function energyNavigate(route) {
  if (tab === route) return;
  if (typeof tab === 'string' && ['optics', 'rotors', 'radio', 'incidents'].includes(tab)) {
    const target = $q('[data-gr="dest:' + route + '"]');
    if (target) {
      target.click();
      return;
    }
  }
  ctx.open(route);
}
function guide() {
  pop(
    'Как работает Energy Lab',
    [
      para(
        'Выберите аккумулятор',
        'Плитка на складе открывает паспорт. Для вылета нажмите «Установить», затем «Выбрать для полёта» в шапке ангара. Заряд и износ хранятся на этом устройстве. После замены АКБ выберите борт заново.'
      ),
      para(
        'Станция A/B',
        'При подключении к станции АКБ снимается с борта. Проверьте профиль и разъёмы, запустите программу. Оба канала делят 40 Вт и идут по одним часам, включая ускорение. По возвращении станция учитывает прошедшее время. Отключите АКБ и снова установите её. Поддерживаются виртуальные LiPo 1–6S.'
      ),
      para(
        'Стенд 30 с',
        'Сравните QT-031 и QT-042 на PYRO. Рост сопротивления третьей банки заметен в «Пик нагрузки». Стенд рассчитывает прогноз на копии. Поправки Ct, Cp и массы действуют только на эту проверку.'
      ),
      para(
        'Сервис',
        'Установленные, заряжаемые и занятые в полёте батареи различаются. Слабый элемент не восстанавливается от балансировки. После аварии замените повреждённый экземпляр и проверьте раздел диагностики.'
      ),
      hint('Только игровая модель. Параметры, разъёмы и ограничения не предназначены для настоящих АКБ.'),
    ].join('')
  );
}
document.body.insertAdjacentHTML(
  'beforeend',
  '<dialog id="qmodal"></dialog><div id="qnote" role="status" hidden></div>'
);

const btn = (a, t, c = '', d = false) =>
    `<button type="button" class="${c}" data-e="${a}" ${d ? 'disabled' : ''}>${t}</button>`,
  chip = (t, c = '') => `<span class="chip ${c}">${t}</span>`,
  seg = (a, vs, v, kind = 'tabs') =>
    `<div class="${kind}">${Object.entries(vs)
      .map(([k, t]) => btn(a + ':' + k, t, String(v) === k ? 'on' : ''))
      .join('')}</div>`,
  grid = (a, n = a.length, cl = '') => `<div class="eg ${cl}" style="--cols:${n}">${a.join('')}</div>`,
  stat = (t, v) => `<div class="estat"><small>${t}</small><b>${v}</b></div>`,
  meter = (v, col) =>
    `<div class="track"><i style="width:${clamp(v) * 100}%;${col ? 'background:' + col : ''}"></i></div>`,
  hint = (s, c = '') => `<div class="hint ${c}">${s}</div>`,
  bar = (...a) => `<div class="ebar">${a.join('')}</div>`,
  row = (...a) => `<div class="row">${a.join('')}</div>`,
  sm = (s) => `<small>${s}</small>`,
  h = (s) => `<h3>${s}</h3>`,
  hr = '<div class="divider"></div>',
  sel = (a, t, vs, v, off = false) =>
    `<label>${t}<select data-sel="${a}" ${off ? 'disabled' : ''}>${Object.entries(vs)
      .map(([k, s]) => `<option value="${k}" ${k === String(v) ? 'selected' : ''}>${s}</option>`)
      .join('')}</select></label>`,
  slider = (k, t, v, lo, hi, step, u) =>
    `<label class="slider">${bar(t, `<b id="num-${k}">${rnd(v, step < 1 ? 2 : 0)}${u}</b>`)}<input type="range" min="${lo}" max="${Number(hi)}" step="${step}" value="${Number(v)}" data-slider="${k}" data-unit="${u}" aria-label="${t}"></label>`,
  check = (k, t, v, off) =>
    `<label class="check"><input type="checkbox" data-cable="${k}" ${v ? 'checked' : ''} ${off ? 'disabled' : ''}>${t}</label>`,
  volt = (v) => (Number.isFinite(v) ? rnd(v, 2) + ' В' : '—'),
  R = (p) => rnd(res(p), 1) + ' мОм',
  u = (p) => volt(sum(volts(p))),
  meta = (p) => p.n + 'S · ' + p.cap + ' мА·ч',
  enTitle = () => esc(ctx.s.b.name || B[0]),
  art = (p) => packArt({ ...p, soc: soc(p) }),
  optionKey = (c, t) => `<span class="ekey"><i style="background:${c}"></i>${esc(t)}</span>`;
function tile(p) {
  const tag = p.lock
    ? 'Вылет'
    : dock(p) >= 0
      ? where(p)
      : owner(p)
        ? where(p)
        : p.temp > 43
          ? 'Горячая'
          : p.diag
            ? p.fault === 'weak'
              ? 'Слабая №3'
              : 'Заменить'
            : p.fault === 'impact'
              ? 'Списана'
              : p.fault === 'weak'
                ? 'Проверить'
                : p.i === 2
                  ? 'Ёмкая'
                  : p.i === 0
                    ? 'Лёгкая'
                    : 'На складе';
  return btn(
    'pick:' + p.id,
    `<b>${p.id}</b><b style="color:${p.temp > 43 || p.fault === 'impact' ? '#b24a05' : '#0a7967'}">${pc(soc(p))}</b>${sm(tag + ' · ' + (hasD35(ctx.s, p.id) ? 'D35' : p.i !== 1 ? p.cap + ' мА·ч' : rnd(p.temp) + ' °C'))}`,
    'tile ' + (picked() === p ? 'is' : '')
  );
}
function identity(p) {
  let all = choices().slice(0, 4);
  if (!all.includes(p)) all[3] = p;
  return `<aside class="eflow eleft"><div class="ebox darkpack">
 ${bar('<div>' + h(p.id) + sm(p.chem + ' · ' + meta(p)) + '</div>', `<div class="capsule ${why(p, false) ? 'bad' : ''}">●　${where(p)}</div>`)}
 <div class="art">${art(p)}</div>
 ${bar(`<b class="big">${pc(soc(p))}</b>`, `<b style="font-size:17px">${u(p)}</b>`)}
 <div class="meter"><i style="width:${100 * soc(p)}%;${soc(p) < 0.2 ? 'background:#ff874d' : ''}"></i></div>
 ${bar(sm('SOH ' + pc(health(p))), sm(rnd(p.cycles) + ' цикл.'), sm(p.plug), sm(rnd(p.temp, 1) + ' °C'))}
 </div><div class="ebox eshelf">
 ${bar(h('Мои АКБ'), btn('stock', 'Все · ' + choices().length + ' ↗', 'flat'))}
 ${grid(all.map(tile), 2)}
 ${bar(sm('На борту · ' + (mounted()?.id || 'нет АКБ')), btn('detail', 'Паспорт ↗', 'flat'))}
 </div></aside>`;
}
const graphs = {
  v: ['Напряжение', 'В', 2],
  a: ['Ток', 'А', 1],
  temp: ['Нагрев', '°C', 2],
  b: ['Мин. банка', 'В', 2],
};
function plot(a, b = null, source = 'flight') {
  const m = metric === 'b' && source === 'charge' ? 'v' : metric,
    A = a.data,
    Bb = b?.data || [],
    d = [...A, ...Bb];
  if (A.length < 2) return hint(esc(a.cut || 'График доступен после накопления двух отсчётов.'));
  let low = min(d.map((x) => x[m])),
    high = max(d.map((x) => x[m])),
    range = Math.max(0.08, high - low),
    bottom = low - 0.12 * range,
    top = high + 0.12 * range,
    dt = Math.max(0.001, A.at(-1).t, Bb.at(-1)?.t || 0),
    w = 660,
    X = (t) => 48 + ((w - 62) * t) / dt,
    Y = (r) => 9 + ((top - r) / (top - bottom)) * 98;
  const path = (ar) => ar.map((s, i) => (i ? 'L' : 'M') + X(s.t).toFixed(2) + ' ' + Y(s[m]).toFixed(2)).join('');
  let idx = cursor < 0 ? (a.tmin ?? A.length - 1) : clamp(cursor, 0, A.length - 1),
    z = A[idx],
    xx = X(z.t),
    yy = Y(z[m]),
    label = (x) => (source === 'charge' ? clock(x) : rnd(x, 1) + ' с'),
    v = (x) => rnd(x[m], graphs[m][2]) + ' ' + graphs[m][1];
  graphic = { A, Bb, m, dt, idx };
  const ticks = [0, 1, 2, 3]
    .map(
      (i) =>
        `<line x1="48" x2="646" y1="${9 + (i * 98) / 3}" y2="${9 + (i * 98) / 3}" stroke="#e0e7f0" /><text x="0" y="${13 + (i * 98) / 3}">${rnd(top - (i * (top - bottom)) / 3, 2)}</text>`
    )
    .join('');
  return `<div class="egraph"><svg viewBox="0 0 660 133" preserveAspectRatio="none" style="font:500 11px Inter;fill:#61748c" data-chart="1" role="slider" tabindex="0" aria-label="Время графика" aria-valuemin="0" aria-valuemax="${A.length - 1}" aria-valuenow="${idx}">
 <defs><linearGradient id="tintGraph" x2="0" y2="1"><stop stop-color="#f30d3a" stop-opacity=".16"/><stop offset="1" stop-color="#f30d3a" stop-opacity=".01"/></linearGradient></defs>
 ${ticks}${[0, 1, 2, 3, 4, 5].map((i) => `<text x="${X((i * dt) / 5)}" y="127" text-anchor="${!i ? 'start' : i === 5 ? 'end' : 'middle'}">${source === 'charge' ? clock((i * dt) / 5) : rnd((i * dt) / 5) + ' с'}</text>`).join('')}
 <path fill="url(#tintGraph)" d="${path(A)} L${X(A.at(-1).t)} 108H48Z"/>
 ${Bb.length > 1 ? `<path fill="none" stroke="#068077" stroke-dasharray="6 3" stroke-width="2.1" d="${path(Bb)}"/>` : ''}
 <path d="${path(A)}" fill="none" stroke="#e20b33" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
 <path stroke="#334564" stroke-dasharray="3 3" d="M${xx} 5V110"/><circle cx="${xx}" cy="${yy}" r="4.3" stroke="#fff" stroke-width="1.8" fill="#e20b33"/>
 </svg>${bar(row(optionKey('#e20b33', (a.id || a.p?.id || '') + ' · ' + v(z)), Bb[idx] ? optionKey('#068077', b.p.id + ' · ' + v(Bb[idx])) : ''), `<b class="mon">${label(z.t)}${m !== 'a' ? '　' + rnd(z.a, 2) + ' А' : ''}</b>`)}</div>`;
}
function lineSwitch(more = false) {
  const all = { v: 'Напряжение', a: 'Ток', temp: 'Нагрев' };
  if (more) all.b = 'Мин. банка';
  return seg('metric', all, metric);
}
function cellRows(p, V) {
  return `<div class="eflow ecells" style="gap:2px">${V.map((v, j) => `<div class="bankrow"><span>${String(j + 1).padStart(2, '0')}</span>${meter((v - 3) / 1.2, (v <= min(V) + 0.0001 && max(V) - min(V) > 0.045) || v < 3.45 ? '#e61134' : '#138b80')}<b>${rnd(v, 3)} В</b><em>${rnd(p.cells[j].r, 1)} мОм</em></div>`).join('')}</div>`;
}
function actionRow(p) {
  const reason = why(p),
    d = dock(p);
  let a = btn('dock', 'На станцию', '', p.fault === 'impact'),
    b = btn('mount', 'Установить на ' + esc(B[0]), 'ered', !!reason);
  if (p.lock || mounted()?.lock)
    return bar(
      hint('АКБ занята другим сеансом. Проверьте, завершился ли вылет.', 'warn'),
      btn('recheck', 'Сверить сеанс')
    );
  if (d >= 0)
    return bar(
      sm('Канал ' + 'AB'[d] + ' · ' + programs[S.channels[d].kind]),
      btn('channel:' + d, 'К зарядке →', 'ered')
    );
  if (p === mounted()) b = btn('fly', 'Стенд 30 с →', 'ered', !!reason);
  return `<div class="ebar footctl">${row(btn('relax', 'Отдых 10 мин', '', p.fault === 'impact'), p === mounted() ? btn('eject', 'Снять', 'flat') : '')}${row(a, b)}</div>`;
}
function statusView(p) {
  let r = run(p),
    at = probe === 'load' && r.data.length ? r.data[r.tmin] : null,
    V = at?.vs || volts(p),
    delta = (max(V) - min(V)) * 1000;
  let warning = why(p, false),
    suggest = warning
      ? hint(
          warning +
            (p.diag
              ? ' · замените АКБ. Балансировка не восстановит ёмкость.'
              : p.temp > 43
                ? ' · дайте батарее отдохнуть.'
                : ''),
          'warn'
        )
      : hasD35(ctx.s, p.id)
        ? hint('D35 · Повышенное сопротивление АКБ. Выберите другой экземпляр или обслужите этот в диагностике борта.', 'warn')
        : at && delta > 65
          ? hint(
              'Банка №' +
                (r.jmin + 1) +
                ' сильнее проседает на разгоне. Сравните с другой АКБ под той же нагрузкой.',
              'warn'
            )
          : '';
  return `<section class="ebox">
 ${bar(h(p.n > 1 ? 'Диагностика банок' : 'Диагностика 1S'), seg('probe', { rest: 'В покое', load: 'Пик нагрузки' }, probe))}
 ${grid([stat(at ? 'На пике' : 'Без нагрузки', volt(sum(V))), stat('Минимум', rnd(min(V), 3) + ' В'), stat(p.n > 1 ? 'Разброс' : 'Ячеек', p.n > 1 ? rnd(delta) + ' мВ' : '1 из 1'), stat('Сопротивление', R(p))])}
 ${cellRows(p, V)}
 ${bar(sm(p.n === 1 ? '1S · отдельного балансира нет' : 'Шкала 3,00–4,20 В · ' + (at ? 'пик на ' + rnd(at.t, 1) + ' с' : 'после снятия нагрузки')), btn('ui:load', 'Сравнить две АКБ →', 'flat'))}
 ${suggest}${hr}
 ${bar(h('Прогноз вылета · 30 с'), lineSwitch())}
 ${p.fault === 'impact' ? hint('Списанная АКБ заблокирована. Откройте паспорт или выберите другой экземпляр.', 'warn') : plot(r)}
 ${bar(sm('Расчёт на копии · ' + rnd(r.m.mass) + ' г · ' + rnd(opt.gain, 2) + ' × висение'), btn('ui:load', 'Изменить нагрузку', 'flat'))}
 ${actionRow(p)}</section>`;
}
function loadView(p) {
  let candidates = choices().filter((x) => x !== p && x.fault !== 'impact');
  if (!candidates.length || p.fault === 'impact')
    return (
      '<section class="ebox">' +
      hint('Для сравнения выберите две исправные АКБ.') +
      btn('ui:status', 'К батарее') +
      '</section>'
    );
  let other = candidates.find((x) => x.id === secondary) || candidates[0],
    r = run(p),
    b = run(other),
    m = r.m;
  const tr = (z) =>
    `<tr><td>${optionKey(z === r ? '#e20b33' : '#068077', z.p.id)}</td><td>${rnd(z.m.mass)} г</td><td>${pc(z.z0)}</td><td>${volt(z.lo)}</td><td>${z.data.length ? '№' + (z.jmin + 1) + ' · ' + volt(z.wmin) : '—'}</td><td>${rnd(z.used, 1)}</td></tr>`;
  return `<section class="ebox">
 ${bar(h('Одна нагрузка · две АКБ'), btn('normal', 'Сбросить', 'flat'))}
 ${grid([slider('gain', 'Мощность к висению', opt.gain, 0.5, 3, 0.05, ' ×'), slider('mass', 'Доп. масса', opt.mass, -Math.round(B[3] * 0.2), Math.round(B[3] * 0.5), 1, ' г'), slider('ct', 'Поправка Ct', opt.ct, -20, 20, 1, '%'), slider('cp', 'Поправка Cp', opt.cp, -20, 20, 1, '%')], 4)}
 ${bar(sm('Висение · 1 из 4 моторов · ' + B[7] + ' KV · Ø ' + rnd(B[4], 1) + ' мм'), btn('math', 'Формулы ↗', 'flat'))}
 ${grid([stat('Тяга', rnd(m.T, 3) + ' Н'), stat('Обороты', rnd(m.rpm) + ' об/мин'), stat('Момент', rnd(m.Q * 1000, 2) + ' мН·м'), stat('На валу', rnd(m.P, 2) + ' Вт')])}
 ${bar(sel('secondary', 'Сравнить ' + p.id + ' с', Object.fromEntries(candidates.map((x) => [x.id, x.id + ' · ' + x.cap + ' мА·ч'])), other.id), lineSwitch(true))}
 ${plot(r, b)}
 <div class="scroller"><table><thead><tr><th>АКБ</th><th>Масса</th><th>Старт</th><th>Мин.</th><th>Банка</th><th>мА·ч</th></tr></thead><tbody>${tr(r)}${tr(b)}</tbody></table></div>
 ${r.cut || b.cut ? hint('Предел достигнут досрочно. Длительность A и B — ' + rnd(r.ended, 1) + ' / ' + rnd(b.ended, 1) + ' с.', 'warn') : sm('Прогноз на копиях. Поправки сохраняются только до смены борта.')}
 ${bar(btn('drive', '← Drive Lab'), btn('ui:status', 'К батарее'), btn('fly', 'Стенд 30 с →', 'ered', !!why(p) || r.ended === 0))}
 </section>`;
}

const phases = { done: 'Готово', pause: 'Пауза', empty: 'Свободен', run: 'Идёт цикл', ready: 'Подключена' };
function chargeBox(c, i) {
  let p = pack(c.id),
    w = watts()[i],
    state =
      c.state === 'run' && ['balance', 'charge'].includes(c.kind)
        ? max(p.cells.map((x) => x.z)) > 0.895
          ? 'CV'
          : 'CC'
        : phases[c.state];
  return btn(
    'channel:' + i,
    bar('<b>Канал ' + 'AB'[i] + '</b>', chip(state, c.state === 'run' || c.state === 'done' ? '' : 'muted')) +
      bar(c.id || 'Нет АКБ', rnd(Math.abs(w), 1) + ' Вт') +
      meter(p ? soc(p) : 0) +
      sm(p ? meta(p) + ' · ' + pc(soc(p)) + ' · ' + clock(c.time) : 'Выберите АКБ слева'),
    'chargeBox ' + (i === chan ? 'is' : '')
  );
}
function chargeView(p) {
  let c = S.channels[chan],
    x = pack(c.id),
    issue = problem(c),
    active = c.state === 'run',
    off = active || c.state === 'pause',
    flow = watts(),
    power = sum(flow.map(Math.abs)),
    name = 'AB'[chan];
  const opts = {
    charge: programs.charge,
    ...(x?.n === 1 ? {} : { balance: programs.balance }),
    store: programs.store,
    drain: programs.drain,
  };
  return `<section class="ebox">
 ${bar(h('Зарядная станция'), chip(rnd(power, 1) + ' / 40 Вт　·　до 28 Вт на канал', 'muted'))}
 ${grid(S.channels.map(chargeBox), 2)}
 ${
   x
     ? `${bar(h(name + ' · ' + x.id + '　' + u(x)), row(sm(rnd(x.temp, 1) + ' °C'), x.temp > 43 ? btn('cool', 'Остудить +10 мин') : null, btn('release', 'Отключить', '', active)))}
 <div class="eform">
 ${sel('kind', 'Программа', opts, c.kind, off)}
 ${sel('chem', 'Химия', { LiPo: 'LiPo', LiHV: 'LiHV', 'Li-ion': 'Li-ion' }, c.chem, off)}
 ${sel('n', 'Банки', { 1: '1S', 2: '2S', 3: '3S', 4: '4S', 5: '5S', 6: '6S' }, c.n, off)}
 ${sel('rate', 'Ток', { 0.5: '0,5 C', 1: '1 C', 1.5: '1,5 C' }, c.rate, off)}
 </div>${bar(row(check('cable', 'Силовой', c.cable, off), x.n > 1 ? check('bal', 'Балансир', c.bal, off) : sm('1S · без балансира')), sm(rnd(Math.abs(c.amps), 2) + ' А · ' + rnd(Math.abs(flow[chan]), 1) + ' Вт'))}
 ${issue ? hint(issue + ' · запуск заблокирован.', 'warn') : x.diag ? hint('D36 · цикл не снимет ограничение по состоянию.', 'warn') : ''}
 ${c.history.length >= 2 ? plot({ data: c.history, id: x.id }, null, 'charge') : hint('При одновременной работе оба канала делят 40 Вт. Кнопки ускорения сдвигают общее время станции.')}
 ${bar(row(btn('start', active ? 'Пауза' : c.state === 'pause' ? 'Продолжить' : 'Старт', 'ered', !!issue && !active), btn('next5', '+5 мин', '', !active), btn('finish', 'До конца', '', !active), off ? btn('stop', 'Стоп', 'flat') : ''), seg('pace', { 1: '×1', 60: '×60', 600: '×600' }, pace))}
 ${bar(sm('Виртуальная станция · ' + (c.kind === 'balance' ? 'выравнивание заряда' : c.kind === 'store' ? 'цель 50%' : c.kind === 'drain' ? 'остановка по первой банке' : 'заряд до ограничения первой банки')), c.history.length >= 2 ? lineSwitch() : '')}
 `
     : `<div class="eflow" style="padding:18px 0">${h('Канал ' + name + ' свободен')}${hint('Выберите аккумулятор в блоке «Мои АКБ». При подключении он снимается с борта. Каждый экземпляр может находиться только в одном месте.')}
 ${bar(sm('Выбрано · ' + p.id + ' · ' + where(p)), btn('plug', 'Подключить ' + p.id + ' →', 'ered', p.lock || dock(p) >= 0 || p.fault === 'impact' || !!(owner(p) && owner(p) !== slot)))}</div>`
 }
 <div class="ebar footctl">${btn('ui:status', '← К батарее')}${sm('1–6S · виртуальные LiPo')}${btn('bus', 'Два канала ↗')}</div>
 </section>`;
}
function historyView(p) {
  const list = S.flights.filter((x) => x.slot === slot),
    r = list.find((x) => x.n === cView) || list[0],
    rr = r ? recordData(r) : null;
  let events = S.events.filter((x) => x.id === p.id).slice(0, 4);
  return `<section class="ebox">
 ${bar(h('Вылеты · ' + enTitle()), btn('journal', 'Вылеты и ТО →', 'flat'))}
 ${
   r
     ? `${bar(sel('record', 'Запись', Object.fromEntries(list.map((x) => ['r' + x.n, '№' + x.n + ' · ' + x.id + ' · ' + rnd(x.elapsed, 1) + ' с' + (x.trial ? ' · стенд' : '')])), 'r' + r.n), chip(r.trial ? 'Копия · без списания' : 'Вылет SITL'))}
 ${grid([stat('Расход', rnd(r.used, 1) + ' мА·ч'), stat('Заряд', pc(r.from) + ' → ' + pc(r.to)), stat('Мин. на шине', volt(r.low)), stat('Пиковый ток', rnd(r.peak, 1) + ' А')])}
 ${bar(h('Запись №' + r.n), lineSwitch(true))}
 ${plot(rr)}
 ${hint('<b>Банка №' + esc(r.cell) + '</b> · ' + rnd(r.min, 3) + ' В на ' + rnd(r.at, 1) + ' с. ' + (r.before?.fault === 'weak' ? 'Повышено внутреннее сопротивление. После отдыха напряжение вырастет, износ останется.' : esc(r.cut) || 'Снимок сохраняет состояние на момент вылета.'), r.cut || r.before?.fault === 'weak' ? 'warn' : 'good')}
 ${bar(btn('pick:' + r.id, 'Открыть ' + r.id), btn('snapshot', 'Сборка на старте', '', !r.snapshot), btn('csv', 'CSV ↓', '', !rr.data.length), btn('fpv', 'FPV и OSD →', 'ered'))}`
     : hint(
         'Установите батарею и выполните полёт или тест на копии. Сюда попадут график, просадка по банкам и расход за один вылет.'
       ) + btn('ui:status', 'К батарее →', 'ered')
 }
 ${hr}${h('История ' + p.id)}
 ${events.length ? events.map((x) => bar('<b class="mon">' + esc(x.desc) + '</b>', sm(pc(x.z) + ' · ' + rnd(x.t, 1) + ' °C'))).join('') : sm('Для этой АКБ записей ещё нет.')}
 </section>`;
}
function paint() {
  const m = $q('#energyMount');
  if (!m || tab !== 11) return;
  graphic = null;
  const p = picked();
  if (storageProblem) {
    m.innerHTML =
      '<div class="ebox">' +
      h('Проверка локального склада') +
      hint(storageProblem, 'warn') +
      bar(btn('recheck', 'Сверить сеанс'), btn('overview', '← К борту')) +
      '</div>';
    return;
  }
  if (!supports(slot, ctx.s.b) || !p || mode !== 'mine' || !ctx.A.stats.o.bat) {
    m.innerHTML =
      '<div class="ebox">' +
      h('Нужен паспорт аккумулятора') +
      hint(
        'Energy Lab доступна для шести заводских бортов с выбранной штатной АКБ. Выберите заводской борт в верхнем ряду или верните штатный вариант в мастерской. Для пользовательской сборки действует её собственная АКБ, вылет доступен без лаборатории.'
      ) +
      bar(btn('work', 'Мастерская PRO →'), btn('overview', '← К борту')) +
      '</div>';
    return;
  }
  const menus = {
    status: 'Состояние',
    charge: 'Зарядка' + (S.channels.some((c) => c.state === 'run') ? ' •' : ''),
    load: 'Нагрузка A/B',
    history: 'История',
  };
  m.innerHTML =
    bar(
      '<div><div class="eyebrow">ENERGY LAB　/　' +
        enTitle() +
        '</div><h2 class="etitle">Аккумуляторы</h2></div>',
      seg('ui', menus, ui, 'row'),
      btn('overview', '← К борту', 'eto')
    ) +
    `<div class="elayout">${identity(p)}${{ status: statusView, load: loadView, charge: chargeView, history: historyView }[ui](p)}</div>
 <div class="ebar" style="padding-top:12px">${sm('Склад на этом устройстве · стенд на копии · для вылета нажмите «Выбрать для полёта»')}${row(btn('fpv', 'Камера и FPV ↗', 'flat'), btn('guide', 'О батареях', 'flat'))}</div>`;
}

let noteTimer;
const dialog = $q('#qmodal');
function note(t) {
  const a = $q('#qnote');
  a.textContent = t;
  a.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => (a.hidden = true), 3400);
}
function pop(title, s, wide = false) {
  dialog.classList.toggle('wide', wide);
  dialog.innerHTML = `<div class="qtop"><div><div class="eyebrow">QUADRO.TEAM SIM　/　Ангар PRO</div>${h(esc(title))}</div>${btn('close', 'Закрыть ×')}</div><div class="qbody">${s}</div>`;
  dialog.setAttribute('aria-label', title);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function closePop() {
  dialog.close();
  dialog.innerHTML = '';
  mod = '';
}
function sync(info) {
  const before = slot,
    prior = tab;
  ({ ctx, craft: slot, tab, mode } = info);
  board = ctx.s.b.id;
  B = boards[board] || boards.pyro;
  if (before !== slot) {
    ui = 'status';
    secondary = '';
    cView = 0;
    metric = 'v';
    probe = 'load';
    cursor = -1;
    opt = { mass: 0, ct: 0, cp: 0, gain: 1.75 };
  }
  if (tab === 11 && prior !== 11) ui = 'status';
  const belt = $q('.unav .gseg'),
    selBtn = belt?.querySelector('.gon');
  if (selBtn && belt.scrollWidth > belt.clientWidth) belt.scrollLeft = selBtn.offsetLeft - belt.clientWidth / 2;
  if (tab === 11) paint();
  else decorate();
}

let imgCache = {},
  frameToken = 0,
  replayTime = 0,
  flightData = null;
function fpv() {
  const c = window.opticsInfo(ctx),
    v = window.spectrumInfo(ctx);
  const log =
    tab === 11 &&
    ui === 'history' &&
    (S.flights.find((x) => x.slot === slot && x.n === cView) || S.flights.find((x) => x.slot === slot));
  flightData = log ? recordData(log) : null;
  if (flightData?.data.length && mod !== 'fpv')
    replayTime = cursor < 0 ? log.at : flightData.data[clamp(cursor, 0, flightData.data.length - 1)].t;
  if (!c?.installed) {
    note('В мастерской требуется камера');
    return;
  }
  const hd = c.hd,
    camera = esc(c.name),
    key = slot + '@' + c.serial;
  if (FPV.key !== key)
    FPV = {
      place: 'yard',
      ev: 0,
      loss: 41,
      split: 46,
      mode: 'normal',
      grid: false,
      readout: true,
      iso: 'normal',
      ...S.cam[key],
      key,
    };
  mod = 'fpv';
  const f = FPV,
    options = {
      normal: 'Ручная проверка',
      shade: 'За стеной',
      cam: 'Обрыв камеры',
      tx: 'Отказ VTX',
      rc: 'Тень RC',
      none: 'Без помех',
    };

  pop(
    'Камера и видеосвязь · ' + B[0],
    `${bar(row(chip(hd ? 'HDZero · 53 × 20' : 'Аналог PAL · 30 × 16'), '<b>' + camera + '</b>', sm(rnd(c.hfov) + '° H · наклон ' + rnd(c.tilt) + '°')), seg('place', { yard: 'Двор', hall: 'Цех', arc: 'Дрифт' }, f.place))}
 <div class="eg fpvgrid" style="grid-template-columns:minmax(0,2.4fr) minmax(255px,1fr);align-items:start;gap:18px">
 <div class="eflow">
 ${bar('<b>A　Выход камеры</b>', '<b>B　В очках</b>')}
 <div class="vision"><canvas width="960" height="540" id="fpvScreen" aria-label="Сравнить камеру и приём в очках"></canvas></div>
 ${slider('split', 'Шторка сравнения', f.split, 0, 100, 1, '%')}
 ${flightData?.data.length ? slider('replay', 'Данные вылета №' + log.n + ' · ' + log.id, replayTime, 0, log.elapsed, 0.25, ' с') : ''}
 <div id="vnote"></div>
 </div>
 <div class="eflow">
 ${h('Матрица и приём')}
 ${sel('scene', 'Сценарий', options, f.mode)}
 ${slider('ev', 'Экспозиция', f.ev, -2, 2, 0.1, ' EV')}
 ${slider('loss', 'Потери видеосигнала', f.loss, 0, 100, 1, '%')}
 ${seg('iso', { normal: 'Обычный', dark: 'Поднять тени', bright: 'Сдержать блики' }, f.iso)}
 ${row(btn('showhud', 'OSD', f.readout ? 'on' : ''), btn('grid', 'Сетка', f.grid ? 'on' : ''), btn('resetvideo', 'Сбросить', 'flat'))}
 ${hr}${sm('Передатчик · ' + esc(v?.name || 'профиль борта') + ' · ' + esc(v?.vtx ?? '—') + ' мВт')}
 ${sm(hd ? 'Текущий тракт игры · 720p60. Проверка 540p90 требует отдельного режима вывода.' : 'Текущий тракт игры · PAL, 50 полей/с. Оформление NTSC отдельно от частоты вывода.')}
 </div></div>
 ${bar(row(btn('optics', 'Камера · TrueLens'), btn('radio', 'Видео и RC'), btn('energy', 'АКБ')), btn('savevideo', 'Сохранить сравнение', 'ered'))}
 ${sm('Имитация на игровых кадрах. Оптика и угол настраиваются в «Камера». Здесь сравниваются экспозиция и передача. Сценарий не меняет настройки полёта. В истории приборы показывают запись на выбранном тестовом кадре.')}`,
    true
  );
  videoDraw();
}
function videoDraw() {
  const f = FPV,
    c = $q('#fpvScreen');
  if (!c) return;
  const hd = window.opticsInfo(ctx).hd,
    v = window.spectrumInfo(ctx),
    w = 960,
    h = 540,
    cut = Math.round((f.split * w) / 100),
    g = c.getContext('2d'),
    token = ++frameToken;
  const img = imgCache[f.place] || new Image();
  if (!imgCache[f.place]) {
    imgCache[f.place] = img;
    img.onerror = () => {
      delete imgCache[f.place];
      if ($q('#vnote')) $q('#vnote').textContent = 'Кадр недоступен. Выберите другой участок.';
    };
    img.src = { yard: $q('#atlas-yard').src, hall: hallImage, arc: arcImage }[f.place];
  }
  let loss = { shade: 0.86, none: 0, rc: 0.05, tx: 1 }[f.mode] ?? f.loss / 100,
    camera = f.mode !== 'cam',
    tx = f.mode !== 'tx' && v?.vtx !== 0,
    live = tx && loss < 1;
  let what = !tx
    ? 'VTX обесточен. Приёмник потерял кадр и OSD.'
    : !camera
      ? 'Нет сигнала с камеры. Телеметрия может оставаться видимой.'
      : f.mode === 'rc'
        ? 'Радиоуправление потеряно. Видео продолжает поступать.'
        : !live
          ? 'Нет видеосигнала. Управление проверяется отдельно.'
          : hd
            ? 'OSD накладывается после цифровых выпадений. RC проверяется отдельно.'
            : 'OSD входит в аналоговый сигнал. Помехи искажают и кадр, и символы.';
  $q('#vnote').innerHTML = hint(what, live && camera && f.mode !== 'rc' ? '' : 'warn');
  if (!img.complete) {
    img.onload = () => {
      if ($q('#fpvScreen')) videoDraw();
    };
    return;
  }
  if (!img.naturalWidth || token !== frameToken) return;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight),
    W = img.naturalWidth * scale,
    H = img.naturalHeight * scale;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tg = tmp.getContext('2d');
  tg.drawImage(img, (w - W) / 2, (h - H) / 2, W, H);
  const im = tg.getImageData(0, 0, w, h),
    lut = Array.from({ length: 256 }, (_, i) =>
      clamp(255 * Math.pow(i / 255, f.iso === 'dark' ? 0.71 : f.iso === 'bright' ? 1.26 : 1) * 2 ** f.ev, 0, 255)
    );
  for (let k = 0; k < im.data.length; k += 4) for (let l = 0; l < 3; l++) im.data[k + l] = lut[im.data[k + l]];
  tg.putImageData(im, 0, 0);
  const hud = (ct) => {
    ct.save();
    ct.font = 'bold 22px monospace';
    ct.lineWidth = 3;
    ct.strokeStyle = '#121721';
    ct.fillStyle = '#fff';
    let p = mounted(),
      frame = flightData?.data.find((row) => row.t >= replayTime) || flightData?.data.at(-1);
    if (frame) {
      for (const [t, pos] of [
        [rnd(frame.a, 1) + ' A', 416],
        [rnd(frame.used) + ' mAh', 453],
      ]) {
        ct.strokeText(t, 775, pos);
        ct.fillText(t, 775, pos);
      }
    }
    for (let [s, x, y] of [
      ['AIR', 30, 56],
      [f.mode === 'rc' ? 'RXLOSS' : 'LQ 99', 800, 61],
      [frame ? volt(frame.v) : p ? u(p) : '— V', 775, 490],
      [hd ? 'HD' : 'PAL', 30, 490],
      ['+ ', 473, 275],
    ]) {
      ct.strokeText(s, x, y);
      ct.fillText(s, x, y);
    }
    ct.restore();
  };
  if (!camera) {
    tg.fillStyle = '#1b2233';
    tg.fillRect(0, 0, w, h);
  }
  g.drawImage(tmp, 0, 0);
  g.save();
  g.beginPath();
  g.rect(cut, 0, w - cut, h);
  g.clip();
  let seed = 8730;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  if (!live) {
    g.fillStyle = '#0c1521';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = 'bold 23px monospace';
    g.fillText('NO VIDEO', Math.min(cut + 44, 796), 276);
  } else if (hd) {
    const colors = [
      '#FF085E',
      '#28C6B3',
      '#4254f5',
      '#d607b5',
      '#a5d218',
      '#120b21',
      '#919299',
      '#332a3f',
      '#c4b1b8',
    ];
    for (let i = 0; i < Math.floor(11300 * loss ** 3 + 650 * loss ** 1.5); i++) {
      let y = 4 * Math.floor(rand() * 135),
        x = 6 * Math.floor(rand() * 160);
      if (y > h * 0.55 && loss < 0.74 && rand() > 0.42) continue;
      g.globalAlpha = 0.54 + rand() * 0.45;
      g.fillStyle = colors[Math.floor(rand() * colors.length)];
      g.fillRect(x, y, rand() < 0.85 ? 6 : 18, 4);
    }
    if (loss > 0.78) {
      let zone = ((loss - 0.78) / 0.22) * h;
      for (let x = 0; x < w; x += 12) {
        let col = colors[Math.floor(rand() * colors.length)];
        for (let y = h - zone; y < h; y += 6) {
          g.fillStyle = col;
          g.globalAlpha = 0.25 + 0.7 * rand();
          g.fillRect(x + Math.sin(y / 9) * 3, y, 10, 3);
          g.fillStyle = '#61505c';
          g.fillRect(x, y + 3, 12, 3);
        }
      }
    }
    g.globalAlpha = 1;
    if (f.readout) hud(g);
  } else {
    if (f.readout) hud(tg);
    for (let y = 0; y < h; y += 2) {
      const dx =
        (rand() - 0.5) * 8 * loss + Math.sin(y / 11) * loss * 5 + (rand() < loss * 0.07 ? rand() * 80 * loss : 0);
      g.drawImage(tmp, 0, y, w, 2, dx, y, w, 2);
      g.fillStyle = 'rgba(16,12,29,.19)';
      g.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < loss * 3200; i++) {
      g.fillStyle = rand() > 0.52 ? '#fff' : '#020513';
      g.globalAlpha = rand() * loss;
      g.fillRect(rand() * w, rand() * h, rand() * 38, 1.3);
    }
  }
  g.restore();
  if (f.grid) {
    g.fillStyle = '#fff6';
    for (let i = 1; i < 6; i++) {
      g.fillRect((w * i) / 6, 0, 1, h);
      g.fillRect(0, (h * i) / 6, w, 1);
    }
  }
  g.fillStyle = 'white';
  g.fillRect(cut - 1, 0, 3, h);
  g.beginPath();
  g.arc(cut, 270, 21, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#182a41';
  g.font = 'bold 23px system-ui';
  g.fillText('↔', cut - 10, 278);
}

function math() {
  pop(
    'Как работает прогноз',
    [
      para(
        'Один винт в висении',
        'Для четырёх одинаковых винтов T = mg/4. Частота n = √(T / (Ct · ρ · D⁴)), мощность P = Cp · ρ · n³ · D⁵, момент Q = P / (2πn). Плотность 1,225 кг/м³. Диаметр берётся в метрах.'
      ),
      hint(
        'Контроль PYRO · 120 г, Ø 76,2 мм, Ct 0,095 и Cp 0,050. Получается примерно 16 430 об/мин, 0,294 Н, 1,88 мН·м и 3,23 Вт на один вал.'
      ),
      para(
        'Под нагрузкой',
        'Мощность четырёх валов делится на условный КПД 76%. Прибавляется электроника. Для обеих АКБ действует одинаковая последовательность импульсов с максимумом около 12,5 с. Ток вычисляется из P = I · (U₀ − I · R). Разряд учитывает ёмкость каждой банки.'
      ),
      para(
        'Банки и восстановление',
        'Стенд использует таблицу напряжения OFS, сопротивление каждой банки и RC-ветвь с постоянной 18 с. Отдых меняет температуру и остаточную поляризацию. Накопленный износ остаётся. График имеет шаг 0,25 с.'
      ),
      para(
        'Границы',
        'Износ, температура, разъёмы, токи, пороги и алгоритмы зарядки иллюстративные. Прогноз не воспроизводит полётную динамику, калиброванный стенд или настоящую зарядку. Все настройки относятся только к виртуальным деталям.'
      ),
      btn('close', 'К сравнению'),
    ].join('')
  );
}
function usbHelp() {
  pop(
    'Регуляторы · AM32 Offline Configurator',
    [
      hint('Путь в клиенте — «Ангар PRO → Drive Lab → Виртуальный USB». В браузере доступен только просмотр.'),
      para(
        '1. Закройте стенд Betaflight',
        'Выберите личный борт в локальном клиенте. Закройте подключение к полётному контроллеру и сохраните профиль. Откройте виртуальный USB регуляторов.'
      ),
      para(
        '2. Подготовьте соединение',
        'На Mac используется виртуальный PTY, на Apple Silicon для версии 2.00 предусмотрена Rosetta. На Windows нужна виртуальная пара com0com, заданная в QUADRO_ESC_PAIR. Физические COM-порты не используются.'
      ),
      para(
        '3. Прочитайте и сравните',
        'В AM32 Offline Configurator 2.00 выберите вторую сторону виртуального соединения, прочитайте M1–M4. Измените один поддерживаемый параметр, запишите и перечитайте. После отключения сверьте изменения и сохраните профиль.'
      ),
      btn('close', 'Закрыть'),
    ].join('')
  );
}
function selection(id) {
  const p = pack(id);
  if (!fit(p)) return;
  selected[slot] = id;
  secondary = '';
  cursor = -1;
  metric = 'v';
  cView = 0;
  if (ui === 'history' || p.fault === 'impact') ui = 'status';
  if (ui === 'charge') {
    let idx = dock(p);
    if (idx >= 0) chan = idx;
    else if (S.channels[chan].id && !S.channels[1 - chan].id) chan = 1 - chan;
  }
  paint();
}
function mountP(p) {
  let issue = why(p);
  if (issue || mounted()?.lock) {
    note(issue || 'АКБ занята другим вылетом');
    return;
  }
  S.mount[slot] = p.id;
  selected[slot] = p.id;
  event(p, 'Установлена · ' + B[0]);
  note('Установлена ' + p.id + ' · ' + rnd(ctx.A.stats.mass + p.offset, 1) + ' г');
  renderAgain();
}
function renderAgain() {
  let sy = window.scrollY;
  if (tab === 11) ctx.refreshEnergy();
  else energyNavigate('energy');
  window.scrollTo(0, sy);
}
function enter(pane = 'status') {
  if (tab !== 11) {
    if (window.quadroBenchUI.active) {
      window.quadroBenchUI.leave(() => enter(pane));
      return;
    }
    energyNavigate('energy');
    if (tab !== 11) return;
  }
  ui = pane;
  metric = 'v';
  cursor = -1;
  paint();
}
function archive() {
  pop(
    'Склад · ' + B[0],
    grid(choices().map(tile), 2, 'two') +
      hint(
        'Показаны АКБ из виртуального комплекта ' +
          B[0] +
          '. Стандартная, облегчённая и увеличенная версии используют разные ёмкости и массу. Каналы A и B общие для всех бортов.'
      ) +
      bar(btn('ui:charge', 'К станции'), btn('detail', 'Паспорт ' + picked().id + ' →', 'ered'))
  );
}
function passport(p) {
  const warning = hasD35(ctx.s, p.id);
  const text =
    p.fault === 'impact'
      ? 'D41 · повреждена, доступен только просмотр.'
      : p.diag
        ? 'D36 · слабая банка. Расход и история сохранены.'
        : p.fault === 'weak'
          ? 'Повышено сопротивление третьей банки. Подтвердите проверкой под нагрузкой.'
          : why(p, false) || 'Критических отклонений не обнаружено.';
  pop(
    'Паспорт · ' + p.id,
    [
      bar(row(chip(where(p)), h(p.chem + ' · ' + meta(p))), chip(esc(p.plug) + ' · игровой профиль', 'muted')),
      grid([
        stat('Заряд', pc(soc(p))),
        stat('Здоровье SOH', pc(health(p))),
        stat('Полётная масса', rnd(ctx.A.stats.mass + p.offset, 1) + ' г'),
        stat('К штатной', (p.offset > 0 ? '+' : '') + p.offset + ' г'),
      ]),
      '<div class="scroller"><table><thead><tr><th>Банка</th><th>Заряд</th><th>Напряжение</th><th>Сопротивление</th><th>Ёмкость</th></tr></thead><tbody>' +
        p.cells
          .map(
            (c, i) =>
              `<tr><td>№${i + 1}</td><td>${pc(c.z)}</td><td>${rnd(volts(p)[i], 3)} В</td><td>${rnd(c.r, 1)} мОм</td><td>${rnd(p.cap * c.h)} мА·ч</td></tr>`
          )
          .join('') +
        '</tbody></table></div>',
      warning ? hint('D35 · Повышенное сопротивление АКБ. Для проверки установите этот экземпляр и откройте диагностику борта.', 'warn') : '',
      !warning || p.fault || why(p, false) ? hint(text, p.fault || why(p, false) ? 'warn' : 'good') : '',
      grid([
        stat('Циклы', rnd(p.cycles, 2)),
        stat('Вылеты', rnd(p.count)),
        stat('Отдано', rnd(p.used, 1) + ' мА·ч'),
      ]),
      sm(
        'Данные комплекта и состояние смоделированы. Серийный номер связывает заряд, состояние и журнал вылетов. ' +
          (board === 'solovey' ? 'Штатная ёмкость принята по расчётной модели OFS.' : '')
      ),
      bar(btn('stock', '← Все АКБ'), row(btn('ui:history', 'История'), btn('ui:status', 'К батарее →', 'ered'))),
    ].join('')
  );
}
function exportEnergy() {
  const a = S.flights.find((x) => x.slot === slot && x.n === cView) || S.flights.find((x) => x.slot === slot);
  if (!a) return;
  const r = recordData(a);
  if (!r.data.length) return;
  let blob = new Blob(
    [
      '\uFEFFtime_s;bus_V;current_A;temperature_C;used_mAh;' +
        (r.data[0].vs?.map((_, i) => 'cell_' + (i + 1) + '_V').join(';') || 'min_cell_V') +
        '\n' +
        r.data
          .map((x) => [x.t, x.v, x.a, x.temp, x.used, ...(x.vs || [x.b])].map((z) => rnd(z, 4)).join(';'))
          .join('\n'),
    ],
    { type: 'text/csv;charset=utf-8' }
  );
  const url = URL.createObjectURL(blob),
    a1 = document.createElement('a');
  a1.href = url;
  a1.download = 'QUADRO-' + a.id + (a.trial ? '-bench-' : '-sitl-') + a.n + '.csv';
  a1.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function goAct(action) {
  const [a, val] = action.split(':'),
    p = picked(),
    c = S.channels[chan],
    x = pack(c.id);
  if (dialog.open && !['place', 'grid', 'iso', 'showhud', 'resetvideo'].includes(a)) closePop();
  switch (a) {
    case 'close':
      return;
    case 'guide':
      return guide();
    case 'recheck':
      return retry();
    case 'math':
      return math();
    case 'usbhelp':
      return usbHelp();

    case 'work':
      return ctx.open('workshop', 'bat');
    case 'energy':
      return enter();
    case 'logs':
      cView = 0;
      return enter('history');
    case 'load':
      return enter('load');
    case 'drive':
    case 'journal':
    case 'overview':
    case 'radio':
    case 'optics':
      return energyNavigate(a);
    case 'fpv':
      return fpv();
    case 'grid':
      FPV.grid = !FPV.grid;
      return fpv();
    case 'showhud':
      FPV.readout = !FPV.readout;
      return fpv();
    case 'place':
    case 'iso':
      FPV[a] = val;
      return fpv();
    case 'resetvideo':
      delete S.cam[FPV.key];
      FPV = {};
      return fpv();
    case 'savevideo':
      S.cam[FPV.key] = copy(FPV);
      return note('Сравнение сохранено для этой камеры');
    case 'pick':
      return selection(val);
    case 'stock':
      return archive();
    case 'detail':
      return passport(p);
    case 'mount':
      return mountP(p);
    case 'eject':
      if (!p || p !== mounted() || p.lock) return;
      selected[slot] = p.id;
      delete S.mount[slot];
      event(p, 'Снята с борта');
      return renderAgain();
    case 'ui':
      if (val === 'charge' && dock(p) >= 0) chan = dock(p);
      if (val === 'history' && ui !== 'history')
        cView = S.flights.find((x) => x.slot === slot && x.id === p.id)?.n || 0;
      return enter(val);
    case 'normal':
      opt = { mass: 0, ct: 0, cp: 0, gain: 1.75 };
      break;
    case 'metric':
      metric = val;
      break;
    case 'probe':
      probe = val;
      break;
    case 'fly':
      return recordBench(p);
    case 'csv':
      return exportEnergy();
    case 'snapshot':
      return snapshot();
    case 'relax':
    case 'cool': {
      let o = a === 'cool' ? x : p;
      if (!o || o.lock || o.fault === 'impact' || S.channels[dock(o)]?.state === 'run') return;
      relax(o, 600);
      event(o, 'Отдых 10 минут');
      break;
    }
    case 'channel':
      chan = +val;
      ui = 'charge';
      metric = 'v';
      cursor = -1;
      if (fit(pack(S.channels[chan].id))) selected[slot] = S.channels[chan].id;
      break;
    case 'dock': {
      let i = S.channels.findIndex((z) => !z.id);
      if (i === -1) {
        enter('charge');
        return note('Каналы заняты. Сначала отключите одну из АКБ.');
      }
      if (connectTo(p, i)) {
        chan = i;
        ui = 'charge';
        metric = 'v';
        cursor = -1;
        renderAgain();
        return;
      }
      return note('Экземпляр недоступен');
    }
    case 'plug':
      if (connectTo(p, chan)) {
        renderAgain();
        return;
      }
      break;
    case 'release':
      if (x && c.state !== 'run') {
        event(x, 'Отключена от станции');
        S.channels[chan] = initChannel();
        if (fit(x)) {
          selected[slot] = x.id;
          ui = 'status';
          metric = 'v';
        }
      }
      break;
    case 'start':
      if (c.state === 'run') {
        c.state = 'pause';
        c.w = c.amps = 0;
      } else if (!problem(c)) {
        if (c.state !== 'pause') {
          c.time = 0;
          c.history = [{ t: 0, a: 0, v: sum(volts(x)), temp: x.temp }];
        }
        c.state = 'run';
        cursor = -1;
        tick(0.25);
      }
      break;
    case 'stop':
      if (!x) return;
      c.state = 'ready';
      c.w = c.amps = 0;
      event(x, 'Цикл остановлен вручную');
      break;
    case 'next5':
      tick(300);
      break;
    case 'finish':
      for (let j = 0; j < 1200 && c.state === 'run'; j++) tick(30);
      if (c.state === 'run') {
        c.state = 'pause';
        note('Цикл приостановлен по лимиту времени');
      }
      break;
    case 'pace':
      pace = S.speed = +val;
      break;
    case 'bus':
      return pop(
        'Одна станция · два канала',
        para(
          'Стендовые ограничения',
          'Модель рассчитана на виртуальные LiPo 1–6S. Один выход ограничен 28 Вт, два вместе — 40 Вт. Избыток запроса пропорционально снижает мощность обоих выходов. Разряд ограничен 8 Вт на выход.'
        ) +
          para(
            'Попробуйте на VOID',
            'Подключите QT-101 к A, QT-102 к B. Включите обе программы. При запросе по 28 Вт на каждую батарею придётся по 20 Вт. После паузы на одном выходе второй снова получит до 28 Вт.'
          ) +
          hint(
            '«До конца» ускоряет обе программы до окончания выбранной. Другая батарея может ещё заряжаться. Пауза удерживает разъём. Для снятия остановите или приостановите канал.'
          ) +
          btn('close', 'К станции', 'ered')
      );
  }
  paint();
}
function refreshGraph(i) {
  let g = graphic,
    target = $q('.egraph');
  if (!g || !target) return;
  let focus = document.activeElement?.hasAttribute('data-chart');
  cursor = clamp(i, 0, g.A.length - 1);
  if (g.idx === cursor) return;
  const wrap = document.createElement('div');
  let t = ui;
  let id =
    t === 'charge'
      ? S.channels[chan].id
      : t === 'history'
        ? (S.flights.find((x) => x.slot === slot && x.n === cView) || S.flights.find((x) => x.slot === slot))?.id
        : picked().id;
  wrap.innerHTML = plot(
    { data: g.A, id },
    g.Bb.length
      ? { data: g.Bb, p: pack(secondary) || choices().find((x) => x !== picked() && x.fault !== 'impact') }
      : null,
    t === 'charge' ? 'charge' : 'flight'
  );
  target.replaceWith(wrap.firstChild);
  if (focus) $q('[data-chart]')?.focus({ preventScroll: true });
}
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closePop();
});
document.addEventListener(
  'click',
  (e) => {
    const target = e.target.closest?.('[data-e]');
    if (!scope(e.target)) return;
    if (!target || target.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    dispatch(target.dataset.e);
  },
  true
);
document.addEventListener(
  'change',
  (e) => {
    if (!scope(e.target)) return;
    const t = e.target,
      k = t.dataset.sel;
    if (t.dataset.cable) {
      const checked = t.checked;
      return update(() => {
        const c = S.channels[chan];
        if (c.state === 'ready' || c.state === 'done') c[t.dataset.cable] = checked;
      });
    }
    if (k === 'scene') {
      FPV.mode = t.value;
      fpv();
      return;
    }
    if (k === 'secondary') {
      secondary = t.value;
      cursor = -1;
      paint();
    }
    if (k === 'record') {
      cView = +t.value.slice(1);
      cursor = -1;
      paint();
    }
    if (['kind', 'chem', 'rate', 'n'].includes(k)) {
      const value = t.value;
      update(() => {
        const c = S.channels[chan];
        if (!['ready', 'done'].includes(c.state)) return;
        c[k] = ['rate', 'n'].includes(k) ? +value : value;
        if (c.state === 'done') {
          c.state = 'ready';
          c.time = 0;
          c.history = [];
        }
      });
    }
  },
  true
);
document.addEventListener(
  'input',
  (e) => {
    if (!scope(e.target)) return;
    const t = e.target,
      k = t.dataset.slider;
    if (!k) return;
    const out = $q('#num-' + k);
    if (out) out.innerText = rnd(+t.value, t.step < 1 ? 2 : 0) + t.dataset.unit;
    if (k === 'replay') {
      replayTime = +t.value;
      videoDraw();
      return;
    }
    if (['split', 'ev', 'loss'].includes(k)) {
      FPV[k] = +t.value;
      if (k === 'loss' && FPV.mode !== 'normal') {
        FPV.mode = 'normal';
        $q('[data-sel=scene]').value = 'normal';
      }
      videoDraw();
    } else {
      opt[k] = +t.value;
      const old = $q('.elayout>.ebox'),
        temp = document.createElement('div');
      temp.innerHTML = loadView(picked());
      const fresh = temp.firstChild;
      while (old.children.length > 2) old.lastElementChild.remove();
      while (fresh.children.length > 2) old.appendChild(fresh.children[2]);
      t.focus({ preventScroll: true });
    }
  },
  true
);
document.addEventListener('pointermove', pointer, true);
document.addEventListener('pointerdown', pointer, true);
function pointer(e) {
  if (!scope(e.target)) return;
  if (e.type === 'pointerdown' && e.button !== 0) return;
  const chart = e.target.closest?.('[data-chart]');
  if (chart && graphic) {
    const bb = chart.getBoundingClientRect(),
      at = clamp((((e.clientX - bb.x) / bb.width) * 660 - 48) / 598) * graphic.dt;
    let idx = graphic.A.findIndex((z) => z.t >= at);
    return refreshGraph(idx < 0 ? graphic.A.length - 1 : idx);
  }
  if (e.target.id === 'fpvScreen' && e.buttons === 1) {
    let rect = e.target.getBoundingClientRect();
    FPV.split = Math.round(clamp((e.clientX - rect.x) / rect.width) * 100);
    $q('[data-slider=split]').value = FPV.split;
    $q('#num-split').textContent = FPV.split + '%';
    videoDraw();
  }
}
window.addEventListener(
  'keydown',
  (e) => {
    if (dialog.open && e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closePop();
      return;
    }
    if (graphic && scope(e.target) && e.target.dataset?.chart && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      refreshGraph(graphic.idx + (e.key === 'ArrowRight' ? 1 : -1));
      return;
    }
    if (
      e.key === 'Escape' &&
      tab === 11 &&
      !document.querySelector('dialog[open]') &&
      !hangarSession.status().busy
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (ui !== 'status') enter();
      else energyNavigate('overview');
    }
  },
  true
);
function decorate() {
  const personal = mode === 'mine' && supports(slot, ctx.s.b) && !storageProblem,
    p = mounted(),
    f = S.flights.find((z) => z.slot === slot);
  const top = $q('#reliability'),
    v = $q('#gview'),
    add = (heading, msg, acts) =>
      `<div class="qlabLink"><div><b>${heading}</b><div class="extra">${msg}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap">${acts}</div></div>`;
  if (!top) return;
  if (['radio', 'optics'].includes(tab)) {
    top.insertAdjacentHTML(
      'beforeend',
      add(
        tab === 'optics'
          ? 'Сравнить выход камеры и картинку в очках'
          : 'Что потерял пилот — видео или управление?',
        'Матрица · передача · OSD · отказы',
        btn('fpv', 'Камера и FPV →')
      )
    );
    return;
  }
  if (!v || !personal) return;
  const title = p ? p.id + ' · ' + meta(p) + ' · ' + pc(soc(p)) : 'АКБ снята',
    state =
      why(p) || (hasD35(ctx.s, p?.id) ? 'D35 · Повышенное сопротивление АКБ · ' : 'Проверена · ') + u(p) + ' в покое · полётная масса ' + rnd(ctx.A.stats.mass + p.offset, 1) + ' г';
  if (tab === 6) {
    const badge = $q('.qbadge', v);
    if (badge && badge.textContent.includes('мА')) badge.outerHTML = btn('energy', title + ' →', 'qlabLink');
    const quick = $q('.u-status', v);
    if (quick) quick.insertAdjacentHTML('afterend', add(title, state, btn('energy', 'К АКБ →')));
    if (why(p) && quick) {
      let el = quick.querySelector('h3');
      if (el) el.textContent = why(p);
      const st = quick.querySelector('.gchip');
      if (st) {
        st.className = 'gchip gwarn';
        st.textContent = 'Проверить АКБ';
      }
    }
    const log = $q('.u-log', v);
    if (log && f)
      log.insertAdjacentHTML(
        'afterbegin',
        add(
          (f.trial ? 'Стенд №' : 'Вылет №') + f.n + ' · ' + f.id,
          'Запись · ' + rnd(f.used, 1) + ' мА·ч · ' + volt(f.low),
          btn('logs', 'Запись →')
        )
      );
  } else if (tab === 10) {
    v.insertAdjacentHTML(
      'beforebegin',
      add(
        'На борту · ' + title,
        'Стенд не расходует личную АКБ. ' +
          (['type-r', 'void'].includes(board)
            ? 'Общий прогон двух SITL доступен в клиенте.'
            : 'Для общего прогона двух SITL выберите штатный VOID или TYPE-R в клиенте.'),
        btn('usbhelp', 'USB · справка') + btn('load', 'Нагрузка A/B →')
      )
    );
  } else if (tab === 1) {
    v.insertAdjacentHTML(
      'afterbegin',
      add(
        'Энергия полёта',
        f
          ? '№' + f.n + ' · ' + f.id + ' · ' + rnd(f.used, 1) + ' мА·ч · просадка до ' + volt(f.low)
          : 'Здесь появится запись с минимальным напряжением.',
        btn('logs', 'История АКБ →')
      )
    );
  } else if ([0, 5, 8].includes(tab)) {
    v.insertAdjacentHTML('afterbegin', add(title, state, btn('energy', 'Проверить АКБ →')));
  }
}

function assembly(battery = mounted()) {
  const r = window.quadroProp(ctx),
    c = window.opticsInfo(ctx),
    v = window.spectrumInfo(ctx);
  let drive;
  try {
    drive = driveRecord(localStorage.getItem(driveKey(board, 'h8-' + slot.slice(-60))));
  } catch {}
  const part = (k) => ctx.s.p?.[k]?.sn || '—',
    o = ctx.A.stats.o;
  return {
    mass: ctx.A.stats.mass + (battery?.offset || 0),
    motor: o.motor?.name || B[7] + ' KV',
    esc: o.esc?.name || B[8] + ' А',
    fc: o.fc?.name || 'FC',
    fcid: part('fc'),
    blades: r?.n || 0,
    mm: r?.d || B[4],
    pitch: r?.p || 0,
    model: r?.name || 'Нет винта',
    rotors: window.rotorSnapshot(ctx).map((x) => x.blades),
    drive: drive?.enabled && Math.abs((r?.d ?? 0) - 127) < 0.01 && [2, 3, 4].includes(r?.n),
    escCfg:
      drive?.settings?.motors ||
      Array.from({ length: 4 }, () => ({ timing: 26, pwm: 24, start: 100, brake: 10 })),
    escIds: [1, 2, 3, 4].map((i) => part('esc' + i)),
    cam: c?.name || '—',
    serial: c?.serial || '—',
    tilt: c?.tilt,
    hfov: c?.hfov,
    hd: c?.hd,
    vtx: v?.name || '—',
    power: v?.vtx,
    rc: v?.rc,
  };
}
function snapshot() {
  const r = S.flights.find((x) => x.slot === slot && x.n === cView) || S.flights.find((x) => x.slot === slot),
    A = r?.snapshot;
  if (!A) return note('Запись без снимка сборки');
  const now = assembly(),
    compare = ([t, a, b]) =>
      `<tr><th>${t}</th><td>${esc(a)}</td><td>${a === b ? '<span style="color:#548372">Без изменений</span>' : '<b style="color:#b31a32">' + esc(b) + '</b>'}</td></tr>`,
    prop = (p) => p.model + ' · ' + rnd(p.mm, 1) + ' мм · ' + p.blades + ' лоп.',
    cam = (p) => p.cam + ' · ' + (p.tilt ?? 0) + '° · H ' + (p.hfov ?? '—') + '°',
    link = (p) => p.vtx + ' · ' + (p.power ?? '—') + ' мВт';
  pop(
    'Снимок сборки · ' + (r.trial ? 'стенд №' : 'вылет №') + r.n,
    [
      bar(h(B[0] + '　/　' + r.id), chip('Заряд ' + pc(r.from) + ' → ' + pc(r.to))),
      '<div class="scroller"><table><thead><tr><th>Узел</th><th>На старте</th><th>Сейчас</th></tr></thead><tbody>' +
        [
          ['АКБ', r.id, mounted()?.id || 'Снята'],
          [
            'Масса для расчёта',
            rnd(r.m?.mass ?? A.mass ?? B[3] + r.before.offset, 1) + ' г',
            mounted() ? rnd(propMass(), 1) + ' г' : '—',
          ],
          ['Винт', prop(A), prop(now)],
          ['Мотор', A.motor, now.motor],
          ['Контроллер', A.fc + ' · ' + A.fcid, now.fc + ' · ' + now.fcid],
          ['Регулятор', A.esc, now.esc],
          ['Камера', cam(A), cam(now)],
          ['Видеосвязь', link(A), link(now)],
          ['Радио', A.rc + ' мВт', now.rc + ' мВт'],
        ]
          .map(compare)
          .join('') +
        '</tbody></table></div>',
      h('Профиль Drive Lab на старте'),
      '<div class="scroller"><table><thead><tr><th>ESC</th><th>Номер</th><th>Опережение</th><th>PWM</th><th>Старт</th><th>Торможение</th></tr></thead><tbody>' +
        A.escCfg
          .map(
            (m, i) =>
              `<tr><th>M${i + 1}</th><td>${esc(A.escIds[i])}</td><td>${rnd((m.timing - 10) * 0.9375, 2)}°</td><td>${Number(m.pwm)} кГц</td><td>${Number(m.start)}%</td><td>${Number(m.brake)}/10</td></tr>`
          )
          .join('') +
        '</tbody></table></div>',
      hint(
        'Профиль на старте остаётся в истории при замене деталей. Стенд рассчитывает энергию по Ct и Cp без запуска прошивок.'
      ),
      bar(btn('close', '← К записи'), btn('drive', 'Drive Lab →')),
    ].join('')
  );
}
function propMass() {
  return ctx.A.stats.mass + mounted().offset;
}

// Modal and navigation state are local to the hangar frame. Only physical events,
// the charging clock, bench records and explicitly saved FPV comparisons persist.
const writes = new Set([
  'mount',
  'eject',
  'dock',
  'plug',
  'start',
  'stop',
  'release',
  'pace',
  'next5',
  'finish',
  'relax',
  'cool',
  'fly',
  'savevideo',
  'resetvideo',
]);
function dispatch(action) {
  const verb = action.split(':')[0];
  if (writes.has(verb)) {
    if (storageProblem) return note(storageProblem);
    return update(() => {
      if (!['savevideo', 'resetvideo'].includes(verb) && (!supports(slot, ctx.s.b) || mode !== 'mine')) return;
      if (['mount', 'eject', 'dock', 'plug', 'relax', 'fly'].includes(verb) && picked()?.lock) return;
      if (['dock', 'plug', 'eject', 'mount'].includes(verb) && mounted()?.lock) return;
      goAct(action);
    });
  }
  goAct(action);
}
function invalid() {
  storageProblem =
    'Склад недоступен. Проверьте свободное место и доступ к локальному хранилищу через HTTPS или клиент. Сохранённая запись не сброшена.';
  note(storageProblem);
  paint();
}
// The transaction re-renders its draft before the storage write. Only a
// committed mount can move a defect. An aborted write leaves history intact.
let committedMount;
function bindPack(state, craft, ownerMode, removing = false) {
  if (!committedMount || storageProblem || ownerMode !== 'mine' || !supports(craft, state.b)) return false;
  return bindD35(state, removing ? null : committedMount[craft] || null, S.packs);
}
function restore(s, draft = false) {
  S = s;
  pace = s.speed;
  storageProblem = '';
  if (draft) return;
  committedMount = { ...s.mount };
  if (ctx && bindPack(ctx.s, slot, mode)) {
    if (!ctx.save()) note('Не удалось сохранить борт. Закройте ангар и откройте его заново.');
    if (tab === 11) ctx.refreshEnergy();
  }
}
function refresh() {
  if (!ctx) return;
  if (tab === 11) paint();
  if (
    [0, 1, 5, 6, 8].includes(tab) &&
    !document.querySelector('dialog[open]') &&
    !window.hangarSession?.status()?.busy
  )
    ctx.refreshEnergy();
}
async function retry() {
  try {
    await recoverEnergy();
    const { s } = await transact({ start: true });
    restore(s);
    if (ctx) {
      refresh();
      if (mounted()?.lock) note('Сеанс ещё активен. Завершите полёт в другом окне.');
    }
  } catch {
    invalid();
  }
}
async function update(fn) {
  if (writing) return;
  writing = true;
  const slotAtClick = slot;
  try {
    let result = await transact({
      expected: S.rev,
      apply: (s) => {
        restore(s, true);
        if (slotAtClick === slot) fn();
      },
    });
    restore(result.s);
    if (result.conflict) {
      note('Склад изменился в другом окне. Проверьте состояние и повторите действие.');
      if (dialog.open) closePop();
    }
    refresh();
  } catch {
    try {
      restore(readState(localStorage.getItem(key)));
    } catch {}
    invalid();
  } finally {
    writing = false;
  }
}
function adopt() {
  if (writing) return;
  try {
    const fresh = readState(localStorage.getItem(key));
    if (fresh.rev === S.rev) return;
    const previous = mounted();
    restore(fresh);
    const p = mounted();
    if (previous?.id !== p?.id || previous?.lock !== p?.lock || previous?.count !== p?.count) {
      if (previous?.id !== p?.id) delete selected[slot];
      refresh();
    } else if (tab === 11 && canRepaintStation()) paint();
  } catch {
    invalid();
  }
}
window.addEventListener('storage', (e) => {
  if (e.key === key) adopt();
});
// Never remove a control between pointer-down and click. Keep sliders,
// keyboard focus and the history graph in place during a background cycle.
function canRepaintStation() {
  const relevant = ui === 'charge' || (ui === 'status' && dock(picked()) >= 0);
  return relevant && !dialog.open && !$q('#energyMount :is(select,input):focus,#energyMount :active');
}
let polling = false;
async function sweep() {
  if (!running(S) || document.hidden || storageProblem || writing || polling) return;
  polling = true;
  try {
    const { s } = await transact({ clock: true });
    if (!writing && s.rev > S.rev) {
      restore(s);
      if (tab === 11 && canRepaintStation()) paint();
    }
  } catch {
    invalid();
  } finally {
    polling = false;
  }
}
setInterval(sweep, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    adopt();
    sweep();
  }
});
window.energyFor = (k) => {
  const context = window.flightContext;
  if (!context || context.mode !== 'mine' || !supports(k, context.s.b)) return;
  const p = pack(S.mount[k]);
  const reason =
    storageProblem ||
    (!p
      ? 'Сначала установите АКБ'
      : p.lock
        ? 'АКБ закреплена за другим сеансом'
        : p.fault === 'impact'
          ? 'D41 · повреждена батарея'
          : p.diag
            ? 'D36 · слабая банка'
            : p.temp > 43
              ? 'Требуется охлаждение'
              : p.temp < 5
                ? 'D37 · холод'
                : min(p.cells.map((c) => c.z)) < 0.145
                  ? 'Недостаточный заряд'
                  : '');
  return {
    why: reason,
    offset: p?.offset || 0,
    label: p ? p.id + ' · ' + u(p) + ' · ' + pc(soc(p)) : 'АКБ снята',
  };
};
window.energyUI = {
  sync,
  bindPack,
  changedD35,
  get busy() {
    return writing || dialog.open;
  },
  ready: retry(),
  snapshot() {
    if (!window.energyFor(slot)) return;
    if (window.energyFor(slot).why) throw Error('Проверьте АКБ в ангаре.');
    return { id: mounted().id, snapshot: assembly() };
  },
};
